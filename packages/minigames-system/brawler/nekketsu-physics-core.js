/**
 * 通用热血系列 2.5D 物理与打击感内核（Nekketsu Physics Core v2.0）
 * 面向未来全系列复用：热血进行曲 / 热血足球 / 热血篮球 / 热血躲避球 / 热血格斗传说 / 热血物语
 *
 * 核心能力：
 * 1. 多地面材质摩擦与惯性预设（asphalt / track / grass / sand / water / ice / ring）
 * 2. 真实加减速动量 + 急停刹车滑步（Dash Skid Braking + 球鞋摩擦烟尘）
 * 3. 6 帧输入预缓冲（Jump Buffer）+ 5 帧离台土狼时间（Coyote Time），彻底告别吃操作
 * 4. 顿帧冻结（Hitstop）+ 微震屏（Screen Shake）+ 受击抖动（Shudder），重现 FC 热血扎实打击感
 * 5. 角色间 2.5D 物理推挤分离 + 踩头二段弹跳（Head-Stomp Bounce）+ 人体保龄球连锁撞飞（Domino Body-Bowling）
 * 6. 撞墙高速反弹（Wall Rebound）+ 落地按跳起身受身（Quick Tech-Roll）+ 像素粒子系统（尘烟/水花/火星）
*/

export const PHYSICS_CONSTANTS = {
  GRAVITY: 0.27,
  JUMP_VZ: 4.72,
  DASH_TAP_WINDOW: 16,
  JUMP_BUFFER_FRAMES: 6,
  COYOTE_FRAMES: 5,
  BODY_RADIUS: 9.5,
  HEAD_STOMP_VZ: 4.55,
  TECH_ROLL_WINDOW: 10,
};

export const SURFACE_PRESETS = {
  asphalt: { accel: 0.42, decel: 0.34, skidDecel: 0.14, speedMult: 1.0, bounce: 0.42 },
  track:   { accel: 0.48, decel: 0.38, skidDecel: 0.16, speedMult: 1.03, bounce: 0.45 },
  grass:   { accel: 0.38, decel: 0.32, skidDecel: 0.15, speedMult: 0.98, bounce: 0.38 },
  sand:    { accel: 0.26, decel: 0.44, skidDecel: 0.22, speedMult: 0.80, bounce: 0.20 },
  ice:     { accel: 0.12, decel: 0.06, skidDecel: 0.05, speedMult: 1.05, bounce: 0.50 },
  ring:    { accel: 0.46, decel: 0.36, skidDecel: 0.15, speedMult: 1.0, bounce: 0.46 },
};

export function createHitstopState() {
  return {
    freezeFrames: 0,
    shakeFrames: 0,
    shakeAmp: 0,
    shakeX: 0,
    shakeY: 0,
  };
}

export function triggerHitstop(hs, freezeFrames = 3, shakeAmp = 2.0, shakeFrames = 6) {
  if (!hs) return;
  hs.freezeFrames = Math.max(hs.freezeFrames, freezeFrames);
  hs.shakeFrames = Math.max(hs.shakeFrames, shakeFrames);
  hs.shakeAmp = Math.max(hs.shakeAmp, shakeAmp);
}

export function stepHitstop(hs) {
  if (!hs) return false;
  if (hs.shakeFrames > 0) {
    hs.shakeFrames--;
    const decay = hs.shakeFrames / 8;
    hs.shakeX = Math.round((Math.random() * 2 - 1) * hs.shakeAmp * Math.min(1, decay + 0.35));
    hs.shakeY = Math.round((Math.random() * 2 - 1) * hs.shakeAmp * Math.min(1, decay + 0.35));
    if (hs.shakeFrames === 0) {
      hs.shakeAmp = 0;
      hs.shakeX = 0;
      hs.shakeY = 0;
    }
  } else {
    hs.shakeX = 0;
    hs.shakeY = 0;
  }

  if (hs.freezeFrames > 0) {
    hs.freezeFrames--;
    return true; // 本帧处于顿帧冻结状态
  }
  return false;
}

export function spawnDustPuff(particles, x, y, z = 0, vx = 0, count = 3, color = '#f2ede0') {
  if (!particles) return;
  for (let i = 0; i < count; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 3,
      z: z + Math.random() * 3,
      vx: vx + (Math.random() - 0.5) * 0.8,
      vz: 0.35 + Math.random() * 0.55,
      size: 2 + Math.floor(Math.random() * 3),
      color,
      timer: 10 + Math.floor(Math.random() * 8),
      maxTimer: 18,
    });
  }
}

export function stepParticles(particles) {
  if (!particles) return;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.z = Math.max(0, p.z + p.vz);
    p.vx *= 0.90;
    p.vz *= 0.92;
    p.timer--;
    if (p.timer <= 0) particles.splice(i, 1);
  }
}

