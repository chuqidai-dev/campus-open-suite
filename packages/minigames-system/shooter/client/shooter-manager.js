import * as THREE from '../../../../vendor/three/build/three.module.js';
import { FullScreenQuad } from '../../../../vendor/three/examples/jsm/postprocessing/Pass.js';
import { CAMPUS_SHOOTER_PORTAL, SHOOTER_MAPS } from './shooter-maps.js';
import { ShooterWorld } from './shooter-world.js';
import { ShooterAudio } from './shooter-audio.js';
import { ShooterFPSController } from './shooter-fps-controller.js';
import { ShooterWeaponSystem } from './shooter-weapons.js';
import { ShooterAgentSystem } from './shooter-agents.js';
import { ShooterBotManager } from './shooter-ai.js';
import { ShooterMatchEngine } from './shooter-match.js';
import { ShooterNetClient } from './shooter-net.js';
import { ShooterUI } from './shooter-ui.js';

/**
 * 《猫鼠校园 · BUAA CAT & MOUSE》平行世界总控管理器
 * - 负责双入口联动（虚拟广场侧栏「猫鼠校园」快捷入口 + 校园南区环岛全息入口门）
 * - 负责平行世界进入/退出原子快照与零残留恢复
 * - 负责双视角（第一人称 ↔ 越肩第三人称，按 V 自由切换）、双模式（泡泡营救 + 变猫狂欢）、
 *   6 台实景饮料机属性特饮、多人联机房热替补 AI 与移动端横屏触控适配
 */

const CATMOUSE_MODE_ENABLED = true;

