/**
 * 《航迹协议 · 无畏北航社团》WebRTC 实时语音频道引擎（纯浏览器原生 API，零第三方依赖）
 * - 支持多路点对点音频 Mesh（经 /__shooter WebSocket 转发 SDP / ICE 信令）
 * - 支持自由麦 / 按住说话（PTT，快捷键 V）、一键静音、一键闭听（扬声器静音）
 * - 支持 Web Audio API 实时人声音量检测（VAD）驱动说话绿环与实时电平条
 * - 无麦克风或用户拒绝权限时自动降级为「仅收听模式」，仍可清晰听到队友语音，绝不报错崩端
 */

import { isMobileTouchUI } from '../../../art-engine/src/campus-keybinds.js';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.miwifi.com:3478' },
];

export class ShooterVoiceClient {
  constructor(net, callbacks = {}) {
    this.net = net;
    this.cb = callbacks;

    this.channelId = null;
    this.channelName = '';
    this.channels = [
      { id: 'lobby_all', name: '战术大厅语音', kind: 'club', members: [] },
      { id: 'squad_1', name: '开黑小队 1', kind: 'club', members: [] },
      { id: 'squad_2', name: '开黑小队 2', kind: 'club', members: [] },
    ];

    this.localStream = null;
    this.listenOnly = false;
    this.muted = false;
    this.deafened = false;
    this.pttMode = false; // false = 自由麦, true = 按住 V 键说话
    this.pttHeld = false;
    this.speaking = false;
    this.micLevel = 0;

    this.peers = new Map(); // sid -> { sid, name, pc, audioEl, muted, speaking, connected }
    this._audioCtx = null;
    this._analyser = null;
    this._vadData = null;
    this._vadTimer = 0;
    this._lastSpeakSent = false;
    this._lastMutedSent = false;
    this._joining = false;
  }

  isInVoice() {
    return Boolean(this.channelId);
  }

  setChannels(list) {
    if (Array.isArray(list) && list.length) {
      this.channels = list;
      if (this.channelId) {
        const hit = this.channels.find((c) => c.id === this.channelId);
        if (hit) this.channelName = hit.name;
      }
      this._emitChange();
    }
  }

  getSnapshot() {
    const activeMembers = [];
    const curCh = this.channels.find((c) => c.id === this.channelId);
    if (curCh && Array.isArray(curCh.members)) {
      for (const m of curCh.members) activeMembers.push(m);
    }
    return {
      connected: Boolean(this.channelId),
      channelId: this.channelId,
      channelName: this.channelName || curCh?.name || '',
      channels: this.channels,
      activeMembers,
      listenOnly: this.listenOnly,
      muted: this.isEffectivelyMuted(),
      userMuted: this.muted,
      deafened: this.deafened,
      pttMode: this.pttMode,
      pttHeld: this.pttHeld,
      speaking: this.speaking,
      micLevel: this.micLevel,
      peerCount: this.peers.size,
    };
  }

  isEffectivelyMuted() {
    if (this.listenOnly || this.muted) return true;
    if (this.pttMode && !this.pttHeld) return true;
    return false;
  }

  async joinChannel(channelId, channelName = '') {
    // 语音频道已关闭：禁止请求麦克风或发起 WebRTC 连接
    return false;
  }

  leaveChannel({ notifyServer = true } = {}) {
    const wasIn = Boolean(this.channelId);
    this.channelId = null;
    this.channelName = '';
    this.speaking = false;
    this.micLevel = 0;
    this._stopVad();
    for (const sid of [...this.peers.keys()]) {
      this._dropPeer(sid);
    }
    if (this.localStream) {
      for (const tr of this.localStream.getTracks()) {
        try { tr.stop(); } catch {}
      }
      this.localStream = null;
    }
    this.listenOnly = false;
    if (notifyServer && wasIn && this.net?.connected) {
      this.net.leaveVoice();
    }
    this._emitChange();
  }

  toggleMute() {
    if (this.listenOnly && this.channelId) {
      this.cb.onToast?.('当前为仅收听模式（未获取到麦克风权限）');
      return;
    }
    this.muted = !this.muted;
    this._applyLocalTrackMute();
    this._pushVoiceState(true);
    this._emitChange();
  }

