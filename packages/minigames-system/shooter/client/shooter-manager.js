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
import { ShooterVoiceClient } from './shooter-voice.js';
import { ShooterUI } from './shooter-ui.js';

/**
 * 《航迹协议 · BUAA VALOR》平行世界总控管理器
 * - 负责双入口联动（顶栏「游戏」大厅卡片 + 校园公寓环岛全息战术门）
 * - 负责平行世界进入/退出原子快照与零残留恢复
 * - 负责多人联机房间（建房/加房/真人热替补AI/局内外聊天/一键加好友）与手机横屏适配
 * - 渲染复用主场景 CampusPixelPass（programs 增量严格为 0）+ 前景第一人称枪模清深叠加
 */

// 无畏北航已按学校要求下线（设为 false 彻底阻断大厅/对局/全息门拉起，保留全部源码随时可改造复用）
const SHOOTER_MODE_ENABLED = false;

export class CampusShooterManager {
  constructor(opts) {
    this.campusScene = opts.campusScene;
    this.renderer = opts.renderer;
    this.pixelPass = opts.pixelPass;
    this.player = opts.player;
    this.allColliders = opts.allColliders || [];
    this.getGroundY = opts.getGroundY || (() => 0.08);
    this.isBlocked = opts.isBlocked || (() => false);
    this.getPlayerName = opts.getPlayerName || (() => '北航特工');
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

    // 独立 3D 高空航拍相机（38° 建筑感镜角 + 12m 高精度近裁面：根治 24-bit 远景屋顶/路面 Z-fighting 闪烁）
    this.lobbyCamera = new THREE.PerspectiveCamera(38, window.innerWidth / Math.max(1, window.innerHeight), 12.0, 1200);

    // 大厅/等待房「实时拍摄 + GPU 硬件 Mipmap 丝滑巡航」双缓冲展示器：
    // 仅在切景/改画质/改时段/改窗口时实时拍 1 帧全精度 3D 战区（4x MSAA + FXAA + 全建筑无损），
    // 展示帧仅 1 次 DrawCall（~0.2ms CPU/GPU），全端锁定满帧且彻底根除 3D 旋转时的窗格/花架亚像素闪烁！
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
      activeSlot: 0, // 0 => rtA is curr, 1 => rtB is curr
      nextCaptured: false,
      shots: [
        // 机位 1：经典南→北航拍中心环岛、2/6/20/21/3/7/8/9/10 公寓、知行楼与绿园湖
        { angle: 1.57, radiusMul: 1.00, heightMul: 1.00, targetOff: [0, 0, 0], pan0: [-0.018, -0.008], pan1: [0.020, 0.010], zoom0: 1.045, zoom1: 1.115 },
        // 机位 2：东南侧航拍知行楼、学二食堂、银杏大道 B 点与 5/6/7/8 公寓战术区
        { angle: 0.48, radiusMul: 0.96, heightMul: 0.96, targetOff: [16, 0, 8], pan0: [0.018, -0.008], pan1: [-0.018, 0.010], zoom0: 1.050, zoom1: 1.120 },
        // 机位 3：西南侧航拍 11/2/20/3/9 公寓、A 点广场与中心环岛林荫主道
        { angle: 2.58, radiusMul: 0.96, heightMul: 0.96, targetOff: [-14, 0, 6], pan0: [-0.016, 0.008], pan1: [0.018, -0.008], zoom0: 1.045, zoom1: 1.115 },
      ],
    };

    // 平行世界进入前日常状态快照
    this._campusSnapshot = null;

