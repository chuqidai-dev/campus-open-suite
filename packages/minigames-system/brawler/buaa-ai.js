/**
 * 北航热血大运动会 · 高智能进攻型 + 道具精通 + 路线示范引导 AI 引擎
 *
 * 升级要点：
 * 1. 全模式积极捡用道具与投技教学（使用正确的 pickupPressed 捡道具/抱倒地对手，punchPressed/pickupPressed 喝冰泉、挥棍棒、远投爆弹轮胎、过肩摔对手下擂台/落水）；
 * 2. 高攻击欲望与街机高手连段（真实双击疾跑冲拳/飞踢、命中自动 Hit-Cancel 衔接 1-2-3 连段、空中飞踢、倒地受身翻滚、积极释放 10 大必杀技）；
 * 3. 强路线引导性（U 字折返房严格示范「一楼右冲到底 ➔ 折返梯/折返弹板上二楼 ➔ 二楼左冲出口」；涉水房示范爬干桥/跳汀步；爬杆房示范捡排球远程狙击与双杆争顶）。
*/
import { createEmptyInput, getGroundFloorZ } from './buaa-physics.js';
import { getFighterRoom, getLocalRoomProgress } from './buaa-events.js';
import { isSpecialAllowedInEvent, SPECIAL_SKILLS } from './buaa-pvp-config.js';
import { SPECIAL_CHARGE_FRAMES } from './buaa-combat.js';

function triggerAiDash(f, inp, dir, frame) {
  if (dir > 0) inp.right = true;
  else inp.left = true;
  if (f.isDashing || f.inWater) return;
  // 两步式稳定触发双击冲刺：第 1 拍预置 lastTapDir，几帧内自动补第 2 拍按下边沿
  if (f.lastTapDir === dir && f.tapTimer > 2 && f.tapTimer <= 13) {
    if (dir > 0) inp.rightPressed = true;
    else inp.leftPressed = true;
  } else if (f.tapTimer === 0 && (frame + f.slot * 3) % 7 === 0) {
    f.lastTapDir = dir;
    f.tapTimer = 14;
    if (dir > 0) inp.rightPressed = true;
    else inp.leftPressed = true;
  }
}

function pickTarget(self, ev, fighters) {
  const aiW = self.aiWeights || { targetStrong: 10 };
  let bestSlot = -1;
  let bestScore = -999;
  const room = (ev.eventId === 0 || ev.eventId === 1) ? getFighterRoom(ev, self) : null;

  for (const other of fighters) {
    if (other.slot === self.slot || other.eliminated || other.roomExited || (other.roomEntryDelay || 0) > 0 || other.finished || other.state === 'ko') continue;
    if ((other.roomIdx || 0) !== (self.roomIdx || 0)) continue;
    const dist = Math.hypot(other.x - self.x, (other.y - self.y) * 1.4);
    const distFactor = Math.max(0, 170 - dist) * 0.22;
    const hpBias = other.hp > self.hp ? aiW.targetStrong * 0.45 : (16 - aiW.targetStrong) * 0.35;
    // 竞速房优先盯防领跑者，擂台房优先集火靠近擂台边缘或残血的对手
    let modeBonus = 0;
    if (room) {
      modeBonus = getLocalRoomProgress(ev, room, other) * 18;
    } else if (ev.eventId === 3) {
      const edgeDist = Math.min(Math.abs(other.x - ev.ringLeft), Math.abs(ev.ringRight - other.x));
      if (edgeDist < 42) modeBonus += 14;
    }
    const score = 15 + distFactor + hpBias + modeBonus + Math.random() * 5;
    if (score > bestScore) {
      bestScore = score;
      bestSlot = other.slot;
    }
  }
  return bestSlot;
}

// 寻找当前同房间可顺手拾取的优质道具（冰泉药水、爆弹、轮胎、球棍、哑铃、排球）
function findBestNearbyWeapon(f, ev, weapons, maxDistX = 95, maxDistY = 36, forwardDir = 0) {
  let best = null;
  let bestScore = -999;
  for (const w of weapons) {
    if (!w.active || w.heldBySlot !== null || w.thrownBySlot !== null) continue;
    if ((w.roomIdx || 0) !== (f.roomIdx || 0)) continue;
    if (ev.eventId === 3 && (w.x < ev.ringLeft + 6 || w.x > ev.ringRight - 6)) continue;
    if (Math.abs((w.z || 0) - f.z) > 16) continue;
    const dx = w.x - f.x;
    const dy = w.y - f.y;
    if (Math.abs(dx) > maxDistX || Math.abs(dy) > maxDistY) continue;
    // 竞速模式下只捡顺路或身旁 24px 内的道具，绝不为了捡道具大幅倒退丢顺位
    if (forwardDir !== 0 && dx * forwardDir < -22) continue;
    const d = Math.hypot(dx, dy * 1.3);
    const kindBonus =
      w.kind === 'potion' ? (f.hp < f.maxHp * 0.85 ? 42 : 24)
      : w.kind === 'bomb' ? 34
      : w.kind === 'tire' || w.kind === 'club' || w.kind === 'dumbbell' ? 26
      : 20;
    const sc = kindBonus - d * 0.45;
    if (sc > bestScore) {
      bestScore = sc;
      best = w;
    }
  }
  return best;
}