export class CampusShooterManager {
  constructor(opts) {
    this.campusScene = opts.campusScene;
    this.renderer = opts.renderer;
    this.pixelPass = opts.pixelPass;
    this.player = opts.player;
    this.allColliders = opts.allColliders || [];
    this.getGroundY = opts.getGroundY || (() => 0.08);
    this.isBlocked = opts.isBlocked || (() => false);
    this.getPlayerName = opts.getPlayerName || (() => '北航同学');
    this.getMe = opts.getMe || (() => null);
    this.setParallelWorldMode = opts.setParallelWorldMode || (() => {});
    this.clearCampusMovementKeys = opts.clearCampusMovementKeys || (() => {});
    this.showCampusBanner = opts.showCampusBanner || (() => {});
    this.getCampusHudNodes = opts.getCampusHudNodes || (() => []);
    this.onBeforeRenderFrame = opts.onBeforeRenderFrame || null;
    this.onWorldChanged = opts.onWorldChanged || null;

    this.mode = 'closed'; // 'closed' | 'lobby' | 'room' | 'playing'
    this.previewMapId = 'dorms_core';
    this.lobbyAngle = 0.65;
    this._elapsed = 0;
    this._netStateAcc = 0;
    this._netSyncAcc = 0;
    this._friendStatus = new Map();
    this._lastRoomMeta = null;

    this.lobbyCamera = new THREE.PerspectiveCamera(38, window.innerWidth / Math.max(1, window.innerHeight), 12.0, 1200);

    // 大厅/等待房双缓冲高清航拍展示器（零闪烁、1 DrawCall 满帧巡航）
    this._lobbyShowcase = {
      rtA: null,
      rtB: null,
      quad: null,
      mat: null,
      bufSize: new THREE.Vector2(1, 1),
      stateKey: '',
      shotIdx: 0,
      shotTime: 0,
      fade: 0,
      fadeActive: false,
      activeSlot: 0,
      nextCaptured: false,
      shots: [
        { angle: 1.57, radiusMul: 1.00, heightMul: 1.00, targetOff: [0, 0, 0], pan0: [-0.018, -0.008], pan1: [0.020, 0.010], zoom0: 1.045, zoom1: 1.115 },
        { angle: 0.48, radiusMul: 0.96, heightMul: 0.96, targetOff: [16, 0, 8], pan0: [0.018, -0.008], pan1: [-0.018, 0.010], zoom0: 1.050, zoom1: 1.120 },
        { angle: 2.58, radiusMul: 0.96, heightMul: 0.96, targetOff: [-14, 0, 6], pan0: [-0.016, 0.008], pan1: [0.018, -0.008], zoom0: 1.045, zoom1: 1.115 },
      ],
    };

    this._campusSnapshot = null;

    this.audio = new ShooterAudio();
    this.world = new ShooterWorld(this.campusScene, this.allColliders, this.getGroundY, this.isBlocked);
    this.fpsCtrl = new ShooterFPSController(this.renderer.domElement, this.world);
    this._shownLockFallbackToast = false;
    this._lastTouchPointerTs = 0;
    this._dragInput = {
      leftPending: false,
      leftStartX: 0,
      leftStartY: 0,
      leftMoved: false,
      leftFired: false,
      leftTimer: 0,
      rightPending: false,
      rightStartX: 0,
      rightStartY: 0,
      rightMoved: false,
    };

    this.fpsCtrl.onPointerLockChange = (locked) => {
      if (locked) {
        this._clearDragInputState();
        if (this.ui) this.ui.lockPromptDismissed = false;
      }
    };
    this.fpsCtrl.onPointerLockError = () => {
      if (this.mode === 'playing' && this.ui && !this.ui.isMobileTouchActive() && !this._shownLockFallbackToast) {
        this._shownLockFallbackToast = true;
        this.ui.showToast('当前环境禁用锁鼠，已切换按住拖拽转视角');
      }
    };

    this.weapons = new ShooterWeaponSystem();
    this.agents = new ShooterAgentSystem(this.world, this.audio);
    this.bots = new ShooterBotManager(this.world, this.audio);
    this.match = new ShooterMatchEngine({
      world: this.world,
      fpsCtrl: this.fpsCtrl,
      weapons: this.weapons,
      agents: this.agents,
      bots: this.bots,
      audio: this.audio,
      callbacks: {
        onToast: (msg) => this.ui?.showToast(msg),
        onLocalTag: (ev) => { if (this.net?.isInRoom()) this.net.sendTag(ev); },
        onLocalRescue: (ev) => { if (this.net?.isInRoom()) this.net.sendRescue(ev); },
        onLocalDrink: (ev) => { if (this.net?.isInRoom()) this.net.sendDrink(ev); },
        onLocalSkill: (ev) => { if (this.net?.isInRoom()) this.net.sendSkill(ev); },
        onHostMatchSync: (ev) => { if (this.net?.isInRoom() && this.net.isHost()) this.net.sendMatchSync(ev); },
      },
    });

    this.net = new ShooterNetClient({
      onConnChange: (connected) => {
        const me = this.getMe?.();
        this.ui?.setNetConnection(connected, this.net.name || me?.name || this.getPlayerName(), this.net.uid || me?.id || 0);
      },
      onWelcome: (m) => {
        this.ui?.setNetConnection(true, m.name, m.uid || 0);
        this.ui?.setRoomsList(m.rooms || []);
        if (this.ui) this.ui.mySid = m.sid || this.net.sid || 0;
        if (this.mode === 'playing' && this.match?.running && !this.net.isInRoom()) {
          const meta = this._lastRoomMeta || {};
          this.net.publishLiveRoom({
            title: meta.title || '',
            password: meta.password || '',
            mode: this.match.mode || 'classic',
            matchSize: this.match.matchSize || 6,
            difficulty: this.match.difficulty || 'veteran',
            team: this.match.player?.team || 'mouse',
          });
        } else if (this.mode === 'room' && !this.net.isInRoom()) {
          this.openLobby(this.previewMapId);
        }
      },
      onRoomsList: (list) => this.ui?.setRoomsList(list || []),
      onLobbyChatHistory: (list) => this.ui?.setLobbyChatHistory(list || []),
      onLobbyChat: (msg) => this.ui?.appendLobbyChatMessage(msg),
      onRoomJoined: (room) => {
        this.ui?.closePasswordModal?.();
        this._lastRoomMeta = { title: room.title || '', password: room.password || '' };
        this.ui?.setCurrentRoom(room, this.net.sid, this.net.uid);
        this.ui?.setChatHistory(room.chat || []);
        if (room.status === 'waiting') {
          this.mode = 'room';
          this.ui?.showRoomView(room, this.net.sid, this.net.uid);
        } else if (this.mode === 'playing' && room.status === 'playing' && this.match?.running) {
          this.match.syncRoomRoster(room, this.net.sid);
        }
      },
      onRoomState: (room, notice) => {
        this.ui?.setCurrentRoom(room, this.net.sid, this.net.uid);
        if (notice) this.ui?.showToast(notice);
        if (this.mode === 'playing') {
          if (room.status === 'waiting') {
            this.mode = 'room';
            this._clearDragInputState();
            this.match.running = false;
            this.match.setPrimaryActionHeld(false);
            this.match.setInteractHeld(false);
            this.fpsCtrl.detach();
            this.bots.clearBots();
            this.ui?.showRoomView(room, this.net.sid, this.net.uid);
          } else {
            this.match.syncRoomRoster(room, this.net.sid);
          }
        } else if (this.mode === 'room') {
          this.ui?.renderRoomView();
        }
      },
      onRoomLeft: () => {
        if (this.mode === 'room' || this.mode === 'playing') {
          this.openLobby(this.previewMapId);
        }
      },
      onMatchStart: (room, meta = {}) => {
        const hotJoin = typeof meta === 'boolean' ? meta : !!meta?.hotJoin;
        const autoCreated = Boolean(meta?.autoCreated);
        const isReplay = Boolean(meta?.isReplay);
        const mySlot = room.slots?.find((s) => s.isHuman && s.sid === this.net.sid);
        this.ui?.setCurrentRoom(room, this.net.sid, this.net.uid);
        this.ui?.setChatHistory(room.chat || []);
        this._startMatchInternal({
          mapId: room.mapId || 'dorms_core',
          mode: room.mode || 'classic',
          matchSize: room.matchSize || 6,
          difficulty: room.difficulty || 'veteran',
          playerTeam: mySlot?.team || 'mouse',
          playerSlotKey: mySlot?.slotKey || 'mouse_0',
          roomSlots: room.slots || null,
          isOnlineMatch: true,
          isOnlineHost: room.hostSid === this.net.sid,
          mySid: this.net.sid,
          fromUserGesture: true,
        });
        if (hotJoin) {
          if (meta?.phase && meta.phase !== 'hide') {
            this.match.applyHostMatchSync({ phase: meta.phase, phaseTimer: meta.phaseTimer });
          }
          this.ui?.showToast(`已加入「${room.title}」(${room.humanCount} 人)`);
        } else if (isReplay) {
          this.ui?.showToast('新一局已开始');
        } else if (autoCreated) {
          this.ui?.showToast('已开启公开对局');
        }
      },
      onChat: (msg) => {
        if (!msg) return;
        this.ui?.appendChatMessage(msg);
        if (this.mode === 'playing' && msg.kind === 'sys' && msg.text) {
          this.ui?.showToast(msg.text);
        }
      },
      onRemoteState: (m) => { if (this.mode === 'playing') this.bots.applyRemoteState(m); },
      onRemoteTag: (m) => { if (this.mode === 'playing') this.match.handleRemoteTag(m); },
      onRemoteRescue: (m) => { if (this.mode === 'playing') this.match.handleRemoteRescue(m); },
      onRemoteDrink: (m) => { if (this.mode === 'playing') this.match.handleRemoteDrink(m); },
      onRemoteSkill: (m) => { if (this.mode === 'playing') this.match.handleRemoteSkill(m); },
      onMatchSync: (m) => { if (this.mode === 'playing') this.match.applyHostMatchSync(m); },
      onError: (msg, raw) => {
        if (raw && (raw.code === 'PASSWORD_WRONG' || raw.code === 'PASSWORD_REQUIRED')) {
          this.ui?.showRoomPasswordError?.(raw.roomId || '', msg || '房间密码错误');
          return;
        }
        this.ui?.showToast(msg || '联机操作失败');
      },
    });

    this.ui = new ShooterUI({
      onStartMatch: (cfg) => this.startMatch(cfg),
      onReplayRoom: () => {
        if (this.net.isInRoom()) {
          this.net.replayMatch();
        } else {
          this.startMatch({
            mapId: 'dorms_core',
            mode: this.match.mode || 'classic',
            matchSize: this.match.matchSize || 6,
            difficulty: this.match.difficulty || 'veteran',
            preferTeam: this.match.preferTeam || 'random',
          });
        }
      },
      onRefreshRooms: () => this.net.requestRooms(),
      onCreateRoom: (cfg) => {
        if (!this.net.connected) {
          this.ui.showToast('当前未连接联机大厅，可直接使用「单人带 AI 立即开玩」');
          return;
        }
        this._lastRoomMeta = { title: cfg?.title || '', password: cfg?.password || '' };
        this.net.createRoom(cfg);
      },
      onJoinRoom: (roomId, password = '') => {
        if (!this.net.connected) {
          this.ui.showToast('联机大厅未连接，正在尝试重连...');
          this.net.connect();
          return;
        }
        this.net.joinRoom(roomId, undefined, password);
      },
      onLeaveRoom: () => {
        if (this.net.isInRoom()) this.net.leaveRoom();
        else this.openLobby(this.previewMapId);
      },
      onSwitchTeam: () => this.net.switchTeam(),
      onRoomStartMatch: () => this.net.startMatch(),
      onSendChat: (text, channel) => this._handleSendChat(text, channel),
      onSendLobbyChat: (text) => {
        const clean = String(text || '').trim().slice(0, 120);
        if (!clean) return;
        if (this.net.connected) this.net.sendLobbyChat(clean);
        else {
          this.ui?.appendLobbyChatMessage({
            id: Date.now(),
            kind: 'chat',
            fromSid: 0,
            fromName: this.getPlayerName(),
            text: `${clean}（本地离线预览）`,
            ts: Date.now(),
          });
        }
      },
      onAddFriend: (targetUid, targetName) => this._handleAddFriend(targetUid, targetName),
      getFriendStatus: (uid) => this._friendStatus.get(Number(uid)) || '',
      onBackToLobby: () => {
        if (this.net.isInRoom()) this.net.leaveRoom();
        this.openLobby(this.previewMapId);
      },
      onExitCampus: () => this.exitToCampus(),
      onResume: () => this._tryResumePointerLock(true, false),
      onRequestLock: () => {
        if (this.fpsCtrl.pointerLockFailed) this._shownLockFallbackToast = false;
        this._tryResumePointerLock(true, true);
      },
      onToggleView: () => this.match.dispatchAction({ type: 'toggle_view' }),
      onTouchModeChange: () => {
        this._clearDragInputState();
        this.match.setPrimaryActionHeld(false);
        this.match.setInteractHeld(false);
        this.fpsCtrl.clearInputState();
        if (this.mode === 'playing') {
          if (this.ui.isMobileTouchActive()) this.fpsCtrl.exitPointerLock();
          else this._tryResumePointerLock(true, true);
        }
      },
      onSensitivityChange: (sens) => { this.fpsCtrl.sensitivity = sens; },
      onModalToggle: (anyModalOpen) => {
        this.fpsCtrl.allowLook = !anyModalOpen;
        if (anyModalOpen) {
          this._clearDragInputState();
          this.match.setPrimaryActionHeld(false);
          this.match.setInteractHeld(false);
          this.fpsCtrl.clearInputState();
          this.fpsCtrl.exitPointerLock();
        }
      },
      onTouchMove: (nx, nz) => this.fpsCtrl.setTouchMove(nx, nz),
      onTouchLook: (dx, dy) => this.fpsCtrl.addTouchLook(dx, dy),
      onTouchPrimary: (down) => {
        this.audio.unlock();
        this.match.setPrimaryActionHeld(down);
      },
      onTouchInteract: (held) => {
        this.audio.unlock();
        this.match.setInteractHeld(held);
      },
      onTouchAction: (act) => {
        this.audio.unlock();
        if (act === 'drink') this.match.dispatchAction({ type: 'use_drink' });
        else if (act === 'skillQ') this.match.dispatchAction({ type: 'skill_q' });
        else if (act === 'skillShift') this.match.dispatchAction({ type: 'skill_shift' });
        else if (act === 'taunt') this.match.dispatchAction({ type: 'taunt' });
        else if (act === 'toggleView') this.match.dispatchAction({ type: 'toggle_view' });
        else if (act === 'jump') this.fpsCtrl.triggerJump();
        else if (act === 'crouch') {
          const on = this.fpsCtrl.toggleTouchCrouch();
          this.ui.setTouchCrouchState(on);
        } else if (act === 'pause') this.ui.setPauseOpen(!this.ui.pauseOpen, this.match.state.phase === 'ended', this.match);
        else if (act === 'scoreboard') this.ui.setScoreboardOpen(!this.ui.scoreboardOpen, this.match, true);
        else if (act === 'chat') this.ui.setChatInputOpen(!this.ui.chatInputOpen);
        else if (act === 'bigmap') this.ui.setBigMapOpen(!this.ui.bigMapOpen);
      },
      onViewportSync: () => this._syncViewportNow?.(),
    });

    this.portalGroup = null;
    this.portalPromptEl = null;
    this.nearPortal = false;
    this._buildCampusPortalGate();
    this._bindGameplayInput();
  }

