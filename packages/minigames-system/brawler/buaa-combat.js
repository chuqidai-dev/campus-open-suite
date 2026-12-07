/**
 * 北航热血大运动会 · 公平 24 点战斗与 10 必杀判定引擎
 * 1:1 承袭 F:\nekketsu-march\src\engine\combat.ts 压测验证定稿公式
*/
import {
  ON_HIT_CDR_FRAMES,
  SPECIAL_SKILLS,
  computeDerivedStats,
  effStat,
  getSkillCooldownFrames,
  isSpecialAllowedInEvent,
} from './buaa-pvp-config.js';
import { createWeapon, handleBallBreakHit } from './buaa-events.js';
import { getGroundFloorZ } from './buaa-physics.js';
import { triggerHitstop } from './nekketsu-physics-core.js';
import { triggerFighterEmote } from './nekketsu-emotes.js';

export const SPECIAL_CHARGE_FRAMES = 24; // 0.40s 长按蓄力阈值（还原原版西村/五月女蓄力手感）

/**
 * 1:1 校验当前赛事 & 选手动作状态是否满足原版 FC 必杀技触发条件：
 * - 赛事 0/1/2 严格禁用必杀技（原版 ROM Bank 6 $8518 & Fixed Bank $F8E3: CMP #$03）
 * - 赛事 3（操场擂台）须满足所装备必杀对应的真实条件（空中/着地瞬间/按住蓄力/方向+拳踢/疾跑中）
*/
export function evaluateSpecialCondition(f, ev, input = null, env = null) {
  const sk = SPECIAL_SKILLS[f?.pvpSkillId] || SPECIAL_SKILLS.dragon_feet;
  if (!isSpecialAllowedInEvent(ev)) {
    return {
      allowed: false,
      conditionMet: false,
      ready: false,
      reason: 'event_locked',
      hint: '原版规则：仅【操场擂台】可用必杀!',
      shortCue: '擂台限定',
    };
  }
  const floorZ = env ? env.floorZ : getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0).floorZ;
  const isAir = f.z > floorZ + 3;
  const isLanding = (f.landingWindowTimer || 0) > 0 && !isAir;
  const isCharged = (f.chargeFrames || 0) >= SPECIAL_CHARGE_FRAMES;
  const hasDir = input ? Boolean(input.left || input.right) : Math.abs(f.vx || 0) > 0.35;
  const isDash = Boolean(f.isDashing);
  const holding = f.heldWeaponId !== null || f.heldFighterSlot !== null;

  let conditionMet = false;
  switch (sk.conditionType) {
    case 'air':
      conditionMet = isAir;
      break;
    case 'landing':
      conditionMet = isLanding;
      break;
    case 'charge_or_landing':
      conditionMet = isCharged || isLanding;
      break;
    case 'charge':
      conditionMet = isCharged;
      break;
    case 'dir_punch':
    case 'dir_kick':
      conditionMet = !isAir && hasDir;
      break;
    case 'dash_or_dir':
      conditionMet = !isAir && (isDash || hasDir);
      break;
    case 'dash':
      conditionMet = isDash || (sk.id === 'human_torpedo' && f.heldFighterSlot !== null);
      break;
    case 'air_or_holding':
      conditionMet = isAir || holding;
      break;
    default:
      conditionMet = true;
  }

  const cdReady = (f.specialCdFrames || 0) <= 0;
  return {
    allowed: true,
    conditionMet,
    ready: cdReady && conditionMet,
    reason: !cdReady ? 'cooldown' : conditionMet ? 'ok' : 'condition_unmet',
    hint: !cdReady ? '必杀冷却中' : conditionMet ? `${sk.shortName}就绪!` : sk.conditionFailHint,
    shortCue: conditionMet ? '可发!' : sk.conditionShort,
  };
}

let nextProjectileUid = 1;

export function getMoveLabel(moveId) {
  switch (moveId) {
    case 0x23: return '直拳';
    case 0x22: return '冲刺拳';
    case 0x28: return '踢击';
    case 0x29: return '飞踢';
    case 0x17: return '挥武器';
    case 0x11: return '投掷摔击';
    case 0x24: return '必杀技';
    case 0x26: return '航模爆弹';
    case 0x46: return '旋风飞踢';
    case 0x48: return '霸体冲撞';
    case 0x5c: return '蓄力重击';
    default: return '连击';
  }
}