// 处理已持有的道具（喝药水、瞄准投掷爆弹/排球/轮胎、近战挥舞器械或远投补刀）
function tryUseHeldItemOrThrowVictim(f, inp, ev, fighters, weapons, target, goalDir = 0, frame = 0) {
  // 1) 已经抱起倒地对手：EV3 朝前缘敞口悬崖大步走去直接摔下淘汰，竞速模式则把对手往身后扔
  if (f.heldFighterSlot !== null) {
    let throwDir = -1;
    if (ev.eventId === 3) {
      const mid = (ev.ringLeft + ev.ringRight) * 0.5;
      throwDir = f.x >= mid ? 1 : -1;
      inp.down = true; // 往擂台前缘无绳悬崖逼近并斜摔下台
    } else if (goalDir !== 0) {
      throwDir = -goalDir; // 竞速模式把对手往身后扔
    }
    if (throwDir > 0) inp.right = true;
    else inp.left = true;
    if ((ev.eventId === 3 && f.y >= ev.ringBottomY - 12) || (f.facing === throwDir && Math.random() < 0.36) || frame % 11 === 0) {
      inp.punchPressed = true;
    }
    return true;
  }

  if (f.heldWeaponId === null) return false;
  const held = weapons.find((w) => w.id === f.heldWeaponId);
  if (!held || !held.active) return false;

  // 2) 手持「北航冰泉」恢复药水：立刻仰头喝下回血 + 触发 4 秒加速增伤光环，（极具视觉引导性）
  if (held.kind === 'potion') {
    inp.punchPressed = true;
    return true;
  }

  if (!target) return false;
  const dx = target.x - f.x;
  const dy = target.y - f.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const sameLevel = Math.abs((target.z || 0) - f.z) < 24;

  // 3) 手持投掷型道具（航模爆弹 / 体能轮胎 / 排球）：对齐纵深后疾跑远投
  if (held.kind === 'bomb' || held.kind === 'tire' || held.kind === 'rock') {
    if (sameLevel && absDx >= 18 && absDx <= 135) {
      if (absDy > 12) {
        if (dy > 0) inp.down = true;
        else inp.up = true;
        if (dx > 0) inp.right = true;
        else inp.left = true;
        return true;
      }
      if (dx > 0) inp.right = true;
      else inp.left = true;
      // 正确使用 punchPressed / pickupPressed 投出道具
      if (Math.random() < 0.45) {
        inp.punchPressed = true;
        return true;
      }
    }
    return false;
  }

  // 4) 手持近战器械（体操棒 / 双杠管 / 哑铃）：近身狂挥重击，中距离或剩 1 耐久时果断飞掷砸人
  if (sameLevel && absDx <= 36 && absDy <= 18) {
    if (dx > 0) inp.right = true;
    else inp.left = true;
    inp.punchPressed = true;
    return true;
  }
  if (sameLevel && absDx > 46 && absDx <= 112 && absDy <= 13 && (held.durability <= 2 || Math.random() < 0.16)) {
    if (dx > 0) inp.right = true;
    else inp.left = true;
    inp.pickupPressed = true; // E 键飞掷手中球棍砸击远处对手
    return true;
  }
  return false;
}

