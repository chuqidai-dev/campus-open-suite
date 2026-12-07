/**
 * 北航热血大运动会 · 2.5D (X/Y/Z) 物理与动作状态机（接入通用 Nekketsu Physics Core v2.0）
 * 特性：动量加速/急停刹车滑步、6帧跳跃预缓冲、5帧土狼时间、落地挤压尘烟、撞墙反弹、落地受身、爬杆、游泳、拾投
*/
import { computeDerivedStats, isSpecialAllowedInEvent, SPECIAL_SKILLS } from './buaa-pvp-config.js';
import { triggerSpecialMove, SPECIAL_CHARGE_FRAMES } from './buaa-combat.js';
import { getFighterRoom, getRoomForIndex } from './buaa-events.js';
import {
  PHYSICS_CONSTANTS,
  applyGroundMomentum,
  applyWallRebound,
  getEventSurface,
  spawnDustPuff,
  triggerHitstop,
} from './nekketsu-physics-core.js';
import { stepFighterEmoteTimers, triggerFighterEmote } from './nekketsu-emotes.js';

const GRAVITY = PHYSICS_CONSTANTS.GRAVITY;
const JUMP_VZ = PHYSICS_CONSTANTS.JUMP_VZ;
const DASH_TAP_WINDOW = PHYSICS_CONSTANTS.DASH_TAP_WINDOW;

export function createEmptyInput() {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    punch: false,
    kick: false,
    kickOnly: false,
    pickup: false,
    jump: false,
    guard: false,
    special: false,
    leftPressed: false,
    rightPressed: false,
    punchPressed: false,
    kickPressed: false,
    kickOnlyPressed: false,
    pickupPressed: false,
    jumpPressed: false,
    specialPressed: false,
  };
}

export function markFighterEliminated(f, ev, floatingTexts = null, reasonText = '淘汰!', fighters = null, weapons = null) {
  if (f.eliminated) return;
  f.hp = 0;
  f.state = 'ko';
  f.eliminated = true;
  if (f.heldWeaponId !== null) {
    if (weapons) {
      const w = weapons.find((item) => item.id === f.heldWeaponId);
      if (w && w.heldBySlot === f.slot) {
        w.heldBySlot = null;
        w.thrownBySlot = null;
        w.z = Math.max(0, f.z) + 4;
      }
    }
    f.heldWeaponId = null;
  }
  if (f.heldFighterSlot !== null) {
    const vic = fighters ? fighters[f.heldFighterSlot] : null;
    if (vic && vic.carriedBySlot === f.slot) {
      vic.carriedBySlot = null;
      vic.carryEscape = 0;
      vic.state = 'knockback';
      vic.vz = 1.8;
    }
    f.heldFighterSlot = null;
  }
  if (f.carriedBySlot !== null) {
    const holder = fighters ? fighters[f.carriedBySlot] : null;
    if (holder && holder.heldFighterSlot === f.slot) holder.heldFighterSlot = null;
    f.carriedBySlot = null;
    f.carryEscape = 0;
  }
  if (ev) {
    ev.eliminatedCount = (ev.eliminatedCount || 0) + 1;
    // 第1个出局是第4名，第2个出局是第3名，第3个出局是第2名
    f.eliminatedRank = Math.max(2, 5 - ev.eliminatedCount);
  }
  if (floatingTexts) {
    floatingTexts.push({
      roomIdx: f.roomIdx || 0,
      x: f.x,
      y: f.y,
      z: Math.max(0, f.z) + 28,
      text: reasonText,
      color: '#ff5e5e',
      timer: 56,
      maxTimer: 56,
    });
  }
}

export function getGroundFloorZ(ev, x, y, currentZ, roomIdx = null) {
  let floorZ = 0;
  let inWater = false;
  let inPit = false;
  let onMound = false;
  let onConveyor = 0;

  if (ev.eventId === 3) {
    const insideRing = x >= ev.ringLeft && x <= ev.ringRight && y >= ev.ringTopY && y <= ev.ringBottomY;
    return { floorZ: insideRing ? ev.ringZ : 0, inWater: false, inPit: !insideRing, onMound: false, onConveyor: 0 };
  }

  const room = getRoomForIndex(ev, roomIdx === null ? (ev.activeRoomIdx || 0) : roomIdx);
  const obs = room?.obstacles || ev.obstacles || [];
  for (const ob of obs) {
    const xPad = (ob.kind === 'roof' || ob.kind === 'platform' || ob.kind === 'slope') ? 2 : 0;
    if (x >= ob.x - xPad && x <= ob.x + ob.w + xPad && y >= ob.yMin && y <= ob.yMax) {
      if (ob.kind === 'roof' || ob.kind === 'wall' || ob.kind === 'platform') {
        // 一楼折返天花板已限高 z<=28，故 snapTol=9 (z>=35) 既杜绝一楼吸顶作弊，又保留二楼跨台跳跃的边缘容错
        const snapTol = ob.solidCeiling ? 9 : 10;
        if (currentZ >= ob.h - snapTol) floorZ = Math.max(floorZ, ob.h);
      } else if (ob.kind === 'slope') {
        // 1:1 原版连续斜向阶梯 / 水闸 45° 斜滑道（支持从 zLeft 平滑过渡至 zRight）
        const t = Math.max(0, Math.min(1, (x - ob.x) / Math.max(1, ob.w)));
        const sz = Math.round((ob.zLeft ?? 0) + ((ob.zRight ?? ob.h ?? 32) - (ob.zLeft ?? 0)) * t);
        if (currentZ >= sz - 12) {
          floorZ = Math.max(floorZ, sz);
          if (ob.slideVx && currentZ <= sz + 3) onConveyor = ob.slideVx;
        }
      } else if (ob.kind === 'mound') {
        const halfW = Math.max(1, ob.w * 0.5);
        const cx = ob.x + halfW;
        const t = Math.max(0, 1 - Math.abs(x - cx) / halfW);
        const mz = Math.round((ob.h || 18) * Math.sin(t * Math.PI * 0.5));
        if (currentZ >= mz - 12) {
          floorZ = Math.max(floorZ, mz);
          if (currentZ <= mz + 2 && t > 0.08) onMound = true;
        }
      } else if (ob.kind === 'conveyor') {
        const baseZ = ob.baseZ || 0;
        if (currentZ >= baseZ - 6 && currentZ <= baseZ + 12) {
          floorZ = Math.max(floorZ, baseZ + (ob.h || 2));
          onConveyor = ob.vx ?? -0.8;
        }
      } else if (ob.kind === 'ceiling_spring') {
        // 1:1 原版 EV1 R01/R05 悬空弹簧：一楼跳起撞底会弹落，二楼（z>=38）从上方踩中则作为弹性跳桥托住
        if (currentZ >= 38) {
          floorZ = Math.max(floorZ, 42);
        }
      } else if (ob.kind === 'sunken_trap') {
        // 1:1 原版 EV1 R06 暗室伪装洋红「陷」字塌陷积水暗坑：起跳越过无伤，踩上即塌陷落入 z=-12 暗水坑游泳脱困
        if (currentZ <= 3) {
          floorZ = Math.min(floorZ, ob.depthZ ?? -12);
          inWater = true;
        }
      } else if (ob.kind === 'water') {
        if (currentZ <= 6) inWater = true;
      } else if (ob.kind === 'pit' || ob.kind === 'hole') {
        if (currentZ <= 4) inPit = true;
      }
    }
  }
  if (floorZ > 6 && !onMound) {
    inWater = false;
    inPit = false;
  }
  return { floorZ, inWater, inPit, onMound, onConveyor };
}

