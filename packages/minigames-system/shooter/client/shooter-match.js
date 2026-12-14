import * as THREE from '../../../../vendor/three/build/three.module.js';
import {
  AIRDROP_DRINK_IDS,
  CATMOUSE_MODES,
  CAT_OUTFIT_IDS,
  DISGUISE_PROPS,
  DRINK_CATALOG,
  MOUSE_OUTFIT_IDS,
  NORMAL_DRINK_IDS,
  ROLE_CONFIG,
  TAUNT_LINES_CAT,
  TAUNT_LINES_MOUSE,
  VENDING_RULES,
} from './shooter-config.js';

/**
 * 《猫鼠北航 · BUAA CAT & MOUSE》权威对战状态机
 * 完整支持双经典模式：
 * 1) 经典猫鼠·泡泡营救 (classic)：15s 躲藏 → 180s 追逐 → 45s 下课铃声暴走，泡泡禁闭与队友拍背营救
 * 2) 变猫狂欢·感染追逐 (infection)：12s 躲藏 → 160s 追逐，开局 1 猫皇抓鼠即变猫，最后幸存鼠触发鼠王爆发
 * 完整内置校园 6 台实景贩卖机双轨属性饮料系统（日常刷卡有冷却 + 定时金光空投超级特饮 + 口袋存 1 瓶按 E 随时喝）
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

    this.fpsCtrl.onJump = (high) => {
      this.audio.playJump(high);
    };

    this.mapDef = null;
    this.running = false;
    this.mode = 'classic';
    this.matchSize = 6;
    this.difficulty = 'veteran';
    this.preferTeam = 'random';
    this.isOnlineMatch = false;
    this.isOnlineHost = false;
    this.mySid = 0;

    this.player = this._makeActorBase({
      id: 'player_self',
      slotKey: 'mouse_0',
      name: '北航同学',
      isPlayer: true,
      isHuman: true,
      team: 'mouse',
      position: this.fpsCtrl.position,
    });

    this.state = {
      mode: 'classic',
      phase: 'idle', // 'hide' | 'live' | 'finale' | 'ended'
      phaseTimer: 0,
      elapsedLiveSec: 0,
      finaleTriggered: false,
      bellPulseCd: 10,
      mouseKingActive: false,
      winnerTeam: null, // 'cat' | 'mouse'
      winReason: '',
      roundBanner: '',
      roundBannerSub: '',
      bannerTimer: 0,
      vendingPhase: 'idle', // 'idle' | 'countdown'
      vendingDropTimer: 16.0,
      vendingTargetId: null,
      vendingTargetName: '',
      vendingTargetPos: null,
      vendingLastStationId: null,
      vendingLastStationName: '',
      vendingLastStationPos: null,
      vendingBeepSec: 0,
      mvpAwards: [],
    };

    this.stationCooldowns = {}; // 玩家个人按机冷却（防止 AI 抢光导致玩家跑空，同时强制玩家在 6 栋宿舍间轮转！）
    this.aiStationCooldowns = {}; // AI 独立按机冷却
    this.eventFeed = [];
    this.heartbeatIntensity = 0;
    this._hbAcc = 0;
    this._interactHeld = false;
    this._pounceHeld = false;
    this._drinkPickupCd = 0;
    this.nearbyHint = null; // { kind: 'rescue'|'pickup'|'vending'|'vending_cd', label, progress?, stationId?, pickupId?, targetActor? }
  }

  _makeActorBase(init = {}) {
    return {
      id: init.id || 'actor',
      slotKey: init.slotKey || 'mouse_0',
      name: init.name || '同学',
      uid: init.uid || 0,
      gid: init.gid || '',
      sid: init.sid || 0,
      isPlayer: !!init.isPlayer,
      isHuman: !!init.isHuman,
      isRemoteHuman: !!init.isRemoteHuman,
      remoteSid: init.remoteSid || 0,
      team: init.team === 'cat' ? 'cat' : 'mouse',
      isAlphaCat: !!init.isAlphaCat,
      state: 'free', // 'free' | 'bubbled' | 'transforming' | 'eliminated'
      position: init.position || new THREE.Vector3(),
      yaw: 0,
      crouching: false,
      moving: false,
      outfitId: init.outfitId ?? 2,
      capturesCount: 0,
      bubbleTimer: 0,
      transformTimer: 0,
      rescueProgress: 0,
      rescueBoostTimer: 0,
      pounceCd: 0,
      missStunTimer: 0,
      pounceSwingTimer: 0,
      skillQCd: 0,
      skillShiftCd: 0,
      tauntCd: 0,
      tauntTimer: 0,
      tauntText: '',
      sonarTimer: 0,
      sonarTargetPos: null,
      pocketDrink: null,
      personalVendingCd: 0,
      activeDrinkId: null,
      activeDrinkTimer: 0,
      activeDrinkMax: 0,
      shieldActive: false,
      disguiseProp: null,
      revealedTimer: 0,
      radarPulseLeft: 0,
      radarPulseTimer: 0,
      stats: {
        captures: 0,
        rescues: 0,
        drinks: 0,
        evadeChaseSec: 0,
        bushHideSec: 0,
        survivedSec: 0,
        dodgeCount: 0,
      },
    };
  }

  getAllActors() {
    return [this.player, ...this.bots.bots];
  }

  startMatch({
    mapDef,
    mode = 'classic',
    matchSize = 6,
    teamSize = 3,
    difficulty = 'veteran',
    preferTeam = 'random',
    playerName = '北航同学',
    playerUid = 0,
    playerGid = '',
    mySid = 0,
    playerTeam = null,
    playerSlotKey = '',
    roomSlots = null,
    isOnlineMatch = false,
    isOnlineHost = false,
  }) {
    this.mapDef = mapDef;
    this.mode = CATMOUSE_MODES[mode] ? mode : 'classic';
    const rawSize = Number(matchSize || (teamSize === 5 ? 10 : 6));
    this.matchSize = rawSize >= 10 ? 10 : 6;
    this.difficulty = difficulty || 'veteran';
    this.preferTeam = preferTeam || 'random';
    this.running = true;
    this.isOnlineMatch = !!isOnlineMatch;
    this.isOnlineHost = !!isOnlineHost;
    this.mySid = mySid || 0;

    const cfg = CATMOUSE_MODES[this.mode];
    const catCount = cfg.catRatio[this.matchSize] || 2;

    // 决定玩家阵营（联机服指定优先，否则按玩家偏好或随机分配）
    let resolvedTeam = 'mouse';
    if (playerTeam === 'cat' || playerTeam === 'mouse') {
      resolvedTeam = playerTeam;
    } else if (this.preferTeam === 'cat' || this.preferTeam === 'mouse') {
      resolvedTeam = this.preferTeam;
    } else {
      resolvedTeam = Math.random() < (catCount / this.matchSize) ? 'cat' : 'mouse';
    }

    // 重置玩家自身状态
    Object.assign(this.player, this._makeActorBase({
      id: 'player_self',
      slotKey: playerSlotKey || `${resolvedTeam}_0`,
      name: playerName || '北航同学',
      uid: playerUid || 0,
      gid: playerGid || '',
      sid: this.mySid,
      isPlayer: true,
      isHuman: true,
      team: resolvedTeam,
      isAlphaCat: this.mode === 'infection' && resolvedTeam === 'cat',
      outfitId: resolvedTeam === 'cat'
        ? CAT_OUTFIT_IDS[Math.floor(Math.random() * CAT_OUTFIT_IDS.length)]
        : MOUSE_OUTFIT_IDS[Math.floor(Math.random() * MOUSE_OUTFIT_IDS.length)],
      position: this.fpsCtrl.position,
    }));

    this.eventFeed = [];
    this.heartbeatIntensity = 0;
    this._hbAcc = 0;
    this._interactHeld = false;
    this._pounceHeld = false;
    this._drinkPickupCd = 0;
    this.nearbyHint = null;
    this.stationCooldowns = {};
    this.aiStationCooldowns = {};
    for (const st of (this.world.vendingStations || [])) {
      this.stationCooldowns[st.id] = 0;
      this.aiStationCooldowns[st.id] = 0;
      this.world.setVendingCooldownVisual(st.id, false);
    }

    this.world.clearRoundEntities();
    this.world.setSitesVisible(false);

    // 阶段初始化：躲藏期（仅开启北主街猫出生围栏，鼠可在全南区自由四散躲藏！）
    this.state.mode = this.mode;
    this.state.phase = 'hide';
    this.state.phaseTimer = cfg.hideSec;
    this.state.elapsedLiveSec = 0;
    this.state.finaleTriggered = false;
    this.state.bellPulseCd = 10;
    this.state.mouseKingActive = false;
    this.state.winnerTeam = null;
    this.state.winReason = '';
    this.state.mvpAwards = [];
    this._resetVendingCycle(10.0);

    // 生成 AI 与远端真人阵容 + 玩家第三人称 3D 模型
    this.bots.spawnRoster({
      mode: this.mode,
      matchSize: this.matchSize,
      catCount,
      playerActor: this.player,
      difficultyId: this.difficulty,
      mapDef: this.mapDef,
      roomSlots,
      mySid: this.mySid,
    });

    // 安排猫（北主街 defSpawns）与鼠（中南区 atkSpawns + tdmSpawns 南半区）出生点
    const catSpawns = this.mapDef.defSpawns || [{ x: 0, z: -302, yaw: Math.PI }];
    const mouseSpawns = [
      ...(this.mapDef.atkSpawns || []),
      ...(this.mapDef.tdmSpawns || []).filter((p) => p.z > -272),
    ];

    let catIdx = 0;
    let mouseIdx = 0;
    const placeActorAtStart = (actor) => {
      if (actor.team === 'cat') {
        const sp = catSpawns[catIdx % catSpawns.length];
        catIdx++;
        if (actor.isPlayer) {
          this.fpsCtrl.frozen = false;
          this.fpsCtrl.bubbleLocked = false;
          this.fpsCtrl.spawnAt(sp.x, sp.z, sp.yaw);
        } else {
          this.bots.placeActor(actor, sp.x, sp.z, sp.yaw);
        }
      } else {
        const sp = mouseSpawns[mouseIdx % mouseSpawns.length] || { x: -22, z: -170, yaw: 0 };
        mouseIdx++;
        if (actor.isPlayer) {
          this.fpsCtrl.frozen = false;
          this.fpsCtrl.bubbleLocked = false;
          this.fpsCtrl.spawnAt(sp.x, sp.z, sp.yaw);
        } else {
          this.bots.placeActor(actor, sp.x, sp.z, sp.yaw);
        }
      }
    };

    placeActorAtStart(this.player);
    for (const b of this.bots.bots) {
      placeActorAtStart(b);
    }

    // 躲藏期锁住北街猫猫围栏！
    this.world.setBuyBarriersActive(true, 'def');

    this.weapons.setRoleAndDrink(this.player.team, null);
    this.weapons.visible = this.fpsCtrl.viewMode === 'fps';
    this.bots.syncLocalPlayerVisual(this.player, this.fpsCtrl.viewMode === 'tps', 0);

    const roleBanner = this.player.team === 'cat'
      ? (this.player.isAlphaCat ? '猫皇 · 准备出动' : '猫方 · 准备出动')
      : '鼠方 · 快去藏身';
    const subBanner = this.player.team === 'cat'
      ? `${cfg.hideSec}s 后围栏开启`
      : `${cfg.hideSec}s 躲藏期 · F 刷饮料机`;
    this._showBanner(roleBanner, subBanner, 3.6);
    this.audio.playSkill('sonar');
  }

  syncRoomRoster(room, mySid) {
    if (!this.running || !room || !Array.isArray(room.slots)) return;
    this.isOnlineMatch = true;
    this.mySid = mySid || this.mySid;
    this.isOnlineHost = room.hostSid === this.mySid;
    const mySlot = room.slots.find((s) => s.isHuman && s.sid === this.mySid);
    if (mySlot) {
      this.player.slotKey = mySlot.slotKey;
      if (this.state.phase === 'hide') {
        this.player.team = mySlot.team === 'cat' ? 'cat' : 'mouse';
      }
    }
    this.bots.syncRoomSlots(room.slots, this.mySid, this.player, this.difficulty, this.mapDef);
  }

  getHostSyncSnapshot(droppedNow = false) {
    return {
      phase: this.state.phase,
      phaseTimer: +Number(this.state.phaseTimer || 0).toFixed(1),
      vendingPhase: this.state.vendingPhase,
      vendingDropTimer: +Number(this.state.vendingDropTimer || 0).toFixed(1),
      vendingTargetId: this.state.vendingTargetId,
      vendingLastStationId: this.state.vendingLastStationId,
      vendingDroppedNow: !!droppedNow,
    };
  }

  applyHostMatchSync(ev) {
    if (!this.running || !ev || this.isOnlineHost) return;
    if (ev.phase && ev.phase !== this.state.phase && ev.phase !== 'ended') {
      if (ev.phase === 'live' && this.state.phase === 'hide') {
        this._enterLivePhase();
      } else if (ev.phase === 'finale' && this.state.phase === 'live') {
        this._enterFinalePhase();
      }
    }
    if (typeof ev.phaseTimer === 'number' && Number.isFinite(ev.phaseTimer)) {
      if (Math.abs(this.state.phaseTimer - ev.phaseTimer) > 2.0) {
        this.state.phaseTimer = Math.max(0, ev.phaseTimer);
      }
    }
    const stations = this.world.vendingStations || [];
    if (ev.vendingPhase === 'countdown' && ev.vendingTargetId) {
      const changed = this.state.vendingPhase !== 'countdown' || this.state.vendingTargetId !== ev.vendingTargetId;
      const st = stations.find((s) => s.id === ev.vendingTargetId);
      if (st) {
        this.state.vendingPhase = 'countdown';
        this.state.vendingDropTimer = Number(ev.vendingDropTimer || 8);
        this.state.vendingTargetId = st.id;
        this.state.vendingTargetName = st.name;
        this.state.vendingTargetPos = { x: st.machineX ?? st.x, y: st.machineY ?? st.y, z: st.machineZ ?? st.z, topY: st.machineTopY };
        this.world.setVendingWarning(st.id);
        if (changed) {
          this.state.vendingBeepSec = Math.ceil(this.state.vendingDropTimer);
          this.audio.playVendingIncoming();
          this._pushFeed(`${st.name} ${Math.ceil(this.state.vendingDropTimer)}s 后空投`, '#e6c268');
        }
      }
    } else if (ev.vendingPhase === 'idle') {
      this.state.vendingPhase = 'idle';
      this.state.vendingDropTimer = Number(ev.vendingDropTimer || 20);
      this.state.vendingTargetId = null;
      this.state.vendingTargetName = '';
      this.state.vendingTargetPos = null;
      this.world.setVendingWarning(null);
      if (ev.vendingDroppedNow && ev.vendingLastStationId) {
        const st = stations.find((s) => s.id === ev.vendingLastStationId);
        if (st) {
          this.world.restockVendingStation(st.id);
          this.stationCooldowns[st.id] = 0;
          this.world.setVendingCooldownVisual(st.id, false);
          this.state.vendingLastStationId = st.id;
          this.state.vendingLastStationName = st.name;
          this.state.vendingLastStationPos = { x: st.machineX ?? st.x, y: st.machineY ?? st.y, z: st.machineZ ?? st.z, topY: st.machineTopY };
          this.audio.playVendingDrop();
          this._pushFeed(`${st.name} 空投已到达`, '#e6c268');
        }
      }
    }
  }

  _pushFeed(text, color = '#eaf6fc') {
    this.eventFeed.unshift({ id: Date.now() + Math.random(), text, color, ttl: 6.0 });
    if (this.eventFeed.length > 5) this.eventFeed.length = 5;
  }

  _showBanner(title, sub = '', dur = 3.0) {
    this.state.roundBanner = title;
    this.state.roundBannerSub = sub;
    this.state.bannerTimer = dur;
  }

  getPlayerCalloutName() {
    if (!this.mapDef || !this.mapDef.callouts) return '南区公寓';
    let best = '南区公寓街区';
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

  getTeamCounts() {
    const actors = this.getAllActors();
    let cats = 0, freeMice = 0, bubbledMice = 0, elimMice = 0, totalMice = 0;
    for (const a of actors) {
      if (a.team === 'cat') cats++;
      else {
        totalMice++;
        if (a.state === 'free') freeMice++;
        else if (a.state === 'bubbled' || a.state === 'transforming') bubbledMice++;
        else elimMice++;
      }
    }
    return { cats, freeMice, bubbledMice, elimMice, totalMice };
  }

  // ==================== 玩家交互与按键分发 ====================

  setPrimaryActionHeld(held) {
    this._pounceHeld = !!held;
    if (!held || !this.running || this.state.phase === 'ended') return;
    if (this.player.state !== 'free') return;

    if (this.player.team === 'cat') {
      this._tryPlayerCatPounce();
    } else {
      // 鼠左键：若附近有待救队友/饮料机/空投瓶，触发交互；否则无害轻点
      if (this.nearbyHint?.kind === 'rescue') {
        this._interactHeld = true;
      } else if (this.nearbyHint?.kind === 'pickup' || this.nearbyHint?.kind === 'vending') {
        this.triggerInstantInteract();
      }
    }
  }

  setInteractHeld(held) {
    const wasHeld = this._interactHeld;
    this._interactHeld = !!held;
    if (held && !wasHeld && this.running && this.state.phase !== 'ended' && this.player.state === 'free') {
      // 刷卡取饮 / 替换地上空投瓶属于即时交互
      if (this.nearbyHint && (this.nearbyHint.kind === 'vending' || this.nearbyHint.kind === 'pickup')) {
        this.triggerInstantInteract();
      } else if (this.nearbyHint && this.nearbyHint.kind === 'vending_cd') {
        this.cb.onToast?.(this.nearbyHint.label);
      }
    }
  }

  // 兼容旧管理器调用名
  setFireHeld(held) { this.setPrimaryActionHeld(held); }
  setSpikeInteractHeld(held) { this.setInteractHeld(held); }

  dispatchAction(action) {
    if (!this.running || !action || this.state.phase === 'ended') return;
    if (action.type === 'toggle_view') {
      const mode = this.fpsCtrl.toggleViewMode();
      this.weapons.visible = mode === 'fps';
      this.cb.onToast?.(mode === 'fps' ? '已切换第一人称' : '已切换第三人称');
      return;
    }
    if (this.player.state !== 'free') return;

    if (action.type === 'use_drink') {
      this._tryUsePocketDrink(this.player);
    } else if (action.type === 'interact') {
      this.triggerInstantInteract();
    } else if (action.type === 'skill_q') {
      this._tryCastSkillQ(this.player);
    } else if (action.type === 'skill_shift') {
      this._tryCastCatDash(this.player);
    } else if (action.type === 'taunt') {
      this._tryCastTaunt(this.player);
    }
  }

  // ==================== 饮料机刷卡 & 饮用特效体系 ====================

  triggerInstantInteract() {
    const p = this.player;
    if (!this.running || p.state !== 'free' || this.state.phase === 'ended') return false;

    // 1. 优先拾取/替换脚边金光空投瓶（无视个人刷卡冷却！）
    const nearPickup = this._findNearestGroundDrink(p.position, VENDING_RULES.pickupDist + 0.55);
    if (nearPickup) {
      return this._pickupGroundDrink(p, nearPickup, true);
    }

    // 2. 靠近 6 台实景宿舍贩卖机刷校园卡取饮
    const nearSt = this._findNearestVendingStation(p.position, VENDING_RULES.interactDist);
    if (nearSt) {
      const mCd = this.stationCooldowns[nearSt.id] || 0;
      if (mCd > 0.1) {
        this.cb.onToast?.(`${nearSt.name} 补货中 (${Math.ceil(mCd)}s)`);
        return false;
      }
      if (p.personalVendingCd > 0.1) {
        this.cb.onToast?.(`刷卡冷却中 (${Math.ceil(p.personalVendingCd)}s)`);
        return false;
      }
      const drinkId = NORMAL_DRINK_IDS[Math.floor(Math.random() * NORMAL_DRINK_IDS.length)];
      const spec = DRINK_CATALOG[drinkId];
      p.pocketDrink = drinkId;
      p.personalVendingCd = VENDING_RULES.personalCdSec;
      this.stationCooldowns[nearSt.id] = VENDING_RULES.machineCdSec;
      this.world.setVendingCooldownVisual(nearSt.id, true);
      this.weapons.setRoleAndDrink(p.team, p.pocketDrink);
      this.audio.playDrinkCard();
      this.cb.onToast?.(`获得 ${spec.shortName} · 按 E 饮用`);
      if (this.isOnlineMatch) {
        this.cb.onLocalDrink?.({ action: 'pick', stationId: nearSt.id, drinkId });
      }
      // 刷卡声轻微惊动 16m 内的 AI 猫
      if (p.team === 'mouse') {
        this.bots.reportSound(p.position, 16, p.id);
      }
      return true;
    }
    return false;
  }

  _pickupGroundDrink(actor, dk, forceSwap = false) {
    if (!dk || (!forceSwap && actor.pocketDrink)) return false;
    const consumed = this.world.consumeDrinkPickup(dk.id);
    if (!consumed) return false;
    actor.pocketDrink = consumed.drinkId;
    if (actor.isPlayer) {
      this._drinkPickupCd = 0.45;
      this.weapons.setRoleAndDrink(actor.team, actor.pocketDrink);
      this.audio.playDrinkCard();
      const spec = DRINK_CATALOG[consumed.drinkId];
      this.cb.onToast?.(`拾取 ${spec.shortName} · 按 E 饮用`);
      if (this.isOnlineMatch) {
        this.cb.onLocalDrink?.({ action: 'pick', stationId: dk.stationId || '', drinkId: consumed.drinkId });
      }
    }
    return true;
  }

  _tryUsePocketDrink(actor) {
    if (!actor || actor.state !== 'free' || !actor.pocketDrink) {
      if (actor?.isPlayer) this.cb.onToast?.('无饮料，靠近饮料机按 F');
      return false;
    }
    const drinkId = actor.pocketDrink;
    const spec = DRINK_CATALOG[drinkId];
    if (!spec) return false;

    actor.pocketDrink = null;
    actor.stats.drinks++;
    this._applyDrinkEffect(actor, drinkId);

    if (actor.isPlayer) {
      this.weapons.setRoleAndDrink(actor.team, null);
      this.weapons.triggerDrinkSip(drinkId);
      this.audio.playDrinkOpen();
      const desc = actor.team === 'cat' ? spec.catDesc : spec.mouseDesc;
      this.cb.onToast?.(`${spec.shortName} · ${desc}`);
      if (this.isOnlineMatch) {
        this.cb.onLocalDrink?.({
          action: 'use',
          drinkId,
          x: actor.position.x,
          y: actor.position.y,
          z: actor.position.z,
          yaw: actor.yaw,
          disguiseProp: actor.disguiseProp || '',
        });
      }
    } else {
      const dToP = Math.hypot(actor.position.x - this.player.position.x, actor.position.z - this.player.position.z);
      if (dToP < 32) this.audio.playDrinkOpen();
    }
    return true;
  }

  _applyDrinkEffect(actor, drinkId, remotePayload = null) {
    const spec = DRINK_CATALOG[drinkId];
    if (!spec) return;

    // 清除旧主 Buff 状态，防止多瓶无限叠加失衡
    actor.shieldActive = false;
    actor.disguiseProp = null;

    const kingMul = (actor.team === 'mouse' && this.state.mouseKingActive) ? ROLE_CONFIG.mouse.mouseKingDrinkMul : 1.0;
    const dur = spec.durationSec * kingMul;
    actor.activeDrinkId = drinkId;
    actor.activeDrinkTimer = dur;
    actor.activeDrinkMax = dur;

    if (drinkId === 'radar') {
      // 红牛雷达可乐：立刻触发第 1 轮声呐 + 3s 后第 2 轮声呐
      actor.radarPulseLeft = 1;
      actor.radarPulseTimer = 3.0;
      this._triggerRadarScan(actor, spec.scanRadius || 52);
    } else if (drinkId === 'trick') {
      const yaw = remotePayload?.yaw ?? actor.yaw;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      if (actor.team === 'mouse') {
        // 鼠喝青苹果汽水：原地泡泡浓雾 + 放出向前狂奔的全息鼠假影骗猫！
        const gy = this.world.getGroundHeight(actor.position.x, actor.position.z, actor.position.y);
        this.world.spawnSmoke(actor.position.x, gy, actor.position.z, 4.0, 5.5, true, 'mouse');
        this.world.spawnDecoy(
          new THREE.Vector3(actor.position.x + fx * 1.1, gy, actor.position.z + fz * 1.1),
          yaw,
          actor.outfitId ?? 2,
          4.6
        );
      } else {
        // 猫喝青苹果汽水：沿视线做静态射线防穿墙，向前丢出粘粘果冻减速区（仅减速鼠方，不减速猫方！）
        const eye = new THREE.Vector3(actor.position.x, actor.position.y + 1.35, actor.position.z);
        const throwDir = new THREE.Vector3(fx, -0.06, fz).normalize();
        const hit = this.world.raycastStatic(eye, throwDir, 11.5);
        const throwDist = hit ? Math.max(1.2, hit.dist - 0.9) : 9.8;
        const tx = actor.position.x + fx * throwDist;
        const tz = actor.position.z + fz * throwDist;
        const gy = this.world.getGroundHeight(tx, tz, 0.5);
        this.world.spawnSlowZone(tx, gy, tz, 5.0, 7.0, actor.id, actor.team);
        this.world.spawnBubblePopEffect(new THREE.Vector3(tx, gy, tz), 0x3ac46e);
      }
      if (actor.isPlayer) this.audio.playSkill('smoke');
    } else if (drinkId === 'shield_gold') {
      if (actor.team === 'mouse') {
        actor.shieldActive = true;
      } else {
        // 猫喝金光航天特调：全图微弱扫描 + 冷却瞬间减半
        actor.skillQCd *= 0.4;
        actor.skillShiftCd *= 0.4;
        this._triggerRadarScan(actor, 90);
      }
      this.world.spawnBubblePopEffect(actor.position, 0xf6c84c);
    } else if (drinkId === 'disguise_rainbow') {
      if (actor.team === 'mouse') {
        const prop = remotePayload?.disguiseProp || DISGUISE_PROPS[Math.floor(Math.random() * DISGUISE_PROPS.length)].id;
        actor.disguiseProp = prop;
        if (actor.isPlayer) {
          const propMeta = DISGUISE_PROPS.find((d) => d.id === prop);
          this.cb.onToast?.(`已伪装为 ${propMeta?.name || '道具'} · 移动解除`);
        }
      }
      this.world.spawnBubblePopEffect(actor.position, 0xd48cff);
    } else if (drinkId === 'invis') {
      this.world.spawnBubblePopEffect(actor.position, 0x9beeff);
    } else if (drinkId === 'speed') {
      this.world.spawnBubblePopEffect(actor.position, 0x3696e4);
    } else if (drinkId === 'jump') {
      this.world.spawnBubblePopEffect(actor.position, 0xf0962c);
    } else if (drinkId === 'size') {
      this.world.spawnBubblePopEffect(actor.position, 0xe6c999);
    }
  }

  _triggerRadarScan(actor, radius = 52) {
    const color = actor.team === 'cat' ? 0xff7b42 : 0x42e0a4;
    this.world.spawnSonarRing(actor.position, Math.min(48, radius), color);
    if (actor.isPlayer) this.audio.playSkill('radar');

    let found = 0;
    const actors = this.getAllActors();
    for (const other of actors) {
      if (other.id === actor.id || other.team === actor.team || other.state !== 'free') continue;
      const dist = Math.hypot(other.position.x - actor.position.x, other.position.z - actor.position.z);
      if (dist <= radius) {
        if (actor.team === this.player.team) {
          other.revealedTimer = Math.max(other.revealedTimer || 0, 3.8);
        }
        found++;
      }
    }
    if (actor.isPlayer) {
      this.cb.onToast?.(found > 0 ? `声呐标出 ${found} 名对手` : '附近 52m 暂无对手');
    }
  }

  // ==================== 角色专属动作：扑抓 / 嗅探 / 冲刺 / 口哨 / 救援 ====================

  _tryPlayerCatPounce() {
    const p = this.player;
    if (this.state.phase === 'hide') {
      this.cb.onToast?.(`躲藏期剩余 ${Math.ceil(this.state.phaseTimer)}s`);
      return;
    }
    if (p.pounceCd > 0 || p.missStunTimer > 0) return;

    const cfg = ROLE_CONFIG.cat;
    p.pounceCd = cfg.pounceCd;
    p.pounceSwingTimer = 0.34;
    this.weapons.triggerPounceSwing();

    // 扑抓立刻破除自身隐身
    if (p.activeDrinkId === 'invis') {
      p.activeDrinkTimer = 0;
      p.activeDrinkId = null;
    }

    // 扑击带轻微前扑惯性
    this.fpsCtrl.applyDash(11.5, 0.16, true);

    const hitTarget = this._findPounceTarget(p);
    if (hitTarget) {
      this._executeCatCapture(p, hitTarget);
    } else {
      this.audio.playPounce(true);
      // 彩虹极速猎手扑空零硬直，普通状态扑空有 0.62s 呆萌踉跄供鼠秀走位
      if (p.activeDrinkId !== 'disguise_rainbow') {
        p.missStunTimer = cfg.missStunSec;
        this.fpsCtrl.concussTime = Math.max(this.fpsCtrl.concussTime, cfg.missStunSec);
      }
      // 统计附近被骗扑空的鼠（极限躲扑积分！）
      for (const a of this.getAllActors()) {
        if (a.team === 'mouse' && a.state === 'free') {
          const d = Math.hypot(a.position.x - p.position.x, a.position.z - p.position.z);
          if (d < 4.0) a.stats.dodgeCount++;
        }
      }
    }
  }

  _findPounceTarget(catActor) {
    const cfg = ROLE_CONFIG.cat;
    let range = catActor.isAlphaCat ? cfg.alphaPounceRange : cfg.pounceRange;
    if (catActor.activeDrinkId === 'size' && catActor.activeDrinkTimer > 0) {
      range *= DRINK_CATALOG.size.catPounceMul;
    }
    const fx = -Math.sin(catActor.yaw);
    const fz = -Math.cos(catActor.yaw);

    let best = null;
    let bestDist = Infinity;
    for (const a of this.getAllActors()) {
      if (a.team !== 'mouse' || a.state !== 'free') continue;
      const dx = a.position.x - catActor.position.x;
      const dz = a.position.z - catActor.position.z;
      const dy = Math.abs(a.position.y - catActor.position.y);
      if (dy > 2.35) continue;
      const dist = Math.hypot(dx, dz);
      if (dist > range) continue;
      if (dist > 0.75) {
        const dot = (dx * fx + dz * fz) / dist;
        if (dot < cfg.pounceAngleCos) continue;
      }
      if (dist < bestDist) {
        bestDist = dist;
        best = a;
      }
    }
    return best;
  }

  _executeCatCapture(catActor, mouseActor, fromRemote = false) {
    if (!mouseActor || mouseActor.team !== 'mouse' || mouseActor.state !== 'free') return false;

    // 1. 检查鼠的金光泡泡护盾（反弹大猫 4.5m + 逃生冲刺！）
    if (mouseActor.shieldActive) {
      mouseActor.shieldActive = false;
      mouseActor.rescueBoostTimer = Math.max(mouseActor.rescueBoostTimer, 2.2);
      const dx = catActor.position.x - mouseActor.position.x;
      const dz = catActor.position.z - mouseActor.position.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      if (catActor.isPlayer) {
        this.fpsCtrl.applyKnockback((dx / len) * 14.0, 4.2, (dz / len) * 14.0, 0.36);
        this.cb.onToast?.(`被 ${mouseActor.name} 护盾弹开`);
      } else {
        catActor.missStunTimer = Math.max(catActor.missStunTimer, 1.1);
      }
      if (mouseActor.isPlayer) {
        this.cb.onToast?.('护盾生效，已弹开猫');
      }
      this.world.spawnBubblePopEffect(mouseActor.position, 0xf6c84c);
      this.audio.playShieldBounce();
      this._pushFeed(`${mouseActor.name} 护盾弹开 ${catActor.name}`, '#e6c268');
      return false;
    }

    // 联机房间内：玩家捕获远端真人鼠先通知服务端校验并同步
    if (!fromRemote && this.isOnlineMatch && catActor.isPlayer && mouseActor.isRemoteHuman && mouseActor.remoteSid) {
      this.cb.onLocalTag?.({
        targetSid: mouseActor.remoteSid,
        mode: this.mode,
      });
    }

    catActor.stats.captures++;
    mouseActor.disguiseProp = null;
    mouseActor.activeDrinkId = null;
    mouseActor.activeDrinkTimer = 0;

    if (this.mode === 'infection') {
      // 变猫狂欢模式：鼠被抓 → 2.4s 变身泡泡 → 加入猫阵营！
      mouseActor.state = 'transforming';
      mouseActor.transformTimer = CATMOUSE_MODES.infection.infectDelaySec;
      this.world.spawnBubblePopEffect(mouseActor.position, 0xff9d3b);
      this.audio.playInfect();
      this._pushFeed(`${catActor.name} 感染了 ${mouseActor.name}`, '#f0b25c');
      if (mouseActor.isPlayer) {
        this.fpsCtrl.bubbleLocked = true;
        this._showBanner('已转化为猫', '2.5s 后加入猫方', 2.4);
      } else if (catActor.isPlayer) {
        this.cb.onToast?.(`捕获 ${mouseActor.name}`);
      }
    } else {
      // 经典泡泡营救模式：第 1 次进透明泡泡待救，第 2 次直接出局
      mouseActor.capturesCount++;
      const cfg = CATMOUSE_MODES.classic;
      if (mouseActor.capturesCount >= cfg.maxCapturesPerMouse) {
        mouseActor.state = 'eliminated';
        mouseActor.bubbleTimer = 0;
        this.world.spawnBubblePopEffect(mouseActor.position, 0xff6b82);
        this.audio.playCapture();
        this._pushFeed(`${catActor.name} 淘汰了 ${mouseActor.name}`, '#ff8a9b');
        if (mouseActor.isPlayer) {
          this.fpsCtrl.bubbleLocked = true;
          this._showBanner('已出局', '观战中', 3.0);
        } else if (catActor.isPlayer) {
          this.cb.onToast?.(`淘汰 ${mouseActor.name}`);
        }
      } else {
        mouseActor.state = 'bubbled';
        mouseActor.bubbleTimer = cfg.bubbleExpireSec;
        mouseActor.rescueProgress = 0;
        this.world.spawnBubblePopEffect(mouseActor.position, 0x5ce8ff);
        this.audio.playCapture();
        this._pushFeed(`${catActor.name} 困住 ${mouseActor.name}`, '#6be0ff');
        if (mouseActor.isPlayer) {
          this.fpsCtrl.bubbleLocked = true;
          this._showBanner('已被泡泡困住', '等待队友按 F 营救', 3.2);
        } else if (catActor.isPlayer) {
          this.cb.onToast?.(`困住 ${mouseActor.name}`);
        }
      }
    }

    this._checkWinConditions();
    return true;
  }

  _completeRescue(rescuer, bubbledMouse, fromRemote = false) {
    if (!bubbledMouse || bubbledMouse.state !== 'bubbled') return false;
    bubbledMouse.state = 'free';
    bubbledMouse.bubbleTimer = 0;
    bubbledMouse.rescueProgress = 0;
    const boost = CATMOUSE_MODES.classic.rescueBoostSec;
    bubbledMouse.rescueBoostTimer = boost;
    rescuer.rescueBoostTimer = boost;
    rescuer.stats.rescues++;

    // 救人动作解除隐身
    if (rescuer.activeDrinkId === 'invis') {
      rescuer.activeDrinkId = null;
      rescuer.activeDrinkTimer = 0;
    }

    if (bubbledMouse.isPlayer) {
      this.fpsCtrl.bubbleLocked = false;
      this._showBanner('已被营救', `${rescuer.name} 救出了你`, 2.2);
    } else if (rescuer.isPlayer) {
      this.cb.onToast?.(`已营救 ${bubbledMouse.name}`);
    }
    this.world.spawnBubblePopEffect(bubbledMouse.position, 0x42e0a4);
    this.audio.playRescue();
    this._pushFeed(`${rescuer.name} 营救了 ${bubbledMouse.name}`, '#52d69a');

    if (!fromRemote && this.isOnlineMatch && rescuer.isPlayer && bubbledMouse.isRemoteHuman && bubbledMouse.remoteSid) {
      this.cb.onLocalRescue?.({ targetSid: bubbledMouse.remoteSid });
    }
    return true;
  }

  _tryCastSkillQ(actor) {
    if (actor.skillQCd > 0) {
      if (actor.isPlayer) this.cb.onToast?.(`技能冷却中（${actor.skillQCd.toFixed(1)}s）`);
      return false;
    }
    if (actor.team === 'cat') {
      // 猫 Q：喵星嗅觉脉冲（孤身猫皇 1 挑多时冷却缩短至 8.5s 防空转，其余 13s）
      const aloneCat = this.getTeamCounts().cats <= 1;
      const baseCd = aloneCat ? 8.5 : ROLE_CONFIG.cat.sonarCd;
      const cdMul = actor.activeDrinkId === 'shield_gold' ? 0.5 : 1.0;
      actor.skillQCd = baseCd * cdMul;
      actor.sonarTimer = ROLE_CONFIG.cat.sonarDur;
      let nearest = null;
      let bestD = Infinity;
      for (const a of this.getAllActors()) {
        if (a.team !== 'mouse' || a.state !== 'free') continue;
        const d = Math.hypot(a.position.x - actor.position.x, a.position.z - actor.position.z);
        if (d < bestD) { bestD = d; nearest = a; }
      }
      actor.sonarTargetPos = nearest ? nearest.position.clone() : null;
      this.world.spawnSonarRing(actor.position, 22, 0xff9d3b);
      if (actor.isPlayer) {
        this.audio.playSkill('sonar');
        this.cb.onToast?.(nearest ? `嗅探 · 最近目标 ${Math.round(bestD)}m` : '周围暂无目标');
        if (this.isOnlineMatch) this.cb.onLocalSkill?.({ kind: 'sonar', x: actor.position.x, y: actor.position.y, z: actor.position.z });
      }
    } else {
      // 鼠 Q：灵巧滑步闪避！
      actor.skillQCd = ROLE_CONFIG.mouse.evadeCd;
      actor.disguiseProp = null;
      if (actor.isPlayer) {
        this.fpsCtrl.applyDash(ROLE_CONFIG.mouse.dashSpeed, ROLE_CONFIG.mouse.dashDur, false);
        this.audio.playSkill('evade');
        this.cb.onToast?.('滑步闪避');
        if (this.isOnlineMatch) this.cb.onLocalSkill?.({ kind: 'evade', x: actor.position.x, y: actor.position.y, z: actor.position.z });
      }
      this.world.spawnBubblePopEffect(actor.position, 0x42e0a4);
    }
    return true;
  }

  _tryCastCatDash(actor) {
    if (actor.team !== 'cat' || actor.skillShiftCd > 0) return false;
    const cdMul = actor.activeDrinkId === 'shield_gold' ? 0.5 : 1.0;
    actor.skillShiftCd = ROLE_CONFIG.cat.dashCd * cdMul;
    if (actor.isPlayer) {
      this.fpsCtrl.applyDash(ROLE_CONFIG.cat.dashSpeed, ROLE_CONFIG.cat.dashDur, true);
      this.audio.playSkill('dash');
      this.cb.onToast?.('疾速冲刺');
      if (this.isOnlineMatch) this.cb.onLocalSkill?.({ kind: 'dash', x: actor.position.x, y: actor.position.y, z: actor.position.z });
    }
    this.world.spawnBubblePopEffect(actor.position, 0xff9d3b);
    return true;
  }

  _tryCastTaunt(actor) {
    if (actor.tauntCd > 0) return false;
    actor.tauntCd = ROLE_CONFIG.mouse.tauntCd;
    actor.tauntTimer = 2.8;
    const pool = actor.team === 'cat' ? TAUNT_LINES_CAT : TAUNT_LINES_MOUSE;
    actor.tauntText = pool[Math.floor(Math.random() * pool.length)];
    if (actor.team === 'mouse') {
      actor.disguiseProp = null;
      this.bots.reportSound(actor.position, 32, actor.id);
    }
    const dToP = Math.hypot(actor.position.x - this.player.position.x, actor.position.z - this.player.position.z);
    if (actor.isPlayer || dToP < 36) this.audio.playTaunt(actor.team === 'cat');
    if (actor.isPlayer) {
      this.cb.onToast?.(actor.tauntText);
      if (this.isOnlineMatch) this.cb.onLocalSkill?.({ kind: 'taunt', text: actor.tauntText, x: actor.position.x, y: actor.position.y, z: actor.position.z });
    }
    return true;
  }

  // ==================== 远端联机事件回调 ====================

  handleRemoteTag(ev) {
    if (!this.running || !ev) return;
    const actors = this.getAllActors();
    const cat = actors.find((a) => a.sid === ev.catSid || a.remoteSid === ev.catSid) || { name: ev.catName || '大猫', team: 'cat', position: new THREE.Vector3(), stats: { captures: 0 } };
    const mouse = ev.targetSid === this.mySid
      ? this.player
      : actors.find((a) => a.remoteSid === ev.targetSid || a.sid === ev.targetSid);
    if (mouse && mouse.state === 'free') {
      this._executeCatCapture(cat, mouse, true);
    }
  }

  handleRemoteRescue(ev) {
    if (!this.running || !ev) return;
    const actors = this.getAllActors();
    const rescuer = actors.find((a) => a.sid === ev.rescuerSid || a.remoteSid === ev.rescuerSid) || { name: ev.rescuerName || '队友', stats: { rescues: 0 } };
    const mouse = ev.targetSid === this.mySid
      ? this.player
      : actors.find((a) => a.remoteSid === ev.targetSid || a.sid === ev.targetSid);
    if (mouse && mouse.state === 'bubbled') {
      this._completeRescue(rescuer, mouse, true);
    }
  }

  handleRemoteDrink(ev) {
    if (!this.running || !ev) return;
    const actor = this.bots.bots.find((b) => b.remoteSid === ev.sid);
    if (ev.action === 'pick' && ev.stationId) {
      this.stationCooldowns[ev.stationId] = VENDING_RULES.machineCdSec;
      this.world.setVendingCooldownVisual(ev.stationId, true);
      if (actor) actor.pocketDrink = ev.drinkId || null;
    } else if (ev.action === 'use' && actor && ev.drinkId) {
      actor.pocketDrink = null;
      this._applyDrinkEffect(actor, ev.drinkId, ev);
    }
  }

  handleRemoteSkill(ev) {
    if (!this.running || !ev) return;
    const actor = this.bots.bots.find((b) => b.remoteSid === ev.sid);
    const pos = new THREE.Vector3(ev.x || 0, ev.y || 0.2, ev.z || 0);
    if (ev.kind === 'sonar') this.world.spawnSonarRing(pos, 22, 0xff9d3b);
    else if (ev.kind === 'dash') this.world.spawnBubblePopEffect(pos, 0xff9d3b);
    else if (ev.kind === 'evade') this.world.spawnBubblePopEffect(pos, 0x42e0a4);
    else if (ev.kind === 'taunt' && actor) {
      actor.tauntTimer = 2.8;
      actor.tauntText = ev.text || '来抓我呀~';
      const dToP = Math.hypot(pos.x - this.player.position.x, pos.z - this.player.position.z);
      if (dToP < 36) this.audio.playTaunt(actor.team === 'cat');
    }
  }

  // ==================== 主帧循环 ====================

  update(dt, elapsed) {
    if (!this.running) return;

    if (this.state.bannerTimer > 0 && this.state.phase !== 'ended') {
      this.state.bannerTimer = Math.max(0, this.state.bannerTimer - dt);
    }
    for (let i = this.eventFeed.length - 1; i >= 0; i--) {
      this.eventFeed[i].ttl -= dt;
      if (this.eventFeed[i].ttl <= 0) this.eventFeed.splice(i, 1);
    }

    // 1. 衰减每台宿舍贩卖机的单机补货冷却（玩家与 AI 独立，空投瓶仍全图共享争夺）
    for (const st of (this.world.vendingStations || [])) {
      const cur = this.stationCooldowns[st.id] || 0;
      if (cur > 0) {
        const next = Math.max(0, cur - dt);
        this.stationCooldowns[st.id] = next;
        if (next === 0) this.world.setVendingCooldownVisual(st.id, false);
      }
      const aiCur = this.aiStationCooldowns[st.id] || 0;
      if (aiCur > 0) this.aiStationCooldowns[st.id] = Math.max(0, aiCur - dt);
    }

    // 2. 更新所有角色计时器、饮料 Buff、泡泡倒计时、感染变猫倒计时
    const actors = this.getAllActors();
    for (const a of actors) {
      this._tickActorTimers(a, dt);
    }

    // 3. 同步本地玩家的物理参数到 FPS/TPS 控制器
    this._syncPlayerPhysicsParams();
    this.fpsCtrl.update(dt);
    this.player.yaw = this.fpsCtrl.yaw;
    this.player.crouching = this.fpsCtrl.crouching;
    this.player.moving = this.fpsCtrl.getHorizontalSpeed() > 0.35;

    // 鼠若处于校园伪装状态且主动移动，则解除伪装！
    if (this.player.disguiseProp && this.player.moving) {
      this.player.disguiseProp = null;
      this.cb.onToast?.('移动解除了校园伪装！');
    }

    // 统计玩家趣味行为指标（躲草丛、被近距追击、存活时间）
    this._updateFunStats(dt);

    // 4. 更新第一人称前景道具 & 第三人称本地玩家模型
    this.weapons.visible = this.fpsCtrl.viewMode === 'fps' && this.player.state === 'free';
    this.weapons.setRoleAndDrink(this.player.team, this.player.pocketDrink);
    this.weapons.update(dt, this.fpsCtrl);
    this.bots.syncLocalPlayerVisual(
      this.player,
      this.fpsCtrl.viewMode === 'tps' || this.player.state !== 'free',
      dt
    );

    // 5. 更新世界特效 & 定时金光饮料空投
    this.world.update(dt, elapsed);
    if (this.state.phase === 'live' || this.state.phase === 'finale') {
      this._updateVendingDrops(dt);
    }

    // 6. 检测玩家脚边交互（营救进度条 / 捡空投瓶 / 贩卖机刷卡提示）
    this._updatePlayerContextAndRescue(dt);

    // 7. 心跳压迫系统（鼠被猫逼近 < 19m）
    this._updateHeartbeat(dt);

    // 8. 回合阶段倒计时推进
    this._updatePhaseTimers(dt);

    // 9. 更新 AI（躲藏期猫在北街待命、鼠立刻四散藏身与踩点饮料机！）
    const vendingHotspot = this._getVendingHotspot();
    this.bots.update(dt, elapsed, {
      mapDef: this.mapDef,
      actors,
      matchState: this.state,
      stationCooldowns: this.aiStationCooldowns,
      vendingHotspot,
      onAiCatCapture: (catBot, target) => this._executeCatCapture(catBot, target, false),
      onAiMouseRescue: (mouseBot, bubbled) => this._completeRescue(mouseBot, bubbled, false),
      onAiSwipeVending: (bot, st) => {
        if ((this.aiStationCooldowns[st.id] || 0) > 0 || bot.personalVendingCd > 0) return false;
        const drinkId = NORMAL_DRINK_IDS[Math.floor(Math.random() * NORMAL_DRINK_IDS.length)];
        bot.pocketDrink = drinkId;
        bot.personalVendingCd = VENDING_RULES.personalCdSec;
        this.aiStationCooldowns[st.id] = VENDING_RULES.machineCdSec;
        return true;
      },
      onAiPickupDrink: (bot, dk) => this._pickupGroundDrink(bot, dk, false),
      onAiUseDrink: (bot) => this._tryUsePocketDrink(bot),
      onAiTaunt: (bot) => this._tryCastTaunt(bot),
    });
  }

  _tickActorTimers(a, dt) {
    if (a.pounceCd > 0) a.pounceCd = Math.max(0, a.pounceCd - dt);
    if (a.missStunTimer > 0) a.missStunTimer = Math.max(0, a.missStunTimer - dt);
    if (a.pounceSwingTimer > 0) a.pounceSwingTimer = Math.max(0, a.pounceSwingTimer - dt);
    if (a.skillQCd > 0) a.skillQCd = Math.max(0, a.skillQCd - dt);
    if (a.skillShiftCd > 0) a.skillShiftCd = Math.max(0, a.skillShiftCd - dt);
    if (a.tauntCd > 0) a.tauntCd = Math.max(0, a.tauntCd - dt);
    if (a.tauntTimer > 0) a.tauntTimer = Math.max(0, a.tauntTimer - dt);
    if (a.sonarTimer > 0) a.sonarTimer = Math.max(0, a.sonarTimer - dt);
    if (a.rescueBoostTimer > 0) a.rescueBoostTimer = Math.max(0, a.rescueBoostTimer - dt);
    if (a.personalVendingCd > 0) a.personalVendingCd = Math.max(0, a.personalVendingCd - dt);
    if (a.revealedTimer > 0) a.revealedTimer = Math.max(0, a.revealedTimer - dt);

    // 雷达可乐第 2 轮声呐
    if (a.radarPulseLeft > 0) {
      a.radarPulseTimer -= dt;
      if (a.radarPulseTimer <= 0) {
        a.radarPulseLeft--;
        this._triggerRadarScan(a, DRINK_CATALOG.radar.scanRadius);
      }
    }

    // 生效中饮料 Buff 倒计时
    if (a.activeDrinkTimer > 0) {
      a.activeDrinkTimer = Math.max(0, a.activeDrinkTimer - dt);
      if (a.activeDrinkTimer <= 0) {
        a.activeDrinkId = null;
        a.shieldActive = false;
        a.disguiseProp = null;
      }
    }

    // 经典模式：泡泡超时无人解救则出局
    if (this.state.phase !== 'ended' && a.state === 'bubbled') {
      a.bubbleTimer = Math.max(0, a.bubbleTimer - dt);
      if (a.bubbleTimer <= 0) {
        a.state = 'eliminated';
        this.world.spawnBubblePopEffect(a.position, 0xff6b82);
        this._pushFeed(`${a.name} 泡泡超时出局`, '#ff8a9b');
        if (a.isPlayer) {
          this._showBanner('已出局', '观战中', 2.8);
        }
        this._checkWinConditions();
      }
    }

    // 变猫狂欢模式：变身倒计时归零，正式长出猫耳加入猫阵营！
    if (this.state.phase !== 'ended' && a.state === 'transforming') {
      a.transformTimer = Math.max(0, a.transformTimer - dt);
      if (a.transformTimer <= 0) {
        a.team = 'cat';
        a.isAlphaCat = false;
        a.state = 'free';
        a.pounceCd = 0.5;
        a.skillQCd = 0;
        a.skillShiftCd = 0;
        this.world.spawnBubblePopEffect(a.position, 0xff9d3b);
        this._pushFeed(`${a.name} 加入猫方`, '#f0b25c');
        if (a.isPlayer) {
          this.fpsCtrl.bubbleLocked = false;
          this.weapons.setRoleAndDrink('cat', a.pocketDrink);
          this._showBanner('已加入猫方', '左键扑抓 · Q 嗅探', 2.8);
        }
        this._checkMouseKingTrigger();
        this._checkWinConditions();
      }
    }
  }

  _syncPlayerPhysicsParams() {
    const p = this.player;
    const roleCfg = ROLE_CONFIG[p.team] || ROLE_CONFIG.mouse;
    this.fpsCtrl.baseRunSpeed = roleCfg.baseSpeed * (p.isAlphaCat ? ROLE_CONFIG.cat.alphaSpeedMul : 1.0);
    this.fpsCtrl.baseWalkSpeed = roleCfg.walkSpeed;
    this.fpsCtrl.baseCrouchSpeed = roleCfg.crouchSpeed;
    this.fpsCtrl.baseJumpSpeed = roleCfg.jumpSpeed;
    this.fpsCtrl.catSprintHeld = p.team === 'cat';

    let spdMul = 1.0;
    let jmpMul = 1.0;
    let eyeScale = 1.0;
    let immuneSlow = false;

    if (p.rescueBoostTimer > 0) spdMul *= 1.24;
    if (p.team === 'mouse' && this.state.mouseKingActive) spdMul *= ROLE_CONFIG.mouse.mouseKingSpeedMul;

    const dk = p.activeDrinkId ? DRINK_CATALOG[p.activeDrinkId] : null;
    if (dk && p.activeDrinkTimer > 0) {
      if (dk.id === 'speed') {
        spdMul *= dk.speedMul;
        immuneSlow = true;
      } else if (dk.id === 'jump') {
        jmpMul *= dk.jumpMul;
        spdMul *= dk.speedMul;
      } else if (dk.id === 'size') {
        if (p.team === 'mouse') {
          spdMul *= dk.mouseSpeedMul;
          eyeScale = 0.62;
        } else {
          eyeScale = 1.16;
        }
      } else if (dk.id === 'shield_gold') {
        spdMul *= (p.team === 'cat' ? dk.catSpeedMul : dk.mouseSpeedMul);
      } else if (dk.id === 'disguise_rainbow' && p.team === 'cat') {
        spdMul *= dk.catSpeedMul;
        immuneSlow = true;
      }
    }

    this.fpsCtrl.speedMul = spdMul;
    this.fpsCtrl.jumpMul = jmpMul;
    this.fpsCtrl.eyeScale = eyeScale;
    this.fpsCtrl.immuneSlow = immuneSlow;
    this.fpsCtrl.actorTeam = p.team;
    this.fpsCtrl.setTargetFov(spdMul > 1.22 ? 83 : (spdMul > 1.10 ? 79 : 75));
  }

  _updateFunStats(dt) {
    if (this.state.phase !== 'live' && this.state.phase !== 'finale') return;
    const actors = this.getAllActors();
    const cats = actors.filter((a) => a.team === 'cat' && a.state === 'free');
    for (const a of actors) {
      if (a.team !== 'mouse' || a.state !== 'free') continue;
      a.stats.survivedSec += dt;
      let minCat = Infinity;
      for (const c of cats) {
        const d = Math.hypot(a.position.x - c.position.x, a.position.z - c.position.z);
        if (d < minCat) minCat = d;
      }
      if (minCat < 12 && a.moving) a.stats.evadeChaseSec += dt;
      if (a.crouching || a.disguiseProp) a.stats.bushHideSec += dt;
    }
  }

  _updatePlayerContextAndRescue(dt) {
    const p = this.player;
    this.nearbyHint = null;
    if (p.state !== 'free' || this.state.phase === 'ended') return;

    if (this._drinkPickupCd > 0) this._drinkPickupCd = Math.max(0, this._drinkPickupCd - dt);

    // 1. 鼠靠近被泡泡困住的队友：长按 F（或左键）2.2s 解救！
    if (p.team === 'mouse' && this.mode === 'classic') {
      let bestBubbled = null;
      let bestD = ROLE_CONFIG.mouse.rescueRange;
      for (const a of this.bots.bots) {
        if (a.team !== 'mouse' || a.state !== 'bubbled') continue;
        const d = Math.hypot(a.position.x - p.position.x, a.position.z - p.position.z);
        if (d <= bestD && Math.abs(a.position.y - p.position.y) <= 1.6) {
          bestD = d;
          bestBubbled = a;
        }
      }
      if (bestBubbled) {
        const holding = this._interactHeld || this._pounceHeld;
        if (holding) {
          bestBubbled.rescueProgress = Math.min(CATMOUSE_MODES.classic.rescueSec, (bestBubbled.rescueProgress || 0) + dt);
          if (bestBubbled.rescueProgress >= CATMOUSE_MODES.classic.rescueSec) {
            this._completeRescue(p, bestBubbled, false);
            return;
          }
        } else {
          bestBubbled.rescueProgress = Math.max(0, (bestBubbled.rescueProgress || 0) - dt * 1.4);
        }
        this.nearbyHint = {
          kind: 'rescue',
          label: `按住 [F] 营救 ${bestBubbled.name}`,
          progress: (bestBubbled.rescueProgress || 0) / CATMOUSE_MODES.classic.rescueSec,
          targetActor: bestBubbled,
        };
        return;
      }
    }

    // 2. 靠近地上金光空投饮料：口袋空着直接自动秒捡；口袋满着提示按 F 替换
    const nearDk = this._findNearestGroundDrink(p.position, VENDING_RULES.pickupDist);
    if (nearDk) {
      if (!p.pocketDrink && this._drinkPickupCd <= 0) {
        this._pickupGroundDrink(p, nearDk, false);
        return;
      }
      const spec = DRINK_CATALOG[nearDk.drinkId];
      this.nearbyHint = {
        kind: 'pickup',
        label: `[F] 换取 ${spec?.shortName || '特饮'}`,
        pickupId: nearDk.id,
      };
      return;
    }

    // 3. 靠近 6 台校园实景贩卖机：显示刷校园卡提示或补货冷却
    const nearSt = this._findNearestVendingStation(p.position, VENDING_RULES.interactDist);
    if (nearSt) {
      const mCd = this.stationCooldowns[nearSt.id] || 0;
      if (mCd > 0.1) {
        this.nearbyHint = { kind: 'vending_cd', label: `${nearSt.name} 补货中 (${Math.ceil(mCd)}s)`, stationId: nearSt.id };
      } else if (p.personalVendingCd > 0.1) {
        this.nearbyHint = { kind: 'vending_cd', label: `刷卡冷却 (${Math.ceil(p.personalVendingCd)}s)`, stationId: nearSt.id };
      } else {
        this.nearbyHint = { kind: 'vending', label: `[F] 刷卡取饮 · ${nearSt.name}`, stationId: nearSt.id };
      }
    }
  }

  _updateHeartbeat(dt) {
    if (this.player.team !== 'mouse' || this.player.state !== 'free' || this.state.phase === 'hide' || this.state.phase === 'ended') {
      this.heartbeatIntensity = Math.max(0, this.heartbeatIntensity - dt * 2.5);
      return;
    }
    let minCatDist = Infinity;
    for (const a of this.bots.bots) {
      if (a.team !== 'cat' || a.state !== 'free') continue;
      const d = Math.hypot(a.position.x - this.player.position.x, a.position.z - this.player.position.z);
      if (d < minCatDist) minCatDist = d;
    }
    const maxR = ROLE_CONFIG.mouse.heartbeatRange;
    const target = minCatDist < maxR ? Math.pow(1 - minCatDist / maxR, 1.35) : 0;
    this.heartbeatIntensity += (target - this.heartbeatIntensity) * (1 - Math.exp(-8 * dt));
    if (this.heartbeatIntensity > 0.08) {
      const interval = 1.08 - this.heartbeatIntensity * 0.72; // 1.08s → 0.36s
      this._hbAcc += dt;
      if (this._hbAcc >= interval) {
        this._hbAcc = 0;
        this.audio.playHeartbeat(this.heartbeatIntensity);
      }
    } else {
      this._hbAcc = 0;
    }
  }

  _updatePhaseTimers(dt) {
    const cfg = CATMOUSE_MODES[this.mode];
    if (this.state.phase === 'ended') return;

    this.state.phaseTimer = Math.max(0, this.state.phaseTimer - dt);

    if (this.state.phase === 'hide') {
      if (this.state.phaseTimer <= 0) {
        this._enterLivePhase();
        if (this.isOnlineMatch && this.isOnlineHost) {
          this.cb.onHostMatchSync?.(this.getHostSyncSnapshot(false));
        }
      }
      return;
    }

    if (this.state.phase === 'live' || this.state.phase === 'finale') {
      this.state.elapsedLiveSec += dt;
      if (this.state.phase === 'live' && this.state.phaseTimer <= cfg.finaleSec) {
        this._enterFinalePhase();
      }
      // 最后 45s 下课铃声阶段：每 10s 给鼠脉冲一次铃铛位置闪点，杜绝挂机缩角
      if (this.state.phase === 'finale') {
        this.state.bellPulseCd -= dt;
        if (this.state.bellPulseCd <= 0) {
          this.state.bellPulseCd = 10.0;
          this.audio.playVendingTick();
          for (const a of this.getAllActors()) {
            if (a.team === 'mouse' && a.state === 'free') {
              a.revealedTimer = Math.max(a.revealedTimer || 0, 2.2);
            }
          }
          this._pushFeed('铃铛脉冲 · 鼠方位置短暂暴露', '#e6c268');
        }
      }
      if (this.state.phaseTimer <= 0) {
        this._finishMatch('mouse', '时间到，鼠方成功坚持到终场');
      }
    }
  }

  _enterLivePhase() {
    const cfg = CATMOUSE_MODES[this.mode];
    this.state.phase = 'live';
    this.state.phaseTimer = cfg.roundSec;
    this.world.setBuyBarriersActive(false);
    this.audio.playSkill('dash');
    this._showBanner(
      this.player.team === 'cat' ? '围栏解除 · 开始追捕' : '围栏解除 · 猫方出动',
      '',
      2.4
    );
    this._pushFeed('围栏解除，猫方出动', '#f0b25c');
  }

  _enterFinalePhase() {
    if (this.state.finaleTriggered) return;
    this.state.finaleTriggered = true;
    this.state.phase = 'finale';
    this.state.bellPulseCd = 4.0;
    this.audio.playSchoolBell();
    this._showBanner('最后决胜', '每 10s 铃铛定位 · 空投加速', 3.0);
    this._pushFeed('进入最后决胜阶段', '#e6c268');
  }

  _checkMouseKingTrigger() {
    if (this.mode !== 'infection' || this.state.mouseKingActive) return;
    const counts = this.getTeamCounts();
    const thresh = CATMOUSE_MODES.infection.lastMiceThreshold[this.matchSize] || 1;
    if (counts.freeMice > 0 && counts.freeMice <= thresh) {
      this.state.mouseKingActive = true;
      this.audio.playSchoolBell();
      this._pushFeed(`鼠王时刻 · 剩余 ${counts.freeMice} 名鼠方`, '#6be0ff');
      if (this.player.team === 'mouse' && this.player.state === 'free') {
        this._showBanner('鼠王时刻', '移速 +12% · 饮料时长 +25%', 3.0);
      }
    }
  }

  _checkWinConditions() {
    if (this.state.phase === 'ended') return;
    const c = this.getTeamCounts();
    if (c.freeMice === 0) {
      if (this.mode === 'infection') {
        if (c.bubbledMice === 0) {
          this._finishMatch('cat', '全部鼠方已转化');
        }
      } else {
        this._finishMatch('cat', '全部鼠方已被捕获');
      }
    }
  }

  _finishMatch(winnerTeam, reason) {
    if (this.state.phase === 'ended') return;
    this.state.phase = 'ended';
    this.state.winnerTeam = winnerTeam;
    this.state.winReason = reason;
    this.fpsCtrl.frozen = true;
    this.state.mvpAwards = this._computeMvpAwards();
    const playerWon = winnerTeam === this.player.team;
    this.audio.playRoundResult(playerWon);
    this._showBanner(
      winnerTeam === 'cat' ? '猫方获胜' : '鼠方获胜',
      reason,
      999
    );
  }

  _computeMvpAwards() {
    const actors = this.getAllActors();
    const awards = [];
    const pickBest = (list, scoreFn) => {
      let best = null, bestV = 0;
      for (const a of list) {
        const v = scoreFn(a);
        if (v > bestV) { bestV = v; best = a; }
      }
      return best ? { actor: best, value: bestV } : null;
    };

    const topCat = pickBest(actors, (a) => a.stats.captures);
    if (topCat) awards.push({ icon: '', title: '最佳捕手', name: topCat.actor.name, detail: `捕获 ${topCat.value} 次`, accent: '#f0b25c' });

    const topRunner = pickBest(actors, (a) => Math.round(a.stats.evadeChaseSec + a.stats.dodgeCount * 4));
    if (topRunner && topRunner.value >= 2) awards.push({ icon: '', title: '遛猫高手', name: topRunner.actor.name, detail: `周旋 ${Math.round(topRunner.actor.stats.evadeChaseSec)}s`, accent: '#52c8f2' });

    const topDrinker = pickBest(actors, (a) => a.stats.drinks);
    if (topDrinker) awards.push({ icon: '', title: '特饮达人', name: topDrinker.actor.name, detail: `饮用 ${topDrinker.value} 瓶`, accent: '#e6c268' });

    const topMedic = pickBest(actors, (a) => a.stats.rescues);
    if (topMedic) awards.push({ icon: '', title: '最佳救援', name: topMedic.actor.name, detail: `营救 ${topMedic.value} 次`, accent: '#52d69a' });

    const topBush = pickBest(actors, (a) => Math.round(a.stats.bushHideSec));
    if (topBush && topBush.value >= 8) awards.push({ icon: '', title: '隐蔽大师', name: topBush.actor.name, detail: `隐蔽 ${topBush.value}s`, accent: '#8ad49c' });

    return awards.slice(0, 4);
  }

  // ==================== 贩卖机查询与定时金光空投 ====================

  _findNearestVendingStation(pos, maxDist) {
    let best = null, bestD = maxDist;
    for (const st of (this.world.vendingStations || [])) {
      const d = Math.hypot(pos.x - st.x, pos.z - st.z);
      if (d <= bestD && Math.abs(pos.y - st.y) <= 2.2) {
        bestD = d;
        best = st;
      }
    }
    return best;
  }

  _findNearestGroundDrink(pos, maxDist) {
    let best = null, bestD = maxDist;
    for (const dk of (this.world.drinkPickups || [])) {
      const d = Math.hypot(pos.x - dk.x, pos.z - dk.z);
      if (d <= bestD && Math.abs(pos.y - dk.y) <= 1.8) {
        bestD = d;
        best = dk;
      }
    }
    return best;
  }

  _resetVendingCycle(initialIdleSec = 10.0) {
    this.state.vendingPhase = 'idle';
    this.state.vendingDropTimer = initialIdleSec;
    this.state.vendingTargetId = null;
    this.state.vendingTargetName = '';
    this.state.vendingTargetPos = null;
    this.state.vendingLastStationId = null;
    this.state.vendingLastStationName = '';
    this.state.vendingLastStationPos = null;
    this.state.vendingBeepSec = 0;
    this.world.setVendingWarning(null);
  }

  _announceRandomVendingDrop(countdownSec = 8.0) {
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
    this._pushFeed(`${chosen.name} ${Math.ceil(countdownSec)}s 后空投`, '#e6c268');
  }

  _updateVendingDrops(dt) {
    this.state.vendingDropTimer = Math.max(0, this.state.vendingDropTimer - dt);
    const isFinale = this.state.phase === 'finale';
    if (!this.isOnlineMatch || this.isOnlineHost) {
      if (this.state.vendingPhase === 'idle') {
        if (this.state.vendingDropTimer <= 0) {
          this._announceRandomVendingDrop(isFinale ? VENDING_RULES.finaleWarnSec : VENDING_RULES.airdropWarnSec);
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
          if (targetId) {
            this.stationCooldowns[targetId] = 0;
            this.world.setVendingCooldownVisual(targetId, false);
          }
          this.state.vendingPhase = 'idle';
          this.state.vendingDropTimer = isFinale ? VENDING_RULES.finaleIdleSec : VENDING_RULES.airdropIdleSec;
          this.state.vendingTargetId = null;
          this.state.vendingTargetName = '';
          this.state.vendingTargetPos = null;
          this.state.vendingLastStationId = targetId;
          this.state.vendingLastStationName = targetName;
          this.state.vendingLastStationPos = targetPos;
          if (spawned > 0) {
            this.audio.playVendingDrop();
            this._pushFeed(`${targetName} 空投已到达`, '#e6c268');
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
  }

  _getVendingHotspot() {
    if (this.state.vendingPhase === 'countdown' && this.state.vendingTargetPos) {
      return { id: this.state.vendingTargetId, x: this.state.vendingTargetPos.x, z: this.state.vendingTargetPos.z, urgent: true };
    }
    if (this.state.vendingLastStationId && this.state.vendingLastStationPos && this.world.getStationDrinkCount(this.state.vendingLastStationId) > 0) {
      return { id: this.state.vendingLastStationId, x: this.state.vendingLastStationPos.x, z: this.state.vendingLastStationPos.z, urgent: false };
    }
    return null;
  }

  // 兼容空接口
  canBuyNow() { return false; }
  handleRemoteFire() {}
  handleRemoteHit() {}
  handleHitAck() {}
  handleAuthoritativeVitals() {}
  handleAuthoritativeSnap() {}
  handleRemoteKill() {}
}