// 通用高手近战 & 必杀技连招决策（含 Hit-Cancel 三连段、空中飞踢、倒地受身、抱摔倒地敌人）
function tryExecuteCombat(f, inp, ev, fighters, weapons, target, aggrScale = 1.0) {
  if (!target) return false;
  const aiW = f.aiWeights || { attackWeight: 11, throwWeight: 9 };

  // A. 被击飞落地瞬间：48% 概率施展高手「受身翻滚 (Tech-Roll)」瞬间弹起反击
  if (f.state === 'knockback' && f.vz < 0 && f.z <= 12 && ev.eventId !== 3) {
    if (Math.random() < 0.48) {
      inp.jumpPressed = true;
      return true;
    }
  }

  const allowSp = isSpecialAllowedInEvent(ev);
  const skCfg = SPECIAL_SKILLS[f.pvpSkillId] || SPECIAL_SKILLS.dragon_feet;

  // B. 命中取消（Hit-Cancel 1-2-3 连段）：第 1/2 拳脚打中后立即衔接下一段重击（仅擂台赛允许连招必杀）
  if ((f.state === 'punch' || f.state === 'kick') && f.hitConfirmed && (f.comboStep || 1) < 3 && f.stateTimer <= 9) {
    if (target.x >= f.x) inp.right = true;
    else inp.left = true;
    if (allowSp && (f.comboStep || 1) === 2 && f.specialCdFrames === 0 && (skCfg.conditionType === 'dir_punch' || skCfg.conditionType === 'dir_kick' || skCfg.conditionType === 'dash_or_dir') && Math.random() < 0.45) {
      inp.specialPressed = true;
    } else if (Math.random() < 0.55) {
      inp.punchPressed = true;
    } else {
      inp.kickPressed = true;
    }
    return true;
  }

  const dx = target.x - f.x;
  const dy = target.y - f.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const sameZ = Math.abs((target.z || 0) - f.z) < 22;
  if (!sameZ) return false;

  // C. 已经在半空中且靠近对手：若为擂台赛空中必杀（龙尾岚风脚/道具魔术）则发动必杀，否则踢出空中飞踢
  const envNow = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
  if (f.z > envNow.floorZ + 4 && f.state === 'jump' && absDx < 52 && absDy < 20) {
    if (dx >= 0) inp.right = true;
    else inp.left = true;
    if (allowSp && f.specialCdFrames === 0 && (skCfg.conditionType === 'air' || skCfg.conditionType === 'air_or_holding')) {
      inp.specialPressed = true;
    } else {
      inp.kickPressed = true;
    }
    return true;
  }

  // D. 对手倒地不起 (state === 'down')：跑过去抱起过肩摔，或补下段重踢
  if (target.state === 'down' && target.carriedBySlot === null && f.heldWeaponId === null && f.heldFighterSlot === null) {
    if (absDx < 19 && absDy < 14) {
      if (aiW.throwWeight >= 7 || ev.eventId === 3 || Math.random() < 0.65) {
        inp.pickupPressed = true; // 抱起对手演示投技
      } else {
        inp.kickPressed = true;
      }
      return true;
    }
  }

  // E. 仅赛事 3（操场擂台）允许 AI 依真实原版条件释放必杀技，（赛事 0/1/2 严格禁必杀）
  if (allowSp && f.specialCdFrames === 0 && f.heldWeaponId === null && f.heldFighterSlot === null) {
    const ct = skCfg.conditionType;
    // 1) 蓄力系必杀（气功震波/爆弹重拳）：按住蓄力满 24 帧后松开释放
    if ((ct === 'charge' || ct === 'charge_or_landing') && absDx >= 26 && absDx <= 115 && absDy <= 18) {
      if (dx >= 0) inp.right = true; else inp.left = true;
      if ((f.chargeFrames || 0) >= SPECIAL_CHARGE_FRAMES) {
        return true; // 松开 special 触发释放
      }
      if ((f.chargeFrames || 0) > 0 || Math.random() < 0.14 * aggrScale) {
        inp.special = true;
        return true;
      }
    }
    // 2) 着地瞬间系（爆魔龙神脚/爆弹重拳）：已在着地窗立即发招，否则中距起跳创造着地窗
    if ((ct === 'landing' || ct === 'charge_or_landing') && absDx >= 18 && absDx <= 74 && absDy <= 16) {
      if ((f.landingWindowTimer || 0) > 0) {
        if (dx >= 0) inp.right = true; else inp.left = true;
        inp.specialPressed = true;
        return true;
      }
      if (f.z <= envNow.floorZ + 1 && Math.random() < 0.08 * aggrScale) {
        inp.jumpPressed = true;
        return true;
      }
    }
    // 3) 空中必杀系（龙尾岚风脚/道具魔术）：靠近时主动起跳准备空中发动
    if ((ct === 'air' || ct === 'air_or_holding') && f.z <= envNow.floorZ + 1 && absDx <= 46 && absDy <= 20 && Math.random() < 0.12 * aggrScale) {
      inp.jumpPressed = true;
      return true;
    }
    // 4) 疾跑必杀系（人间鱼雷/音速冲刺/铁头功）：处于疾跑中立即触发
    if ((ct === 'dash' || ct === 'dash_or_dir') && f.isDashing && absDx >= 18 && absDx <= 78 && absDy <= 16 && Math.random() < 0.30 * aggrScale) {
      if (dx >= 0) inp.right = true; else inp.left = true;
      inp.specialPressed = true;
      return true;
    }
    // 5) 方向+拳/踢系（马赫拳/马赫脚/铁头功）：近身按方向+必杀
    if ((ct === 'dir_punch' || ct === 'dir_kick' || ct === 'dash_or_dir') && absDx <= 36 && absDy <= 16 && Math.random() < 0.28 * aggrScale) {
      if (dx >= 0) inp.right = true; else inp.left = true;
      inp.specialPressed = true;
      return true;
    }
  }

  // F. 近身交战距离（含疾跑冲拳/冲脚重击 + 高频连打）
  const reachX = f.isDashing ? 36 : 29;
  if (absDx <= reachX && absDy <= 16) {
    if (dx >= 0) inp.right = true;
    else inp.left = true;
    const atkProb = Math.min(0.78, (0.28 + aiW.attackWeight * 0.026) * aggrScale);
    if (Math.random() < atkProb) {
      if (Math.random() < 0.56) inp.punchPressed = true;
      else inp.kickPressed = true;
      return true;
    }
  }

  return false;
}