export function stepFighterPhysics(f, input, ev, fighters, weapons, floatingTexts, audio, onBallHit, particles = null, hitstop = null) {
  // 帧首双向引用不变量自愈：杜绝背人/持物选手受击、出房、冲线或淘汰后产生任何悬空槽位锁死
  if (f.heldFighterSlot !== null) {
    const vic = fighters[f.heldFighterSlot];
    if (!vic || vic.eliminated || vic.roomExited || vic.finished || vic.carriedBySlot !== f.slot) {
      f.heldFighterSlot = null;
    }
  }
  if (f.heldWeaponId !== null) {
    const hw = weapons.find((x) => x.id === f.heldWeaponId);
    if (!hw || !hw.active || hw.heldBySlot !== f.slot) {
      f.heldWeaponId = null;
    }
  }
  if (f.eliminated || f.roomExited || (f.roomEntryDelay || 0) > 0) return;

  const pvpD = computeDerivedStats(f.pvpStats);
  const surface = getEventSurface(ev);
  f.animTimer++;
  if (f.finished) {
    if (f.heldFighterSlot !== null) {
      const vic = fighters[f.heldFighterSlot];
      if (vic && vic.carriedBySlot === f.slot) {
        vic.carriedBySlot = null;
        vic.carryEscape = 0;
        vic.state = 'knockback';
        vic.vx = -f.facing * 1.2;
        vic.vz = 1.8;
      }
      f.heldFighterSlot = null;
    }
    f.vx *= 0.8;
    f.vy = 0;
    f.state = 'victory';
    if (f.z > 0) {
      f.vz -= GRAVITY;
      const { floorZ } = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
      f.z = Math.max(floorZ, f.z + f.vz);
      if (f.z <= floorZ) f.vz = 0;
    }
    return;
  }
  if (f.invulnTimer > 0) f.invulnTimer--;
  if (f.specialCdFrames > 0 && ev.countdownFrames === 0 && !ev.eventDone) f.specialCdFrames--;
  if (f.specialFailHintCd > 0) f.specialFailHintCd--;
  if (f.landingWindowTimer > 0) f.landingWindowTimer--;
  if (f.specialBufferTimer > 0) f.specialBufferTimer--;
  if (f.ladderRegrabCd > 0) f.ladderRegrabCd--;
  if (f.poleRegrabCd > 0) f.poleRegrabCd--;
  if (f.attackCooldownFrames > 0) f.attackCooldownFrames--;
  if (f.superArmorTimer > 0) f.superArmorTimer--;
  if (f.afterimageTimer > 0) f.afterimageTimer--;
  if (f.landSquashTimer > 0) f.landSquashTimer--;
  if (f.shudderTimer > 0) f.shudderTimer--;
  if (f.hitFlashTimer > 0) f.hitFlashTimer--;
  if (f.hitSquashTimer > 0) f.hitSquashTimer--;
  if (f.comboWindowTimer > 0) {
    f.comboWindowTimer--;
    if (f.comboWindowTimer === 0) f.comboStep = 0;
  }
  stepFighterEmoteTimers(f);
  if (f.jumpBufferTimer > 0) f.jumpBufferTimer--;
  if (f.pickupBufferTimer > 0) f.pickupBufferTimer--;
  if (f.coyoteTimer > 0) f.coyoteTimer--;
  if (input.jumpPressed) f.jumpBufferTimer = PHYSICS_CONSTANTS.JUMP_BUFFER_FRAMES;
  if (input.pickupPressed) f.pickupBufferTimer = 8;
  if (f.speedBuffTimer > 0) {
    f.speedBuffTimer--;
    if (f.speedBuffTimer === 0) f.powerBonus = 0;
  }

  if (f.carriedBySlot !== null) {
    const holder = fighters[f.carriedBySlot];
    if (!holder || holder.eliminated || holder.roomExited || holder.finished || holder.inWater || holder.state === 'knockback' || holder.state === 'ko') {
      if (holder && holder.heldFighterSlot === f.slot) holder.heldFighterSlot = null;
      f.carriedBySlot = null;
      f.carryEscape = 0;
      f.state = 'knockback';
      f.vz = 2.0;
    } else {
      // 原版被举起蹬腿挣扎机制：连按跳跃/拳/脚可加速挣脱，或对手久举不扔（约 1.8 秒）自动挣脱翻身落地
      f.carryEscape = (f.carryEscape || 0) + 1 + ((input.jumpPressed || input.punchPressed || input.kickPressed) ? 14 : 0);
      if (f.carryEscape >= 108) {
        holder.heldFighterSlot = null;
        f.carriedBySlot = null;
        f.carryEscape = 0;
        f.state = 'jump';
        f.vz = 3.2;
        f.vx = -holder.facing * 2.1;
        f.invulnTimer = 22;
        audio.sfxJump?.();
        floatingTexts?.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 18, text: '挣脱!', color: '#7ef7b4', timer: 26, maxTimer: 26 });
        return;
      }
      const cRoom = getFighterRoom(ev, f);
      const wiggle = Math.floor(f.animTimer / 4) % 2 === 0 ? -1 : 1;
      f.x = holder.x + wiggle;
      f.y = holder.y;
      f.z = holder.z + 28;
      if (cRoom?.uTurnX && !f.uTurnPassed && f.x < cRoom.uTurnX) {
        f.z = Math.min(f.z, 26);
      }
      f.facing = holder.facing;
      return;
    }
  } else {
    f.carryEscape = 0;
  }

  if (f.tapTimer > 0) {
    f.tapTimer--;
    if (f.tapTimer === 0) f.lastTapDir = 0;
  }

  if (ev.countdownFrames > 0 || ev.eventDone) {
    if (ev.eventDone && f.hp <= 0 && !f.eliminated) {
      markFighterEliminated(f, ev, floatingTexts, ev.eventId === 3 ? 'K.O. 淘汰!' : '体力耗尽·淘汰!', fighters);
    }
    f.vx *= 0.8;
    f.vy = 0;
    const { floorZ } = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
    if (f.z > floorZ || f.vz !== 0) {
      f.vz -= GRAVITY;
      f.z = Math.max(floorZ, f.z + f.vz);
      if (f.z <= floorZ) {
        f.z = floorZ;
        f.vz = 0;
      }
    }
    return;
  }

  if (f.state === 'ko') {
    f.vx *= 0.85;
    if (!f.eliminated) {
      markFighterEliminated(f, ev, floatingTexts, ev.eventId === 3 ? 'K.O. 淘汰!' : '体力耗尽·淘汰!', fighters);
    }
    return;
  }

  if (f.state === 'hit') {
    f.x += f.vx;
    f.vx *= 0.84;
    const hitEnv = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
    if (f.z > hitEnv.floorZ || f.vz > 0) {
      f.vz -= GRAVITY;
      f.z = Math.max(hitEnv.floorZ, f.z + f.vz);
      if (f.z <= hitEnv.floorZ) f.vz = 0;
    }
    f.stunTimer--;
    if (f.stunTimer <= 0) f.state = f.z > hitEnv.floorZ + 1 ? 'jump' : 'idle';
    clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
    return;
  }

  if (f.state === 'knockback') {
    const prevKbZ = f.z;
    const kbRoom = getFighterRoom(ev, f);
    f.x += f.vx;
    f.y += f.vy;
    f.vy *= 0.96;
    // 1.42× 干脆击飞重力：告别慢动作气球飘浮，形成劲道平射与扎实砸垫感
    f.vz -= GRAVITY * 1.42;
    f.z += f.vz;
    if (kbRoom?.uTurnX && !f.uTurnPassed && f.x < kbRoom.uTurnX && f.z > 28) {
      f.z = 28;
      if (f.vz > 0) f.vz = -0.4;
    }

    // 1:1 原版 EV3 操场高台：后侧护栏与左右两侧绿铁丝网护墙（y <= ringBottomY - fenceGap）实心阻挡反弹，仅前缘悬崖敞开可轰下淘汰
    if (ev.eventId === 3 && f.z >= ev.ringZ - 4) {
      const fenceMaxY = ev.ringBottomY - (ev.fenceFrontGap ?? 10);
      if (f.y <= ev.ringTopY + 1 && f.vy < -0.2) {
        f.y = ev.ringTopY + 1;
        f.vy = -f.vy * 0.65;
        ev._ropeBounceTimer = 8;
        audio.sfxBodySlam?.(false);
      }
      if (f.y <= fenceMaxY && ((f.x <= ev.ringLeft + 3 && f.vx < 0) || (f.x >= ev.ringRight - 3 && f.vx > 0))) {
        const dir = f.x <= ev.ringLeft + 3 ? 1 : -1;
        f.x = dir > 0 ? ev.ringLeft + 4 : ev.ringRight - 4;
        f.vx = dir * Math.max(1.7, Math.abs(f.vx) * 0.58);
        f.vz = Math.max(f.vz, 1.3);
        ev._ropeBounceTimer = 10;
        audio.sfxBodySlam?.(false);
        spawnDustPuff(particles, f.x, f.y, f.z + 10, dir * 0.6, 3, '#b8f5c8');
      }
    }

    const { floorZ } = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
    if (f.z <= floorZ) {
      const impactVz = Math.abs(f.vz);
      f.z = floorZ;
      f.landSquashTimer = 6;
      spawnDustPuff(particles, f.x, f.y, floorZ, -f.vx * 0.25, 5, '#ede6d6');
      // 高手起身受身（Quick Tech-Roll）：弹地瞬间按跳键立刻翻身站起
      if (f.hp > 0 && f.jumpBufferTimer > 0 && ev.eventId !== 3) {
        f.jumpBufferTimer = 0;
        f.vz = 3.1;
        f.vx *= 0.45;
        f.state = 'jump';
        f.invulnTimer = 20;
        audio.sfxJump();
        clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
        return;
      }
      if (impactVz > (f.hp <= 0 ? 2.6 : 1.45)) {
        f.vz = impactVz * surface.bounce * 0.85;
        f.vx *= 0.64;
        if (audio.sfxBodySlam) audio.sfxBodySlam(impactVz > 2.2);
        else audio.sfxHit(false);
        if (f.isHuman || Math.abs(f.vx) > 2.0) triggerHitstop(hitstop, 0, 2.2, 5);
      } else {
        if (Math.abs(f.vx) > 1.2 && audio.sfxBodySlam) audio.sfxBodySlam(false);
        f.vz = 0;
        f.vx = 0;
        f.vy = 0;
        if (f.hp <= 0) {
          f.downTimer = 9999;
          markFighterEliminated(f, ev, floatingTexts, ev.eventId === 3 ? 'K.O. 淘汰!' : '体力耗尽·淘汰!', fighters);
        } else {
          f.state = 'down';
          f.downTimer = 26;
        }
      }
    }
    clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
    return;
  }

  if (f.state === 'down') {
    const downEnv = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
    if (f.z > downEnv.floorZ || f.vz > 0) {
      f.vz -= GRAVITY;
      f.z = Math.max(downEnv.floorZ, f.z + f.vz);
      if (f.z <= downEnv.floorZ) f.vz = 0;
      clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
    }
    f.downTimer--;
    if (f.downTimer <= 0) {
      f.state = f.z > downEnv.floorZ + 1 ? 'jump' : 'idle';
      f.invulnTimer = 24;
    }
    return;
  }

  // 体育馆爬杆攀爬（Event 2）
  if (f.climbingPole >= 0 && ev.eventId === 2) {
    const pole = ev.poles[f.climbingPole];
    f.x = pole.x;
    f.y = pole.y;
    f.vx = 0;
    f.vy = 0;
    f.vz = 0;

    if (input.up) {
      f.z = Math.min(pole.topZ, f.z + pvpD.climbSpd);
      f.state = 'climb';
    } else if (input.down) {
      f.z = Math.max(0, f.z - pvpD.climbSpd * 1.3);
      if (f.z <= 1) {
        f.climbingPole = -1;
        f.state = 'idle';
        return;
      }
    }

    if (input.jumpPressed || (input.punchPressed && input.kickPressed)) {
      f.poleRegrabSlot = f.climbingPole;
      f.poleRegrabCd = 12;
      f.climbingPole = -1;
      f.state = 'jump';
      f.vz = 3.2;
      f.vx = (input.left ? -1 : input.right ? 1 : f.x < ev.ballX ? 1 : -1) * 2.2;
      audio.sfxJump();
      return;
    }

    // 爬杆中按拾取/扔下键(E / L1)支持直接喝冰泉药水或朝彩球/对手投掷手持器械
    if (f.heldWeaponId !== null && (input.pickupPressed || (f.pickupBufferTimer || 0) > 0)) {
      const wPole = weapons.find((item) => item.id === f.heldWeaponId);
      if (wPole) {
        f.pickupBufferTimer = 0;
        if (wPole.kind === 'potion') {
          f.hp = Math.min(f.maxHp, f.hp + 48);
          f.speedBuffTimer = 240;
          f.powerBonus = 6;
          wPole.active = false;
          wPole.heldBySlot = null;
          f.heldWeaponId = null;
          audio.sfxDrinkPotion ? audio.sfxDrinkPotion() : audio.sfxScore();
          triggerFighterEmote(f, 'star', 60, 'happy');
          return;
        }
        if (input.left && !input.right) f.facing = -1;
        else if (input.right && !input.left) f.facing = 1;
        else f.facing = f.x < ev.ballX ? 1 : -1;
        throwHeldWeapon(f, wPole, audio, ev);
        f.state = 'climb';
        return;
      }
    }

    if ((input.punchPressed || input.kickPressed || input.kickOnlyPressed) && f.state !== 'punch' && f.state !== 'kick' && f.attackCooldownFrames <= 0) {
      if (input.left && !input.right) f.facing = -1;
      else if (input.right && !input.left) f.facing = 1;
      else f.facing = f.x < ev.ballX ? 1 : -1;
      f.attackCooldownFrames = 20;

      // 1:1 原版紧邻双杆（间距仅 24px）：优先跨杆/同杆踹落身旁争顶对手，若登顶且身旁无纠缠则猛砸彩球
      let hitClimber = false;
      for (const other of fighters) {
        if (
          other.slot !== f.slot &&
          !other.eliminated &&
          other.climbingPole >= 0 &&
          Math.abs(other.x - f.x) <= 28 &&
          Math.abs(other.z - f.z) < 22
        ) {
          other.climbingPole = -1;
          other.state = 'knockback';
          const pushDir = other.x > f.x ? 1 : other.x < f.x ? -1 : (other.slot % 2 === 0 ? -1 : 1);
          other.vx = pushDir * 2.4;
          other.vz = 2.6;
          const wasOtherAlive = other.hp > 0;
          other.hp = Math.max(0, other.hp - Math.round(pvpD.normDmg * 0.72));
          other.lastHitBySlot = f.slot;
          if (wasOtherAlive && other.hp === 0) {
            other._pendingKoCreditBy = f.slot;
            audio.sfxKO?.();
          }
          audio.sfxHit(false);
          hitClimber = true;
        }
      }
      if (!hitClimber && f.z >= pole.topZ - 12 && !ev.ballBroken) {
        f.state = 'punch';
        f.stateTimer = 14;
        onBallHit(f);
      } else {
        f.state = (input.kickPressed || input.kickOnlyPressed) ? 'kick' : 'punch';
        f.stateTimer = 11;
        if (!hitClimber) audio.sfxPunch();
      }
    }
    if (f.state === 'punch' || f.state === 'kick') {
      f.stateTimer--;
      if (f.stateTimer <= 0) f.state = 'climb';
    }
    return;
  }

  // 房间内钢梯攀爬（Event 0 下水道/桥墩 & Event 1 障碍屋双层折返梯）
  const fRoom = getFighterRoom(ev, f);
  const roomObs = fRoom?.obstacles || ev.obstacles || [];
  if ((f.climbingLadder ?? -1) >= 0 && (ev.eventId === 0 || ev.eventId === 1)) {
    const lad = roomObs[f.climbingLadder];
    if (!lad || lad.kind !== 'ladder') {
      f.climbingLadder = -1;
      f.state = 'idle';
    } else {
      const topZ = lad.topZ || lad.h || 40;
      f.x = lad.x + lad.w * 0.5;
      f.y = Math.max(lad.yMin, Math.min(lad.yMax, f.y));
      f.vx = 0;
      f.vy = 0;
      f.vz = 0;
      f.inWater = false;

      const topPlat = roomObs.find(
        (o) => (o.kind === 'platform' || o.kind === 'roof') && Math.abs((o.h || 0) - topZ) <= 5 &&
               ((typeof lad.topSnapX === 'number' && lad.topSnapX >= o.x - 6 && lad.topSnapX <= o.x + o.w + 6) ||
                (f.x >= o.x - 10 && f.x <= o.x + o.w + 10))
      );
      if (input.up) {
        f.z = Math.min(topZ, f.z + pvpD.climbSpd * 1.15);
        f.state = 'climb';
        if (topPlat) {
          const safeY = Math.max((topPlat.yMin ?? lad.yMin) + 4, Math.min((topPlat.yMax ?? lad.yMax) - 4, f.y));
          f.y += (safeY - f.y) * 0.24;
        }
        if (f.z >= topZ - 1.5) {
          f.z = topZ;
          if (typeof lad.topSnapX === 'number') {
            f.x = lad.topSnapX;
          }
          // 登顶时将 Y 精准对齐至目标二楼高台/屋顶安全区内，100% 稳稳卡脚绝不踏空摔回一楼
          if (topPlat) {
            f.y = Math.max((topPlat.yMin ?? lad.yMin) + 3, Math.min((topPlat.yMax ?? lad.yMax) - 3, f.y));
          }
          if (fRoom?.uTurnX && f.x >= fRoom.uTurnX - 18) {
            f.uTurnPassed = true;
          }
          f.climbingLadder = -1;
          f.ladderRegrabCd = 12;
          f.state = 'idle';
          return;
        }
      } else if (input.down) {
        f.z = Math.max(0, f.z - pvpD.climbSpd * 1.3);
        f.state = 'climb';
        if (f.z <= 1) {
          f.climbingLadder = -1;
          f.ladderRegrabCd = 10;
          f.state = 'idle';
          return;
        }
      }
      if (input.jumpPressed || (input.punchPressed && input.kickPressed)) {
        f.climbingLadder = -1;
        f.ladderRegrabCd = 16;
        f.jumpBufferTimer = 0;
        f.state = 'jump';
        f.vz = 3.6;
        f.vx = (input.left ? -1 : input.right ? 1 : f.facing) * 2.2;
        audio.sfxJump();
        return;
      }
      if (input.punchPressed || input.kickPressed) {
        audio.sfxPunch();
        for (const other of fighters) {
          if (
            other.slot !== f.slot &&
            (other.roomIdx || 0) === (f.roomIdx || 0) &&
            other.climbingLadder === f.climbingLadder &&
            Math.abs(other.z - f.z) < 24
          ) {
            other.climbingLadder = -1;
            other.state = 'knockback';
            other.vx = (other.slot % 2 === 0 ? -1 : 1) * 2.2;
            other.vz = 2.6;
            other.hp = Math.max(1, other.hp - Math.round(pvpD.normDmg * 0.7));
            audio.sfxHit(false);
          }
        }
      }
      return;
    }
  }

  const curEnvForAtk = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
  if (
    f.state === 'punch' ||
    f.state === 'kick' ||
    f.state === 'weapon_swing' ||
    f.state === 'special' ||
    f.state === 'throw' ||
    f.state === 'pickup'
  ) {
    // 街机命中取消（Hit-Cancel）：第 1、2 段拳脚打中对手后按下一击，无需苦等收招即可丝滑衔接三连击（兼容 z=20 擂台与二楼高台）
    const canComboCancel =
      (f.state === 'punch' || f.state === 'kick') &&
      f.hitConfirmed &&
      (f.comboStep || 1) < 3 &&
      f.stateTimer <= 9 &&
      f.z <= curEnvForAtk.floorZ + 2;
    if (canComboCancel && (input.punchPressed || input.kickOnlyPressed || input.kickPressed)) {
      const nextStep = Math.min(3, (f.comboStep || 1) + 1);
      const isKickNext = !!(input.kickOnlyPressed || (input.kickPressed && !input.punchPressed));
      if (input.right && !input.left) f.facing = 1;
      else if (input.left && !input.right) f.facing = -1;
      f.comboStep = nextStep;
      f.comboWindowTimer = 26;
      f.state = isKickNext ? 'kick' : 'punch';
      f.activeMoveId = nextStep >= 3 ? (isKickNext ? 0x29 : 0x22) : (isKickNext ? 0x28 : 0x23);
      const dur = nextStep >= 3 ? 16 : (isKickNext ? 14 : 12);
      f.stateTimer = dur;
      f.attackMaxTimer = dur;
      f.attackCooldownFrames = nextStep >= 3 ? Math.max(12, pvpD.atkIntervalFrames) : 6;
      f.hitConfirmed = false;
      f.vx = f.facing * (nextStep >= 3 ? 2.1 : 1.25);
      audio.sfxPunch();
      clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
      return;
    }

    f.stateTimer--;
    // 蓄力系必杀允许按住 □(拳) 起手蓄力不丢帧：出拳硬直期间若持续按住拳/必杀键，继续累加蓄力进度
    const skInAtk = SPECIAL_SKILLS[f.pvpSkillId] || SPECIAL_SKILLS.dragon_feet;
    if (
      f.state === 'punch' &&
      isSpecialAllowedInEvent(ev) &&
      (skInAtk.conditionType === 'charge' || skInAtk.conditionType === 'charge_or_landing') &&
      f.heldWeaponId === null &&
      f.heldFighterSlot === null &&
      f.specialCdFrames <= 0 &&
      (input.punch || input.special)
    ) {
      f.chargeFrames = Math.min(SPECIAL_CHARGE_FRAMES + 18, (f.chargeFrames || 0) + 1);
    }
    f.x += f.vx;
    f.vx *= f.state === 'special' ? 0.94 : 0.78;
    if (f.z > 0 || f.vz > 0) {
      const prevAtkZ = f.z;
      f.vz -= GRAVITY;
      f.z += f.vz;
      if (fRoom?.uTurnX && !f.uTurnPassed && f.x < fRoom.uTurnX && f.z > 28) {
        f.z = 28;
        if (f.vz > 0) f.vz = -0.4;
      }
      const { floorZ } = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
      if (f.z <= floorZ) {
        f.z = floorZ;
        f.vz = 0;
      }
    }
    if (f.stateTimer <= 0) {
      const endEnv = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
      const endInWater = endEnv.inWater && f.z <= Math.max(2, endEnv.floorZ + 3);
      f.inWater = endInWater;
      f.state = endInWater ? 'swim' : (f.z > endEnv.floorZ + 1 ? 'jump' : 'idle');
      f.activeSpecialLabel = '';
      f.isDashing = false;
    }
    clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
    return;
  }

  const env = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
  const wasInWater = Boolean(f.inWater);
  const waterSurfZ = env.floorZ < 0 ? env.floorZ + 3 : Math.max(2, env.floorZ + 3);
  f.inWater = f.vz <= 0.2 && env.inWater && f.z <= waterSurfZ;
  if (f.inWater && !wasInWater) {
    f.z = env.floorZ;
    f.vz = 0;
    audio.sfxSplash?.();
    spawnDustPuff(particles, f.x, f.y, Math.max(0, env.floorZ + 2), 0, 5, '#b8f4ff');
  }
  if (f.inWater && f.heldFighterSlot !== null) {
    const vic = fighters[f.heldFighterSlot];
    if (vic && vic.carriedBySlot === f.slot) {
      vic.carriedBySlot = null;
      vic.carryEscape = 0;
      vic.state = 'knockback';
      vic.vx = f.facing * 1.6;
      vic.vz = 1.6;
    }
    f.heldFighterSlot = null;
  }

  // 仅当主动按格挡键时才架盾，且架盾中支持左右方向键灵活转身迎击身后对手
  if (input.guard && f.z <= env.floorZ + 1 && !f.inWater) {
    if (input.right && !input.left) f.facing = 1;
    else if (input.left && !input.right) f.facing = -1;
    f.state = 'guard';
    f.vx *= 0.6;
    f.vy = 0;
    f.isDashing = false;
    return;
  } else if (f.state === 'guard') {
    f.state = 'idle';
  }

  // 绿园镜湖 / 管廊暗渠 / 泳池房 / 塌陷暗水坑完整水中交互物理：
  // 支持水中抓梯（含死胡同右+跳辅助）、水中捡/扔道具与喝冰泉、水中挥拳蹬踢互搏、海豚跳上岸
  if (f.inWater) {
    if ((ev.eventId === 0 || ev.eventId === 1) && f.heldFighterSlot === null && (f.ladderRegrabCd || 0) <= 0) {
      for (let li = 0; li < roomObs.length; li++) {
        const lad = roomObs[li];
        if (lad.kind !== 'ladder') continue;
        const deadEndWaterAssist = Boolean(lad.deadEndClimb && input.right && input.jumpPressed && f.x >= lad.x - 12);
        if (
          (input.up || deadEndWaterAssist) &&
          f.x >= lad.x - 12 &&
          f.x <= lad.x + lad.w + 12 &&
          f.y >= lad.yMin - 14 &&
          f.y <= Math.max(lad.yMax + 14, (fRoom?.yMax ?? 190) + 2)
        ) {
          f.climbingLadder = li;
          f.x = lad.x + lad.w * 0.5;
          f.y = Math.max(lad.yMin + 4, Math.min(lad.yMax - 4, f.y));
          f.z = Math.max(6, f.z);
          f.jumpBufferTimer = 0;
          f.inWater = false;
          f.state = 'climb';
          return;
        }
      }
    }

    const waterMoveX = (input.right ? pvpD.swimSpd : 0) - (input.left ? pvpD.swimSpd : 0);
    const waterMoveY = (input.down ? pvpD.swimSpd * 0.65 : 0) - (input.up ? pvpD.swimSpd * 0.65 : 0);
    if (waterMoveX > 0) f.facing = 1;
    else if (waterMoveX < 0) f.facing = -1;

    // 1) 水中拾取或投掷道具 / 仰头喝冰泉
    const hasWaterPickup = Boolean(input.pickupPressed || (f.pickupBufferTimer || 0) > 0);
    if (f.heldWeaponId !== null) {
      const wHeld = weapons.find((item) => item.id === f.heldWeaponId);
      if (wHeld && wHeld.kind === 'potion' && (input.punchPressed || hasWaterPickup)) {
        f.pickupBufferTimer = 0;
        f.hp = Math.min(f.maxHp, f.hp + 48);
        f.speedBuffTimer = 240;
        f.powerBonus = 6;
        wHeld.active = false;
        wHeld.heldBySlot = null;
        f.heldWeaponId = null;
        audio.sfxDrinkPotion ? audio.sfxDrinkPotion() : audio.sfxScore();
        triggerFighterEmote(f, 'star', 60, 'happy');
        return;
      }
      if (wHeld && (hasWaterPickup || ((wHeld.kind === 'bomb' || wHeld.kind === 'rock' || wHeld.kind === 'tire') && input.punchPressed))) {
        f.pickupBufferTimer = 0;
        throwHeldWeapon(f, wHeld, audio, ev);
        return;
      }
    } else if (hasWaterPickup && f.heldFighterSlot === null) {
      let bestW = null, bestWD = Infinity;
      for (const w of weapons) {
        if (!w.active || (w.brokenTimer || 0) > 0 || w.heldBySlot !== null || w.thrownBySlot !== null) continue;
        if ((w.roomIdx || 0) !== (f.roomIdx || 0)) continue;
        if (Math.abs(w.x - f.x) < 22 && Math.abs(w.y - f.y) < 15 && Math.abs(w.z - f.z) < 18) {
          const d = Math.hypot(w.x - f.x, w.y - f.y);
          if (d < bestWD) { bestWD = d; bestW = w; }
        }
      }
      if (bestW) {
        f.pickupBufferTimer = 0;
        bestW.heldBySlot = f.slot;
        f.heldWeaponId = bestW.id;
        f.state = 'pickup';
        f.stateTimer = 7;
        audio.sfxPickup();
        return;
      }
    }

    // 2) 水中近战挥拳 / 挥棒 / 蹬水踢（让水道与泳池混战同样干脆爽快）
    const isAbWaterJump = input.punch && input.kick && (input.punchPressed || input.kickPressed);
    if (!isAbWaterJump && (input.punchPressed || input.kickPressed || input.kickOnlyPressed) && f.attackCooldownFrames <= 0) {
      if (f.heldWeaponId !== null && input.punchPressed) {
        f.state = 'weapon_swing';
        f.activeMoveId = 0x17;
        f.stateTimer = 14;
        f.attackMaxTimer = 14;
      } else {
        const isK = Boolean(input.kickOnlyPressed || (input.kickPressed && !input.punchPressed));
        f.state = isK ? 'kick' : 'punch';
        f.activeMoveId = isK ? 0x28 : 0x23;
        f.stateTimer = 12;
        f.attackMaxTimer = 12;
      }
      f.comboStep = 2;
      f.attackCooldownFrames = 10;
      f.hitConfirmed = false;
      f.vx = f.facing * 1.15;
      f.vy = waterMoveY * 0.5;
      spawnDustPuff(particles, f.x + f.facing * 6, f.y, Math.max(0, f.z + 2), f.facing * 0.5, 3, '#b8f4ff');
      audio.sfxPunch();
      return;
    }

    f.state = 'swim';
    f.isDashing = false;
    f.vx = waterMoveX;
    f.vy = waterMoveY;
    f.x += f.vx;
    f.y += f.vy;

    if (input.jumpPressed || isAbWaterJump) {
      // 若处于暗室下沉式积水坑（floorZ < 0），跃起赋予充足初速直接跳上岸面 z=0
      f.vz = env.floorZ < 0 ? JUMP_VZ * 1.14 : JUMP_VZ * 0.95;
      f.z = env.floorZ + 4;
      f.inWater = false;
      f.state = 'jump';
      audio.sfxJump();
    }
    clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
    return;
  }

  // 16 帧双击冲刺窗口
  if (f.z <= env.floorZ + 0.5) {
    if (input.rightPressed) {
      if (f.lastTapDir === 1 && f.tapTimer > 0) {
        f.isDashing = true;
        f.tapTimer = 0;
      } else {
        f.lastTapDir = 1;
        f.tapTimer = DASH_TAP_WINDOW;
      }
    } else if (input.leftPressed) {
      if (f.lastTapDir === -1 && f.tapTimer > 0) {
        f.isDashing = true;
        f.tapTimer = 0;
      } else {
        f.lastTapDir = -1;
        f.tapTimer = DASH_TAP_WINDOW;
      }
    }
  }

  const buffMult = (f.speedBuffTimer > 0 ? 1.22 : 1.0) * (env.onMound ? 0.74 : 1.0);
  const walkSpeed = pvpD.moveSpd * buffMult;
  const dashSpeed = pvpD.dashSpd * buffMult;
  const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const onGround = f.z <= env.floorZ + 0.8;
  if (onGround) f.coyoteTimer = PHYSICS_CONSTANTS.COYOTE_FRAMES;

  // 抓房间钢梯攀爬（死胡同梯全纵深宽容吸附；非死胡同可选梯在横向疾跑微调 Y 时防误吸；跳离梯子带短暂防重吸保护）
  if ((ev.eventId === 0 || ev.eventId === 1) && f.heldFighterSlot === null && (f.ladderRegrabCd || 0) <= 0) {
    for (let li = 0; li < roomObs.length; li++) {
      const lad = roomObs[li];
      if (lad.kind !== 'ladder') continue;
      const topZ = lad.topZ || lad.h || 40;
      const isHorizDashingPast = onGround && !lad.deadEndClimb && f.isDashing && (input.left || input.right);
      const nearLadX = isHorizDashingPast
        ? (f.x >= lad.x - 4 && f.x <= lad.x + lad.w + 4)
        : (f.x >= lad.x - 13 && f.x <= lad.x + lad.w + 13);
      const nearLadY = isHorizDashingPast
        ? (f.y >= lad.yMin - 6 && f.y <= Math.min(lad.yMax, (lad.visualFootY ?? lad.yMax) - 4))
        : (f.y >= lad.yMin - 14 && f.y <= Math.max(lad.yMax + 16, (fRoom?.yMax ?? 190) + 2));
      const deadEndAssist = Boolean(lad.deadEndClimb && input.right && input.jumpPressed && f.x >= lad.x - 10);
      if (f.z < topZ - 6 && nearLadX && nearLadY && (input.up || deadEndAssist)) {
        f.climbingLadder = li;
        f.x = lad.x + lad.w * 0.5;
        f.y = Math.max(lad.yMin + 4, Math.min(lad.yMax - 4, f.y));
        f.z = Math.max(4, f.z);
        f.jumpBufferTimer = 0;
        f.state = 'climb';
        f.isDashing = false;
        return;
      }
      // 站在二楼梯口正上方（兼容顶面井道梯与屋顶侧挂 topSnapX 梯）纯按「下」时，顺畅抓梯向下爬（不干扰横向二楼跑动）
      const nearTopX =
        (f.x >= lad.x - 10 && f.x <= lad.x + lad.w + 10) ||
        (typeof lad.topSnapX === 'number' && Math.abs(f.x - lad.topSnapX) <= 14);
      const nearTopY = f.y >= (lad.deckYMin ?? lad.yMin) - 8 && f.y <= lad.yMax + 10;
      const atLadderTop = onGround && Math.abs(f.z - topZ) <= 5 && nearTopX && nearTopY;
      if (atLadderTop && input.down && !input.left && !input.right) {
        f.climbingLadder = li;
        f.x = lad.x + lad.w * 0.5;
        f.y = Math.max(lad.yMin + 4, Math.min(lad.yMax - 4, f.y));
        f.z = Math.max(4, topZ - 5);
        f.jumpBufferTimer = 0;
        f.state = 'climb';
        f.isDashing = false;
        return;
      }
    }
  }

  // 抓木杆攀爬（支持走到杆下按【上】，也支持高空跨杆跳跃按【上】精准换杆）
  if (ev.eventId === 2 && input.up && f.heldFighterSlot === null) {
    let bestPi = -1;
    let bestDx = 999;
    for (let pi = 0; pi < ev.poles.length; pi++) {
      if ((f.poleRegrabCd || 0) > 0 && f.poleRegrabSlot === pi) continue;
      const pole = ev.poles[pi];
      if (f.z > pole.topZ - 2) continue;
      const dx = Math.abs(f.x - pole.x);
      if (dx < 14 && Math.abs(f.y - pole.y) < 16 && dx < bestDx) {
        bestDx = dx;
        bestPi = pi;
      }
    }
    if (bestPi >= 0) {
      const pole = ev.poles[bestPi];
      f.climbingPole = bestPi;
      f.x = pole.x;
      f.y = pole.y;
      f.z = Math.max(4, Math.min(pole.topZ, f.z));
      f.vx = 0;
      f.vz = 0;
      f.state = 'climb';
      f.isDashing = false;
      return;
    }
  }

  let isSkidding = false;
  if (onGround) {
    // 冲刺起步瞬间扬起尘烟
    const wasDashing = f.isDashing;
    isSkidding = applyGroundMomentum(f, moveX, moveY, walkSpeed, dashSpeed, env.onConveyor, surface, particles);
    if (f.isDashing && !wasDashing) {
      spawnDustPuff(particles, f.x - f.facing * 5, f.y, f.z, -f.facing * 0.7, 3, '#f6f2e8');
    } else if (f.isDashing && f.animTimer % 6 === 0) {
      spawnDustPuff(particles, f.x - f.facing * 6, f.y, f.z, -f.facing * 0.4, 1, '#f2ede0');
    }
  } else {
    if (moveX !== 0) f.facing = moveX > 0 ? 1 : -1;
    f.vx = f.vx * 0.96 + moveX * 0.14;
    f.vy = moveY * walkSpeed * 0.48;
  }

  const abJump = input.punch && input.kick && (input.punchPressed || input.kickPressed);
  if ((f.jumpBufferTimer > 0 || abJump) && (onGround || f.coyoteTimer > 0)) {
    f.jumpBufferTimer = 0;
    f.coyoteTimer = 0;
    f.vz = JUMP_VZ + (f.isDashing ? 0.48 : 0) + (f.pvpStats.spd - 5) * 0.08;
    f.z = env.floorZ + 1;
    f.state = 'jump';
    spawnDustPuff(particles, f.x, f.y, env.floorZ, 0, 4, '#f8f5ec');
    audio.sfxJump();
    return;
  }

  // =========================================================================
  // 1:1 原版 FC《热血进行曲》必杀技真实条件判定（仅赛事 3 操场擂台解锁）
  // - 着地瞬间按键（State 0x08 落地 14 帧窗）: 爆魔龙神脚 / 爆弹重拳
  // - 空中按键（跳跃半空/最高点）: 龙尾岚风脚 / 道具魔术
  // - 按住蓄力（长按 △ 或 □ >= 0.40s 松开或蓄满）: 气功震波 / 爆弹重拳
  // - 方向键+拳/踢 或 双击疾跑+按键: 马赫拳 / 马赫脚 / 铁头功 / 人间鱼雷 / 音速冲刺
  // =========================================================================
  const skCfg = SPECIAL_SKILLS[f.pvpSkillId] || SPECIAL_SKILLS.dragon_feet;
  const allowSp = isSpecialAllowedInEvent(ev);
  const isChargeSkill = allowSp && (skCfg.conditionType === 'charge' || skCfg.conditionType === 'charge_or_landing');

  // 1) 按住蓄力计数（仅赛事 3 的蓄力系必杀：按住 △/U 或按住 □/J 蓄力，满 24 帧松开释放，按住起手绝不误弹失败提示，仅短按提前松手时温和提示）
  if (isChargeSkill && onGround && !f.inWater && f.heldWeaponId === null && f.heldFighterSlot === null && f.specialCdFrames <= 0) {
    const holdingCharge = Boolean(input.special || input.punch);
    if (holdingCharge) {
      if (input.specialPressed) f._chargeFromSpecial = true;
      f.chargeFrames = Math.min(SPECIAL_CHARGE_FRAMES + 18, (f.chargeFrames || 0) + 1);
      if (f.chargeFrames >= 10 && f.chargeFrames % 5 === 0) {
        spawnDustPuff(particles, f.x + (Math.random() - 0.5) * 10, f.y, f.z + 8, 0, 1, f.chargeFrames >= SPECIAL_CHARGE_FRAMES ? '#ffe85c' : '#9ee8ff');
      }
      if (f.chargeFrames === SPECIAL_CHARGE_FRAMES && f.isHuman) {
        audio.sfxScore?.();
        floatingTexts?.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 34, text: '蓄力完成!松开释放', color: '#ffe85c', timer: 24, maxTimer: 24 });
      }
    } else if ((f.chargeFrames || 0) >= SPECIAL_CHARGE_FRAMES) {
      f._chargeFromSpecial = false;
      // 松开按键立即轰出蓄力必杀
      if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
      f.chargeFrames = 0;
    } else {
      if ((f.chargeFrames || 0) > 0 && f._chargeFromSpecial && f.isHuman && (f.specialFailHintCd || 0) <= 0) {
        f.specialFailHintCd = 44;
        floatingTexts?.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 34, text: skCfg.conditionFailHint, color: '#ffe57f', timer: 40, maxTimer: 40 });
      }
      f._chargeFromSpecial = false;
      f.chargeFrames = 0;
    }
  } else {
    f._chargeFromSpecial = false;
    f.chargeFrames = 0;
  }

  // 2) 独立必杀键（△ / U / Shift）及着地必杀预缓冲：下落接近地面时提前按必杀可自动锁存至触地 0 延迟瞬发
  const isLandingSkill = allowSp && (skCfg.conditionType === 'landing' || skCfg.conditionType === 'charge_or_landing');
  if (isLandingSkill && !onGround && f.vz < 0 && f.z - env.floorZ <= 28 && f.specialCdFrames <= 0 && (input.specialPressed || input.punchPressed)) {
    f.specialBufferTimer = 10;
  }
  if (isLandingSkill && onGround && (f.landingWindowTimer || 0) > 0 && (f.specialBufferTimer || 0) > 0 && f.specialCdFrames <= 0 && f.heldFighterSlot === null && f.heldWeaponId === null) {
    f.specialBufferTimer = 0;
    if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
  }
  if (input.specialPressed) {
    if (!allowSp) {
      triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, { notifyFail: true }, fighters);
    } else if (isChargeSkill) {
      // 爆弹重拳支持着地瞬间瞬发；地面正常按住 △/U 开始蓄力不弹误报，空中误按才温和提示
      if (skCfg.conditionType === 'charge_or_landing' && (f.landingWindowTimer || 0) > 0) {
        f._chargeFromSpecial = false;
        if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
      } else if (!onGround && (f.specialBufferTimer || 0) <= 0 && f.isHuman && (f.specialFailHintCd || 0) <= 0) {
        f.specialFailHintCd = 44;
        floatingTexts?.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 34, text: skCfg.conditionFailHint, color: '#ffe57f', timer: 40, maxTimer: 40 });
      }
    } else if ((f.specialBufferTimer || 0) <= 0) {
      const canHoldSp = skCfg.conditionType === 'air_or_holding' || (skCfg.id === 'human_torpedo' && f.heldFighterSlot !== null);
      if (canHoldSp || (f.heldFighterSlot === null && f.heldWeaponId === null)) {
        if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, { notifyFail: true }, fighters)) return;
      }
    }
  }

  // 3) 原版 FC 自然搓招触发（赛事 3 中直接用 方向+拳/踢、空中按拳/踢、着地瞬间按拳、疾跑按拳 也能原汁原味搓出必杀）
  if (allowSp && f.specialCdFrames <= 0 && f.heldFighterSlot === null && f.heldWeaponId === null) {
    if (skCfg.conditionType === 'air' && !onGround && (input.punchPressed || input.kickPressed || input.kickOnlyPressed)) {
      if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
    } else if ((skCfg.conditionType === 'landing' || skCfg.conditionType === 'charge_or_landing') && (f.landingWindowTimer || 0) > 0 && input.punchPressed) {
      if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
    } else if (skCfg.conditionType === 'dir_punch' && onGround && (input.left || input.right) && input.punchPressed) {
      if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
    } else if (skCfg.conditionType === 'dir_kick' && onGround && (input.left || input.right) && (input.kickPressed || input.kickOnlyPressed)) {
      if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
    } else if (skCfg.conditionType === 'dash_or_dir' && onGround && (f.isDashing || input.left || input.right) && (input.kickPressed || input.kickOnlyPressed)) {
      if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
    } else if (skCfg.conditionType === 'dash' && onGround && f.isDashing && input.punchPressed) {
      if (triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, env, {}, fighters)) return;
    }
  }

  // 投掷已举起的对手（支持 J/K/E 任意攻击或拾扔键触发大力度过肩摔，按上/下可斜向把对手朝擂台前缘悬崖摔下去）
  if (f.heldFighterSlot !== null && (input.punchPressed || input.kickPressed || input.kickOnlyPressed || input.pickupPressed)) {
    if (input.right && !input.left) f.facing = 1;
    else if (input.left && !input.right) f.facing = -1;
    const victim = fighters[f.heldFighterSlot];
    if (victim) {
      victim.carriedBySlot = null;
      victim.state = 'knockback';
      victim.vx = f.facing * (4.2 + (f.pvpStats?.atk ?? 6) * 0.14);
      victim.vy = input.down ? 2.2 : input.up ? -1.8 : (ev.eventId === 3 ? 0.9 : 0);
      victim.vz = 3.1;
      const raceThrowScale = ev.eventId === 0 ? 0.36 : ev.eventId === 1 ? 0.52 : 1.0;
      const dmg = Math.max(1, Math.round(pvpD.normDmg * 0.92 * pvpD.weapMult * 0.68 * raceThrowScale));
      const wasVicAlive = victim.hp > 0;
      victim.hp = Math.max(0, victim.hp - dmg);
      victim.lastHitBySlot = f.slot;
      if (wasVicAlive && victim.hp === 0) {
        victim._pendingKoCreditBy = f.slot;
        victim.vz = 2.4;
        audio.sfxKO?.();
      }
      victim.shudderTimer = 8;
      if (f.isHuman || victim.isHuman) triggerHitstop(hitstop, 5, 2.8, 6);
      audio.sfxHit(true, 3);
    }
    f.heldFighterSlot = null;
    f.state = 'throw';
    f.stateTimer = 14;
    return;
  }

  // 空中跳跃投掷手持道具 / 空中仰头喝冰泉（还原热血系列经典起跳飞掷爆弹/轮胎/球棍手感）
  if (f.z > env.floorZ + 2 && f.heldWeaponId !== null) {
    const wAir = weapons.find((item) => item.id === f.heldWeaponId);
    if (wAir) {
      if (wAir.kind === 'potion' && (input.punchPressed || input.pickupPressed)) {
        f.hp = Math.min(f.maxHp, f.hp + 48);
        f.speedBuffTimer = 240;
        f.powerBonus = 6;
        wAir.active = false;
        f.heldWeaponId = null;
        audio.sfxDrinkPotion ? audio.sfxDrinkPotion() : audio.sfxScore();
        triggerFighterEmote(f, 'star', 60, 'happy');
        return;
      }
      if (input.pickupPressed || ((wAir.kind === 'bomb' || wAir.kind === 'rock' || wAir.kind === 'tire') && input.punchPressed)) {
        throwHeldWeapon(f, wAir, audio, ev);
        return;
      }
    }
  }

  // 空中飞踢
  if (f.z > env.floorZ + 2 && (input.kickPressed || input.kickOnlyPressed || input.punchPressed)) {
    f.state = 'jump_kick';
    f.activeMoveId = 0x29;
    f.stateTimer = 18;
    f.hitConfirmed = false;
    f.vx = f.facing * Math.max(Math.abs(f.vx), 2.8);
    audio.sfxPunch();
    return;
  }

  // 2.5D 近战微吸附辅助：前方 36px 内有对手时，出招瞬间自动微调纵深对齐，彻底告别差 2px 挥空
  const findCloseMeleeTarget = () => {
    let best = null, bestD = 999;
    for (const o of fighters) {
      if (o.slot === f.slot || o.eliminated || o.roomExited || (o.roomEntryDelay || 0) > 0 || o.state === 'ko' || (o.roomIdx || 0) !== (f.roomIdx || 0)) continue;
      const dx = (o.x - f.x) * f.facing;
      const dy = Math.abs(o.y - f.y);
      if (dx >= -6 && dx <= 36 && dy <= 22 && dx + dy < bestD) {
        bestD = dx + dy;
        best = o;
      }
    }
    return best;
  };

  // 地面拳 / 挥道具 / 喝冰泉（支持刹车/转向瞬间立即向所按方向出拳）
  if (input.punchPressed && f.z <= env.floorZ + 2 && f.attackCooldownFrames <= 0) {
    if (input.right && !input.left) f.facing = 1;
    else if (input.left && !input.right) f.facing = -1;
    if (f.heldWeaponId !== null) {
      const w = weapons.find((item) => item.id === f.heldWeaponId);
      if (w && w.kind === 'potion') {
        const heal = 48;
        f.hp = Math.min(f.maxHp, f.hp + heal);
        f.speedBuffTimer = 240;
        f.powerBonus = 6;
        w.active = false;
        f.heldWeaponId = null;
        if (audio.sfxDrinkPotion) audio.sfxDrinkPotion();
        else audio.sfxScore();
        triggerFighterEmote(f, 'star', 60, 'happy');
        return;
      }
      if (w && (w.kind === 'bomb' || w.kind === 'rock' || w.kind === 'tire')) {
        throwHeldWeapon(f, w, audio, ev);
        return;
      }
      const nearT = findCloseMeleeTarget();
      if (nearT) f.vy = Math.max(-1.2, Math.min(1.2, (nearT.y - f.y) * 0.24));
      f.state = 'weapon_swing';
      f.activeMoveId = 0x17;
      f.stateTimer = 14;
      f.attackMaxTimer = 14;
      f.comboStep = 3;
      f.attackCooldownFrames = Math.min(13, Math.round(pvpD.atkIntervalFrames * 0.52));
      f.hitConfirmed = false;
      f.vx = f.facing * (f.isDashing ? 2.6 : 1.35);
      audio.sfxPunch();
      return;
    }

    const nearT = findCloseMeleeTarget();
    if (nearT) f.vy = Math.max(-1.1, Math.min(1.1, (nearT.y - f.y) * 0.24));
    const nextPunchStep = (f.comboWindowTimer || 0) > 0 && (f.comboStep || 0) < 3 ? (f.comboStep || 0) + 1 : 1;
    f.comboStep = f.isDashing ? 3 : nextPunchStep;
    f.comboWindowTimer = 26;
    f.state = 'punch';
    f.activeMoveId = f.comboStep >= 3 ? 0x22 : 0x23;
    const pDur = f.comboStep >= 3 ? 14 : 11;
    f.stateTimer = pDur;
    f.attackMaxTimer = pDur;
    f.attackCooldownFrames = f.comboStep >= 3 ? Math.min(12, Math.round(pvpD.atkIntervalFrames * 0.48)) : 6;
    f.hitConfirmed = false;
    f.vx = f.facing * (f.isDashing ? 2.8 : f.comboStep >= 3 ? 2.2 : f.comboStep === 2 ? 1.35 : 0.95);
    audio.sfxPunch();
    return;
  }

  // 独立拾取
  const hasEnemyClose = !!findCloseMeleeTarget();
  const canAutoKickPickup = !f.isDashing && Math.abs(f.vx) < 1.8 && !hasEnemyClose;
  const hasPickupIntent = Boolean(input.pickupPressed || (f.pickupBufferTimer || 0) > 0);
  const wantPickup = f.z <= env.floorZ + 2 && (hasPickupIntent || (input.kickPressed && !input.kickOnlyPressed && canAutoKickPickup));
  const wantKick = (input.kickOnlyPressed || input.kickPressed) && f.z <= env.floorZ + 2;

  if (wantPickup) {
    if (f.heldWeaponId !== null) {
      if (hasPickupIntent) {
        f.pickupBufferTimer = 0;
        const w = weapons.find((item) => item.id === f.heldWeaponId);
        if (w) {
          throwHeldWeapon(f, w, audio, ev);
          return;
        }
      }
    } else if (f.heldFighterSlot === null) {
      // 同时存在地面道具与倒地对手时，按真实距离就近拾取（仅空手时搜索地面目标，杜绝预缓冲覆盖已有持物造成孤儿武器）
      const pickRange = hasPickupIntent ? 20 : 12;
      let bestWep = null;
      let bestWepDist = Infinity;
      for (const w of weapons) {
        if (!w.active || (w.brokenTimer || 0) > 0 || w.heldBySlot !== null || w.thrownBySlot !== null) continue;
        if ((w.roomIdx || 0) !== (f.roomIdx || 0)) continue;
        if (Math.abs(w.x - f.x) < pickRange && Math.abs(w.y - f.y) < 14 && Math.abs(w.z - f.z) < 14) {
          const d = Math.hypot(w.x - f.x, w.y - f.y);
          if (d < bestWepDist) { bestWepDist = d; bestWep = w; }
        }
      }

      let bestDownFighter = null;
      let bestDownDist = Infinity;
      if (hasPickupIntent) {
        for (const other of fighters) {
          if (other.slot !== f.slot && !other.eliminated && !other.roomExited && !((other.roomEntryDelay || 0) > 0) && (other.roomIdx || 0) === (f.roomIdx || 0) && other.state === 'down' && other.carriedBySlot === null) {
            if (Math.abs(other.x - f.x) < 20 && Math.abs(other.y - f.y) < 16 && Math.abs(other.z - f.z) < 14) {
              const d = Math.hypot(other.x - f.x, other.y - f.y);
              if (d < bestDownDist) { bestDownDist = d; bestDownFighter = other; }
            }
          }
        }
      }

      if (bestDownFighter && bestDownDist <= bestWepDist) {
        f.pickupBufferTimer = 0;
        bestDownFighter.carriedBySlot = f.slot;
        f.heldFighterSlot = bestDownFighter.slot;
        f.state = 'pickup';
        f.stateTimer = 9;
        audio.sfxPickup();
        return;
      }
      if (bestWep) {
        f.pickupBufferTimer = 0;
        bestWep.heldBySlot = f.slot;
        f.heldWeaponId = bestWep.id;
        f.state = 'pickup';
        f.stateTimer = 7;
        audio.sfxPickup();
        return;
      }
    }
  }

  if (wantKick && f.attackCooldownFrames <= 0) {
    if (input.right && !input.left) f.facing = 1;
    else if (input.left && !input.right) f.facing = -1;
    const nearT = findCloseMeleeTarget();
    if (nearT) f.vy = Math.max(-1.1, Math.min(1.1, (nearT.y - f.y) * 0.24));
    const nextKickStep = (f.comboWindowTimer || 0) > 0 && (f.comboStep || 0) < 3 ? (f.comboStep || 0) + 1 : 1;
    f.comboStep = f.isDashing ? 3 : nextKickStep;
    f.comboWindowTimer = 26;
    f.state = 'kick';
    f.activeMoveId = f.comboStep >= 3 ? 0x29 : 0x28;
    const kDur = f.comboStep >= 3 ? 15 : 13;
    f.stateTimer = kDur;
    f.attackMaxTimer = kDur;
    f.attackCooldownFrames = f.comboStep >= 3 ? Math.min(13, Math.round(pvpD.atkIntervalFrames * 0.50)) : 7;
    f.hitConfirmed = false;
    f.vx = f.facing * (f.isDashing ? 2.9 : f.comboStep >= 3 ? 2.35 : f.comboStep === 2 ? 1.45 : 1.05);
    audio.sfxPunch();
    return;
  }

  f.x += f.vx;
  f.y += f.vy;
  // 先钳制房间边界再查脚下地面高度，彻底杜绝在二楼贴着北墙按「上」或爬梯登顶后短暂越出 rYMin 导致一脚踩空穿板摔回一楼
  const preYMin = fRoom?.yMin ?? ev.yMin;
  const preYMax = fRoom?.yMax ?? ev.yMax;
  const preW = fRoom?.width ?? ev.stageLength;
  f.y = Math.max(preYMin, Math.min(preYMax, f.y));
  f.x = Math.max(12, Math.min(preW - 12, f.x));
  // EV3 擂台地面走位前缘防失足必须在 getGroundFloorZ 之前钳制，否则高 SPD(10) 或冰泉加速走过 ringBottomY 当帧即会被重力吸下悬崖
  if (ev.eventId === 3 && f.state !== 'knockback' && f.state !== 'hit' && f.state !== 'special' && f.z >= ev.ringZ - 4 && f.z <= ev.ringZ + 2) {
    f.y = Math.max(ev.ringTopY, Math.min(ev.ringBottomY - 1, f.y));
  }

  const postMoveEnv = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
  if ((f.z > postMoveEnv.floorZ && !(onGround && f.vz <= 0 && f.z - postMoveEnv.floorZ <= 4.0)) || f.vz > 0) {
    const prevZ = f.z;
    f.vz -= GRAVITY;
    f.z += f.vz;
    // U 字双层折返房天花板 & 顶置三联银滚筒封顶防穿模（不卡一楼身位，仅限制向上穿天花板）
    if ((f.climbingLadder ?? -1) < 0) {
      if (fRoom?.uTurnX && !f.uTurnPassed && f.x < fRoom.uTurnX && f.z > 28) {
        f.z = 28;
        if (f.vz > 0) f.vz = -0.4;
      } else if (f.vz > 0) {
        for (const ob of roomObs) {
          if (ob.kind === 'overhead_roller' && prevZ < (ob.zMin ?? 22) + 4 && f.z > (ob.zMin ?? 22) && f.x >= ob.x - 2 && f.x <= ob.x + ob.w + 2 && f.y >= ob.yMin && f.y <= ob.yMax) {
            f.z = ob.zMin ?? 22;
            f.vz = -0.85;
            f.vx -= 0.45;
            audio.sfxBodySlam?.(false);
            spawnDustPuff(particles, f.x, f.y, f.z + 16, -0.8, 3, '#dce8f6');
            break;
          }
          if (ob.solidCeiling && prevZ < ob.h - 4 && f.z > ob.h - 15 && f.x >= ob.x - 2 && f.x <= ob.x + ob.w + 2 && f.y >= ob.yMin - 4 && f.y <= ob.yMax + 4) {
            f.z = ob.h - 15;
            f.vz = -0.4;
            break;
          }
        }
      }
    }
    const nextEnv = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
    if (f.z <= nextEnv.floorZ) {
      const impactVz = Math.abs(f.vz);
      f.z = nextEnv.floorZ;
      f.vz = 0;
      if (f.jumpBufferTimer > 0) {
        // 落地瞬间消耗 6 帧跳跃预缓冲：零延迟无缝起跳
        f.jumpBufferTimer = 0;
        f.coyoteTimer = 0;
        f.vz = JUMP_VZ + (f.isDashing ? 0.48 : 0) + (f.pvpStats.spd - 5) * 0.08;
        f.z = nextEnv.floorZ + 1;
        f.state = 'jump';
        spawnDustPuff(particles, f.x, f.y, nextEnv.floorZ, 0, 4, '#f8f5ec');
        audio.sfxJump();
      } else if (f.state === 'jump' || f.state === 'jump_kick') {
        // 原版疾跑跳跃手感：若落地时仍持续按住原冲刺方向键，无缝延续冲刺步伐，无需跨栏/跳台后反复重新双击
        const keepDash = Boolean(
          f.isDashing &&
          ((f.facing > 0 && input.right && !input.left) || (f.facing < 0 && input.left && !input.right))
        );
        f.isDashing = keepDash;
        f.state = keepDash ? 'dash' : 'idle';
        // 复刻原版 FC Bank 6 State 0x08 着地蹲起瞬间窗口（14帧内按拳/必杀可触发龙神脚/爆弹拳）
        f.landingWindowTimer = 14;
        if (isLandingSkill && (f.specialBufferTimer || 0) > 0 && f.specialCdFrames <= 0 && f.heldFighterSlot === null && f.heldWeaponId === null) {
          f.specialBufferTimer = 0;
          triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input, nextEnv);
        } else if (impactVz > 2.2) {
          f.landSquashTimer = 5;
          spawnDustPuff(particles, f.x, f.y, nextEnv.floorZ, 0, 3, '#f2ede0');
        }
      }
    }
  } else {
    f.z = postMoveEnv.floorZ;
    if (postMoveEnv.onMound && Math.abs(f.vx) > 0.6 && f.animTimer % 7 === 0) {
      spawnDustPuff(particles, f.x - f.facing * 4, f.y, f.z, -f.facing * 0.4, 2, '#e6c278');
    }
    if (!isSkidding) {
      if (moveX !== 0 || moveY !== 0) {
        f.state = f.isDashing ? 'dash' : 'walk';
      } else {
        f.state = 'idle';
      }
    }
  }

  clampAndCollideWorld(f, ev, floatingTexts, audio, particles, hitstop, fighters);
}