    // 懒初始化核心子系统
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
      rightAltBurstHeld: false,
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
        const isWeChat = /MicroMessenger/i.test(navigator?.userAgent || '');
        this.ui.showToast(
          isWeChat
            ? '微信内置浏览器不支持锁鼠，已切换按住拖拽转视角（可用 Chrome/Edge 打开获原生锁鼠）'
            : '当前环境禁用锁鼠，已切换按住拖拽转视角（可用 Chrome/Edge 打开获原生锁鼠）'
        );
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
        onLocalFire: (ev) => {
          if (this.net?.isInRoom()) this.net.sendFire(ev);
        },
        onHitRemoteHuman: (ev) => {
          if (this.net?.isInRoom()) this.net.sendHit(ev);
        },
        onLocalAiDamage: (ev) => {
          if (this.net?.isInRoom()) this.net.sendAiDamage(ev);
        },
        onLocalDrink: (ev) => {
          if (this.net?.isInRoom()) this.net.sendDrink(ev);
        },
        onLocalBuyArmor: (armorId) => {
          if (this.net?.isInRoom()) this.net.sendBuyArmor(armorId);
        },
        onHostRoundReset: (ev) => {
          if (this.net?.isInRoom() && this.net.isHost()) this.net.sendRoundReset(ev);
        },
        onLocalKill: (ev) => {
          if (this.net?.isInRoom()) this.net.sendKill(ev);
        },
        onLocalSkill: (ev) => {
          if (this.net?.isInRoom()) this.net.sendSkill(ev);
        },
        onHostMatchSync: (ev) => {
          if (this.net?.isInRoom() && this.net.isHost()) this.net.sendMatchSync(ev);
        },
      },
    });

    // 独立多人联机房间客户端（连接 /__shooter）
    this.net = new ShooterNetClient({
      onConnChange: (connected) => {
        const me = this.getMe?.();
        if (!connected) this.voice?.leaveChannel({ notifyServer: false });
        this.ui?.setNetConnection(connected, this.net.name || me?.name || this.getPlayerName(), this.net.uid || me?.id || 0);
      },
      onWelcome: (m) => {
        this.ui?.setNetConnection(true, m.name, m.uid || 0);
        this.ui?.setRoomsList(m.rooms || []);
        if (this.ui) this.ui.mySid = m.sid || this.net.sid || 0;
        // 若玩家正在游玩中（例如网络闪断重连，或刚进大厅未等连上就抢点开战），自动将其当前战局登记为「交火中」在线房间，
        // 确保其他玩家始终能在「在线房间」列表看到并一键热替补加入！
        if (this.mode === 'playing' && this.match?.running && !this.net.isInRoom()) {
          const meta = this._lastRoomMeta || {};
          this.net.publishLiveRoom({
            title: meta.title || '',
            password: meta.password || '',
            mode: this.match.mode || 'tdm',
            teamSize: this.match.teamSize || 3,
            difficulty: this.match.difficulty || 'veteran',
            agentId: this.match.player?.agentId || this.ui?.selectedAgentId || 'aero',
            team: this.match.player?.team || 'atk',
            kills: this.match.player?.kills || 0,
            deaths: this.match.player?.deaths || 0,
          });
        } else if (this.mode === 'room' && !this.net.isInRoom()) {
          // 等待室断线重连后自动回到大厅视图，避免停留在已失效的僵尸等待室
          this.openLobby(this.previewMapId);
          this.ui?.showToast('联机已重新连接，可重新创建或加入在线房间');
        }
      },
      onRoomsList: (list) => {
        this.ui?.setRoomsList(list || []);
      },
      onLobbyChatHistory: (list) => {
        this.ui?.setLobbyChatHistory(list || []);
      },
      onLobbyChat: (msg) => {
        this.ui?.appendLobbyChatMessage(msg);
      },
      onVoiceChannels: (list) => {
        this.voice?.setChannels(list || []);
      },
      onVoiceJoined: (chId, peers) => {
        this.voice?.handleJoined(chId, peers);
      },
      onVoiceLeft: () => {
        this.voice?.handleLeft();
      },
      onVoicePeerJoined: (chId, peer) => {
        this.voice?.handlePeerJoined(chId, peer);
      },
      onVoicePeerLeft: (chId, sid) => {
        this.voice?.handlePeerLeft(chId, sid);
      },
      onVoicePeerState: (msg) => {
        this.voice?.handlePeerState(msg);
      },
      onVoiceSignal: (msg) => {
        this.voice?.handleSignal(msg);
      },
      onRoomJoined: (room) => {
        this.ui?.closePasswordModal();
        this._lastRoomMeta = { title: room.title || '', password: room.password || '' };
        this.ui?.setCurrentRoom(room, this.net.sid, this.net.uid);
        this.ui?.setChatHistory(room.chat || []);
        if (room.status === 'waiting') {
          this.mode = 'room';
          this.ui?.showRoomView(room, this.net.sid, this.net.uid);
        } else if (this.mode === 'playing' && room.status === 'playing' && this.match?.running) {
          // 已在局内且刚通过 publish_live_room 登记/恢复为公开在线房：静默接管联机席位与房主身份，零打断当前手感
          this.match.syncRoomRoster(room, this.net.sid);
          if (this.ui?.scoreboardOpen) this.ui.setScoreboardOpen(true, this.match, this.ui.scoreboardInteractive);
          if (this.ui?.pauseOpen) this.ui.refreshPauseRoster(this.match);
        }
      },
      onRoomState: (room, notice) => {
        this.ui?.setCurrentRoom(room, this.net.sid, this.net.uid);
        if (notice) this.ui?.showToast(`✨ ${notice}`);
        if (this.mode === 'playing') {
          if (room.status === 'waiting') {
            this.mode = 'room';
            this._clearDragInputState();
            this.match.running = false;
            this.match.setFireHeld(false);
            this.match.setSpikeInteractHeld(false);
            this.fpsCtrl.detach();
            this.bots.clearBots();
            this.ui?.showRoomView(room, this.net.sid, this.net.uid);
          } else {
            this.match.syncRoomRoster(room, this.net.sid);
            if (this.ui?.scoreboardOpen) this.ui.setScoreboardOpen(true, this.match, this.ui.scoreboardInteractive);
            if (this.ui?.pauseOpen) this.ui.refreshPauseRoster(this.match);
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
      onMatchStart: (room, hotJoin) => {
        const mySlot = room.slots?.find((s) => s.isHuman && s.sid === this.net.sid);
        this.ui?.setCurrentRoom(room, this.net.sid, this.net.uid);
        this.ui?.setChatHistory(room.chat || []);
        this._startMatchInternal({
          mapId: room.mapId || 'dorms_core',
          mode: room.mode || 'tdm',
          teamSize: room.teamSize || 3,
          agentId: mySlot?.agentId || this.ui?.selectedAgentId || 'aero',
          difficulty: room.difficulty || 'veteran',
          playerTeam: mySlot?.team || 'atk',
          playerSlotKey: mySlot?.slotKey || 'atk_0',
          roomSlots: room.slots || null,
          isOnlineMatch: true,
          isOnlineHost: room.hostSid === this.net.sid,
          mySid: this.net.sid,
        });
        if (hotJoin) {
          this.ui?.showToast('⚡ 已中途替补 AI 接入战局！');
        }
      },
      onChat: (msg) => {
        if (!msg) return;
        this.ui?.appendChatMessage(msg);
        if (this.mode === 'playing' && msg.kind === 'sys' && msg.text) {
          this.ui?.showToast(msg.text);
        }
      },
      onRemoteState: (m) => {
        if (this.mode === 'playing') this.bots.applyRemoteState(m);
      },
      onRemoteFire: (m) => {
        if (this.mode === 'playing') this.match.handleRemoteFire(m);
      },
      onRemoteHit: (m) => {
        if (this.mode === 'playing') this.match.handleRemoteHit(m);
      },
      onHitAck: (m) => {
        if (this.mode === 'playing') this.match.handleHitAck(m);
      },
      onAuthoritativeVitals: (m) => {
        if (this.mode === 'playing') this.match.handleAuthoritativeVitals(m);
      },
      onAuthoritativeSnap: (m) => {
        if (this.mode === 'playing') this.match.handleAuthoritativeSnap(m);
      },
      onRemoteKill: (m) => {
        if (this.mode === 'playing') this.match.handleRemoteKill(m);
      },
      onRemoteSkill: (m) => {
        if (this.mode === 'playing') this.match.handleRemoteSkill(m);
      },
      onMatchSync: (m) => {
        if (this.mode === 'playing') this.match.applyHostMatchSync(m);
      },
      onError: (msg, raw) => {
        if (raw && (raw.code === 'PASSWORD_WRONG' || raw.code === 'PASSWORD_REQUIRED')) {
          this.ui?.showRoomPasswordError(raw.roomId || '', msg || '房间密码错误');
          return;
        }
        this.ui?.showToast(msg || '联机操作失败');
      },
    });

    // 无畏北航社团 WebRTC 实时语音频道客户端（支持自由麦 / 按住 V 键说话 / 自动降级仅收听）
    this.voice = new ShooterVoiceClient(this.net, {
      onStateChange: (snap) => this.ui?.setVoiceSnapshot(snap),
      onToast: (msg) => this.ui?.showToast(msg),
    });

    this.ui = new ShooterUI({
      onPreviewMap: (mapId) => this._switchLobbyPreviewMap(mapId),
      onStartMatch: (cfg) => this.startMatch(cfg),
      onRefreshRooms: () => this.net.requestRooms(),
      onCreateRoom: (cfg) => {
        if (!this.net.connected) {
          this.ui.showToast('当前未连接联机大厅，可直接使用「单人快速开战」');
          return;
        }
        this._lastRoomMeta = { title: cfg?.title || '', password: cfg?.password || '' };
        this.net.createRoom(cfg);
      },
      onJoinRoom: (roomId, agentId, password = '') => {
        if (!this.net.connected) {
          this.ui.showToast('联机大厅未连接，正在尝试重连...');
          this.net.connect();
          return;
        }
        this.net.joinRoom(roomId, agentId, undefined, password);
      },
      onLeaveRoom: () => {
        if (this.net.isInRoom()) {
          this.net.leaveRoom();
        } else {
          this.openLobby(this.previewMapId);
        }
      },
      onSwitchTeam: () => this.net.switchTeam(),
      onSelectRoomAgent: (agentId) => this.net.setAgent(agentId),
      onRoomStartMatch: () => this.net.startMatch(),
      onSendChat: (text, channel) => this._handleSendChat(text, channel),
      onSendLobbyChat: (text) => {
        const clean = String(text || '').trim().slice(0, 120);
        if (!clean) return;
        if (this.net.connected) {
          this.net.sendLobbyChat(clean);
        } else {
          this.ui?.appendLobbyChatMessage({
            id: Date.now(),
            kind: 'chat',
            fromSid: 0,
            fromName: this.getPlayerName(),
            text: `${clean}（当前未连接联机服，仅本地可见）`,
            ts: Date.now(),
          });
        }
      },
      onVoiceJoin: (channelId, channelName) => this.voice?.joinChannel(channelId, channelName),
      onVoiceLeave: () => this.voice?.leaveChannel({ notifyServer: true }),
      onVoiceToggleMute: () => this.voice?.toggleMute(),
      onVoiceToggleDeafen: () => this.voice?.toggleDeafen(),
      onVoiceToggleSpeaker: () => {
        const chId = this.net?.isInRoom() && this.net.roomId ? `room:${this.net.roomId}` : 'lobby_all';
        const chName = this.net?.isInRoom() && this.net.roomId ? `房间 ${this.net.roomId} 语音` : '大厅语音';
        this.voice?.toggleSpeakerSwitch(chId, chName);
      },
      onVoiceToggleMic: () => {
        const chId = this.net?.isInRoom() && this.net.roomId ? `room:${this.net.roomId}` : 'lobby_all';
        const chName = this.net?.isInRoom() && this.net.roomId ? `房间 ${this.net.roomId} 语音` : '大厅语音';
        this.voice?.toggleMicSwitch(chId, chName);
      },
      onVoiceTogglePtt: () => this.voice?.togglePttMode(),
      onBackToPlaza: (target = { mode: 'plaza' }) => {
        this.exitToCampus({ silent: true });
        const act = typeof window !== 'undefined' ? window.__campusRailActions : null;
        if (target?.mode === 'beijing1' && act?.openBeijing1) act.openBeijing1();
        else if (target?.mode === 'club_hub' && act?.openClubHub) act.openClubHub();
        else if (target?.mode === 'vh_studio' && act?.openVhStudio) act.openVhStudio();
        else if (target?.clubId && act?.openClub) act.openClub(target.clubId);
        else if (act?.openPlaza) act.openPlaza();
        else if (typeof window !== 'undefined' && typeof window.__openCampusForum === 'function') {
          window.__openCampusForum(target);
        }
      },
      onRailFriends: () => {
        window.__campusRailActions?.toggleFriends?.();
      },
      onRailProfile: () => {
        window.__campusRailActions?.openProfile?.('info');
      },
      onAddFriend: (targetUid, targetName) => this._handleAddFriend(targetUid, targetName),
      getFriendStatus: (uid) => this._friendStatus.get(Number(uid)) || '',
      onBackToLobby: () => {
        if (this.net.isInRoom()) {
          this.net.leaveRoom();
        }
        this.openLobby(this.previewMapId);
      },
      onExitCampus: () => this.exitToCampus(),
      onResume: () => this._tryResumePointerLock(true, false),
      onRequestLock: () => {
        if (this.fpsCtrl.pointerLockFailed) this._shownLockFallbackToast = false;
        this._tryResumePointerLock(true, true);
      },
      onTouchModeChange: () => {
        this._clearDragInputState();
        this.match.setFireHeld(false);
        this.weapons.setAds(false);
        this.fpsCtrl.clearInputState();
        if (this.mode === 'playing') {
          if (this.ui.isMobileTouchActive()) {
            this.fpsCtrl.exitPointerLock();
          } else {
            this._tryResumePointerLock(true, true);
          }
        }
      },
      onSensitivityChange: (sens) => {
        this.fpsCtrl.sensitivity = sens;
      },
      onBuyWeapon: (wpnId) => {
        this.match.dispatchAction({ type: 'buy_weapon', weaponId: wpnId });
        this.ui.refreshBuyPanel(this.match);
      },
      onBuyArmor: (arId) => {
        this.match.dispatchAction({ type: 'buy_armor', armorId: arId });
        this.ui.refreshBuyPanel(this.match);
      },
      onModalToggle: (anyModalOpen) => {
        this.fpsCtrl.allowLook = !anyModalOpen;
        if (anyModalOpen) {
          this._clearDragInputState();
          this.match.setFireHeld(false);
          this.weapons.setAds(false);
          this.fpsCtrl.clearInputState();
          this.fpsCtrl.exitPointerLock();
        }
      },
      onTouchMove: (nx, nz) => this.fpsCtrl.setTouchMove(nx, nz),
      onTouchLook: (dx, dy) => this.fpsCtrl.addTouchLook(dx, dy),
      onTouchFire: (down) => {
        this.audio.unlock();
        this.match.setFireHeld(down, false);
      },
      onTouchSpike: (held) => {
        this.audio.unlock();
        this.match.setSpikeInteractHeld(held);
      },
      onTouchAction: (act) => {
        this.audio.unlock();
        if (act === 'skillQ') this.match.dispatchAction({ type: 'cast_skill', key: 'Q' });
        else if (act === 'skillE') this.match.dispatchAction({ type: 'cast_skill', key: 'E' });
        else if (act === 'skillC') this.match.dispatchAction({ type: 'cast_skill', key: 'C' });
        else if (act === 'reload') this.match.dispatchAction({ type: 'reload' });
        else if (act === 'jump') this.fpsCtrl.triggerJump();
        else if (act === 'crouch') {
          const on = this.fpsCtrl.toggleTouchCrouch();
          this.ui.setTouchCrouchState(on);
        } else if (act === 'switchWpn') {
          const nextSlot = this.weapons.activeSlot === 1 ? 2 : 1;
          this.match.dispatchAction({ type: 'switch_slot', slot: nextSlot });
        } else if (act === 'ads') {
          const w = this.weapons.getActiveWeapon();
          if (w.altBurst) {
            this.match.setFireHeld(true, true);
            setTimeout(() => this.match.setFireHeld(false), 120);
          } else {
            this.weapons.setAds(!this.weapons.ads);
          }
        } else if (act === 'buy') this.ui.setBuyOpen(!this.ui.buyOpen, this.match);
        else if (act === 'pause') this.ui.setPauseOpen(!this.ui.pauseOpen, this.match.state.phase === 'ended', '', this.match);
        else if (act === 'scoreboard') this.ui.setScoreboardOpen(!this.ui.scoreboardOpen, this.match, true);
        else if (act === 'chat') this.ui.setChatInputOpen(!this.ui.chatInputOpen);
        else if (act === 'voice') this.ui.setVoiceTrayOpen(!this.ui.voiceTrayOpen);
        else if (act === 'bigmap') this.ui.setBigMapOpen(!this.ui.bigMapOpen);
      },
      onViewportSync: () => this._syncViewportNow?.(),
    });

    // 校园日常漫游实体全息战术入口门（位于公寓中心环岛旁，零新 Shader）
    this.portalGroup = null;
    this.portalPromptEl = null;
    this.nearPortal = false;
    this._buildCampusPortalGate();

    this._bindGameplayInput();
  }

  isActive() {
    return this.mode !== 'closed';
  }

  /**
   * 在公寓核心区中心环岛东口旁构建轻量化「北航战术演习全息门」（标准材质，0 新增着色器）
   */
  _buildCampusPortalGate() {
    const p = CAMPUS_SHOOTER_PORTAL;
    const baseY = this.getGroundY(p.x, p.z, 0.2) ?? 0.08;
    const g = new THREE.Group();
    g.name = 'BUAA_Shooter_CampusPortalGate';
    g.position.set(p.x, baseY, p.z);
    g.rotation.y = p.yaw;

    const matFrame = new THREE.MeshStandardMaterial({ color: 0x162a3a, roughness: 0.55, metalness: 0.35 });
    const matGold = new THREE.MeshBasicMaterial({ color: 0xe6c268 });
    const matCyan = new THREE.MeshBasicMaterial({
      color: 0x52c8f2,
      transparent: true,
      opacity: 0.32,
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
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 2.58), matCyan);
    curtain.position.set(0, 1.45, 0);

    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), matGold);
    diamond.position.set(0, 3.45, 0);
    this._portalDiamond = diamond;

    // 清晰门楣标牌 Sprite
    const cv = document.createElement('canvas');
    cv.width = 384; cv.height = 84;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = 'rgba(11, 23, 34, 0.90)';
    ctx.fillRect(4, 4, 376, 76);
    ctx.strokeStyle = '#e6c268';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 376, 76);
    ctx.fillStyle = '#52d6ff';
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUAA VALOR · 平行演习场', 192, 33);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.fillText('无畏北航 · 校园战术射击', 192, 65);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sign.position.set(0, 3.65, 0);
    sign.scale.set(2.85, 0.62, 1);

    g.add(base, pillarL, pillarR, topBar, trim, curtain, diamond, sign);
    this.campusScene.add(g);
    this.portalGroup = g;

    // 漫游靠近提示浮条（点击或按 F 均可进入）
    const tip = document.createElement('button');
    tip.type = 'button';
    tip.id = 'buaa-shooter-portal-tip';
    tip.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:42;padding:8px 16px;background:rgba(10,22,34,0.92);border:1px solid #e6c268;color:#f4fbff;font-size:13px;font-weight:700;border-radius:3px;cursor:pointer;display:none;font-family:"Microsoft YaHei",sans-serif;';
    tip.textContent = '◆ 靠近「无畏北航 · 战术射击全息门」— 按 [F] 或点击进入平行世界大厅';
    tip.addEventListener('click', () => this.openLobby('dorms_core'));
    document.body.appendChild(tip);
    this.portalPromptEl = tip;
  }

  /**
   * 在日常漫游中每帧更新全息门动效与玩家接近提示
   */
  updateCampusProximity(dt, uiLocked = false) {
    if (!SHOOTER_MODE_ENABLED) {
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
    if (!SHOOTER_MODE_ENABLED) return false;
    if (this.nearPortal && !this.isActive()) {
      this.openLobby('dorms_core');
      return true;
    }
    return false;
  }

  /**
   * 进入平行世界：3D 校园高空俯瞰战术大厅（自动连接 /__shooter 获取实时房间列表）
   */
  openLobby(mapId = 'dorms_core') {
    if (!SHOOTER_MODE_ENABLED) return;
    this.audio.unlock();
    this.clearCampusMovementKeys();

    if (this.mode === 'closed') {
      // 原子快照主校园日常状态，确保退出时 100% 无损恢复
      const hudNodes = this.getCampusHudNodes();
      this._campusSnapshot = {
        playerPos: this.player.position.clone(),
        playerYaw: this.player.facingYaw || 0,
        playerVisible: this.player.mesh ? this.player.mesh.visible : true,
        playerRootVisible: this.player.root ? this.player.root.visible : true,
        hudStates: hudNodes.map((el) => ({ el, disp: el.style.display })),
      };
      for (const item of this._campusSnapshot.hudStates) {
        item.el.style.display = 'none';
      }
      if (this.player.mesh) this.player.mesh.visible = false;
      if (this.player.root) this.player.root.visible = false;
      if (this.portalGroup) this.portalGroup.visible = false;
      if (this.portalPromptEl) this.portalPromptEl.style.display = 'none';
      // 通知联机层进入平行世界隔离（隐藏日常路人、暂停大地图上报）
      this.setParallelWorldMode(true);
      window.__campusRailActions?.closeAllBlades?.();
    }

    this.mode = 'lobby';
    this._clearDragInputState();
    this.match.running = false;
    this.match.setFireHeld(false);
    this.match.setSpikeInteractHeld(false);
    this.fpsCtrl.detach();
    this.bots.clearBots();

    this._switchLobbyPreviewMap(mapId || this.previewMapId || 'dorms_core');
    const me = this.getMe?.();
    this.ui.setNetConnection(this.net.connected, this.net.name || me?.name || this.getPlayerName(), this.net.uid || me?.id || 0);
    this.ui.showLobby();
    this._syncViewportNow?.();
    window.__campusRailActions?.syncBlades?.();

    if (!this.net.connected) {
      this.net.connect();
    } else {
      this.net.requestRooms();
    }
  }

  _switchLobbyPreviewMap(mapId) {
    const mapDef = SHOOTER_MAPS[mapId] || SHOOTER_MAPS.dorms_core;
    this.previewMapId = mapDef.id;
    if (mapDef.available) {
      this.world.mount(mapDef);
      this.world.setSitesVisible(false);
      this.world.setBuyBarriersActive(false);
    } else {
      this.world.unmount();
    }
    this.invalidateLobbyPreview();
    this.onWorldChanged?.();
  }

  /**
   * 单人快速开战（离线 AI 演习，或从结算页重开本局）
   */
  startMatch({ mapId = 'dorms_core', mode = 'tdm', teamSize = 3, agentId = 'aero', difficulty = 'veteran' }) {
    if (!SHOOTER_MODE_ENABLED) return;
    if (this.net.isInRoom() && this.net.isHost()) {
      this.net.startMatch();
      return;
    }
    if (this.net.isInRoom()) {
      this.net.leaveRoom();
    }
    this.ui.setChatHistory([]);
    this._startMatchInternal({
      mapId,
      mode,
      teamSize,
      agentId,
      difficulty,
      playerTeam: 'atk',
      playerSlotKey: 'atk_0',
      roomSlots: null,
      isOnlineMatch: false,
      isOnlineHost: false,
      mySid: 0,
      fromUserGesture: true,
    });
  }

  _startMatchInternal({
    mapId = 'dorms_core',
    mode = 'tdm',
    teamSize = 3,
    agentId = 'aero',
    difficulty = 'veteran',
    playerTeam = 'atk',
    playerSlotKey = 'atk_0',
    roomSlots = null,
    isOnlineMatch = false,
    isOnlineHost = false,
    mySid = 0,
    fromUserGesture = false,
  }) {
    // 兜底：若未经大厅直接启动对局，先快照并隐藏主校园 HUD 与人物，防止界面穿透重叠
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
    if (!mapDef.available) return;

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
      teamSize,
      agentId,
      difficulty,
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

    this.ui.showMatchHUD(this.match);
    this._syncViewportNow?.();
    if (!isOnlineMatch && !this.net.connected) {
      this.net.connect();
    }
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
      // 单人演习模式下本地回显聊天记录，方便体验打字交互
      this.ui.appendChatMessage({
        id: Date.now(),
        kind: 'chat',
        channel,
        fromSid: 0,
        fromUid: this.match.player.uid || 0,
        fromName: this.match.player.name || this.getPlayerName(),
        fromTeam: this.match.player.team || 'atk',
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
        body: JSON.stringify({ targetUserId: uid, note: '来自无畏北航对战房间' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const st = data.autoAccepted || data.status === 'accepted' ? 'accepted' : 'pending';
        this._friendStatus.set(uid, st);
        this.ui.showToast(st === 'accepted' ? `已与「${targetName}」互加好友！` : `已向「${targetName}」发送好友申请！`);
      } else if (res.status === 409) {
        const already = String(data.error || '').includes('已是好友');
        this._friendStatus.set(uid, already ? 'accepted' : 'pending');
        this.ui.showToast(data.error || '已是好友或已发送过申请');
      } else if (res.status === 401) {
        this.ui.showToast('请先在主校园登录账号，再添加对方为好友');
      } else {
        this.ui.showToast(data.error || '好友申请发送失败');
      }
    } catch {
      this.ui.showToast('网络异常，好友申请发送失败');
    }
    if (this.mode === 'room') this.ui.renderRoomView();
    if (this.ui.scoreboardOpen) this.ui.setScoreboardOpen(true, this.match, this.ui.scoreboardInteractive);
    if (this.ui.pauseOpen) this.ui.refreshPauseRoster(this.match);
  }

  /**
   * 彻底退出平行世界并 100% 无损恢复日常校园漫游
   */
  exitToCampus({ silent = false } = {}) {
    if (this.mode === 'closed') return;
    this._disposeLobbyShowcase();
    this._lastRoomMeta = null;
    this.mode = 'closed';
    this._clearDragInputState();
    window.__campusRailActions?.syncBlades?.();
    this.voice?.leaveChannel({ notifyServer: true });
    this.net.disconnect();
    this.match.running = false;
    this.match.setFireHeld(false);
    this.match.setSpikeInteractHeld(false);
    this.fpsCtrl.detach();
    this.bots.clearBots();
    this.world.unmount();
    this.ui.hideAll();

    if (this._campusSnapshot) {
      this.player.position.copy(this._campusSnapshot.playerPos);
      if (this.player.root) {
        this.player.root.visible = this._campusSnapshot.playerRootVisible ?? true;
      }
      if (this.player.mesh) {
        this.player.mesh.visible = this._campusSnapshot.playerVisible;
        this.player.mesh.position.copy(this._campusSnapshot.playerPos);
      }
      for (const item of this._campusSnapshot.hudStates) {
        item.el.style.display = item.disp;
      }
      this._campusSnapshot = null;
    }
    if (this.portalGroup) this.portalGroup.visible = true;
    this.setParallelWorldMode(false);
    if (!silent) this.showCampusBanner('已退出平行战区 · 欢迎回到北航日常校园');
  }

  _clearDragInputState(stopFpsDrag = true) {
    const di = this._dragInput;
    if (di) {
      if (di.leftTimer) {
        clearTimeout(di.leftTimer);
        di.leftTimer = 0;
      }
      di.leftPending = false;
      di.leftMoved = false;
      di.leftFired = false;
      di.rightPending = false;
      di.rightMoved = false;
      di.rightAltBurstHeld = false;
    }
    if (stopFpsDrag) this.fpsCtrl?.stopDragLook?.();
  }

  _tryResumePointerLock(fromUserGesture = true, forceRetry = false) {
    if (this.mode !== 'playing' || this.ui.isMobileTouchActive()) return;
    if (this.match?.state?.phase === 'ended') return;
    if (!forceRetry && this.fpsCtrl.pointerLockFailed) return;
    this.fpsCtrl.requestPointerLock({ fromUserGesture });
  }

  _triggerRightClickAction(holdForBurst = false) {
    const w = this.weapons.getActiveWeapon();
    if (w.altBurst) {
      this.match.setFireHeld(true, true);
      if (holdForBurst) {
        this._dragInput.rightAltBurstHeld = true;
      } else {
        this.match.setFireHeld(false);
      }
    } else {
      this.weapons.setAds(!this.weapons.ads);
    }
  }

  _bindGameplayInput() {
    const dom = this.renderer.domElement;
    const isGameplayInputActive = () => (
      this.mode === 'playing' &&
      !this.ui.buyOpen &&
      !this.ui.pauseOpen &&
      !this.ui.bigMapOpen &&
      !this.ui.chatInputOpen &&
      !this.ui.voiceTrayOpen &&
      !this.ui.scoreboardInteractive &&
      !this.ui.isMobileTouchActive()
    );

    dom.addEventListener('pointerdown', (e) => {
      if (!isGameplayInputActive() || e.isPrimary === false) return;
      if (e.pointerType === 'touch') {
        this._lastTouchPointerTs = performance.now();
        e.preventDefault();
        this.audio.unlock();
        if (!this.fpsCtrl.pointerLocked) {
          this.fpsCtrl.startDragLook(e.clientX, e.clientY, e.pointerId);
        }
        return;
      }
      if (!this.fpsCtrl.pointerLocked) {
        this.fpsCtrl.startDragLook(e.clientX, e.clientY, e.pointerId);
      }
    });

    dom.addEventListener('mousedown', (e) => {
      if (!isGameplayInputActive()) return;
      if (this._lastTouchPointerTs && performance.now() - this._lastTouchPointerTs < 650) return;
      this.audio.unlock();

      if (this.fpsCtrl.pointerLocked) {
        if (e.button === 0) this.match.setFireHeld(true, false);
        else if (e.button === 2) this._triggerRightClickAction(true);
        return;
      }

      if (!this.fpsCtrl.pointerLockFailed) {
        this.fpsCtrl.requestPointerLock({ fromUserGesture: true });
      }
      if (!this.fpsCtrl.pointerLocked && !this.fpsCtrl._draggingFallback) {
        this.fpsCtrl.startDragLook(e.clientX, e.clientY, null);
      }

      const di = this._dragInput;
      if (e.button === 0) {
        if (this.fpsCtrl.pointerLockFailed && !(e.buttons & 2)) {
          if (di.leftTimer) clearTimeout(di.leftTimer);
          di.leftPending = true;
          di.leftStartX = e.clientX;
          di.leftStartY = e.clientY;
          di.leftMoved = false;
          di.leftFired = false;
          di.leftTimer = setTimeout(() => {
            di.leftTimer = 0;
            if (!di.leftPending || di.leftMoved || !isGameplayInputActive() || this.fpsCtrl.pointerLocked) return;
            di.leftFired = true;
            this.match.setFireHeld(true, false);
          }, 140);
        } else {
          di.leftPending = false;
          di.leftFired = true;
          this.match.setFireHeld(true, false);
        }
      } else if (e.button === 2) {
        di.rightPending = true;
        di.rightStartX = e.clientX;
        di.rightStartY = e.clientY;
        di.rightMoved = false;
      }
    });

    const updateDragThreshold = (clientX, clientY) => {
      if (this.mode !== 'playing' || this.fpsCtrl.pointerLocked) return;
      const di = this._dragInput;
      if (di.leftPending && !di.leftMoved && Math.hypot(clientX - di.leftStartX, clientY - di.leftStartY) >= 5) {
        di.leftMoved = true;
        if (di.leftTimer) {
          clearTimeout(di.leftTimer);
          di.leftTimer = 0;
        }
      }
      if (di.rightPending && !di.rightMoved && Math.hypot(clientX - di.rightStartX, clientY - di.rightStartY) >= 5) {
        di.rightMoved = true;
      }
    };
    window.addEventListener('pointermove', (e) => updateDragThreshold(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => updateDragThreshold(e.clientX, e.clientY));

    window.addEventListener('mouseup', (e) => {
      if (this.mode !== 'playing') return;
      const di = this._dragInput;
      if (this.fpsCtrl._dragPointerId == null && !(e.buttons & 7)) {
        this.fpsCtrl.stopDragLook();
      }
      if (e.button === 0) {
        if (di.leftTimer) {
          clearTimeout(di.leftTimer);
          di.leftTimer = 0;
        }
        if (di.leftPending && !di.leftMoved && !di.leftFired && !this.fpsCtrl.pointerLocked && isGameplayInputActive()) {
          this.match.setFireHeld(true, false);
          this.match.setFireHeld(false);
        } else {
          this.match.setFireHeld(false);
        }
        di.leftPending = false;
        di.leftMoved = false;
        di.leftFired = false;
      } else if (e.button === 2) {
        if (di.rightPending && !di.rightMoved && !this.fpsCtrl.pointerLocked && isGameplayInputActive()) {
          this._triggerRightClickAction(false);
        } else if (di.rightAltBurstHeld) {
          this.match.setFireHeld(false);
        }
        di.rightPending = false;
        di.rightMoved = false;
        di.rightAltBurstHeld = false;
      }
    });

    window.addEventListener('pointercancel', () => {
      if (this.mode !== 'playing') return;
      this._clearDragInputState();
      this.match.setFireHeld(false);
    });
    window.addEventListener('blur', () => {
      if (this.mode !== 'playing') return;
      this._clearDragInputState();
      this.match.setFireHeld(false);
    });

    dom.addEventListener('contextmenu', (e) => {
      if (this.mode === 'playing') e.preventDefault();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isActive()) return;

      const activeTag = document.activeElement?.tagName;
      const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA';

      // 全局 V 键语音控制（自由麦静音切换 / PTT 按住说话；打字时不触发）
      if (e.code === 'KeyV' && !isTyping && !this.ui.chatInputOpen) {
        if (this.voice?.isInVoice()) {
          e.preventDefault();
          if (this.voice.pttMode) {
            this.voice.setPttHeld(true);
          } else if (!e.repeat) {
            this.voice.toggleMute();
          }
          return;
        } else if (this.mode === 'playing' && !e.repeat) {
          e.preventDefault();
          const chId = this.net?.isInRoom() && this.net.roomId ? `room:${this.net.roomId}` : 'lobby_all';
          const chName = this.net?.isInRoom() && this.net.roomId ? `房间 ${this.net.roomId} 语音` : '大厅语音';
          this.voice?.toggleMicSwitch(chId, chName);
          return;
        }
      }

      // 大厅与等待房态
      if (this.mode === 'lobby' || this.mode === 'room') {
        if (e.code === 'Escape') {
          e.preventDefault();
          if (isTyping) {
            document.activeElement.blur();
            return;
          }
          if (this.mode === 'room') {
            if (this.net.isInRoom()) this.net.leaveRoom();
            else this.openLobby(this.previewMapId);
          } else {
            this.exitToCampus();
          }
        }
        return;
      }

      // 局内打字聊天框打开时，仅 ESC 关闭输入框，其余交由输入框自身处理
      if (this.ui.chatInputOpen || isTyping) {
        if (e.code === 'Escape' && this.ui.chatInputOpen) {
          e.preventDefault();
          this.ui.setChatInputOpen(false);
          this._tryResumePointerLock(true, false);
        }
        return;
      }

      // 局内回车 / T 键打开文字聊天
      if ((e.code === 'Enter' || e.code === 'KeyT') && !this.ui.buyOpen && !this.ui.pauseOpen && !this.ui.bigMapOpen) {
        e.preventDefault();
        this.ui.setChatInputOpen(true);
        return;
      }

      // F2 切换可点击的双方名单/加好友战绩板
      if (e.code === 'F2' && !this.ui.buyOpen && !this.ui.pauseOpen && !this.ui.bigMapOpen) {
        e.preventDefault();
        const next = !(this.ui.scoreboardOpen && this.ui.scoreboardInteractive);
        this.ui.setScoreboardOpen(next, this.match, next);
        if (!next) this._tryResumePointerLock(true, false);
        return;
      }

      // 对战态快捷键（严防穿透至主校园快捷键）
      if (e.code === 'Tab') {
        e.preventDefault();
        if (!this.ui.buyOpen && !this.ui.pauseOpen && !this.ui.bigMapOpen) {
          this.ui.setScoreboardOpen(true, this.match, false);
        }
        return;
      }
      if (e.code === 'KeyM' || e.code === 'CapsLock') {
        e.preventDefault();
        if (this.ui.buyOpen || this.ui.pauseOpen) return;
        const next = !this.ui.bigMapOpen;
        this.ui.setBigMapOpen(next);
        if (!next) this._tryResumePointerLock(true, false);
        return;
      }
      if (this.ui.bigMapOpen) {
        if (e.code === 'Equal' || e.code === 'NumpadAdd') {
          e.preventDefault();
          this.ui.adjustBigMapZoom(0.3);
          return;
        }
        if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          this.ui.adjustBigMapZoom(-0.3);
          return;
        }
        if (e.code === 'Digit0' || e.code === 'Numpad0') {
          e.preventDefault();
          this.ui.adjustBigMapZoom(1.0, true);
          return;
        }
      }
      if (e.code === 'KeyB') {
        e.preventDefault();
        if (this.ui.pauseOpen) return;
        if (!this.ui.buyOpen && !this.match.canBuyNow()) {
          this.ui.showToast('当前处于交火阶段，仅在备战期或死斗模式可打开军械库');
          return;
        }
        this.ui.setBuyOpen(!this.ui.buyOpen, this.match);
        if (!this.ui.buyOpen) this._tryResumePointerLock(true, false);
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.ui.voiceTrayOpen) {
          this.ui.setVoiceTrayOpen(false);
          this._tryResumePointerLock(true, false);
        } else if (this.ui.scoreboardOpen && this.ui.scoreboardInteractive) {
          this.ui.setScoreboardOpen(false);
          this._tryResumePointerLock(true, false);
        } else if (this.ui.bigMapOpen) {
          this.ui.setBigMapOpen(false);
          this._tryResumePointerLock(true, false);
        } else if (this.ui.buyOpen) {
          this.ui.setBuyOpen(false);
          this._tryResumePointerLock(true, false);
        } else {
          const next = !this.ui.pauseOpen;
          this.ui.setPauseOpen(next, this.match.state.phase === 'ended', '', this.match);
          if (!next) this._tryResumePointerLock(true, false);
        }
        return;
      }

      if (this.ui.buyOpen || this.ui.pauseOpen || this.ui.bigMapOpen || this.ui.scoreboardInteractive) return;

      if (e.code === 'KeyR') this.match.dispatchAction({ type: 'reload' });
      else if (e.code === 'Digit1') this.match.dispatchAction({ type: 'switch_slot', slot: 1 });
      else if (e.code === 'Digit2') this.match.dispatchAction({ type: 'switch_slot', slot: 2 });
      else if (e.code === 'KeyQ') this.match.dispatchAction({ type: 'cast_skill', key: 'Q' });
      else if (e.code === 'KeyE') this.match.dispatchAction({ type: 'cast_skill', key: 'E' });
      else if (e.code === 'KeyC') this.match.dispatchAction({ type: 'cast_skill', key: 'C' });
      else if (e.code === 'Digit4') this.match.setSpikeInteractHeld(true);
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyV' && this.voice?.isInVoice() && this.voice.pttMode) {
        this.voice.setPttHeld(false);
      }
      if (this.mode !== 'playing') return;
      if (e.code === 'Tab' && !this.ui.scoreboardInteractive) {
        this.ui.setScoreboardOpen(false);
      } else if (e.code === 'Digit4') {
        this.match.setSpikeInteractHeld(false);
      }
    });

    let viewportSyncTimers = [];
    let viewportSyncRaf = 0;
    const clearViewportSyncSchedule = () => {
      if (viewportSyncRaf) {
        cancelAnimationFrame(viewportSyncRaf);
        viewportSyncRaf = 0;
      }
      while (viewportSyncTimers.length) {
        clearTimeout(viewportSyncTimers.pop());
      }
    };
    const syncViewportNow = () => {
      if (!this.isActive()) return;
      const vp = this.ui?._getViewportSize ? this.ui._getViewportSize() : {
        w: Math.max(1, window.innerWidth || document.documentElement?.clientWidth || 1),
        h: Math.max(1, window.innerHeight || document.documentElement?.clientHeight || 1),
      };
      const w = vp.w;
      const h = Math.max(1, vp.h);
      this.lobbyCamera.aspect = w / h;
      this.lobbyCamera.updateProjectionMatrix();
      this.fpsCtrl.resize(w, h);
      this.weapons.resize(w, h);
      this.ui.syncOrientationGate();
    };
    this._syncViewportNow = syncViewportNow;
    const scheduleViewportSync = (delays = [100], signalSource = '') => {
      if (signalSource) this.ui?.handleOrientationSignal?.(signalSource);
      if (!this.isActive()) return;
      syncViewportNow();
      clearViewportSyncSchedule();
      viewportSyncRaf = requestAnimationFrame(() => {
        viewportSyncRaf = 0;
        syncViewportNow();
      });
      for (const ms of delays) {
        viewportSyncTimers.push(setTimeout(() => {
          syncViewportNow();
        }, ms));
      }
    };
    window.addEventListener('resize', () => scheduleViewportSync([100]));
    window.addEventListener('orientationchange', () => scheduleViewportSync([100, 300], 'orientationchange'));
    if (typeof screen !== 'undefined' && screen?.orientation?.addEventListener) {
      screen.orientation.addEventListener('change', () => scheduleViewportSync([100, 300], 'screen.orientation'));
    }
    if (window.visualViewport?.addEventListener) {
      window.visualViewport.addEventListener('resize', () => scheduleViewportSync([100]));
    }
    const landscapeMql = window.matchMedia?.('(orientation: landscape)');
    if (landscapeMql) {
      const onMqlChange = () => scheduleViewportSync([100, 300], 'matchMedia');
      if (typeof landscapeMql.addEventListener === 'function') {
        landscapeMql.addEventListener('change', onMqlChange);
      } else if (typeof landscapeMql.addListener === 'function') {
        landscapeMql.addListener(onMqlChange);
      }
    }
    window.addEventListener('pageshow', () => scheduleViewportSync([120]));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleViewportSync([120]);
    });
    document.addEventListener('fullscreenchange', () => scheduleViewportSync([120, 350]));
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
    sc.shotTime = 0;
    sc.fade = 0;
    sc.fadeActive = false;
    sc.nextCaptured = false;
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
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D tCurr;
          uniform sampler2D tNext;
          uniform vec4 uXformCurr;
          uniform vec4 uXformNext;
          uniform float uFade;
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
          }
        `,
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
    const targetNear = THREE.MathUtils.clamp(
      Math.max(4.0, Math.min(camDist * 0.10, Math.max(0, h - 46) * 0.48)),
      4.0,
      36.0
    );
    const targetFar = Math.max(1150, camDist + 950);
    if (Math.abs(this.lobbyCamera.near - targetNear) > 0.05 || Math.abs(this.lobbyCamera.far - targetFar) > 1.0) {
      this.lobbyCamera.near = targetNear;
      this.lobbyCamera.far = targetFar;
      this.lobbyCamera.updateProjectionMatrix();
    }
    this.lobbyCamera.updateMatrixWorld();
  }

  _captureLobbyShot(mapDef, shotSpec, targetRT, dt) {
    this._positionLobbyCameraForShot(mapDef, shotSpec);
    if (this.onBeforeRenderFrame) {
      this.onBeforeRenderFrame(this.lobbyCamera, this._elapsed, dt);
    }
    const prevRts = this.pixelPass.renderToScreen;
    try {
      this.pixelPass.renderToScreen = false;
      this.pixelPass.render(this.renderer, this.lobbyCamera, targetRT);
    } catch (err) {
      console.error('[ShooterLobbyCapture] fallback:', err);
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

    // 极老 GPU 走直出兜底时回退为慢速实时直出，零黑屏风险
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
    const stateKey = `${w}x${h}|${this.previewMapId}|${this.pixelPass.qualityTier}|${tm ? `${tm.x.toFixed(1)},${tm.y.toFixed(1)},${tm.z.toFixed(1)}` : 'd'}`;

    const SHOT_DUR = 13.5;
    const FADE_DUR = 2.0;

    if (sc.stateKey !== stateKey || !sc.rtA || !sc.rtB) {
      this._ensureLobbyShowcase(w, h);
      sc.stateKey = stateKey;
      sc.shotTime = 0;
      sc.fade = 0;
      sc.fadeActive = false;
      sc.nextCaptured = false;
      const currRT = sc.activeSlot === 0 ? sc.rtA : sc.rtB;
      this._captureLobbyShot(mapDef, sc.shots[sc.shotIdx % sc.shots.length], currRT, dt);
    } else {
      sc.shotTime += dt;
      // 即将切景前 2.2 秒懒拍下一机位（每 13.5 秒仅拍 1 帧，平时完全 0 3D 场景开销！）
      if (!sc.nextCaptured && sc.shotTime >= SHOT_DUR - FADE_DUR - 0.15) {
        const nextIdx = (sc.shotIdx + 1) % sc.shots.length;
        const nextRT = sc.activeSlot === 0 ? sc.rtB : sc.rtA;
        this._captureLobbyShot(mapDef, sc.shots[nextIdx], nextRT, dt);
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

    const currRT = sc.activeSlot === 0 ? sc.rtA : sc.rtB;
    const nextRT = sc.activeSlot === 0 ? sc.rtB : sc.rtA;
    const u = sc.mat.uniforms;
    u.tCurr.value = currRT.texture;
    u.tNext.value = nextRT.texture;
    u.uXformCurr.value.set(1.0 / zCurr, pxCurr, pyCurr, 0);
    u.uXformNext.value.set(1.0 / zNext, pxNext, pyNext, 0);
    u.uFade.value = sc.fadeActive ? sc.fade : 0.0;

    this.renderer.setRenderTarget(null);
    sc.quad.render(this.renderer);
    this.pixelPass.lastSceneCalls = 1;
    this.pixelPass.lastSceneTris = 2;
  }

  /**
   * 平行世界每帧主循环（由 main.js 在 animate() 中接管调用）
   */
  updateAndRender(dt) {
    if (!this.isActive()) return;
    this._elapsed += dt;

    if (this.mode === 'lobby' || this.mode === 'room') {
      this._updateAndRenderLobbyShowcase(dt);
      return;
    }

    let renderCam = this.lobbyCamera;

    if (this.mode === 'playing') {
      // 单人模式按 ESC 暂停演算；多人联机房间保持实时同步不冻结战局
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
            pitch: this.fpsCtrl.pitch,
            crouch: p.crouching ? 1 : 0,
            moving: this.fpsCtrl.getHorizontalSpeed() > 0.35 ? 1 : 0,
            aiming: this.weapons.ads || this.match._fireHeld ? 1 : 0,
            weaponId: this.weapons.getActiveWeaponId(),
            hp: Math.ceil(p.hp),
            shield: Math.ceil(p.shield),
            alive: p.alive ? 1 : 0,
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
      this.ui.updateHUD(dt, this.match, this.fpsCtrl, this.weapons, this.agents, this.world);
      renderCam = this.fpsCtrl.camera;
    }

    // 同步主场景太阳阴影与天空云，复用现有 CampusPixelPass（0 新增自定义 Shader！）
    if (this.onBeforeRenderFrame) {
      this.onBeforeRenderFrame(renderCam, this._elapsed, dt);
    }

    try {
      this.pixelPass.render(this.renderer, renderCam);
    } catch (err) {
      console.error('[ShooterRender] fallback:', err);
      this.renderer.render(this.campusScene, renderCam);
    }

    // 局内叠绘第一人称前景水彩枪模（清深防穿墙）
    if (this.mode === 'playing' && this.match.player.alive) {
      this.weapons.renderViewModel(this.renderer);
    }
  }
}