export function updateFighterAI(f, ev, fighters, weapons, frame) {
  const inp = createEmptyInput();
  if (f.eliminated || f.roomExited || (f.roomEntryDelay || 0) > 0 || f.state === 'ko' || ev.countdownFrames > 0 || ev.eventDone) return inp;

  const aiW = f.aiWeights || { lowHpWeight: 8, attackWeight: 12, chaseWeight: 12, weaponWeight: 10, throwWeight: 10, fleeWeight: 5, targetStrong: 10 };

  // 更敏捷的目标锁定刷新（每 18~36 帧重评估，紧咬关键对手）
  if (
    f.aiDecisionTimer <= 0 ||
    f.aiTargetSlot < 0 ||
    fighters[f.aiTargetSlot]?.eliminated ||
    fighters[f.aiTargetSlot]?.roomExited ||
    (fighters[f.aiTargetSlot]?.roomEntryDelay || 0) > 0 ||
    fighters[f.aiTargetSlot]?.finished ||
    (fighters[f.aiTargetSlot]?.roomIdx || 0) !== (f.roomIdx || 0)
  ) {
    f.aiTargetSlot = pickTarget(f, ev, fighters);
    f.aiDecisionTimer = 18 + Math.floor(Math.random() * 20);
  } else {
    f.aiDecisionTimer--;
  }
  const target = f.aiTargetSlot >= 0 ? fighters[f.aiTargetSlot] : null;

  // 通用高危躲避：脚下有已点燃即将爆炸的「航模爆弹」时立刻横向闪避起跳
  const liveBomb = weapons.find(
    (w) => w.active && w.kind === 'bomb' && w.heldBySlot === null && w.fuseTimer > 0 && w.fuseTimer < 48 &&
           (w.roomIdx || 0) === (f.roomIdx || 0) && Math.hypot(w.x - f.x, w.y - f.y) < 38
  );
  if (liveBomb && (f.climbingLadder ?? -1) < 0 && f.climbingPole < 0) {
    if (f.x >= liveBomb.x) inp.right = true;
    else inp.left = true;
    if (f.z <= getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0).floorZ + 1) inp.jumpPressed = true;
    return inp;
  }

  // =========================================================================
  // 赛事 0（16房越野）& 赛事 1（8房体能障碍屋）：完整 U 字折返示范 + 顺路抢道具干扰领跑者
  // =========================================================================
  if (ev.eventId === 0 || ev.eventId === 1) {
    if (f.finished) return inp;
    const room = getFighterRoom(ev, f);
    const obs = room?.obstacles || ev.obstacles || [];
    const rYMin = room?.yMin ?? ev.yMin;
    const rYMax = room?.yMax ?? ev.yMax;
    const rW = room?.width ?? ev.stageLength;

    // 1) 正在爬钢梯：爬梯途中若有对手同梯纠缠则挥拳击落，否则全力登顶
    if ((f.climbingLadder ?? -1) >= 0) {
      const rivalOnLad = fighters.find(
        (o) => o.slot !== f.slot && (o.roomIdx || 0) === (f.roomIdx || 0) && o.climbingLadder === f.climbingLadder && Math.abs(o.z - f.z) < 20
      );
      if (rivalOnLad && Math.random() < 0.22) inp.punchPressed = true;
      else inp.up = true;
      return inp;
    }

    // 2) 判断本房间当前阶段的目标方向（完美适配 U 字折返房：一楼必须先向右跑至 uTurnX 打卡上二楼，二楼再向左冲出口）
    const isUTurnRoom = Boolean(room?.uTurnX);
    const finishOb = obs.find((o) => o.kind === 'finish');
    let goalDir = 1;
    let mustClimbUpAtRight = false;

    if (isUTurnRoom) {
      const risingInShaft = f.vz > 0 && f.x >= room.uTurnX - 12 && f.z < 45;
      if (!f.uTurnPassed || f.z < 34 || risingInShaft) {
        goalDir = 1; // 第一程：一楼向右冲到底，并在折返井升满至二楼高度
        if (f.x >= room.uTurnX - 18) mustClimbUpAtRight = true;
      } else {
        goalDir = -1; // 第二程：已稳稳登上二楼折返台，全速向左折返冲门
      }
    } else if (room?.exit?.dir === 'left' || (finishOb && finishOb.x < rW * 0.4)) {
      goalDir = -1;
    }

    // 3) 非 U 房需上高台出房（如 EV0 R03 双阶梯 / R04&R05 跌落深巷重返屋顶 / R07 车街爬楼 / R13 出井），或 U 房已抵达右端折返区：
    const needExitZ = room?.exit?.zMin || 0;
    const droppedFromRoof = (room?.theme === 'high_walkway_1' || room?.theme === 'high_walkway_2' || room?.theme === 'ev1_pool_room') && f.z < 12;
    const nearRightClimbZone = !isUTurnRoom && needExitZ > 10 && f.z < needExitZ - 8 && (droppedFromRoof || f.x >= rW - 220);
    const needClimb = mustClimbUpAtRight || nearRightClimbZone;
    // 涉水房（EV0 R10/R11）或 EV0 R03 知行庭院左斜阶：部分 AI 主动走上层高速捷径示范多路线设计
    if (!isUTurnRoom && room?.theme === 'courtyard_stairs' && f.z < 16 && f.x < 126 && f.slot % 2 === 1) {
      triggerAiDash(f, inp, 1, frame);
      if (f.y > 152) inp.up = true;
      return inp;
    }
    const dryBridgeLadder = !needClimb && f.z <= 4 && obs.find(
      (o) => o.kind === 'ladder' && (o.x - f.x) * goalDir > -10 && (o.x - f.x) * goalDir < 85
    );

    if (needClimb || (dryBridgeLadder && f.slot % 2 === 0)) {
      // 若前方有斜向阶梯（如 EV0 R03 右侧斜阶）且当前无梯或离斜阶更近，直接顺斜阶跑上二楼
      const upSlope = !dryBridgeLadder && obs.find(
        (o) => o.kind === 'slope' && (o.zRight ?? 0) >= needExitZ && o.x + o.w >= f.x - 12
      );
      const rawLadders = dryBridgeLadder
        ? [dryBridgeLadder]
        : obs.filter((o) => o.kind === 'ladder' && (!isUTurnRoom ? o.x >= f.x - 36 : o.x >= room.uTurnX - 20));
      const ladders = rawLadders.length > 0 ? rawLadders : obs.filter((o) => o.kind === 'ladder');
      if (upSlope && (ladders.length === 0 || Math.abs(upSlope.x - f.x) < Math.abs(ladders[0].x - f.x))) {
        const sy = (upSlope.yMin + upSlope.yMax) * 0.5;
        triggerAiDash(f, inp, 1, frame);
        if (Math.abs(sy - f.y) > 4) { if (sy > f.y) inp.down = true; else inp.up = true; }
        return inp;
      }
      // 无梯弹簧房（EV1 R05）或 U 房折返区带折返弹簧时，主动踩右侧高弹跳板飞上二楼
      const turnSpring = mustClimbUpAtRight && (ladders.length === 0 || f.slot % 2 === 1) && obs.find(
        (o) => o.kind === 'spring' && o.x >= (room.uTurnX - 10)
      );
      if (turnSpring) {
        const sx = turnSpring.x + turnSpring.w * 0.5;
        const sy = (turnSpring.yMin + turnSpring.yMax) * 0.5;
        if (Math.abs(sx - f.x) > 5) { if (sx > f.x) inp.right = true; else inp.left = true; }
        if (Math.abs(sy - f.y) > 4) { if (sy > f.y) inp.down = true; else inp.up = true; }
        return inp;
      }

      if (ladders.length > 0) {
        let bestLad = ladders[0];
        let bestD = Infinity;
        for (const lad of ladders) {
          const d = Math.abs(lad.x + lad.w * 0.5 - f.x);
          if (d < bestD) { bestD = d; bestLad = lad; }
        }
        const lx = bestLad.x + bestLad.w * 0.5;
        const ly = (bestLad.yMin + bestLad.yMax) * 0.5;
        const dx = lx - f.x;
        const dy = ly - f.y;
        if (Math.abs(dx) > 6) triggerAiDash(f, inp, dx >= 0 ? 1 : -1, frame);
        if (Math.abs(dy) > 5) { if (dy > 0) inp.down = true; else inp.up = true; }
        if (Math.abs(dx) <= 10 && Math.abs(dy) <= 12) {
          inp.up = true;
          return inp;
        }
        // 前往钢梯途中若被实体台阶挡路则顺势起跳翻越，防卡台阶
        const stepAhead = obs.find(
          (o) => o.kind === 'platform' && o.solidBase && o.h > f.z + 4 && o.h <= f.z + 24 &&
                 ((dx > 0 && o.x - f.x > -2 && o.x - f.x < 22) || (dx < 0 && f.x - (o.x + o.w) > -2 && f.x - (o.x + o.w) < 22)) &&
                 f.y >= o.yMin - 4 && f.y <= o.yMax + 4
        );
        if (stepAhead && f.z <= getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0).floorZ + 2) {
          inp.jumpPressed = true;
        }
        if (f.inWater && frame % 16 === f.slot * 3) inp.jumpPressed = true;
        return inp;
      }
    }

    // 预先检测脚下紧贴的跨栏、陷坑、滚刺与二楼高台断崖：哪怕在抢道具或对打中也绝不一脚踏空掉下楼
    const curEnvPre = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
    const checkUrgentJump = (moveDir) => {
      if (f.inWater || f.z > curEnvPre.floorZ + 2) return false;
      for (const ob of obs) {
        const baseZ = ob.baseZ || 0;
        if (Math.abs(f.z - baseZ) > 14 && ob.kind !== 'roof') continue;
        const effX = ob.kind === 'rolling_barrel' ? (ob.curX ?? ob.x) : ob.x;
        const distAhead = moveDir > 0 ? (effX - f.x) : (f.x - (effX + ob.w));
        const trig = (ob.kind === 'pit' || ob.kind === 'hole' || ob.kind === 'sunken_trap') ? 24 : ob.kind === 'rolling_barrel' ? 32 : 28;
        if (
          (ob.kind === 'hurdle' || ob.kind === 'mound' || ob.kind === 'pit' || ob.kind === 'hole' || ob.kind === 'sunken_trap' || ob.kind === 'hazard' || ob.kind === 'rolling_barrel' || ob.kind === 'wall' || (ob.kind === 'roof' && ob.solidBody) || (ob.kind === 'platform' && ob.solidBase && ob.h > f.z + 6 && ob.h <= f.z + 28)) &&
          distAhead > -4 && distAhead < trig &&
          f.y >= (ob.sealBack ? rYMin : ob.yMin) - 5 && f.y <= ob.yMax + 5
        ) {
          return true;
        }
      }
      if (f.z >= 14) {
        const probeX = Math.max(8, Math.min(rW - 8, f.x + moveDir * 10));
        const aheadEnv = getGroundFloorZ(ev, probeX, f.y, f.z, f.roomIdx || 0);
        if (aheadEnv.floorZ < f.z - 10) return true;
      }
      return false;
    };

    // 4) 竞速途中积极使用手持道具（喝冰泉加速、拿爆弹/球棍轰飞前方对手抢第 1 顺位）
    if (tryUseHeldItemOrThrowVictim(f, inp, ev, fighters, weapons, target, goalDir, frame)) {
      const mDir = inp.left ? -1 : inp.right ? 1 : goalDir;
      if (checkUrgentJump(mDir)) inp.jumpPressed = true;
      return inp;
    }

    // 5) 竞速「边跑边打 · 打倒即超车」战术：偶遇并排对手果断出招击倒，得手后立即进入 1.6s 专注冲刺超车期，绝不在原地恋战卡关
    if ((f.raceBrawlCd || 0) > 0) f.raceBrawlCd--;
    const targetBlockingAhead = target && (target.x - f.x) * goalDir >= -10 && (target.x - f.x) * goalDir <= 38;
    if ((f.raceBrawlCd || 0) === 0 && target && target.state !== 'down' && target.state !== 'knockback' && targetBlockingAhead) {
      if (tryExecuteCombat(f, inp, ev, fighters, weapons, target, 0.72)) {
        if (inp.punchPressed || inp.kickPressed || inp.specialPressed) {
          f.raceBrawlCd = 78; // 出招压制后立刻往前冲抢顺位
        }
        const mDir = inp.left ? -1 : inp.right ? 1 : goalDir;
        if (checkUrgentJump(mDir)) inp.jumpPressed = true;
        return inp;
      }
    }

    // 6) 顺路捡起赛道上的道具（示范道具玩法）
    if (f.heldWeaponId === null && f.heldFighterSlot === null && !f.inWater) {
      const roadWep = findBestNearbyWeapon(f, ev, weapons, 64, 24, goalDir);
      if (roadWep) {
        const wdx = roadWep.x - f.x;
        const wdy = roadWep.y - f.y;
        if (Math.abs(wdx) <= 17 && Math.abs(wdy) <= 12) {
          inp.pickupPressed = true;
          return inp;
        }
        const wDir = wdx >= 0 ? 1 : -1;
        triggerAiDash(f, inp, wDir, frame);
        if (Math.abs(wdy) > 5) { if (wdy > 0) inp.down = true; else inp.up = true; }
        if (checkUrgentJump(wDir)) inp.jumpPressed = true;
        return inp;
      }
    }

    // 7) 前方跨栏、陷坑、滚筒、实体车辆与二楼高台断口精准跳跃（越野/障碍屋按原版规则禁用必杀，纯粹拼疾跑与身法）
    const obstacleAhead = checkUrgentJump(goalDir);

    // 8) 稳定双击疾跑前进 + 水中海豚跳 + 逆向跑步机「冲刺连跳」高阶身法示范
    triggerAiDash(f, inp, goalDir, frame);
    const curEnv = getGroundFloorZ(ev, f.x, f.y, f.z, f.roomIdx || 0);
    const fightingReverseBelt = (curEnv.onConveyor || 0) * goalDir < -0.35;
    if (f.inWater && frame % 15 === f.slot * 3) {
      inp.jumpPressed = true;
    } else if (obstacleAhead) {
      if (f.z <= curEnv.floorZ + 2) inp.jumpPressed = true;
    } else if (fightingReverseBelt && f.isDashing && f.z <= curEnv.floorZ + 1.5 && (frame + f.slot * 4) % 14 === 0) {
      // 在逆向跑步机上疾跑起跳减少履带阻滞，示范高手过跑步机技巧
      inp.jumpPressed = true;
    }

    let safeTop = rYMin + 8;
    let safeBot = rYMax - 8;
    if (f.z >= 14) {
      const curPlat = obs.find((o) => (o.kind === 'platform' || o.kind === 'roof') && f.x >= o.x - 6 && f.x <= o.x + o.w + 6 && Math.abs(f.z - o.h) <= 8);
      if (curPlat) { safeTop = curPlat.yMin + 5; safeBot = curPlat.yMax - 5; }
    } else if (room?.exit && (room.exit.yMin !== undefined || room.exit.yMax !== undefined)) {
      // 有明确门洞出口（EV0 R02 教室门 / R10 水闸拱门 / EV1 R00 入口大门）时，接近出口前主动对准门洞 Y 区间
      const distToExit = Math.abs(room.exit.x - f.x);
      if (distToExit < 120) {
        safeTop = (room.exit.yMin ?? rYMin) + 3;
        safeBot = (room.exit.yMax ?? rYMax) - 3;
      }
    } else if (target && target.isHuman && target.y >= rYMax - 8 && Math.abs(target.x - f.x) < 72 && Math.abs((target.z || 0) - f.z) < 12) {
      // 若玩家试图贴最下边绕行，AI 主动下压拦截肉搏，绝不放空下路
      safeTop = rYMax - 12;
      safeBot = rYMax - 2;
    }
    if (f.y < safeTop) inp.down = true;
    else if (f.y > safeBot) inp.up = true;
    return inp;
  }

  // =========================================================================
  // 赛事 2：北航体育馆 · 爬杆打彩球（双杆竞速 + 捡排球/放波狙击杆上对手 + 高频破球）
  // =========================================================================
  if (ev.eventId === 2) {
    // 选择人少或更近的立杆，避免死板扎堆
    const p0Cnt = fighters.filter((o) => o.slot !== f.slot && o.climbingPole === 0).length;
    const p1Cnt = fighters.filter((o) => o.slot !== f.slot && o.climbingPole === 1).length;
    const myPoleIdx = p0Cnt < p1Cnt ? 0 : (p1Cnt < p0Cnt ? 1 : (Math.abs(f.x - ev.poles[0].x) <= Math.abs(f.x - ev.poles[1].x) ? 0 : 1));
    const pole = ev.poles[myPoleIdx];

    // 1) 已在杆上：途中有对手在同杆或隔壁紧邻杆（24px 内）立刻挥拳/出脚跨杆踹落，到顶后高频猛砸彩球
    if (f.climbingPole >= 0) {
      const curPole = ev.poles[f.climbingPole];
      const rivalOnPole = fighters.find(
        (o) => o.slot !== f.slot && !o.eliminated && o.climbingPole >= 0 && Math.abs(o.x - f.x) <= 28 && Math.abs(o.z - f.z) < 20
      );
      if (rivalOnPole && Math.random() < 0.34) {
        if (rivalOnPole.x > f.x) inp.right = true;
        else if (rivalOnPole.x < f.x) inp.left = true;
        inp.punchPressed = true;
        return inp;
      }
      if (f.z < curPole.topZ - 6) {
        inp.up = true;
      } else if ((frame + f.slot * 2) % 8 === 0) {
        inp.punchPressed = true;
      }
      return inp;
    }

    // 2) 若手上有排球/药水：喝掉药水，或瞄准杆上/地面对手砸排球
    const climberRival = fighters.find((o) => o.slot !== f.slot && o.climbingPole >= 0);
    if (tryUseHeldItemOrThrowVictim(f, inp, ev, fighters, weapons, climberRival || target, 0, frame)) {
      return inp;
    }

    // 3) 地上有刷新的排球或冰泉药水且离得近：顺手捡起用来狙击爬杆对手
    if (f.heldWeaponId === null && f.heldFighterSlot === null) {
      const groundItem = findBestNearbyWeapon(f, ev, weapons, 75, 32, 0);
      if (groundItem && (climberRival || groundItem.kind === 'potion')) {
        const idx = groundItem.x - f.x;
        const idy = groundItem.y - f.y;
        if (Math.abs(idx) <= 18 && Math.abs(idy) <= 12) {
          inp.pickupPressed = true;
          return inp;
        }
        triggerAiDash(f, inp, idx >= 0 ? 1 : -1, frame);
        if (Math.abs(idy) > 5) { if (idy > 0) inp.down = true; else inp.up = true; }
        return inp;
      }
    }

    // 4) 若有对手正在杆下争抢，果断连招/放必杀清场再上杆
    if (target && target.z < 18 && Math.hypot(target.x - f.x, target.y - f.y) < 38) {
      if (tryExecuteCombat(f, inp, ev, fighters, weapons, target, 1.0)) return inp;
    }

    // 5) 疾跑冲向立杆并抓杆攀爬
    if (Math.abs(f.x - pole.x) > 7) triggerAiDash(f, inp, pole.x >= f.x ? 1 : -1, frame);
    if (Math.abs(f.y - pole.y) > 6) { if (f.y < pole.y) inp.down = true; else inp.up = true; }
    if (Math.abs(f.x - pole.x) <= 13 && Math.abs(f.y - pole.y) <= 13) inp.up = true;
    return inp;
  }

  // =========================================================================
  // 赛事 3：西看台操场 · 热血格斗擂台（左右绿铁丝网护墙 + 前缘悬崖防失足 & 抱摔淘汰）
  // =========================================================================
  const safeLeft = ev.ringLeft + 14;
  const safeRight = ev.ringRight - 14;
  const safeFrontY = ev.ringBottomY - 10;
  if (f.y > safeFrontY && f.heldFighterSlot === null) {
    inp.up = true;
    if (f.x < safeLeft) inp.right = true;
    else if (f.x > safeRight) inp.left = true;
    return inp;
  }
  if (f.x < safeLeft && f.heldFighterSlot === null) { triggerAiDash(f, inp, 1, frame); return inp; }
  if (f.x > safeRight && f.heldFighterSlot === null) { triggerAiDash(f, inp, -1, frame); return inp; }

  // 1) 优先处理手中道具或抱摔倒地对手朝边绳轰飞
  if (tryUseHeldItemOrThrowVictim(f, inp, ev, fighters, weapons, target, 0, frame)) {
    return inp;
  }

  // 2) 全员积极争抢擂台空投道具（不再限制 tec，任何流派看到冰泉、爆弹、轮胎、球棍都会主动去捡）
  if (f.heldWeaponId === null && f.heldFighterSlot === null) {
    const searchRange = 85 + (aiW.weaponWeight || 8) * 6;
    const bestW = findBestNearbyWeapon(f, ev, weapons, searchRange, 48, 0);
    if (bestW && (!target || Math.hypot(target.x - f.x, target.y - f.y) > 26 || bestW.kind === 'potion' || bestW.kind === 'bomb')) {
      const wdx = bestW.x - f.x;
      const wdy = bestW.y - f.y;
      if (Math.abs(wdx) <= 18 && Math.abs(wdy) <= 12) {
        inp.pickupPressed = true; // 精准按 E 拾取空投道具
        return inp;
      }
      triggerAiDash(f, inp, wdx >= 0 ? 1 : -1, frame);
      if (Math.abs(wdy) > 5) { if (wdy > 0) inp.down = true; else inp.up = true; }
      return inp;
    }
  }

  if (!target) return inp;

  const dx = target.x - f.x;
  const dy = target.y - f.y;
  const dist = Math.hypot(dx, dy);

  // 3) 对手出大招或挥重武器时灵敏格挡反制（短促架盾不呆站）
  const targetDangerous = target.state === 'special' || target.state === 'weapon_swing' || target.state === 'jump_kick';
  if (targetDangerous && dist < 38 && f.state !== 'punch' && f.state !== 'kick' && Math.random() < 0.34) {
    inp.guard = true;
    return inp;
  }

  // 4) 残血且高退避性格仅做短暂拉扯，绝不消极发呆
  if (f.hp < 38 && aiW.fleeWeight >= 8 && dist < 32 && f.specialCdFrames > 40 && Math.random() < 0.22) {
    if (dx > 0 && f.x > safeLeft + 14) inp.left = true;
    else if (f.x < safeRight - 14) inp.right = true;
    else inp.guard = true;
    return inp;
  }

  // 5) 积极执行三连段、必杀技、抱摔与空中飞踢（攻击欲望拉满）
  if (tryExecuteCombat(f, inp, ev, fighters, weapons, target, 1.35)) {
    return inp;
  }

  // 6) 全速疾跑逼近目标 + 中距离起跳飞踢突袭
  if (Math.abs(dx) > 14) {
    triggerAiDash(f, inp, dx >= 0 ? 1 : -1, frame);
  }
  if (Math.abs(dy) > 6) {
    if (dy > 0) inp.down = true;
    else inp.up = true;
  }
  if (dist > 34 && dist < 68 && Math.abs(dy) < 13 && f.isDashing && Math.random() < 0.09) {
    inp.jumpPressed = true;
  }
  return inp;
}