function throwHeldWeapon(f, w, audio, ev = null) {
  w.heldBySlot = null;
  w.thrownBySlot = f.slot;
  w.isDashThrow = f.isDashing;
  w.x = f.x + f.facing * 12;
  w.y = f.y;
  w.z = f.z + 18;
  const spd = 2.8 + (f.pvpStats?.tec ?? 6) * 0.14 + (f.isDashing ? 1.1 : 0);
  // EV2 爬杆打彩球：朝中央彩球方向投掷时自动赋予高抛狙击弧线，地面起跳远投也能精准轰击高空彩球与爬杆对手
  const aimAtBall = Boolean(ev && ev.eventId === 2 && !ev.ballBroken && (ev.ballX - f.x) * f.facing > 4 && Math.abs(ev.ballX - f.x) < 115);
  if (aimAtBall) {
    const distBall = Math.max(16, Math.abs(ev.ballX - w.x));
    w.vx = f.facing * Math.max(1.6, Math.min(3.4, distBall / 17));
    w.vy = (ev.ballY - w.y) * 0.06;
    w.vz = f.z > 10 ? 4.3 : 5.3;
  } else {
    w.vx = f.facing * spd;
    w.vy = 0;
    w.vz = w.kind === 'bomb' || w.kind === 'tire' ? 2.6 : 1.3;
  }
  // 爆弹初次掷出设 72 帧引信；若捡起残余引信爆弹二次反投，保底补足 32 帧安全出手时间，防贴脸秒炸
  if (w.kind === 'bomb') w.fuseTimer = w.fuseTimer === 0 ? 72 : Math.max(w.fuseTimer, 32);
  f.heldWeaponId = null;
  f.state = 'throw';
  f.stateTimer = 14;
  if (audio.sfxThrow) audio.sfxThrow();
  else audio.sfxPunch();
}

