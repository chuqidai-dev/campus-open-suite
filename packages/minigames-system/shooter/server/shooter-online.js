/**
 * 《航迹协议 · BUAA VALOR》独立多人联机房间 WebSocket 服务端（无第三方依赖，路径 /__shooter）
 * - 架构强隔离：不污染主校园 /__online 漫游与 AOI 广播
 * - 支持：房间大厅实时列表、创建房间、加入等待中/交火中房间（真人自动替代 1 名 AI、离开后 AI 自动补位）
 * - 支持：实时坐标/姿态/开火/命中/击杀/技能/随机贩卖机空投同步、阵营与全员文字聊天
 */
const crypto = require('crypto');

const WS_PATH = '/__shooter';
// 无畏北航已按学校要求下线：直接拒绝 /__shooter 联机升级（返回 410 Gone），保留源码与统计接口兼容
const SHOOTER_ONLINE_ENABLED = false;
const MAX_CLIENTS = 600;
const MAX_ROOMS = 80;
const MAX_PAYLOAD = 32768; // 32KB：容纳 WebRTC SDP Offer/Answer 与 ICE 信令
const MAX_BUFFERED = 256 * 1024;
const IDLE_MS = 180000;
const BOT_NAMES_ATK = ['凌风·AI', '星轨·AI', '逐日·AI', '天枢·AI', '长空·AI'];
const BOT_NAMES_DEF = ['青冥·AI', '守望·AI', '北辰·AI', '云盾·AI', '玉衡·AI'];
const AGENT_POOL = ['aero', 'nebula', 'prism', 'radar'];

// ===== 服务端权威战斗与防作弊静态真相表（与 shooter-config.js / shooter-maps.js 1:1 对齐）=====
const SERVER_WEAPONS = {
  classic:    { id: 'classic',    label: '星火',     dmgHead: 78,  dmgBody: 26,  dmgLeg: 22,  rangeFalloff: 30,  falloffMul: 0.84, minGapMs: 0,   maxPerSec: 10, burstMax: 3, burstWinMs: 140 },
  spectre:    { id: 'spectre',    label: '蜂鸟',     dmgHead: 78,  dmgBody: 26,  dmgLeg: 22,  rangeFalloff: 20,  falloffMul: 0.78, minGapMs: 42,  maxPerSec: 17, burstMax: 1, burstWinMs: 0 },
  phantom:    { id: 'phantom',    label: '光翼',     dmgHead: 156, dmgBody: 39,  dmgLeg: 33,  rangeFalloff: 22,  falloffMul: 0.89, minGapMs: 52,  maxPerSec: 15, burstMax: 1, burstWinMs: 0 },
  vandal:     { id: 'vandal',     label: '航刃',     dmgHead: 160, dmgBody: 40,  dmgLeg: 34,  rangeFalloff: 999, falloffMul: 1.0,  minGapMs: 60,  maxPerSec: 13, burstMax: 1, burstWinMs: 0 },
  operator:   { id: 'operator',   label: '穿云',     dmgHead: 255, dmgBody: 150, dmgLeg: 120, rangeFalloff: 999, falloffMul: 1.0,  minGapMs: 780, maxPerSec: 2,  burstMax: 1, burstWinMs: 0 },
  paintblast: { id: 'paintblast', label: '彩弹破障', dmgHead: 78,  dmgBody: 78,  dmgLeg: 78,  rangeFalloff: 999, falloffMul: 1.0,  minGapMs: 0,   maxPerSec: 6,  burstMax: 5, burstWinMs: 250, agentOnly: 'prism' },
};
const WEAPON_LABEL_TO_ID = {
  '星火': 'classic', '蜂鸟': 'spectre', '光翼': 'phantom', '航刃': 'vandal', '穿云': 'operator', '彩弹破障': 'paintblast',
};
const SERVER_AGENT_SKILLS = {
  aero:   { dash: { cdMs: 10000, charges: 1 }, updraft: { cdMs: 5500, charges: 2 }, cloudburst: { cdMs: 4000, charges: 2 } },
  nebula: { smoke: { cdMs: 14000, charges: 2 }, concuss: { cdMs: 11000, charges: 1 }, sloworb: { cdMs: 9500, charges: 1 } },
  prism:  { flash: { cdMs: 9500, charges: 2 }, paintblast: { cdMs: 11000, charges: 1 }, stim: { cdMs: 12500, charges: 1 } },
  radar:  { recon: { cdMs: 15000, charges: 1 }, tripwire: { cdMs: 11000, charges: 1 }, heal: { cdMs: 14000, charges: 1 } },
};
const MAP_BOUNDS = { minX: -98.5, maxX: 110.5, minZ: -335.5, maxZ: -120.0, minY: -2.0, maxY: 18.0 };
const VENDING_STATIONS = [
  { id: 'vm_d20', x: -63.95, z: -248.20 },
  { id: 'vm_d21', x:  14.35, z: -248.20 },
  { id: 'vm_d3',  x: -54.22, z: -295.60 },
  { id: 'vm_d7',  x:  14.25, z: -296.80 },
  { id: 'vm_d6',  x:  17.25, z: -181.20 },
  { id: 'vm_d8',  x:  63.30, z: -307.45 },
];
const TDM_RESPAWN_SERVER_MS = 2600; // 比客户端 2.8s 提前 200ms 解锁复活，避免合法玩家竞态
const ANTICHEAT_STRIKE_LIMIT = 4;
const ANTICHEAT_STRIKE_DECAY_MS = 45000;

function initSlotCombat(slot, mode, now = Date.now(), { preserveShield = false } = {}) {
  if (!slot) return;
  slot.hp = 100;
  slot.shield = preserveShield ? Math.max(0, Math.min(50, slot.shield || 0)) : (mode === 'tdm' ? 50 : 25);
  slot.alive = true;
  slot.deadAt = 0;
  slot.respawnAt = 0;
  slot.spawnAt = now;
  slot.lastPos = null;
  slot.weaponId = slot.weaponId && SERVER_WEAPONS[slot.weaponId] ? slot.weaponId : 'vandal';
  slot.hitTimes = [];
  slot.fireTimes = [];
  slot.skillTimes = {};
  slot.drinkLog = [];
  slot.armorBoughtRound = -1;
  slot.healLeft = 0;
  slot.lastHealTick = 0;
  if (typeof slot.cheatStrikes !== 'number') slot.cheatStrikes = 0;
  if (typeof slot.lastStrikeAt !== 'number') slot.lastStrikeAt = 0;
  if (typeof slot.lastVitalTamperAt !== 'number') slot.lastVitalTamperAt = 0;
  if (typeof slot.lastHitTakenAt !== 'number') slot.lastHitTakenAt = 0;
}

function syncSlotServerTimers(slot, room, now) {
  if (!slot || !slot.isHuman) return false;
  let changed = false;
  // 1) TDM 自动复活由服务端权威时间轴触发
  if (!slot.alive && room.mode === 'tdm' && slot.respawnAt > 0 && now >= slot.respawnAt) {
    slot.alive = true;
    slot.hp = 100;
    slot.shield = 50;
    slot.deadAt = 0;
    slot.respawnAt = 0;
    slot.spawnAt = now;
    slot.lastPos = null;
    slot.healLeft = 0;
    changed = true;
  }
  // 2) 天眼特工纳米修复技能（3 秒内回 55 HP）按真实时间在服务端推进
  if (slot.alive && slot.healLeft > 0) {
    const dtSec = Math.max(0, Math.min(4.0, (now - (slot.lastHealTick || now)) / 1000));
    slot.lastHealTick = now;
    if (dtSec > 0) {
      const add = Math.min(slot.healLeft, 19.0 * dtSec);
      slot.hp = Math.min(100, slot.hp + add);
      slot.healLeft = Math.max(0, slot.healLeft - add);
      if (slot.hp >= 100) slot.healLeft = 0;
    }
  }
  return changed;
}

function applyServerDamage(slot, rawDamage) {
  let dmg = Math.max(0, Math.round(rawDamage));
  if (!slot || !slot.alive || dmg <= 0) return { killed: false, applied: 0 };
  if (slot.shield > 0) {
    const absorb = Math.min(slot.shield, Math.round(dmg * 0.66));
    slot.shield = Math.max(0, slot.shield - absorb);
    dmg -= absorb;
  }
  slot.hp = Math.max(0, slot.hp - dmg);
  return { killed: slot.hp <= 0, applied: rawDamage };
}

