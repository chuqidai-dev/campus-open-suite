/**
 * 《猫鼠校园 · BUAA CAT & MOUSE》独立多人联机房间 WebSocket 服务端（无第三方依赖，路径 /__shooter）
 * - 架构强隔离：不污染主校园 /__online 漫游与 AOI 广播
 * - 支持双模式：经典泡泡营救 (classic: 2猫4鼠 / 3猫7鼠) + 变猫狂欢 (infection: 1猫皇5鼠 / 1猫皇9鼠)
 * - 支持：房间大厅实时列表、创建/加入公开或密码房、真人热替补 AI、阵营/全员文字聊天（含内容审核）、
 *        实景贩卖机刷卡与饮料特效同步、猫抓鼠/鼠救人距离防作弊校验
 */
const crypto = require('crypto');

const WS_PATH = '/__shooter';
const CATMOUSE_ONLINE_ENABLED = true;
const MAX_CLIENTS = 600;
const MAX_ROOMS = 80;
const MAX_PAYLOAD = 32768;
const MAX_BUFFERED = 256 * 1024;
const IDLE_MS = 180000;

const BOT_NAMES_CAT = ['大橘巡逻·AI', '三花学长·AI', '狸花捕手·AI', '奶牛猫·AI', '布偶喵·AI'];
const BOT_NAMES_MOUSE = ['学二干饭鼠·AI', '银杏鼠·AI', '知行卷鼠·AI', '早八鼠·AI', '夜宵鼠·AI', '绿园鼠·AI', '航模鼠·AI', '奶茶鼠·AI', '单车鼠·AI'];
const VALID_DRINKS = new Set(['speed', 'invis', 'jump', 'size', 'radar', 'trick', 'shield_gold', 'disguise_rainbow']);
const VALID_SKILLS = new Set(['sonar', 'dash', 'evade', 'taunt']);
const MAP_BOUNDS = { minX: -98.5, maxX: 110.5, minZ: -335.5, maxZ: -120.0, minY: -2.0, maxY: 18.0 };
const VENDING_STATIONS = [
  { id: 'vm_d20', x: -63.95, z: -248.20 },
  { id: 'vm_d21', x:  14.35, z: -248.20 },
  { id: 'vm_d3',  x: -54.22, z: -295.60 },
  { id: 'vm_d7',  x:  14.25, z: -296.80 },
  { id: 'vm_d6',  x:  17.25, z: -181.20 },
  { id: 'vm_d8',  x:  63.30, z: -307.45 },
];

const clients = new Set();
const clientsBySid = new Map();
const rooms = new Map();
const lobbyChat = [];
let nextSid = 1;
let nextMsgId = 1;
let apiRef = null;

function cleanStr(raw, maxLen = 32) {
  return String(raw == null ? '' : raw).replace(/[\r\n\t\x00-\x1f]/g, ' ').trim().slice(0, maxLen);
}

function cleanPassword(raw) {
  return String(raw == null ? '' : raw).replace(/[\r\n\t\x00-\x1f]/g, '').trim().slice(0, 16);
}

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
  try { c.sock.write(buf); } catch { kill(c, 1006); }
}

function send(c, obj) {
  if (!c || c.dead) return;
  if (c.sock.writableLength > MAX_BUFFERED) return kill(c, 1008);
  try { c.sock.write(encodeFrame(obj)); } catch { kill(c, 1006); }
}

function getCatCountFor(mode, matchSize) {
  const size = matchSize >= 10 ? 10 : 6;
  if (mode === 'infection') return 1;
  return size >= 10 ? 3 : 2;
}

function makeAiSlot(team, slotIdx) {
  const names = team === 'cat' ? BOT_NAMES_CAT : BOT_NAMES_MOUSE;
  return {
    slotKey: `${team}_${slotIdx}`,
    team,
    slotIdx,
    isHuman: false,
    sid: null,
    uid: 0,
    gid: '',
    name: names[slotIdx % names.length],
    lastPos: null,
    drinkLog: [],
    lastTagAt: 0,
  };
}

function buildInitialSlots(mode, matchSize) {
  const size = matchSize >= 10 ? 10 : 6;
  const cats = getCatCountFor(mode, size);
  const mice = Math.max(1, size - cats);
  const slots = [];
  for (let i = 0; i < cats; i++) slots.push(makeAiSlot('cat', i));
  for (let i = 0; i < mice; i++) slots.push(makeAiSlot('mouse', i));
  return slots;
}

