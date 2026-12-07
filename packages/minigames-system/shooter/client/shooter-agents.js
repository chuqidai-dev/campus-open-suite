import * as THREE from '../../../../vendor/three/build/three.module.js';
import { AGENTS } from './shooter-config.js';

/**
 * 《航迹协议 · BUAA VALOR》四位北航主题特工技能运行器
 * 涵盖：凌云（冲刺/跃升/微烟）、星穹（星穹烟幕/引力学震/星尘迟滞）、
 *      耀光（棱镜曲闪/彩弹破障/激励光环）、天眼（雷达飞镖/声波绊线/纳米修复）
 */

export class ShooterAgentSystem {
  constructor(world, audio) {
    this.world = world;
    this.audio = audio;
    this.agentId = 'aero';
    this.slots = {};
    this.flashBlindness = 0; // 玩家当前被闪致盲强度 [0..1]
    this.healRemaining = 0;  // 纳米修复剩余回复量
    this.healRate = 18;
    this.setAgent('aero');
  }

  setAgent(agentId) {
    const def = AGENTS[agentId] || AGENTS.aero;
    this.agentId = def.id;
    this.resetRoundCharges();
  }

  resetRoundCharges() {
    const def = AGENTS[this.agentId] || AGENTS.aero;
    this.slots = {};
    for (const k of ['E', 'Q', 'C']) {
      const sk = def.skills[k];
      this.slots[k] = {
        ...sk,
        charges: sk.charges,
        cdLeft: 0,
      };
    }
    this.flashBlindness = 0;
    this.healRemaining = 0;
  }

  getSlotStates() {
    return ['Q', 'E', 'C'].map((k) => ({ ...this.slots[k] }));
  }

