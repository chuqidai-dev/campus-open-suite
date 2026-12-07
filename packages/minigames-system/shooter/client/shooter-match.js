import * as THREE from '../../../../vendor/three/build/three.module.js';
import {
  ARMOR_ITEMS,
  ECONOMY_CONFIG,
  SHOOTER_MODES,
  WEAPONS,
} from './shooter-config.js';
import { raycastActors } from './shooter-weapons.js';
import { isMobileTouchUI } from '../../../art-engine/src/campus-keybinds.js';

/**
 * 《航迹协议 · BUAA VALOR》解耦权威对战状态机
 * 完整支持：
 * 1) 团队死斗 (tdm)：3v3 / 5v5，率先 30 杀获胜，3s 复活，随时 B 键免费切枪
 * 2) 爆破攻防 (plant)：3v3 / 5v5，12s 备战买枪期（光子屏障）→ A/B 点安放与拆除能源核芯 Spike → 经济结算与半场换边
 *
 * 架构解耦：所有核心操作经由 dispatchAction 驱动，Phase 3 接入独立联机 WS 零返工
 */

export class ShooterMatchEngine {
  constructor({ world, fpsCtrl, weapons, agents, bots, audio, callbacks }) {
    this.world = world;
    this.fpsCtrl = fpsCtrl;
    this.weapons = weapons;
    this.agents = agents;
    this.bots = bots;
    this.audio = audio;
    this.cb = callbacks || {};

    this.fpsCtrl.onJumpPad = (jp) => {
      this.audio.playSkill('updraft');
      this.cb.onToast?.(`光子跃迁 → ${jp.label || '制高点'}！`);
    };

    this.mapDef = null;
    this.running = false;
    this.mode = 'tdm';
    this.teamSize = 3;
    this.difficulty = 'veteran';
    this.isOnlineMatch = false;
    this.isOnlineHost = false;
    this.mySid = 0;

    // 玩家自身实体（与 Bot 同构接口，供统一射线与状态查询）
    this.player = {
      id: 'player_self',
      slotKey: 'atk_0',
      name: '北航特工',
      uid: 0,
      gid: '',
      sid: 0,
      isPlayer: true,
      isHuman: true,
      isAlly: true,
      team: 'atk',
      agentId: 'aero',
      position: this.fpsCtrl.position,
      yaw: 0,
      hp: 100,
      shield: 25,
      armorType: 'light',
      alive: true,
      crouching: false,
      kills: 0,
      deaths: 0,
      assists: 0,
      roundKills: 0,
      creds: ECONOMY_CONFIG.startCreds,
      respawnTimer: 0,
    };

    // 战局核心状态
    this.state = {
      mode: 'tdm',
      phase: 'idle', // 'buy' | 'live' | 'post' | 'ended'
      phaseTimer: 0,
      roundNum: 1,
      scoreAtk: 0,
      scoreDef: 0,
      lossStreakAtk: 0,
      lossStreakDef: 0,
      atkPlanSite: 'A',
      spikeCarrierId: null,
      spikePlanted: false,
      spikeSiteId: null,
      spikePos: null,
      spikeTimer: 0,
      spikeBeepAcc: 0,
      playerPlantProgress: 0,
      playerDefuseProgress: 0,
      defuseHalfReached: false,
      winnerTeam: null,
      roundBanner: '',
      roundBannerSub: '',
      bannerTimer: 0,
      vendingPhase: 'idle', // 'idle' (等下波预告) | 'countdown' (已公布随机争夺点，倒计时中)
      vendingDropTimer: 2.0,
      vendingTargetId: null,
      vendingTargetName: '',
      vendingTargetPos: null,
      vendingLastStationId: null,
      vendingLastStationName: '',
      vendingLastStationPos: null,
      vendingBeepSec: 0,
    };

    this.killFeed = [];
    this.damageFlash = 0;
    this.drinkSpeedTimer = 0;
    this._drinkPickupCd = 0;
    this.hitMarker = { timer: 0, headshot: false, kill: false };
    this._fireHeld = false;
    this._plantHeld = false;
    this._defuseHeld = false;
  }

  getAllActors() {
    return [this.player, ...this.bots.bots];
  }

  startMatch({
    mapDef,
    mode = 'tdm',
    teamSize = 3,
    agentId = 'aero',
    difficulty = 'veteran',
    playerName = '北航特工',
    playerUid = 0,
    playerGid = '',
    mySid = 0,
    playerTeam = 'atk',
    playerSlotKey = '',
    roomSlots = null,
    isOnlineMatch = false,
    isOnlineHost = false,
  }) {
    this.mapDef = mapDef;
    this.mode = SHOOTER_MODES[mode] ? mode : 'tdm';
    this.teamSize = teamSize === 5 ? 5 : 3;
    this.difficulty = difficulty;
    this.running = true;
    this.isOnlineMatch = !!isOnlineMatch;
    this.isOnlineHost = !!isOnlineHost;
    this.mySid = mySid || 0;

    this.player.name = playerName || '北航特工';
    this.player.uid = playerUid || 0;
    this.player.gid = playerGid || '';
    this.player.sid = this.mySid;
    this.player.slotKey = playerSlotKey || `${playerTeam === 'def' ? 'def' : 'atk'}_0`;
    this.player.agentId = agentId;
    this.player.team = playerTeam === 'def' ? 'def' : 'atk';
    this.player.kills = 0;
    this.player.deaths = 0;
    this.player.assists = 0;
    this.player.roundKills = 0;
    this.player.creds = ECONOMY_CONFIG.startCreds;
    this.player.armorType = 'light';
    this.player.shield = 25;

    this.agents.setAgent(agentId);
    this.killFeed = [];
    this.damageFlash = 0;
    this.hitMarker = { timer: 0, headshot: false, kill: false };

    this.state.mode = this.mode;
    this.state.roundNum = 1;
    this.state.scoreAtk = 0;
    this.state.scoreDef = 0;
    this.state.lossStreakAtk = 0;
    this.state.lossStreakDef = 0;
    this.state.winnerTeam = null;

    this.bots.spawnRoster(this.teamSize, this.player.team, this.difficulty, this.mapDef, roomSlots, this.mySid);
    this.world.setSitesVisible(this.mode === 'plant');

    if (this.mode === 'tdm') {
      this._startTdmLive();
    } else {
      this._startPlantRound(true);
    }
  }

  syncRoomRoster(room, mySid) {
    if (!this.running || !room || !Array.isArray(room.slots)) return;
    this.isOnlineMatch = true;
    this.mySid = mySid || this.mySid;
    this.isOnlineHost = room.hostSid === this.mySid;
    const mySlot = room.slots.find((s) => s.isHuman && s.sid === this.mySid);
    if (mySlot) {
      this.player.team = mySlot.team;
      this.player.slotKey = mySlot.slotKey;
    }
    this.bots.syncRoomSlots(room.slots, this.mySid, this.player.team, this.difficulty, this.mapDef);
  }

  getHostSyncSnapshot(droppedNow = false) {
    return {
      scoreAtk: this.state.scoreAtk,
      scoreDef: this.state.scoreDef,
      vendingPhase: this.state.vendingPhase,
      vendingDropTimer: this.state.vendingDropTimer,
      vendingTargetId: this.state.vendingTargetId,
      vendingLastStationId: this.state.vendingLastStationId,
      vendingDroppedNow: !!droppedNow,
    };
  }

  _startTdmLive() {
    this.world.clearRoundEntities();
    this.world.setBuyBarriersActive(false);
    this.state.phase = 'live';
    this.state.phaseTimer = 420;
    this.state.spikePlanted = false;
    this._resetVendingCycle(1.5);
    this.drinkSpeedTimer = 0;
    this.weapons.resetLoadout('vandal', 'classic');
    this.agents.resetRoundCharges();

    const tdmPool = this.mapDef.tdmSpawns;
    const slotNum = Number(String(this.player.slotKey || '0').split('_')[1]) || 0;
    const mySpawnIdx = (this.player.team === 'def' ? Math.floor(tdmPool.length / 2) : 0) + slotNum;
    const sp = tdmPool[mySpawnIdx % tdmPool.length] || tdmPool[0];
    this.player.hp = 100;
    this.player.shield = 50;
    this.player.alive = true;
    this.player.roundKills = 0;
    this.fpsCtrl.frozen = false;
    this.fpsCtrl.spawnAt(sp.x, sp.z, sp.yaw);

    this.bots.bots.forEach((bot, i) => {
      const p = tdmPool[(i + 2) % tdmPool.length];
      const wList = ['vandal', 'phantom', 'spectre', 'vandal', 'operator'];
      this.bots.placeBot(bot, p.x, p.z, p.yaw, wList[i % wList.length], 25);
    });
    this._showBanner(
      '团队死斗开始',
      isMobileTouchUI()
        ? `率先达成 ${SHOOTER_MODES.tdm.targetKills} 杀获胜 · 点右上「军械库」随时免费换枪`
        : `率先达成 ${SHOOTER_MODES.tdm.targetKills} 杀获胜 · 按 B 随时免费换枪`,
      3.2
    );
  }