export function getEventSurface(ev) {
  if (!ev) return SURFACE_PRESETS.asphalt;
  if (ev.eventId === 1) return SURFACE_PRESETS.track;
  if (ev.eventId === 2) return SURFACE_PRESETS.asphalt;
  if (ev.eventId === 3) return SURFACE_PRESETS.ring;
  return SURFACE_PRESETS.asphalt;
}

/**
 * 真实地面动量加速 + 急停刹车滑步（Dash Skid Braking）
 * 当高速冲刺中突然拉反方向时，触发 10 帧刹车滑步并扬起球鞋白烟
*/
export function applyGroundMomentum(f, moveX, moveY, walkSpd, dashSpd, conveyorVx, surface, particles) {
  const s = surface || SURFACE_PRESETS.asphalt;

  // 正在急停滑步中：持续摩擦减速 + 冒白烟
  if (f.state === 'skid') {
    f.skidTimer = (f.skidTimer || 0) - 1;
    f.vx *= (1 - s.skidDecel);
    f.vy *= 0.72;
    if (f.skidTimer % 3 === 0) {
      spawnDustPuff(particles, f.x + f.facing * 5, f.y, f.z, -f.vx * 0.25, 2, '#f8f5ec');
    }
    if (f.skidTimer <= 0 || Math.abs(f.vx) < 0.35) {
      f.state = moveX !== 0 ? 'walk' : 'idle';
      f.isDashing = false;
      f.skidTimer = 0;
    }
    return true;
  }

  // 检测冲刺中急停反向 → 触发热血经典「刹车滑步」
  if (f.isDashing && moveX !== 0 && moveX === -f.facing && Math.abs(f.vx) >= walkSpd * 1.15) {
    f.state = 'skid';
    f.skidTimer = 11;
    f.isDashing = false;
    spawnDustPuff(particles, f.x + f.facing * 6, f.y, f.z, f.facing * 0.6, 4, '#fffaf0');
    return true;
  }

  if (moveX === 0) {
    f.isDashing = false;
  } else if (moveX !== f.facing) {
    f.isDashing = false;
    f.facing = moveX > 0 ? 1 : -1;
  }

  const targetVx = moveX * (f.isDashing ? dashSpd : walkSpd) * s.speedMult + (conveyorVx || 0);
  const targetVy = moveY * walkSpd * 0.65 * s.speedMult;
  const rateX = moveX !== 0 ? s.accel : s.decel;
  f.vx += (targetVx - f.vx) * Math.min(1, rateX);
  if (Math.abs(f.vx) < 0.08 && moveX === 0 && !conveyorVx) f.vx = 0;
  f.vy += (targetVy - f.vy) * Math.min(1, s.accel * 1.15);
  if (Math.abs(f.vy) < 0.06 && moveY === 0) f.vy = 0;
  return false;
}