  /**
   * 玩家按下 Q / E / C 释放特工技能
   */
  tryCastPlayerSkill(key, ctx) {
    const slot = this.slots[key];
    if (!slot) return null;
    if (slot.charges <= 0 || slot.cdLeft > 0) return null;

    const { fpsCtrl, playerActor, actors, onNotify, onDamageActor } = ctx;
    if (!playerActor || !playerActor.alive) return null;

    const eye = fpsCtrl.getEyePosition(new THREE.Vector3());
    const dir = fpsCtrl.getForwardDirection(new THREE.Vector3());

    let castOk = true;
    const sid = slot.id;

    if (sid === 'dash') {
      fpsCtrl.applyDash(20.5, 0.24);
      this.audio.playSkill('dash');
      onNotify?.('凌云 · 矢量冲刺！');
    } else if (sid === 'updraft') {
      fpsCtrl.applyUpdraft(10.8);
      this.audio.playSkill('updraft');
      onNotify?.('凌云 · 气动跃升！');
    } else if (sid === 'cloudburst') {
      const hit = this.world.raycastStatic(eye, dir, 22);
      const pt = hit ? hit.point : eye.clone().addScaledVector(dir, 14);
      const gy = this.world.getGroundHeight(pt.x, pt.z, pt.y);
      this.world.spawnSmoke(pt.x, gy, pt.z, 3.1, 5.5, true, playerActor.team);
      this.audio.playSkill('smoke');
      onNotify?.('流云微烟展开（5.5s）');
    } else if (sid === 'smoke') {
      const hit = this.world.raycastStatic(eye, dir, 48);
      const pt = hit ? hit.point : eye.clone().addScaledVector(dir, 26);
      const gy = this.world.getGroundHeight(pt.x, pt.z, pt.y);
      this.world.spawnSmoke(pt.x, gy, pt.z, 4.7, 14.0, false, playerActor.team);
      this.audio.playSkill('smoke');
      onNotify?.('星穹烟幕降临（14s · 阻断视野）');
    } else if (sid === 'concuss') {
      // 穿透掩体直线震荡波：前方 26m 宽 4.2m 通道内敌人震晕 3s
      const fwd2d = new THREE.Vector2(dir.x, dir.z);
      if (fwd2d.lengthSq() > 1e-4) fwd2d.normalize();
      let affected = 0;
      for (const a of actors) {
        if (!a.alive || a.team === playerActor.team) continue;
        const dx = a.position.x - playerActor.position.x;
        const dz = a.position.z - playerActor.position.z;
        const along = dx * fwd2d.x + dz * fwd2d.y;
        const perp = Math.abs(dx * (-fwd2d.y) + dz * fwd2d.x);
        if (along > 0.5 && along < 28 && perp < 3.4) {
          a.concussTimer = Math.max(a.concussTimer || 0, 3.2);
          affected++;
        }
      }
      // 沿线释放 3 个脉冲光环特效
      for (let step = 5; step <= 21; step += 6) {
        const px = playerActor.position.x + fwd2d.x * step;
        const pz = playerActor.position.z + fwd2d.y * step;
        const py = this.world.getGroundHeight(px, pz, 0.5);
        this.world.spawnImpact(new THREE.Vector3(px, py + 0.35, pz), new THREE.Vector3(0, 1, 0), true, 0x9b87ff);
      }
      this.audio.playSkill('concuss');
      onNotify?.(affected > 0 ? `引力学震命中 ${affected} 名敌方特工！` : '引力学震已释放');
    } else if (sid === 'sloworb') {
      const hit = this.world.raycastStatic(eye, dir, 36);
      const pt = hit ? hit.point : eye.clone().addScaledVector(dir, 18);
      const gy = this.world.getGroundHeight(pt.x, pt.z, pt.y);
      this.world.spawnSlowZone(pt.x, gy, pt.z, 4.4, 7.5, playerActor.id);
      this.audio.playSkill('smoke');
      onNotify?.('星尘迟滞力场展开');
    } else if (sid === 'flash') {
      this.world.spawnFlashOrb(eye.clone().addScaledVector(dir, 0.6), dir, playerActor.id, playerActor.team);
      this.audio.playSkill('flash');
      onNotify?.('棱镜曲闪投出！');
    } else if (sid === 'paintblast') {
      this.world.spawnPaintGrenade(eye.clone().addScaledVector(dir, 0.6), dir, playerActor.id, playerActor.team);
      this.audio.playSkill('dash');
      onNotify?.('彩弹破障投出！');
    } else if (sid === 'stim') {
      const px = playerActor.position.x + dir.x * 2.2;
      const pz = playerActor.position.z + dir.z * 2.2;
      const py = this.world.getGroundHeight(px, pz, playerActor.position.y);
      this.world.spawnStimZone(px, py, pz, 5.2, 10.0, playerActor.team);
      this.audio.playSkill('heal');
      onNotify?.('激励光环展开（移速+14% / 射速+15%）');
    } else if (sid === 'recon') {
      this.world.spawnReconDart(eye.clone().addScaledVector(dir, 0.6), dir, playerActor.id, playerActor.team);
      this.audio.playSkill('recon');
      onNotify?.('雷达飞镖发射 — 准备全息扫描');
    } else if (sid === 'tripwire') {
      const px = playerActor.position.x + dir.x * 2.5;
      const pz = playerActor.position.z + dir.z * 2.5;
      const py = this.world.getGroundHeight(px, pz, playerActor.position.y);
      this.world.spawnTripwire(new THREE.Vector3(px, py, pz), playerActor.id, playerActor.team);
      this.audio.playSkill('recon');
      onNotify?.('声波警戒绊线已部署');
    } else if (sid === 'heal') {
      if (playerActor.hp >= 100) {
        onNotify?.('当前生命值已满');
        castOk = false;
      } else {
        this.healRemaining = 55;
        this.audio.playSkill('heal');
        onNotify?.('纳米修复启动（+55 HP）');
      }
    }

    if (!castOk) return null;
    slot.charges = Math.max(0, slot.charges - 1);
    if (slot.charges === 0) {
      slot.cdLeft = slot.cooldown;
    }
    return {
      ...slot,
      castMeta: {
        kind: sid,
        x: eye.x,
        y: eye.y,
        z: eye.z,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
      },
    };
  }

