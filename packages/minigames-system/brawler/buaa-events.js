/**
 * 北航热血大运动会 · 四大北航实景赛事构建与 60Hz 规则推进引擎
 * 1:1 承袭 F:\nekketsu-march\src\engine\events.ts 精确场地长度、机关判定、1P 锁定镜头与计分逻辑
*/
import { computeDerivedStats } from './buaa-pvp-config.js';
import { buildEvent0Rooms, buildEvent1Rooms } from './buaa-rooms-data.js';

export const BUAA_EVENT_META = {
  0: {
    name: '北航学院路 16 房大越野',
    subtitle: '1:1 复刻原版 16 房：起跑土坡 → 穿北航教室 → 庭院双阶 → 屋顶与深巷 → 绿园双层桥 → 车街爬楼 → 高架道 → 地下管廊3段 → 东门终点',
    venue: '北航学院路 16 段实景越野',
    tip: '1:1 原版规则：禁必杀技 · 体力归零直接【淘汰】出局 · 每房争第1顺位 +4 分！',
  },
  1: {
    name: '操场北·8 房体能障碍屋',
    subtitle: '1:1 复刻原版 8 间障碍屋：入口 → 弹簧梯房 → 泳池长桥 → 滚筒阶梯 → 双层跑步机 → 无梯横杠 → 暗室塌陷水坑 → 向左冲线',
    venue: '北航体能馆 8 房连闯障碍赛',
    tip: '1:1 原版规则：禁必杀技 · 单房限时 60 秒 · 体力归零直接【淘汰】出局！',
  },
  2: {
    name: '北航体育馆·爬杆打彩球',
    subtitle: '背靠 2008 奥运体育馆双飞翼 · 紧邻双杆跨杆互踹争顶 · 击碎 240HP 彩球',
    venue: '北航奥运举重体育馆前坪',
    tip: '1:1 原版规则：禁必杀技 · 双杆紧邻可跨杆拳脚击落对手 · 砸碎彩球抢 +40 尾刀！',
  },
  3: {
    name: '西看台操场·格斗擂台赛',
    subtitle: '左右原版绿铁丝网护墙 + 前缘悬崖直接淘汰 · 唯一解锁全部角色必杀技！',
    venue: '北航 400m 标准操场',
    tip: '1:1 原版规则：唯一可用必杀技！左右铁丝网防掉出，摔下前缘高台直接【场外淘汰】！',
  },
};

let nextWeaponUid = 1;

export function getRoomForIndex(ev, roomIdx = 0) {
  if (!ev || !ev.rooms || ev.rooms.length === 0) return ev;
  const idx = Math.max(0, Math.min(ev.rooms.length - 1, roomIdx || 0));
  return ev.rooms[idx];
}

export function getFighterRoom(ev, f) {
  return getRoomForIndex(ev, f ? (f.roomIdx || 0) : (ev?.activeRoomIdx || 0));
}

export function getActiveRoom(ev) {
  return getRoomForIndex(ev, ev?.activeRoomIdx || 0);
}

export function getLocalRoomProgress(ev, room, f) {
  if (!room || !f) return 0;
  if (f.finished || f.roomExited) return 1;
  const rw = Math.max(1, room.width);
  if (room.exit?.dir === 'left' && (room.exit.zMin || 0) > 10) {
    const turnX = room.uTurnX || rw;
    const onUpperReturn = (!room.uTurnX || f.uTurnPassed) && f.z >= (room.exit.zMin - 8);
    return onUpperReturn
      ? 0.50 + 0.50 * Math.max(0, Math.min(1, 1 - f.x / rw))
      : 0.48 * Math.max(0, Math.min(1, f.x / turnX));
  }
  if (room.exit?.dir === 'left' || (ev?.eventId === 1 && room.idx === ((ev?.rooms?.length || 1) - 1))) {
    return Math.max(0, Math.min(1, (rw - f.x) / rw));
  }
  return Math.max(0, Math.min(1, f.x / rw));
}

export function getFighterGlobalProgress(ev, f) {
  if (!ev || !f) return 0;
  if (f.finished) return 1;
  if (!ev.rooms || ev.rooms.length === 0) {
    return Math.max(0, Math.min(1, f.x / Math.max(1, ev.stageLength)));
  }
  const rIdx = Math.max(0, Math.min(ev.rooms.length - 1, f.roomIdx || 0));
  const room = ev.rooms[rIdx];
  const local = getLocalRoomProgress(ev, room, f);
  return Math.max(0, Math.min(1, (rIdx + Math.max(0, Math.min(1, local))) / ev.rooms.length));
}

function findSafeRespawnZ(room, x, y, allowUpper = true) {
  let floorZ = 0;
  let inPit = false;
  for (const ob of room?.obstacles || []) {
    if (x >= ob.x - 4 && x <= ob.x + ob.w + 4 && y >= ob.yMin - 2 && y <= ob.yMax + 2) {
      if ((ob.kind === 'platform' || ob.kind === 'roof') && ob.h > floorZ) {
        if (!allowUpper && ob.solidCeiling) continue;
        floorZ = ob.h;
      } else if (ob.kind === 'pit' || ob.kind === 'hole') {
        inPit = true;
      }
    }
  }
  return inPit && floorZ === 0 ? 18 : floorZ;
}