function addCheatStrike(room, c, slot, reason, weight = 1) {
  const now = Date.now();
  if (now - (slot.lastStrikeAt || 0) > ANTICHEAT_STRIKE_DECAY_MS) {
    slot.cheatStrikes = 0;
  }
  slot.cheatStrikes = (slot.cheatStrikes || 0) + weight;
  slot.lastStrikeAt = now;
  console.warn(`[ShooterAntiCheat] strike=${slot.cheatStrikes}/${ANTICHEAT_STRIKE_LIMIT} room=${room.id} user=${c.uid}(${c.name}) sid=${c.sid} reason=${reason}`);
  if (slot.cheatStrikes >= ANTICHEAT_STRIKE_LIMIT) {
    if (apiRef && apiRef.recordSecurityEvent) {
      apiRef.recordSecurityEvent({
        kind: 'shooter_cheat',
        category: 'cheat',
        severity: 'red',
        title: '无畏北航对战反作弊踢出',
        userId: c.uid || 0,
        userName: c.name || '',
        target: `room:${room.id}`,
        detail: `strikes=${slot.cheatStrikes} reason=${reason}`,
      });
    }
    pushRoomSys(room, `🛡️ 反作弊系统检测到「${c.name}」异常对战数据（${reason}），已移出当前战局`);
    send(c, { t: 'err', code: 'ANTICHEAT_KICK', m: `🛡️ 反作弊检测到异常数据（${reason}），您已被移出本局` });
    leaveRoom(c, '反作弊拦截');
    if (!c.dead) send(c, { t: 'room_left' });
    return true;
  }
  return false;
}

// 无畏北航社团常驻语音频道（与 Discord 语音频道一致，同时支持动态房间语音频道 room:<id>）
const STATIC_VOICE_CHANNELS = [
  { id: 'lobby_all', name: '大厅语音', desc: '无畏北航官方大厅语音' },
];
const MAX_VOICE_PER_CH = 12;

const clients = new Set();
const clientsBySid = new Map();
const rooms = new Map();
const voiceChannels = new Map(); // channelId -> Map<sid, { sid, uid, name, muted, speaking }>
const lobbyChat = [];
let nextSid = 1;
let nextMsgId = 1;
let apiRef = null;

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 20; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += chars[crypto.randomInt(chars.length)];
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function frame(op, data) {
  const n = data.length;
  let h;
  if (n < 126) h = Buffer.from([op, n]);
  else if (n < 65536) {
    h = Buffer.alloc(4);
    h[0] = op;
    h[1] = 126;
    h.writeUInt16BE(n, 2);
  } else {
    h = Buffer.alloc(10);
    h[0] = op;
    h[1] = 127;
    h.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([h, data]);
}

function encodeFrame(obj) {
  return frame(0x81, Buffer.from(JSON.stringify(obj)));
}

function sendRaw(c, buf) {
  if (!c || c.dead) return;
  if (c.sock.writableLength > MAX_BUFFERED) return kill(c, 1008);
  try {
    c.sock.write(buf);
  } catch {
    kill(c, 1006);
  }
}

function send(c, obj) {
  if (!c || c.dead) return;
  if (c.sock.writableLength > MAX_BUFFERED) return kill(c, 1008);
  try {
    c.sock.write(encodeFrame(obj));
  } catch {
    kill(c, 1006);
  }
}

function makeAiSlot(team, slotIdx) {
  const names = team === 'atk' ? BOT_NAMES_ATK : BOT_NAMES_DEF;
  return {
    slotKey: `${team}_${slotIdx}`,
    team,
    slotIdx,
    isHuman: false,
    sid: null,
    uid: 0,
    gid: '',
    name: names[slotIdx % names.length],
    agentId: AGENT_POOL[(slotIdx + (team === 'def' ? 2 : 0)) % AGENT_POOL.length],
    kills: 0,
    deaths: 0,
  };
}

function buildInitialSlots(teamSize) {
  const slots = [];
  for (const team of ['atk', 'def']) {
    for (let i = 0; i < teamSize; i++) slots.push(makeAiSlot(team, i));
  }
  return slots;
}

function cleanPassword(raw) {
  return String(raw == null ? '' : raw).replace(/[\r\n\t\x00-\x1f]/g, '').trim().slice(0, 16);
}

function serializeRoom(room, forSid = null) {
  const humanCount = room.slots.filter((s) => s.isHuman).length;
  return {
    id: room.id,
    title: room.title,
    hostSid: room.hostSid,
    mapId: room.mapId,
    mode: room.mode,
    teamSize: room.teamSize,
    difficulty: room.difficulty,
    status: room.status,
    hasPassword: Boolean(room.password),
    password: (forSid && forSid === room.hostSid) ? (room.password || '') : '',
    humanCount,
    maxHumans: room.teamSize * 2,
    slots: room.slots.map((s) => ({
      slotKey: s.slotKey,
      team: s.team,
      slotIdx: s.slotIdx,
      isHuman: s.isHuman,
      sid: s.sid,
      uid: s.uid,
      gid: s.gid,
      name: s.name,
      agentId: s.agentId,
      kills: s.kills,
      deaths: s.deaths,
    })),
    chat: room.chat.slice(-24),
  };
}

function getRoomsSummary() {
  const list = [];
  for (const r of rooms.values()) {
    const humanCount = r.slots.filter((s) => s.isHuman).length;
    if (humanCount <= 0) continue;
    const hostSlot = r.slots.find((s) => s.sid === r.hostSid);
    list.push({
      id: r.id,
      title: r.title,
      hostName: hostSlot ? hostSlot.name : '房主',
      mode: r.mode,
      teamSize: r.teamSize,
      difficulty: r.difficulty,
      status: r.status,
      hasPassword: Boolean(r.password),
      humanCount,
      maxHumans: r.teamSize * 2,
      players: r.slots.filter((s) => s.isHuman).map((s) => ({ name: s.name, team: s.team, uid: s.uid })),
    });
  }
  list.sort((a, b) => (a.status === 'waiting' ? -1 : 1) - (b.status === 'waiting' ? -1 : 1) || b.humanCount - a.humanCount);
  return list;
}

function broadcastRoomsList() {
  if (!clients.size) return;
  const buf = encodeFrame({ t: 'rooms', list: getRoomsSummary() });
  for (const c of clients) {
    if (!c.dead) sendRaw(c, buf);
  }
}

function isValidVoiceChannelId(rawId, client) {
  const cid = cleanStr(rawId, 32);
  if (!cid) return '';
  if (STATIC_VOICE_CHANNELS.some((x) => x.id === cid)) return cid;
  const rm = /^room:([A-Z0-9]{4})(?::(atk|def))?$/.exec(cid);
  if (rm) {
    const code = rm[1];
    const room = rooms.get(code);
    if (room && client && client.roomId === code) return cid;
  }
  return '';
}

function getVoiceChannelsSummary(forClient = null) {
  // 语音频道已关闭（仅保留经阿里云内容安全实时审核的文字大厅与房间聊天）
  return [];
}

function broadcastVoiceChannels() {
  for (const c of clients) {
    if (!c.dead) {
      send(c, { t: 'voice_channels', channels: getVoiceChannelsSummary(c) });
    }
  }
}

function leaveVoice(c) {
  if (!c || !c.voiceChannelId) return;
  const chId = c.voiceChannelId;
  c.voiceChannelId = null;
  const memMap = voiceChannels.get(chId);
  if (memMap) {
    memMap.delete(c.sid);
    for (const sid of memMap.keys()) {
      const peer = clientsBySid.get(sid);
      if (peer && !peer.dead) {
        send(peer, { t: 'voice_peer_left', channelId: chId, sid: c.sid });
      }
    }
    if (memMap.size === 0) voiceChannels.delete(chId);
  }
  broadcastVoiceChannels();
}

function broadcastToRoom(room, obj, excludeSid = null) {
  if (!room || !room.members.size) return;
  const buf = encodeFrame(obj);
  for (const c of room.members) {
    if (!c.dead && c.sid !== excludeSid) sendRaw(c, buf);
  }
}

function pushRoomSys(room, text) {
  const entry = {
    id: nextMsgId++,
    kind: 'sys',
    channel: 'all',
    fromSid: 0,
    fromUid: 0,
    fromName: '系统',
    fromTeam: '',
    text,
    ts: Date.now(),
  };
  room.chat.push(entry);
  if (room.chat.length > 40) room.chat.shift();
  broadcastToRoom(room, { t: 'chat', msg: entry });
}

function leaveRoom(c, reason = '') {
  if (!c.roomId) return;
  const leavingCode = c.roomId;
  const room = rooms.get(leavingCode);
  c.roomId = null;
  if (c.voiceChannelId && c.voiceChannelId.startsWith(`room:${leavingCode}`)) {
    leaveVoice(c);
    if (!c.dead) send(c, { t: 'voice_left' });
  }
  if (!room) return;

  room.members.delete(c);
  const idx = room.slots.findIndex((s) => s.sid === c.sid);
  if (idx >= 0) {
    const old = room.slots[idx];
    room.slots[idx] = makeAiSlot(old.team, old.slotIdx);
  }

  const remainingHumans = room.slots.filter((s) => s.isHuman);
  if (remainingHumans.length === 0 || room.members.size === 0) {
    rooms.delete(room.id);
    broadcastRoomsList();
    return;
  }

  if (room.hostSid === c.sid) {
    room.hostSid = remainingHumans[0].sid;
    pushRoomSys(room, `「${c.name}」离开了战局（AI 已自动补位），房主移交至「${remainingHumans[0].name}」`);
  } else {
    pushRoomSys(room, `「${c.name}」离开了战局，AI 已自动补位${reason ? `（${reason}）` : ''}`);
  }

  broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room) });
  broadcastRoomsList();
}

