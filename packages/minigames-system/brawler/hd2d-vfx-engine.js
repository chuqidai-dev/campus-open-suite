/**
 * 《热血校园》极简无遮挡反馈层 v5.0 (hd2d-vfx-engine.js)
 *
 * 严格遵循原版 FC《热血格斗传说 / 热血进行曲》设计哲学：
 * - 近战拳脚、重击、器械、格挡、必杀技：**零星芒、零刀光、零光圈、零伤害数字飘字**
 * 绝不用任何特效贴图遮挡「拳头砸进脸部/腹部」的像素受击形变与顿帧震颤
 * - 仅保留非遮挡的赛事规则横条（GO!! / GOAL!! / 彩球击碎）与航模炸弹真实爆炸烟尘、水面轻涟漪。
*/

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
const HEITI = '"Microsoft YaHei", "SimHei", "PingFang SC", sans-serif';

export function createRng(seed = 20261127) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class HD2DVfxEngine {
  constructor(rngSeed = 20261127) {
    this.rng = createRng(rngSeed);
    this.time = 0;
    this.shakeAmp = 0;
    this.shakeDecay = 26;
    this.dimTarget = 0;
    this.rings = [];
    this.sparks = [];
    this.stuns = [];
    this.godRays = [];
    this.banners = [];
    this.popups = [];
  }

  r(a, b) { return a + this.rng() * (b - a); }

  _pushCapped(arr, item, max) {
    if (arr.length >= max) arr.shift();
    arr.push(item);
  }

  clear() {
    this.shakeAmp = 0;
    this.rings.length = 0;
    this.sparks.length = 0;
    this.stuns.length = 0;
    this.godRays.length = 0;
    this.banners.length = 0;
    this.popups.length = 0;
  }

  _spawnSparks(x, y, count, colors, opts = {}) {
    const n = Math.min(count, 8);
    for (let i = 0; i < n; i++) {
      const ang = this.r(opts.angMin ?? -Math.PI, opts.angMax ?? Math.PI);
      const spd = this.r(opts.spdMin ?? 90, opts.spdMax ?? 220);
      this._pushCapped(this.sparks, {
        x: x + this.r(-4, 4),
        y: y + this.r(-4, 4),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + (opts.biasVy ?? -40),
        size: opts.size ?? 4,
        color: colors[i % colors.length],
        gravity: opts.gravity ?? 520,
        drag: 0.90,
        life: this.r(0.12, opts.lifeMax ?? 0.24),
        maxLife: opts.lifeMax ?? 0.24,
      }, 20);
    }
  }

  // 近战打击零遮挡：不生成任何遮盖拳头和人物脸部的特效或伤害数字
  triggerHit(_x, _y, _footY, _dir = -1, _damage = 0, _opts = {}) {}
  triggerCritical(_x, _y, _footY, _dir = -1, _damage = 0, _opts = {}) {}
  triggerWeaponHeavy(_x, _y, _footY, _dir = -1, _label = '', _dmg = 0, _opts = {}) {}
  triggerGuard(_x, _y, _footY, _dir = 1, _dmg = 0, _opts = {}) {}
  triggerSuperArmor(_x, _y, _footY, _dmg = 0, _opts = {}) {}
  triggerSpecial(_skillId, _atk, _def, _onPhase = null, _opts = {}) {}
  triggerUltimate(_a, _t) {}

  triggerStunKO(x, footY) {
    this._pushCapped(this.popups, {
      x, y: footY - 64, vy: -20,
      text: 'K.O.!', color: '#ffe066', stroke: '#240a14', scale: 0.78, life: 0.70, maxLife: 0.70,
    }, 3);
  }

  triggerPotionHeal(x, footY, heal = 48) {
    this._pushCapped(this.popups, {
      x, y: footY - 62, vy: -24,
      text: `+${heal}`, color: '#7dffb8', stroke: '#05331c', scale: 0.72, life: 0.55, maxLife: 0.55,
    }, 3);
  }

  // 仅真实炸弹道具引爆保留干脆爆烟
  triggerBombExplode(x, y, footY, _dmg = 86, opts = {}) {
    if (!opts.isAiOnly) this.shakeAmp = Math.max(this.shakeAmp, 6.5);
    this._pushCapped(this.rings, { x, y: footY, r0: 10, r1: 58, scaleY: 0.30, color: '#ff8c32', lineWidth: 2.8, life: 0.22, maxLife: 0.22 }, 4);
    this._spawnSparks(x, y, 8, ['#fff3b0', '#ff9428', '#e04218', '#382820'], { spdMin: 120, spdMax: 280, lifeMax: 0.32, size: 5 });
  }

  triggerCountdownGo(W = 1280, H = 720, text = 'G O !!', sub = '比赛开始!') {
    this._pushCapped(this.banners, { y: H * 0.34, h: 64, text, sub, color1: '#ffe066', life: 0.68, maxLife: 0.68 }, 2);
  }

  triggerModeEvent(eventKey, x, y, footY, opts = {}) {
    switch (eventKey) {
      case 'water_splash': {
        this._pushCapped(this.rings, { x, y: footY, r0: 8, r1: opts.silent ? 32 : 48, scaleY: 0.28, color: '#a8f2ff', lineWidth: 2.0, life: 0.24, maxLife: 0.24 }, 4);
        break;
      }
      case 'finish_goal': {
        this._pushCapped(this.banners, { y: 186, h: 66, text: 'G O A L !!', sub: '冲线完成!', color1: '#ffe066', life: 1.0, maxLife: 1.0 }, 2);
        break;
      }
      case 'ball_break': {
        this.shakeAmp = Math.max(this.shakeAmp, 6);
        this._pushCapped(this.banners, { y: 186, h: 64, text: '彩球击碎 +40!', sub: '', color1: '#ffe066', life: 1.0, maxLife: 1.0 }, 2);
        break;
      }
      default:
        break;
    }
  }

  triggerVictory() {}

  update(dt) {
    this.time += dt;
    this.shakeAmp = Math.max(0, this.shakeAmp - this.shakeDecay * dt * 3.0);
    const stepList = (arr, fn) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const it = arr[i];
        it.life -= dt;
        if (fn) fn(it, dt);
        if (it.life <= 0) arr.splice(i, 1);
      }
    };
    stepList(this.rings);
    stepList(this.banners);
    stepList(this.sparks, (p) => {
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    });
    stepList(this.popups, (pop) => { pop.y += pop.vy * dt; pop.vy *= Math.pow(0.90, dt * 60); });
  }

  getCameraShake() {
    if (this.shakeAmp <= 0.25) return { x: 0, y: 0 };
    return { x: Math.round(Math.sin(this.time * 120) * this.shakeAmp), y: Math.round(Math.cos(this.time * 155) * this.shakeAmp * 0.5) };
  }

  renderFloorLights(ctx) {
    if (!this.rings.length) return;
    ctx.save();
    for (const rg of this.rings) {
      const p = 1 - clamp(rg.life / rg.maxLife, 0, 1);
      const k = 1 - p;
      const rad = rg.r0 + (rg.r1 - rg.r0) * Math.pow(p, 0.5);
      ctx.save();
      ctx.translate(rg.x, rg.y);
      ctx.scale(1, rg.scaleY);
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = 0.75 * k;
      ctx.lineWidth = Math.max(1, rg.lineWidth * k);
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  renderBackdropVfx() {}

  renderForegroundVfx(ctx, W, _H) {
    if (!this.sparks.length && !this.banners.length && !this.popups.length) return;
    ctx.save();

    for (const sp of this.sparks) {
      const k = clamp(sp.life / sp.maxLife, 0, 1);
      const px = Math.round(sp.x), py = Math.round(sp.y);
      const sz = Math.max(3, Math.round(sp.size * k));
      ctx.fillStyle = '#18121a';
      ctx.fillRect(px - (sz >> 1) - 1, py - (sz >> 1) - 1, sz + 2, sz + 2);
      ctx.fillStyle = sp.color;
      ctx.fillRect(px - (sz >> 1), py - (sz >> 1), sz, sz);
    }

    const _tr = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__ ? window.__CAMPUS_I18N__.tr(s) : s);
    for (const bn of this.banners) {
      const k = clamp(bn.life / bn.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 3.5);
      ctx.fillStyle = 'rgba(12, 16, 28, 0.80)';
      ctx.fillRect(W * 0.28, bn.y - bn.h * 0.5, W * 0.44, bn.h);
      ctx.fillStyle = bn.color1;
      ctx.fillRect(W * 0.28, bn.y - bn.h * 0.5, W * 0.44, 2.5);
      ctx.fillRect(W * 0.28, bn.y + bn.h * 0.5 - 2.5, W * 0.44, 2.5);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 28px ${HEITI}`;
      ctx.lineWidth = 4; ctx.strokeStyle = '#120a18';
      const bnTxt = _tr(bn.text);
      ctx.strokeText(bnTxt, W * 0.5, bn.y - (bn.sub ? 7 : 0));
      ctx.fillStyle = '#ffffff';
      ctx.fillText(bnTxt, W * 0.5, bn.y - (bn.sub ? 7 : 0));
      if (bn.sub) {
        ctx.font = `700 13px ${HEITI}`;
        ctx.fillStyle = bn.color1;
        ctx.fillText(_tr(bn.sub), W * 0.5, bn.y + 16);
      }
      ctx.restore();
    }

    for (const pop of this.popups) {
      const k = clamp(pop.life / pop.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 2.8);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const fontSize = Math.round(18 * (pop.scale || 0.72));
      ctx.font = `900 ${fontSize}px ${HEITI}`;
      ctx.lineWidth = 3; ctx.strokeStyle = pop.stroke || '#14121a';
      const popTxt = _tr(pop.text);
      ctx.strokeText(popTxt, Math.round(pop.x), Math.round(pop.y));
      ctx.fillStyle = pop.color || '#ffffff';
      ctx.fillText(popTxt, Math.round(pop.x), Math.round(pop.y));
      ctx.restore();
    }

    ctx.restore();
  }
}
