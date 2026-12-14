/**
 * 《猫鼠北航 · BUAA CAT & MOUSE》前端多人联机房间客户端（连接 /__shooter）
 * - 负责大厅房间列表、建房/加房/换阵营、局内外文字聊天、实时位姿/捕获/营救/饮料刷卡饮用/技能/空投同步
 * - 支持热替补 AI：真人随时加入等待中或进行中的房间，自动替代 1 名 AI
 */

export class ShooterNetClient {
  constructor(handlers = {}) {
    this.h = handlers;
    this.ws = null;
    this.connected = false;
    this.sid = 0;
    this.uid = 0;
    this.gid = '';
    this.name = '北航同学';
    this.rooms = [];
    this.currentRoom = null;
    this._hbTimer = null;
    this._reconnTimer = null;
    this._wantConnected = false;
  }

  connect() {
    this._wantConnected = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/__shooter`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.connected = true;
        this._startHeartbeat();
        this.h.onConnChange?.(true);
      };
      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch { return; }
        this._handleMsg(m);
      };
      ws.onclose = () => {
        this.connected = false;
        this.currentRoom = null;
        this._stopHeartbeat();
        this.ws = null;
        this.h.onConnChange?.(false);
        if (this._wantConnected) {
          clearTimeout(this._reconnTimer);
          this._reconnTimer = setTimeout(() => {
            if (this._wantConnected) this.connect();
          }, 2500);
        }
      };
      ws.onerror = () => {
        try { ws.close(); } catch {}
      };
    } catch {
      this.connected = false;
      this.h.onConnChange?.(false);
    }
  }

  disconnect() {
    this._wantConnected = false;
    clearTimeout(this._reconnTimer);
    this._stopHeartbeat();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN && this.currentRoom) {
          this.send({ t: 'leave_room' });
        }
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    this.connected = false;
    this.currentRoom = null;
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    this._hbTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({ t: 'hb' });
      }
    }, 25000);
  }

  _stopHeartbeat() {
    if (this._hbTimer) {
      clearInterval(this._hbTimer);
      this._hbTimer = null;
    }
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  isInRoom() {
    return !!(this.connected && this.currentRoom);
  }

  isHost() {
    return !!(this.currentRoom && this.currentRoom.hostSid === this.sid);
  }

  getMySlot() {
    if (!this.currentRoom || !this.currentRoom.slots) return null;
    return this.currentRoom.slots.find((s) => s.sid === this.sid) || null;
  }

  requestRooms() { return this.send({ t: 'list_rooms' }); }
  quickPlay(cfg) { return this.send({ t: 'quick_play', ...cfg }); }
  createRoom(cfg) { return this.send({ t: 'create_room', ...cfg }); }
  publishLiveRoom(cfg) { return this.send({ t: 'publish_live_room', ...cfg }); }
  joinRoom(roomId, team, password = '') {
    return this.send({ t: 'join_room', roomId, team, password: String(password || '') });
  }
  leaveRoom() { return this.send({ t: 'leave_room' }); }
  switchTeam() { return this.send({ t: 'switch_team' }); }
  updateConfig(cfg) { return this.send({ t: 'update_config', ...cfg }); }
  startMatch() { return this.send({ t: 'start_match' }); }
  replayMatch() { return this.send({ t: 'replay_match' }); }
  backToWaiting() { return this.send({ t: 'back_to_waiting' }); }
  sendChat(text, channel = 'all') { return this.send({ t: 'chat', text, channel }); }
  sendLobbyChat(text) { return this.send({ t: 'lobby_chat', text }); }
  sendState(st) { return this.send({ t: 'p_state', ...st }); }
  sendTag(ev) { return this.send({ t: 'p_tag', ...ev }); }
  sendRescue(ev) { return this.send({ t: 'p_rescue', ...ev }); }
  sendDrink(ev) { return this.send({ t: 'p_drink', ...ev }); }
  sendSkill(ev) { return this.send({ t: 'p_skill', ...ev }); }
  sendMatchSync(ev) { return this.send({ t: 'sync_match', ...ev }); }

  _handleMsg(m) {
    if (!m || !m.t) return;
    if (m.t === 'welcome') {
      this.sid = m.sid;
      this.uid = m.uid || 0;
      this.gid = m.gid || '';
      this.name = m.name || this.name;
      this.rooms = Array.isArray(m.rooms) ? m.rooms : [];
      this.h.onWelcome?.(m);
      this.h.onRoomsList?.(this.rooms);
      if (Array.isArray(m.lobbyChat)) this.h.onLobbyChatHistory?.(m.lobbyChat);
    } else if (m.t === 'rooms') {
      this.rooms = Array.isArray(m.list) ? m.list : [];
      this.h.onRoomsList?.(this.rooms);
    } else if (m.t === 'lobby_chat') {
      if (m.msg) this.h.onLobbyChat?.(m.msg);
    } else if (m.t === 'room_joined') {
      this.currentRoom = m.room;
      this.h.onRoomJoined?.(m.room);
    } else if (m.t === 'room_state') {
      this.currentRoom = m.room;
      this.h.onRoomState?.(m.room, m.notice || '');
    } else if (m.t === 'room_left') {
      this.currentRoom = null;
      this.h.onRoomLeft?.();
    } else if (m.t === 'match_start') {
      this.currentRoom = m.room;
      this.h.onMatchStart?.(m.room, {
        hotJoin: !!m.hotJoin,
        autoCreated: !!m.autoCreated,
        isReplay: !!m.isReplay,
        phase: m.phase || '',
        phaseTimer: m.phaseTimer,
      });
    } else if (m.t === 'chat') {
      if (this.currentRoom && m.msg) {
        if (!Array.isArray(this.currentRoom.chat)) this.currentRoom.chat = [];
        this.currentRoom.chat.push(m.msg);
        if (this.currentRoom.chat.length > 50) this.currentRoom.chat.shift();
      }
      this.h.onChat?.(m.msg);
    } else if (m.t === 'p_state') {
      this.h.onRemoteState?.(m);
    } else if (m.t === 'p_tag') {
      this.h.onRemoteTag?.(m);
    } else if (m.t === 'p_rescue') {
      this.h.onRemoteRescue?.(m);
    } else if (m.t === 'p_drink') {
      this.h.onRemoteDrink?.(m);
    } else if (m.t === 'p_skill') {
      this.h.onRemoteSkill?.(m);
    } else if (m.t === 'sync_match') {
      this.h.onMatchSync?.(m);
    } else if (m.t === 'err') {
      this.h.onError?.(m.m || '联机操作失败', m);
    }
  }
}
