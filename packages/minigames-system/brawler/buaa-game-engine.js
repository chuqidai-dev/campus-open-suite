/**
 * 北航热血大运动会 · 60Hz 固定步长游戏主引擎控制器
 * - 支持单项北航赛事快开 & 四项全能杯赛
 * - 支持键盘 + 手机横屏左摇杆/右侧扇形触控按钮统一输入管线
 * - 支持浏览器 rAF 与 Node 无头回归测试（stepFixedFrame()）
*/
import {
  CPU_RIVAL_POOL,
  SPECIAL_SKILLS,
  computeDerivedStats,
  createDefaultProfile,
  getSkillCooldownFrames,
  isSpecialAllowedInEvent,
  loadBuaaProfile,
  loadBuaaRecords,
  normalizeStats,
  saveBuaaProfile,
  saveBuaaRecords,
} from './buaa-pvp-config.js';
import { buildEventRuntime, handleBallBreakHit, stepEventRules } from './buaa-events.js';
import { createEmptyInput, markFighterEliminated, stepFighterPhysics, stepWeaponsPhysics } from './buaa-physics.js';
import { resolveCombatCollisions, evaluateSpecialCondition, SPECIAL_CHARGE_FRAMES } from './buaa-combat.js';
import { updateFighterAI } from './buaa-ai.js';
import { BuaaNesAudio } from './buaa-audio.js';
import { BuaaNekketsuRenderer2D } from './buaa-renderer-2d.js';
import {
  createHitstopState,
  resolveFighterBodyPhysics,
  stepHitstop,
  stepParticles,
} from './nekketsu-physics-core.js';

const FIXED_DT = 1000 / 60;