  /**
   * 棱镜闪光爆闪结算：支持真实视线遮挡 + 背闪角度衰减（面向全盲，背对仅微闪）
   */
  handleFlashDetonate(fl, fpsCtrl, playerActor, actors) {
    this.audio.playSkill('flash');
    // 1. 判定玩家致盲
    if (playerActor && playerActor.alive) {
      const eye = fpsCtrl.getEyePosition(new THREE.Vector3());
      const dist = eye.distanceTo(fl.pos);
      if (dist < 28 && this.world.hasLineOfSight(eye, fl.pos, false)) {
        const toFlash = fl.pos.clone().sub(eye).normalize();
        const look = fpsCtrl.getForwardDirection(new THREE.Vector3());
        const dot = look.dot(toFlash); // 1=正视, 0=侧视, -1=背身躲闪
        if (dot > 0.25) {
          const strength = THREE.MathUtils.clamp((dot - 0.15) * 1.18 * (1 - dist / 34), 0.25, 1.0);
          // 自己扔的闪光给一点宽容度
          const selfMul = fl.ownerId === playerActor.id ? 0.65 : 1.0;
          this.flashBlindness = Math.max(this.flashBlindness, strength * selfMul);
        }
      }
    }
    // 2. 判定 AI 致盲（敌方或正视友方）
    for (const a of actors) {
      if (!a.alive || a.isPlayer) continue;
      const head = new THREE.Vector3(a.position.x, a.position.y + 1.5, a.position.z);
      const dist = head.distanceTo(fl.pos);
      if (dist < 25 && this.world.hasLineOfSight(head, fl.pos, false)) {
        const selfTeamMul = a.id === fl.ownerId ? 0.0 : (a.team === fl.team ? 0.25 : 1.0);
        if (selfTeamMul > 0) {
          a.blindTimer = Math.max(a.blindTimer || 0, 2.35 * selfTeamMul * (1 - dist / 32));
        }
      }
    }
  }

  /**
   * 彩弹破障手雷爆炸伤害
   */
  handleGrenadeExplode(gr, actors, applyDamageFn) {
    this.audio.playShot('sniper', 0.65);
    const radius = 5.8;
    for (const a of actors) {
      if (!a.alive) continue;
      const dist = Math.hypot(a.position.x - gr.pos.x, a.position.z - gr.pos.z);
      if (dist <= radius) {
        const dmg = Math.round(78 * (1 - dist / (radius * 1.15)));
        if (dmg > 4) {
          const teamMul = (a.team === gr.team && a.id !== gr.ownerId) ? 0.25 : 1.0;
          applyDamageFn(gr.ownerId, a.id, Math.round(dmg * teamMul), 'body', '彩弹破障');
        }
      }
    }
  }

  /**
   * 天眼雷达飞镖脉冲扫描：透视暴露 26m 内有视线（不计烟雾）的敌方特工
   */
  handleReconPulse(rc, actors, onReveal) {
    this.audio.playSkill('recon');
    let count = 0;
    for (const a of actors) {
      if (!a.alive || a.team === rc.team) continue;
      const head = new THREE.Vector3(a.position.x, a.position.y + 1.4, a.position.z);
      if (head.distanceTo(rc.pos) <= 27 && this.world.hasLineOfSight(rc.pos, head, false)) {
        a.revealedTimer = Math.max(a.revealedTimer || 0, 2.4);
        count++;
      }
    }
    if (count > 0 && onReveal) onReveal(count, rc.team);
  }

  update(dt, playerActor, actors, onTripwireTrigger) {
    // 技能冷却自动回复（死斗模式自动充能，爆破模式每回合也会刷新）
    for (const k of ['E', 'Q', 'C']) {
      const s = this.slots[k];
      if (!s) continue;
      if (s.cdLeft > 0) {
        s.cdLeft = Math.max(0, s.cdLeft - dt);
        if (s.cdLeft === 0 && s.charges < s.maxCharges) {
          s.charges++;
          if (s.charges < s.maxCharges) s.cdLeft = s.cooldown;
        }
      }
    }

    // 致盲衰减
    if (this.flashBlindness > 0) {
      this.flashBlindness = Math.max(0, this.flashBlindness - dt * 0.58);
    }

    // 纳米修复回复
    if (this.healRemaining > 0 && playerActor && playerActor.alive) {
      const add = Math.min(this.healRemaining, this.healRate * dt);
      playerActor.hp = Math.min(100, playerActor.hp + add);
      this.healRemaining -= add;
      if (playerActor.hp >= 100) this.healRemaining = 0;
    }

    // 声波绊线触发检测
    for (const tw of this.world.tripwires) {
      if (tw.triggered) continue;
      for (const a of actors) {
        if (!a.alive || a.team === tw.team) continue;
        const d = Math.hypot(a.position.x - tw.pos.x, a.position.z - tw.pos.z);
        if (d <= tw.r) {
          tw.triggered = true;
          a.revealedTimer = Math.max(a.revealedTimer || 0, 4.0);
          a.concussTimer = Math.max(a.concussTimer || 0, 2.5);
          this.audio.playSkill('recon');
          if (onTripwireTrigger) onTripwireTrigger(a, tw);
          break;
        }
      }
    }
  }
}