  isActive() {
    return this.mode !== 'closed';
  }

  _buildCampusPortalGate() {
    const p = CAMPUS_SHOOTER_PORTAL;
    const baseY = this.getGroundY(p.x, p.z, 0.2) ?? 0.08;
    const g = new THREE.Group();
    g.name = 'BUAA_CatMouse_CampusPortalGate';
    g.position.set(p.x, baseY, p.z);
    g.rotation.y = p.yaw;

    const matFrame = new THREE.MeshStandardMaterial({ color: 0x1a3044, roughness: 0.52, metalness: 0.28 });
    const matGold = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const matMint = new THREE.MeshBasicMaterial({
      color: 0x42e0a4,
      transparent: true,
      opacity: 0.30,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 1.1), matFrame);
    base.position.y = 0.08;
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 0.18), matFrame);
    pillarL.position.set(-1.12, 1.45, 0);
    const pillarR = pillarL.clone();
    pillarR.position.x = 1.12;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.22, 0.24), matFrame);
    topBar.position.set(0, 2.86, 0);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.06, 0.28), matGold);
    trim.position.set(0, 2.98, 0);
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 2.58), matMint);
    curtain.position.set(0, 1.45, 0);

    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), matGold);
    diamond.position.set(0, 3.45, 0);
    this._portalDiamond = diamond;

    const cv = document.createElement('canvas');
    cv.width = 400; cv.height = 88;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = 'rgba(13, 27, 42, 0.92)';
    ctx.fillRect(4, 4, 392, 80);
    ctx.strokeStyle = '#e6c268';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 392, 80);
    ctx.fillStyle = '#52c8f2';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUAA CAT & MOUSE', 200, 34);
    ctx.fillStyle = '#f4fbff';
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    ctx.fillText('猫鼠校园', 200, 68);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sign.position.set(0, 3.68, 0);
    sign.scale.set(2.95, 0.65, 1);

    g.add(base, pillarL, pillarR, topBar, trim, curtain, diamond, sign);
    this.campusScene.add(g);
    this.portalGroup = g;

    const tip = document.createElement('button');
    tip.type = 'button';
    tip.id = 'buaa-shooter-portal-tip';
    tip.style.cssText = 'position:fixed;left:50%;top:calc(var(--sa-t,0px) + 60px);transform:translateX(-50%);z-index:110;padding:5px 14px;background:rgba(13,25,36,0.68);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(148,198,224,0.38);border-left:2.5px solid #52c8f2;color:#ebf4fa;font-size:12.5px;font-weight:700;border-radius:3px;cursor:pointer;display:none;font-family:"Microsoft YaHei",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.36);';
    tip.textContent = '猫鼠校园 · 按 F 或点击进入';
    tip.addEventListener('click', () => this.openLobby('dorms_core'));
    document.body.appendChild(tip);
    this.portalPromptEl = tip;
  }

  updateCampusProximity(dt, uiLocked = false) {
    if (!CATMOUSE_MODE_ENABLED) {
      this.nearPortal = false;
      if (this.portalGroup) this.portalGroup.visible = false;
      if (this.portalPromptEl) this.portalPromptEl.style.display = 'none';
      return;
    }
    if (this._portalDiamond) {
      this._portalDiamond.rotation.y += dt * 1.8;
      this._portalDiamond.position.y = 3.45 + Math.sin(performance.now() * 0.003) * 0.1;
    }
    if (this.isActive() || uiLocked || !this.player) {
      this.nearPortal = false;
      if (this.portalPromptEl) this.portalPromptEl.style.display = 'none';
      return;
    }
    const p = CAMPUS_SHOOTER_PORTAL;
    const dist = Math.hypot(this.player.position.x - p.x, this.player.position.z - p.z);
    this.nearPortal = dist <= p.radius;
    if (this.portalPromptEl) {
      this.portalPromptEl.style.display = this.nearPortal ? 'block' : 'none';
    }
  }

  tryTriggerFromOverworld() {
    if (!CATMOUSE_MODE_ENABLED) return false;
    if (this.nearPortal && !this.isActive()) {
      this.openLobby('dorms_core');
      return true;
    }
    return false;
  }

  openLobby(mapId = 'dorms_core') {
    if (!CATMOUSE_MODE_ENABLED) return;
    this.audio.unlock();
    this.clearCampusMovementKeys();

    if (this.mode === 'closed') {
      const hudNodes = this.getCampusHudNodes();
      this._campusSnapshot = {
        playerPos: this.player.position.clone(),
        playerYaw: this.player.facingYaw || 0,
        playerVisible: this.player.mesh ? this.player.mesh.visible : true,
        playerRootVisible: this.player.root ? this.player.root.visible : true,
        hudStates: hudNodes.map((el) => ({ el, disp: el.style.display })),
      };
      for (const item of this._campusSnapshot.hudStates) item.el.style.display = 'none';
      if (this.player.mesh) this.player.mesh.visible = false;
      if (this.player.root) this.player.root.visible = false;
      if (this.portalGroup) this.portalGroup.visible = false;
      if (this.portalPromptEl) this.portalPromptEl.style.display = 'none';
      this.setParallelWorldMode(true);
      window.__campusRailActions?.closeAllBlades?.();
    }

    this.mode = 'lobby';
    this._clearDragInputState();
    this.match.running = false;
    this.match.setPrimaryActionHeld(false);
    this.match.setInteractHeld(false);
    this.fpsCtrl.detach();
    this.bots.clearBots();

    this._switchLobbyPreviewMap(mapId || this.previewMapId || 'dorms_core');
    const me = this.getMe?.();
    this.ui.setNetConnection(this.net.connected, this.net.name || me?.name || this.getPlayerName(), this.net.uid || me?.id || 0);
    this.ui.showLobby();
    this._syncViewportNow?.();
    window.__campusRailActions?.syncBlades?.();

    if (!this.net.connected) this.net.connect();
    else this.net.requestRooms();
  }

  _switchLobbyPreviewMap(mapId) {
    const mapDef = SHOOTER_MAPS[mapId] || SHOOTER_MAPS.dorms_core;
    this.previewMapId = mapDef.id;
    this.world.mount(mapDef);
    this.world.setSitesVisible(false);
    this.world.setBuyBarriersActive(false);
    this.invalidateLobbyPreview();
    this.onWorldChanged?.();
  }

  startMatch({ mapId = 'dorms_core', mode = 'classic', matchSize = 6, difficulty = 'veteran', preferTeam = 'random', forceOffline = false } = {}) {
    if (!CATMOUSE_MODE_ENABLED) return;
    if (this.net.isInRoom() && this.net.isHost() && this.mode === 'room') {
      this.net.startMatch();
      return;
    }
    // 方案 A：已连线时点「快速开玩」自动走一键拼桌（优先空降公开活跃局，没人则秒开公开局带 AI 迎客！）
    if (!forceOffline && this.net.connected) {
      this.net.quickPlay({ mode, matchSize, difficulty, preferTeam });
      return;
    }
    if (this.net.isInRoom()) this.net.leaveRoom();
    this.ui.setChatHistory([]);
    this._startMatchInternal({
      mapId,
      mode,
      matchSize,
      difficulty,
      preferTeam,
      playerTeam: null,
      playerSlotKey: '',
      roomSlots: null,
      isOnlineMatch: false,
      isOnlineHost: false,
      mySid: 0,
      fromUserGesture: true,
    });
  }

  _startMatchInternal({
    mapId = 'dorms_core',
    mode = 'classic',
    matchSize = 6,
    difficulty = 'veteran',
    preferTeam = 'random',
    playerTeam = null,
    playerSlotKey = '',
    roomSlots = null,
    isOnlineMatch = false,
    isOnlineHost = false,
    mySid = 0,
    fromUserGesture = false,
  }) {
    if (this.mode === 'closed' && !this._campusSnapshot) {
      const hudNodes = this.getCampusHudNodes();
      this._campusSnapshot = {
        playerPos: this.player.position.clone(),
        playerYaw: this.player.facingYaw || 0,
        playerVisible: this.player.mesh ? this.player.mesh.visible : true,
        playerRootVisible: this.player.root ? this.player.root.visible : true,
        hudStates: hudNodes.map((el) => ({ el, disp: el.style.display })),
      };
      for (const item of this._campusSnapshot.hudStates) item.el.style.display = 'none';
      if (this.player.mesh) this.player.mesh.visible = false;
      if (this.player.root) this.player.root.visible = false;
      if (this.portalGroup) this.portalGroup.visible = false;
      if (this.portalPromptEl) this.portalPromptEl.style.display = 'none';
      this.setParallelWorldMode(true);
      window.__campusRailActions?.closeAllBlades?.();
    }

    const mapDef = SHOOTER_MAPS[mapId] || SHOOTER_MAPS.dorms_core;
    this.audio.unlock();
    this._disposeLobbyShowcase();
    this._shownLockFallbackToast = false;
    this._clearDragInputState();
    this.mode = 'playing';
    window.__campusRailActions?.closeAllBlades?.();
    this._netStateAcc = 0;
    this._netSyncAcc = 0;
    this.world.mount(mapDef);
    this.onWorldChanged?.();
    this.fpsCtrl.attach();
    this.fpsCtrl.enabled = true;
    this.fpsCtrl.allowLook = true;

    const me = this.getMe?.();
    const myName = (isOnlineMatch && this.net.name) ? this.net.name : (me?.name || this.getPlayerName());
    const myUid = (isOnlineMatch && this.net.uid) ? this.net.uid : Number(me?.id || 0);
    const myGid = (isOnlineMatch && this.net.gid) ? this.net.gid : (me?.gid || '');

    this.match.startMatch({
      mapDef,
      mode,
      matchSize,
      difficulty,
      preferTeam,
      playerName: myName,
      playerUid: myUid,
      playerGid: myGid,
      mySid,
      playerTeam,
      playerSlotKey,
      roomSlots,
      isOnlineMatch,
      isOnlineHost,
    });

    this.ui.showMatchHUD(this.match, this.fpsCtrl);
    this._syncViewportNow?.();
    if (!isOnlineMatch && !this.net.connected) this.net.connect();
    if (!this.ui.isMobileTouchActive()) {
      this.fpsCtrl.requestPointerLock({ fromUserGesture });
    }
  }

  _handleSendChat(text, channel = 'all') {
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return;
    if (this.net.isInRoom()) {
      this.net.sendChat(clean, channel);
    } else {
      this.ui.appendChatMessage({
        id: Date.now(),
        kind: 'chat',
        channel,
        fromSid: 0,
        fromUid: this.match.player.uid || 0,
        fromName: this.match.player.name || this.getPlayerName(),
        fromTeam: this.match.player.team || 'mouse',
        text: clean,
        ts: Date.now(),
      });
    }
  }

  async _handleAddFriend(targetUid, targetName = '同学') {
    const uid = Number(targetUid || 0);
    if (!uid) {
      this.ui.showToast('对方当前为访客身份，登录后即可互相添加好友');
      return;
    }
    try {
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Campus': '1' },
        body: JSON.stringify({ targetUserId: uid, note: '来自猫鼠校园游玩房间' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const st = data.autoAccepted || data.status === 'accepted' ? 'accepted' : 'pending';
        this._friendStatus.set(uid, st);
        this.ui.showToast(st === 'accepted' ? `已与「${targetName}」互加好友！` : `已向「${targetName}」发送好友申请！`);
      } else {
        this.ui.showToast(data.error || '已是好友或请先登录');
      }
    } catch {
      this.ui.showToast('网络异常，好友申请发送失败');
    }
    if (this.mode === 'room') this.ui.renderRoomView();
  }

  exitToCampus({ silent = false } = {}) {
    if (this.mode === 'closed') return;
    this._disposeLobbyShowcase();
    this._lastRoomMeta = null;
    this.mode = 'closed';
    this._clearDragInputState();
    window.__campusRailActions?.syncBlades?.();
    this.net.disconnect();
    this.match.running = false;
    this.match.setPrimaryActionHeld(false);
    this.match.setInteractHeld(false);
    this.fpsCtrl.detach();
    this.bots.clearBots();
    this.world.unmount();
    this.ui.hideAll();

    if (this._campusSnapshot) {
      this.player.position.copy(this._campusSnapshot.playerPos);
      if (this.player.root) this.player.root.visible = this._campusSnapshot.playerRootVisible ?? true;
      if (this.player.mesh) {
        this.player.mesh.visible = this._campusSnapshot.playerVisible;
        this.player.mesh.position.copy(this._campusSnapshot.playerPos);
      }
      for (const item of this._campusSnapshot.hudStates) item.el.style.display = item.disp;
      this._campusSnapshot = null;
    }
    if (this.portalGroup) this.portalGroup.visible = true;
    this.setParallelWorldMode(false);
    if (!silent) this.showCampusBanner('已退出《猫鼠校园》· 欢迎回到北航日常校园');
  }

  _clearDragInputState(stopFpsDrag = true) {
    const di = this._dragInput;
    if (di) {
      if (di.leftTimer) { clearTimeout(di.leftTimer); di.leftTimer = 0; }
      di.leftPending = false;
      di.leftMoved = false;
      di.leftFired = false;
      di.rightPending = false;
      di.rightMoved = false;
    }
    if (stopFpsDrag) this.fpsCtrl?.stopDragLook?.();
  }

  _tryResumePointerLock(fromUserGesture = true, forceRetry = false) {
    if (this.mode !== 'playing' || this.ui.isMobileTouchActive()) return;
    if (this.match?.state?.phase === 'ended') return;
    if (!forceRetry && this.fpsCtrl.pointerLockFailed) return;
    this.fpsCtrl.requestPointerLock({ fromUserGesture });
  }

  _bindGameplayInput() {
    const dom = this.renderer.domElement;
    const isGameplayInputActive = () => (
      this.mode === 'playing' &&
      !this.ui.pauseOpen &&
      !this.ui.bigMapOpen &&
      !this.ui.chatInputOpen &&
      !this.ui.scoreboardInteractive &&
      !this.ui.isMobileTouchActive()
    );

    dom.addEventListener('pointerdown', (e) => {
      if (!isGameplayInputActive() || e.isPrimary === false) return;
      if (e.pointerType === 'touch') {
        this._lastTouchPointerTs = performance.now();
        e.preventDefault();
        this.audio.unlock();
        if (!this.fpsCtrl.pointerLocked) this.fpsCtrl.startDragLook(e.clientX, e.clientY, e.pointerId);
        return;
      }
      if (!this.fpsCtrl.pointerLocked) this.fpsCtrl.startDragLook(e.clientX, e.clientY, e.pointerId);
    });

    dom.addEventListener('mousedown', (e) => {
      if (!isGameplayInputActive()) return;
      if (this._lastTouchPointerTs && performance.now() - this._lastTouchPointerTs < 650) return;
      this.audio.unlock();

      if (this.fpsCtrl.pointerLocked) {
        if (e.button === 0) this.match.setPrimaryActionHeld(true);
        else if (e.button === 2) this.match.dispatchAction({ type: 'use_drink' });
        return;
      }

      if (!this.fpsCtrl.pointerLockFailed) {
        // 首次点击画面仅恢复原生锁鼠，不误触发猫爪扑空硬直或误喝饮料！
        this.fpsCtrl.requestPointerLock({ fromUserGesture: true });
        return;
      }
      if (!this.fpsCtrl.pointerLocked && !this.fpsCtrl._draggingFallback) {
        this.fpsCtrl.startDragLook(e.clientX, e.clientY, null);
      }

      const di = this._dragInput;
      if (e.button === 0) {
        di.leftPending = true;
        di.leftStartX = e.clientX;
        di.leftStartY = e.clientY;
        di.leftMoved = false;
        di.leftFired = false;
      } else if (e.button === 2) {
        di.rightPending = true;
        di.rightStartX = e.clientX;
        di.rightStartY = e.clientY;
        di.rightMoved = false;
      }
    });

    const updateDragThreshold = (cx, cy) => {
      if (this.mode !== 'playing' || this.fpsCtrl.pointerLocked) return;
      const di = this._dragInput;
      if (di.leftPending && !di.leftMoved && Math.hypot(cx - di.leftStartX, cy - di.leftStartY) >= 5) di.leftMoved = true;
      if (di.rightPending && !di.rightMoved && Math.hypot(cx - di.rightStartX, cy - di.rightStartY) >= 5) di.rightMoved = true;
    };
    window.addEventListener('pointermove', (e) => updateDragThreshold(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => updateDragThreshold(e.clientX, e.clientY));

    window.addEventListener('mouseup', (e) => {
      if (this.mode !== 'playing') return;
      const di = this._dragInput;
      if (this.fpsCtrl._dragPointerId == null && !(e.buttons & 7)) this.fpsCtrl.stopDragLook();
      if (e.button === 0) {
        if (di.leftPending && !di.leftMoved && !this.fpsCtrl.pointerLocked && isGameplayInputActive()) {
          this.match.setPrimaryActionHeld(true);
          this.match.setPrimaryActionHeld(false);
        } else {
          this.match.setPrimaryActionHeld(false);
          if (this.match.player?.team === 'mouse') this.match.setInteractHeld(false);
        }
        di.leftPending = false;
        di.leftMoved = false;
      } else if (e.button === 2) {
        if (di.rightPending && !di.rightMoved && !this.fpsCtrl.pointerLocked && isGameplayInputActive()) {
          this.match.dispatchAction({ type: 'use_drink' });
        }
        di.rightPending = false;
        di.rightMoved = false;
      }
    });

    window.addEventListener('pointercancel', () => {
      if (this.mode !== 'playing') return;
      this._clearDragInputState();
      this.match.setPrimaryActionHeld(false);
      this.match.setInteractHeld(false);
    });
    window.addEventListener('blur', () => {
      if (this.mode !== 'playing') return;
      this._clearDragInputState();
      this.match.setPrimaryActionHeld(false);
      this.match.setInteractHeld(false);
    });
    dom.addEventListener('contextmenu', (e) => { if (this.mode === 'playing') e.preventDefault(); });

    window.addEventListener('keydown', (e) => {
      if (!this.isActive()) return;
      const activeTag = document.activeElement?.tagName;
      const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA';

      if (this.mode === 'lobby' || this.mode === 'room') {
        if (e.code === 'Escape') {
          e.preventDefault();
          if (isTyping) { document.activeElement.blur(); return; }
          if (this.mode === 'room') {
            if (this.net.isInRoom()) this.net.leaveRoom();
            else this.openLobby(this.previewMapId);
          } else {
            this.exitToCampus();
          }
        }
        return;
      }

      if (this.ui.chatInputOpen || isTyping) {
        if (e.code === 'Escape' && this.ui.chatInputOpen) {
          e.preventDefault();
          this.ui.setChatInputOpen(false);
          this._tryResumePointerLock(true, false);
        }
        return;
      }

      if ((e.code === 'Enter' || e.code === 'KeyT') && !this.ui.pauseOpen && !this.ui.bigMapOpen) {
        e.preventDefault();
        this.ui.setChatInputOpen(true);
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        if (!this.ui.pauseOpen && !this.ui.bigMapOpen) this.ui.setScoreboardOpen(true, this.match, false);
        return;
      }
      if (e.code === 'KeyM' || e.code === 'CapsLock') {
        e.preventDefault();
        if (this.ui.pauseOpen) return;
        const next = !this.ui.bigMapOpen;
        this.ui.setBigMapOpen(next);
        if (!next) this._tryResumePointerLock(true, false);
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.ui.scoreboardOpen && this.ui.scoreboardInteractive) {
          this.ui.setScoreboardOpen(false);
          this._tryResumePointerLock(true, false);
        } else if (this.ui.bigMapOpen) {
          this.ui.setBigMapOpen(false);
          this._tryResumePointerLock(true, false);
        } else {
          const next = !this.ui.pauseOpen;
          this.ui.setPauseOpen(next, this.match.state.phase === 'ended', this.match);
          if (!next) this._tryResumePointerLock(true, false);
        }
        return;
      }

      if (this.ui.pauseOpen || this.ui.bigMapOpen || this.ui.scoreboardInteractive) return;

      // 双方自由切换第一人称 ↔ 越肩第三人称视角！
      if (e.code === 'KeyV' && !e.repeat) {
        e.preventDefault();
        this.match.dispatchAction({ type: 'toggle_view' });
      } else if (e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        this.match.dispatchAction({ type: 'use_drink' });
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        this.match.setInteractHeld(true);
      } else if (e.code === 'KeyQ' && !e.repeat) {
        e.preventDefault();
        this.match.dispatchAction({ type: 'skill_q' });
      } else if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat && this.match.player?.team === 'cat') {
        this.match.dispatchAction({ type: 'skill_shift' });
      } else if (e.code === 'KeyC' && !e.repeat) {
        e.preventDefault();
        this.match.dispatchAction({ type: 'taunt' });
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.mode !== 'playing') return;
      if (e.code === 'Tab' && !this.ui.scoreboardInteractive) {
        this.ui.setScoreboardOpen(false);
      } else if (e.code === 'KeyF') {
        this.match.setInteractHeld(false);
      }
    });

    const syncViewportNow = () => {
      if (!this.isActive()) return;
      const w = Math.max(1, window.innerWidth || document.documentElement?.clientWidth || 1);
      const h = Math.max(1, window.innerHeight || document.documentElement?.clientHeight || 1);
      this.lobbyCamera.aspect = w / h;
      this.lobbyCamera.updateProjectionMatrix();
      this.fpsCtrl.resize(w, h);
      this.weapons.resize(w, h);
      this.ui.syncOrientationGate?.();
    };
    this._syncViewportNow = syncViewportNow;
    window.addEventListener('resize', () => setTimeout(syncViewportNow, 80));
    window.addEventListener('orientationchange', () => setTimeout(syncViewportNow, 150));
  }

  invalidateLobbyPreview() {
    const sc = this._lobbyShowcase;
    if (!sc) return;
    sc.stateKey = '';
    sc.shotTime = 0;
    sc.fade = 0;
    sc.fadeActive = false;
    sc.nextCaptured = false;
  }

  _disposeLobbyShowcase() {
    const sc = this._lobbyShowcase;
    if (!sc) return;
    if (sc.rtA) { try { sc.rtA.dispose(); } catch {} sc.rtA = null; }
    if (sc.rtB) { try { sc.rtB.dispose(); } catch {} sc.rtB = null; }
    sc.stateKey = '';
  }

  _ensureLobbyShowcase(w, h) {
    const sc = this._lobbyShowcase;
    const canMip = !!this.renderer.capabilities?.isWebGL2;
    const maxAniso = this.renderer.capabilities?.getMaxAnisotropy ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 1;
    const makeRT = () => {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: canMip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      });
      rt.texture.generateMipmaps = canMip;
      if (canMip) rt.texture.anisotropy = maxAniso;
      return rt;
    };
    if (!sc.rtA) sc.rtA = makeRT();
    else if (sc.rtA.width !== w || sc.rtA.height !== h) sc.rtA.setSize(w, h);
    if (!sc.rtB) sc.rtB = makeRT();
    else if (sc.rtB.width !== w || sc.rtB.height !== h) sc.rtB.setSize(w, h);

    if (!sc.mat) {
      sc.mat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          tCurr: { value: null },
          tNext: { value: null },
          uXformCurr: { value: new THREE.Vector4(0.95, 0, 0, 0) },
          uXformNext: { value: new THREE.Vector4(0.95, 0, 0, 0) },
          uFade: { value: 0.0 },
        },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: `
          uniform sampler2D tCurr; uniform sampler2D tNext;
          uniform vec4 uXformCurr; uniform vec4 uXformNext; uniform float uFade;
          varying vec2 vUv;
          void main() {
            vec2 uv0 = clamp((vUv - 0.5) * uXformCurr.x + 0.5 + uXformCurr.yz, vec2(0.001), vec2(0.999));
            vec3 c0 = texture2D(tCurr, uv0).rgb;
            if (uFade > 0.001) {
              vec2 uv1 = clamp((vUv - 0.5) * uXformNext.x + 0.5 + uXformNext.yz, vec2(0.001), vec2(0.999));
              vec3 c1 = texture2D(tNext, uv1).rgb;
              c0 = mix(c0, c1, uFade);
            }
            gl_FragColor = vec4(c0, 1.0);
          }`,
      });
      sc.quad = new FullScreenQuad(sc.mat);
    }
  }

  _positionLobbyCameraForShot(mapDef, shotSpec) {
    const lc = mapDef.lobbyCamera;
    const rad = lc.radius * (shotSpec.radiusMul ?? 1.0);
    const h = lc.height * (shotSpec.heightMul ?? 1.0);
    const tx = lc.target[0] + (shotSpec.targetOff ? shotSpec.targetOff[0] : 0);
    const ty = lc.target[1] + (shotSpec.targetOff ? shotSpec.targetOff[1] : 0);
    const tz = lc.target[2] + (shotSpec.targetOff ? shotSpec.targetOff[2] : 0);
    const ang = shotSpec.angle ?? this.lobbyAngle;
    this.lobbyAngle = ang;
    const cx = tx + Math.cos(ang) * rad;
    const cz = tz + Math.sin(ang) * rad;
    this.lobbyCamera.position.set(cx, h, cz);
    this.lobbyCamera.lookAt(tx, ty, tz);
    const camDist = Math.hypot(cx - tx, h - ty, cz - tz);
    this.lobbyCamera.near = THREE.MathUtils.clamp(Math.max(4.0, Math.min(camDist * 0.10, Math.max(0, h - 46) * 0.48)), 4.0, 36.0);
    this.lobbyCamera.far = Math.max(1150, camDist + 950);
    this.lobbyCamera.updateProjectionMatrix();
    this.lobbyCamera.updateMatrixWorld();
  }

  _captureLobbyShot(mapDef, shotSpec, targetRT, dt) {
    this._positionLobbyCameraForShot(mapDef, shotSpec);
    if (this.onBeforeRenderFrame) this.onBeforeRenderFrame(this.lobbyCamera, this._elapsed, dt);
    const prevRts = this.pixelPass.renderToScreen;
    try {
      this.pixelPass.renderToScreen = false;
      this.pixelPass.render(this.renderer, this.lobbyCamera, targetRT);
    } catch {
      this.renderer.setRenderTarget(targetRT);
      this.renderer.clear();
      this.renderer.render(this.campusScene, this.lobbyCamera);
    } finally {
      this.pixelPass.renderToScreen = prevRts;
      this.renderer.setRenderTarget(null);
    }
  }

  _updateAndRenderLobbyShowcase(dt) {
    const mapDef = SHOOTER_MAPS[this.previewMapId] || SHOOTER_MAPS.dorms_core;
    this.world.update(dt, this._elapsed);
    if (this.pixelPass._directFallback) {
      const lc = mapDef.lobbyCamera;
      this.lobbyAngle += dt * lc.speed;
      this._positionLobbyCameraForShot(mapDef, { angle: this.lobbyAngle });
      if (this.onBeforeRenderFrame) this.onBeforeRenderFrame(this.lobbyCamera, this._elapsed, dt);
      this.renderer.setRenderTarget(null);
      this.renderer.clear();
      this.renderer.render(this.campusScene, this.lobbyCamera);
      return;
    }

    const sc = this._lobbyShowcase;
    const db = this.renderer.getDrawingBufferSize(sc.bufSize);
    const w = Math.max(2, db.x);
    const h = Math.max(2, db.y);
    const tm = this.pixelPass.timeMood;
    const stateKey = `${w}x${h}|${this.previewMapId}|${this.pixelPass.qualityTier}|${tm ? `${tm.x.toFixed(1)},${tm.y.toFixed(1)}` : 'd'}`;

    const SHOT_DUR = 13.5, FADE_DUR = 2.0;
    if (sc.stateKey !== stateKey || !sc.rtA || !sc.rtB) {
      this._ensureLobbyShowcase(w, h);
      sc.stateKey = stateKey;
      sc.shotTime = 0;
      sc.fade = 0;
      sc.fadeActive = false;
      sc.nextCaptured = false;
      this._captureLobbyShot(mapDef, sc.shots[sc.shotIdx % sc.shots.length], sc.activeSlot === 0 ? sc.rtA : sc.rtB, dt);
    } else {
      sc.shotTime += dt;
      if (!sc.nextCaptured && sc.shotTime >= SHOT_DUR - FADE_DUR - 0.15) {
        const nextIdx = (sc.shotIdx + 1) % sc.shots.length;
        this._captureLobbyShot(mapDef, sc.shots[nextIdx], sc.activeSlot === 0 ? sc.rtB : sc.rtA, dt);
        sc.nextCaptured = true;
      }
      if (sc.shotTime >= SHOT_DUR - FADE_DUR) {
        sc.fadeActive = true;
        const rawF = THREE.MathUtils.clamp((sc.shotTime - (SHOT_DUR - FADE_DUR)) / FADE_DUR, 0, 1);
        sc.fade = rawF * rawF * (3 - 2 * rawF);
      }
      if (sc.shotTime >= SHOT_DUR) {
        sc.shotIdx = (sc.shotIdx + 1) % sc.shots.length;
        sc.activeSlot = 1 - sc.activeSlot;
        sc.shotTime = 0;
        sc.fade = 0;
        sc.fadeActive = false;
        sc.nextCaptured = false;
      }
    }

    const currShot = sc.shots[sc.shotIdx % sc.shots.length];
    const nextShot = sc.shots[(sc.shotIdx + 1) % sc.shots.length];
    const pCurr = THREE.MathUtils.clamp(sc.shotTime / SHOT_DUR, 0, 1);
    const eCurr = pCurr * pCurr * (3 - 2 * pCurr) * 0.35 + pCurr * 0.65;
    const zCurr = THREE.MathUtils.lerp(currShot.zoom0, currShot.zoom1, eCurr);
    const pxCurr = THREE.MathUtils.lerp(currShot.pan0[0], currShot.pan1[0], eCurr);
    const pyCurr = THREE.MathUtils.lerp(currShot.pan0[1], currShot.pan1[1], eCurr);
    const pNext = sc.fadeActive ? THREE.MathUtils.clamp((sc.shotTime - (SHOT_DUR - FADE_DUR)) / SHOT_DUR, 0, 1) : 0;
    const zNext = THREE.MathUtils.lerp(nextShot.zoom0, nextShot.zoom1, pNext);
    const pxNext = THREE.MathUtils.lerp(nextShot.pan0[0], nextShot.pan1[0], pNext);
    const pyNext = THREE.MathUtils.lerp(nextShot.pan0[1], nextShot.pan1[1], pNext);

    const u = sc.mat.uniforms;
    u.tCurr.value = (sc.activeSlot === 0 ? sc.rtA : sc.rtB).texture;
    u.tNext.value = (sc.activeSlot === 0 ? sc.rtB : sc.rtA).texture;
    u.uXformCurr.value.set(1.0 / zCurr, pxCurr, pyCurr, 0);
    u.uXformNext.value.set(1.0 / zNext, pxNext, pyNext, 0);
    u.uFade.value = sc.fadeActive ? sc.fade : 0.0;

    this.renderer.setRenderTarget(null);
    sc.quad.render(this.renderer);
    this.pixelPass.lastSceneCalls = 1;
    this.pixelPass.lastSceneTris = 2;
  }

  updateAndRender(dt) {
    if (!this.isActive()) return;
    this._elapsed += dt;

    if (this.mode === 'lobby' || this.mode === 'room') {
      this._updateAndRenderLobbyShowcase(dt);
      return;
    }

    let renderCam = this.lobbyCamera;
    if (this.mode === 'playing') {
      if (!this.ui.pauseOpen || this.net.isInRoom()) {
        this.match.update(dt, this._elapsed);
      }
      if (this.net.isInRoom()) {
        this._netStateAcc += dt;
        if (this._netStateAcc >= 0.05) {
          this._netStateAcc = 0;
          const p = this.match.player;
          this.net.sendState({
            x: p.position.x,
            y: p.position.y,
            z: p.position.z,
            yaw: this.fpsCtrl.yaw,
            crouch: p.crouching ? 1 : 0,
            moving: p.moving ? 1 : 0,
            team: p.team,
            state: p.state,
            disguise: p.disguiseProp || '',
          });
        }
        if (this.net.isHost()) {
          this._netSyncAcc += dt;
          if (this._netSyncAcc >= 1.0) {
            this._netSyncAcc = 0;
            this.net.sendMatchSync(this.match.getHostSyncSnapshot(false));
          }
        }
      }
      this.ui.updateHUD(dt, this.match, this.fpsCtrl, this.world);
      renderCam = this.fpsCtrl.camera;
    }

    if (this.onBeforeRenderFrame) {
      this.onBeforeRenderFrame(renderCam, this._elapsed, dt);
    }

    try {
      this.pixelPass.render(this.renderer, renderCam);
    } catch (err) {
      console.error('[CatMouseRender] fallback:', err);
      this.renderer.render(this.campusScene, renderCam);
    }

    // 第一人称下叠绘猫猫泡泡网兜 / 鼠鼠随身属性饮料罐前景（第三人称自动隐藏！）
    if (this.mode === 'playing' && this.match.player.state === 'free' && this.fpsCtrl.viewMode === 'fps') {
      this.weapons.renderViewModel(this.renderer);
    }
  }
}