export function computePvpDamage(
  attacker,
  defender,
  moveId,
  weapon,
  isThrownWeapon,
  isSpecialAttack,
  customRawOverride
) {
  const atkStats = attacker.pvpStats;
  const defStats = defender.pvpStats;
  const atkD = computeDerivedStats(atkStats);
  const defD = computeDerivedStats(defStats);

  let raw = 0;
  let moveName = getMoveLabel(moveId);

  if (customRawOverride !== undefined) {
    raw = customRawOverride;
    moveName = attacker.activeSpecialLabel || '气功震波';
  } else if (isSpecialAttack) {
    const sk = SPECIAL_SKILLS[attacker.pvpSkillId];
    const statVal = atkStats[sk.scaleStat];
    const isMulti = sk.id === 'mach_punch' || sk.id === 'mach_kick';
    const fullDmg = (sk.basePower + effStat(statVal) * sk.scaleCoeff) * atkD.spBonus;
    raw = isMulti ? fullDmg * 0.44 : fullDmg;
    moveName = sk.name;
  } else if (isThrownWeapon && weapon) {
    const baseW = weapon.kind === 'bomb' ? 14.5 : weapon.kind === 'tire' || weapon.kind === 'dumbbell' ? 10.5 : 9.2;
    raw = baseW * atkD.weapMult + (weapon.isDashThrow ? atkD.dashBonus * 0.5 : 0);
    moveName = weapon.kind === 'bomb' ? '爆弹爆炸' : `投掷${weapon.name}`;
  } else if (weapon && attacker.state === 'weapon_swing') {
    const baseW = 9.4;
    raw = baseW * atkD.weapMult + (attacker.isDashing ? atkD.dashBonus * 0.4 : 0);
    moveName = `挥舞${weapon.name}`;
  } else {
    raw = atkD.normDmg;
    if (attacker.isDashing) raw += atkD.dashBonus;
    if (attacker.state === 'jump' || attacker.state === 'jump_kick') raw += 2;
  }

  if (attacker.speedBuffTimer > 0 && !isSpecialAttack) {
    raw *= 1.15;
  }

  const isGuard = defender.state === 'guard';
  let finalDamage = Math.round(raw * (isGuard ? defD.guardDmgRatio : 1.0));
  if (defender.superArmorTimer > 0 && !isGuard) {
    finalDamage = Math.round(finalDamage * 0.65);
  }
  finalDamage = Math.max(isGuard ? 1 : 2, finalDamage);

  return { finalDamage, moveName, isGuard };
}