export function createWeapon(kind, x, y, z = 0, roomIdx = 0) {
  const specs = {
    stick:    { romType: 0, name: '体操棒', dur: 6 },
    club:     { romType: 2, name: '双杠管', dur: 5 },
    dumbbell: { romType: 3, name: '哑铃', dur: 6 },
    bomb:     { romType: 7, name: '航模爆弹', dur: 1 },
    potion:   { romType: 5, name: '北航冰泉', dur: 1 },
    rock:     { romType: 6, name: '排球', dur: 4 },
    tire:     { romType: 9, name: '体能轮胎', dur: 4 },
  };
  const sp = specs[kind] || specs.stick;
  return {
    id: nextWeaponUid++,
    kind,
    romWeaponType: sp.romType,
    name: sp.name,
    roomIdx,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    heldBySlot: null,
    thrownBySlot: null,
    isDashThrow: false,
    durability: sp.dur,
    fuseTimer: 0,
    active: true,
  };
}

export function buildEventRuntime(eventId) {
  const meta = BUAA_EVENT_META[eventId] || BUAA_EVENT_META[0];
  const initialWeapons = [];

  if (eventId === 0 || eventId === 1) {
    const rooms = eventId === 0 ? buildEvent0Rooms() : buildEvent1Rooms();
    const r0 = rooms[0];
    for (const rm of rooms) {
      for (const wd of rm.weapons || []) {
        initialWeapons.push(createWeapon(wd.kind, wd.x, wd.y, wd.z || 0, rm.idx));
      }
    }
    const runtime = {
      eventId,
      rulesMode: 'pvp',
      name: meta.name,
      subtitle: meta.subtitle,
      venue: meta.venue,
      tip: meta.tip,
      timerFrames: eventId === 0 ? 60 * 360 : 60 * 60,
      roomTimerMaxFrames: eventId === 1 ? 60 * 60 : 0,
      finalCountdownActive: false,
      countdownFrames: 96,
      goFlashFrames: 0,
      rooms,
      activeRoomIdx: 0,
      roomExitCount: 0,
      roomElapsedFrames: 0,
      roomAiGraceFrames: 0,
      roomSwitchDelay: 0,
      goalAiGraceFrames: 0,
      roomTransitionTimer: 0,
      roomBannerTimer: 0,
      roomBannerText: '',
      stageLength: r0.width,
      yMin: r0.yMin,
      yMax: r0.yMax,
      cameraX: 0,
      viewWidth: 426,
      obstacles: r0.obstacles,
      projectiles: [],
      ballHp: 0,
      ballMaxHp: 0,
      ballX: 0,
      ballY: 0,
      ballZ: 0,
      ballShake: 0,
      ballBroken: false,
      poles: [],
      ringLeft: 0,
      ringRight: r0.width,
      ringTopY: r0.yMin,
      ringBottomY: r0.yMax,
      ringZ: 0,
      weaponSpawnTimer: 0,
      eventDone: false,
      eventDoneTimer: 0,
    };
    return { runtime, initialWeapons };
  }

  if (eventId === 2) {
    // 赛事 2：北航奥运体育馆前坪 · 爬杆打彩球（1:1 原版 180s 计时 + 24px 紧邻双杆支持跨杆互踹 + 双体操棒起始道具）
    const runtime = {
      eventId: 2,
      rulesMode: 'pvp',
      name: meta.name,
      subtitle: meta.subtitle,
      venue: meta.venue,
      tip: meta.tip,
      timerFrames: 60 * 180,
      countdownFrames: 96,
      goFlashFrames: 0,
      stageLength: 256,
      yMin: 156,
      yMax: 196,
      cameraX: 0,
      viewWidth: 426,
      obstacles: [],
      projectiles: [],
      ballHp: 320,
      ballMaxHp: 320,
      ballX: 128,
      ballY: 176,
      ballZ: 82,
      ballShake: 0,
      ballBroken: false,
      poles: [
        { x: 116, y: 176, topZ: 82 },
        { x: 140, y: 176, topZ: 82 },
      ],
      ringLeft: 0,
      ringRight: 256,
      ringTopY: 156,
      ringBottomY: 196,
      ringZ: 0,
      weaponSpawnTimer: 320,
      eliminatedCount: 0,
      eventDone: false,
      eventDoneTimer: 0,
    };
    initialWeapons.push(createWeapon('stick', 110, 182), createWeapon('stick', 206, 174));
    return { runtime, initialWeapons };
  }

  // 赛事 3：北航 400m 标准操场 · 格斗淘汰赛高台擂台（1:1 原版 240s + 左右绿铁丝网护墙 + 前缘悬崖直接场外淘汰）
  const runtime = {
    eventId: 3,
    rulesMode: 'pvp',
    name: meta.name,
    subtitle: meta.subtitle,
    venue: meta.venue,
    tip: meta.tip,
    timerFrames: 60 * 240,
    countdownFrames: 96,
    goFlashFrames: 0,
    stageLength: 256,
    yMin: 138,
    yMax: 200,
    cameraX: 0,
    viewWidth: 426,
    obstacles: [],
    projectiles: [],
    ballHp: 0,
    ballMaxHp: 0,
    ballX: 0,
    ballY: 0,
    ballZ: 0,
    ballShake: 0,
    ballBroken: false,
    poles: [],
    ringLeft: 24,
    ringRight: 232,
    ringTopY: 140,
    ringBottomY: 188,
    ringZ: 22,
    fenceFrontGap: 0,
    weaponSpawnTimer: 220,
    eliminatedCount: 0,
    eventDone: false,
    eventDoneTimer: 0,
  };
  initialWeapons.push(createWeapon('stick', 104, 164, 22), createWeapon('bomb', 156, 154, 22));
  return { runtime, initialWeapons };
}