  _startPlantRound(isFirstOrHalf = false) {
    const cfg = SHOOTER_MODES.plant;
    this.world.clearRoundEntities();
    this.world.setBuyBarriersActive(true);
    this.agents.resetRoundCharges();

    this.state.phase = 'buy';
    this.state.phaseTimer = cfg.buyTimeSec;
    this._resetVendingCycle(3.0);
    this.drinkSpeedTimer = 0;
    this.state.spikePlanted = false;
    this.state.spikeSiteId = null;
    this.state.spikePos = null;
    this.state.spikeTimer = 0;
    this.state.playerPlantProgress = 0;
    this.state.playerDefuseProgress = 0;
    this.state.defuseHalfReached = false;
    this.state.atkPlanSite = Math.random() > 0.5 ? 'A' : 'B';

    if (isFirstOrHalf) {
      this.player.creds = ECONOMY_CONFIG.startCreds;
      this.player.armorType = 'none';
      this.player.shield = 0;
      this.weapons.resetLoadout(null, 'classic'); // 手枪局！
    } else if (!this.player.alive) {
      this.player.armorType = 'none';
      this.player.shield = 0;
      this.weapons.resetLoadout(null, 'classic');
    } else {
      // 上回合存活保留主枪与护甲并补满弹匣
      const curPrim = this.weapons.primaryId;
      this.weapons.resetLoadout(curPrim, 'classic');
    }

    this.player.hp = 100;
    this.player.alive = true;
    this.player.roundKills = 0;
    this.fpsCtrl.frozen = false;

    const mySpawns = this.player.team === 'atk' ? this.mapDef.atkSpawns : this.mapDef.defSpawns;
    this.fpsCtrl.spawnAt(mySpawns[0].x, mySpawns[0].z, mySpawns[0].yaw);

    // 分配攻守双方 AI 出生点与回合装备（手枪局全员手枪，后续逐步起枪）
    const roundGear = this.state.roundNum === 1 || this.state.roundNum === cfg.halfRounds + 1
      ? 'classic'
      : (this.state.roundNum === 2 || this.state.roundNum === cfg.halfRounds + 2 ? 'spectre' : 'vandal');
    const botShield = roundGear === 'classic' ? 0 : 25;

    let atkIdx = this.player.team === 'atk' ? 1 : 0;
    let defIdx = this.player.team === 'def' ? 1 : 0;
    const atkBots = [];
    for (const bot of this.bots.bots) {
      if (bot.team === 'atk') {
        const sp = this.mapDef.atkSpawns[atkIdx % this.mapDef.atkSpawns.length];
        atkIdx++;
        this.bots.placeBot(bot, sp.x, sp.z, sp.yaw, roundGear, botShield);
        atkBots.push(bot);
      } else {
        const sp = this.mapDef.defSpawns[defIdx % this.mapDef.defSpawns.length];
        defIdx++;
        this.bots.placeBot(bot, sp.x, sp.z, sp.yaw, roundGear, botShield);
      }
    }

    // 攻方指定「能源核芯 Spike」携带者（玩家在攻方时默认交给玩家，也可由攻方 AI 携带）
    if (this.player.team === 'atk') {
      this.state.spikeCarrierId = this.player.id;
    } else {
      this.state.spikeCarrierId = atkBots.length ? atkBots[0].id : null;
    }

    const roleTxt = this.player.team === 'atk' ? '攻方 · 携带能源核芯前往 A/B 点安放' : '守方 · 守卫 A/B 包点并阻止安放';
    this._showBanner(
      `第 ${this.state.roundNum} 回合 · 备战买枪`,
      isMobileTouchUI() ? `${roleTxt}（点右上「军械库」买枪）` : `${roleTxt}（按 B 打开军械库）`,
      3.4
    );
  }

  /**
   * 统一行为分发（为 Phase 3 联机同步预留标准命令口）
   */
  dispatchAction(action) {
    if (!this.running || !action) return;
    if (action.type === 'buy_weapon') {
      this._handleBuyWeapon(action.weaponId);
    } else if (action.type === 'buy_armor') {
      this._handleBuyArmor(action.armorId);
    } else if (action.type === 'cast_skill') {
      if (this.state.phase === 'ended' || !this.player.alive) return;
      const castRes = this.agents.tryCastPlayerSkill(action.key, {
        fpsCtrl: this.fpsCtrl,
        playerActor: this.player,
        actors: this.getAllActors(),
        onNotify: (msg) => this.cb.onToast?.(msg),
        onDamageActor: (aId, vId, dmg, part, wName) => this.applyDamage(aId, vId, dmg, part, wName),
      });
      if (castRes?.castMeta) {
        this.cb.onLocalSkill?.(castRes.castMeta);
      }
    } else if (action.type === 'switch_slot') {
      if (this.weapons.switchSlot(action.slot)) {
        this.audio.playEquip();
      }
    } else if (action.type === 'reload') {
      if (this.weapons.startReload()) {
        this.audio.playReload();
      }
    }
  }

  canBuyNow() {
    if (!this.running || !this.player.alive) return false;
    return this.mode === 'tdm' || this.state.phase === 'buy';
  }

  _handleBuyWeapon(weaponId) {
    const w = WEAPONS[weaponId];
    if (!w || !this.canBuyNow()) return;
    if (this.mode === 'tdm') {
      this.weapons.equipWeaponById(weaponId);
      this.audio.playBuy();
      this.cb.onToast?.(`已切换装备：${w.name}`);
      return;
    }
    if (this.player.creds < w.cost) {
      this.cb.onToast?.(`战术点不足（需要 ${w.cost}，当前 ${this.player.creds}）`);
      return;
    }
    this.player.creds -= w.cost;
    this.weapons.equipWeaponById(weaponId);
    this.audio.playBuy();
    this.cb.onToast?.(`已购入 ${w.name}`);
  }

  _handleBuyArmor(armorId) {
    const ar = ARMOR_ITEMS[armorId];
    if (!ar || !this.canBuyNow()) return;
    if (this.mode === 'tdm') {
      // 死斗模式每次复活已自带满编 50 重型光甲，禁止交火中通过军械库免费无限刷护甲
      this.cb.onToast?.('死斗模式开局已满编重型光甲，拾取售货机饮料或复活可恢复护甲');
      return;
    }
    if (this.player.shield >= ar.shield) return;
    if (this.player.creds < ar.cost) {
      this.cb.onToast?.(`战术点不足（需要 ${ar.cost}）`);
      return;
    }
    this.player.creds -= ar.cost;
    this.player.armorType = armorId;
    this.player.shield = ar.shield;
    this.audio.playBuy();
    this.cb.onToast?.(`已装备 ${ar.name} (+${ar.shield} 护盾)`);
    if (this.isOnlineMatch) {
      this.cb.onLocalBuyArmor?.(armorId);
    }
  }

  setFireHeld(held, isAlt = false) {
    this._fireHeld = held;
    if (held) {
      this._tryPlayerFire(isAlt);
    }
  }

  setSpikeInteractHeld(held) {
    this._plantHeld = held;
    this._defuseHeld = held;
  }