function kill(c, code = 1000) {
  if (!c || c.dead) return;
  c.dead = true;
  leaveVoice(c);
  leaveRoom(c);
  clients.delete(c);
  clientsBySid.delete(c.sid);
  try {
    const b = Buffer.alloc(2);
    b.writeUInt16BE(code);
    c.sock.write(frame(0x88, b));
    c.sock.end();
  } catch {}
  setTimeout(() => { try { c.sock.destroy(); } catch {} }, 800).unref();
}

function cleanStr(raw, maxLen) {
  return String(raw == null ? '' : raw).replace(/[\r\n\t\x00-\x1f]/g, ' ').trim().slice(0, maxLen);
}

function onText(c, text) {
  const now = Date.now();
  c.tokens = Math.min(50, c.tokens + ((now - c.lastRefill) * 45) / 1000);
  c.lastRefill = now;
  if (--c.tokens < 0) {
    if (c.tokens < -120) kill(c, 1008);
    return;
  }
  c.lastMsg = now;

  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (!m || typeof m !== 'object') return;
  const t = m.t;
  // 回复轻量化心跳回执，重置 Nginx proxy_read_timeout 与移动网络读超时，彻底根治单人打 AI 满 180 秒被静默踢断删房！
  if (t === 'hb') return send(c, { t: 'hb_ack', ts: now });

  if (t === 'list_rooms') {
    return send(c, { t: 'rooms', list: getRoomsSummary() });
  }

  // ===== 无畏北航社团公屏综合文字聊天（大厅内无需进房即可交流；接入本地 + 阿里云 chat_detection_pro 实时审核）=====
  if (t === 'lobby_chat') {
    if (c.chatInFlight || now - c.lastChat < 450) return send(c, { t: 'err', m: '发言太快了，请稍等片刻' });
    let txt = cleanStr(m.text, 120);
    if (!txt) return;
    const deliverLobbyChat = (finalTxt) => {
      if (c.dead) return;
      const tsNow = Date.now();
      c.lastChat = tsNow;
      const entry = {
        id: nextMsgId++,
        kind: 'chat',
        channel: 'lobby',
        fromSid: c.sid,
        fromUid: c.uid,
        fromName: c.name,
        fromTeam: '',
        text: finalTxt,
        ts: tsNow,
      };
      lobbyChat.push(entry);
      if (lobbyChat.length > 40) lobbyChat.shift();
      for (const cli of clients) {
        if (!cli.dead) send(cli, { t: 'lobby_chat', msg: entry });
      }
    };
    if (apiRef && typeof apiRef.sayAsync === 'function') {
      c.chatInFlight = true;
      apiRef.sayAsync(txt, { maxLen: 120, userId: c.uid, userName: c.name }).then((check) => {
        c.chatInFlight = false;
        if (c.dead || !check) return;
        if (check.err) return send(c, { t: 'err', m: check.err });
        deliverLobbyChat((check.text || txt).slice(0, 120));
      }).catch(() => { c.chatInFlight = false; });
      return;
    }
    if (apiRef && typeof apiRef.say === 'function') {
      const check = apiRef.say(txt);
      if (check && check.err) return send(c, { t: 'err', m: check.err });
      if (check && check.text) txt = check.text.slice(0, 120);
    }
    deliverLobbyChat(txt);
    return;
  }

  // ===== WebRTC 社团/房间语音频道已关闭（禁止加入或转发信令，仅保留已接云审的文字聊天）=====
  if (t === 'voice_join') {
    return send(c, { t: 'err', m: '无畏北航语音频道已关闭，请使用大厅或房间文字聊天交流' });
  }
  if (t === 'voice_leave' || t === 'voice_state' || t === 'voice_signal') {
    return;
  }

  if (t === 'create_room') {
    if (rooms.size >= MAX_ROOMS) return send(c, { t: 'err', m: '当前房间数量已满，请加入已有房间' });
    const rawTitle = cleanStr(m.title, 22);
    if (rawTitle && apiRef && typeof apiRef.checkContent === 'function') {
      const hit = apiRef.checkContent(rawTitle, 'room');
      if (hit) {
        if (apiRef.aliyunMod && apiRef.aliyunMod.reportLocalSevereHit) {
          apiRef.aliyunMod.reportLocalSevereHit(rawTitle, 'room', hit, { subject: '无畏房间名', userId: c.uid, userName: c.name });
        }
        return send(c, { t: 'err', m: `房间名包含不允许的敏感内容（${hit.label}），请修改后再创建` });
      }
    } else if (rawTitle && apiRef && typeof apiRef.badWord === 'function' && apiRef.badWord(rawTitle, 'room')) {
      return send(c, { t: 'err', m: '房间名包含敏感或不合规词语，请修改后再创建' });
    }
    const finishCreateRoom = () => {
      if (c.dead || rooms.size >= MAX_ROOMS) return;
      const tsNow = Date.now();
      leaveRoom(c);
      const mode = m.mode === 'plant' ? 'plant' : 'tdm';
      const teamSize = Number(m.teamSize) === 5 ? 5 : 3;
      const difficulty = ['recruit', 'veteran', 'radiant'].includes(m.difficulty) ? m.difficulty : 'veteran';
      const agentId = AGENT_POOL.includes(m.agentId) ? m.agentId : 'aero';
      const title = rawTitle || `${c.name}的战术房间`;
      const password = cleanPassword(m.password);
      const id = makeRoomCode();
      const slots = buildInitialSlots(teamSize);
      slots[0] = {
        slotKey: 'atk_0',
        team: 'atk',
        slotIdx: 0,
        isHuman: true,
        sid: c.sid,
        uid: c.uid,
        gid: c.gid,
        name: c.name,
        agentId,
        kills: 0,
        deaths: 0,
      };
      const room = {
        id,
        title,
        password,
        hostSid: c.sid,
        mapId: 'dorms_core',
        mode,
        teamSize,
        difficulty,
        status: 'waiting',
        slots,
        members: new Set([c]),
        chat: [],
        createdAt: tsNow,
        scoreAtk: 0,
        scoreDef: 0,
        roundNum: 1,
        roundPhase: mode === 'plant' ? 'buy' : 'live',
        roundStartAt: tsNow,
      };
      initSlotCombat(slots[0], mode, tsNow);
      rooms.set(id, room);
      c.roomId = id;
      if (apiRef && apiRef.analytics) apiRef.analytics.recordFeature('shooter_match', { userId: c.uid || 0 });
      pushRoomSys(room, `房主「${c.name}」创建了${password ? '密码加密' : '公开'}房间 ${id}（其余空位由 AI 自动补齐，真人随时可加入替补）`);
      send(c, { t: 'room_joined', room: serializeRoom(room, c.sid) });
      if (m.autoStart) {
        room.status = 'playing';
        initSlotCombat(slots[0], room.mode, tsNow);
        broadcastToRoom(room, { t: 'match_start', room: serializeRoom(room), hotJoin: false });
      }
      broadcastRoomsList();
      broadcastVoiceChannels();
    };
    if (rawTitle && apiRef && typeof apiRef.moderateText === 'function' && apiRef.aliyunMod && apiRef.aliyunMod.isEnabled()) {
      if (c.roomCreateInFlight) return;
      c.roomCreateInFlight = true;
      apiRef.moderateText(rawTitle, 'room', { subject: '房间名', skipLocal: true, userId: c.uid, userName: c.name }).then((mod) => {
        c.roomCreateInFlight = false;
        if (c.dead) return;
        if (mod && mod.blocked) return send(c, { t: 'err', m: mod.error || '房间名包含敏感或不合规词语，请修改后再创建' });
        finishCreateRoom();
      }).catch(() => { c.roomCreateInFlight = false; });
      return;
    }
    finishCreateRoom();
    return;
  }

  // 将正在进行中的对局（例如断线重连或首帧抢点单人开战后连上线）登记为公开「交火中」在线房间，供其他玩家看到并随时热替补加入，不重置房主当前局内进度
  if (t === 'publish_live_room') {
    if (c.roomId && rooms.has(c.roomId)) {
      const existing = rooms.get(c.roomId);
      if (existing.status !== 'playing') {
        existing.status = 'playing';
        broadcastRoomsList();
      }
      return send(c, { t: 'room_joined', room: serializeRoom(existing) });
    }
    if (rooms.size >= MAX_ROOMS) return send(c, { t: 'err', m: '当前房间数量已满' });
    const mode = m.mode === 'plant' ? 'plant' : 'tdm';
    const teamSize = Number(m.teamSize) === 5 ? 5 : 3;
    const difficulty = ['recruit', 'veteran', 'radiant'].includes(m.difficulty) ? m.difficulty : 'veteran';
    const agentId = AGENT_POOL.includes(m.agentId) ? m.agentId : 'aero';
    const team = m.team === 'def' ? 'def' : 'atk';
    const rawLiveTitle = cleanStr(m.title, 22);
    const liveTitleHit = (rawLiveTitle && apiRef && typeof apiRef.checkContent === 'function')
      ? apiRef.checkContent(rawLiveTitle, 'room')
      : null;
    if (liveTitleHit && apiRef && apiRef.aliyunMod && apiRef.aliyunMod.reportLocalSevereHit) {
      apiRef.aliyunMod.reportLocalSevereHit(rawLiveTitle, 'room', liveTitleHit, { subject: '无畏热发布房间名', userId: c.uid, userName: c.name });
    }
    const liveTitleBad = Boolean(liveTitleHit) || (rawLiveTitle && apiRef && typeof apiRef.badWord === 'function' && apiRef.badWord(rawLiveTitle, 'room'));
    const finishPublishLive = (safeTitle) => {
      if (c.dead || (c.roomId && rooms.has(c.roomId)) || rooms.size >= MAX_ROOMS) return;
      const tsNow = Date.now();
      const id = makeRoomCode();
      const title = safeTitle || `战术房间 #${id}`;
      const password = cleanPassword(m.password);
      const slots = buildInitialSlots(teamSize);
      const slotIdxInArr = slots.findIndex((s) => s.team === team);
      const targetIdx = slotIdxInArr >= 0 ? slotIdxInArr : 0;
      const dst = slots[targetIdx];
      slots[targetIdx] = {
        slotKey: dst.slotKey,
        team: dst.team,
        slotIdx: dst.slotIdx,
        isHuman: true,
        sid: c.sid,
        uid: c.uid,
        gid: c.gid,
        name: c.name,
        agentId,
        kills: Math.max(0, Math.round(Number(m.kills || 0))),
        deaths: Math.max(0, Math.round(Number(m.deaths || 0))),
      };
      const room = {
        id,
        title,
        password,
        hostSid: c.sid,
        mapId: 'dorms_core',
        mode,
        teamSize,
        difficulty,
        status: 'playing',
        slots,
        members: new Set([c]),
        chat: [],
        createdAt: tsNow,
        scoreAtk: 0,
        scoreDef: 0,
        roundNum: 1,
        roundPhase: mode === 'plant' ? 'buy' : 'live',
        roundStartAt: tsNow,
      };
      initSlotCombat(slots[targetIdx], mode, tsNow);
      rooms.set(id, room);
      c.roomId = id;
      pushRoomSys(room, `「${c.name}」正在对局中（${password ? '密码房' : '公开房'} ${id}，其他玩家可随时点击加入替补 AI）`);
      send(c, { t: 'room_joined', room: serializeRoom(room, c.sid) });
      broadcastRoomsList();
      broadcastVoiceChannels();
    };
    if (rawLiveTitle && !liveTitleBad && apiRef && typeof apiRef.moderateText === 'function' && apiRef.aliyunMod && apiRef.aliyunMod.isEnabled()) {
      if (c.roomCreateInFlight) return;
      c.roomCreateInFlight = true;
      apiRef.moderateText(rawLiveTitle, 'room', { subject: '房间名', skipLocal: true, userId: c.uid, userName: c.name }).then((mod) => {
        c.roomCreateInFlight = false;
        if (c.dead) return;
        finishPublishLive(mod && mod.blocked ? '' : rawLiveTitle);
      }).catch(() => { c.roomCreateInFlight = false; finishPublishLive(''); });
      return;
    }
    finishPublishLive(liveTitleBad ? '' : rawLiveTitle);
    return;
  }

  if (t === 'join_room') {
    const code = cleanStr(m.roomId, 8).toUpperCase();
    const room = rooms.get(code);
    if (!room) return send(c, { t: 'err', m: '房间不存在或已解散' });
    if (c.roomId === room.id) return send(c, { t: 'room_joined', room: serializeRoom(room) });
    if (room.password) {
      const provided = cleanPassword(m.password);
      if (!provided) {
        return send(c, { t: 'err', code: 'PASSWORD_REQUIRED', roomId: room.id, m: '该房间已设密码，请输入房间密码' });
      }
      if (provided !== room.password) {
        return send(c, { t: 'err', code: 'PASSWORD_WRONG', roomId: room.id, m: '房间密码错误，请重新输入' });
      }
    }
    leaveRoom(c);

    // 优先平衡双方真人人数，选真人较少阵营里的第一个 AI 席位进行替代
    const atkHumans = room.slots.filter((s) => s.team === 'atk' && s.isHuman).length;
    const defHumans = room.slots.filter((s) => s.team === 'def' && s.isHuman).length;
    const preferTeam = (m.team === 'atk' || m.team === 'def')
      ? m.team
      : (defHumans <= atkHumans ? 'def' : 'atk');

    let slotIdxInArr = room.slots.findIndex((s) => s.team === preferTeam && !s.isHuman);
    if (slotIdxInArr < 0) slotIdxInArr = room.slots.findIndex((s) => !s.isHuman);
    if (slotIdxInArr < 0) return send(c, { t: 'err', m: '该房间真人席位已满' });

    const replaced = room.slots[slotIdxInArr];
    const agentId = AGENT_POOL.includes(m.agentId) ? m.agentId : replaced.agentId;
    room.slots[slotIdxInArr] = {
      slotKey: replaced.slotKey,
      team: replaced.team,
      slotIdx: replaced.slotIdx,
      isHuman: true,
      sid: c.sid,
      uid: c.uid,
      gid: c.gid,
      name: c.name,
      agentId,
      kills: 0,
      deaths: 0,
    };
    initSlotCombat(room.slots[slotIdxInArr], room.mode, now);
    room.members.add(c);
    c.roomId = room.id;
    if (apiRef && apiRef.analytics) apiRef.analytics.recordFeature('shooter_match', { userId: c.uid || 0 });

    const teamLabel = replaced.team === 'atk' ? '攻方' : '守方';
    pushRoomSys(room, `✨ 真人玩家「${c.name}」加入${teamLabel}，替代了 ${replaced.name}！`);
    const ser = serializeRoom(room);
    send(c, { t: 'room_joined', room: ser });
    broadcastToRoom(room, { t: 'room_state', room: ser, notice: `真人玩家「${c.name}」加入${teamLabel}，替代 1 名 AI` }, c.sid);
    if (room.status === 'playing') {
      send(c, { t: 'match_start', room: ser, hotJoin: true });
    }
    broadcastRoomsList();
    broadcastVoiceChannels();
    return;
  }

  if (t === 'leave_room') {
    leaveRoom(c);
    send(c, { t: 'room_left' });
    broadcastVoiceChannels();
    return;
  }

  // 以下消息必须在房间内
  const room = c.roomId ? rooms.get(c.roomId) : null;
  if (!room) return;
  const mySlot = room.slots.find((s) => s.sid === c.sid);
  if (!mySlot) return;

  if (t === 'switch_team') {
    if (room.status !== 'waiting') return;
    const otherTeam = mySlot.team === 'atk' ? 'def' : 'atk';
    const targetIdx = room.slots.findIndex((s) => s.team === otherTeam && !s.isHuman);
    if (targetIdx < 0) return send(c, { t: 'err', m: '对方阵营真人席位已满' });
    const oldIdx = room.slots.indexOf(mySlot);
    const dst = room.slots[targetIdx];
    room.slots[targetIdx] = { ...mySlot, slotKey: dst.slotKey, team: dst.team, slotIdx: dst.slotIdx };
    room.slots[oldIdx] = makeAiSlot(mySlot.team, mySlot.slotIdx);
    broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room) });
    broadcastRoomsList();
    return;
  }

  if (t === 'set_agent') {
    if (AGENT_POOL.includes(m.agentId)) {
      mySlot.agentId = m.agentId;
      broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room) });
    }
    return;
  }

  if (t === 'update_config') {
    if (room.hostSid !== c.sid || room.status !== 'waiting') return;
    const nextTitle = typeof m.title === 'string' ? cleanStr(m.title, 22) : '';
    const titleChanged = Boolean(nextTitle && nextTitle !== room.title);
    if (titleChanged) {
      if (apiRef && typeof apiRef.checkContent === 'function') {
        const hit = apiRef.checkContent(nextTitle, 'room');
        if (hit) {
          if (apiRef.aliyunMod && apiRef.aliyunMod.reportLocalSevereHit) {
            apiRef.aliyunMod.reportLocalSevereHit(nextTitle, 'room', hit, { subject: '无畏房间改名', userId: c.uid, userName: c.name });
          }
          return send(c, { t: 'err', m: `房间名包含不允许的敏感内容（${hit.label}），请修改` });
        }
      } else if (apiRef && typeof apiRef.badWord === 'function' && apiRef.badWord(nextTitle, 'room')) {
        return send(c, { t: 'err', m: '房间名包含敏感或不合规词语，请修改' });
      }
    }
    const roomIdSnap = room.id;
    const applyConfig = (approvedTitle) => {
      if (c.dead || c.roomId !== roomIdSnap) return;
      const curRoom = rooms.get(roomIdSnap);
      if (!curRoom || curRoom.hostSid !== c.sid || curRoom.status !== 'waiting') return;
      if (m.mode === 'tdm' || m.mode === 'plant') curRoom.mode = m.mode;
      if (['recruit', 'veteran', 'radiant'].includes(m.difficulty)) curRoom.difficulty = m.difficulty;
      if (approvedTitle) curRoom.title = approvedTitle;
      if (typeof m.password === 'string') curRoom.password = cleanPassword(m.password);
      const nextSize = Number(m.teamSize) === 5 ? 5 : (Number(m.teamSize) === 3 ? 3 : curRoom.teamSize);
      if (nextSize !== curRoom.teamSize) {
        curRoom.teamSize = nextSize;
        const oldHumans = curRoom.slots.filter((s) => s.isHuman);
        const nextSlots = buildInitialSlots(nextSize);
        for (const h of oldHumans) {
          let idx = nextSlots.findIndex((s) => s.team === h.team && !s.isHuman);
          if (idx < 0) idx = nextSlots.findIndex((s) => !s.isHuman);
          if (idx >= 0) {
            const dst = nextSlots[idx];
            nextSlots[idx] = { ...h, slotKey: dst.slotKey, team: dst.team, slotIdx: dst.slotIdx };
          }
        }
        curRoom.slots = nextSlots;
      }
      broadcastToRoom(curRoom, { t: 'room_state', room: serializeRoom(curRoom) });
      broadcastRoomsList();
    };
    if (titleChanged && apiRef && typeof apiRef.moderateText === 'function' && apiRef.aliyunMod && apiRef.aliyunMod.isEnabled()) {
      if (c.roomConfigInFlight) return;
      c.roomConfigInFlight = true;
      apiRef.moderateText(nextTitle, 'room', { subject: '房间名', skipLocal: true, userId: c.uid, userName: c.name }).then((mod) => {
        c.roomConfigInFlight = false;
        if (c.dead) return;
        if (mod && mod.blocked) return send(c, { t: 'err', m: mod.error || '房间名包含敏感或不合规词语，请修改' });
        applyConfig(nextTitle);
      }).catch(() => { c.roomConfigInFlight = false; });
      return;
    }
    applyConfig(nextTitle);
    return;
  }

  if (t === 'start_match') {
    if (room.hostSid !== c.sid) return;
    room.status = 'playing';
    room.scoreAtk = 0;
    room.scoreDef = 0;
    room.roundNum = 1;
    room.roundPhase = room.mode === 'plant' ? 'buy' : 'live';
    room.roundStartAt = now;
    for (const s of room.slots) {
      s.kills = 0;
      s.deaths = 0;
      if (s.isHuman) initSlotCombat(s, room.mode, now);
    }
    const ser = serializeRoom(room);
    broadcastToRoom(room, { t: 'match_start', room: ser, hotJoin: false });
    broadcastRoomsList();
    return;
  }

  if (t === 'back_to_waiting') {
    if (room.hostSid !== c.sid) return;
    room.status = 'waiting';
    broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room) });
    broadcastRoomsList();
    return;
  }

  if (t === 'chat') {
    if (c.chatInFlight || now - c.lastChat < 450) return send(c, { t: 'err', m: '发言太快了，请稍等片刻' });
    let txt = cleanStr(m.text, 80);
    if (!txt) return;
    const channel = m.channel === 'team' ? 'team' : 'all';
    const roomIdSnap = room.id;
    const teamSnap = mySlot.team;
    const deliverChat = (finalTxt) => {
      if (c.dead || c.roomId !== roomIdSnap) return;
      const curRoom = rooms.get(roomIdSnap);
      if (!curRoom) return;
      const tsNow = Date.now();
      c.lastChat = tsNow;
      const entry = {
        id: nextMsgId++,
        kind: 'chat',
        channel,
        fromSid: c.sid,
        fromUid: c.uid,
        fromName: c.name,
        fromTeam: teamSnap,
        text: finalTxt,
        ts: tsNow,
      };
      if (channel === 'all') {
        curRoom.chat.push(entry);
        if (curRoom.chat.length > 40) curRoom.chat.shift();
        broadcastToRoom(curRoom, { t: 'chat', msg: entry });
      } else {
        for (const mem of curRoom.members) {
          const ms = curRoom.slots.find((s) => s.sid === mem.sid);
          if (!mem.dead && ms && ms.team === teamSnap) send(mem, { t: 'chat', msg: entry });
        }
      }
    };
    if (apiRef && typeof apiRef.sayAsync === 'function') {
      c.chatInFlight = true;
      apiRef.sayAsync(txt, { maxLen: 80, userId: c.uid, userName: c.name }).then((check) => {
        c.chatInFlight = false;
        if (c.dead || !check) return;
        if (check.err) return send(c, { t: 'err', m: check.err });
        deliverChat((check.text || txt).slice(0, 80));
      }).catch(() => { c.chatInFlight = false; });
      return;
    }
    if (apiRef && typeof apiRef.say === 'function') {
      const check = apiRef.say(txt);
      if (check && check.err) return send(c, { t: 'err', m: check.err });
      if (check && check.text) txt = check.text.slice(0, 80);
    }
    deliverChat(txt);
    return;
  }

  // ===== 实时对战同步（服务端权威血量/护甲/存活/伤害/射速/技能/移动反作弊校验）=====
  if (t === 'p_state' && room.status === 'playing') {
    const respawned = syncSlotServerTimers(mySlot, room, now);
    if (respawned) {
      send(c, { t: 'p_vitals', sid: c.sid, hp: mySlot.hp, shield: mySlot.shield, alive: 1, reason: 'respawn' });
    }

    const rawX = Number(m.x);
    const rawY = Number(m.y);
    const rawZ = Number(m.z);
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY) || !Number.isFinite(rawZ)) return;

    // 1) 地图边界与飞天/遁地越界拦截
    const outOfBounds =
      rawX < MAP_BOUNDS.minX || rawX > MAP_BOUNDS.maxX ||
      rawZ < MAP_BOUNDS.minZ || rawZ > MAP_BOUNDS.maxZ ||
      rawY < MAP_BOUNDS.minY || rawY > MAP_BOUNDS.maxY;
    let x = Math.max(MAP_BOUNDS.minX, Math.min(MAP_BOUNDS.maxX, rawX));
    let y = Math.max(MAP_BOUNDS.minY, Math.min(MAP_BOUNDS.maxY, rawY));
    let z = Math.max(MAP_BOUNDS.minZ, Math.min(MAP_BOUNDS.maxZ, rawZ));
    if (outOfBounds) {
      if (mySlot.lastPos) {
        x = mySlot.lastPos.x; y = mySlot.lastPos.y; z = mySlot.lastPos.z;
      }
      send(c, { t: 'p_snap', x, y, z, reason: 'bounds' });
      if (now - (mySlot.lastVitalTamperAt || 0) > 650) {
        mySlot.lastVitalTamperAt = now;
        if (addCheatStrike(room, c, mySlot, '坐标越界/飞天')) return;
      }
    } else if (mySlot.alive && mySlot.lastPos && (now - (mySlot.spawnAt || 0) > 1200)) {
      // 2) 瞬移 / 严重加速校验（完全兼容凌云 20.5m/s 冲刺与激励光环）
      const dtSec = Math.max(0.03, Math.min(2.0, (now - mySlot.lastPos.ts) / 1000));
      const horizDist = Math.hypot(x - mySlot.lastPos.x, z - mySlot.lastPos.z);
      const maxStep = Math.max(9.0, dtSec * 26.0);
      if (horizDist > maxStep) {
        x = mySlot.lastPos.x; y = mySlot.lastPos.y; z = mySlot.lastPos.z;
        send(c, { t: 'p_snap', x, y, z, reason: 'speed' });
        if (now - (mySlot.lastVitalTamperAt || 0) > 650) {
          mySlot.lastVitalTamperAt = now;
          if (addCheatStrike(room, c, mySlot, '异常瞬移/加速')) return;
        }
      } else {
        mySlot.lastPos = { x, y, z, ts: now };
      }
    } else {
      mySlot.lastPos = { x, y, z, ts: now };
    }

    const wId = cleanStr(m.weaponId, 16);
    if (SERVER_WEAPONS[wId] && !SERVER_WEAPONS[wId].agentOnly) {
      mySlot.weaponId = wId;
    }

    // 3) 锁血 / 伪造存活 / 伪造护甲检测（服务端绝不信任客户端上报的 hp/shield/alive）
    const clientHp = Number.isFinite(Number(m.hp)) ? Number(m.hp) : mySlot.hp;
    const clientShield = Number.isFinite(Number(m.shield)) ? Number(m.shield) : mySlot.shield;
    const clientAlive = !!m.alive;
    const graceAfterSpawn = now - (mySlot.spawnAt || 0) < 1200;
    const graceAfterHit = now - (mySlot.lastHitTakenAt || 0) < 650;
    const deadTamper = !mySlot.alive && clientAlive && (now - (mySlot.deadAt || 0) > 900);
    const hpTamper = mySlot.alive && !graceAfterSpawn && !graceAfterHit && (clientHp > mySlot.hp + 18 || clientShield > mySlot.shield + 14);
    if (deadTamper || hpTamper) {
      send(c, {
        t: 'p_vitals',
        sid: c.sid,
        hp: Math.ceil(mySlot.hp),
        shield: Math.ceil(mySlot.shield),
        alive: mySlot.alive ? 1 : 0,
        force: true,
      });
      if (now - (mySlot.lastVitalTamperAt || 0) > 550) {
        mySlot.lastVitalTamperAt = now;
        const w = deadTamper ? 2 : 1;
        if (addCheatStrike(room, c, mySlot, deadTamper ? '阵亡后强行锁活' : '锁血/篡改护甲', w)) return;
      }
    }

    broadcastToRoom(room, {
      t: 'p_state',
      sid: c.sid,
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      z: +z.toFixed(2),
      yaw: +Number(m.yaw || 0).toFixed(3),
      pitch: +Number(m.pitch || 0).toFixed(3),
      crouch: m.crouch ? 1 : 0,
      moving: m.moving ? 1 : 0,
      aiming: m.aiming ? 1 : 0,
      weaponId: mySlot.weaponId || 'vandal',
      hp: Math.max(0, Math.min(100, Math.ceil(mySlot.hp))),
      shield: Math.max(0, Math.min(50, Math.ceil(mySlot.shield))),
      alive: mySlot.alive ? 1 : 0,
    }, c.sid);
    return;
  }

  if (t === 'p_fire' && room.status === 'playing') {
    syncSlotServerTimers(mySlot, room, now);
    if (!mySlot.alive) {
      if (now - (mySlot.deadAt || 0) > 900 && now - (mySlot.lastVitalTamperAt || 0) > 600) {
        mySlot.lastVitalTamperAt = now;
        addCheatStrike(room, c, mySlot, '阵亡后继续开火');
      }
      return;
    }
    const wId = cleanStr(m.weaponId, 16);
    const wCfg = SERVER_WEAPONS[wId] && !SERVER_WEAPONS[wId].agentOnly ? SERVER_WEAPONS[wId] : SERVER_WEAPONS.vandal;
    mySlot.weaponId = wCfg.id;
    mySlot.fireTimes = (mySlot.fireTimes || []).filter((ts) => now - ts < 1000);
    if (mySlot.fireTimes.length >= wCfg.maxPerSec + 4) {
      return;
    }
    mySlot.fireTimes.push(now);
    broadcastToRoom(room, {
      t: 'p_fire',
      sid: c.sid,
      team: mySlot.team,
      sx: +Number(m.sx || 0).toFixed(2),
      sy: +Number(m.sy || 0).toFixed(2),
      sz: +Number(m.sz || 0).toFixed(2),
      ex: +Number(m.ex || 0).toFixed(2),
      ey: +Number(m.ey || 0).toFixed(2),
      ez: +Number(m.ez || 0).toFixed(2),
      weaponId: wCfg.id,
      tracerColor: Number(m.tracerColor) || 0xffd26a,
    }, c.sid);
    return;
  }

  if (t === 'p_hit' && room.status === 'playing') {
    syncSlotServerTimers(mySlot, room, now);
    if (!mySlot.alive) {
      if (now - (mySlot.deadAt || 0) > 900 && now - (mySlot.lastVitalTamperAt || 0) > 600) {
        mySlot.lastVitalTamperAt = now;
        addCheatStrike(room, c, mySlot, '阵亡后伪造命中');
      }
      return;
    }
    const targetSid = Number(m.targetSid);
    if (!targetSid || targetSid === c.sid) return;
    const targetSlot = room.slots.find((s) => s.isHuman && s.sid === targetSid);
    if (!targetSlot) return;
    syncSlotServerTimers(targetSlot, room, now);
    if (!targetSlot.alive || targetSlot.team === mySlot.team) return;

    // 1) 严格按服务端武器表查伤，彻底忽略客户端传入的枪械伤害值
    const rawWId = cleanStr(m.weaponId, 16);
    const rawLabel = cleanStr(m.weaponLabel, 16);
    const resolvedId = SERVER_WEAPONS[rawWId]
      ? rawWId
      : (WEAPON_LABEL_TO_ID[rawLabel] || (SERVER_WEAPONS[mySlot.weaponId] ? mySlot.weaponId : 'vandal'));
    const wCfg = SERVER_WEAPONS[resolvedId];
    if (!wCfg) return;
    if (wCfg.agentOnly && mySlot.agentId !== wCfg.agentOnly) {
      addCheatStrike(room, c, mySlot, '跨特工伪造技能伤害');
      return;
    }
    if (resolvedId === 'paintblast') {
      const castTs = (mySlot.skillTimes?.paintblast || []).slice(-1)[0] || 0;
      if (now - castTs > 6500) {
        addCheatStrike(room, c, mySlot, '未投雷伪造爆炸伤害');
        return;
      }
    }

    // 2) 服务端射速 / 命中频率硬校验
    mySlot.hitTimes = (mySlot.hitTimes || []).filter((ts) => now - ts < 1000);
    if (wCfg.minGapMs > 0 && mySlot.hitTimes.length > 0) {
      const lastHitTs = mySlot.hitTimes[mySlot.hitTimes.length - 1];
      if (now - lastHitTs < wCfg.minGapMs) {
        if (now - (mySlot.lastVitalTamperAt || 0) > 450) {
          mySlot.lastVitalTamperAt = now;
          addCheatStrike(room, c, mySlot, `异常射速(${wCfg.id})`);
        }
        return;
      }
    }
    if (wCfg.burstWinMs > 0) {
      const inBurst = mySlot.hitTimes.filter((ts) => now - ts < wCfg.burstWinMs).length;
      if (inBurst >= wCfg.burstMax) {
        addCheatStrike(room, c, mySlot, `异常连发(${wCfg.id})`);
        return;
      }
    }
    if (mySlot.hitTimes.length >= wCfg.maxPerSec) {
      if (now - (mySlot.lastVitalTamperAt || 0) > 450) {
        mySlot.lastVitalTamperAt = now;
        addCheatStrike(room, c, mySlot, `超频命中(${wCfg.id})`);
      }
      return;
    }
    mySlot.hitTimes.push(now);

    // 3) 服务端距离校验与衰减结算
    const part = m.part === 'head' ? 'head' : (m.part === 'leg' ? 'leg' : 'body');
    let dist = null;
    if (mySlot.lastPos && targetSlot.lastPos) {
      dist = Math.hypot(
        mySlot.lastPos.x - targetSlot.lastPos.x,
        mySlot.lastPos.y - targetSlot.lastPos.y,
        mySlot.lastPos.z - targetSlot.lastPos.z
      );
      if (dist > 165) return;
      if (resolvedId === 'paintblast' && dist > 48) return;
    }
    let rawDamage;
    if (resolvedId === 'paintblast') {
      rawDamage = Math.max(1, Math.min(78, Math.round(Number(m.dmg) || 40)));
    } else {
      rawDamage = part === 'head' ? wCfg.dmgHead : (part === 'leg' ? wCfg.dmgLeg : wCfg.dmgBody);
      if (dist !== null && dist > wCfg.rangeFalloff) {
        rawDamage = Math.round(rawDamage * wCfg.falloffMul);
      }
    }

    // 4) 服务端权威扣盾、扣血、判死与播报（受害者即使前端改锁血也必死！）
    targetSlot.lastHitTakenAt = now;
    const { killed } = applyServerDamage(targetSlot, rawDamage);
    const targetClient = [...room.members].find((mem) => !mem.dead && mem.sid === targetSid);
    if (targetClient) {
      send(targetClient, {
        t: 'p_hit',
        authoritative: true,
        attackerSid: c.sid,
        attackerName: c.name,
        attackerTeam: mySlot.team,
        dmg: rawDamage,
        part,
        weaponId: wCfg.id,
        weaponLabel: wCfg.label,
        newHp: Math.ceil(targetSlot.hp),
        newShield: Math.ceil(targetSlot.shield),
        alive: killed ? 0 : 1,
        killed,
      });
    }
    send(c, {
      t: 'p_hit_ack',
      targetSid,
      dmg: rawDamage,
      part,
      killed,
      targetHp: Math.ceil(targetSlot.hp),
      targetShield: Math.ceil(targetSlot.shield),
    });
    broadcastToRoom(room, {
      t: 'p_vitals',
      sid: targetSid,
      hp: Math.ceil(targetSlot.hp),
      shield: Math.ceil(targetSlot.shield),
      alive: killed ? 0 : 1,
    });

    if (killed) {
      targetSlot.alive = false;
      targetSlot.hp = 0;
      targetSlot.shield = 0;
      targetSlot.deadAt = now;
      targetSlot.respawnAt = room.mode === 'tdm' ? now + TDM_RESPAWN_SERVER_MS : 0;
      targetSlot.healLeft = 0;
      targetSlot.deaths++;
      mySlot.kills++;
      if (room.mode === 'tdm') {
        if (mySlot.team === 'atk') room.scoreAtk = (room.scoreAtk || 0) + 1;
        else room.scoreDef = (room.scoreDef || 0) + 1;
      }
      broadcastToRoom(room, {
        t: 'p_kill',
        authoritative: true,
        attackerSid: c.sid,
        attackerName: c.name,
        attackerTeam: mySlot.team,
        victimSid: targetSid,
        victimName: targetSlot.name,
        victimTeam: targetSlot.team,
        weaponLabel: wCfg.label,
        headshot: part === 'head',
        scoreAtk: room.scoreAtk || 0,
        scoreDef: room.scoreDef || 0,
      });
    }
    return;
  }

  // 本地 AI 击中真人上报（仅允许扣减上报者自身血量，绝不可自疗或伤人）
  if (t === 'p_ai_dmg' && room.status === 'playing') {
    syncSlotServerTimers(mySlot, room, now);
    if (!mySlot.alive) return;
    const rawDamage = Math.max(0, Math.min(255, Math.round(Number(m.dmg || 0))));
    if (rawDamage <= 0) return;
    mySlot.lastHitTakenAt = now;
    const { killed } = applyServerDamage(mySlot, rawDamage);
    broadcastToRoom(room, {
      t: 'p_vitals',
      sid: c.sid,
      hp: Math.ceil(mySlot.hp),
      shield: Math.ceil(mySlot.shield),
      alive: killed ? 0 : 1,
    });
    if (killed) {
      mySlot.alive = false;
      mySlot.hp = 0;
      mySlot.shield = 0;
      mySlot.deadAt = now;
      mySlot.respawnAt = room.mode === 'tdm' ? now + TDM_RESPAWN_SERVER_MS : 0;
      mySlot.healLeft = 0;
      mySlot.deaths++;
      const attackerTeam = m.attackerTeam === 'def' ? 'def' : 'atk';
      if (room.mode === 'tdm' && attackerTeam !== mySlot.team) {
        if (attackerTeam === 'atk') room.scoreAtk = (room.scoreAtk || 0) + 1;
        else room.scoreDef = (room.scoreDef || 0) + 1;
      }
      broadcastToRoom(room, {
        t: 'p_kill',
        authoritative: true,
        attackerSid: 0,
        attackerName: cleanStr(m.attackerName || '战区AI', 24),
        attackerTeam,
        victimSid: c.sid,
        victimName: mySlot.name,
        victimTeam: mySlot.team,
        weaponLabel: cleanStr(m.weaponLabel || '步枪', 16),
        headshot: !!m.headshot,
        scoreAtk: room.scoreAtk || 0,
        scoreDef: room.scoreDef || 0,
      });
    }
    return;
  }

  // 售货机饮料回血服务端校验（必须活着、站在 6 台真实售货机 14m 内、且 12s 最多喝 2 瓶）
  if (t === 'p_drink' && room.status === 'playing') {
    syncSlotServerTimers(mySlot, room, now);
    if (!mySlot.alive) return;
    const stId = cleanStr(m.stationId, 16);
    const st = VENDING_STATIONS.find((v) => v.id === stId);
    const nearAny = mySlot.lastPos
      ? VENDING_STATIONS.some((v) => Math.hypot(mySlot.lastPos.x - v.x, mySlot.lastPos.z - v.z) <= 14.5)
      : !!st;
    if (!nearAny) {
      addCheatStrike(room, c, mySlot, '远程伪造售货机回血');
      return;
    }
    mySlot.drinkLog = (mySlot.drinkLog || []).filter((ts) => now - ts < 12000);
    if (mySlot.drinkLog.length >= 2) {
      addCheatStrike(room, c, mySlot, '超频售货机回血');
      return;
    }
    mySlot.drinkLog.push(now);
    const heal = Math.max(0, Math.min(45, Math.round(Number(m.heal || 0))));
    const shield = Math.max(0, Math.min(25, Math.round(Number(m.shield || 0))));
    mySlot.hp = Math.min(100, mySlot.hp + heal);
    mySlot.shield = Math.min(50, mySlot.shield + shield);
    broadcastToRoom(room, {
      t: 'p_vitals',
      sid: c.sid,
      hp: Math.ceil(mySlot.hp),
      shield: Math.ceil(mySlot.shield),
      alive: 1,
    });
    return;
  }

  // 爆破备战期买甲服务端校验（死斗模式开局已满 50 甲，禁止交火中免费刷甲）
  if (t === 'p_buy_armor' && room.status === 'playing') {
    syncSlotServerTimers(mySlot, room, now);
    if (!mySlot.alive || room.mode !== 'plant') return;
    const buyElapsed = now - (room.roundStartAt || 0);
    if (buyElapsed > 16000) return;
    const ar = m.armorId === 'heavy' ? 50 : (m.armorId === 'light' ? 25 : 0);
    if (ar > mySlot.shield) {
      mySlot.shield = ar;
      broadcastToRoom(room, {
        t: 'p_vitals',
        sid: c.sid,
        hp: Math.ceil(mySlot.hp),
        shield: Math.ceil(mySlot.shield),
        alive: 1,
      });
    }
    return;
  }

  // 爆破模式新一回合服务端统一重置血量与护甲（仅房主且最小间隔 6s）
  if (t === 'round_reset' && room.status === 'playing' && room.mode === 'plant' && room.hostSid === c.sid) {
    if (now - (room.roundStartAt || 0) < 6000) return;
    room.roundNum = Math.max((room.roundNum || 1) + 1, Math.min(20, Math.round(Number(m.roundNum || 1))));
    room.roundStartAt = now;
    const isHalfSwap = !!m.isHalfSwap;
    for (const s of room.slots) {
      if (isHalfSwap) s.team = s.team === 'atk' ? 'def' : 'atk';
      if (s.isHuman) {
        const keepShield = !isHalfSwap && s.alive && s.shield > 0;
        initSlotCombat(s, 'plant', now, { preserveShield: keepShield });
        if (!keepShield) s.shield = 0;
        broadcastToRoom(room, {
          t: 'p_vitals',
          sid: s.sid,
          hp: 100,
          shield: s.shield,
          alive: 1,
          reason: 'round_reset',
        });
      }
    }
    return;
  }

  // 拦截客户端伪造 p_kill（真人击杀一律由服务端 p_hit / p_ai_dmg 权威生成）
  if (t === 'p_kill' && room.status === 'playing') {
    const vSid = Number(m.victimSid || 0);
    if (vSid !== c.sid) {
      addCheatStrike(room, c, mySlot, '伪造击杀包', 2);
    }
    return;
  }

  if (t === 'p_skill' && room.status === 'playing') {
    syncSlotServerTimers(mySlot, room, now);
    if (!mySlot.alive) return;
    const kind = cleanStr(m.kind, 16);
    const agentSkills = SERVER_AGENT_SKILLS[mySlot.agentId] || {};
    const skDef = agentSkills[kind];
    if (!skDef) {
      addCheatStrike(room, c, mySlot, `非法特工技能(${kind})`);
      return;
    }
    if (!mySlot.skillTimes) mySlot.skillTimes = {};
    const hist = (mySlot.skillTimes[kind] || []).filter((ts) => now - ts < skDef.cdMs);
    if (hist.length >= skDef.charges) {
      addCheatStrike(room, c, mySlot, `技能冷却篡改(${kind})`);
      return;
    }
    hist.push(now);
    mySlot.skillTimes[kind] = hist;
    if (kind === 'heal') {
      mySlot.healLeft = 55;
      mySlot.lastHealTick = now;
    }
    broadcastToRoom(room, {
      t: 'p_skill',
      sid: c.sid,
      team: mySlot.team,
      kind,
      x: +Number(m.x || 0).toFixed(2),
      y: +Number(m.y || 0).toFixed(2),
      z: +Number(m.z || 0).toFixed(2),
      dx: +Number(m.dx || 0).toFixed(3),
      dy: +Number(m.dy || 0).toFixed(3),
      dz: +Number(m.dz || 0).toFixed(3),
    }, c.sid);
    return;
  }

  if (t === 'sync_match' && room.hostSid === c.sid && room.status === 'playing') {
    const nextAtk = Math.max(room.scoreAtk || 0, Math.min(35, Math.round(Number(m.scoreAtk || 0))));
    const nextDef = Math.max(room.scoreDef || 0, Math.min(35, Math.round(Number(m.scoreDef || 0))));
    // 防止房主篡改比分为 30:0 秒结比赛（单次同步增量不超过 +4）
    room.scoreAtk = Math.min(nextAtk, (room.scoreAtk || 0) + 4);
    room.scoreDef = Math.min(nextDef, (room.scoreDef || 0) + 4);
    broadcastToRoom(room, {
      t: 'sync_match',
      scoreAtk: room.scoreAtk,
      scoreDef: room.scoreDef,
      vendingPhase: m.vendingPhase === 'countdown' ? 'countdown' : 'idle',
      vendingDropTimer: +Number(m.vendingDropTimer || 0).toFixed(1),
      vendingTargetId: cleanStr(m.vendingTargetId, 20) || null,
      vendingLastStationId: cleanStr(m.vendingLastStationId, 20) || null,
      vendingDroppedNow: !!m.vendingDroppedNow,
    }, c.sid);
  }
}