export function handleBallBreakHit(ev, attacker, fighters, floatingTexts, audio, onScoreDelta) {
  if (ev.ballBroken) return;
  const hitPower = attacker.pvpStats ? computeDerivedStats(attacker.pvpStats).ballHitDmg : 12;

  onScoreDelta(attacker, 1); // +5 分每次砸球
  ev.ballHp = Math.max(0, ev.ballHp - hitPower);
  ev.ballShake = 12;
  audio.sfxBallHit();
  floatingTexts.push({
    x: ev.ballX,
    y: ev.ballY,
    z: ev.ballZ + 18,
    text: `彩球 -${hitPower} (+5)`,
    color: '#ffe066',
    timer: 28,
    maxTimer: 28,
  });

  if (ev.ballHp <= 0) {
    ev.ballBroken = true;
    ev.eventDone = true;
    ev.eventDoneReason = `${attacker.displayName} 击破彩球 · 比赛结束！`;
    ev.eventDoneMaxTimer = 108;
    ev.eventDoneTimer = 108;
    audio.sfxExplosion();
    audio.sfxMatchFinishWhistle?.();
    onScoreDelta(attacker, 8); // 尾刀 +40 分
    floatingTexts.push({
      x: ev.ballX,
      y: ev.ballY,
      z: ev.ballZ + 28,
      text: `${attacker.displayName} 击碎彩球 +40!`,
      color: '#57ff9a',
      timer: 90,
      maxTimer: 90,
    });
    for (const f of fighters) {
      f.vx = 0; f.vy = 0;
      if (f.climbingPole >= 0) {
        f.climbingPole = -1;
        f.state = f.slot === attacker.slot ? 'victory' : 'jump';
        f.vz = 2.4;
      } else if (f.slot === attacker.slot) {
        f.state = 'victory';
      }
    }
  }
}