  toggleDeafen() {
    this.deafened = !this.deafened;
    this._applyDeafen();
    this._pushVoiceState(true);
    this._emitChange();
  }

  async toggleSpeakerSwitch(autoChannelId = '', autoChannelName = '') {
    return;
  }

  async toggleMicSwitch(autoChannelId = '', autoChannelName = '') {
    return;
  }

  togglePttMode() {
    return;
  }

  setPttHeld(held) {
    return;
  }

  // ===== 服务端信令回调 =====
  async handleJoined(channelId, existingPeers = []) {
    this.channelId = channelId;
    const hit = this.channels.find((c) => c.id === channelId);
    if (hit) this.channelName = hit.name;
    // 清理旧连接
    for (const sid of [...this.peers.keys()]) this._dropPeer(sid);
    this._startVad();
    this._applyLocalTrackMute();
    this._pushVoiceState(true);
    this._emitChange();
    this.cb.onToast?.(
      this.listenOnly
        ? `已加入「${this.channelName || channelId}」（仅收听模式）`
        : (isMobileTouchUI()
          ? `已接入「${this.channelName || channelId}」，点击语音按钮可快速静音`
          : `已接入「${this.channelName || channelId}」，按 V 键可${this.pttMode ? '按住说话' : '快速静音'}`)
    );

    // 新加入者主动向频道内已有成员发起 Offer（避免双向 glare 冲突）
    for (const peer of existingPeers) {
      if (!peer || peer.sid === this.net.sid) continue;
      await this._connectToPeer(peer.sid, peer.name || `特工#${peer.sid}`, true);
    }
  }

  handleLeft() {
    this.leaveChannel({ notifyServer: false });
  }

  handlePeerJoined(channelId, peer) {
    if (!this.channelId || channelId !== this.channelId || !peer || peer.sid === this.net.sid) return;
    // 等待对方发送 Offer，预先登记成员信息
    if (!this.peers.has(peer.sid)) {
      this.peers.set(peer.sid, {
        sid: peer.sid,
        name: peer.name || `特工#${peer.sid}`,
        pc: null,
        audioEl: null,
        muted: !!peer.muted,
        speaking: false,
        connected: false,
      });
    }
    this._emitChange();
  }

  handlePeerLeft(channelId, sid) {
    if (channelId && this.channelId && channelId !== this.channelId) return;
    this._dropPeer(sid);
    this._emitChange();
  }

  handlePeerState(msg) {
    if (!msg || !this.channelId || msg.channelId !== this.channelId) return;
    const p = this.peers.get(msg.sid);
    if (p) {
      p.muted = !!msg.muted;
      p.speaking = !!msg.speaking;
    }
    this._emitChange();
  }