export function triggerSpecialMove(f, ev, weapons, floatingTexts, audio, input = null, env = null, opts = {}, fighters = null) {
  // 1:1 原版 FC 铁律：仅赛事 3（操场擂台）允许发动角色必杀技
  if (!isSpecialAllowedInEvent(ev)) {
    if (opts.notifyFail && f.isHuman && (f.specialFailHintCd || 0) <= 0) {
      f.specialFailHintCd = 55;
      floatingTexts?.push({
        roomIdx: f.roomIdx || 0,
        x: f.x,
        y: f.y,
        z: f.z + 34,
        text: '原版规则: 仅擂台赛可用必杀',
        color: '#ffb86c',
        timer: 52,
        maxTimer: 52,
      });
    }
    return false;
  }
  if (!f.pvpStats || f.specialCdFrames > 0) return false;
  const check = evaluateSpecialCondition(f, ev, input, env);
  if (!opts.bypassCondition && !check.conditionMet) {
    if (opts.notifyFail && f.isHuman && (f.specialFailHintCd || 0) <= 0) {
      f.specialFailHintCd = 42;
      floatingTexts?.push({
        roomIdx: f.roomIdx || 0,
        x: f.x,
        y: f.y,
        z: f.z + 34,
        text: check.hint,
        color: '#ffe57f',
        timer: 44,
        maxTimer: 44,
      });
    }
    return false;
  }
  const sk = SPECIAL_SKILLS[f.pvpSkillId] || SPECIAL_SKILLS.dragon_feet;
  const derived = computeDerivedStats(f.pvpStats);
  const cdFrames = getSkillCooldownFrames(sk.id, f.pvpStats);

  f.specialCdFrames = cdFrames;
  f.specialMaxCdFrames = cdFrames;
  f.chargeFrames = 0;
  f.landingWindowTimer = 0;
  f.state = 'special';
  f.hitConfirmed = false;
  f.activeSpecialLabel = sk.name;
  audio.sfxSpecial();

  switch (sk.id) {
    case 'mach_punch':
      f.activeMoveId = 0x22;
      f.stateTimer = 24;
      f.vx = f.facing * 1.45;
      break;
    case 'mach_kick':
      f.activeMoveId = 0x29;
      f.stateTimer = 24;
      f.vx = f.facing * 1.55;
      break;
    case 'dragon_kick':
      f.activeMoveId = 0x46;
      f.stateTimer = 28;
      f.vz = Math.max(f.vz, 4.2);
      f.vx = f.facing * 3.4;
      break;
    case 'dragon_feet': {
      const curFl = env ? env.floorZ : 22;
      f.activeMoveId = 0x46;
      f.stateTimer = 26;
      f.vz = f.z > curFl + 24 ? Math.max(f.vz, 1.2) : Math.max(f.vz, 3.2);
      f.vx = f.facing * 1.4;
      break;
    }
    case 'headbutt':
      f.activeMoveId = 0x48;
      f.stateTimer = 26;
      f.superArmorTimer = 28;
      f.vx = f.facing * 3.8;
      f.vz = Math.max(f.vz, 1.8);
      floatingTexts.push({ x: f.x, y: f.y, z: f.z + 36, text: '霸体冲撞!', color: '#57e09a', timer: 28, maxTimer: 28 });
      break;
    case 'bomb_punch':
      f.activeMoveId = 0x5c;
      f.stateTimer = 25;
      f.vx = f.facing * 2.4;
      break;
    case 'human_torpedo':
      f.activeMoveId = 0x48;
      if (f.heldFighterSlot !== null && fighters?.[f.heldFighterSlot]) {
        // 原版熊田「抱起对手发射人间鱼雷」：将手中举起的对手化作高速水平炮弹轰飞保龄球横扫全场
        const vic = fighters[f.heldFighterSlot];
        const torpDmg = Math.max(8, Math.round((sk.basePower + effStat(f.pvpStats.spd) * sk.scaleCoeff) * derived.spBonus * 0.85));
        vic.carriedBySlot = null;
        vic.carryEscape = 0;
        vic.state = 'knockback';
        vic.vx = f.facing * 6.0;
        vic.vy = input?.down ? 2.1 : input?.up ? -1.5 : (ev.eventId === 3 ? 0.85 : 0);
        vic.vz = 1.9;
        const wasVicAlive = vic.hp > 0;
        vic.hp = Math.max(0, vic.hp - torpDmg);
        vic.lastHitBySlot = f.slot;
        if (wasVicAlive && vic.hp === 0) {
          vic._pendingKoCreditBy = f.slot;
          audio.sfxKO?.();
        }
        vic.shudderTimer = 9;
        vic.hitFlashTimer = 11;
        f.heldFighterSlot = null;
        f.state = 'throw';
        f.stateTimer = 18;
        f.hitConfirmed = true;
        audio.sfxHit?.(true, 3);
      } else {
        f.stateTimer = 28;
        f.vx = f.facing * 4.7;
        f.vz = Math.max(f.vz, 2.2);
      }
      break;
    case 'nitro_dash':
      f.activeMoveId = 0x24;
      f.stateTimer = 20;
      f.isDashing = true;
      f.speedBuffTimer = 180;
      f.afterimageTimer = 180;
      f.vx = f.facing * 4.5;
      floatingTexts.push({ x: f.x, y: f.y, z: f.z + 36, text: '音速加速 3s!', color: '#57f0ff', timer: 32, maxTimer: 32 });
      break;
    case 'qi_wave': {
      f.activeMoveId = 0x5c;
      f.stateTimer = 18;
      f.hitConfirmed = true;
      f.vx = -f.facing * 0.6;
      const projDmg = (sk.basePower + effStat(f.pvpStats.tec) * sk.scaleCoeff) * derived.spBonus;
      ev.projectiles.push({
        id: nextProjectileUid++,
        ownerSlot: f.slot,
        roomIdx: f.roomIdx || 0,
        kind: 'qi_wave',
        x: f.x + f.facing * 14,
        y: f.y,
        z: f.z + 14,
        vx: f.facing * 4.3,
        facing: f.facing,
        damage: projDmg,
        knockback: sk.knockback,
        timer: 42,
        active: true,
      });
      break;
    }
    case 'weapon_magic': {
      f.activeMoveId = 0x26;
      f.stateTimer = 18;
      f.hitConfirmed = true;
      f.vx = 0;
      const bomb = createWeapon('bomb', f.x + f.facing * 12, f.y, f.z + 18, f.roomIdx || 0);
      bomb.thrownBySlot = f.slot;
      bomb.vx = f.facing * (3.1 + effStat(f.pvpStats.tec) * 0.12);
      bomb.vz = 2.6;
      bomb.fuseTimer = 42;
      weapons.push(bomb);
      floatingTexts.push({ roomIdx: f.roomIdx || 0, x: f.x, y: f.y, z: f.z + 36, text: '航模爆弹!', color: '#e574ff', timer: 28, maxTimer: 28 });
      break;
    }
  }
  return true;
}