function serializeRoom(room, forSid = null) {
  const humanCount = room.slots.filter((s) => s.isHuman).length;
  return {
    id: room.id,
    title: room.title,
    hostSid: room.hostSid,
    mapId: room.mapId,
    mode: room.mode,
    matchSize: room.matchSize,
    difficulty: room.difficulty,
    status: room.status,
    hasPassword: Boolean(room.password),
    password: (forSid && forSid === room.hostSid) ? (room.password || '') : '',
    humanCount,
    maxHumans: room.slots.length,
    slots: room.slots.map((s) => ({
      slotKey: s.slotKey,
      team: s.team,
      slotIdx: s.slotIdx,
      isHuman: s.isHuman,
      sid: s.sid,
      uid: s.uid,
      gid: s.gid,
      name: s.name,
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
      matchSize: r.matchSize,
      difficulty: r.difficulty,
      status: r.status,
      phase: r.phase || 'hide',
      phaseTimer: Number(r.phaseTimer || 180),
      isQuickPublic: Boolean(r.isQuickPublic),
      hasPassword: Boolean(r.password),
      humanCount,
      maxHumans: r.slots.length,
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

function findSlotBySid(room, sid) {
  return room?.slots?.find((s) => s.isHuman && s.sid === sid) || null;
}

function leaveRoom(c, reason = '') {
  if (!c.roomId) return;
  const leavingCode = c.roomId;
  const room = rooms.get(leavingCode);
  c.roomId = null;
  if (!room) return;
  room.members.delete(c);
  const idx = room.slots.findIndex((s) => s.isHuman && s.sid === c.sid);
  if (idx >= 0) {
    const old = room.slots[idx];
    room.slots[idx] = makeAiSlot(old.team, old.slotIdx);
  }
  const humansLeft = room.slots.filter((s) => s.isHuman);
  if (humansLeft.length === 0) {
    rooms.delete(room.id);
    broadcastRoomsList();
    return;
  }
  if (room.hostSid === c.sid) {
    room.hostSid = humansLeft[0].sid;
    pushRoomSys(room, `房主已移交给「${humansLeft[0].name}」`);
  }
  const suffix = reason ? `（${reason}）` : '';
  pushRoomSys(room, `「${c.name}」离开了房间${suffix}，已由 AI 自动补位`);
  broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room), notice: `「${c.name}」离开，AI 自动补位` });
  broadcastRoomsList();
}

function kill(c, code = 1000) {
  if (!c || c.dead) return;
  c.dead = true;
  leaveRoom(c);
  clients.delete(c);
  clientsBySid.delete(c.sid);
  try { c.sock.end(frame(0x88, Buffer.from([code >> 8, code & 255]))); } catch {}
  try { c.sock.destroy(); } catch {}
}

function checkTextSafe(text, scene) {
  if (!text || !apiRef) return { blocked: false };
  if (typeof apiRef.checkContent === 'function') {
    const hit = apiRef.checkContent(text, scene);
    if (hit) return { blocked: true, error: '内容包含敏感或不合规词语，请修改后重试' };
  }
  if (typeof apiRef.badWord === 'function' && apiRef.badWord(text, scene)) {
    return { blocked: true, error: '内容包含敏感或不合规词语，请修改后重试' };
  }
  return { blocked: false };
}

function onText(c, raw) {
  const now = Date.now();
  c.lastMsg = now;
  const dtSec = Math.min(2, (now - c.lastRefill) / 1000);
  c.lastRefill = now;
  c.tokens = Math.min(80, c.tokens + dtSec * 45);
  if (c.tokens < 1) return;
  c.tokens -= 1;

  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (!m || typeof m !== 'object') return;
  const t = String(m.t || '');

  if (t === 'hb') return;
  if (t === 'list_rooms') {
    return send(c, { t: 'rooms', list: getRoomsSummary() });
  }

  // 大厅综合文字聊天
  if (t === 'lobby_chat') {
    if (now - c.lastChat < 600) return;
    const text = cleanStr(m.text, 120);
    if (!text) return;
    const chk = checkTextSafe(text, 'chat');
    if (chk.blocked) return send(c, { t: 'err', m: chk.error });
    c.lastChat = now;
    const pushLobby = () => {
      const entry = { id: nextMsgId++, kind: 'chat', fromSid: c.sid, fromUid: c.uid, fromName: c.name, text, ts: Date.now() };
      lobbyChat.push(entry);
      if (lobbyChat.length > 40) lobbyChat.shift();
      const buf = encodeFrame({ t: 'lobby_chat', msg: entry });
      for (const peer of clients) if (!peer.dead) sendRaw(peer, buf);
    };
    if (apiRef && typeof apiRef.moderateText === 'function' && apiRef.aliyunMod && apiRef.aliyunMod.isEnabled()) {
      apiRef.moderateText(text, 'chat', { subject: '猫鼠大厅聊天', skipLocal: true, userId: c.uid, userName: c.name })
        .then((mod) => {
          if (c.dead) return;
          if (mod && mod.blocked) return send(c, { t: 'err', m: mod.error || '消息未通过内容安全审核' });
          pushLobby();
        }).catch(() => {});
      return;
    }
    pushLobby();
    return;
  }

  // 一键快速开玩 / 自动拼桌热汇合：
  // - 优先匹配公开无密码、有 AI 空位且非最后 25s 垃圾时间的活跃房间直接热替补加入；
  // - 若当前暂无可拼桌公开局，则立刻秒建一桌公开局带 AI 开玩，欢迎后续同学随时空降加入！
  if (t === 'quick_play') {
    const wantMode = m.mode === 'infection' ? 'infection' : 'classic';
    const wantSize = Number(m.matchSize) >= 10 ? 10 : 6;
    const wantDiff = ['recruit', 'veteran', 'radiant'].includes(m.difficulty) ? m.difficulty : 'veteran';
    const wantTeam = (m.preferTeam === 'cat' || m.preferTeam === 'mouse') ? m.preferTeam : 'random';

    // 先离开自己之前所在的旧房
    if (c.roomId && rooms.has(c.roomId)) leaveRoom(c);

    // 1. 寻找最佳可拼桌公开房（严格跳过密码房、已满房、已结束或只剩 <=25s 的尾局）
    let bestRoom = null;
    let bestScore = -1e9;
    for (const r of rooms.values()) {
      if (r.password) continue;
      const hasAiSlot = r.slots.some((s) => !s.isHuman);
      if (!hasAiSlot) continue;
      const humans = r.slots.filter((s) => s.isHuman).length;
      if (humans <= 0) continue;
      if (r.status === 'playing') {
        if (r.phase === 'ended') continue;
        if (r.phase === 'finale' && Number(r.phaseTimer || 0) <= 25) continue;
      }
      let score = humans * 12;
      if (r.mode === wantMode) score += 100;
      if (r.status === 'playing') score += 15;
      if (r.matchSize === wantSize) score += 6;
      if (score > bestScore) {
        bestScore = score;
        bestRoom = r;
      }
    }

    if (bestRoom) {
      const targetTeam = (wantTeam === 'cat' || wantTeam === 'mouse') ? wantTeam : 'mouse';
      let sIdx = bestRoom.slots.findIndex((s) => s.team === targetTeam && !s.isHuman);
      if (sIdx < 0) sIdx = bestRoom.slots.findIndex((s) => !s.isHuman);
      if (sIdx >= 0) {
        const rep = bestRoom.slots[sIdx];
        bestRoom.slots[sIdx] = {
          slotKey: rep.slotKey,
          team: rep.team,
          slotIdx: rep.slotIdx,
          isHuman: true,
          sid: c.sid,
          uid: c.uid,
          gid: c.gid,
          name: c.name,
          lastPos: null,
          drinkLog: [],
          lastTagAt: 0,
        };
        bestRoom.members.add(c);
        c.roomId = bestRoom.id;
        if (apiRef && apiRef.analytics) apiRef.analytics.recordFeature('shooter_match', { userId: c.uid || 0 });

        const teamLabel = rep.team === 'cat' ? '猫方' : '鼠方';
        pushRoomSys(bestRoom, `「${c.name}」加入${teamLabel}`);
        const ser = serializeRoom(bestRoom);
        send(c, { t: 'room_joined', room: ser });
        broadcastToRoom(bestRoom, { t: 'room_state', room: ser, notice: `「${c.name}」加入${teamLabel}` }, c.sid);
        if (bestRoom.status === 'playing') {
          send(c, { t: 'match_start', room: ser, hotJoin: true, autoCreated: false, isReplay: false, phase: bestRoom.phase || 'live', phaseTimer: bestRoom.phaseTimer || 120 });
        }
        broadcastRoomsList();
        return;
      }
    }

    // 2. 暂无可拼桌公开局：秒建一桌公开游乐局带 AI 开玩！
    if (rooms.size >= MAX_ROOMS) return send(c, { t: 'err', m: '当前房间数量已满，请稍后再试' });
    const id = makeRoomCode();
    const modeTitle = wantMode === 'infection' ? '变猫狂欢' : '泡泡营救';
    const slots = buildInitialSlots(wantMode, wantSize);
    const cats = getCatCountFor(wantMode, wantSize);
    const pickTeam = (wantTeam === 'cat' || wantTeam === 'mouse')
      ? wantTeam
      : (Math.random() < (cats / wantSize) ? 'cat' : 'mouse');
    let sIdx = slots.findIndex((s) => s.team === pickTeam);
    if (sIdx < 0) sIdx = 0;
    const dst = slots[sIdx];
    slots[sIdx] = {
      slotKey: dst.slotKey,
      team: dst.team,
      slotIdx: dst.slotIdx,
      isHuman: true,
      sid: c.sid,
      uid: c.uid,
      gid: c.gid,
      name: c.name,
      lastPos: null,
      drinkLog: [],
      lastTagAt: 0,
    };
    const room = {
      id,
      title: `${modeTitle}公开局`,
      password: '',
      hostSid: c.sid,
      mapId: 'dorms_core',
      mode: wantMode,
      matchSize: wantSize,
      difficulty: wantDiff,
      status: 'playing',
      phase: 'hide',
      phaseTimer: wantMode === 'infection' ? 160 : 180,
      isQuickPublic: true,
      slots,
      members: new Set([c]),
      chat: [],
      createdAt: Date.now(),
    };
    rooms.set(id, room);
    c.roomId = id;
    if (apiRef && apiRef.analytics) apiRef.analytics.recordFeature('shooter_match', { userId: c.uid || 0 });
    pushRoomSys(room, `「${c.name}」开启了公开局 #${id}`);
    const ser = serializeRoom(room, c.sid);
    send(c, { t: 'room_joined', room: ser });
    send(c, { t: 'match_start', room: ser, hotJoin: false, autoCreated: true, isReplay: false });
    broadcastRoomsList();
    return;
  }

  // 创建房间 / 热发布进行中房间
  if (t === 'create_room' || t === 'publish_live_room') {
    if (t === 'publish_live_room' && c.roomId && rooms.has(c.roomId)) {
      const ex = rooms.get(c.roomId);
      if (ex.status !== 'playing') { ex.status = 'playing'; broadcastRoomsList(); }
      return send(c, { t: 'room_joined', room: serializeRoom(ex, c.sid) });
    }
    if (rooms.size >= MAX_ROOMS) return send(c, { t: 'err', m: '当前房间数量已满，请加入已有房间' });
    const mode = m.mode === 'infection' ? 'infection' : 'classic';
    const matchSize = Number(m.matchSize) >= 10 ? 10 : 6;
    const difficulty = ['recruit', 'veteran', 'radiant'].includes(m.difficulty) ? m.difficulty : 'veteran';
    const preferTeam = (m.team === 'cat' || m.team === 'mouse') ? m.team : ((m.preferTeam === 'cat' || m.preferTeam === 'mouse') ? m.preferTeam : 'mouse');
    const rawTitle = cleanStr(m.title, 22);
    const chk = checkTextSafe(rawTitle, 'room');
    if (chk.blocked && t === 'create_room') return send(c, { t: 'err', m: chk.error });

    const finishCreate = (safeTitle) => {
      if (c.dead || rooms.size >= MAX_ROOMS) return;
      leaveRoom(c);
      const id = makeRoomCode();
      const title = safeTitle || `猫鼠校园 #${id}`;
      const password = cleanPassword(m.password);
      const slots = buildInitialSlots(mode, matchSize);
      let sIdx = slots.findIndex((s) => s.team === preferTeam);
      if (sIdx < 0) sIdx = 0;
      const dst = slots[sIdx];
      slots[sIdx] = {
        slotKey: dst.slotKey,
        team: dst.team,
        slotIdx: dst.slotIdx,
        isHuman: true,
        sid: c.sid,
        uid: c.uid,
        gid: c.gid,
        name: c.name,
        lastPos: null,
        drinkLog: [],
        lastTagAt: 0,
      };
      const isLive = t === 'publish_live_room';
      const room = {
        id,
        title,
        password,
        hostSid: c.sid,
        mapId: 'dorms_core',
        mode,
        matchSize,
        difficulty,
        status: isLive ? 'playing' : 'waiting',
        phase: 'hide',
        phaseTimer: mode === 'infection' ? 160 : 180,
        isQuickPublic: Boolean(isLive && !password),
        slots,
        members: new Set([c]),
        chat: [],
        createdAt: Date.now(),
      };
      rooms.set(id, room);
      c.roomId = id;
      if (apiRef && apiRef.analytics) apiRef.analytics.recordFeature('shooter_match', { userId: c.uid || 0 });
      pushRoomSys(room, isLive
        ? `「${c.name}」正在南区猫鼠大作战中（房间 ${id}，随时点击加入热替补 AI！）`
        : `「${c.name}」创建了《猫鼠校园》房间 ${id}（${mode === 'infection' ? '变猫狂欢' : '泡泡营救'} · ${matchSize}人局）`);
      send(c, { t: 'room_joined', room: serializeRoom(room, c.sid) });
      broadcastRoomsList();
    };

    if (rawTitle && !chk.blocked && apiRef && typeof apiRef.moderateText === 'function' && apiRef.aliyunMod && apiRef.aliyunMod.isEnabled()) {
      apiRef.moderateText(rawTitle, 'room', { subject: '猫鼠房间名', skipLocal: true, userId: c.uid, userName: c.name })
        .then((mod) => {
          if (c.dead) return;
          if (mod && mod.blocked && t === 'create_room') return send(c, { t: 'err', m: mod.error || '房间名未通过审核' });
          finishCreate(mod && mod.blocked ? '' : rawTitle);
        }).catch(() => finishCreate(''));
      return;
    }
    finishCreate(chk.blocked ? '' : rawTitle);
    return;
  }

  // 加入房间（支持等待中与进行中热替补 AI）
  if (t === 'join_room') {
    const code = cleanStr(m.roomId, 8).toUpperCase();
    const room = rooms.get(code);
    if (!room) return send(c, { t: 'err', m: '房间不存在或已解散' });
    if (c.roomId === room.id) return send(c, { t: 'room_joined', room: serializeRoom(room, c.sid) });
    if (room.password) {
      const provided = cleanPassword(m.password);
      if (!provided) return send(c, { t: 'err', code: 'PASSWORD_REQUIRED', roomId: room.id, m: '该房间已设密码，请输入房间密码' });
      if (provided !== room.password) return send(c, { t: 'err', code: 'PASSWORD_WRONG', roomId: room.id, m: '房间密码错误，请重新输入' });
    }
    leaveRoom(c);

    // 优先分配给还有 AI 空位的期望阵营，否则优先鼠阵营或任意空位
    const preferTeam = (m.team === 'cat' || m.team === 'mouse') ? m.team : 'mouse';
    let sIdx = room.slots.findIndex((s) => s.team === preferTeam && !s.isHuman);
    if (sIdx < 0) sIdx = room.slots.findIndex((s) => !s.isHuman);
    if (sIdx < 0) return send(c, { t: 'err', m: '该房间真人席位已满' });

    const rep = room.slots[sIdx];
    room.slots[sIdx] = {
      slotKey: rep.slotKey,
      team: rep.team,
      slotIdx: rep.slotIdx,
      isHuman: true,
      sid: c.sid,
      uid: c.uid,
      gid: c.gid,
      name: c.name,
      lastPos: null,
      drinkLog: [],
      lastTagAt: 0,
    };
    room.members.add(c);
    c.roomId = room.id;
    if (apiRef && apiRef.analytics) apiRef.analytics.recordFeature('shooter_match', { userId: c.uid || 0 });

    const teamLabel = rep.team === 'cat' ? '猫方' : '鼠方';
    pushRoomSys(room, `「${c.name}」加入${teamLabel}`);
    const ser = serializeRoom(room);
    send(c, { t: 'room_joined', room: ser });
    broadcastToRoom(room, { t: 'room_state', room: ser, notice: `「${c.name}」加入${teamLabel}` }, c.sid);
    if (room.status === 'playing') {
      send(c, { t: 'match_start', room: ser, hotJoin: true });
    }
    broadcastRoomsList();
    return;
  }

  if (t === 'leave_room') {
    leaveRoom(c);
    send(c, { t: 'room_left' });
    return;
  }

  // 以下消息需在房间内
  const room = c.roomId ? rooms.get(c.roomId) : null;
  if (!room) return;
  const mySlot = findSlotBySid(room, c.sid);
  if (!mySlot) return;

  if (t === 'switch_team' && room.status === 'waiting') {
    const otherTeam = mySlot.team === 'cat' ? 'mouse' : 'cat';
    const targetIdx = room.slots.findIndex((s) => s.team === otherTeam && !s.isHuman);
    if (targetIdx < 0) return send(c, { t: 'err', m: `${otherTeam === 'cat' ? '猫猫' : '鼠鼠'}阵营真人席位已满` });
    const oldIdx = room.slots.indexOf(mySlot);
    const dst = room.slots[targetIdx];
    room.slots[oldIdx] = makeAiSlot(mySlot.team, mySlot.slotIdx);
    room.slots[targetIdx] = { ...mySlot, slotKey: dst.slotKey, team: dst.team, slotIdx: dst.slotIdx };
    const ser = serializeRoom(room);
    broadcastToRoom(room, { t: 'room_state', room: ser });
    broadcastRoomsList();
    return;
  }

  if (t === 'update_config' && room.hostSid === c.sid && room.status === 'waiting') {
    const nextMode = m.mode === 'infection' ? 'infection' : (m.mode === 'classic' ? 'classic' : room.mode);
    const nextSize = Number(m.matchSize) >= 10 ? 10 : (Number(m.matchSize) === 6 ? 6 : room.matchSize);
    const nextDiff = ['recruit', 'veteran', 'radiant'].includes(m.difficulty) ? m.difficulty : room.difficulty;
    const needRebuild = nextMode !== room.mode || nextSize !== room.matchSize;
    room.mode = nextMode;
    room.matchSize = nextSize;
    room.difficulty = nextDiff;
    if (needRebuild) {
      const humans = room.slots.filter((s) => s.isHuman);
      const nextSlots = buildInitialSlots(room.mode, room.matchSize);
      for (const h of humans) {
        let idx = nextSlots.findIndex((s) => s.team === h.team && !s.isHuman);
        if (idx < 0) idx = nextSlots.findIndex((s) => !s.isHuman);
        if (idx >= 0) {
          const dst = nextSlots[idx];
          nextSlots[idx] = { ...h, slotKey: dst.slotKey, team: dst.team, slotIdx: dst.slotIdx };
        }
      }
      room.slots = nextSlots;
    }
    broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room) });
    broadcastRoomsList();
    return;
  }

  if (t === 'start_match' && room.hostSid === c.sid && room.status === 'waiting') {
    room.status = 'playing';
    room.phase = 'hide';
    room.phaseTimer = room.mode === 'infection' ? 160 : 180;
    const ser = serializeRoom(room);
    broadcastToRoom(room, { t: 'match_start', room: ser, hotJoin: false, autoCreated: false, isReplay: false });
    broadcastRoomsList();
    return;
  }

  // 同局连玩「再来一局」：公开局任意在场真人、私人房由房主触发，全房直接齐开新一轮不散场！
  if (t === 'replay_match') {
    const canTrigger = room.hostSid === c.sid || (room.isQuickPublic && room.phase === 'ended');
    if (!canTrigger) {
      return send(c, { t: 'err', m: '等待房主点击「再来一局」开启下一轮' });
    }
    if (room.isQuickPublic && room.hostSid !== c.sid) {
      room.hostSid = c.sid;
    }
    room.status = 'playing';
    room.phase = 'hide';
    room.phaseTimer = room.mode === 'infection' ? 160 : 180;
    // 连局微轮换一次猫/鼠身份体验（仅在场真人超过 1 人且为公开连局时轮换首位猫，增加新鲜感）
    const ser = serializeRoom(room);
    pushRoomSys(room, `「${c.name}」开启了新一局`);
    broadcastToRoom(room, { t: 'match_start', room: ser, hotJoin: false, autoCreated: false, isReplay: true });
    broadcastRoomsList();
    return;
  }

  if (t === 'back_to_waiting' && room.hostSid === c.sid) {
    room.status = 'waiting';
    room.phase = 'hide';
    broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room), notice: '房主已将房间切回准备大厅' });
    broadcastRoomsList();
    return;
  }

  if (t === 'chat') {
    if (now - c.lastChat < 450) return;
    const text = cleanStr(m.text, 90);
    if (!text) return;
    const chk = checkTextSafe(text, 'chat');
    if (chk.blocked) return send(c, { t: 'err', m: chk.error });
    c.lastChat = now;
    const channel = m.channel === 'team' ? 'team' : 'all';
    const pushMsg = () => {
      const entry = {
        id: nextMsgId++,
        kind: 'chat',
        channel,
        fromSid: c.sid,
        fromUid: c.uid,
        fromName: c.name,
        fromTeam: mySlot.team,
        text,
        ts: Date.now(),
      };
      if (channel === 'all') {
        room.chat.push(entry);
        if (room.chat.length > 40) room.chat.shift();
        broadcastToRoom(room, { t: 'chat', msg: entry });
      } else {
        for (const peer of room.members) {
          const ps = findSlotBySid(room, peer.sid);
          if (ps && ps.team === mySlot.team) send(peer, { t: 'chat', msg: entry });
        }
      }
    };
    if (apiRef && typeof apiRef.moderateText === 'function' && apiRef.aliyunMod && apiRef.aliyunMod.isEnabled()) {
      apiRef.moderateText(text, 'chat', { subject: '猫鼠房间聊天', skipLocal: true, userId: c.uid, userName: c.name })
        .then((mod) => {
          if (c.dead) return;
          if (mod && mod.blocked) return send(c, { t: 'err', m: mod.error || '消息未通过审核' });
          pushMsg();
        }).catch(() => {});
      return;
    }
    pushMsg();
    return;
  }

  // ===== 局内实时同步消息 =====
  if (room.status !== 'playing') return;

  if (t === 'p_state') {
    const x = Math.max(MAP_BOUNDS.minX, Math.min(MAP_BOUNDS.maxX, Number(m.x || 0)));
    const y = Math.max(MAP_BOUNDS.minY, Math.min(MAP_BOUNDS.maxY, Number(m.y || 0)));
    const z = Math.max(MAP_BOUNDS.minZ, Math.min(MAP_BOUNDS.maxZ, Number(m.z || 0)));
    mySlot.lastPos = { x, y, z, ts: now };
    if (m.team === 'cat' || m.team === 'mouse') mySlot.team = m.team;
    broadcastToRoom(room, {
      t: 'p_state',
      sid: c.sid,
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      z: +z.toFixed(2),
      yaw: +Number(m.yaw || 0).toFixed(3),
      crouch: m.crouch ? 1 : 0,
      moving: m.moving ? 1 : 0,
      team: mySlot.team,
      state: cleanStr(m.state || 'free', 14),
      disguise: cleanStr(m.disguise || '', 12),
    }, c.sid);
    return;
  }

  if (t === 'p_tag') {
    if (mySlot.team !== 'cat') return;
    if (now - (mySlot.lastTagAt || 0) < 350) return;
    const targetSid = Number(m.targetSid || 0);
    const targetSlot = findSlotBySid(room, targetSid);
    if (!targetSlot || targetSlot.team !== 'mouse') return;
    if (mySlot.lastPos && targetSlot.lastPos) {
      const dist = Math.hypot(mySlot.lastPos.x - targetSlot.lastPos.x, mySlot.lastPos.z - targetSlot.lastPos.z);
      if (dist > 7.5) return; // 服务端防远距隔空抓人
    }
    mySlot.lastTagAt = now;
    broadcastToRoom(room, {
      t: 'p_tag',
      catSid: c.sid,
      catName: c.name,
      targetSid,
      mode: room.mode,
    }, c.sid);
    return;
  }

  if (t === 'p_rescue') {
    if (mySlot.team !== 'mouse') return;
    const targetSid = Number(m.targetSid || 0);
    const targetSlot = findSlotBySid(room, targetSid);
    if (!targetSlot || targetSlot.team !== 'mouse') return;
    if (mySlot.lastPos && targetSlot.lastPos) {
      const dist = Math.hypot(mySlot.lastPos.x - targetSlot.lastPos.x, mySlot.lastPos.z - targetSlot.lastPos.z);
      if (dist > 6.5) return;
    }
    broadcastToRoom(room, {
      t: 'p_rescue',
      rescuerSid: c.sid,
      rescuerName: c.name,
      targetSid,
    }, c.sid);
    return;
  }

  if (t === 'p_drink') {
    const action = m.action === 'use' ? 'use' : 'pick';
    const drinkId = cleanStr(m.drinkId, 20);
    if (!VALID_DRINKS.has(drinkId)) return;
    if (action === 'pick') {
      const stId = cleanStr(m.stationId, 16);
      const nearAny = mySlot.lastPos
        ? VENDING_STATIONS.some((v) => Math.hypot(mySlot.lastPos.x - v.x, mySlot.lastPos.z - v.z) <= 15.0)
        : true;
      if (!nearAny) return;
      mySlot.drinkLog = (mySlot.drinkLog || []).filter((ts) => now - ts < 10000);
      if (mySlot.drinkLog.length >= 3) return;
      mySlot.drinkLog.push(now);
      broadcastToRoom(room, { t: 'p_drink', sid: c.sid, action: 'pick', stationId: stId, drinkId }, c.sid);
    } else {
      broadcastToRoom(room, {
        t: 'p_drink',
        sid: c.sid,
        action: 'use',
        drinkId,
        x: +Number(m.x || 0).toFixed(2),
        y: +Number(m.y || 0).toFixed(2),
        z: +Number(m.z || 0).toFixed(2),
        yaw: +Number(m.yaw || 0).toFixed(3),
        disguiseProp: cleanStr(m.disguiseProp || '', 12),
      }, c.sid);
    }
    return;
  }

  if (t === 'p_skill') {
    const kind = cleanStr(m.kind, 16);
    if (!VALID_SKILLS.has(kind)) return;
    broadcastToRoom(room, {
      t: 'p_skill',
      sid: c.sid,
      team: mySlot.team,
      kind,
      text: cleanStr(m.text || '', 24),
      x: +Number(m.x || 0).toFixed(2),
      y: +Number(m.y || 0).toFixed(2),
      z: +Number(m.z || 0).toFixed(2),
    }, c.sid);
    return;
  }

  if (t === 'sync_match' && room.hostSid === c.sid) {
    const nextPhase = cleanStr(m.phase || 'live', 12);
    const prevPhase = room.phase;
    room.phase = nextPhase;
    room.phaseTimer = +Number(m.phaseTimer || 0).toFixed(1);
    if (prevPhase !== nextPhase && (nextPhase === 'ended' || nextPhase === 'finale')) {
      broadcastRoomsList();
    }
    broadcastToRoom(room, {
      t: 'sync_match',
      phase: room.phase,
      phaseTimer: room.phaseTimer,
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
    if (!CATMOUSE_ONLINE_ENABLED) {
      try { sock.end('HTTP/1.1 410 Gone\r\nConnection: close\r\n\r\nOffline'); } catch {}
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
    const name = user && user.name ? String(user.name) : `北航同学#${sid}`;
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
      dead: false,
      lastMsg: now,
      lastChat: 0,
      tokens: 60,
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
      lobbyChat: lobbyChat.slice(-24),
    });
    if (head && head.length) parseFrames(c, head);
  });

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
            broadcastToRoom(room, { t: 'room_state', room: serializeRoom(room) });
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

  setInterval(() => {
    const now = Date.now();
    for (const c of [...clients]) {
      if (now - c.lastMsg > IDLE_MS) kill(c, 1001);
    }
  }, 30000).unref();
}

module.exports = { attach, WS_PATH };