  _tryPlayerFire(isAlt = false) {
    if (!this.running || !this.player.alive || this.state.phase === 'ended') return;
    const stim = this.world.isInsideStimZone(this.player.position.x, this.player.position.z, this.player.team);
    const res = this.weapons.tryFire(this.fpsCtrl, isAlt, stim);
    if (!res) return;
    if (res.empty) {
      this.audio.playReload();
      return;
    }

    this.audio.playShot(res.weapon.sfxType, 1.0);
    if (res.reloadAuto) this.audio.playReload();

    const actors = this.getAllActors();
    for (const s of res.shots) {
      const staticHit = this.world.raycastStatic(s.origin, s.dir, 160);
      const maxDist = staticHit ? staticHit.dist : 160;
      const actorHit = raycastActors(s.origin, s.dir, actors, this.player.id, maxDist);

      const tracerStart = s.origin.clone()
        .addScaledVector(s.dir, 0.55)
        .add(new THREE.Vector3(0, -0.07, 0));
      let endPt = staticHit ? staticHit.point : s.origin.clone().addScaledVector(s.dir, 110);

      if (actorHit) {
        endPt = actorHit.point;
        const victim = actorHit.actor;
        if (victim.team !== this.player.team) {
          let dmg = actorHit.part === 'head'
            ? s.weapon.dmgHead
            : (actorHit.part === 'leg' ? s.weapon.dmgLeg : s.weapon.dmgBody);
          if (actorHit.dist > s.weapon.rangeFalloff) {
            dmg = Math.round(dmg * s.weapon.falloffMul);
          }
          let killed = false;
          if (victim.isRemoteHuman && this.isOnlineMatch && victim.remoteSid) {
            this.cb.onHitRemoteHuman?.({
              targetSid: victim.remoteSid,
              weaponId: s.weapon.id,
              dmg,
              part: actorHit.part,
              weaponLabel: s.weapon.shortName,
            });
            this.bots.notifyBotHit(victim, actorHit.part === 'head');
            killed = victim.hp + victim.shield <= dmg;
          } else {
            killed = this.applyDamage(this.player.id, victim.id, dmg, actorHit.part, s.weapon.shortName);
          }
          this.world.spawnImpact(
            actorHit.point,
            s.dir.clone().negate(),
            actorHit.part === 'head',
            actorHit.part === 'head' ? 0xffd25a : s.weapon.tracerColor
          );
          this.hitMarker = { timer: 0.24, headshot: actorHit.part === 'head', kill: killed };
          this.audio.playHit(actorHit.part === 'head');
        }
      } else if (staticHit) {
        this.world.spawnImpact(staticHit.point, staticHit.normal, false, s.weapon.tracerColor);
      }

      this.world.spawnTracer(tracerStart, endPt, s.weapon.tracerColor);
      // 玩家开火枪声广播（消音步枪听觉半径更小，响亮步枪/狙击易招来敌方 AI 警觉包抄）
      const soundR = (s.weapon.id === 'phantom' || s.weapon.id === 'spectre') ? 24 : (s.weapon.id === 'operator' ? 60 : 46);
      this.bots.reportSound(this.player.position, this.player.team, soundR, this.player.id, this.mapDef);
      this.cb.onLocalFire?.({
        sx: tracerStart.x,
        sy: tracerStart.y,
        sz: tracerStart.z,
        ex: endPt.x,
        ey: endPt.y,
        ez: endPt.z,
        weaponId: s.weapon.id,
        tracerColor: s.weapon.tracerColor,
      });
    }
  }

  handleRemoteFire(ev) {
    if (!this.running || !ev || !ev.sid) return;
    const bot = this.bots.triggerRemoteFire(ev.sid);
    let startPt = new THREE.Vector3(ev.sx || 0, ev.sy || 1.3, ev.sz || 0);
    if (bot && bot.gunMuzzle) {
      bot.mesh.updateMatrixWorld(true);
      bot.gunMuzzle.getWorldPosition(startPt);
    }
    const endPt = new THREE.Vector3(ev.ex || 0, ev.ey || 1.3, ev.ez || 0);
    this.world.spawnTracer(startPt, endPt, ev.tracerColor || (bot?.isAlly ? 0x52d6ff : 0xff6b82));
    const wCfg = WEAPONS[ev.weaponId] || WEAPONS.vandal;
    const dist = Math.hypot(startPt.x - this.player.position.x, startPt.z - this.player.position.z);
    const vol = Math.max(0.08, 0.58 * (1 - dist / 78));
    this.audio.playShot(wCfg.sfxType, vol);
  }

  handleRemoteHit(ev) {
    if (!this.running || this.state.phase === 'ended' || !ev) return;
    const rawDamage = Number(ev.dmg) || 0;
    if (rawDamage <= 0) return;

    // 服务端权威伤害结算：直接以服务端下发的 newHp / newShield / killed 为唯一真相
    if (ev.authoritative) {
      const wasAlive = this.player.alive;
      this.player.hp = Math.max(0, Math.min(100, Number(ev.newHp ?? 0)));
      this.player.shield = Math.max(0, Math.min(50, Number(ev.newShield ?? 0)));
      this.damageFlash = Math.min(1.0, this.damageFlash + 0.65);
      this.audio.playDamageTaken();
      if ((ev.killed || this.player.hp <= 0) && wasAlive) {
        this.player.hp = 0;
        this.player.shield = 0;
        this.player.alive = false;
        const attackerBot = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.attackerSid);
        this.fpsCtrl.triggerDeathFall(attackerBot ? attackerBot.position : null);
        this.fpsCtrl.frozen = true;
        this.weapons.setAds(false);
        if (this.mode === 'tdm') {
          this.player.respawnTimer = SHOOTER_MODES.tdm.respawnSec;
        } else if (!this.state.spikePlanted && this.state.spikeCarrierId === this.player.id) {
          const aliveAtk = this.getAllActors().find((a) => a.alive && a.team === 'atk');
          this.state.spikeCarrierId = aliveAtk ? aliveAtk.id : null;
        }
      }
      return;
    }

    if (!this.player.alive) return;
    let dmg = rawDamage;
    if (this.player.shield > 0) {
      const absorb = Math.min(this.player.shield, Math.round(dmg * 0.66));
      this.player.shield -= absorb;
      dmg -= absorb;
    }
    this.player.hp = Math.max(0, this.player.hp - dmg);
    this.damageFlash = Math.min(1.0, this.damageFlash + 0.65);
    this.audio.playDamageTaken();

    if (this.player.hp <= 0) {
      this.player.alive = false;
      this.player.deaths++;
      const attackerBot = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.attackerSid);
      if (attackerBot) attackerBot.kills++;
      this.fpsCtrl.triggerDeathFall(attackerBot ? attackerBot.position : null);
      const attackerName = ev.attackerName || attackerBot?.name || '特工';
      const attackerTeam = ev.attackerTeam || attackerBot?.team || (this.player.team === 'atk' ? 'def' : 'atk');

      this.killFeed.unshift({
        attacker: attackerName,
        attackerTeam,
        victim: this.player.name,
        victimTeam: this.player.team,
        weapon: ev.weaponLabel || '步枪',
        headshot: ev.part === 'head',
        ttl: 5.5,
      });
      if (this.killFeed.length > 5) this.killFeed.pop();