export function applyCombatHit(
  ctx,
  attacker,
  defender,
  moveId,
  weapon,
  isThrownWeapon,
  heavyKnockback,
  isSpecialAttack = false,
  customRawOverride,
  customKbScale = 1.0
) {
  if (defender.eliminated || defender.state === 'ko' || defender.invulnTimer > 0) return;

  const { finalDamage: baseFinalDamage } = computePvpDamage(
    attacker,
    defender,
    moveId,
    weapon,
    isThrownWeapon,
    isSpecialAttack,
    customRawOverride
  );
  // 复刻原版 FC 长距离赛体力节奏：16 房大越野 / 8 房障碍屋调低单次受击扣血，既保留真实体力耗尽淘汰压迫感，又让 4 名选手能激烈缠斗冲进后程与终点
  const raceDmgScale = ctx.ev?.eventId === 0 ? 0.36 : ctx.ev?.eventId === 1 ? 0.52 : 1.0;
  const finalDamage = Math.max(1, Math.round(baseFinalDamage * raceDmgScale));

  const wasAlive = defender.hp > 0;
  defender.hp = Math.max(0, defender.hp - finalDamage);
  if (attacker && attacker.slot !== defender.slot) {
    defender.lastHitBySlot = attacker.slot;
  }

  // 普攻/武器命中实时缩减 -0.5s 必杀 CD（静默体现在大招键转圈加速上，不再弹文字污染头顶）
  if (!isSpecialAttack && attacker.specialCdFrames > 0) {
    attacker.specialCdFrames = Math.max(0, attacker.specialCdFrames - ON_HIT_CDR_FRAMES);
  }

  const involveHuman = !!(attacker?.isHuman || defender?.isHuman);

  if (defender.state === 'guard') {
    ctx.audio.sfxGuard();
    defender.vx = (attacker.x <= defender.x ? 1 : -1) * 1.8;
    defender.shudderTimer = 5;
    ctx.hitSparks?.push({
      roomIdx: defender.roomIdx || 0,
      x: defender.x + defender.facing * 7,
      y: defender.y,
      z: defender.z + 16,
      timer: 5,
      maxTimer: 5,
      kind: 'guard',
    });
    if (involveHuman) triggerHitstop(ctx.hitstop, 3, 1.2, 3);
    return;
  }

  const wasDown = defender.state === 'down';
  const comboStep = attacker.comboStep || 1;
  ctx.audio.sfxHit(heavyKnockback || finalDamage >= 16 || wasDown, comboStep);
  defender.shudderTimer = heavyKnockback ? 10 : 7;
  // 原版多拍单色受击闪烁时长（顿帧期间保持纯白定格，顿帧结束后继续闪红白双拍）
  defender.hitFlashTimer = (wasAlive && defender.hp === 0) ? 14 : heavyKnockback ? 11 : 9;
  defender.hitSquashTimer = 6;
  defender.hitPoseVariant = comboStep === 2 ? 'gut' : 'jaw';

  // 拳脚接触点 1 颗干脆硬边 8-bit 像素十字受击星（零柔光污染，精准标示命中点）
  const contactDir = attacker.x <= defender.x ? -1 : 1;
  ctx.hitSparks?.push({
    roomIdx: defender.roomIdx || 0,
    x: defender.x + contactDir * 5,
    y: defender.y,
    z: defender.z + (wasDown ? 6 : comboStep === 2 ? 12 : 18),
    timer: heavyKnockback ? 6 : 5,
    maxTimer: heavyKnockback ? 6 : 5,
    kind: heavyKnockback ? 'heavy' : 'light',
  });

  if (involveHuman || (wasAlive && defender.hp === 0)) {
    const freeze = (wasAlive && defender.hp === 0)
      ? 10
      : heavyKnockback
      ? 7
      : comboStep === 2
      ? 5
      : 4;
    triggerHitstop(
      ctx.hitstop,
      freeze,
      (wasAlive && defender.hp === 0) ? 4.2 : heavyKnockback ? 3.2 : 1.6,
      (wasAlive && defender.hp === 0) ? 10 : heavyKnockback ? 7 : 4
    );
  }

  if (defender.superArmorTimer > 0 && defender.hp > 0) {
    return;
  }

  const defDerived = computeDerivedStats(defender.pvpStats);
  const kbMult = defDerived.kbResist * customKbScale;
  const stunMult = defDerived.stunMult;

  if (heavyKnockback || defender.hp === 0) {
    if (defender.heldWeaponId !== null) {
      const w = ctx.weapons.find((item) => item.id === defender.heldWeaponId);
      if (w) {
        w.heldBySlot = null;
        w.vx = -defender.facing * 1.8;
        w.vz = 2.6;
      }
      defender.heldWeaponId = null;
    }
    if (defender.heldFighterSlot !== null) {
      const held = ctx.fighters[defender.heldFighterSlot];
      if (held) {
        held.carriedBySlot = null;
        held.state = 'knockback';
        held.vz = 2.2;
      }
      defender.heldFighterSlot = null;
    }
  }

  if (defender.climbingPole >= 0) {
    defender.climbingPole = -1;
    heavyKnockback = true;
  }
  if ((defender.climbingLadder ?? -1) >= 0) {
    defender.climbingLadder = -1;
    heavyKnockback = true;
  }

  if (heavyKnockback) ctx.onScoreDelta(attacker, 1);

  const pushDir = attacker.x <= defender.x ? 1 : -1;
  defender.facing = -pushDir;
  // EV3 格斗擂台纵深击退分量：仅当攻击者站在对手北侧（dy > 4）向南猛攻时附带克制的真实纵向推力，既让边沿轰落爽快，又保留中场酣战与 HP KO 空间
  const dyDiff = defender.y - attacker.y;
  const ringPushVy = ctx.ev.eventId === 3 && heavyKnockback && Math.abs(dyDiff) > 4
    ? Math.max(-0.7, Math.min(0.95, dyDiff * 0.085))
    : 0;

  const { floorZ: defFloorZ } = getGroundFloorZ(ctx.ev, defender.x, defender.y, defender.z, defender.roomIdx || 0);
  const defAirborne = (defender.z - defFloorZ) > 6;

  if (wasAlive && defender.hp === 0) {
    defender.state = 'knockback';
    defender.vx = pushDir * 5.2 * kbMult;
    defender.vy = ringPushVy;
    defender.vz = 3.2;
    defender.downTimer = 90;
    defender.invulnTimer = 90;
    attacker.koCount++;
    triggerFighterEmote(attacker, 'star', 64, 'smug');
    ctx.audio.sfxKO();
    ctx.onScoreDelta(attacker, 4);
  } else if (wasDown) {
    // 倒地追踢：把躺地对手踢得贴地弹跳翻滚，干脆沉重
    defender.state = 'knockback';
    defender.vx = pushDir * 2.4 * kbMult;
    defender.vy = ringPushVy * 0.6;
    defender.vz = 1.65;
    defender.invulnTimer = 14;
    defender.downTimer = 22;
  } else if (heavyKnockback || defAirborne) {
    // 终结重击 / 冲刺重招 / 飞踢 / 挥棒 / 必杀：高速低平快炮弹轨迹（告别慢动作气球飘浮）
    defender.state = 'knockback';
    defender.vx = pushDir * (heavyKnockback ? 4.8 : 3.5) * kbMult;
    defender.vy = ringPushVy;
    defender.vz = heavyKnockback ? 2.65 : 2.15;
    defender.invulnTimer = Math.round(16 * stunMult);
    defender.downTimer = Math.round(24 * stunMult);
  } else {
    // 第 1 击仰头硬直(col 12) -> 第 2 击 90° 折腹吃痛(col 9)，微退黏人不断连
    defender.state = 'hit';
    defender.stunTimer = Math.max(14, Math.round(17 * stunMult));
    defender.invulnTimer = 4;
    defender.vx = pushDir * (comboStep === 2 ? 0.75 : 0.90) * kbMult;
  }
}