function clampAndCollideWorld(f, ev, floatingTexts, audio, particles = null, hitstop = null, fighters = null) {
  const room = getFighterRoom(ev, f);
  const rYMin = room?.yMin ?? ev.yMin;
  const rYMax = room?.yMax ?? ev.yMax;
  const rW = room?.width ?? ev.stageLength;
  const obs = room?.obstacles || ev.obstacles || [];

  f.y = Math.max(rYMin, Math.min(rYMax, f.y));
  const minX = 12;
  const maxX = rW - 12;
  f.x = Math.max(minX, Math.min(maxX, f.x));
  if (ev.eventId !== 3) {
    applyWallRebound(f, minX, maxX, particles, floatingTexts, audio, hitstop);
  }

  if (ev.eventId === 3) {
    // 1:1 原版 EV3 高台边界物理：
    // - 后沿（ringTopY）为实心围栏护墙；
    // - 左右两侧（ringLeft / ringRight，在 y <= ringBottomY - fenceFrontGap 区间内）为原版绿色菱形铁丝网护墙，阻挡不掉台
    // - 前沿（y > ringBottomY）与前左右敞角为无护栏悬崖：摔落台下（z <= 2）直接判定【场外淘汰】（绝非扣18血弹回）
    const fenceMaxY = ev.ringBottomY - (ev.fenceFrontGap ?? 10);
    if (f.z >= ev.ringZ - 6) {
      f.y = Math.max(ev.ringTopY, f.y);
      if (f.y <= fenceMaxY) {
        f.x = Math.max(ev.ringLeft + 4, Math.min(ev.ringRight - 4, f.x));
      }
      // 正常地面走位/疾跑/出招/拾物绝不因高移速(SPD=10)或冰泉加速误走下前缘悬崖自杀
      // 仅受击击飞(knockback/hit)、主动起跳越边(z > ringZ+2)或必杀技冲出边缘才落崖场外淘汰
      if (f.state !== 'knockback' && f.state !== 'hit' && f.state !== 'special' && f.z <= ev.ringZ + 2 && f.y > ev.ringBottomY - 1) {
        f.y = ev.ringBottomY - 1;
      }
    }
    const insideRing = f.x >= ev.ringLeft && f.x <= ev.ringRight && f.y >= ev.ringTopY && f.y <= ev.ringBottomY;
      if (!insideRing && f.z <= 2) {
      f.hitFlashTimer = 14;
      audio.sfxKO();
      triggerFighterEmote(f, 'cry', 72, 'cry');
      markFighterEliminated(f, ev, floatingTexts, '场外淘汰!', fighters);
      ev._ringOutLastAt = { slot: f.slot, killerSlot: f.lastHitBySlot ?? -1 };
    }
    return;
  }

  for (const ob of obs) {
    const isSolidBlock = (ob.kind === 'roof' && ob.solidBody) || (ob.kind === 'platform' && ob.solidBase);
    const xPad = isSolidBlock ? 1 : ob.kind === 'spring' ? 2 : 4;
    const effX = ob.kind === 'rolling_barrel' ? (ob.curX ?? ob.x) : ob.x;
    // 贴墙停靠的实体校园车辆/高墙/讲台（sealBack: true）：地面碰撞区向北封死至路沿，彻底杜绝角色钻入后方死角缝
    const blockClearZ = f.vz > 0.5 ? ob.h - 14 : ob.h - 10;
    const colYMin = (isSolidBlock && ob.sealBack && f.z < blockClearZ) ? rYMin - 4 : ob.yMin;
    if (f.x >= effX - xPad && f.x <= effX + ob.w + xPad && f.y >= colYMin && f.y <= ob.yMax) {
      const baseZ = ob.baseZ || 0;
      if (ob.kind === 'spring' && f.z >= baseZ - 4 && f.z <= baseZ + ob.h + 4 && f.vz <= 0.2) {
        f.vz = 6.6;
        f.z = baseZ + ob.h + 3;
        // 若在双层折返房贴底边踩中上楼弹板，弹起时平滑聚拢 Y 至二楼走廊台面安全区，防止在 y>182 踏空掉回一楼
        if (room?.uTurnX && f.x >= room.uTurnX - 16 && f.y > 176) {
          f.y = 172;
        }
        f.state = 'jump';
        audio.sfxSpring();
      } else if (ob.kind === 'ceiling_spring') {
        // 1:1 原版 EV1 R01/R05 悬空弹簧双面物理：
        // - 二楼选手（z>=36）从高台跨缝踩在弹簧【顶面】时，向上弹跃助跳轻松跨过 60px 断桥
        // - 一楼选手（z<36）盲目高跳撞到弹簧【底面】时，被向下弹飞扣血
        const trapZMin = ob.zMin ?? 22;
        if (f.z >= 36 && f.vz <= 0.8) {
          f.z = 44;
          f.vz = 4.5;
          f.state = 'jump';
          audio.sfxSpring?.();
        } else if (f.z >= trapZMin && f.z < 36 && f.invulnTimer === 0) {
          const pushBack = -(Math.sign(f.vx) || f.facing || 1);
          f.state = 'knockback';
          f.vx = pushBack * 2.4;
          f.vz = -1.6;
          f.hp = Math.max(1, f.hp - 6);
          f.hitFlashTimer = 8;
          f.invulnTimer = 30;
          audio.sfxSpring?.();
          floatingTexts.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 24, text: '弹簧弹飞 -6', color: '#ff8a5b', timer: 30, maxTimer: 30 });
        }
      } else if (isSolidBlock && (f.climbingLadder ?? -1) < 0 && f.z < blockClearZ) {
        // 实体基座墙/阶梯/车体水平阻挡：仅向开放侧推出，绝不把角色挤进房间死角墙，起跳上升时保留水平助跑动量方便顺滑跳上台阶
        const penLeft = (ob.x <= minX + 6) ? 9999 : (f.x - (ob.x - xPad));
        const penRight = (ob.x + ob.w >= maxX - 6) ? 9999 : ((ob.x + ob.w + xPad) - f.x);
        const penTop = (ob.sealBack || ob.yMin <= rYMin + 4) ? 9999 : (f.y - ob.yMin);
        const penBot = (ob.yMax >= rYMax - 4) ? 9999 : (ob.yMax - f.y);
        const minPen = Math.min(penLeft, penRight, penTop, penBot);
        if (minPen < 9000) {
          if (minPen === penBot) {
            f.y = Math.min(rYMax, ob.yMax + 0.5);
          } else if (minPen === penTop) {
            f.y = Math.max(rYMin, ob.yMin - 0.5);
          } else if (minPen === penLeft) {
            f.x = Math.max(minX, ob.x - xPad - 0.5);
            if (f.vz <= 0.3 && f.vx > 0) f.vx = 0;
          } else {
            f.x = Math.min(maxX, ob.x + ob.w + xPad + 0.5);
            if (f.vz <= 0.3 && f.vx < 0) f.vx = 0;
          }
        }
      } else if (ob.kind === 'hurdle' && f.z >= baseZ - 2 && f.z < baseZ + ob.h - 2 && f.invulnTimer === 0) {
        const pushBack = -(Math.sign(f.vx) || f.facing || 1);
        f.state = 'knockback';
        f.vx = pushBack * 1.6;
        f.vz = 2.6;
        f.hp = Math.max(1, f.hp - 5);
        f.hitFlashTimer = 7;
        f.invulnTimer = 28;
        audio.sfxHit(false);
        floatingTexts.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 24, text: '绊倒 -5', color: '#ff9e5e', timer: 28, maxTimer: 28 });
      } else if (ob.kind === 'hazard' && f.z >= baseZ - 2 && f.z < baseZ + ob.h && f.invulnTimer === 0) {
        const pushBack = -(Math.sign(f.vx) || f.facing || 1);
        f.state = 'knockback';
        f.vx = pushBack * 2.2;
        f.vz = 3.4;
        f.hp = Math.max(1, f.hp - 12);
        f.hitFlashTimer = 9;
        f.invulnTimer = 36;
        audio.sfxHit(true);
        floatingTexts.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 24, text: '撞桩 -12', color: '#ff5e5e', timer: 32, maxTimer: 32 });
      } else if (ob.kind === 'sunken_trap' && f.z < -3) {
        // 下沉式积水暗坑（z=-12）四周坑壁阻挡：未起跳时限制在坑内，必须按跳跃出坑口才能登上 z=0 地面
        f.x = Math.max(ob.x + 4, Math.min(ob.x + ob.w - 4, f.x));
      } else if ((ob.kind === 'pit' || ob.kind === 'hole') && f.z <= 2 && f.invulnTimer === 0) {
        // 按房间真实推进方向决定退回坑前侧
        const goingLeft = (room?.exit?.dir === 'left' && !room?.uTurnX) || (ev.eventId === 1 && (f.roomIdx || 0) === 7);
        const safeX = goingLeft ? Math.min(rW - 16, ob.x + ob.w + 16) : Math.max(16, ob.x - 16);
        // 在一楼掉坑只弹回一楼安全地面（严禁传入 currentZ=90 误把一楼选手瞬移弹上二楼折返走廊）
        const probeZ = (room?.uTurnX && !f.uTurnPassed && safeX < room.uTurnX) ? 12 : 90;
        const safeEnv = getGroundFloorZ(ev, safeX, f.y, probeZ, f.roomIdx || 0);
        const dmg = ob.kind === 'hole' ? 8 : 10;
        f.x = safeX;
        f.z = (room?.uTurnX && !f.uTurnPassed && safeX < room.uTurnX) ? 16 : Math.max(20, safeEnv.floorZ + 12);
        f.vz = 1.6;
        f.vx = 0;
        f.hp = Math.max(1, f.hp - dmg);
        f.invulnTimer = 36;
        audio.sfxHit(false);
        floatingTexts.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 18, text: `陷坑 -${dmg}`, color: '#ff5e5e', timer: 30, maxTimer: 30 });
      } else if (ob.kind === 'wall' && f.z < ob.h - 8) {
        if (f.x < ob.x + ob.w * 0.5) f.x = ob.x - 5;
        else f.x = ob.x + ob.w + 5;
      } else if (ob.kind === 'rolling_barrel' && f.invulnTimer === 0) {
        // 1:1 原版 EV1 R03 滚动实验圆筒：贴地滚动，不跳起会被绊倒弹飞 -8HP
        const bx = ob.curX ?? ob.x;
        const bw = ob.w || 18;
        if (f.x >= bx - 4 && f.x <= bx + bw + 4 && f.z < (ob.h || 14)) {
          const pushDir = (ob.vx || -1.2) >= 0 ? 1 : -1;
          f.state = 'knockback';
          f.vx = pushDir * 2.4;
          f.vz = 2.8;
          f.hp = Math.max(1, f.hp - 8);
          f.hitFlashTimer = 8;
          f.invulnTimer = 32;
          audio.sfxHit(false);
          floatingTexts.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 24, text: '滚筒绊倒 -8', color: '#ff8a5b', timer: 30, maxTimer: 30 });
        }
      } else if (ob.kind === 'finish' && !f.finished && f.carriedBySlot === null) {
        if (f.heldFighterSlot !== null) {
          const vic = fighters ? fighters[f.heldFighterSlot] : null;
          if (vic && vic.carriedBySlot === f.slot) {
            vic.carriedBySlot = null;
            vic.carryEscape = 0;
            vic.state = 'knockback';
            vic.vx = -f.facing * 1.2;
            vic.vz = 1.8;
          }
          f.heldFighterSlot = null;
        }
        f.finished = true;
      }
    }
  }
}

