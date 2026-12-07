/**
 * 《航迹协议 · BUAA VALOR》纯 WebAudio 战术音效合成器
 * 零外部音频下载，提供高辨识度枪声、金属爆头叮咚、瓦罗兰特式 1~5 杀升调击杀音与技能/爆破警报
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
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.008, dur * 0.2));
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
    g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  playShot(sfxType = 'rifle', volumeMul = 1.0) {
    const v = Math.max(0.05, Math.min(1.0, volumeMul));
    if (sfxType === 'pistol') {
      this._noise(0.075, 2200, 'bandpass', 0.20 * v, 0, 1.1);
      this._tone(360, 0.07, 'triangle', 0.16 * v, 110);
      this._tone(1280, 0.03, 'sine', 0.08 * v, 620);
    } else if (sfxType === 'smg') {
      this._noise(0.055, 2600, 'bandpass', 0.15 * v, 0, 1.6);
      this._tone(480, 0.045, 'sine', 0.11 * v, 190);
    } else if (sfxType === 'silencedRifle') {
      this._noise(0.07, 1750, 'bandpass', 0.17 * v, 0, 1.4);
      this._tone(270, 0.065, 'triangle', 0.15 * v, 95);
      this._tone(880, 0.035, 'sine', 0.06 * v, 360);
    } else if (sfxType === 'sniper') {
      this._noise(0.24, 900, 'lowpass', 0.34 * v, 0, 0.8);
      this._noise(0.16, 2600, 'highpass', 0.18 * v, 0, 0.7);
      this._tone(160, 0.22, 'sawtooth', 0.24 * v, 42);
      // 狙击拉栓清脆机械音
      this._tone(920, 0.04, 'triangle', 0.07 * v, 1280, 0.26);
      this._tone(740, 0.04, 'triangle', 0.06 * v, 520, 0.34);
    } else {
      // 航刃 Vandal：清脆饱满的战术步枪音色
      this._noise(0.11, 1450, 'bandpass', 0.28 * v, 0, 0.9);
      this._tone(235, 0.095, 'sawtooth', 0.19 * v, 72);
      this._tone(1120, 0.04, 'triangle', 0.09 * v, 440);
    }
  }

  playHit(isHeadshot = false) {
    if (isHeadshot) {
      // 极清脆金属爆头叮咚
      this._tone(1560, 0.08, 'triangle', 0.22, 1820, 0);
      this._tone(2340, 0.14, 'sine', 0.18, 2080, 0.02);
      this._noise(0.045, 3800, 'highpass', 0.12, 0);
    } else {
      this._noise(0.035, 1300, 'bandpass', 0.13, 0, 1.4);
      this._tone(320, 0.04, 'triangle', 0.10, 160, 0);
    }
  }

  /**
   * 瓦罗兰特标志性 1~5 连杀升调和弦
   */
  playKill(streak = 1, isHeadshot = false) {
    const scale = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const idx = Math.max(0, Math.min(4, streak - 1));
    const root = scale[idx];
    this._tone(root, 0.16, 'triangle', 0.22, null, 0);
    this._tone(root * 1.25, 0.20, 'sine', 0.18, null, 0.05);
    if (streak >= 3) {
      this._tone(root * 1.5, 0.28, 'sine', 0.20, null, 0.10);
    }
    if (streak >= 5) {
      // ACE 五杀华丽光辉尾音
      this._tone(root * 2.0, 0.42, 'sine', 0.22, null, 0.16);
    }
    if (isHeadshot) {
      this._tone(root * 2.5, 0.11, 'sine', 0.14, null, 0.03);
    }
  }

  playReload() {
    this._tone(420, 0.05, 'triangle', 0.10, 260, 0);
    this._tone(580, 0.06, 'triangle', 0.11, 780, 0.22);
  }

  playEquip() {
    this._tone(340, 0.045, 'triangle', 0.08, 520, 0);
  }

  playBuy() {
    this._tone(660, 0.06, 'sine', 0.11, null, 0);
    this._tone(990, 0.09, 'sine', 0.12, null, 0.05);
  }

  playSkill(kind = 'dash') {
    if (kind === 'dash' || kind === 'updraft') {
      this._noise(0.18, 1200, 'bandpass', 0.22, 0, 0.8);
      this._tone(240, 0.16, 'sine', 0.15, 780, 0);
    } else if (kind === 'smoke') {
      this._noise(0.28, 520, 'lowpass', 0.22, 0, 0.9);
      this._tone(180, 0.22, 'sine', 0.14, 95, 0);
    } else if (kind === 'flash') {
      this._tone(1480, 0.18, 'sine', 0.22, 2600, 0);
      this._noise(0.14, 3400, 'highpass', 0.14, 0.02);
    } else if (kind === 'recon') {
      this._tone(740, 0.12, 'sine', 0.14, 1480, 0);
      this._tone(1110, 0.22, 'sine', 0.12, 1660, 0.10);
    } else if (kind === 'heal') {
      this._tone(523, 0.12, 'sine', 0.12, 659, 0);
      this._tone(659, 0.16, 'sine', 0.12, 784, 0.09);
    } else {
      this._tone(440, 0.12, 'triangle', 0.14, 290, 0);
    }
  }

  playSpikeBeep(urgent = false) {
    this._tone(urgent ? 1240 : 880, 0.075, 'square', urgent ? 0.14 : 0.10, null, 0);
  }

  playRoundResult(win = true) {
    if (win) {
      this._tone(523.25, 0.14, 'triangle', 0.18, null, 0);
      this._tone(659.25, 0.16, 'triangle', 0.18, null, 0.10);
      this._tone(783.99, 0.18, 'sine', 0.20, null, 0.20);
      this._tone(1046.5, 0.36, 'sine', 0.22, null, 0.30);
    } else {
      this._tone(392.0, 0.18, 'sawtooth', 0.14, 349.2, 0);
      this._tone(311.1, 0.22, 'sawtooth', 0.15, 261.6, 0.16);
      this._tone(233.1, 0.35, 'triangle', 0.16, 196.0, 0.34);
    }
  }

  playDamageTaken() {
    this._noise(0.09, 680, 'lowpass', 0.22, 0, 1.0);
    this._tone(145, 0.10, 'sawtooth', 0.16, 65, 0);
  }

  /**
   * 空投预告双音雷达警报（通知全场前往随机贩卖机争夺点）
   */
  playVendingIncoming() {
    this._tone(587.33, 0.10, 'triangle', 0.13, 783.99, 0);
    this._tone(880.0,  0.14, 'sine',     0.14, 1046.5, 0.11);
  }

  /**
   * 空投最后 3 秒轻脆倒计时滴声
   */
  playVendingTick() {
    this._tone(987.77, 0.055, 'sine', 0.09, null, 0);
  }

  /**
   * 宿舍自动贩卖机定时刷新空投出货提示音（清脆贩卖机三连叮咚）
   */
  playVendingDrop() {
    this._tone(659.25, 0.08, 'triangle', 0.13, null, 0);
    this._tone(880.0,  0.09, 'triangle', 0.14, null, 0.07);
    this._tone(1318.5, 0.18, 'sine',     0.15, null, 0.14);
  }

  /**
   * 拾取饮用回血饮料（易拉罐嘶啦拉开 + 柔和回血和弦）
   */
  playDrinkPickup() {
    this._noise(0.08, 4200, 'highpass', 0.14, 0, 0.9);
    this._tone(587.33, 0.09, 'sine', 0.15, 783.99, 0.03);
    this._tone(880.0,  0.15, 'sine', 0.16, 1174.66, 0.09);
  }

  dispose() {
    if (this.ctx) {
      try { this.ctx.close(); } catch {}
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