export function resolveCombatCollisions(ctx) {
  // 1. 近战拳脚 / 武器 / 必杀判定
  for (const atk of ctx.fighters) {
    if (atk.eliminated || atk.roomExited || (atk.roomEntryDelay || 0) > 0 || atk.finished || atk.hitConfirmed) continue;
    const isMelee =
      atk.state === 'punch' ||
      atk.state === 'kick' ||
      atk.state === 'jump_kick' ||
      atk.state === 'special' ||
      atk.state === 'weapon_swing';
    if (!isMelee) continue;

    // 预留 2 帧清晰蓄力起手，随后进入高响应有效打击帧
    const maxT = atk.attackMaxTimer || 14;
    const activeWindow =
      atk.state === 'jump_kick' ||
      (atk.state === 'special' && atk.stateTimer > 3 && atk.stateTimer < 25) ||
      (atk.state !== 'special' && atk.stateTimer >= 3 && atk.stateTimer <= maxT - 2);
    if (!activeWindow) continue;

    const isSpecial = atk.state === 'special';
    const pvpSk = isSpecial ? SPECIAL_SKILLS[atk.pvpSkillId] : null;
    const isAoe360 = pvpSk?.id === 'dragon_feet';
    const heldWeapon =
      atk.heldWeaponId !== null ? ctx.weapons.find((w) => w.id === atk.heldWeaponId) ?? null : null;

    const reachX =
      atk.state === 'weapon_swing'
        ? 32
        : isAoe360
        ? 34
        : pvpSk?.id === 'mach_kick' || pvpSk?.id === 'dragon_kick' || pvpSk?.id === 'human_torpedo'
        ? 34
        : isSpecial
        ? 30
        : 26;
    const reachY = isAoe360 ? 20 : 17;
    const reachZ = 24;

    for (const def of ctx.fighters) {
      if (def.slot === atk.slot || def.eliminated || def.roomExited || (def.roomEntryDelay || 0) > 0 || def.finished || def.state === 'ko' || def.invulnTimer > 0) continue;
      if ((def.roomIdx || 0) !== (atk.roomIdx || 0)) continue;
      if (def.carriedBySlot !== null) continue;
      if (def.state === 'down' && atk.state !== 'kick' && atk.state !== 'weapon_swing' && atk.state !== 'special') {
        continue;
      }

      const dx = isAoe360 ? Math.abs(def.x - atk.x) : (def.x - atk.x) * atk.facing;
      const dy = Math.abs(def.y - atk.y);
      const dz = Math.abs(def.z - atk.z);
      const inX = isAoe360 ? dx <= reachX : dx >= -8 && dx <= reachX;

      if (inX && dy <= reachY && dz <= reachZ) {
        const isMultiSpecial =
          isSpecial && (atk.pvpSkillId === 'mach_punch' || atk.pvpSkillId === 'mach_kick');
        if (isMultiSpecial && atk.stateTimer % 7 !== 0) continue;
        if (isAoe360 && atk.stateTimer !== 22 && atk.stateTimer !== 13) continue;
        if (!isMultiSpecial && !isAoe360) {
          atk.hitConfirmed = true;
          if (atk.state === 'punch' || atk.state === 'kick') {
            atk.comboWindowTimer = 26;
          }
        }

        const isComboFinisher = (atk.state === 'punch' || atk.state === 'kick') && (atk.comboStep || 1) >= 3;
        // 马赫拳/马赫脚三段极速乱打：前两段打硬直黏住对手(heavy=false)，第3段(stateTimer<=10)重击轰飞收尾
        const isMultiFinisher = !isMultiSpecial || atk.stateTimer <= 10;
        const heavy =
          isComboFinisher ||
          atk.state === 'jump_kick' ||
          (atk.state === 'special' && isMultiFinisher) ||
          atk.state === 'weapon_swing' ||
          (atk.isDashing && !isMultiSpecial);
        const kbScale = pvpSk?.id === 'bomb_punch' ? 1.42 : pvpSk?.id === 'headbutt' ? 1.22 : isComboFinisher ? 1.15 : 1.0;

        applyCombatHit(ctx, atk, def, atk.activeMoveId, heldWeapon, false, heavy, isSpecial, undefined, kbScale);

        if (heldWeapon && atk.state === 'weapon_swing') {
          heldWeapon.durability--;
          if (heldWeapon.durability <= 0) {
            // 原版器械打碎瞬间向上弹飞并快速闪烁消失，不凭空瞬没
            heldWeapon.heldBySlot = null;
            heldWeapon.thrownBySlot = null;
            heldWeapon.vx = -atk.facing * 1.6;
            heldWeapon.vz = 2.8;
            heldWeapon.brokenTimer = 24;
            atk.heldWeaponId = null;
            ctx.audio.sfxWeaponBreak?.();
          }
        }
        if (atk.hitConfirmed) break;
      }
    }
    if (isAoe360 && atk.stateTimer <= 10) atk.hitConfirmed = true;
  }

  // 2. 气功震波飞行道具
  for (let i = ctx.ev.projectiles.length - 1; i >= 0; i--) {
    const p = ctx.ev.projectiles[i];
    if (!p.active) {
      ctx.ev.projectiles.splice(i, 1);
      continue;
    }
    p.x += p.vx;
    p.timer--;
    const pRoomW = ctx.ev.rooms ? (ctx.ev.rooms[p.roomIdx || 0]?.width || ctx.ev.stageLength) : ctx.ev.stageLength;
    if (p.timer <= 0 || p.x < -16 || p.x > pRoomW + 16) {
      p.active = false;
      ctx.ev.projectiles.splice(i, 1);
      continue;
    }
    const owner = ctx.fighters[p.ownerSlot];
    for (const def of ctx.fighters) {
      if (def.slot === p.ownerSlot || def.eliminated || def.roomExited || (def.roomEntryDelay || 0) > 0 || def.finished || def.state === 'ko' || def.invulnTimer > 0) continue;
      if ((def.roomIdx || 0) !== (p.roomIdx || 0)) continue;
      if (Math.abs(def.x - p.x) <= 18 && Math.abs(def.y - p.y) <= 16 && Math.abs(def.z + 12 - p.z) <= 28) {
        if (owner) {
          owner.activeSpecialLabel = '气功震波';
          applyCombatHit(ctx, owner, def, 0x5c, null, false, true, true, p.damage, 1.05);
          owner.activeSpecialLabel = '';
        }
        p.active = false;
        break;
      }
    }
  }

  // 3. 投掷道具与航模爆弹引爆
  for (const w of ctx.weapons) {
    if (!w.active || w.heldBySlot !== null) continue;

    if (w.kind === 'bomb' && w.fuseTimer > 0) {
      w.fuseTimer--;
      if (w.fuseTimer === 0) {
        ctx.audio.sfxExplosion();
        ctx.hitSparks.push({ roomIdx: w.roomIdx || 0, x: w.x, y: w.y, z: w.z + 8, timer: 22, maxTimer: 22, big: true });
        const owner = w.thrownBySlot !== null ? ctx.fighters[w.thrownBySlot] : ctx.fighters[0];
        for (const f of ctx.fighters) {
          if (f.eliminated || f.roomExited || (f.roomEntryDelay || 0) > 0 || f.finished || f.state === 'ko' || (f.roomIdx || 0) !== (w.roomIdx || 0)) continue;
          const dist = Math.hypot(f.x - w.x, (f.y - w.y) * 1.4);
          // 1:1 原版炸弹无差别气浪：离爆心过近时连投掷者自己也会被震飞（32px 内无差别，50px 内伤敌）
          const maxBlastR = f.slot === w.thrownBySlot ? 28 : 50;
          if (dist < maxBlastR) {
            applyCombatHit(ctx, owner, f, 0x26, w, true, true, false, undefined, 1.25);
          }
        }
        w.active = false;
        continue;
      }
    }

    if (w.thrownBySlot === null) continue;
    if (Math.hypot(w.vx, w.vy) < 0.8) {
      w.thrownBySlot = null;
      continue;
    }

    const thrower = ctx.fighters[w.thrownBySlot];
    // EV2 爬杆打彩球：投掷飞起的器械若擦中彩球同样可砸伤/击破彩球
    if (
      ctx.ev.eventId === 2 &&
      !ctx.ev.ballBroken &&
      thrower &&
      Math.abs(w.x - ctx.ev.ballX) <= 18 &&
      Math.abs(w.y - ctx.ev.ballY) <= 18 &&
      Math.abs(w.z - ctx.ev.ballZ) <= 24
    ) {
      handleBallBreakHit(ctx.ev, thrower, ctx.fighters, ctx.floatingTexts, ctx.audio, ctx.onScoreDelta);
      w.vx = -w.vx * 0.4;
      w.vz = 1.8;
      w.thrownBySlot = null;
      continue;
    }

    for (const def of ctx.fighters) {
      if (def.slot === w.thrownBySlot || def.eliminated || def.roomExited || (def.roomEntryDelay || 0) > 0 || def.finished || def.state === 'ko' || def.invulnTimer > 0) continue;
      if ((def.roomIdx || 0) !== (w.roomIdx || 0)) continue;
      const dx = Math.abs(def.x - w.x);
      const dy = Math.abs(def.y - w.y);
      const dz = Math.abs(def.z + 12 - w.z);
      if (dx <= 16 && dy <= 14 && dz <= 24) {
        applyCombatHit(ctx, thrower, def, 0x11, w, true, true, false);
        // 大轮胎命中后继续向前滚动碾压其余对手，不立即停止
        if (w.kind === 'tire' && w.durability > 1) {
          w.vx *= 0.86;
          w.durability--;
        } else {
          w.vx = -w.vx * 0.35;
          w.vz = 2.6;
          w.thrownBySlot = null;
          w.durability--;
          if (w.durability <= 0 && w.kind !== 'bomb') {
            w.brokenTimer = 22;
            ctx.audio.sfxWeaponBreak?.();
          }
          break;
        }
      }
    }
  }

  // 4. EV3 场外淘汰击落奖励结算（摔下前缘悬崖时奖励最后施力者 +20 分与 KO 计数）
  if (ctx.ev._ringOutLastAt) {
    const { slot, killerSlot } = ctx.ev._ringOutLastAt;
    ctx.ev._ringOutLastAt = null;
    if (killerSlot >= 0 && killerSlot !== slot && ctx.fighters[killerSlot]) {
      const killer = ctx.fighters[killerSlot];
      killer.koCount = (killer.koCount || 0) + 1;
      triggerFighterEmote(killer, 'star', 64, 'smug');
      ctx.onScoreDelta(killer, 4); // +20 分击落淘汰奖
    }
  }
}