      if (this.mode === 'tdm') {
        if (attackerTeam === 'atk') this.state.scoreAtk++;
        else this.state.scoreDef++;
        this.player.respawnTimer = SHOOTER_MODES.tdm.respawnSec;
        this.fpsCtrl.frozen = true;
        this.weapons.setAds(false);
        this._checkTdmWin();
      } else {
        this.fpsCtrl.frozen = true;
        this.weapons.setAds(false);
        if (!this.state.spikePlanted && this.state.spikeCarrierId === this.player.id) {
          const aliveAtk = this.getAllActors().find((a) => a.alive && a.team === 'atk');
          this.state.spikeCarrierId = aliveAtk ? aliveAtk.id : null;
        }
        this._checkPlantElimination();
      }
    }
  }

  handleHitAck(ev) {
    if (!this.running || !ev) return;
    const vb = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.targetSid);
    if (vb) {
      if (typeof ev.targetHp === 'number') vb.hp = ev.targetHp;
      if (typeof ev.targetShield === 'number') vb.shield = ev.targetShield;
    }
    this.hitMarker = { timer: ev.killed ? 0.30 : 0.24, headshot: ev.part === 'head', kill: !!ev.killed };
  }

  handleAuthoritativeVitals(ev) {
    if (!this.running || !ev || !ev.sid) return;
    if (ev.sid === this.mySid) {
      const srvHp = Math.max(0, Math.min(100, Number(ev.hp ?? 0)));
      const srvShield = Math.max(0, Math.min(50, Number(ev.shield ?? 0)));
      const srvAlive = !!ev.alive;
      if (ev.force) {
        this.player.hp = srvHp;
        this.player.shield = srvShield;
        if (!srvAlive && this.player.alive) {
          this.player.alive = false;
          this.fpsCtrl.triggerDeathFall(null);
          this.fpsCtrl.frozen = true;
          this.weapons.setAds(false);
          if (this.mode === 'tdm') this.player.respawnTimer = Math.max(0.5, this.player.respawnTimer || SHOOTER_MODES.tdm.respawnSec);
        }
      } else if (ev.reason === 'round_reset') {
        this.player.hp = srvHp;
        this.player.shield = srvShield;
      } else if (this.player.alive && srvAlive) {
        this.player.hp = srvHp;
        this.player.shield = srvShield;
      }
      return;
    }
    const vb = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.sid);
    if (vb) {
      vb.hp = Math.max(0, Math.min(100, Number(ev.hp ?? vb.hp)));
      vb.shield = Math.max(0, Math.min(50, Number(ev.shield ?? vb.shield)));
      if (!ev.alive && vb.alive) {
        vb.alive = false;
        this.bots.notifyBotDeath(vb, false, null, this.mode);
      }
    }
  }

  handleAuthoritativeSnap(ev) {
    if (!this.running || !ev) return;
    const x = Number(ev.x);
    const y = Number(ev.y);
    const z = Number(ev.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    this.fpsCtrl.position.set(x, y, z);
    this.fpsCtrl.velocity.set(0, 0, 0);
    this.fpsCtrl.dashTime = 0;
    this.fpsCtrl._syncCamera?.();
  }

  handleRemoteKill(ev) {
    if (!this.running || !ev) return;
    const isMeVictim = !!(ev.victimSid && ev.victimSid === this.mySid);
    // 自己被本地 AI 击杀时 applyDamage 已完成本地死亡与播报，跳过重复广播回环
    if (isMeVictim && !ev.attackerSid && !this.player.alive) {
      if (this.mode === 'tdm') {
        if (typeof ev.scoreAtk === 'number' && ev.scoreAtk > this.state.scoreAtk) this.state.scoreAtk = ev.scoreAtk;
        if (typeof ev.scoreDef === 'number' && ev.scoreDef > this.state.scoreDef) this.state.scoreDef = ev.scoreDef;
        this._checkTdmWin();
      }
      return;
    }

    if (ev.attackerSid && ev.attackerSid === this.mySid) {
      this.player.kills++;
      this.player.roundKills++;
      if (this.mode === 'plant') {
        this.player.creds = Math.min(ECONOMY_CONFIG.maxCreds, this.player.creds + ECONOMY_CONFIG.killReward);
      }
      this.hitMarker = { timer: 0.30, headshot: !!ev.headshot, kill: true };
      this.audio.playKill(this.player.roundKills, !!ev.headshot);
    } else if (ev.attackerSid) {
      const ab = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.attackerSid);
      if (ab) ab.kills++;
    }

    if (isMeVictim) {
      const wasAlive = this.player.alive;
      this.player.hp = 0;
      this.player.shield = 0;
      this.player.alive = false;
      this.player.deaths++;
      this.fpsCtrl.frozen = true;
      this.weapons.setAds(false);
      if (wasAlive) {
        const att = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.attackerSid);
        this.fpsCtrl.triggerDeathFall(att ? att.position : null);
        if (this.mode === 'tdm') {
          this.player.respawnTimer = SHOOTER_MODES.tdm.respawnSec;
        } else if (!this.state.spikePlanted && this.state.spikeCarrierId === this.player.id) {
          const aliveAtk = this.getAllActors().find((a) => a.alive && a.team === 'atk');
          this.state.spikeCarrierId = aliveAtk ? aliveAtk.id : null;
        }
      }
    } else if (ev.victimSid) {
      const vb = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.victimSid);
      if (vb) {
        vb.deaths++;
        vb.hp = 0;
        vb.shield = 0;
        if (vb.alive) {
          vb.alive = false;
          const att = this.bots.bots.find((b) => b.isRemoteHuman && b.remoteSid === ev.attackerSid);
          this.bots.notifyBotDeath(vb, !!ev.headshot, att ? att.position : null, this.mode);
        }
      }
    }

    this.killFeed.unshift({
      attacker: ev.attackerName || '战区',
      attackerTeam: ev.attackerTeam || 'atk',
      victim: ev.victimName || '特工',
      victimTeam: ev.victimTeam || 'def',
      weapon: ev.weaponLabel || '步枪',
      headshot: !!ev.headshot,
      ttl: 5.5,
    });
    if (this.killFeed.length > 5) this.killFeed.pop();

    if (this.mode === 'tdm') {
      if (ev.authoritative && typeof ev.scoreAtk === 'number' && typeof ev.scoreDef === 'number') {
        this.state.scoreAtk = Math.max(this.state.scoreAtk, ev.scoreAtk);
        this.state.scoreDef = Math.max(this.state.scoreDef, ev.scoreDef);
      } else {
        if (ev.attackerTeam === 'atk') this.state.scoreAtk++;
        else this.state.scoreDef++;
      }
      this._checkTdmWin();
    } else {
      this._checkPlantElimination();
    }
  }

  handleRemoteSkill(ev) {
    if (!this.running || !ev || !ev.kind) return;
    const eye = new THREE.Vector3(ev.x || 0, ev.y || 1.5, ev.z || 0);
    const dir = new THREE.Vector3(ev.dx || 0, ev.dy || 0, ev.dz || -1).normalize();
    const ownerId = `remote_${ev.sid}`;
    const team = ev.team === 'def' ? 'def' : 'atk';
    const k = ev.kind;
    if (k === 'cloudburst' || k === 'smoke') {
      const hit = this.world.raycastStatic(eye, dir, k === 'smoke' ? 48 : 22);
      const pt = hit ? hit.point : eye.clone().addScaledVector(dir, k === 'smoke' ? 26 : 14);
      const gy = this.world.getGroundHeight(pt.x, pt.z, pt.y);
      this.world.spawnSmoke(pt.x, gy, pt.z, k === 'smoke' ? 4.7 : 3.1, k === 'smoke' ? 14.0 : 5.5, k === 'cloudburst', team);
    } else if (k === 'sloworb') {
      const hit = this.world.raycastStatic(eye, dir, 36);
      const pt = hit ? hit.point : eye.clone().addScaledVector(dir, 18);
      const gy = this.world.getGroundHeight(pt.x, pt.z, pt.y);
      this.world.spawnSlowZone(pt.x, gy, pt.z, 4.4, 7.5, ownerId);
    } else if (k === 'flash') {
      this.world.spawnFlashOrb(eye.clone().addScaledVector(dir, 0.6), dir, ownerId, team);
    } else if (k === 'paintblast') {
      this.world.spawnPaintGrenade(eye.clone().addScaledVector(dir, 0.6), dir, ownerId, team);
    } else if (k === 'stim') {
      const px = eye.x + dir.x * 2.2;
      const pz = eye.z + dir.z * 2.2;
      const py = this.world.getGroundHeight(px, pz, eye.y);
      this.world.spawnStimZone(px, py, pz, 5.2, 10.0, team);
    } else if (k === 'recon') {
      this.world.spawnReconDart(eye.clone().addScaledVector(dir, 0.6), dir, ownerId, team);
    } else if (k === 'tripwire') {
      const px = eye.x + dir.x * 2.5;
      const pz = eye.z + dir.z * 2.5;
      const py = this.world.getGroundHeight(px, pz, eye.y);
      this.world.spawnTripwire(new THREE.Vector3(px, py, pz), ownerId, team);
    }
  }

  applyHostMatchSync(ev) {
    if (!this.running || !ev || !this.isOnlineMatch || this.isOnlineHost) return;
    if (this.mode === 'tdm') {
      if (typeof ev.scoreAtk === 'number' && ev.scoreAtk > this.state.scoreAtk) this.state.scoreAtk = ev.scoreAtk;
      if (typeof ev.scoreDef === 'number' && ev.scoreDef > this.state.scoreDef) this.state.scoreDef = ev.scoreDef;
    }
    const stations = this.world.vendingStations || [];
    if (ev.vendingPhase === 'countdown' && ev.vendingTargetId) {
      const changed = this.state.vendingPhase !== 'countdown' || this.state.vendingTargetId !== ev.vendingTargetId;
      const st = stations.find((s) => s.id === ev.vendingTargetId);
      if (st) {
        this.state.vendingPhase = 'countdown';
        this.state.vendingDropTimer = Number(ev.vendingDropTimer) || 8;
        this.state.vendingTargetId = st.id;
        this.state.vendingTargetName = st.name;
        this.state.vendingTargetPos = {
          x: st.machineX ?? st.x,
          y: st.machineY ?? st.y,
          z: st.machineZ ?? st.z,
          topY: st.machineTopY,
        };
        this.world.setVendingWarning(st.id);
        if (changed) {
          this.state.vendingBeepSec = Math.ceil(this.state.vendingDropTimer);
          this.audio.playVendingIncoming();
        }
      }
    } else {
      this.state.vendingPhase = 'idle';
      this.state.vendingDropTimer = Number(ev.vendingDropTimer) || 18;
      this.state.vendingTargetId = null;
      this.state.vendingTargetName = '';
      this.state.vendingTargetPos = null;
      this.world.setVendingWarning(null);
      if (ev.vendingDroppedNow && ev.vendingLastStationId) {
        const st = stations.find((s) => s.id === ev.vendingLastStationId);
        if (st) {
          const spawned = this.world.restockVendingStation(st.id);
          this.state.vendingLastStationId = st.id;
          this.state.vendingLastStationName = st.name;
          this.state.vendingLastStationPos = {
            x: st.machineX ?? st.x,
            y: st.machineY ?? st.y,
            z: st.machineZ ?? st.z,
            topY: st.machineTopY,
          };
          if (spawned > 0) {
            this.audio.playVendingDrop();
          }
        }
      }
    }
  }

  /**
   * 统一伤害与护盾吸收（护盾吸收 66% 伤害，与瓦罗兰特规则完全一致）
   */
  applyDamage(attackerId, victimId, rawDamage, part = 'body', weaponLabel = '航刃') {
    const actors = this.getAllActors();
    const attacker = actors.find((a) => a.id === attackerId);
    const victim = actors.find((a) => a.id === victimId);
    if (!victim || !victim.alive || rawDamage <= 0) return false;

    // 联机战局内，主角手雷/技能命中真人对手时必须走服务端权威结算，不能仅本地扣血
    if (this.isOnlineMatch && attackerId === this.player.id && victim.isRemoteHuman && victim.remoteSid) {
      if (victim.team !== this.player.team) {
        this.cb.onHitRemoteHuman?.({
          targetSid: victim.remoteSid,
          weaponId: weaponLabel === '彩弹破障' ? 'paintblast' : this.weapons.getActiveWeaponId(),
          dmg: Math.round(rawDamage),
          part,
          weaponLabel,
        });
      }
      return false;
    }

    // 联机战局内本地 AI 命中主角：同步上报服务端保持血量状态一致
    if (this.isOnlineMatch && victim.isPlayer && attacker && !attacker.isRemoteHuman && attacker.id !== this.player.id) {
      this.cb.onLocalAiDamage?.({
        dmg: Math.round(rawDamage),
        attackerName: attacker.name,
        attackerTeam: attacker.team,
        weaponLabel,
        headshot: part === 'head',
      });
    }

    let dmg = rawDamage;
    if (victim.shield > 0) {
      const absorb = Math.min(victim.shield, Math.round(dmg * 0.66));
      victim.shield -= absorb;
      dmg -= absorb;
    }
    victim.hp = Math.max(0, victim.hp - dmg);

    if (victim.isPlayer) {
      this.damageFlash = Math.min(1.0, this.damageFlash + 0.65);
      this.audio.playDamageTaken();
    } else if (victim.hp > 0) {
      this.bots.notifyBotHit(victim, part === 'head', attacker ? attacker.position : null, attackerId, this.mapDef);
    }

    if (victim.hp <= 0) {
      victim.alive = false;
      if (!victim.isPlayer) {
        this.bots.notifyBotDeath(victim, part === 'head', attacker ? attacker.position : null, this.mode);
      } else {
        this.fpsCtrl.triggerDeathFall(attacker ? attacker.position : null);
      }
      victim.deaths++;
      if (attacker && attacker.id !== victim.id) {
        attacker.kills++;
        if (attacker.isPlayer) {
          attacker.roundKills++;
          if (this.mode === 'plant') {
            attacker.creds = Math.min(ECONOMY_CONFIG.maxCreds, attacker.creds + ECONOMY_CONFIG.killReward);
          }
          this.audio.playKill(attacker.roundKills, part === 'head');
        }
      }

      // 击杀播报
      this.killFeed.unshift({
        attacker: attacker ? attacker.name : '战区',
        attackerTeam: attacker ? attacker.team : 'atk',
        victim: victim.name,
        victimTeam: victim.team,
        weapon: weaponLabel,
        headshot: part === 'head',
        ttl: 5.5,
      });
      if (this.killFeed.length > 5) this.killFeed.pop();

      if (this.mode === 'tdm') {
        if (attacker) {
          if (attacker.team === 'atk') this.state.scoreAtk++;
          else this.state.scoreDef++;
        }
        victim.respawnTimer = SHOOTER_MODES.tdm.respawnSec;
        if (victim.isPlayer) {
          this.fpsCtrl.frozen = true;
          this.weapons.setAds(false);
        }
        this._checkTdmWin();
      } else {
        if (victim.isPlayer) {
          this.fpsCtrl.frozen = true;
          this.weapons.setAds(false);
        }
        // 若携包人阵亡且尚未下包，自动移交包给存活攻方队友
        if (!this.state.spikePlanted && this.state.spikeCarrierId === victim.id) {
          const aliveAtk = actors.find((a) => a.alive && a.team === 'atk');
          this.state.spikeCarrierId = aliveAtk ? aliveAtk.id : null;
        }
        this._checkPlantElimination();
      }
      return true;
    }
    return false;
  }

  _checkTdmWin() {
    const target = SHOOTER_MODES.tdm.targetKills;
    if (this.state.scoreAtk >= target || this.state.scoreDef >= target) {
      this.state.phase = 'ended';
      this.state.winnerTeam = this.state.scoreAtk >= target ? 'atk' : 'def';
      const playerWon = this.state.winnerTeam === this.player.team;
      this.audio.playRoundResult(playerWon);
      this.fpsCtrl.frozen = true;
      this._showBanner(playerWon ? 'VICTORY · 战术大胜' : 'DEFEAT · 遗憾惜败', `最终比分 ${this.state.scoreAtk} : ${this.state.scoreDef}`, 999);
    }
  }

  _checkPlantElimination() {
    if (this.state.phase !== 'live') return;
    const actors = this.getAllActors();
    const atkAlive = actors.some((a) => a.alive && a.team === 'atk');
    const defAlive = actors.some((a) => a.alive && a.team === 'def');

    if (!defAlive) {
      this._finishPlantRound('atk', '守方全员阵亡');
    } else if (!atkAlive && !this.state.spikePlanted) {
      this._finishPlantRound('def', '攻方全员阵亡');
    }
  }

  _completeSpikePlant(planter, site) {
    if (this.state.spikePlanted || this.state.phase !== 'live') return;
    this.state.spikePlanted = true;
    this.state.spikeSiteId = site.id;
    const gy = this.world.getGroundHeight(planter.position.x, planter.position.z, planter.position.y);
    this.state.spikePos = new THREE.Vector3(planter.position.x, gy, planter.position.z);
    this.state.spikeTimer = SHOOTER_MODES.plant.spikeDetonateSec;
    this.state.spikeBeepAcc = 0;
    this.state.playerPlantProgress = 0;

    if (planter.isPlayer) {
      planter.creds = Math.min(ECONOMY_CONFIG.maxCreds, planter.creds + ECONOMY_CONFIG.plantReward);
    }
    this.world.setSpikeVisual(true, this.state.spikePos, 0);
    this.audio.playSpikeBeep(true);
    this._showBanner(
      `能源核芯已安放于 ${site.id} 点！`,
      isMobileTouchUI() ? '守方请迅速回防并长按「拆包」拆除' : '守方请迅速回防并长按 4 拆除',
      3.2
    );
  }

  _finishPlantRound(winnerTeam, reason) {
    if (this.state.phase !== 'live') return;
    this.state.phase = 'post';
    this.state.phaseTimer = SHOOTER_MODES.plant.postRoundSec;

    if (winnerTeam === 'atk') {
      this.state.scoreAtk++;
      this.state.lossStreakAtk = 0;
      this.state.lossStreakDef = Math.min(ECONOMY_CONFIG.maxLossStreak, this.state.lossStreakDef + 1);
    } else {
      this.state.scoreDef++;
      this.state.lossStreakDef = 0;
      this.state.lossStreakAtk = Math.min(ECONOMY_CONFIG.maxLossStreak, this.state.lossStreakAtk + 1);
    }

    // 发放玩家经济奖励（含连败补偿）
    const playerWon = winnerTeam === this.player.team;
    const streak = this.player.team === 'atk' ? this.state.lossStreakAtk : this.state.lossStreakDef;
    const reward = playerWon
      ? ECONOMY_CONFIG.winReward
      : ECONOMY_CONFIG.lossBase + Math.max(0, streak - 1) * ECONOMY_CONFIG.lossStreakBonus;
    this.player.creds = Math.min(ECONOMY_CONFIG.maxCreds, this.player.creds + reward);

    this.audio.playRoundResult(playerWon);

    const cfg = SHOOTER_MODES.plant;
    if (this.state.scoreAtk >= cfg.roundsToWin || this.state.scoreDef >= cfg.roundsToWin) {
      this.state.phase = 'ended';
      this.state.winnerTeam = this.state.scoreAtk >= cfg.roundsToWin ? 'atk' : 'def';
      this.fpsCtrl.frozen = true;
      const matchWin = this.state.winnerTeam === this.player.team;
      this._showBanner(matchWin ? 'MATCH VICTORY · 校园制胜' : 'MATCH DEFEAT · 战败结算', `${reason} · 最终比分 ${this.state.scoreAtk} : ${this.state.scoreDef}`, 999);
    } else {
      this._showBanner(playerWon ? 'ROUND WON · 回合胜利' : 'ROUND LOST · 回合失利', `${reason} · 获得 +${reward} 战术点`, 3.8);
    }
  }

  _showBanner(title, sub = '', dur = 3.0) {
    this.state.roundBanner = title;
    this.state.roundBannerSub = sub;
    this.state.bannerTimer = dur;
  }

  getPlayerCalloutName() {
    if (!this.mapDef || !this.mapDef.callouts) return '';
    let best = '公寓街区';
    let bestD = Infinity;
    for (const c of this.mapDef.callouts) {
      const d = Math.hypot(c.x - this.player.position.x, c.z - this.player.position.z);
      if (d <= c.r && d < bestD) {
        bestD = d;
        best = c.name;
      }
    }
    return best;
  }

  getPlayerSiteContext() {
    if (this.mode !== 'plant' || this.state.phase !== 'live' || !this.player.alive) return null;
    if (this.player.team === 'atk' && !this.state.spikePlanted && this.state.spikeCarrierId === this.player.id) {
      const site = this.mapDef.sites.find(
        (s) => Math.hypot(s.x - this.player.position.x, s.z - this.player.position.z) <= s.radius
      );
      if (site) return { kind: 'plant', site };
    }
    if (this.player.team === 'def' && this.state.spikePlanted && this.state.spikePos) {
      const d = Math.hypot(this.state.spikePos.x - this.player.position.x, this.state.spikePos.z - this.player.position.z);
      if (d <= 3.0) return { kind: 'defuse' };
    }
    return null;
  }

  update(dt, elapsed) {
    if (!this.running) return;

    // 1. 衰减 UI 特效与击杀播报
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    if (this.hitMarker.timer > 0) this.hitMarker.timer = Math.max(0, this.hitMarker.timer - dt);
    if (this.state.bannerTimer > 0 && this.state.phase !== 'ended') {
      this.state.bannerTimer = Math.max(0, this.state.bannerTimer - dt);
    }
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].ttl -= dt;
      if (this.killFeed[i].ttl <= 0) this.killFeed.splice(i, 1);
    }

    // 2. 更新玩家 FPS 控制器、武器与技能
    this.player.yaw = this.fpsCtrl.yaw;
    this.player.crouching = this.fpsCtrl.crouching;
    if (this.drinkSpeedTimer > 0) this.drinkSpeedTimer = Math.max(0, this.drinkSpeedTimer - dt);
    this.fpsCtrl.stimBoost = this.drinkSpeedTimer > 0 || this.world.isInsideStimZone(this.player.position.x, this.player.position.z, this.player.team);
    // 客户端防篡改护栏：每帧钳制血量/护甲/弹匣/经济在合法物理上限内
    if (this.player.hp > 100) this.player.hp = 100;
    if (this.player.hp < 0) this.player.hp = 0;
    if (this.player.shield > 50) this.player.shield = 50;
    if (this.player.shield < 0) this.player.shield = 0;
    if (this.player.creds > ECONOMY_CONFIG.maxCreds) this.player.creds = ECONOMY_CONFIG.maxCreds;
    const activeWpn = this.weapons.getActiveWeapon();
    const curAmmo = this.weapons.ammoState?.[activeWpn.id];
    if (curAmmo) {
      if (curAmmo.mag > activeWpn.magSize) curAmmo.mag = activeWpn.magSize;
      if (curAmmo.reserve > activeWpn.reserveSize) curAmmo.reserve = activeWpn.reserveSize;
    }
    this.fpsCtrl.update(dt, activeWpn.moveSpeedMul, activeWpn.recoilRecover);
    this.weapons.update(dt, this.fpsCtrl);

    // 宿舍自动贩卖机定时刷新 3 瓶回血饮料 & 靠近自动拾取回血
    this._updateVendingDrops(dt);

    // 自动连发武器按住左键持续射击
    if (this._fireHeld && activeWpn.auto && this.player.alive && this.state.phase !== 'ended') {
      this._tryPlayerFire(false);
    }

    const actors = this.getAllActors();
    this.agents.update(dt, this.player, actors, (victim) => {
      this.cb.onToast?.(`声波绊线触发！已暴露敌方「${victim.name}」位置`);
    });

    // 3. 更新平行世界特效与投掷物回调
    this.world.update(dt, elapsed, {
      onFlashDetonate: (fl) => this.agents.handleFlashDetonate(fl, this.fpsCtrl, this.player, actors),
      onGrenadeExplode: (gr) => this.agents.handleGrenadeExplode(gr, actors, (a, v, d, p, w) => this.applyDamage(a, v, d, p, w)),
      onReconPulse: (rc) => this.agents.handleReconPulse(rc, actors, (cnt, team) => {
        if (team === this.player.team) this.cb.onToast?.(`雷达扫描命中：发现 ${cnt} 名敌方特工！`);
      }),
    });

    // 4. 更新回合与模式计时器
    if (this.mode === 'tdm' && this.state.phase === 'live') {
      this._updateTdmRespawns(dt);
    } else if (this.mode === 'plant') {
      this._updatePlantTimers(dt, elapsed);
    }

    // 5. 更新 AI 机器人（备战期不越过光子屏障；空投倒计时/刚投放期间引导部分 AI 前往争夺点）
    const botsCanMove = this.state.phase === 'live';
    let vendingHotspot = null;
    if (this.state.vendingPhase === 'countdown' && this.state.vendingTargetPos) {
      vendingHotspot = {
        id: this.state.vendingTargetId,
        x: this.state.vendingTargetPos.x,
        z: this.state.vendingTargetPos.z,
        urgent: true,
      };
    } else if (this.state.vendingLastStationId && this.state.vendingLastStationPos && this.world.getStationDrinkCount(this.state.vendingLastStationId) > 0) {
      vendingHotspot = {
        id: this.state.vendingLastStationId,
        x: this.state.vendingLastStationPos.x,
        z: this.state.vendingLastStationPos.z,
        urgent: false,
      };
    }
    this.bots.update(dt, elapsed, {
      mapDef: this.mapDef,
      actors,
      matchState: this.state,
      canMove: botsCanMove,
      vendingHotspot,
      onBotFire: (bot, wCfg, actorHit) => {
        const distToPlayer = Math.hypot(bot.position.x - this.player.position.x, bot.position.z - this.player.position.z);
        const vol = Math.max(0.08, 0.55 * (1 - distToPlayer / 75));
        this.audio.playShot(wCfg.sfxType, vol);
        const soundR = (wCfg.id === 'phantom' || wCfg.id === 'spectre') ? 24 : (wCfg.id === 'operator' ? 60 : 44);
        this.bots.reportSound(bot.position, bot.team, soundR, bot.id, this.mapDef);
        if (actorHit && actorHit.actor.team !== bot.team) {
          if (actorHit.actor.isRemoteHuman && this.isOnlineMatch) {
            this.bots.notifyBotHit(actorHit.actor, actorHit.part === 'head', bot.position, bot.id, this.mapDef);
            return;
          }
          const headMul = bot.diff.id === 'radiant' ? 0.94 : (bot.diff.id === 'veteran' ? 0.82 : 0.66);
          let dmg = actorHit.part === 'head'
            ? Math.round(wCfg.dmgHead * headMul)
            : (actorHit.part === 'leg' ? wCfg.dmgLeg : wCfg.dmgBody);
          // 仅对新兵难度略微保护玩家体验
          if (actorHit.actor.isPlayer && bot.diff.id === 'recruit') dmg = Math.round(dmg * 0.72);
          this.applyDamage(bot.id, actorHit.actor.id, dmg, actorHit.part, wCfg.shortName);
        }
      },
      onBotPlantTick: (bot, site, stepDt) => {
        bot.plantProgress += stepDt;
        if (bot.plantProgress >= SHOOTER_MODES.plant.spikePlantSec) {
          bot.plantProgress = 0;
          this._completeSpikePlant(bot, site);
        }
      },
      onBotDefuseTick: (bot, stepDt) => {
        bot.defuseProgress += stepDt;
        if (bot.defuseProgress >= SHOOTER_MODES.plant.spikeDefuseSec) {
          bot.defuseProgress = 0;
          this._finishPlantRound('def', `${bot.name} 成功拆除能源核芯`);
        }
      },
      onBotCastSmoke: (bot, x, z) => {
        const gy = this.world.getGroundHeight(x, z, 0.4);
        this.world.spawnSmoke(x, gy, z, 4.4, 12.0, false, bot.team);
      },
      onBotCastSkill: (bot, kind, payload = {}) => {
        const distP = Math.hypot(bot.position.x - this.player.position.x, bot.position.z - this.player.position.z);
        const nearSound = distP < 55;
        if (kind === 'dash') {
          this.world.spawnImpact(new THREE.Vector3(bot.position.x, bot.position.y + 0.9, bot.position.z), new THREE.Vector3(0, 1, 0), true, 0x52d6ff);
          if (nearSound) this.audio.playSkill('dash');
        } else if (kind === 'cloudburst' || kind === 'smoke') {
          const gy = this.world.getGroundHeight(payload.x, payload.z, 0.4);
          this.world.spawnSmoke(payload.x, gy, payload.z, kind === 'smoke' ? 4.5 : 3.1, kind === 'smoke' ? 13.0 : 5.5, kind === 'cloudburst', bot.team);
          if (nearSound) this.audio.playSkill('smoke');
        } else if (kind === 'sloworb') {
          const gy = this.world.getGroundHeight(payload.x, payload.z, 0.4);
          this.world.spawnSlowZone(payload.x, gy, payload.z, 4.2, 7.0, bot.id);
          if (nearSound) this.audio.playSkill('smoke');
        } else if (kind === 'concuss' && payload.dir) {
          const fwd2d = new THREE.Vector2(payload.dir.x, payload.dir.z);
          if (fwd2d.lengthSq() > 1e-4) fwd2d.normalize();
          for (const a of actors) {
            if (!a.alive || a.team === bot.team) continue;
            const dx = a.position.x - bot.position.x;
            const dz = a.position.z - bot.position.z;
            const along = dx * fwd2d.x + dz * fwd2d.y;
            const perp = Math.abs(dx * (-fwd2d.y) + dz * fwd2d.x);
            if (along > 0.5 && along < 26 && perp < 3.2) {
              if (!a.isPlayer) a.concussTimer = Math.max(a.concussTimer || 0, 2.8);
              else this.damageFlash = Math.max(this.damageFlash, 0.45);
            }
          }
          for (let step = 5; step <= 21; step += 6) {
            const px = bot.position.x + fwd2d.x * step;
            const pz = bot.position.z + fwd2d.y * step;
            const py = this.world.getGroundHeight(px, pz, 0.5);
            this.world.spawnImpact(new THREE.Vector3(px, py + 0.35, pz), new THREE.Vector3(0, 1, 0), true, 0x9b87ff);
          }
          if (nearSound) this.audio.playSkill('concuss');
        } else if (kind === 'flash' && payload.origin && payload.dir) {
          this.world.spawnFlashOrb(payload.origin.clone().addScaledVector(payload.dir, 0.65), payload.dir, bot.id, bot.team);
          if (nearSound) this.audio.playSkill('flash');
        } else if (kind === 'paintblast' && payload.origin && payload.dir) {
          this.world.spawnPaintGrenade(payload.origin.clone().addScaledVector(payload.dir, 0.65), payload.dir, bot.id, bot.team);
          if (nearSound) this.audio.playSkill('dash');
        } else if (kind === 'stim') {
          const gy = this.world.getGroundHeight(payload.x, payload.z, bot.position.y);
          this.world.spawnStimZone(payload.x, gy, payload.z, 5.2, 10.0, bot.team);
          if (nearSound) this.audio.playSkill('heal');
        } else if (kind === 'recon' && payload.origin && payload.dir) {
          this.world.spawnReconDart(payload.origin.clone().addScaledVector(payload.dir, 0.65), payload.dir, bot.id, bot.team);
          if (nearSound) this.audio.playSkill('recon');
        } else if (kind === 'tripwire') {
          const gy = this.world.getGroundHeight(payload.x, payload.z, bot.position.y);
          this.world.spawnTripwire(new THREE.Vector3(payload.x, gy, payload.z), bot.id, bot.team);
          if (nearSound) this.audio.playSkill('recon');
        } else if (kind === 'heal') {
          this.world.spawnImpact(new THREE.Vector3(bot.position.x, bot.position.y + 1.0, bot.position.z), new THREE.Vector3(0, 1, 0), false, 0x5ce8a4);
          if (nearSound) this.audio.playSkill('heal');
        }
      },
    });
  }

  _resetVendingCycle(initialWaitSec = 1.5) {
    this.state.vendingPhase = 'idle';
    this.state.vendingDropTimer = initialWaitSec;
    this.state.vendingTargetId = null;
    this.state.vendingTargetName = '';
    this.state.vendingTargetPos = null;
    this.state.vendingLastStationId = null;
    this.state.vendingLastStationName = '';
    this.state.vendingLastStationPos = null;
    this.state.vendingBeepSec = 0;
    this.world.setVendingWarning(null);
  }

  _announceRandomVendingDrop(countdownSec = 10.0) {
    const stations = this.world.vendingStations;
    if (!stations || !stations.length) return;
    const pool = stations.length > 1
      ? stations.filter((s) => s.id !== this.state.vendingLastStationId)
      : stations;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || stations[0];
    this.state.vendingPhase = 'countdown';
    this.state.vendingDropTimer = countdownSec;
    this.state.vendingTargetId = chosen.id;
    this.state.vendingTargetName = chosen.name;
    this.state.vendingTargetPos = {
      x: chosen.machineX ?? chosen.x,
      y: chosen.machineY ?? chosen.y,
      z: chosen.machineZ ?? chosen.z,
      topY: chosen.machineTopY,
    };
    this.state.vendingBeepSec = Math.ceil(countdownSec);
    this.world.setVendingWarning(chosen.id);
    this.audio.playVendingIncoming();
  }

  _updateVendingDrops(dt) {
    if (this.state.phase !== 'live') return;

    // 1. 单台随机贩卖机空投状态机（idle 等待 18s → 随机挑 1 台开启 10s 倒计时预告争夺 → 0s 定点投放 3 瓶）
    // 联机房间内由房主权威挑选随机站点并广播给全房，保证所有真人争夺同一台宿舍贩卖机！
    this.state.vendingDropTimer = Math.max(0, this.state.vendingDropTimer - dt);
    if (!this.isOnlineMatch || this.isOnlineHost) {
      if (this.state.vendingPhase === 'idle') {
        if (this.state.vendingDropTimer <= 0) {
          const isFirst = !this.state.vendingLastStationId;
          this._announceRandomVendingDrop(isFirst ? 8.0 : 10.0);
          if (this.isOnlineMatch && this.isOnlineHost) {
            this.cb.onHostMatchSync?.(this.getHostSyncSnapshot(false));
          }
        }
      } else if (this.state.vendingPhase === 'countdown') {
        const secLeft = Math.ceil(Math.max(0, this.state.vendingDropTimer));
        if (secLeft > 0 && secLeft <= 3 && secLeft < this.state.vendingBeepSec) {
          this.state.vendingBeepSec = secLeft;
          this.audio.playVendingTick();
        }
        if (this.state.vendingDropTimer <= 0) {
          const targetId = this.state.vendingTargetId;
          const targetName = this.state.vendingTargetName;
          const targetPos = this.state.vendingTargetPos;
          const spawned = targetId ? this.world.restockVendingStation(targetId) : 0;
          this.state.vendingPhase = 'idle';
          this.state.vendingDropTimer = 18.0; // 18s 冷静期 + 10s 预告倒计时 = 每 28s 一轮争夺
          this.state.vendingTargetId = null;
          this.state.vendingTargetName = '';
          this.state.vendingTargetPos = null;
          this.state.vendingLastStationId = targetId;
          this.state.vendingLastStationName = targetName;
          this.state.vendingLastStationPos = targetPos;
          if (spawned > 0) {
            this.audio.playVendingDrop();
          }
          if (this.isOnlineMatch && this.isOnlineHost) {
            this.cb.onHostMatchSync?.(this.getHostSyncSnapshot(true));
          }
        }
      }
    } else if (this.state.vendingPhase === 'countdown') {
      const secLeft = Math.ceil(Math.max(0, this.state.vendingDropTimer));
      if (secLeft > 0 && secLeft <= 3 && secLeft < this.state.vendingBeepSec) {
        this.state.vendingBeepSec = secLeft;
        this.audio.playVendingTick();
      }
    }

    // 2. 玩家与残血 AI 自动拾取饮用（玩家加 0.35s 短间隔防同帧误连吞两瓶）
    if (this._drinkPickupCd > 0) this._drinkPickupCd = Math.max(0, this._drinkPickupCd - dt);
    if (!this.world.drinkPickups.length) return;
    const actors = this.getAllActors();
    for (let i = this.world.drinkPickups.length - 1; i >= 0; i--) {
      const dk = this.world.drinkPickups[i];
      if (!dk) continue;

      // 优先检测玩家（未满血或可补甲时靠近 1.25m 内自动饮用，单次只喝 1 瓶）
      if (this.player.alive && this._drinkPickupCd <= 0) {
        const needHp = this.player.hp < 99.5;
        const needSh = dk.shield > 0 && this.player.shield < 50;
        if (needHp || needSh) {
          const distP = Math.hypot(this.player.position.x - dk.x, this.player.position.z - dk.z);
          if (distP <= 1.25 && Math.abs(this.player.position.y - dk.y) <= 1.35) {
            const consumed = this.world.consumeDrinkPickup(dk.id);
            if (consumed) {
              this._drinkPickupCd = 0.35;
              const oldHp = this.player.hp;
              this.player.hp = Math.min(100, this.player.hp + consumed.heal);
              const gainedHp = Math.round(this.player.hp - oldHp);
              if (consumed.shield > 0) {
                this.player.shield = Math.min(50, this.player.shield + consumed.shield);
              }
              if (consumed.speedSec > 0) {
                this.drinkSpeedTimer = Math.max(this.drinkSpeedTimer, consumed.speedSec);
              }
              if (this.isOnlineMatch) {
                this.cb.onLocalDrink?.({
                  stationId: dk.stationId || '',
                  heal: consumed.heal || 0,
                  shield: consumed.shield || 0,
                });
              }
              this.audio.playDrinkPickup();
              const extra = consumed.shield > 0 ? ` +${consumed.shield}护甲` : (consumed.speedSec > 0 ? ' +加速' : '');
              this.cb.onToast?.(`🥤 饮用【${consumed.name}】恢复 +${gainedHp} HP${extra}`);
            }
            continue;
          }
        }
      }

      // 残血 AI（HP < 58）路过 1.9m 内也会喝一瓶补血
      for (let j = 0; j < actors.length; j++) {
        const a = actors[j];
        if (a.isPlayer || a.isRemoteHuman || !a.alive || a.hp >= 58) continue;
        const dA = Math.hypot(a.position.x - dk.x, a.position.z - dk.z);
        if (dA <= 1.9 && Math.abs(a.position.y - dk.y) <= 1.35) {
          const consumed = this.world.consumeDrinkPickup(dk.id);
          if (consumed) {
            a.hp = Math.min(100, a.hp + consumed.heal);
          }
          break;
        }
      }
    }
  }

  _updateTdmRespawns(dt) {
    const spawns = this.mapDef.tdmSpawns;
    const pickSafeSpawn = (team) => {
      let best = spawns[0];
      let bestMinEnemy = -1;
      const actors = this.getAllActors();
      for (const sp of spawns) {
        let minD = 999;
        for (const a of actors) {
          if (!a.alive || a.team === team) continue;
          const d = Math.hypot(a.position.x - sp.x, a.position.z - sp.z);
          if (d < minD) minD = d;
        }
        if (minD > bestMinEnemy) {
          bestMinEnemy = minD;
          best = sp;
        }
      }
      return best;
    };

    if (!this.player.alive) {
      this.player.respawnTimer -= dt;
      if (this.player.respawnTimer <= 0) {
        const sp = pickSafeSpawn(this.player.team);
        this.player.hp = 100;
        this.player.shield = 50;
        this.player.alive = true;
        this.fpsCtrl.frozen = false;
        this.fpsCtrl.spawnAt(sp.x, sp.z, sp.yaw);
        const curW = this.weapons.primaryId || 'vandal';
        this.weapons.resetLoadout(curW, 'classic');
      }
    }

    for (const bot of this.bots.bots) {
      if (bot.isRemoteHuman) continue;
      if (!bot.alive) {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          const sp = pickSafeSpawn(bot.team);
          this.bots.placeBot(bot, sp.x, sp.z, sp.yaw, bot.weaponId, 25);
        }
      }
    }
  }

  _updatePlantTimers(dt, elapsed) {
    const cfg = SHOOTER_MODES.plant;

    if (this.state.phase === 'buy') {
      this.state.phaseTimer -= dt;
      if (this.state.phaseTimer <= 0) {
        this.state.phase = 'live';
        this.state.phaseTimer = cfg.roundTimeSec;
        this.world.setBuyBarriersActive(false);
        this.audio.playSkill('recon');
        this._showBanner('屏障解除 · 开始交火！', '', 1.8);
      }
      return;
    }

    if (this.state.phase === 'live') {
      // 玩家长按 4 下包 / 拆包判定
      const ctx = this.getPlayerSiteContext();
      if (ctx && ctx.kind === 'plant' && this._plantHeld) {
        this.state.playerPlantProgress += dt;
        if (this.state.playerPlantProgress >= cfg.spikePlantSec) {
          this._completeSpikePlant(this.player, ctx.site);
        }
      } else {
        this.state.playerPlantProgress = 0;
      }

      if (ctx && ctx.kind === 'defuse' && this._defuseHeld) {
        this.state.playerDefuseProgress += dt;
        if (this.state.playerDefuseProgress >= cfg.spikeDefuseSec * 0.5) {
          this.state.defuseHalfReached = true;
        }
        if (this.state.playerDefuseProgress >= cfg.spikeDefuseSec) {
          this._finishPlantRound('def', '能源核芯已成功拆除！');
        }
      } else {
        this.state.playerDefuseProgress = this.state.defuseHalfReached ? cfg.spikeDefuseSec * 0.5 : 0;
      }

      if (this.state.spikePlanted) {
        this.state.spikeTimer -= dt;
        const rate = this.state.spikeTimer < 7 ? 0.24 : (this.state.spikeTimer < 15 ? 0.52 : 0.95);
        this.state.spikeBeepAcc += dt;
        if (this.state.spikeBeepAcc >= rate) {
          this.state.spikeBeepAcc = 0;
          this.audio.playSpikeBeep(this.state.spikeTimer < 10);
        }
        this.world.setSpikeVisual(true, this.state.spikePos, elapsed * (this.state.spikeTimer < 10 ? 3.2 : 1.4));
        if (this.state.spikeTimer <= 0) {
          this._finishPlantRound('atk', '能源核芯成功引爆！');
        }
      } else {
        this.state.phaseTimer -= dt;
        if (this.state.phaseTimer <= 0) {
          this._finishPlantRound('def', '回合时间耗尽，守方保点成功');
        }
      }
      return;
    }

    if (this.state.phase === 'post') {
      this.state.phaseTimer -= dt;
      if (this.state.phaseTimer <= 0) {
        this.state.roundNum++;
        const isHalfSwap = this.state.roundNum === cfg.halfRounds + 1;
        if (isHalfSwap) {
          // 半场攻守互换！
          this.player.team = this.player.team === 'atk' ? 'def' : 'atk';
          for (const bot of this.bots.bots) {
            bot.team = bot.team === 'atk' ? 'def' : 'atk';
          }
          this.bots.setBotTeamColors(this.player.team);
          const tmpScore = this.state.scoreAtk;
          this.state.scoreAtk = this.state.scoreDef;
          this.state.scoreDef = tmpScore;
          this.state.lossStreakAtk = 0;
          this.state.lossStreakDef = 0;
          this._showBanner('半场攻守互换！', '双方经济重置，手枪局再启', 3.0);
        }
        this._startPlantRound(isHalfSwap);
        if (this.isOnlineMatch && this.isOnlineHost) {
          this.cb.onHostRoundReset?.({ roundNum: this.state.roundNum, isHalfSwap });
        }
      }
    }
  }
}