  async handleSignal(msg) {
    if (!msg || !this.channelId || msg.channelId !== this.channelId) return;
    const fromSid = Number(msg.fromSid || 0);
    if (!fromSid || fromSid === this.net.sid) return;
    let entry = this.peers.get(fromSid);
    if (!entry || !entry.pc) {
      entry = await this._connectToPeer(fromSid, msg.fromName || `特工#${fromSid}`, false);
    }
    const pc = entry?.pc;
    if (!pc) return;
    try {
      if (msg.kind === 'offer' && msg.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.net.sendVoiceSignal(fromSid, 'answer', {
          sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
        });
      } else if (msg.kind === 'answer' && msg.sdp) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        }
      } else if (msg.kind === 'ice' && msg.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      }
    } catch {
      // 忽略乱序/已关闭信令帧
    }
  }

  // ===== 内部 WebRTC & 音频处理 =====
  async _acquireMic() {
    this.listenOnly = false;
    if (!navigator?.mediaDevices?.getUserMedia) {
      this.listenOnly = true;
      return;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch {
      this.localStream = null;
      this.listenOnly = true;
    }
  }

  async _connectToPeer(sid, name, isInitiator) {
    if (typeof RTCPeerConnection === 'undefined') return null;
    this._dropPeer(sid);
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const entry = { sid, name, pc, audioEl: null, muted: false, speaking: false, connected: false };
    this.peers.set(sid, entry);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else if (pc.addTransceiver) {
      try { pc.addTransceiver('audio', { direction: 'recvonly' }); } catch {}
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.channelId) {
        this.net.sendVoiceSignal(sid, 'ice', {
          candidate: {
            candidate: ev.candidate.candidate,
            sdpMid: ev.candidate.sdpMid,
            sdpMLineIndex: ev.candidate.sdpMLineIndex,
          },
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0] || new MediaStream([ev.track]);
      if (!entry.audioEl) {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.playsInline = true;
        audio.style.display = 'none';
        document.body.appendChild(audio);
        entry.audioEl = audio;
      }
      entry.audioEl.srcObject = stream;
      entry.audioEl.muted = this.deafened;
      entry.audioEl.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      entry.connected = pc.connectionState === 'connected';
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        entry.connected = false;
      }
      this._emitChange();
    };

    if (isInitiator) {
      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        this.net.sendVoiceSignal(sid, 'offer', {
          sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
        });
      } catch {
        this._dropPeer(sid);
        return null;
      }
    }
    return entry;
  }

  _dropPeer(sid) {
    const entry = this.peers.get(sid);
    if (!entry) return;
    this.peers.delete(sid);
    try { entry.pc?.close(); } catch {}
    if (entry.audioEl) {
      try {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      } catch {}
    }
  }

  _applyLocalTrackMute() {
    if (!this.localStream) return;
    const enabled = !this.isEffectivelyMuted();
    for (const tr of this.localStream.getAudioTracks()) {
      tr.enabled = enabled;
    }
  }

  _applyDeafen() {
    for (const p of this.peers.values()) {
      if (p.audioEl) p.audioEl.muted = this.deafened;
    }
  }

  _startVad() {
    this._stopVad();
    if (!this.localStream || typeof AudioContext === 'undefined') return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this._audioCtx = new Ctx();
      const src = this._audioCtx.createMediaStreamSource(this.localStream);
      this._analyser = this._audioCtx.createAnalyser();
      this._analyser.fftSize = 256;
      src.connect(this._analyser);
      this._vadData = new Uint8Array(this._analyser.frequencyBinCount);
      this._vadTimer = window.setInterval(() => this._tickVad(), 110);
    } catch {
      this._stopVad();
    }
  }

  _stopVad() {
    if (this._vadTimer) {
      clearInterval(this._vadTimer);
      this._vadTimer = 0;
    }
    if (this._audioCtx) {
      try { this._audioCtx.close(); } catch {}
      this._audioCtx = null;
    }
    this._analyser = null;
    this._vadData = null;
  }

  _tickVad() {
    if (!this._analyser || !this._vadData || !this.channelId) return;
    if (this.isEffectivelyMuted()) {
      this.micLevel = 0;
      if (this.speaking) {
        this.speaking = false;
        this._pushVoiceState(false);
        this._emitChange();
      }
      return;
    }
    this._analyser.getByteTimeDomainData(this._vadData);
    let sumSq = 0;
    for (let i = 0; i < this._vadData.length; i++) {
      const v = (this._vadData[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this._vadData.length);
    this.micLevel = Math.min(1, rms * 5.2);
    const nextSpeak = rms > 0.028;
    if (nextSpeak !== this.speaking) {
      this.speaking = nextSpeak;
      this._pushVoiceState(false);
    }
    this._emitChange();
  }

  _pushVoiceState(force = false) {
    if (!this.channelId || !this.net?.connected) return;
    const mutedNow = this.isEffectivelyMuted();
    const speakNow = mutedNow ? false : this.speaking;
    if (!force && mutedNow === this._lastMutedSent && speakNow === this._lastSpeakSent) return;
    this._lastMutedSent = mutedNow;
    this._lastSpeakSent = speakNow;
    this.net.sendVoiceState(mutedNow, speakNow);
  }

  _emitChange() {
    this.cb.onStateChange?.(this.getSnapshot());
  }
}