export function stepWeaponsPhysics(ev, fighters, weapons) {
  for (const w of weapons) {
    if (!w.active) continue;
    if ((w.brokenTimer || 0) > 0) {
      w.brokenTimer--;
      if (w.brokenTimer <= 0) {
        w.active = false;
        continue;
      }
    }
    if (w.heldBySlot !== null) {
      const holder = fighters[w.heldBySlot];
      if (!holder || holder.eliminated || holder.state === 'ko') {
        if (holder && holder.heldWeaponId === w.id) holder.heldWeaponId = null;
        w.heldBySlot = null;
        w.vz = 1.5;
      } else {
        w.roomIdx = holder.roomIdx || 0;
        w.x = holder.x + holder.facing * 10;
        w.y = holder.y;
        w.z = holder.z + 14;
      }
      continue;
    }

    const wRoom = getRoomForIndex(ev, w.roomIdx || 0);
    const rYMin = wRoom?.yMin ?? ev.yMin;
    const rYMax = wRoom?.yMax ?? ev.yMax;
    const rW = wRoom?.width ?? ev.stageLength;

    const prevWX = w.x;
    w.x += w.vx;
    w.y += w.vy;
    // 投掷器械与房间内实体墙体/车辆/讲台碰撞反弹（防止木棍/轮胎穿入实心建筑墙底卡死无法拾取）
    const wObs = wRoom?.obstacles || ev.obstacles || [];
    for (const ob of wObs) {
      const isSolidW = (ob.kind === 'roof' && ob.solidBody) || (ob.kind === 'platform' && ob.solidBase);
      if (!isSolidW) continue;
      const effYMin = ob.sealBack ? rYMin - 4 : ob.yMin;
      if (w.z < ob.h - 4 && w.y >= effYMin && w.y <= ob.yMax && w.x >= ob.x - 3 && w.x <= ob.x + ob.w + 3) {
        if (prevWX <= ob.x) {
          w.x = ob.x - 4;
          w.vx = -Math.abs(w.vx) * 0.48;
        } else if (prevWX >= ob.x + ob.w) {
          w.x = ob.x + ob.w + 4;
          w.vx = Math.abs(w.vx) * 0.48;
        }
      }
    }
    const { floorZ } = getGroundFloorZ(ev, w.x, w.y, w.z, w.roomIdx || 0);
    const isRollingTire = w.kind === 'tire' && w.thrownBySlot !== null;
    if (w.z > floorZ || w.vz > 0) {
      w.vz -= GRAVITY * 0.85;
      w.z += w.vz;
      if (w.z <= floorZ) {
        w.z = floorZ;
        if (Math.abs(w.vz) > 1.2) {
          w.vz = -w.vz * (isRollingTire ? 0.62 : 0.48);
          w.vx *= isRollingTire ? 0.93 : 0.7;
        } else {
          w.vz = 0;
          w.vx *= isRollingTire ? 0.94 : 0.72;
          if (Math.abs(w.vx) < 0.25) {
            w.vx = 0;
            w.thrownBySlot = null;
          }
        }
      }
    } else {
      // 1:1 原版大轮胎落地持续向前滚动碾压机制（区别于木棍/哑铃落地即停）
      w.vx *= isRollingTire ? 0.94 : 0.82;
      if (Math.abs(w.vx) < 0.22) {
        w.vx = 0;
        w.thrownBySlot = null;
      }
    }

    w.y = Math.max(rYMin, Math.min(rYMax, w.y));
    if (ev.eventId === 3) {
      if (w.z >= ev.ringZ - 4 && Math.abs(w.vy) < 0.05) {
        w.y = Math.max(ev.ringTopY + 2, Math.min(ev.ringBottomY - 2, w.y));
      }
      if ((w.y > ev.ringBottomY + 2 || w.x < ev.ringLeft || w.x > ev.ringRight) && w.z <= 2) {
        w.active = false;
        continue;
      }
    }
    const minWX = ev.eventId === 3 ? ev.ringLeft + 6 : 8;
    const maxWX = ev.eventId === 3 ? ev.ringRight - 6 : rW - 8;
    if (w.x < minWX || w.x > maxWX) {
      w.vx = -w.vx * 0.55;
      w.x = Math.max(minWX, Math.min(maxWX, w.x));
    }
  }
}