export class BuaaNekketsuGame {
  constructor(canvas, opts = {}) {
    this.canvas = canvas || null;
    this.renderer = canvas ? new BuaaNekketsuRenderer2D(canvas) : null;
    this.audio = opts.audio || new BuaaNesAudio();
    this.onScreenChange = opts.onScreenChange || null;
    this.onMatchComplete = opts.onMatchComplete || null;
    this.isGuest = Boolean(opts.isGuest);
    this.storageSuffix = String(opts.storageSuffix || '');

    this.profile = this.isGuest
      ? createDefaultProfile(opts.initialNickname || '访客')
      : loadBuaaProfile(opts.initialNickname || '北航健儿', this.storageSuffix);
    this.records = this.isGuest
      ? { matches: 0, wins: 0, cupWins: 0, totalKos: 0, bestCupScore: 0 }
      : loadBuaaRecords(this.storageSuffix);
    this.campusOutfit = opts.initialOutfit || {
      hairStyle: 'short',
      hairColor: '#261e1b',
      shirtColor: '#2d68c4',
      pantsColor: '#2c3648',
      shoeColor: '#243045',
      backpack: true,
    };

    this.screen = 'lobby'; // 'lobby' | 'event_intro' | 'playing' | 'event_result' | 'cup_result'
    this.active = false;
    this.paused = false;
    this.isCupMode = false;
    this.currentEventId = 0;
    this.frame = 0;
    this.teamScores = [0, 0, 0, 0];
    this.eventStartScores = [0, 0, 0, 0];
    this.resultEnterFrame = 0;
    this.ev = null;
    this.fighters = [];
    this.weapons = [];
    this.hitSparks = [];
    this.floatingTexts = [];
    this.particles = [];
    this.hitstop = createHitstopState();
    this.rivals = [];
    this.resultRecorded = false;

    // 键盘与触控状态（含顿帧期间防吞键边沿锁存）
    this.keysDown = new Set();
    this.virtualKeys = new Set();
    this.virtualDash = false;
    this.prevHeld = { left: false, right: false, punch: false, kick: false, kickOnly: false, pickup: false, jump: false, special: false };
    this._latchedPressed = { left: false, right: false, punch: false, kick: false, kickOnly: false, pickup: false, jump: false, special: false };

    this._rafId = null;
    this._lastTime = 0;
    this._accum = 0;
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = () => {
      this.keysDown.clear();
      this.virtualKeys.clear();
      this.virtualDash = false;
    };
    this._onVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) this._onBlur();
    };
    this._loop = this._tickLoop.bind(this);
  }

  syncCampusIdentity(nickname, outfit) {
    let changed = false;
    // 严格锁定使用校园大地图本体形象与穿搭，屏蔽旧缓存的第三方风格切换
    if (this.profile.appearanceMode !== 'buaa_hd') {
      this.profile.appearanceMode = 'buaa_hd';
      changed = true;
    }
    if (outfit) {
      this.campusOutfit = {
        ...this.campusOutfit,
        ...outfit,
        customHairColor: outfit.customHairColor || '',
        customShirtColor: outfit.customShirtColor || '',
        customPantsColor: outfit.customPantsColor || '',
      };
      if (typeof outfit.hdCharId === 'number' && outfit.hdCharId >= 0 && outfit.hdCharId < 14 && this.profile.hdCharId !== outfit.hdCharId) {
        this.profile.hdCharId = outfit.hdCharId;
        changed = true;
      }
    }
      if (typeof nickname === 'string') {
        const cleanNick = nickname.trim().slice(0, 8) || '访客';
        if (this.profile.nickname !== cleanNick) {
          this.profile.nickname = cleanNick;
          changed = true;
        }
      }
      if (changed) this.persistProfile();
    }

  persistProfile() {
    if (this.isGuest) return;
    saveBuaaProfile(this.profile, this.storageSuffix);
  }

  syncAuthState({ isGuest = false, storageSuffix = '', nickname = null, outfit = null } = {}) {
    const nextGuest = Boolean(isGuest);
    const nextSuffix = nextGuest ? '' : String(storageSuffix || '');
    const authChanged = nextGuest !== this.isGuest || nextSuffix !== this.storageSuffix;
    this.isGuest = nextGuest;
    this.storageSuffix = nextSuffix;
    if (authChanged) {
      this.profile = this.isGuest
        ? createDefaultProfile(nickname || '访客')
        : loadBuaaProfile(nickname || '北航健儿', this.storageSuffix);
      this.records = this.isGuest
        ? { matches: 0, wins: 0, cupWins: 0, totalKos: 0, bestCupScore: 0 }
        : loadBuaaRecords(this.storageSuffix);
    }
    this.syncCampusIdentity(nickname, outfit);
  }

  setProfile(nextProfile) {
    this.profile = nextProfile;
    this.persistProfile();
  }

  getActivePreset() {
    if (this.profile.activeSlotType === 'custom' && Array.isArray(this.profile.customPresets)) {
      return this.profile.customPresets[this.profile.activeCustomIndex] || this.profile.customPresets[0] || this.profile.presets[0];
    }
    return this.profile.presets[this.profile.activePresetIndex] || this.profile.presets[0];
  }

  getPlayer1Outfit() {
    return {
      ...this.campusOutfit,
      nekketsuHair: this.profile.nekketsuHair || 'spiky',
      headbandColor: '#ffcf54',
    };
  }

  setActive(flag) {
    this.active = !!flag;
    if (this.active) {
      if (typeof window !== 'undefined') {
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
      }
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this._onVisibility);
      }
      this._lastTime = typeof performance !== 'undefined' ? performance.now() : 0;
      this._accum = 0;
      if (this._rafId === null && typeof requestAnimationFrame !== 'undefined') {
        this._rafId = requestAnimationFrame(this._loop);
      }
    } else {
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this._onVisibility);
      }
      if (this._rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      this.keysDown.clear();
      this.virtualKeys.clear();
      this.virtualDash = false;
      this.audio.stopBgm();
    }
  }

  setPaused(flag) {
    this.paused = !!flag;
    if (this.paused) {
      this.keysDown.clear();
      this.virtualKeys.clear();
      this.virtualDash = false;
    }
  }

  setVirtualKey(action, pressed) {
    if (pressed) this.virtualKeys.add(action);
    else this.virtualKeys.delete(action);
  }

  setVirtualDash(active) {
    this.virtualDash = !!active;
  }

  openLobby() {
    this.paused = false;
    this.keysDown.clear();
    this.virtualKeys.clear();
    this.virtualDash = false;
    this.hitstop = createHitstopState();
    this.screen = 'lobby';
    this.audio.stopBgm();
    this._notifyScreen();
  }

  startQuickMatch(eventId, invitedMembers = null) {
    this.audio.unlock();
    this.isCupMode = false;
    this.teamScores = [0, 0, 0, 0];
    this.rivals = this._pickThreeRivals(invitedMembers);
    this._setupEvent(eventId);
  }

  startCup(invitedMembers = null) {
    this.audio.unlock();
    this.isCupMode = true;
    this.teamScores = [0, 0, 0, 0];
    this.rivals = this._pickThreeRivals(invitedMembers);
    this._setupEvent(0);
  }

  tapCanvasConfirm() {
    if (this.screen === 'event_intro') {
      this.audio.unlock();
      this.audio.sfxConfirm();
      this.screen = 'playing';
      this.audio.startBgm(this.currentEventId);
      this._notifyScreen();
    } else if (this.screen === 'event_result') {
      // 防误触保护：刚进结算画面前 48 帧（0.8秒）内屏蔽冲线/连打余键，防止玩家还没看清名次就被跳过
      if (this.frame - (this.resultEnterFrame || 0) < 48) return;
      this.audio.sfxConfirm();
      if (this.isCupMode && this.currentEventId < 3) {
        this._setupEvent(this.currentEventId + 1);
      } else if (this.isCupMode && this.currentEventId >= 3) {
        this.screen = 'cup_result';
        this.resultEnterFrame = this.frame;
        const cupRank = this._getPlayerRank();
        this.audio.sfxResultFanfare?.(cupRank);
        this._recordCupResult();
        this._notifyScreen();
      } else {
        this.openLobby();
      }
    } else if (this.screen === 'cup_result') {
      if (this.frame - (this.resultEnterFrame || 0) < 48) return;
      this.audio.sfxConfirm();
      this.openLobby();
    }
  }

  _pickThreeRivals(invitedMembers = null) {
    const usedNames = new Set([this.profile.nickname]);
    const invitedList = Array.isArray(invitedMembers) ? invitedMembers.slice(0, 3) : [];
    for (const m of invitedList) {
      if (m && m.name) usedNames.add(m.name);
    }
    const pool = CPU_RIVAL_POOL.filter((r) => !usedNames.has(r.name));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let poolCursor = 0;
    const out = [];
    for (let s = 0; s < 3; s++) {
      const inv = invitedList[s];
      if (inv && inv.name) {
        const baseFallback = CPU_RIVAL_POOL[s % CPU_RIVAL_POOL.length];
        out.push({
          id: 100 + s,
          name: String(inv.name).slice(0, 8),
          college: inv.college || '受邀伙伴',
          hdCharId: typeof inv.hdCharId === 'number' ? inv.hdCharId : undefined,
          classicCharId: inv.classicCharId ?? baseFallback.classicCharId,
          stats: inv.stats ? normalizeStats(inv.stats) : { ...baseFallback.stats },
          skillId: inv.skillId && inv.skillId in SPECIAL_SKILLS ? inv.skillId : baseFallback.skillId,
          outfit: inv.outfit ? { ...baseFallback.outfit, ...inv.outfit } : { ...baseFallback.outfit },
          ai: inv.ai ? { ...inv.ai } : { ...baseFallback.ai },
        });
      } else {
        out.push(pool[poolCursor++] || CPU_RIVAL_POOL[s]);
      }
    }
    return out;
  }

  _setupEvent(eventId) {
    this.paused = false;
    this.keysDown.clear();
    this.virtualKeys.clear();
    this.virtualDash = false;
    this.currentEventId = eventId;
    this.eventStartScores = [...this.teamScores];
    const { runtime, initialWeapons } = buildEventRuntime(eventId);
    this.ev = runtime;
    if (this.renderer) this.ev.viewWidth = this.renderer.updateCanvasSize();
    this.weapons = initialWeapons;
    this.hitSparks = [];
    this.floatingTexts = [];
    this.particles = [];
    this.hitstop = createHitstopState();
    this.resultRecorded = false;
    this.fighters = this._spawnFighters(eventId);
    // 还原原版 FC《热血进行曲》：选定项目点开始后直切无遮挡起跑线并奏响 BGM + 发令倒计时，零冗余赛前文字弹窗
    this.screen = 'playing';
    this.audio.startBgm(this.currentEventId);
    this._notifyScreen();
    if (this.renderer) {
      this.ev.viewWidth = this.renderer.updateCanvasSize();
      if (eventId === 0 || eventId === 1) {
        this.ev.cameraX = Math.max(0, 170 - Math.round(this.ev.viewWidth * 0.31));
      } else {
        this.ev.cameraX = -Math.floor((this.ev.viewWidth - 256) / 2);
      }
    }
  }

  _spawnFighters(eventId) {
    const preset = this.getActivePreset();
    const p1Stats = normalizeStats(preset.stats);
    const p1Skill = preset.skillId in SPECIAL_SKILLS ? preset.skillId : 'dragon_feet';
    const p1Outfit = this.getPlayer1Outfit();
    const p1HdId = ((Number(this.profile.hdCharId) || 0) % 14 + 14) % 14;
    const hdRivalOrder = [1, 3, 5, 6, 4, 7, 10, 2, 11, 8, 12, 9, 13, 0].filter((id) => id !== p1HdId);

    const specs = [
      {
        slot: 0,
        teamId: 0,
        isHuman: true,
        displayName: this.profile.nickname || '北航健儿',
        stats: p1Stats,
        skillId: p1Skill,
        outfit: p1Outfit,
        skinMode: 'buaa_hd',
        hdCharId: p1HdId,
        aiWeights: { lowHpWeight: 8, attackWeight: 10, chaseWeight: 10, weaponWeight: 8, throwWeight: 8, fleeWeight: 5, targetStrong: 10 },
      },
      ...this.rivals.map((r, idx) => ({
        slot: idx + 1,
        teamId: idx + 1,
        isHuman: false,
        displayName: r.name,
        stats: normalizeStats(r.stats),
        skillId: r.skillId,
        outfit: { ...r.outfit },
        skinMode: 'buaa_hd',
        hdCharId: typeof r.hdCharId === 'number' ? r.hdCharId : hdRivalOrder[idx % hdRivalOrder.length],
        aiWeights: { ...r.ai },
      })),
    ];

    const spawns =
      eventId === 2
        ? [
            { x: 64,  y: 176, z: 0, facing: 1 },
            { x: 92,  y: 184, z: 0, facing: 1 },
            { x: 164, y: 184, z: 0, facing: -1 },
            { x: 192, y: 176, z: 0, facing: -1 },
          ]
        : eventId === 3
          ? [
              { x: 68,  y: 150, z: 22, facing: 1 },
              { x: 188, y: 150, z: 22, facing: -1 },
              { x: 68,  y: 166, z: 22, facing: 1 },
              { x: 188, y: 166, z: 22, facing: -1 },
            ]
          : (() => {
              const r0 = this.ev?.rooms?.[0];
              const sx = r0?.spawn?.x ?? 170;
              const sz = r0?.spawn?.z ?? 0;
              return [
                { x: sx,      y: 146, z: sz, facing: 1 },
                { x: sx - 6,  y: 160, z: sz, facing: 1 },
                { x: sx - 12, y: 174, z: sz, facing: 1 },
                { x: sx - 18, y: 186, z: sz, facing: 1 },
              ];
            })();

    return specs.map((sp, i) => {
      const derived = computeDerivedStats(sp.stats);
      const pos = spawns[i];
      const maxCd = getSkillCooldownFrames(sp.skillId, sp.stats);
      return {
        slot: sp.slot,
        teamId: sp.teamId,
        isHuman: sp.isHuman,
        displayName: sp.displayName,
        pvpStats: sp.stats,
        pvpSkillId: sp.skillId,
        outfit: sp.outfit,
        skinMode: sp.skinMode || 'buaa_hd',
        hdCharId: sp.hdCharId ?? 0,
        classicCharId: sp.classicCharId || 0,
        tkCharId: sp.tkCharId ?? 0,
        aiWeights: sp.aiWeights,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        roomIdx: 0,
        roomExited: false,
        roomExitOrder: 0,
        uTurnPassed: false,
        roomEntryDelay: 0,
        offscreenPullCd: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        facing: pos.facing,
        hp: derived.maxHp,
        maxHp: derived.maxHp,
        state: 'idle',
        stateTimer: 0,
        animTimer: i * 11,
        invulnTimer: 0,
        stunTimer: 0,
        downTimer: 0,
        isDashing: false,
        lastTapDir: 0,
        tapTimer: 0,
        skidTimer: 0,
        jumpBufferTimer: 0,
        coyoteTimer: 0,
        landSquashTimer: 0,
        shudderTimer: 0,
        hitFlashTimer: 0,
        hitSquashTimer: 0,
        comboStep: 0,
        comboWindowTimer: 0,
        attackMaxTimer: 14,
        emoteKind: null,
        emoteTimer: 0,
        emoteMaxTimer: 0,
        exprOverride: null,
        exprTimer: 0,
        heldWeaponId: null,
        heldFighterSlot: null,
        carryingSlot: null,
        carriedBySlot: null,
        climbingPole: -1,
        climbingLadder: -1,
        activeMoveId: 0,
        activeSpecialLabel: '',
        hitConfirmed: false,
        attackCooldownFrames: 0,
        specialCdFrames: 0,
        specialMaxCdFrames: maxCd,
        specialFailHintCd: 0,
        landingWindowTimer: 0,
        chargeFrames: 0,
        superArmorTimer: 0,
        afterimageTimer: 0,
        speedBuffTimer: 0,
        powerBonus: 0,
        finished: false,
        finishOrder: 0,
        eliminated: false,
        koCount: 0,
        aiTargetSlot: -1,
        aiDecisionTimer: 10 + i * 8,
      };
    });
  }

  _pollHeldEdges() {
    const k = this.keysDown;
    const v = this.virtualKeys;
    const cur = {
      left: k.has('KeyA') || k.has('ArrowLeft') || v.has('left'),
      right: k.has('KeyD') || k.has('ArrowRight') || v.has('right'),
      up: k.has('KeyW') || k.has('ArrowUp') || v.has('up'),
      down: k.has('KeyS') || k.has('ArrowDown') || v.has('down'),
      punch: k.has('KeyJ') || k.has('KeyZ') || v.has('punch'),
      kick: k.has('KeyK') || k.has('KeyX') || v.has('kick'),
      kickOnly: v.has('kick_only'),
      pickup: k.has('KeyE') || k.has('KeyH') || v.has('pickup'),
      jump: k.has('Space') || k.has('KeyL') || k.has('KeyC') || v.has('jump'),
      special: k.has('KeyU') || k.has('KeyV') || k.has('ShiftLeft') || k.has('ShiftRight') || v.has('special'),
      guard: k.has('KeyI') || k.has('KeyO') || v.has('guard'),
    };
    for (const key of ['left', 'right', 'punch', 'kick', 'kickOnly', 'pickup', 'jump', 'special']) {
      if (cur[key] && !this.prevHeld[key]) {
        this._latchedPressed[key] = true;
      }
      this.prevHeld[key] = cur[key];
    }
    return cur;
  }

  _readHumanInput() {
    const cur = this._pollHeldEdges();
    const inp = createEmptyInput();
    inp.left = cur.left;
    inp.right = cur.right;
    inp.up = cur.up;
    inp.down = cur.down;
    inp.punch = cur.punch;
    inp.kick = cur.kick;
    inp.kickOnly = cur.kickOnly;
    inp.pickup = cur.pickup;
    inp.jump = cur.jump;
    inp.special = cur.special;
    inp.guard = cur.guard;
    inp.leftPressed = this._latchedPressed.left;
    inp.rightPressed = this._latchedPressed.right;
    inp.punchPressed = this._latchedPressed.punch;
    inp.kickPressed = this._latchedPressed.kick;
    inp.kickOnlyPressed = this._latchedPressed.kickOnly;
    inp.pickupPressed = this._latchedPressed.pickup;
    inp.jumpPressed = this._latchedPressed.jump;
    inp.specialPressed = this._latchedPressed.special;

    for (const key of Object.keys(this._latchedPressed)) {
      this._latchedPressed[key] = false;
    }

    // 触控外圈自动进入冲刺（兼容平地、z=20 操场擂台与二楼高台）
    const p1 = this.fighters[0];
    if (this.virtualDash && p1 && (cur.left || cur.right) && (p1.state === 'idle' || p1.state === 'walk' || p1.state === 'dash')) {
      p1.isDashing = true;
    }
    return inp;
  }

  _addTeamScore(fighter, units) {
    this.teamScores[fighter.teamId] = Math.max(0, (this.teamScores[fighter.teamId] || 0) + Math.round(units * 5));
  }

  stepFixedFrame() {
    if (this.paused) return;
    this.frame++;
    if (this.screen !== 'playing' || !this.ev) return;

    // 顿帧冻结：重击/终结技/KO 瞬间暂停物理 3~9 帧，同时保留受击角色纯白单色定格（原版 FC 顿帧不提前扣完 hitFlashTimer）
    if (stepHitstop(this.hitstop)) {
      this._pollHeldEdges();
      for (const f of this.fighters) {
        if (f.shudderTimer > 0) f.shudderTimer--;
      }
      stepParticles(this.particles);
      return;
    }

    const onScoreDelta = (f, units) => this._addTeamScore(f, units);
    const onBallHit = (attacker) =>
      handleBallBreakHit(this.ev, attacker, this.fighters, this.floatingTexts, this.audio, onScoreDelta);

    for (const f of this.fighters) {
      const inp = f.isHuman
        ? this._readHumanInput()
        : updateFighterAI(f, this.ev, this.fighters, this.weapons, this.frame);
      stepFighterPhysics(
        f,
        inp,
        this.ev,
        this.fighters,
        this.weapons,
        this.floatingTexts,
        this.audio,
        onBallHit,
        this.particles,
        this.hitstop
      );
    }

    // 角色间物理交互：防重叠推挤 + 踩头二段弹跳 + 人体保龄球连锁撞飞（仅限当前留在房内可见的选手）
    const activeBodyFighters = this.fighters.filter((f) => !f.roomExited && !((f.roomEntryDelay || 0) > 0));
    resolveFighterBodyPhysics(activeBodyFighters, this.ev, this.particles, this.floatingTexts, this.audio, this.hitstop);
    for (const f of this.fighters) {
      if (f._pendingKoCreditBy !== null && f._pendingKoCreditBy !== undefined) {
        const ks = f._pendingKoCreditBy;
        f._pendingKoCreditBy = null;
        if (ks >= 0 && ks !== f.slot && this.fighters[ks]) {
          this.fighters[ks].koCount = (this.fighters[ks].koCount || 0) + 1;
          this.audio.sfxKO?.();
          onScoreDelta(this.fighters[ks], 4);
        }
      }
      if (f.hp <= 0 && !f.eliminated && f.state === 'ko') {
        markFighterEliminated(f, this.ev, this.floatingTexts, this.ev.eventId === 3 ? 'K.O. 淘汰!' : '体力耗尽·淘汰!', this.fighters, this.weapons);
      }
    }

    stepWeaponsPhysics(this.ev, this.fighters, this.weapons);

    resolveCombatCollisions({
      ev: this.ev,
      fighters: this.fighters,
      weapons: this.weapons,
      hitSparks: this.hitSparks,
      floatingTexts: this.floatingTexts,
      particles: this.particles,
      hitstop: this.hitstop,
      audio: this.audio,
      onScoreDelta,
    });

    stepEventRules(this.ev, this.fighters, this.weapons, this.floatingTexts, this.audio, onScoreDelta);

    // 武器持有不变量兜底：确保任何路径（落坑/陷阱/击倒/切房）淘汰的选手都不残留孤儿武器引用
    for (const f of this.fighters) {
      if (f.eliminated && f.heldWeaponId !== null) {
        const w = this.weapons.find((item) => item.id === f.heldWeaponId);
        if (w && w.heldBySlot === f.slot) {
          w.heldBySlot = null;
          w.thrownBySlot = null;
        }
        f.heldWeaponId = null;
      }
    }
    for (const w of this.weapons) {
      if (w.heldBySlot !== null) {
        const holder = this.fighters[w.heldBySlot];
        if (!holder || holder.eliminated || holder.heldWeaponId !== w.id) {
          w.heldBySlot = null;
          w.thrownBySlot = null;
        }
      }
    }

    stepParticles(this.particles);

    for (let i = this.hitSparks.length - 1; i >= 0; i--) {
      this.hitSparks[i].timer--;
      if (this.hitSparks[i].timer <= 0) this.hitSparks.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].timer--;
      if (this.floatingTexts[i].timer <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.ev.eventDone && this.ev.eventDoneTimer <= 0) {
      this.screen = 'event_result';
      this.resultEnterFrame = this.frame;
      this.audio.stopBgm();
      const myRank = this._getPlayerRank();
      this.audio.sfxResultFanfare?.(myRank);
      this._recordSingleEventResult();
      this._notifyScreen();
    }
  }

  _getSortedStandings() {
    return [...this.fighters].sort((a, b) => {
      const sa = this.teamScores[a.teamId] ?? 0;
      const sb = this.teamScores[b.teamId] ?? 0;
      if (sb !== sa) return sb - sa;
      const fa = a.finishOrder > 0 ? a.finishOrder : 99;
      const fb = b.finishOrder > 0 ? b.finishOrder : 99;
      if (fa !== fb) return fa - fb;
      if ((b.koCount || 0) !== (a.koCount || 0)) return (b.koCount || 0) - (a.koCount || 0);
      if ((b.hp || 0) !== (a.hp || 0)) return (b.hp || 0) - (a.hp || 0);
      return a.slot - b.slot;
    });
  }

  _getPlayerRank() {
    const ranked = this._getSortedStandings();
    const idx = ranked.findIndex((f) => f.isHuman);
    return idx >= 0 ? idx + 1 : 1;
  }

  _recordSingleEventResult() {
    if (this.resultRecorded) return;
    this.resultRecorded = true;
    const p1 = this.fighters[0];
    const p1Score = this.teamScores[0] || 0;
    const eventDelta = Math.max(0, p1Score - (this.eventStartScores?.[0] || 0));
    const rank = this._getPlayerRank();
    const won = rank === 1 && p1Score > 0;
    if (!this.isGuest) {
      this.records.matches++;
      if (won) this.records.wins++;
      this.records.totalKos += p1 ? p1.koCount : 0;
      saveBuaaRecords(this.records, this.storageSuffix);
    }
    if (this.onMatchComplete) {
      this.onMatchComplete({
        eventId: this.currentEventId,
        eventName: this.ev?.name || '',
        rank,
        won,
        score: p1Score,
        eventDelta,
        koCount: p1 ? p1.koCount : 0,
        isCupMode: this.isCupMode,
      });
    }
  }

  _recordCupResult() {
    if (this.isGuest) return;
    const p1Score = this.teamScores[0] || 0;
    const maxScore = Math.max(...this.teamScores);
    if (p1Score >= maxScore && p1Score > 0) this.records.cupWins++;
    if (p1Score > this.records.bestCupScore) this.records.bestCupScore = p1Score;
    saveBuaaRecords(this.records, this.storageSuffix);
  }

  getHudSnapshot() {
    const p1 = this.fighters[0];
    if (!p1) return null;
    const sk = SPECIAL_SKILLS[p1.pvpSkillId] || SPECIAL_SKILLS.dragon_feet;
    const spAllowed = isSpecialAllowedInEvent(this.ev);
    const cond = evaluateSpecialCondition(p1, this.ev, {
      left: this.prevHeld.left,
      right: this.prevHeld.right,
    });
    const ratio = p1.specialMaxCdFrames > 0 ? 1 - p1.specialCdFrames / p1.specialMaxCdFrames : 1;
    const cdSecNum = p1.specialCdFrames / 60;
    const cdDisplay = p1.specialCdFrames <= 0
      ? ''
      : (cdSecNum >= 1 ? String(Math.ceil(cdSecNum)) : cdSecNum.toFixed(1));
    return {
      screen: this.screen,
      eventId: this.ev?.eventId ?? this.currentEventId,
      eventName: this.ev?.name || '',
      skillId: sk.id,
      skillName: sk.shortName,
      skillColor: sk.color,
      specialAllowed: spAllowed,
      conditionMet: cond.conditionMet,
      conditionCue: cond.shortCue,
      conditionFull: sk.conditionFull,
      chargeRatio: Math.min(1, (p1.chargeFrames || 0) / SPECIAL_CHARGE_FRAMES),
      cdSec: p1.specialCdFrames > 0 ? cdSecNum.toFixed(1) : '',
      cdDisplay,
      cdRatio: Math.max(0, Math.min(1, ratio)),
      ready: spAllowed && p1.specialCdFrames === 0 && cond.conditionMet,
      cdReady: spAllowed && p1.specialCdFrames === 0,
      holdingItem: p1.heldWeaponId !== null || p1.heldFighterSlot !== null,
      isDashing: Boolean(p1.isDashing),
    };
  }

  _handleKeyDown(e) {
    if (!this.active || this.screen === 'lobby') return;
    if (e.code === 'Escape') return; // 留给弹窗关闭键处理
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (this.paused) return;
    if ((e.code === 'Space' || e.code === 'Enter') && (this.screen === 'event_intro' || this.screen === 'event_result' || this.screen === 'cup_result')) {
      this.tapCanvasConfirm();
      return;
    }
    this.keysDown.add(e.code);
  }

  _handleKeyUp(e) {
    this.keysDown.delete(e.code);
  }

  _notifyScreen() {
    if (this.onScreenChange) this.onScreenChange(this.screen, this.ev);
  }

  _tickLoop(now) {
    if (!this.active) return;
    const delta = Math.min(80, Math.max(0, now - this._lastTime));
    this._lastTime = now;
    this._accum += delta;

    while (this._accum >= FIXED_DT) {
      this.stepFixedFrame();
      this._accum -= FIXED_DT;
    }

    if (this.renderer && this.screen !== 'lobby') {
      this.renderer.render({
        screen: this.screen,
        ev: this.ev,
        fighters: this.fighters,
        weapons: this.weapons,
        hitSparks: this.hitSparks,
        floatingTexts: this.floatingTexts,
        particles: this.particles,
        hitstop: this.hitstop,
        teamScores: this.teamScores,
        eventStartScores: this.eventStartScores,
        resultEnterFrame: this.resultEnterFrame,
        isCupMode: this.isCupMode,
        frame: this.frame,
      });
    }

    this._rafId = requestAnimationFrame(this._loop);
  }
}