export function stepEventRules(ev, fighters, weapons, floatingTexts, audio, onScoreDelta) {
  if (ev.ballShake > 0) ev.ballShake--;

  if (ev.eventId === 2 || ev.eventId === 3) {
    ev.cameraX = -Math.floor((ev.viewWidth - 256) / 2);
  }

  if (ev.eventDone) {
    ev.eventDoneTimer--;
    return;
  }

  if (ev.countdownFrames > 0) {
    if (ev.countdownFrames === 95 || ev.countdownFrames === 63 || ev.countdownFrames === 31) {
      audio.sfxCountdown(false);
    }
    ev.countdownFrames--;
    if (ev.countdownFrames === 0) {
      ev.goFlashFrames = 26;
      audio.sfxCountdown(true);
    }
    return;
  }
  if ((ev.goFlashFrames || 0) > 0) ev.goFlashFrames--;

  if (ev.timerFrames > 0) ev.timerFrames--;

  // 1:1 原版 FC《热血进行曲》同房齐步切房引擎（0 16房越野 / 1 8房障碍屋）：
  // 4 人始终在同一房间内竞速与混战；先出房拿 +4/+2/+1/+0 分并在画框外亮「第X顺位」等待，
  // 全员出房（或障碍屋单房限时到）后一并黑闪切进下一房，按出房顺位错峰抢先起跑
  if (ev.eventId === 0 || ev.eventId === 1) {
    if (ev.roomTransitionTimer > 0) ev.roomTransitionTimer--;
    if (ev.roomBannerTimer > 0) ev.roomBannerTimer--;
    ev.roomElapsedFrames = (ev.roomElapsedFrames || 0) + 1;

    for (const f of fighters) {
      if ((f.offscreenPullCd || 0) > 0) f.offscreenPullCd--;
      if ((f.roomEntryDelay || 0) > 0) {
        f.roomEntryDelay--;
        if (f.roomEntryDelay === 0) {
          f.invulnTimer = Math.max(f.invulnTimer || 0, 18);
        }
      }
    }

    const activeRoom = getActiveRoom(ev);
    const isLastRoom = !ev.rooms || ev.activeRoomIdx >= ev.rooms.length - 1;
    ev.stageLength = activeRoom.width;
    ev.obstacles = activeRoom.obstacles;
    ev.yMin = activeRoom.yMin;
    ev.yMax = activeRoom.yMax;

    // 1:1 原版淘汰制结算：若竞速途中其余 3 名选手体力全部耗尽【淘汰】，仅剩最后 1 人存活（或全灭），比赛立即决出优胜
    const aliveInRace = fighters.filter((f) => !f.eliminated && f.hp > 0);
    if (aliveInRace.length <= 1 && fighters.filter((f) => f.finishOrder > 0).length === 0) {
      if (aliveInRace.length === 1) {
        const survivor = aliveInRace[0];
        survivor.finishOrder = 1;
        survivor.finished = true;
        survivor.state = 'victory';
        survivor.vx = 0;
        survivor.vy = 0;
        onScoreDelta(survivor, 10); // +50 分冠军奖励
        floatingTexts.push({
          roomIdx: ev.activeRoomIdx,
          x: survivor.x,
          y: survivor.y,
          z: survivor.z + 36,
          text: `对手全淘汰! ${survivor.displayName} 优胜 +50!`,
          color: '#ffe066',
          timer: 95,
          maxTimer: 95,
        });
      }
      ev.eventDone = true;
      ev.eventDoneReason = aliveInRace.length === 1
        ? `${aliveInRace[0].displayName} 淘汰全员 · 独自优胜！`
        : '全员体力耗尽 · 比赛结束！';
      ev.eventDoneMaxTimer = 105;
      ev.eventDoneTimer = 105;
      audio.sfxMatchFinishWhistle?.();
      return;
    }

    // 1:1 原版 EV1 R03 动态滚动实验圆筒推进（沿地面循环向左滚动，滚到左端后从右侧重新滚出）
    for (const ob of activeRoom.obstacles || []) {
      if (ob.kind === 'rolling_barrel') {
        if (typeof ob.curX !== 'number') ob.curX = ob.x;
        ob.curX += ob.vx ?? -1.15;
        const minB = ob.minX ?? 50;
        const maxB = ob.maxX ?? (activeRoom.width - 60);
        if (ob.curX < minB) ob.curX = maxB;
        else if (ob.curX > maxB) ob.curX = minB;
      }
    }

    // 统一全员切入下一间房（严格按本房出房顺位 1→2→3→4 错峰发车，复刻原版 Bank 31 $E20C/$C95D）
    const advanceAllToNextRoom = (reasonBanner = null) => {
      if (!ev.rooms || ev.activeRoomIdx >= ev.rooms.length - 1) return;
      const nextIdx = ev.activeRoomIdx + 1;
      const nextRoom = ev.rooms[nextIdx];

      const ordered = [...fighters].sort((a, b) => {
        const oa = a.roomExitOrder > 0 ? a.roomExitOrder : 99;
        const ob = b.roomExitOrder > 0 ? b.roomExitOrder : 99;
        if (oa !== ob) return oa - ob;
        return getLocalRoomProgress(ev, activeRoom, b) - getLocalRoomProgress(ev, activeRoom, a);
      });

      ev.activeRoomIdx = nextIdx;
      ev.roomTransitionTimer = 16;
      ev.roomBannerText = '';
      ev.roomBannerTimer = 0;
      ev.roomExitCount = 0;
      ev.roomElapsedFrames = 0;
      ev.roomAiGraceFrames = 0;
      ev.roomSwitchDelay = 0;
      ev.stageLength = nextRoom.width;
      ev.obstacles = nextRoom.obstacles;
      ev.yMin = nextRoom.yMin;
      ev.yMax = nextRoom.yMax;
      if (ev.eventId === 1 && ev.roomTimerMaxFrames > 0) {
        ev.timerFrames = ev.roomTimerMaxFrames;
      }

      const laneOffsets = [-9, -3, 3, 9];
      const spawnDir = nextRoom.spawn.facing || 1;
      let activeRankIdx = 0;
      ordered.forEach((f) => {
        if (f.heldFighterSlot !== null && fighters[f.heldFighterSlot]) {
          fighters[f.heldFighterSlot].carriedBySlot = null;
          f.heldFighterSlot = null;
        }
        f.carriedBySlot = null;
        f.roomIdx = nextIdx;
        f.roomExited = false;
        f.roomExitOrder = 0;
        f.uTurnPassed = false;
        // 还原原版《热血进行曲》铁律：体力归零已被【淘汰】的选手永久出局，切入下一房绝不复活
        if (f.eliminated || f.hp <= 0) {
          f.eliminated = true;
          f.hp = 0;
          f.state = 'ko';
          f.roomEntryDelay = 0;
          if (f.heldWeaponId !== null) {
            const w = weapons.find((item) => item.id === f.heldWeaponId);
            if (w && w.heldBySlot === f.slot) {
              w.heldBySlot = null;
              w.thrownBySlot = null;
            }
            f.heldWeaponId = null;
          }
          return;
        }
        // 复刻原版错峰出场：第1顺位立即抢跑，第2/3/4顺位依次晚 10/20/30 帧进场
        f.roomEntryDelay = activeRankIdx * 10;
        f.x = nextRoom.spawn.x;
        f.y = Math.max(nextRoom.yMin + 4, Math.min(nextRoom.yMax - 4, nextRoom.spawn.y + laneOffsets[activeRankIdx]));
        activeRankIdx++;
        f.z = nextRoom.spawn.z || 0;
        f.vx = 0;
        f.vy = 0;
        f.vz = 0;
        f.facing = spawnDir;
        f.climbingLadder = -1;
        f.inWater = false;
        f.offscreenPullCd = 45;
        if (f.state === 'climb' || f.state === 'swim' || f.state === 'knockback' || f.state === 'down') {
          f.state = 'idle';
        }
        if (f.heldWeaponId !== null) {
          const w = weapons.find((item) => item.id === f.heldWeaponId);
          if (w) { w.roomIdx = nextIdx; w.x = f.x; w.y = f.y; w.z = f.z + 14; }
        }
      });

      const maxCamNext = Math.max(0, nextRoom.width - ev.viewWidth);
      ev.cameraX = spawnDir < 0 ? maxCamNext : 0;
      audio.sfxConfirm();
    };

    // 1) 中途房间：检测出口过门、按顺位亮牌等待、全员出房后齐步切入下一房
    if (!isLastRoom && ev.rooms && ev.rooms.length > 0) {
      const ex = activeRoom.exit;
      if (ev.roomSwitchDelay > 0) {
        ev.roomSwitchDelay--;
        if (ev.roomSwitchDelay === 0) {
          advanceAllToNextRoom();
          return;
        }
      } else if (ex) {
        const roomBonusPts = [4, 2, 1, 0]; // 原版 Bank 31 $E493: +4 / +2 / +1 / +0 分
        for (const f of fighters) {
          if (f.eliminated || f.finished || f.roomExited || f.carriedBySlot !== null || (f.roomEntryDelay || 0) > 0) continue;
          // U 字折返房强制打卡判定：选手必须先跑完一楼全程抵达右端折返区 (x >= uTurnX) 解锁折返资格，杜绝原地跳折返作弊
          if (activeRoom.uTurnX && !f.uTurnPassed && f.x >= activeRoom.uTurnX - 6) {
            f.uTurnPassed = true;
            if (f.isHuman) {
              audio.sfxScore?.();
              floatingTexts.push({
                roomIdx: ev.activeRoomIdx,
                x: f.x - 10,
                y: f.y,
                z: f.z + 30,
                text: '↺ 折返打卡！上二楼←冲！',
                color: '#57ff9a',
                timer: 52,
                maxTimer: 52,
              });
            }
          }
          const zOk = f.z >= (ex.zMin || 0) - 6;
          const yOk = (ex.yMin === undefined || f.y >= ex.yMin - 3) && (ex.yMax === undefined || f.y <= ex.yMax + 3);
          const uTurnOk = !activeRoom.uTurnX || Boolean(f.uTurnPassed);
          const xOk = ex.dir === 'left' ? (f.x <= ex.x) : (f.x >= ex.x);
          // 走到门边 X 但贴着下边没对准门洞 Y 时，给出清晰向上引导提示（杜绝贴底边穿墙过门）
          if (f.isHuman && uTurnOk && zOk && xOk && !yOk && (f.specialFailHintCd || 0) <= 0) {
            f.specialFailHintCd = 45;
            floatingTexts.push({
              roomIdx: ev.activeRoomIdx,
              x: f.x - 16,
              y: f.y,
              z: f.z + 30,
              text: '↑ 往上方门洞出房!',
              color: '#ffe55c',
              timer: 42,
              maxTimer: 42,
            });
          }
          const hitExit = uTurnOk && zOk && yOk && xOk;
          if (hitExit) {
            // 若背着对手出房，先把对手放在门口方便其随后跟出
            if (f.heldFighterSlot !== null && fighters[f.heldFighterSlot]) {
              const victim = fighters[f.heldFighterSlot];
              victim.carriedBySlot = null;
              victim.x = ex.dir === 'left' ? Math.max(ex.x + 14, f.x) : Math.min(ex.x - 14, f.x);
              victim.z = f.z;
              victim.state = 'idle';
              f.heldFighterSlot = null;
            }
            ev.roomExitCount = (ev.roomExitCount || 0) + 1;
            f.roomExited = true;
            f.roomExitOrder = ev.roomExitCount;
            f.vx = 0;
            f.vy = 0;
            f.vz = 0;
            f.climbingLadder = -1;
            f.inWater = false;
            f.state = 'idle';
            const pts = roomBonusPts[f.roomExitOrder - 1] ?? 0;
            if (pts > 0) onScoreDelta(f, pts / 5);
            if (f.isHuman || f.roomExitOrder === 1) audio.sfxConfirm();
            else audio.sfxScore();
            floatingTexts.push({
              roomIdx: ev.activeRoomIdx,
              x: ex.dir === 'left' ? ex.x + 18 : ex.x - 20,
              y: f.y,
              z: f.z + 32,
              text: `第${f.roomExitOrder}顺位${pts > 0 ? ` +${pts}` : ''}`,
              color: f.roomExitOrder === 1 ? '#ffe55c' : '#8ef0ff',
              timer: 64,
              maxTimer: 64,
            });
          }
        }

        const aliveInRoomCount = fighters.filter((f) => !f.eliminated).length;
        const stillInRoom = fighters.filter((f) => !f.eliminated && !f.roomExited);
        if (stillInRoom.length === 0) {
          ev.roomSwitchDelay = 16; // 停顿 0.27 秒展示全员顺位牌后黑闪切入下一房
        } else if (aliveInRoomCount >= 3 && stillInRoom.length === 1) {
          // 复刻原版 FC 切房节奏：前 3 名（+4/+2/+1 分）全部出房后，最后 1 名（第4顺位 +0分）已无分可争，立即定格顺位并齐步切入下一房开战，绝不让玩家干等或独自跑空房
          const lastRunner = stillInRoom[0];
          if (lastRunner.heldFighterSlot !== null && fighters[lastRunner.heldFighterSlot]) {
            fighters[lastRunner.heldFighterSlot].carriedBySlot = null;
            lastRunner.heldFighterSlot = null;
          }
          if (lastRunner.carriedBySlot !== null && fighters[lastRunner.carriedBySlot]) {
            fighters[lastRunner.carriedBySlot].heldFighterSlot = null;
            lastRunner.carriedBySlot = null;
          }
          ev.roomExitCount = (ev.roomExitCount || 0) + 1;
          lastRunner.roomExited = true;
          lastRunner.roomExitOrder = ev.roomExitCount;
          lastRunner.vx = 0; lastRunner.vy = 0; lastRunner.vz = 0;
          lastRunner.climbingLadder = -1;
          lastRunner.inWater = false;
          lastRunner.state = 'idle';
          ev.roomSwitchDelay = 20;
        } else if (ev.roomExitCount >= 1 && stillInRoom.every((f) => !f.isHuman)) {
          // 仅剩 2 人存活且玩家已拿第 1 顺位出房时，给 AI 最多 3.5 秒冲门时间后自动切房
          ev.roomAiGraceFrames = (ev.roomAiGraceFrames || 0) + 1;
          if (ev.roomAiGraceFrames >= 60 * 3.5) {
            advanceAllToNextRoom();
            return;
          }
        } else {
          ev.roomAiGraceFrames = 0;
        }
      }

      // 原版计时器归零判定（Bank 31 $E0F0）：障碍屋单房超时强制切下一房；大越野总时归零直接结算
      if (ev.timerFrames === 0) {
        if (ev.eventId === 1) {
          advanceAllToNextRoom(`时间到！全员进入 ${ev.rooms[ev.activeRoomIdx + 1].shortName}`);
          return;
        }
        // 大越野总时间归零：直接结算全场
        const rankUnits = [10, 6, 3, 1];
        let fc = fighters.filter((f) => f.finishOrder > 0).length;
        const unfinished = fighters
          .filter((f) => f.finishOrder === 0)
          .sort((a, b) => getFighterGlobalProgress(ev, b) - getFighterGlobalProgress(ev, a));
        for (const u of unfinished) {
          fc++;
          u.finishOrder = fc;
          onScoreDelta(u, rankUnits[fc - 1] ?? 1);
        }
        ev.eventDone = true;
        ev.eventDoneReason = '时间到 · 比赛结束！';
        ev.eventDoneMaxTimer = 102;
        ev.eventDoneTimer = 102;
        audio.sfxMatchFinishWhistle?.();
        return;
      }
    }

    // 2) 原版领跑者跟随镜头 + 掉出屏幕左边界扣 -2 分拉回（Bank 31 $E136–$E1A0）
    const vw = ev.viewWidth;
    const maxCamLimit = Math.max(0, activeRoom.width - vw);
    const visibleInRoom = fighters.filter(
      (f) => !f.eliminated && !f.roomExited && !f.finished && !((f.roomEntryDelay || 0) > 0)
    );
    let leader = null;
    if (visibleInRoom.length > 0) {
      leader = [...visibleInRoom].sort(
        (a, b) => getLocalRoomProgress(ev, activeRoom, b) - getLocalRoomProgress(ev, activeRoom, a)
      )[0];
    }

    const isTwoFloorTurnaround = activeRoom.exit?.dir === 'left' && (activeRoom.exit.zMin || 0) > 10;
    const goingLeft =
      (isTwoFloorTurnaround && leader && leader.z >= (activeRoom.exit.zMin || 0) - 8) ||
      (ev.eventId === 1 && isLastRoom);

    if (leader) {
      const leadOffset = Math.round(vw * (goingLeft ? 0.60 : 0.38));
      let targetCam = Math.max(0, Math.min(maxCamLimit, leader.x - leadOffset));
      // 玩家视野保护：在双层折返房玩家仍在 1 楼（不受出屏拉回保护）或正在爬梯时，镜头始终保底把真人玩家框在可见视野内，杜绝「盲爬」
      const liveHuman = visibleInRoom.find((f) => f.isHuman);
      if (liveHuman && ((isTwoFloorTurnaround && liveHuman.z < (activeRoom.exit.zMin || 0) - 8) || liveHuman.climbingLadder >= 0)) {
        const minCamForHuman = Math.max(0, liveHuman.x - (vw - 44));
        const maxCamForHuman = Math.min(maxCamLimit, Math.max(0, liveHuman.x - 40));
        targetCam = Math.max(minCamForHuman, Math.min(maxCamForHuman, targetCam));
      }
      ev.cameraX += (targetCam - ev.cameraX) * 0.22;
    }

    // 掉队出屏惩罚：复刻原版掉出屏幕尾缘扣 2 分并强制拉回画框边沿（双层折返房不拉爬梯一楼选手）
    if (ev.roomElapsedFrames > 50 && visibleInRoom.length >= 2 && maxCamLimit > 20 && leader) {
      for (const f of visibleInRoom) {
        if (f.slot === leader.slot || (f.offscreenPullCd || 0) > 0 || f.carriedBySlot !== null) continue;
        if (isTwoFloorTurnaround && goingLeft && f.z < (activeRoom.exit.zMin || 0) - 8) continue;
        if (f.climbingLadder >= 0) continue;

        const fellBehind = goingLeft
          ? (f.x > ev.cameraX + vw + 8)
          : (f.x < ev.cameraX - 8);
        if (fellBehind) {
          const snapX = goingLeft
            ? Math.max(18, Math.min(activeRoom.width - 18, ev.cameraX + vw - 22))
            : Math.max(18, Math.min(activeRoom.width - 18, ev.cameraX + 22));
          f.x = snapX;
          const allowUpperSnap = !activeRoom.uTurnX || Boolean(f.uTurnPassed);
          f.z = Math.max(f.z, findSafeRespawnZ(activeRoom, snapX, f.y, allowUpperSnap) + 8);
          f.vx = 0;
          f.vy = 0;
          f.vz = 1.4;
          f.inWater = false;
          if (f.state === 'down' || f.state === 'swim' || f.state === 'hit') f.state = 'jump';
          f.offscreenPullCd = 75;
          f.invulnTimer = 24;
          onScoreDelta(f, -0.4); // 精确扣 2 分（原版 $E19E: #$FE = -2）
          audio.sfxHit(false);
          floatingTexts.push({
            roomIdx: ev.activeRoomIdx,
            x: snapX,
            y: f.y,
            z: f.z + 28,
            text: '掉队 -2!',
            color: '#ff6b6b',
            timer: 42,
            maxTimer: 42,
          });
        }
      }
    }

    // 3) 终点房 GOAL 冲线结算（4 人同房冲线，几秒内全员过线；原版 $E2DD/$E44C）
    const rankUnits = [10, 6, 3, 1]; // +50, +30, +15, +5
    let finishedCount = fighters.filter((f) => f.finishOrder > 0).length;
    for (const f of fighters) {
      if (f.finished && f.finishOrder === 0) {
        finishedCount++;
        f.finishOrder = finishedCount;
        f.state = 'victory';
        f.vx = 0;
        f.vy = 0;
        const pts = rankUnits[finishedCount - 1] ?? 1;
        onScoreDelta(f, pts);
        if (finishedCount === 1) audio.sfxConfirm();
        else audio.sfxScore();
        floatingTexts.push({
          roomIdx: f.roomIdx || 0,
          x: f.x - 16,
          y: f.y,
          z: f.z + 36,
          text: `第${finishedCount}名 +${pts * 5}!`,
          color: '#ffe066',
          timer: 75,
          maxTimer: 75,
        });
      }
    }

    if (isLastRoom) {
      const unfinishedInGoal = fighters.filter((f) => !f.eliminated && f.finishOrder === 0);
      if (finishedCount >= 1 && unfinishedInGoal.length > 0 && unfinishedInGoal.every((f) => !f.isHuman)) {
        ev.goalAiGraceFrames = (ev.goalAiGraceFrames || 0) + 1;
      } else {
        ev.goalAiGraceFrames = 0;
      }

      const aliveTotal = fighters.filter((f) => !f.eliminated).length;
      const topThreeDone = aliveTotal >= 3 && finishedCount >= aliveTotal - 1;
      if (topThreeDone) {
        ev.goalLastGraceFrames = (ev.goalLastGraceFrames || 0) + 1;
      } else {
        ev.goalLastGraceFrames = 0;
      }
      if (finishedCount >= Math.max(1, aliveTotal) || ev.timerFrames === 0 || (ev.goalLastGraceFrames || 0) >= 42 || (ev.goalAiGraceFrames || 0) >= 60 * 4) {
        const unfinished = fighters
          .filter((f) => !f.eliminated && f.finishOrder === 0)
          .sort((a, b) => getFighterGlobalProgress(ev, b) - getFighterGlobalProgress(ev, a));
        for (const u of unfinished) {
          finishedCount++;
          u.finishOrder = finishedCount;
          const pts = rankUnits[finishedCount - 1] ?? 1;
          onScoreDelta(u, pts);
        }
        ev.eventDone = true;
        ev.eventDoneReason = ev.timerFrames === 0 ? '时间到 · 冲线结算！' : '冲过终点 · 比赛结束！';
        ev.eventDoneMaxTimer = 102;
        ev.eventDoneTimer = 102;
        audio.sfxMatchFinishWhistle?.();
      }
    }
    return;
  }

  // 赛事 2：爬杆打球（1:1 原版全员淘汰优胜判定 + 器械补给）
  if (ev.eventId === 2) {
    const aliveInPole = fighters.filter((f) => !f.eliminated && f.hp > 0);
    if (aliveInPole.length <= 1) {
      if (aliveInPole.length === 1) {
        const survivor = aliveInPole[0];
        if (survivor.climbingPole >= 0) survivor.climbingPole = -1;
        survivor.state = 'victory';
        survivor.vx = 0; survivor.vy = 0;
        onScoreDelta(survivor, 8); // +40 分制霸优胜
        floatingTexts.push({
          x: survivor.x,
          y: survivor.y,
          z: survivor.z + 36,
          text: `对手全淘汰! ${survivor.displayName} +40!`,
          color: '#ffe066',
          timer: 95,
          maxTimer: 95,
        });
      }
      ev.eventDone = true;
      ev.eventDoneReason = aliveInPole.length === 1
        ? `${aliveInPole[0].displayName} 淘汰全员 · 比赛结束！`
        : '全员淘汰 · 比赛结束！';
      ev.eventDoneMaxTimer = 105;
      ev.eventDoneTimer = 105;
      audio.sfxMatchFinishWhistle?.();
      return;
    }
    if (ev.weaponSpawnTimer > 0) ev.weaponSpawnTimer--;
    if (ev.weaponSpawnTimer === 0 && weapons.filter((w) => w.active).length < 3) {
      ev.weaponSpawnTimer = 320;
      const sx = Math.random() < 0.5 ? 52 : 204;
      const pool = ['stick', 'rock', 'potion'];
      weapons.push(createWeapon(pool[Math.floor(Math.random() * pool.length)], sx, 174, 36));
    }
    if (ev.timerFrames === 0) {
      ev.eventDone = true;
      ev.eventDoneReason = '时间到 · 比赛结束！';
      ev.eventDoneMaxTimer = 102;
      ev.eventDoneTimer = 102;
      audio.sfxMatchFinishWhistle?.();
    }
    return;
  }

  // 赛事 3：操场擂台道具空投与胜者判定
  if (ev.eventId === 3) {
    if (ev.weaponSpawnTimer > 0) ev.weaponSpawnTimer--;
    if (ev.weaponSpawnTimer === 0 && weapons.filter((w) => w.active).length < 3) {
      ev.weaponSpawnTimer = 210 + Math.floor(Math.random() * 140);
      const pool = ['stick', 'club', 'dumbbell', 'bomb', 'potion', 'tire'];
      const kind = pool[Math.floor(Math.random() * pool.length)];
      const sx = ev.ringLeft + 24 + Math.random() * (ev.ringRight - ev.ringLeft - 48);
      const sy = ev.ringTopY + 12 + Math.random() * (ev.ringBottomY - ev.ringTopY - 24);
      weapons.push(createWeapon(kind, sx, sy, 85));
    }

    const alive = fighters.filter((f) => !f.eliminated && f.hp > 0);
    if (alive.length <= 1 || ev.timerFrames === 0) {
      if (alive.length === 1) {
        const winner = alive[0];
        winner.state = 'victory';
        winner.vx = 0; winner.vy = 0;
        onScoreDelta(winner, 10); // +50 分擂台冠军
        floatingTexts.push({
          x: winner.x,
          y: winner.y,
          z: winner.z + 36,
          text: `优胜 ${winner.displayName} +50!`,
          color: '#ffe066',
          timer: 100,
          maxTimer: 100,
        });
      }
      ev.eventDone = true;
      ev.eventDoneReason = alive.length === 1 ? `${alive[0].displayName} 制霸擂台 · 比赛结束！` : '时间到 · 比赛结束！';
      ev.eventDoneMaxTimer = 108;
      ev.eventDoneTimer = 108;
      audio.sfxMatchFinishWhistle?.();
    }
  }
}