/**
 * 角色间物理交互：
 * 1. 软圆柱防重叠推挤（站立/行走角色不糊成一团）
 * 2. 踩头二段弹跳（Head-Stomp Bounce，下落踩中对手头顶弹起 + 搞笑 4 伤踩头）
 * 3. 人体保龄球连锁撞飞（Domino Body-Bowling，被击飞的人撞倒沿途路人）
*/
export function resolveFighterBodyPhysics(fighters, ev, particles, floatingTexts, audio, hitstop) {
  const R = PHYSICS_CONSTANTS.BODY_RADIUS;

  for (let i = 0; i < fighters.length; i++) {
    const a = fighters[i];
    if (a.eliminated || a.carriedBySlot !== null) continue;

    for (let j = i + 1; j < fighters.length; j++) {
      const b = fighters[j];
      if (b.eliminated || b.carriedBySlot !== null) continue;
      if ((a.roomIdx || 0) !== (b.roomIdx || 0)) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distXY = Math.hypot(dx, dy * 1.5);

      // 1) 人体保龄球连锁撞飞（Domino Body-Bowling!）
      const aFlying = a.state === 'knockback' && Math.abs(a.vx) > 1.75;
      const bFlying = b.state === 'knockback' && Math.abs(b.vx) > 1.75;
      if ((aFlying !== bFlying) && distXY < 15 && Math.abs(a.z - b.z) < 20) {
        const proj = aFlying ? a : b;
        const victim = aFlying ? b : a;
        if (
          victim.state !== 'knockback' &&
          victim.state !== 'down' &&
          victim.state !== 'ko' &&
          victim.invulnTimer <= 0 &&
          victim.superArmorTimer <= 0
        ) {
          victim.climbingPole = -1;
          victim.climbingLadder = -1;
          victim.state = 'knockback';
          victim.vx = Math.sign(proj.vx || 1) * Math.max(2.1, Math.abs(proj.vx) * 0.82);
          victim.vz = 2.8;
          victim.hp = Math.max(1, victim.hp - 6);
          victim.invulnTimer = 24;
          victim.downTimer = 28;
          victim.shudderTimer = 6;
          victim.hitFlashTimer = 9;
          proj.vx *= 0.68;
          audio?.sfxHit(false, 2);
          if (proj.isHuman || victim.isHuman) triggerHitstop(hitstop, 4, 2.5, 6);
          spawnDustPuff(particles, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, victim.z + 10, 0, 5, '#ffe588');
          continue;
        }
      }

      // 2) 踩头二段弹跳（Head-Stomp Bounce!）
      if (distXY < 13) {
        const tryStomp = (top, bot) => {
          if (
            top.vz < -0.55 &&
            top.z >= bot.z + 16 &&
            top.z <= bot.z + 30 &&
            (top.state === 'jump' || top.state === 'jump_kick') &&
            bot.state !== 'down' &&
            bot.state !== 'ko' &&
            bot.invulnTimer <= 0 &&
            bot.climbingPole < 0 &&
            (bot.climbingLadder ?? -1) < 0
          ) {
            const stompDir = (top.x >= bot.x ? 1 : -1) || 1;
            top.vz = PHYSICS_CONSTANTS.HEAD_STOMP_VZ;
            top.vx = stompDir * Math.max(2.1, Math.abs(top.vx));
            top.z = bot.z + 25;
            top.state = 'jump';
            bot.hp = Math.max(0, bot.hp - 4);
            bot.lastHitBySlot = top.slot;
            if (bot.hp <= 0) {
              bot.state = 'ko';
              bot._pendingKoCreditBy = top.slot;
            } else {
              bot.state = 'hit';
              bot.vx = -stompDir * 1.8;
              bot.stunTimer = 10;
              bot.invulnTimer = 36;
            }
            bot.shudderTimer = 5;
            bot.hitFlashTimer = 7;
            audio?.sfxJump();
            if (top.isHuman || bot.isHuman) triggerHitstop(hitstop, 3, 1.5, 4);
            spawnDustPuff(particles, bot.x, bot.y, bot.z + 24, 0, 4, '#ffffff');
            floatingTexts?.push({
              x: bot.x,
              y: bot.y,
              z: bot.z + 34,
              text: '踩头弹跳!',
              color: '#7ef4ff',
              timer: 26,
              maxTimer: 26,
            });
            return true;
          }
          return false;
        };
        if (tryStomp(a, b) || tryStomp(b, a)) continue;
      }

      // 3) 站立/奔跑角色软物理防重叠分离（不推挤爬杆/爬梯/倒地角色，且在 EV3 绝不因静态推挤把人推出悬崖）
      if (
        Math.abs(a.z - b.z) < 16 &&
        a.climbingPole < 0 &&
        b.climbingPole < 0 &&
        (a.climbingLadder ?? -1) < 0 &&
        (b.climbingLadder ?? -1) < 0 &&
        a.state !== 'down' &&
        b.state !== 'down' &&
        a.state !== 'ko' &&
        b.state !== 'ko' &&
        distXY < R * 1.45
      ) {
        const nx = distXY > 0.01 ? dx / distXY : (i % 2 === 0 ? 1 : -1);
        const ny = distXY > 0.01 ? (dy * 1.5) / distXY : 0;
        const push = (R * 1.45 - distXY) * 0.22;
        const minSafeY = ev.eventId === 3 ? ev.ringTopY + 1 : ev.yMin;
        const maxSafeY = ev.eventId === 3 ? ev.ringBottomY - 1.5 : ev.yMax;
        const minSafeX = ev.eventId === 3 ? ev.ringLeft + 4 : 12;
        const maxSafeX = ev.eventId === 3 ? ev.ringRight - 4 : (ev.stageLength || 500) - 12;
        a.x = Math.max(minSafeX, Math.min(maxSafeX, a.x - nx * push));
        b.x = Math.max(minSafeX, Math.min(maxSafeX, b.x + nx * push));
        a.y = Math.max(minSafeY, Math.min(maxSafeY, a.y - ny * push * 0.45));
        b.y = Math.max(minSafeY, Math.min(maxSafeY, b.y + ny * push * 0.45));
      }
    }
  }
}

/**
 * 撞墙高速反弹（Wall Rebound / 壁咚弹回）
*/
export function applyWallRebound(f, minX, maxX, particles, floatingTexts, audio, hitstop) {
  if (f.state !== 'knockback') return false;
  if ((f.x <= minX + 1 && f.vx < -2.3) || (f.x >= maxX - 1 && f.vx > 2.3)) {
    const dir = f.x <= minX + 1 ? 1 : -1;
    f.vx = dir * Math.min(3.0, Math.abs(f.vx) * 0.56);
    f.vz = Math.max(f.vz, 2.2);
    f.hp = Math.max(1, f.hp - 4);
    f.shudderTimer = 6;
    audio?.sfxHit(false);
    if (f.isHuman) triggerHitstop(hitstop, 3, 2.2, 5);
    spawnDustPuff(particles, f.x, f.y, f.z + 12, dir * 0.8, 5, '#ffe588');
    floatingTexts?.push({
      x: f.x + dir * 10,
      y: f.y,
      z: f.z + 28,
      text: '撞墙反弹 -4',
      color: '#ff9266',
      timer: 26,
      maxTimer: 26,
    });
    return true;
  }
  return false;
}
