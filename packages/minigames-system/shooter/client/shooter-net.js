/**
 * 《航迹协议 · BUAA VALOR》前端独立多人联机房间客户端（连接 /__shooter）
 * - 负责大厅房间列表、建房/加房/换阵营/选特工、局内外打字聊天、实时状态/开火/命中/击杀/技能/空投同步
 * - 支持热替补 AI：真人随时加入等待中或交火中的房间，自动替代对应席位 AI
 */

export class ShooterNetClient {
  constructor(handlers = {}) {
    this.h = handlers;
    this.ws = null;
    this.connected = false;
    this.sid = 0;
    this.uid = 0;
    this.gid = '';
    this.name = '北航特工';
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
  createRoom(cfg) { return this.send({ t: 'create_room', ...cfg }); }
  publishLiveRoom(cfg) { return this.send({ t: 'publish_live_room', ...cfg }); }
  joinRoom(roomId, agentId, team, password = '') {
    return this.send({ t: 'join_room', roomId, agentId, team, password: String(password || '') });
  }
  leaveRoom() { return this.send({ t: 'leave_room' }); }
  switchTeam() { return this.send({ t: 'switch_team' }); }
  setAgent(agentId) { return this.send({ t: 'set_agent', agentId }); }
  updateConfig(cfg) { return this.send({ t: 'update_config', ...cfg }); }
  startMatch() { return this.send({ t: 'start_match' }); }
  backToWaiting() { return this.send({ t: 'back_to_waiting' }); }
  sendChat(text, channel = 'all') { return this.send({ t: 'chat', text, channel }); }
  sendLobbyChat(text) { return this.send({ t: 'lobby_chat', text }); }
  joinVoice(channelId, muted = false) { return this.send({ t: 'voice_join', channelId, muted: !!muted }); }
  leaveVoice() { return this.send({ t: 'voice_leave' }); }
  sendVoiceState(muted, speaking) { return this.send({ t: 'voice_state', muted: !!muted, speaking: !!speaking }); }
  sendVoiceSignal(toSid, kind, data) { return this.send({ t: 'voice_signal', toSid, kind, ...data }); }
  sendState(st) { return this.send({ t: 'p_state', ...st }); }
  sendFire(ev) { return this.send({ t: 'p_fire', ...ev }); }
  sendHit(ev) { return this.send({ t: 'p_hit', ...ev }); }
  sendAiDamage(ev) { return this.send({ t: 'p_ai_dmg', ...ev }); }
  sendDrink(ev) { return this.send({ t: 'p_drink', ...ev }); }
  sendBuyArmor(armorId) { return this.send({ t: 'p_buy_armor', armorId }); }
  sendRoundReset(ev) { return this.send({ t: 'round_reset', ...ev }); }
  sendKill(ev) { return this.send({ t: 'p_kill', ...ev }); }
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
      if (Array.isArray(m.voiceChannels)) this.h.onVoiceChannels?.(m.voiceChannels);
      if (Array.isArray(m.lobbyChat)) this.h.onLobbyChatHistory?.(m.lobbyChat);
    } else if (m.t === 'rooms') {
      this.rooms = Array.isArray(m.list) ? m.list : [];
      this.h.onRoomsList?.(this.rooms);
    } else if (m.t === 'lobby_chat') {
      if (m.msg) this.h.onLobbyChat?.(m.msg);
    } else if (m.t === 'voice_channels') {
      if (Array.isArray(m.channels)) this.h.onVoiceChannels?.(m.channels);
    } else if (m.t === 'voice_joined') {
      this.h.onVoiceJoined?.(m.channelId, Array.isArray(m.peers) ? m.peers : []);
    } else if (m.t === 'voice_left') {
      this.h.onVoiceLeft?.();
    } else if (m.t === 'voice_peer_joined') {
      if (m.peer) this.h.onVoicePeerJoined?.(m.channelId, m.peer);
    } else if (m.t === 'voice_peer_left') {
      this.h.onVoicePeerLeft?.(m.channelId, m.sid);
    } else if (m.t === 'voice_peer_state') {
      this.h.onVoicePeerState?.(m);
    } else if (m.t === 'voice_signal') {
      this.h.onVoiceSignal?.(m);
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
      this.h.onMatchStart?.(m.room, !!m.hotJoin);
    } else if (m.t === 'chat') {
      if (this.currentRoom && m.msg) {
        if (!Array.isArray(this.currentRoom.chat)) this.currentRoom.chat = [];
        this.currentRoom.chat.push(m.msg);
        if (this.currentRoom.chat.length > 50) this.currentRoom.chat.shift();
      }
      this.h.onChat?.(m.msg);
    } else if (m.t === 'p_state') {
      this.h.onRemoteState?.(m);
    } else if (m.t === 'p_fire') {
      this.h.onRemoteFire?.(m);
    } else if (m.t === 'p_hit') {
      this.h.onRemoteHit?.(m);
    } else if (m.t === 'p_hit_ack') {
      this.h.onHitAck?.(m);
    } else if (m.t === 'p_vitals') {
      this.h.onAuthoritativeVitals?.(m);
    } else if (m.t === 'p_snap') {
      this.h.onAuthoritativeSnap?.(m);
    } else if (m.t === 'p_kill') {
      this.h.onRemoteKill?.(m);
    } else if (m.t === 'p_skill') {
      this.h.onRemoteSkill?.(m);
    } else if (m.t === 'sync_match') {
      this.h.onMatchSync?.(m);
    } else if (m.t === 'err') {
      this.h.onError?.(m.m || '联机操作失败', m);
    }
  }
}