function parseFrames(c, chunk) {
  c.buf = Buffer.concat([c.buf, chunk]);
  while (c.buf.length >= 2) {
    const b0 = c.buf[0], b1 = c.buf[1], op = b0 & 0x0f, masked = b1 & 0x80;
    let len = b1 & 0x7f, off = 2;
    if (!masked) return kill(c, 1002);
    if (len === 126) {
      if (c.buf.length < 4) return;
      len = c.buf.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      return kill(c, 1009);
    }
    if (len > MAX_PAYLOAD) return kill(c, 1009);
    if (c.buf.length < off + 4 + len) return;
    const mask = c.buf.subarray(off, off + 4);
    const data = Buffer.alloc(len);
    for (let i = 0; i < len; i++) data[i] = c.buf[off + 4 + i] ^ mask[i & 3];
    c.buf = c.buf.subarray(off + 4 + len);
    if (op === 8) return kill(c, 1000);
    if (op === 9) { try { c.sock.write(frame(0x8a, data)); } catch {} continue; }
    if (op === 1) onText(c, data.toString('utf8'));
  }
}

function attach(server, api) {
  apiRef = api || null;
  server.on('upgrade', (req, sock, head) => {
    const urlPath = String(req.url || '').split('?')[0];
    if (urlPath !== WS_PATH) return;
    if (!SHOOTER_ONLINE_ENABLED) {
      try {
        sock.end('HTTP/1.1 410 Gone\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\nBUAA VALOR offline');
      } catch {}
      try { sock.destroy(); } catch {}
      return;
    }
    if (String(req.headers.upgrade).toLowerCase() !== 'websocket' || !req.headers['sec-websocket-key']) {
      return sock.destroy();
    }
    const origin = req.headers.origin;
    if (origin) {
      try { if (new URL(origin).host !== req.headers.host) return sock.destroy(); } catch { return sock.destroy(); }
    }
    if (clients.size >= MAX_CLIENTS) {
      sock.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      return;
    }

    const user = apiRef && typeof apiRef.userOf === 'function' ? apiRef.userOf(req) : null;
    const sid = nextSid++;
    const uid = user ? Number(user.id || 0) : 0;
    const name = user && user.name ? String(user.name) : `北航特工#${sid}`;
    const gid = user && user.gid ? String(user.gid) : '';

    const accept = crypto
      .createHash('sha1')
      .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    sock.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
        accept +
        '\r\n\r\n'
    );
    sock.setNoDelay(true);

    const now = Date.now();
    const c = {
      sid,
      uid,
      gid,
      name,
      sock,
      buf: Buffer.alloc(0),
      roomId: null,
      voiceChannelId: null,
      dead: false,
      lastMsg: now,
      lastChat: 0,
      tokens: 50,
      lastRefill: now,
    };
    clients.add(c);
    clientsBySid.set(sid, c);
    sock.on('data', (d) => parseFrames(c, d));
    sock.on('close', () => kill(c));
    sock.on('error', () => kill(c));

    send(c, {
      t: 'welcome',
      sid,
      uid,
      gid,
      name,
      rooms: getRoomsSummary(),
      voiceChannels: getVoiceChannelsSummary(c),
      lobbyChat: lobbyChat.slice(-24),
    });
    if (head && head.length) parseFrames(c, head);
  });

  // 同步管理员重置玩家 ID 到无畏北航在线房间与大厅名称
  if (api && api.hooks) {
    const prevUpdateName = api.hooks.updateUserName;
    api.hooks.updateUserName = (uid, nextName, opts) => {
      if (typeof prevUpdateName === 'function') prevUpdateName(uid, nextName, opts);
      let touched = false;
      for (const c of clients) {
        if (!c.dead && c.uid === uid) {
          c.name = nextName;
          if (c.roomId && rooms.has(c.roomId)) {
            const room = rooms.get(c.roomId);
            const slot = findSlotBySid(room, c.sid);
            if (slot) { slot.name = nextName; touched = true; }
            broadcastRoomState(room);
          }
        }
      }
      if (touched) broadcastRoomsList();
    };
    const prevKickUser = api.hooks.kickUser;
    api.hooks.kickUser = (uid, reason = '账号已被封禁，连接已断开') => {
      const n1 = typeof prevKickUser === 'function' ? prevKickUser(uid, reason) : 0;
      let n2 = 0;
      for (const c of [...clients]) {
        if (!c.dead && c.uid === Number(uid)) {
          try { send(c, { t: 'err', m: reason }); } catch {}
          kill(c, 4003);
          n2++;
        }
      }
      return (n1 || 0) + n2;
    };
    api.hooks.getShooterStats = () => {
      let playingHumans = 0;
      for (const r of rooms.values()) {
        for (const s of r.slots) if (s.isHuman) playingHumans++;
      }
      return { clients: clients.size, rooms: rooms.size, playingHumans };
    };
  }

  // 定期清理长时间无心跳僵尸连接
  setInterval(() => {
    const now = Date.now();
    for (const c of [...clients]) {
      if (now - c.lastMsg > IDLE_MS) kill(c, 1001);
    }
  }, 30000).unref();
}

module.exports = { attach, WS_PATH };
