import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createPixelHuman3D, getCampusOutfitById } from '../../../avatar-studio/src/character.js';
import { AGENTS, AGENT_LIST, AI_DIFFICULTIES, TEAM_META, WEAPONS } from './shooter-config.js';
import { raycastActors } from './shooter-weapons.js';

/**
 * 《航迹协议 · BUAA VALOR》战术 AI 机器人与 3D 特工实体系统
 * - 复用全校 character.js 像素小人（ambientNpc: true 共享图集材质，0 新增自定义 Shader）
 * - 配队伍清晰脚环、手持简化光子步枪、被雷达扫描时穿透墙体可见的全息定位标
 * - 支持路点图 Dijkstra 寻路、烟雾视线阻断、急停点射、死斗追击、爆破分工进点/下包/回防拆包
 */

const BOT_NAMES_ATK = ['凌风·AI', '星轨·AI', '逐日·AI', '天枢·AI', '长空·AI'];
const BOT_NAMES_DEF = ['青冥·AI', '守望·AI', '北辰·AI', '云盾·AI', '玉衡·AI'];

export class ShooterBotManager {
  constructor(world, audio) {
    this.world = world;
    this.audio = audio;
    this.bots = [];
    this.adj = new Map();
    this._sharedGeoGun = new THREE.BoxGeometry(0.080, 0.096, 0.38);
    this._sharedGeoGunStock = new THREE.BoxGeometry(0.062, 0.072, 0.17);
    this._sharedGeoGunBarrel = new THREE.BoxGeometry(0.042, 0.042, 0.28);
    this._sharedGeoGunMag = new THREE.BoxGeometry(0.048, 0.150, 0.068);
    this._sharedGeoGunTrim = new THREE.BoxGeometry(0.084, 0.020, 0.26);
    this._sharedGeoMuzzle = new THREE.PlaneGeometry(0.22, 0.060);
    this._sharedGeoRing = new THREE.RingGeometry(0.36, 0.48, 20);
    this._sharedGeoRing.rotateX(-Math.PI / 2);
    this._sharedGeoReveal = new THREE.OctahedronGeometry(0.26, 0);
    this._disposables = [
      this._sharedGeoGun,
      this._sharedGeoGunStock,
      this._sharedGeoGunBarrel,
      this._sharedGeoGunMag,
      this._sharedGeoGunTrim,
      this._sharedGeoMuzzle,
      this._sharedGeoRing,
      this._sharedGeoReveal,
    ];
    this._initSharedGunMaterials();
    this._tmpMuzzleWorld = new THREE.Vector3();
    this._tmpEye = new THREE.Vector3();
    this._tmpTargetEye = new THREE.Vector3();
    this._teamIntel = { atk: [], def: [] };
    this._actorMotion = new Map();
    this._elapsed = 0;
  }

  _makePixelTex(w, h, drawFn) {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this._disposables.push(tex);
    return tex;
  }

  _initSharedGunMaterials() {
    const makeMat = (tex, roughness = 0.76, metalness = 0.14) => {
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness, metalness });
      this._disposables.push(m);
      return m;
    };
    const texEnd = this._makePixelTex(6, 6, (c) => {
      c.fillStyle = '#1b2530'; c.fillRect(0, 0, 6, 6);
      c.fillStyle = '#334558'; c.fillRect(1, 1, 4, 4);
      c.fillStyle = '#141c24'; c.fillRect(2, 2, 2, 2);
    });
    const mEnd = makeMat(texEnd, 0.80, 0.14);

    const buildTeamGunSet = (t) => {
      const texSide = this._makePixelTex(20, 6, (c) => {
        c.fillStyle = t.base; c.fillRect(0, 0, 20, 6);
        c.fillStyle = t.panel; c.fillRect(0, 0, 20, 1);
        c.fillStyle = t.shadow; c.fillRect(0, 5, 20, 1);
        c.fillStyle = t.contrast; c.fillRect(2, 1, 5, 3); c.fillRect(13, 2, 4, 3);
        c.fillStyle = t.accentA; c.fillRect(4, 2, 4, 2); c.fillRect(14, 2, 3, 2);
        c.fillStyle = t.accentB; c.fillRect(9, 1, 3, 3);
        c.fillStyle = '#141c24'; c.fillRect(11, 4, 1, 1); c.fillRect(13, 4, 1, 1);
      });
      const texTop = this._makePixelTex(6, 20, (c) => {
        c.fillStyle = t.base; c.fillRect(0, 0, 6, 20);
        c.fillStyle = t.panel; c.fillRect(1, 0, 4, 20);
        c.fillStyle = t.contrast; c.fillRect(0, 3, 6, 4); c.fillRect(1, 12, 4, 4);
        c.fillStyle = t.accentA; c.fillRect(1, 4, 4, 2);
        c.fillStyle = t.accentB; c.fillRect(1, 13, 4, 2);
      });
      const mSide = makeMat(texSide, 0.72, 0.14);
      const mTop = makeMat(texTop, 0.72, 0.14);
      return [mSide, mSide, mTop, mTop, mEnd, mEnd];
    };

    this._matGunAlly = buildTeamGunSet({
      base: '#28425e', panel: '#3e6288', contrast: '#dde9f4',
      shadow: '#192a3d', accentA: '#52d6ff', accentB: '#f0c256',
    });
    this._matGunEnemy = buildTeamGunSet({
      base: '#2d3542', panel: '#455163', contrast: '#e0d8cf',
      shadow: '#1c222b', accentA: '#f5b849', accentB: '#ff5d73',
    });

    const texDark = this._makePixelTex(12, 6, (c) => {
      c.fillStyle = '#232f3d'; c.fillRect(0, 0, 12, 6);
      c.fillStyle = '#334558'; c.fillRect(0, 0, 12, 1); c.fillRect(2, 2, 3, 2); c.fillRect(7, 2, 3, 2);
      c.fillStyle = '#17202a'; c.fillRect(0, 5, 12, 1);
    });
    this._matGunDark = makeMat(texDark, 0.80, 0.12);

    const texBarrelSide = this._makePixelTex(12, 4, (c) => {
      c.fillStyle = '#cfdbe6'; c.fillRect(0, 0, 12, 4);
      c.fillStyle = '#eef5fb'; c.fillRect(0, 0, 12, 1);
      c.fillStyle = '#8fa4b8'; c.fillRect(0, 3, 12, 1);
      c.fillStyle = '#384b5e'; c.fillRect(3, 1, 2, 2); c.fillRect(8, 1, 2, 2);
    });
    const texBarrelTop = this._makePixelTex(4, 12, (c) => {
      c.fillStyle = '#d7e3ee'; c.fillRect(0, 0, 4, 12);
      c.fillStyle = '#384b5e'; c.fillRect(1, 3, 2, 2); c.fillRect(1, 8, 2, 2);
    });
    const mBSide = makeMat(texBarrelSide, 0.74, 0.12);
    const mBTop = makeMat(texBarrelTop, 0.74, 0.12);
    this._matGunBarrel = [mBSide, mBSide, mBTop, mBTop, mEnd, mEnd];
  }

  buildNavGraph(mapDef) {
    this.adj.clear();
    if (!mapDef || !mapDef.waypoints) return;
    // 启动时自动微调任何贴墙路点到安全空位，避免 AI 贴边撞墙
    for (const wp of mapDef.waypoints) {
      this.adj.set(wp.id, []);
      if (!wp.elevated && this.world.isPositionBlocked(wp.x, wp.z, 0.48, 0.08)) {
        const safe = this._findSafeNearby(wp.x, wp.z, 0.08);
        wp.x = safe.x;
        wp.z = safe.z;
      }
    }
    for (const [a, b] of (mapDef.waypointEdges || [])) {
      const wa = mapDef.waypoints[a];
      const wb = mapDef.waypoints[b];
      if (!wa || !wb) continue;
      const w = Math.hypot(wa.x - wb.x, wa.z - wb.z);
      this.adj.get(a)?.push({ to: b, w });
      this.adj.get(b)?.push({ to: a, w });
    }
  }

  _findSafeNearby(x, z, feetY = 0.08) {
    if (!this.world.isPositionBlocked(x, z, 0.44, feetY)) return { x, z };
    for (let r = 0.8; r <= 4.8; r += 0.8) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const tx = x + Math.cos(ang) * r;
        const tz = z + Math.sin(ang) * r;
        if (!this.world.isPositionBlocked(tx, tz, 0.44, feetY)) {
          return { x: tx, z: tz };
        }
      }
    }
    return { x, z };
  }

  /**
   * 视线优先路点查找：优先选取与当前位置之间无楼体墙阻挡的最近路点，根治隔楼选点撞墙死循环！
   */
  findNearestWaypoint(x, z, mapDef, y = 0.08) {
    if (!mapDef || !mapDef.waypoints || !mapDef.waypoints.length) return 0;
    const fromPt = { x, y: y + 1.1, z };
    let bestVisId = -1;
    let bestVisD = Infinity;
    let bestAnyId = 0;
    let bestAnyD = Infinity;

    for (const wp of mapDef.waypoints) {
      const d2 = (wp.x - x) * (wp.x - x) + (wp.z - z) * (wp.z - z);
      if (d2 < bestAnyD) {
        bestAnyD = d2;
        bestAnyId = wp.id;
      }
      if (d2 < bestVisD && d2 < 95 * 95) {
        const toY = wp.elevated ? 2.4 : 1.1;
        if (this.world.hasLineOfSight(fromPt, { x: wp.x, y: toY, z: wp.z }, false)) {
          bestVisD = d2;
          bestVisId = wp.id;
        }
      }
    }
    return bestVisId >= 0 ? bestVisId : bestAnyId;
  }

  computePath(startId, goalId, mapDef) {
    if (startId === goalId) return [goalId];
    const dist = new Map();
    const prev = new Map();
    const unvisited = new Set();
    for (const wp of mapDef.waypoints) {
      dist.set(wp.id, Infinity);
      unvisited.add(wp.id);
    }
    dist.set(startId, 0);

    while (unvisited.size > 0) {
      let u = null;
      let best = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id);
        if (d < best) { best = d; u = id; }
      }
      if (u === null || best === Infinity) break;
      unvisited.delete(u);
      if (u === goalId) break;
      const edges = this.adj.get(u) || [];
      for (const e of edges) {
        if (!unvisited.has(e.to)) continue;
        const alt = best + e.w;
        if (alt < dist.get(e.to)) {
          dist.set(e.to, alt);
          prev.set(e.to, u);
        }
      }
    }
    const path = [];
    let cur = goalId;
    while (cur !== undefined) {
      path.push(cur);
      if (cur === startId) break;
      cur = prev.get(cur);
    }
    path.reverse();
    return path.length ? path : [goalId];
  }

  /**
   * 按双方阵容创建全部 AI / 远端真人实体（支持多人联机房间槽位：真人自动替换对应 AI）
   */
  spawnRoster(teamSize, playerTeam, difficultyId, mapDef, roomSlots = null, mySid = 0) {
    this.clearBots();
    this.buildNavGraph(mapDef);
    const diff = AI_DIFFICULTIES[difficultyId] || AI_DIFFICULTIES.veteran;

    if (Array.isArray(roomSlots) && roomSlots.length > 0) {
      for (let i = 0; i < roomSlots.length; i++) {
        const s = roomSlots[i];
        if (s.isHuman && mySid && s.sid === mySid) continue;
        const agentDef = AGENTS[s.agentId] || AGENTS[AGENT_LIST[i % AGENT_LIST.length]];
        const bot = this._createBotEntity({
          id: `slot_${s.slotKey}`,
          slotKey: s.slotKey,
          name: s.name,
          team: s.team,
          agentId: agentDef.id,
          outfitId: agentDef.outfitId,
          diff,
          isAlly: s.team === playerTeam,
          isRemoteHuman: !!s.isHuman,
          remoteSid: s.isHuman ? (s.sid || 0) : 0,
          uid: s.uid || 0,
          gid: s.gid || '',
        });
        bot.kills = s.kills || 0;
        bot.deaths = s.deaths || 0;
        this.bots.push(bot);
      }
      return this.bots;
    }

    const teams = ['atk', 'def'];
    let idxCounter = 0;

    for (const team of teams) {
      const botCount = team === playerTeam ? Math.max(0, teamSize - 1) : teamSize;
      const names = team === 'atk' ? BOT_NAMES_ATK : BOT_NAMES_DEF;
      for (let i = 0; i < botCount; i++) {
        const agentId = AGENT_LIST[(idxCounter + i) % AGENT_LIST.length];
        const agentDef = AGENTS[agentId];
        const bot = this._createBotEntity({
          id: `bot_${team}_${i}`,
          slotKey: `${team}_${team === playerTeam ? i + 1 : i}`,
          name: names[i % names.length],
          team,
          agentId,
          outfitId: agentDef.outfitId,
          diff,
          isAlly: team === playerTeam,
          isRemoteHuman: false,
          remoteSid: 0,
          uid: 0,
          gid: '',
        });
        this.bots.push(bot);
        idxCounter++;
      }
    }
    return this.bots;
  }

  /**
   * 局中动态同步房间槽位：真人中途加入无缝替代对应 AI，离开后 AI 自动接管补位
   */
  syncRoomSlots(roomSlots, mySid, playerTeam, difficultyId, mapDef) {
    if (!Array.isArray(roomSlots) || !roomSlots.length) return;
    const diff = AI_DIFFICULTIES[difficultyId] || AI_DIFFICULTIES.veteran;
    const validKeys = new Set();

    for (const s of roomSlots) {
      if (s.isHuman && mySid && s.sid === mySid) continue;
      validKeys.add(s.slotKey);
      let bot = this.bots.find((b) => b.slotKey === s.slotKey);
      if (!bot) {
        const agentDef = AGENTS[s.agentId] || AGENTS.aero;
        bot = this._createBotEntity({
          id: `slot_${s.slotKey}`,
          slotKey: s.slotKey,
          name: s.name,
          team: s.team,
          agentId: agentDef.id,
          outfitId: agentDef.outfitId,
          diff,
          isAlly: s.team === playerTeam,
          isRemoteHuman: !!s.isHuman,
          remoteSid: s.isHuman ? (s.sid || 0) : 0,
          uid: s.uid || 0,
          gid: s.gid || '',
        });
        const spPool = (s.team === 'atk' ? mapDef?.atkSpawns : mapDef?.defSpawns) || mapDef?.tdmSpawns || [];
        const sp = spPool[0] || { x: -22, z: -239, yaw: 0 };
        this.placeBot(bot, sp.x, sp.z, sp.yaw, 'vandal', 25);
        this.bots.push(bot);
      } else {
        const changedOwner = bot.isRemoteHuman !== !!s.isHuman || (bot.remoteSid || 0) !== (s.isHuman ? (s.sid || 0) : 0);
        bot.isRemoteHuman = !!s.isHuman;
        bot.remoteSid = s.isHuman ? (s.sid || 0) : 0;
        bot.uid = s.uid || 0;
        bot.gid = s.gid || '';
        bot.name = s.name;
        bot.team = s.team;
        bot.isAlly = s.team === playerTeam;
        bot.agentId = s.agentId || bot.agentId;
        if (changedOwner) {
          bot.remoteHasPos = false;
          bot.path = [];
          bot.pathIdx = 0;
          if (!bot.alive) {
            bot.alive = true;
            bot.hp = 100;
            bot.shield = 25;
            bot.deathAnimTimer = 0;
            bot.mesh.visible = true;
            if (bot.ring) bot.ring.visible = true;
            const limbs = bot.mesh.userData?.limbs;
            if (limbs?.bodyRoot) {
              limbs.bodyRoot.position.set(0, 0, 0);
              limbs.bodyRoot.rotation.set(0, 0, 0);
            }
          }
        }
      }
    }

    // 移除已被本机接管或不再存在的槽位
    for (let i = this.bots.length - 1; i >= 0; i--) {
      if (!validKeys.has(this.bots[i].slotKey)) {
        const b = this.bots[i];
        if (b.mesh && b.mesh.parent) b.mesh.parent.remove(b.mesh);
        if (b._mats) {
          for (const m of b._mats) {
            try { m.dispose(); } catch {}
          }
        }
        this.bots.splice(i, 1);
      }
    }
    this.setBotTeamColors(playerTeam);
  }

  applyRemoteState(m) {
    if (!m || !m.sid) return;
    const bot = this.bots.find((b) => b.isRemoteHuman && b.remoteSid === m.sid);
    if (!bot) return;

    bot.remoteTargetPos.set(Number(m.x) || 0, Number(m.y) || 0.08, Number(m.z) || 0);
    // FPSController yaw=0 朝向 -Z，第三人称像素小人 yaw=0 朝向 +Z，+PI 完美对齐正反面！
    bot.remoteTargetYaw = (Number(m.yaw) || 0) + Math.PI;
    bot.remoteTargetPitch = Math.max(-0.55, Math.min(0.55, -(Number(m.pitch) || 0)));
    bot.crouching = !!m.crouch;
    bot.remoteMoving = !!m.moving;
    bot.remoteAiming = !!m.aiming;
    if (m.weaponId) bot.weaponId = m.weaponId;
    if (typeof m.hp === 'number') bot.hp = m.hp;
    if (typeof m.shield === 'number') bot.shield = m.shield;

    const nextAlive = !!m.alive;
    if (!bot.remoteHasPos) {
      bot.remoteHasPos = true;
      bot.position.copy(bot.remoteTargetPos);
      bot.yaw = bot.remoteTargetYaw;
      bot.aimPitch = bot.remoteTargetPitch;
      bot.mesh.position.copy(bot.position);
      bot.mesh.rotation.y = bot.yaw;
    }

    if (bot.alive && !nextAlive) {
      bot.alive = false;
      this.notifyBotDeath(bot, false);
    } else if (!bot.alive && nextAlive) {
      bot.alive = true;
      bot.deathAnimTimer = 0;
      bot.position.copy(bot.remoteTargetPos);
      bot.mesh.position.copy(bot.position);
      bot.mesh.visible = true;
      if (bot.ring) bot.ring.visible = true;
      const limbs = bot.mesh.userData?.limbs;
      if (limbs?.bodyRoot) {
        limbs.bodyRoot.position.set(0, 0, 0);
        limbs.bodyRoot.rotation.set(0, 0, 0);
      }
    }
  }

  triggerRemoteFire(sid) {
    const bot = this.bots.find((b) => b.isRemoteHuman && b.remoteSid === sid);
    if (!bot || !bot.alive) return null;
    bot.recoilKick = 1.0;
    bot.muzzleTimer = 0.065;
    if (bot.gunMuzzle) {
      bot.gunMuzzle.visible = true;
      bot.gunMuzzle.rotation.z = Math.random() * Math.PI;
      bot.gunMuzzle.scale.setScalar(0.88 + Math.random() * 0.3);
    }
    return bot;
  }

  _createBotEntity({ id, slotKey = '', name, team, agentId, outfitId, diff, isAlly, isRemoteHuman = false, remoteSid = 0, uid = 0, gid = '' }) {
    const teamColor = isAlly ? 0x4fd2ff : 0xff4e66;
    const outfit = getCampusOutfitById(outfitId);
    // 复用全校共享水彩像素小人图集材质（ambientNpc: true → 0 新增 Shader）
    const mesh = createPixelHuman3D({
      ...outfit,
      ambientNpc: true,
    });

    // 手持极简像素方块步枪（5 块方体拼接 + 共享阵营像素拼色材质，与 character.js 像素小人画风完全统一）
    const gunTrimMat = new THREE.MeshBasicMaterial({
      color: isAlly ? 0x52d6ff : 0xf5c558,
    });
    const muzzleMat = new THREE.MeshBasicMaterial({
      color: isAlly ? 0x7ce4ff : 0xffd270,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const gunPivot = new THREE.Group();
    const gun = new THREE.Group();
    const gBody = new THREE.Mesh(this._sharedGeoGun, isAlly ? this._matGunAlly : this._matGunEnemy);
    gBody.position.set(0, 0.015, 0.09);
    const gStock = new THREE.Mesh(this._sharedGeoGunStock, this._matGunDark);
    gStock.position.set(0, -0.006, -0.14);
    const gBarrel = new THREE.Mesh(this._sharedGeoGunBarrel, this._matGunBarrel);
    gBarrel.position.set(0, 0.022, 0.40);
    const gMag = new THREE.Mesh(this._sharedGeoGunMag, this._matGunDark);
    gMag.position.set(0, -0.088, 0.16);
    gMag.rotation.x = 0.24;
    const gTrim = new THREE.Mesh(this._sharedGeoGunTrim, gunTrimMat);
    gTrim.position.set(0, 0.048, 0.10);

    // 简洁像素枪口闪光
    const gunMuzzle = new THREE.Group();
    gunMuzzle.position.set(0, 0.022, 0.56);
    const mf1 = new THREE.Mesh(this._sharedGeoMuzzle, muzzleMat);
    const mf2 = new THREE.Mesh(this._sharedGeoMuzzle, muzzleMat);
    mf2.rotation.z = Math.PI * 0.5;
    gunMuzzle.add(mf1, mf2);
    gunMuzzle.visible = false;

    gun.add(gBody, gStock, gBarrel, gMag, gTrim, gunMuzzle);
    gunPivot.add(gun);
    gunPivot.position.set(-0.145, 0.425, 0.23);
    const limbs = mesh.userData?.limbs;
    if (limbs && limbs.upperBody) {
      limbs.upperBody.add(gunPivot);
    } else {
      mesh.add(gunPivot);
    }

    // 脚底队伍辨识光环（友方青蓝 / 敌方绯红，一眼区分敌我）
    const ringMat = new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: isAlly ? 0.58 : 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._sharedGeoRing, ringMat);
    ring.position.y = 0.05;
    mesh.add(ring);

    // 头顶侦察透视棱镜标（平时隐藏，被天眼雷达飞镖/绊线扫描命中时穿透墙体闪烁高亮！）
    const revealMat = new THREE.MeshBasicMaterial({
      color: 0xff5a6e,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    });
    const revealMark = new THREE.Mesh(this._sharedGeoReveal, revealMat);
    revealMark.position.y = 2.05;
    revealMark.renderOrder = 18;
    revealMark.visible = false;
    mesh.add(revealMark);

    this.world.root.add(mesh);

    return {
      id,
      slotKey,
      name,
      isPlayer: false,
      isRemoteHuman: !!isRemoteHuman,
      remoteSid: remoteSid || 0,
      uid: uid || 0,
      gid: gid || '',
      isAlly,
      team,
      agentId,
      diff,
      mesh,
      gunPivot,
      gun,
      gunBody: gBody,
      gunTrimMat,
      muzzleMat,
      gunMuzzle,
      ring,
      revealMark,
      _mats: [gunTrimMat, muzzleMat, ringMat, revealMat],
      position: new THREE.Vector3(-22, 0.08, -239),
      yaw: 0,
      remoteTargetPos: new THREE.Vector3(-22, 0.08, -239),
      remoteTargetYaw: 0,
      remoteTargetPitch: 0,
      remoteMoving: false,
      remoteAiming: false,
      remoteHasPos: false,
      hp: 100,
      shield: 25,
      alive: true,
      crouching: false,
      weaponId: 'vandal',
      kills: 0,
      deaths: 0,
      assists: 0,
      respawnTimer: 0,
      // 战术 AI 内部状态（智能掩体/预瞄记忆/听觉协同/全特工技能版）
      role: (() => {
        const idx = parseInt(String(slotKey || id).split('_').pop() || '0', 10) || 0;
        return idx % 3 === 1 ? 'flanker' : (idx % 3 === 2 ? 'anchor' : 'entry');
      })(),
      path: [],
      pathIdx: 0,
      goalWp: null,
      targetSite: null,
      fireCd: 0.35,
      reactionTimer: 0,
      burstLeft: 0,
      burstShotIdx: 0,
      burstPause: 0,
      magLeft: (WEAPONS.vandal?.magSize || 25),
      reloadTimer: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      strafeTimer: 0.75,
      walkPhase: Math.random() * 6,
      blindTimer: 0,
      concussTimer: 0,
      revealedTimer: 0,
      healRemaining: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirZ: 0,
      skillCd: 3.5 + Math.random() * 4.0,
      skillSecCd: 5.5 + Math.random() * 5.0,
      tripwirePlaced: false,
      lastSeenEnemyId: null,
      lastEnemyPos: new THREE.Vector3(),
      lastEnemyVel: new THREE.Vector3(),
      memoryTimer: 0,
      alertPos: new THREE.Vector3(),
      alertTimer: 0,
      recentDmgTaken: 0,
      combatMode: 'patrol',
      coverSpot: null,
      peekSpot: null,
      coverHoldTimer: 0,
      peekTimer: 0,
      coverSearchCd: 0,
      plantProgress: 0,
      defuseProgress: 0,
      avoidSign: Math.random() > 0.5 ? 1 : -1,
      stuckTimer: 0,
      hardStuckTimer: 0,
      lastProgressPos: new THREE.Vector3(-22, 0.08, -239),
      // 第三人称战斗动作状态机参数
      animSeed: Math.random() * 6.28,
      aimBlend: 0.7,
      crouchBlend: 0,
      aimPitch: 0,
      recoilKick: 0,
      muzzleTimer: 0,
      hitFlinch: 0,
      hitHeadshot: false,
      hitLocalFront: 1,
      hitLocalSide: 0,
      skillAnimTimer: 0,
      deathAnimTimer: 0,
      deathAnimDuration: 2.65,
      deathFallType: 'back_sprawl',
      deathSide: 1,
      deathHeadshot: false,
      deathKnockVel: new THREE.Vector3(),
      crouchHoldTimer: 0,
      doingObjective: false,
    };
  }

  /**
   * 广播敌我情报到队内战术黑板（队友在视野外也能及时回防、补枪与交叉火力）
   */
  _reportTeamIntel(team, pos, mapDef = null, enemyId = null, urgent = false) {
    if (!pos || (team !== 'atk' && team !== 'def')) return;
    const list = this._teamIntel[team];
    let siteId = null;
    if (mapDef && Array.isArray(mapDef.sites)) {
      for (const s of mapDef.sites) {
        if (Math.hypot(pos.x - s.x, pos.z - s.z) <= s.radius + 20) {
          siteId = s.id;
          break;
        }
      }
    }
    const existing = enemyId ? list.find((it) => it.enemyId === enemyId) : null;
    if (existing) {
      existing.x = pos.x;
      existing.y = pos.y || 0.08;
      existing.z = pos.z;
      existing.time = this._elapsed;
      existing.siteId = siteId || existing.siteId;
      existing.urgent = existing.urgent || urgent;
    } else {
      list.push({
        x: pos.x,
        y: pos.y || 0.08,
        z: pos.z,
        time: this._elapsed,
        siteId,
        enemyId,
        urgent,
      });
      if (list.length > 8) list.shift();
    }
  }

  /**
   * 听觉感知：玩家或对手开火时向周围敌方 AI 广播枪声（消音步枪听觉半径更短，真实还原战术听声辨位）
   */
  reportSound(pos, sourceTeam, radius = 44, actorId = null, mapDef = null) {
    if (!pos) return;
    const oppTeam = sourceTeam === 'atk' ? 'def' : 'atk';
    this._reportTeamIntel(oppTeam, pos, mapDef, actorId, false);
    const r2 = radius * radius;
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.alive || bot.isRemoteHuman || bot.team === sourceTeam) continue;
      const dx = pos.x - bot.position.x;
      const dz = pos.z - bot.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      // 非直面交火态立即扭头警觉并预瞄枪声来向
      if (!bot.lastSeenEnemyId) {
        bot.alertPos.set(pos.x, pos.y || 0.08, pos.z);
        bot.alertTimer = Math.max(bot.alertTimer, 3.6);
        if (bot.memoryTimer <= 0.5) {
          bot.lastEnemyPos.set(pos.x, pos.y || 0.08, pos.z);
          bot.memoryTimer = Math.max(bot.memoryTimer, 2.8);
        }
        // 近距激烈交火主动放弃远路点，顺势靠拢切角抓人
        if (d2 < 32 * 32 && bot.combatMode === 'patrol' && !bot.doingObjective) {
          bot.path = [];
        }
      }
    }
  }

  notifyBotHit(bot, isHeadshot = false, attackerPos = null, attackerId = null, mapDef = null) {
    if (!bot || bot.isPlayer) return;
    bot.hitFlinch = isHeadshot ? 1.15 : 0.82;
    bot.hitHeadshot = !!isHeadshot;
    if (attackerPos) {
      const dx = attackerPos.x - bot.position.x;
      const dz = attackerPos.z - bot.position.z;
      const len = Math.hypot(dx, dz) || 1;
      const fx = Math.sin(bot.yaw);
      const fz = Math.cos(bot.yaw);
      const rx = -Math.cos(bot.yaw);
      const rz = Math.sin(bot.yaw);
      bot.hitLocalFront = (dx * fx + dz * fz) / len;
      bot.hitLocalSide = (dx * rx + dz * rz) / len;
    } else {
      bot.hitLocalFront = 1;
      bot.hitLocalSide = (bot.avoidSign || 1) * 0.4;
    }
    if (bot.isRemoteHuman || !bot.alive) return;

    bot.recentDmgTaken = Math.min(120, (bot.recentDmgTaken || 0) + (isHeadshot ? 55 : 32));
    if (attackerPos) {
      bot.alertPos.set(attackerPos.x, attackerPos.y || 0.08, attackerPos.z);
      bot.alertTimer = 5.0;
      bot.lastEnemyPos.set(attackerPos.x, attackerPos.y || 0.08, attackerPos.z);
      bot.memoryTimer = Math.max(bot.memoryTimer, 5.2);
      // 遭偷袭立刻缩短反应延迟，迅速回头反打或钻掩体！
      bot.reactionTimer = Math.min(bot.reactionTimer, bot.diff.reactionSec * 0.45);
      this._reportTeamIntel(bot.team, attackerPos, mapDef, attackerId, true);

      // 血量偏低或遭集火时立刻寻找最近汽车/灌木掩体规避！
      if ((bot.hp < 56 || bot.recentDmgTaken >= 42) && bot.combatMode !== 'take_cover') {
        const cov = this._findNearestCoverSpot(bot, attackerPos, 13.5);
        if (cov) {
          bot.coverSpot = cov;
          bot.peekSpot = cov.peekSpot || null;
          bot.combatMode = 'take_cover';
          bot.coverHoldTimer = 0.55 + Math.random() * 0.45;
        }
      }

      // 通知 34m 内空闲队友紧急回头补枪支援！
      for (let i = 0; i < this.bots.length; i++) {
        const mate = this.bots[i];
        if (!mate.alive || mate.isRemoteHuman || mate.id === bot.id || mate.team !== bot.team) continue;
        if (mate.lastSeenEnemyId) continue;
        const d = Math.hypot(mate.position.x - bot.position.x, mate.position.z - bot.position.z);
        if (d < 36) {
          mate.alertPos.set(attackerPos.x, attackerPos.y || 0.08, attackerPos.z);
          mate.alertTimer = Math.max(mate.alertTimer, 4.2);
          mate.lastEnemyPos.set(attackerPos.x, attackerPos.y || 0.08, attackerPos.z);
          mate.memoryTimer = Math.max(mate.memoryTimer, 4.0);
        }
      }
    }
  }

  notifyBotDeath(bot, isHeadshot = false, attackerPos = null, matchMode = 'tdm') {
    if (!bot || bot.isPlayer) return;
    const dur = matchMode === 'plant' ? 5.2 : 2.65;
    bot.deathAnimDuration = dur;
    bot.deathAnimTimer = dur;
    bot.deathHeadshot = !!isHeadshot;
    bot.hitFlinch = isHeadshot ? 1.2 : 0.85;
    bot.muzzleTimer = 0;

    // 依据来弹方向计算真实物理击退方向与三种倒地姿势（正面/爆头后仰大字倒地、背刺前扑倒地、侧击侧翻倒地）
    let kx = -Math.sin(bot.yaw);
    let kz = -Math.cos(bot.yaw);
    let fallType = 'back_sprawl';
    let sideSign = (bot.avoidSign || 1) >= 0 ? 1 : -1;
    if (attackerPos) {
      const tx = bot.position.x - attackerPos.x;
      const tz = bot.position.z - attackerPos.z;
      const len = Math.hypot(tx, tz);
      if (len > 0.1) {
        kx = tx / len;
        kz = tz / len;
        const fx = Math.sin(bot.yaw);
        const fz = Math.cos(bot.yaw);
        const rx = -Math.cos(bot.yaw);
        const rz = Math.sin(bot.yaw);
        // 来弹推进方向与角色面朝的点积：负值=正面迎击向后倒，正值=背后击中向前扑，居中=侧身翻倒
        const pushFwd = kx * fx + kz * fz;
        const pushRight = kx * rx + kz * rz;
        sideSign = pushRight >= 0 ? 1 : -1;
        if (isHeadshot || pushFwd <= -0.32) {
          fallType = 'back_sprawl';
        } else if (pushFwd >= 0.36) {
          fallType = 'front_collapse';
        } else {
          fallType = 'side_drop';
        }
      }
    }
    const knockSpd = isHeadshot ? 2.25 : 1.45;
    bot.deathFallType = fallType;
    bot.deathSide = sideSign;
    if (!bot.deathKnockVel) bot.deathKnockVel = new THREE.Vector3();
    bot.deathKnockVel.set(kx * knockSpd, 0, kz * knockSpd);

    if (bot.gunMuzzle) bot.gunMuzzle.visible = false;
    if (bot.ring) bot.ring.visible = false;
    if (bot.revealMark) bot.revealMark.visible = false;
  }

  placeBot(bot, x, z, yaw = 0, weaponId = 'vandal', shield = 25) {
    const safe = this._findSafeNearby(x, z, 0.08);
    const gy = this.world.getGroundHeight(safe.x, safe.z, 0.4);
    const wCfg = WEAPONS[weaponId] || WEAPONS.vandal;
    bot.position.set(safe.x, gy, safe.z);
    bot.yaw = yaw;
    bot.hp = 100;
    bot.shield = shield;
    bot.alive = true;
    bot.crouching = false;
    bot.weaponId = weaponId;
    bot.magLeft = wCfg.magSize || 25;
    bot.reloadTimer = 0;
    bot.respawnTimer = 0;
    bot.path = [];
    bot.pathIdx = 0;
    bot.blindTimer = 0;
    bot.concussTimer = 0;
    bot.revealedTimer = 0;
    bot.healRemaining = 0;
    bot.dashTimer = 0;
    bot.reactionTimer = 0;
    bot.burstLeft = 0;
    bot.burstShotIdx = 0;
    bot.burstPause = 0;
    bot.skillCd = 3.0 + Math.random() * 3.5;
    bot.skillSecCd = 5.0 + Math.random() * 4.5;
    bot.tripwirePlaced = false;
    bot.lastSeenEnemyId = null;
    bot.memoryTimer = 0;
    bot.alertTimer = 0;
    bot.recentDmgTaken = 0;
    bot.combatMode = 'patrol';
    bot.coverSpot = null;
    bot.peekSpot = null;
    bot.coverHoldTimer = 0;
    bot.peekTimer = 0;
    bot.coverSearchCd = 0;
    bot.stuckTimer = 0;
    bot.hardStuckTimer = 0;
    bot.aimBlend = 0.75;
    bot.crouchBlend = 0;
    bot.aimPitch = 0;
    bot.recoilKick = 0;
    bot.muzzleTimer = 0;
    bot.hitFlinch = 0;
    bot.hitLocalFront = 1;
    bot.hitLocalSide = 0;
    bot.skillAnimTimer = 0;
    bot.deathAnimTimer = 0;
    bot.deathAnimDuration = 2.65;
    bot.deathFallType = 'back_sprawl';
    bot.deathSide = 1;
    bot.deathHeadshot = false;
    if (bot.deathKnockVel) bot.deathKnockVel.set(0, 0, 0);
    bot.crouchHoldTimer = 0;
    bot.doingObjective = false;
    bot.lastProgressPos.copy(bot.position);
    bot.mesh.visible = true;
    bot.mesh.position.copy(bot.position);
    bot.mesh.rotation.set(0, yaw, 0);
    if (bot.ring) bot.ring.visible = true;
    if (bot.gunMuzzle) bot.gunMuzzle.visible = false;
    const limbs = bot.mesh.userData?.limbs;
    if (limbs?.bodyRoot) {
      limbs.bodyRoot.position.set(0, 0, 0);
      limbs.bodyRoot.rotation.set(0, 0, 0);
    }
    this._applyThirdPersonPose(bot, 0.016, 0, { moving: false, hasEnemy: false, strafing: false, canMove: false });
  }

  setBotTeamColors(playerTeam) {
    for (const bot of this.bots) {
      bot.isAlly = bot.team === playerTeam;
      const col = bot.isAlly ? 0x4fd2ff : 0xff4e66;
      if (bot.ring && bot.ring.material) {
        bot.ring.material.color.setHex(col);
        bot.ring.material.opacity = bot.isAlly ? 0.58 : 0.78;
      }
      if (bot.gunBody) bot.gunBody.material = bot.isAlly ? this._matGunAlly : this._matGunEnemy;
      if (bot.gunTrimMat) bot.gunTrimMat.color.setHex(bot.isAlly ? 0x52d6ff : 0xf5c558);
      if (bot.muzzleMat) bot.muzzleMat.color.setHex(bot.isAlly ? 0x7ce4ff : 0xffd270);
    }
  }

  _updateActorVelocities(actors, dt) {
    if (!actors || dt <= 1e-4) return;
    const invDt = 1 / dt;
    const alpha = Math.min(1, dt * 10);
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (!a || !a.position) continue;
      let m = this._actorMotion.get(a.id);
      if (!m) {
        m = { x: a.position.x, y: a.position.y, z: a.position.z, vx: 0, vy: 0, vz: 0 };
        this._actorMotion.set(a.id, m);
      } else {
        const rawVx = (a.position.x - m.x) * invDt;
        const rawVy = (a.position.y - m.y) * invDt;
        const rawVz = (a.position.z - m.z) * invDt;
        // 过滤瞬间重生跳变
        if (Math.hypot(rawVx, rawVz) < 28) {
          m.vx += (rawVx - m.vx) * alpha;
          m.vy += (rawVy - m.vy) * alpha;
          m.vz += (rawVz - m.vz) * alpha;
        } else {
          m.vx = 0; m.vy = 0; m.vz = 0;
        }
        m.x = a.position.x;
        m.y = a.position.y;
        m.z = a.position.z;
      }
    }
  }

  /**
   * 为 AI 搜索附近最佳实体掩体躲避点（利用 128 辆路边实体车 + 22 组草坪方块灌木）
   * 返回 { x, z, peekSpot: { x, z } | null }，保证躲避点真正阻断敌方视线，并预计算侧身探头反打点！
   */
  _findNearestCoverSpot(bot, threatPos, maxRadius = 13.5) {
    const covers = this.world.coverAABBs;
    if (!covers || !covers.length || !threatPos) return null;
    const bx = bot.position.x, by = bot.position.y, bz = bot.position.z;
    const threatEye = { x: threatPos.x, y: (threatPos.y || 0.08) + 1.45, z: threatPos.z };
    const r2Max = maxRadius * maxRadius;

    let best = null;
    let bestScore = -Infinity;

    for (let i = 0; i < covers.length; i++) {
      const c = covers[i];
      if ((c.maxY - c.minY) < 0.92) continue;
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const d2 = (cx - bx) * (cx - bx) + (cz - bz) * (cz - bz);
      if (d2 > r2Max) continue;

      // 沿远离威胁的方向将掩体躲藏点落在掩体背面外侧
      let ax = cx - threatPos.x;
      let az = cz - threatPos.z;
      const alen = Math.hypot(ax, az);
      if (alen < 1.5) continue;
      ax /= alen;
      az /= alen;

      const hw = (c.maxX - c.minX) * 0.5;
      const hd = (c.maxZ - c.minZ) * 0.5;
      const pushDist = Math.abs(ax) * hw + Math.abs(az) * hd + 0.85;
      const sx = cx + ax * pushDist;
      const sz = cz + az * pushDist;

      if (this.world.isPositionBlocked(sx, sz, 0.42, by)) continue;
      const sy = this.world.getGroundHeight(sx, sz, by + 0.35);
      // 确认该位置确实能遮挡敌方视线（真掩体而非假掩体！）
      const spotEye = { x: sx, y: sy + 1.25, z: sz };
      if (this.world.hasLineOfSight(spotEye, threatEye, false)) continue;

      // 避免两名队友挤到同一个掩体点
      let occupied = false;
      for (let k = 0; k < this.bots.length; k++) {
        const ob = this.bots[k];
        if (ob.id === bot.id || !ob.alive || ob.team !== bot.team) continue;
        if (ob.coverSpot && Math.hypot(ob.coverSpot.x - sx, ob.coverSpot.z - sz) < 1.35) {
          occupied = true;
          break;
        }
      }
      if (occupied) continue;

      const distToSpot = Math.hypot(sx - bx, sz - bz);
      const distToThreat = Math.hypot(sx - threatPos.x, sz - threatPos.z);
      // 距离近且与敌人保持舒适交火距离（8~35m）得分最高
      let score = 20 - distToSpot * 1.45;
      if (distToThreat >= 7 && distToThreat <= 38) score += 4.5;
      if (c.isCar) score += 1.2;

      if (score > bestScore) {
        // 顺带在左右两侧计算一个“探头拉枪点 peekSpot”（一步探出即可开枪，一步缩回即脱险）
        const perpX = -az, perpZ = ax;
        const sideSpan = Math.abs(perpX) * hw + Math.abs(perpZ) * hd + 0.95;
        let peekSpot = null;
        const sgn = bot.avoidSign || 1;
        for (const side of [sgn, -sgn]) {
          const px = sx + perpX * side * sideSpan;
          const pz = sz + perpZ * side * sideSpan;
          if (!this.world.isPositionBlocked(px, pz, 0.40, sy)) {
            const py = this.world.getGroundHeight(px, pz, sy + 0.35);
            if (this.world.hasLineOfSight({ x: px, y: py + 1.42, z: pz }, threatEye, false)) {
              peekSpot = { x: px, z: pz };
              break;
            }
          }
        }
        bestScore = score;
        best = { x: sx, z: sz, peekSpot };
      }
    }
    return best;
  }

  /**
   * 多角度智能绕障移动（通用支持掩体冲刺、探头拉枪、捡饮料与路点巡逻）
   */
  _moveBotTowardPoint(bot, tx, tz, step) {
    const dx = tx - bot.position.x;
    const dz = tz - bot.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return { moved: false, ang: bot.yaw };

    const moveStep = Math.min(dist, step);
    const baseAng = Math.atan2(dx, dz);
    const sgn = bot.avoidSign || 1;
    const tryAngles = [0, sgn * 0.65, -sgn * 0.65, sgn * 1.32, -sgn * 1.32, sgn * 2.02, -sgn * 2.02];

    for (let ai = 0; ai < tryAngles.length; ai++) {
      const ang = baseAng + tryAngles[ai];
      const nx = bot.position.x + Math.sin(ang) * moveStep;
      const nz = bot.position.z + Math.cos(ang) * moveStep;
      if (!this.world.isPositionBlocked(nx, nz, 0.38, bot.position.y)) {
        bot.position.x = nx;
        bot.position.z = nz;
        return { moved: true, ang };
      }
    }
    // 兜底单轴滑动
    let moved = false;
    const sx = bot.position.x + (dx / dist) * moveStep;
    const sz = bot.position.z + (dz / dist) * moveStep;
    if (!this.world.isPositionBlocked(sx, bot.position.z, 0.38, bot.position.y)) {
      bot.position.x = sx;
      moved = true;
    }
    if (!this.world.isPositionBlocked(bot.position.x, sz, 0.38, bot.position.y)) {
      bot.position.z = sz;
      moved = true;
    }
    return { moved, ang: baseAng };
  }

  /**
   * 智能目标优先级评选：近距优先 + 残血收割 + 威胁反打（优先打正瞄着自己或正在下/拆包的敌人！）
   */
  _pickBestVisibleEnemy(bot, eye, actors, matchState) {
    if (bot.blindTimer > 0.18) return { enemy: null, dist: Infinity };
    let bestEnemy = null;
    let bestDist = Infinity;
    let bestScore = -Infinity;

    const fwdX = Math.sin(bot.yaw);
    const fwdZ = Math.cos(bot.yaw);

    for (let j = 0; j < actors.length; j++) {
      const other = actors[j];
      if (!other.alive || other.team === bot.team) continue;
      const dx = other.position.x - bot.position.x;
      const dz = other.position.z - bot.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 76) continue;

      // 视野锥检查：12m 内 360° 脚步/临近感知，12m 外 155° 前方战术视野（被天眼透视或刚挨打警觉放宽至全周）
      if (d > 12.0 && !(other.revealedTimer > 0) && bot.alertTimer <= 0.1) {
        const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, d);
        if (dot < -0.22) continue;
      }

      this._tmpTargetEye.set(other.position.x, other.position.y + 1.38, other.position.z);
      if (!this.world.hasLineOfSight(eye, this._tmpTargetEye, true)) continue;

      // 综合威胁评分
      let score = 80 - d * 1.15;
      score += (100 - (other.hp || 100)) * 0.48; // 优先补残血！
      if (bot.lastSeenEnemyId === other.id) score += 10; // 保持锁定不反复横跳
      if (other.doingObjective || (matchState.mode === 'plant' && matchState.spikeCarrierId === other.id && !matchState.spikePlanted)) {
        score += 24;
      }
      // 敌方是否正朝向自己（高威胁优先对枪）
      if (typeof other.yaw === 'number') {
        const oFwdX = other.isPlayer ? -Math.sin(other.yaw) : Math.sin(other.yaw);
        const oFwdZ = other.isPlayer ? -Math.cos(other.yaw) : Math.cos(other.yaw);
        const toMeDot = ((-dx) * oFwdX + (-dz) * oFwdZ) / Math.max(0.001, d);
        if (toMeDot > 0.84) score += 16;
      }

      if (score > bestScore) {
        bestScore = score;
        bestEnemy = other;
        bestDist = d;
      }
    }
    return { enemy: bestEnemy, dist: bestDist };
  }

  /**
   * 四大北航特工完整智能技能决策引擎（凌云/星穹/耀光/天眼各展所长！）
   */
  _tryBotUseTacticalSkill(bot, enemy, enemyDist, eye, mapDef, matchState, actors, onBotCastSkill, onBotCastSmoke) {
    if (bot.blindTimer > 0.2 || bot.doingObjective) return;
    const chance = bot.diff.skillChance ?? 0.6;
    const fireSkill = (kind, payload) => {
      bot.skillAnimTimer = 0.62;
      if (onBotCastSkill) {
        onBotCastSkill(bot, kind, payload);
      } else if ((kind === 'smoke' || kind === 'cloudburst') && onBotCastSmoke && payload) {
        onBotCastSmoke(bot, payload.x, payload.z);
      }
    };

    const hasMem = !enemy && bot.memoryTimer > 0.8 && bot.memoryTimer < 4.9;
    const memDist = hasMem ? Math.hypot(bot.lastEnemyPos.x - bot.position.x, bot.lastEnemyPos.z - bot.position.z) : Infinity;

    // ---- 1. 凌云 · AERO（残血/遇袭矢量冲刺进掩体 + 流云微烟保命）----
    if (bot.agentId === 'aero') {
      if (bot.skillCd <= 0 && (bot.hp < 56 || bot.recentDmgTaken >= 40) && (enemy || bot.alertTimer > 0.5)) {
        const threat = enemy ? enemy.position : bot.alertPos;
        let dx = 0, dz = 0;
        if (bot.coverSpot) {
          dx = bot.coverSpot.x - bot.position.x;
          dz = bot.coverSpot.z - bot.position.z;
        } else {
          // 垂直于敌方枪线高速横闪拉枪
          const tx = threat.x - bot.position.x;
          const tz = threat.z - bot.position.z;
          const s = bot.strafeDir || 1;
          dx = -tz * s;
          dz = tx * s;
        }
        const len = Math.hypot(dx, dz);
        if (len > 0.2) {
          bot.dashDirX = dx / len;
          bot.dashDirZ = dz / len;
          bot.dashTimer = 0.23;
          bot.skillCd = 15.0;
          fireSkill('dash', { x: bot.position.x, y: bot.position.y, z: bot.position.z });
          return;
        }
      }
      if (bot.skillSecCd <= 0 && (bot.hp < 48 || bot.reloadTimer > 0.4) && enemy && enemyDist > 8 && Math.random() < chance * 0.45) {
        bot.skillSecCd = 16.0;
        const mx = bot.position.x + (enemy.position.x - bot.position.x) * 0.35;
        const mz = bot.position.z + (enemy.position.z - bot.position.z) * 0.35;
        fireSkill('cloudburst', { x: mx, z: mz });
      }
      return;
    }

    // ---- 2. 星穹 · NEBULA（远程烟幕隔断 + 掩体后迟滞球 + 穿墙引力学震）----
    if (bot.agentId === 'nebula') {
      if (bot.skillCd <= 0 && enemy && enemyDist > 16 && Math.random() < chance * 0.08) {
        bot.skillCd = 20.0;
        const mx = (bot.position.x + enemy.position.x) * 0.52;
        const mz = (bot.position.z + enemy.position.z) * 0.52;
        fireSkill('smoke', { x: mx, z: mz });
        return;
      }
      if (bot.skillSecCd <= 0 && hasMem && memDist > 7 && memDist < 26 && Math.random() < chance * 0.08) {
        bot.skillSecCd = 16.0;
        if (Math.random() < 0.55) {
          fireSkill('sloworb', { x: bot.lastEnemyPos.x, z: bot.lastEnemyPos.z });
        } else {
          const dir = new THREE.Vector3(bot.lastEnemyPos.x - bot.position.x, 0, bot.lastEnemyPos.z - bot.position.z).normalize();
          fireSkill('concuss', { dir });
        }
      }
      return;
    }

    // ---- 3. 耀光 · PRISM（掩体后高爆彩弹雷逼位 + 探头曲闪致盲 + 团队激励光环）----
    if (bot.agentId === 'prism') {
      // 敌人刚躲进汽车/灌木/拐角后，立刻抛高爆手雷逼出掩体！
      if (bot.skillCd <= 0 && hasMem && memDist > 8 && memDist < 28 && Math.random() < chance * 0.14) {
        bot.skillCd = 16.0;
        const dir = new THREE.Vector3(
          bot.lastEnemyPos.x - eye.x,
          (bot.lastEnemyPos.y + 1.2 - eye.y) + memDist * 0.11,
          bot.lastEnemyPos.z - eye.z
        ).normalize();
        fireSkill('paintblast', { origin: eye.clone(), dir });
        return;
      }
      // 接敌或准备拉枪前投出曲闪致盲！
      if (bot.skillSecCd <= 0 && ((enemy && enemyDist > 9 && enemyDist < 28) || (hasMem && memDist > 8 && memDist < 22)) && Math.random() < chance * 0.09) {
        const tgt = enemy ? enemy.position : bot.lastEnemyPos;
        bot.skillSecCd = 15.0;
        const dir = new THREE.Vector3(tgt.x - eye.x, (tgt.y + 1.4 - eye.y) + 0.14, tgt.z - eye.z).normalize();
        fireSkill('flash', { origin: eye.clone(), dir });
        return;
      }
      // 与队友一起对枪/攻防包点时拍下激励光环（移速+14% / 射速+15%）
      if (bot.skillSecCd <= 0 && enemy && enemyDist < 34) {
        let nearAlly = false;
        for (let k = 0; k < actors.length; k++) {
          const a = actors[k];
          if (a.alive && a.team === bot.team && a.id !== bot.id && Math.hypot(a.position.x - bot.position.x, a.position.z - bot.position.z) < 12) {
            nearAlly = true;
            break;
          }
        }
        if (nearAlly && Math.random() < chance * 0.06) {
          bot.skillSecCd = 20.0;
          fireSkill('stim', { x: bot.position.x, z: bot.position.z });
        }
      }
      return;
    }

    // ---- 4. 天眼 · RADAR（残血自疗 + 雷达侦察飞镖扫掩体 + 防守声波绊线）----
    if (bot.agentId === 'radar') {
      // 残血立即开启纳米修复（+55 HP）！
      if (bot.skillSecCd <= 0 && bot.hp < 58 && bot.healRemaining <= 1) {
        bot.skillSecCd = 20.0;
        bot.healRemaining = 55;
        fireSkill('heal', { x: bot.position.x, z: bot.position.z });
        return;
      }
      // 敌方躲进掩体或主动探测热点区，发射雷达侦察飞镖全队透视！
      if (bot.skillCd <= 0 && ((hasMem && memDist > 9 && memDist < 42) || (enemy && enemyDist > 18)) && Math.random() < chance * 0.14) {
        const tgt = enemy ? enemy.position : bot.lastEnemyPos;
        const tDist = Math.hypot(tgt.x - bot.position.x, tgt.z - bot.position.z);
        bot.skillCd = 20.0;
        const dir = new THREE.Vector3(
          tgt.x - eye.x,
          (tgt.y + 1.5 - eye.y) + tDist * 0.07,
          tgt.z - eye.z
        ).normalize();
        fireSkill('recon', { origin: eye.clone(), dir });
        return;
      }
      // 爆破守点/守包时顺手布设声波绊线防绕后
      if (!bot.tripwirePlaced && matchState.mode === 'plant' && (bot.team === 'def' || matchState.spikePlanted) && !enemy && Math.random() < chance * 0.025) {
        bot.tripwirePlaced = true;
        const px = bot.position.x + Math.sin(bot.yaw) * 1.8;
        const pz = bot.position.z + Math.cos(bot.yaw) * 1.8;
        fireSkill('tripwire', { x: px, z: pz });
      }
    }
  }

  update(dt, elapsed, ctx) {
    const {
      mapDef,
      actors,
      matchState,
      canMove,
      vendingHotspot,
      onBotFire,
      onBotPlantTick,
      onBotDefuseTick,
      onBotCastSmoke,
      onBotCastSkill,
    } = ctx;

    this._elapsed = elapsed;
    // 清理过期队内情报（保留最近 6s 鲜活点位）
    for (const tk of ['atk', 'def']) {
      const list = this._teamIntel[tk];
      for (let k = list.length - 1; k >= 0; k--) {
        if (elapsed - list[k].time > 6.0) list.splice(k, 1);
      }
    }
    this._updateActorVelocities(actors, dt);

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.alive) {
        if (bot.deathAnimTimer > 0) {
          bot.deathAnimTimer = Math.max(0, bot.deathAnimTimer - dt);
          bot.mesh.visible = true;
          this._applyDeathCollapsePose(bot, dt);
        } else {
          bot.mesh.visible = false;
        }
        continue;
      }
      bot.mesh.visible = true;
      if (bot.ring) bot.ring.visible = true;

      if (bot.blindTimer > 0) bot.blindTimer = Math.max(0, bot.blindTimer - dt);
      if (bot.concussTimer > 0) bot.concussTimer = Math.max(0, bot.concussTimer - dt);
      if (bot.revealedTimer > 0) bot.revealedTimer = Math.max(0, bot.revealedTimer - dt);
      if (bot.fireCd > 0) bot.fireCd = Math.max(0, bot.fireCd - dt);
      if (bot.burstPause > 0) bot.burstPause = Math.max(0, bot.burstPause - dt);
      if (bot.skillCd > 0) bot.skillCd = Math.max(0, bot.skillCd - dt);
      if (bot.skillSecCd > 0) bot.skillSecCd = Math.max(0, bot.skillSecCd - dt);
      if (bot.skillAnimTimer > 0) bot.skillAnimTimer = Math.max(0, bot.skillAnimTimer - dt);
      if (bot.crouchHoldTimer > 0) bot.crouchHoldTimer = Math.max(0, bot.crouchHoldTimer - dt);
      if (bot.memoryTimer > 0) bot.memoryTimer = Math.max(0, bot.memoryTimer - dt);
      if (bot.alertTimer > 0) bot.alertTimer = Math.max(0, bot.alertTimer - dt);
      if (bot.coverHoldTimer > 0) bot.coverHoldTimer = Math.max(0, bot.coverHoldTimer - dt);
      if (bot.peekTimer > 0) bot.peekTimer = Math.max(0, bot.peekTimer - dt);
      if (bot.coverSearchCd > 0) bot.coverSearchCd = Math.max(0, bot.coverSearchCd - dt);
      bot.recentDmgTaken *= Math.exp(-0.95 * dt);

      // 天眼特工随身纳米修复生效
      if (bot.healRemaining > 0) {
        const gain = Math.min(bot.healRemaining, 18.5 * dt);
        bot.healRemaining -= gain;
        bot.hp = Math.min(100, bot.hp + gain);
      }

      // 真实换弹计时
      if (bot.reloadTimer > 0) {
        bot.reloadTimer = Math.max(0, bot.reloadTimer - dt);
        if (bot.reloadTimer <= 0) {
          const wCfg = WEAPONS[bot.weaponId] || WEAPONS.vandal;
          bot.magLeft = wCfg.magSize || 25;
        }
      }

      if (bot.muzzleTimer > 0) {
        bot.muzzleTimer = Math.max(0, bot.muzzleTimer - dt);
        if (bot.gunMuzzle) bot.gunMuzzle.visible = bot.muzzleTimer > 0;
      } else if (bot.gunMuzzle) {
        bot.gunMuzzle.visible = false;
      }
      bot.recoilKick *= Math.exp(-20 * dt);
      bot.hitFlinch *= Math.exp(-9.0 * dt);

      // 侦察透视标闪烁
      if (bot.revealMark) {
        const showReveal = !bot.isAlly && bot.revealedTimer > 0;
        bot.revealMark.visible = showReveal;
        if (showReveal) {
          bot.revealMark.rotation.y = elapsed * 5.0;
          bot.revealMark.scale.setScalar(1.0 + Math.sin(elapsed * 12) * 0.2);
        }
      }

      // 远端真人玩家：由网络状态驱动平滑插值与第三人称持枪动作（跳过本地 AI 大脑）
      if (bot.isRemoteHuman) {
        if (bot.remoteHasPos) {
          const distJump = bot.position.distanceTo(bot.remoteTargetPos);
          if (distJump > 8.5) {
            bot.position.copy(bot.remoteTargetPos);
          } else {
            const alpha = 1 - Math.exp(-18 * dt);
            bot.position.lerp(bot.remoteTargetPos, alpha);
          }
          bot.yaw = lerpAngle(bot.yaw, bot.remoteTargetYaw, 1 - Math.exp(-18 * dt));
          bot.aimPitch += (bot.remoteTargetPitch - bot.aimPitch) * Math.min(1, dt * 16);
        }
        if (bot.remoteMoving) {
          bot.walkPhase += dt * (bot.crouching ? 6.6 : 10.6);
        }
        bot.mesh.position.copy(bot.position);
        bot.mesh.rotation.y = bot.yaw;
        this._applyThirdPersonPose(bot, dt, elapsed, {
          moving: bot.remoteMoving,
          hasEnemy: bot.remoteAiming || bot.muzzleTimer > 0 || bot.recoilKick > 0.08,
          strafing: false,
          canMove: true,
        });
        continue;
      }

      if (!canMove) {
        // 备战期高位戒备呼吸 + 左右扫视警戒动作
        bot.crouching = false;
        bot.doingObjective = false;
        bot.mesh.position.copy(bot.position);
        bot.mesh.rotation.y = bot.yaw;
        this._applyThirdPersonPose(bot, dt, elapsed, { moving: false, hasEnemy: false, strafing: false, canMove: false });
        continue;
      }

      // 0. 凌云矢量冲刺位移执行（高速侧滑躲进掩体且不穿墙/不穿车）
      if (bot.dashTimer > 0) {
        bot.dashTimer = Math.max(0, bot.dashTimer - dt);
        const dStep = 19.5 * dt;
        const nx = bot.position.x + bot.dashDirX * dStep;
        const nz = bot.position.z + bot.dashDirZ * dStep;
        if (!this.world.isPositionBlocked(nx, nz, 0.38, bot.position.y)) {
          bot.position.x = nx;
          bot.position.z = nz;
        } else {
          bot.dashTimer = 0;
        }
      }

      // 1. 智能目标感知与优先级评分（视野锥 + 12m 全周脚步感知 + 雷达透视 + 严格烟墙遮挡）
      const eye = this._tmpEye.set(bot.position.x, bot.position.y + 1.5, bot.position.z);
      const { enemy, dist: enemyDist } = this._pickBestVisibleEnemy(bot, eye, actors, matchState);

      if (enemy) {
        const mot = this._actorMotion.get(enemy.id);
        bot.lastEnemyPos.copy(enemy.position);
        if (mot) bot.lastEnemyVel.set(mot.vx, mot.vy, mot.vz);
        else bot.lastEnemyVel.set(0, 0, 0);
        bot.memoryTimer = 5.2;
        bot.alertTimer = 0;
        this._reportTeamIntel(bot.team, enemy.position, mapDef, enemy.id, enemyDist < 30);
      }

      // 2. 四特工战术技能智能释放（对枪 / 逼掩体 / 保命 / 扫点）
      this._tryBotUseTacticalSkill(bot, enemy, enemyDist, eye, mapDef, matchState, actors, onBotCastSkill, onBotCastSmoke);

      // 3. 战斗状态机：对枪急停拉枪 / 钻车灌木掩体 / 侧身探头反打 / 记忆追击 / 战术寻路
      let moving = bot.dashTimer > 0;
      let strafing = false;
      bot.doingObjective = false;
      const inSlow = this.world.isInsideSlowZone(bot.position.x, bot.position.z);
      const stim = this.world.isInsideStimZone(bot.position.x, bot.position.z, bot.team);
      const wCfg = WEAPONS[bot.weaponId] || WEAPONS.vandal;
      const speed = 4.75 * bot.diff.moveSpeedMul * (wCfg.moveSpeedMul || 0.92) * (inSlow ? 0.54 : 1.0) * (bot.concussTimer > 0 ? 0.65 : 1.0) * (stim ? 1.14 : 1.0);
      const turnRate = bot.diff.turnRate || 16;

      if (enemy) {
        // 预测瞄准：高难度 AI 根据目标速度轻度提前量跟踪移动敌人！
        const leadT = Math.min(0.18, enemyDist / 95) * (bot.diff.leadFactor ?? 0.5);
        const aimX = enemy.position.x + bot.lastEnemyVel.x * leadT;
        const aimZ = enemy.position.z + bot.lastEnemyVel.z * leadT;
        const dx = aimX - bot.position.x;
        const dz = aimZ - bot.position.z;
        const dy = (enemy.position.y + 1.28) - (bot.position.y + 1.28);
        const desiredYaw = Math.atan2(dx, dz);
        bot.yaw = lerpAngle(bot.yaw, desiredYaw, 1 - Math.exp(-turnRate * dt));
        const targetPitch = Math.max(-0.55, Math.min(0.55, -Math.atan2(dy, Math.max(0.5, enemyDist))));
        bot.aimPitch += (targetPitch - bot.aimPitch) * Math.min(1, dt * turnRate);

        if (bot.lastSeenEnemyId !== enemy.id) {
          bot.lastSeenEnemyId = enemy.id;
          // 刚探头预瞄或有警觉记忆时反应更快！
          const preAimMul = (bot.combatMode === 'peek_from_cover' || bot.memoryTimer > 2.0) ? 0.52 : 1.0;
          bot.reactionTimer = bot.diff.reactionSec * preAimMul * (0.72 + Math.random() * 0.42);
        }

        // 弹匣打空：触发换弹并立刻找最近车/灌木掩体规避！
        if (bot.magLeft <= 0 && bot.reloadTimer <= 0) {
          bot.reloadTimer = (wCfg.reloadSec || 2.1) * 0.9;
          bot.burstLeft = 0;
        }

        // 决定是否钻掩体（换弹中 / 残血 / 遭突然集火）
        const wantCover = bot.reloadTimer > 0
          || (bot.hp < 44 && bot.combatMode !== 'peek_from_cover')
          || (bot.recentDmgTaken >= 44 && bot.combatMode === 'engage');
        if (wantCover && bot.combatMode !== 'take_cover' && bot.coverSearchCd <= 0) {
          bot.coverSearchCd = 1.6;
          if (Math.random() < (bot.diff.coverChance ?? 0.8)) {
            const cov = this._findNearestCoverSpot(bot, enemy.position, 13.0);
            if (cov) {
              bot.coverSpot = cov;
              bot.peekSpot = cov.peekSpot || null;
              bot.combatMode = 'take_cover';
              bot.coverHoldTimer = 0.55 + Math.random() * 0.45;
            }
          }
        }
        if (bot.combatMode === 'patrol' || bot.combatMode === 'hunt_memory') {
          bot.combatMode = 'engage';
        }

        // 若正在奔向掩体且尚未抵达背面安全位：边后撤边压制射击（不干挨打！）
        if (bot.combatMode === 'take_cover' && bot.coverSpot) {
          const distCov = Math.hypot(bot.coverSpot.x - bot.position.x, bot.coverSpot.z - bot.position.z);
          if (distCov > 0.72) {
            const mv = this._moveBotTowardPoint(bot, bot.coverSpot.x, bot.coverSpot.z, speed * 1.04 * dt);
            if (mv.moved) { moving = true; strafing = true; }
            bot.crouching = false;
          } else {
            // 已到达掩体位但敌方换角压进导致掩体失效 -> 切回正面反打
            bot.combatMode = 'engage';
            bot.coverSpot = null;
          }
        }

        const yawErr = Math.abs(angleDiff(bot.yaw, desiredYaw));
        if (bot.reloadTimer > 0) {
          // 换弹期间横向规避
          bot.crouching = false;
          const sx = Math.cos(bot.yaw) * bot.strafeDir * speed * 0.85 * dt;
          const sz = -Math.sin(bot.yaw) * bot.strafeDir * speed * 0.85 * dt;
          if (!this.world.isPositionBlocked(bot.position.x + sx, bot.position.z + sz, 0.38, bot.position.y)) {
            bot.position.x += sx;
            bot.position.z += sz;
            moving = true;
            strafing = true;
          }
        } else if (bot.reactionTimer > 0) {
          bot.reactionTimer -= dt;
          // 反应窗口中微横向位移而非木桩傻站
          const sx = Math.cos(bot.yaw) * bot.strafeDir * speed * 0.6 * dt;
          const sz = -Math.sin(bot.yaw) * bot.strafeDir * speed * 0.6 * dt;
          if (!this.world.isPositionBlocked(bot.position.x + sx, bot.position.z + sz, 0.38, bot.position.y)) {
            bot.position.x += sx;
            bot.position.z += sz;
            moving = true;
            strafing = true;
          }
        } else if (bot.burstPause <= 0 && bot.fireCd <= 0 && yawErr < 0.30) {
          if (bot.burstLeft <= 0) {
            const [bMin, bMax] = bot.diff.burstLen;
            bot.burstLeft = wCfg.id === 'operator' ? 1 : (bMin + Math.floor(Math.random() * (bMax - bMin + 1)));
            bot.burstShotIdx = 0;
            // 中距急停第 2 发后有概率微蹲控枪（瓦罗兰特经典节奏）
            if (enemyDist > 10 && enemyDist < 42 && wCfg.id !== 'spectre' && Math.random() < 0.42) {
              bot.crouchHoldTimer = 0.45 + Math.random() * 0.40;
            }
          }
          bot.crouching = bot.crouchHoldTimer > 0 && bot.combatMode !== 'take_cover';
          this._botShootAt(bot, enemy, eye, actors, onBotFire, bot.burstShotIdx, enemyDist);
          bot.magLeft = Math.max(0, bot.magLeft - 1);
          bot.burstShotIdx++;
          const rpmMul = stim ? 0.86 : 1.0;
          bot.fireCd = (60 / wCfg.rpm) * 1.06 * rpmMul;
          bot.burstLeft--;
          if (bot.burstLeft <= 0) {
            bot.burstPause = bot.diff.burstPause * (0.72 + Math.random() * 0.45);
            bot.strafeDir *= -1; // 每次点射间隙立刻反方向急停拉枪！
            // 若是掩体探头反打且血量不满，打完一轮点射立刻缩回汽车/灌木后面！
            if (bot.combatMode === 'peek_from_cover' && bot.coverSpot && bot.hp < 78) {
              bot.combatMode = 'take_cover';
              bot.coverHoldTimer = 0.55 + Math.random() * 0.45;
            }
          }
        } else if (bot.burstPause > 0 && bot.combatMode !== 'take_cover') {
          // 瓦罗兰特标准 A-D 急停横移 + 武器射程微调（冲锋枪贴近、狙击枪拉距）
          bot.crouching = false;
          bot.strafeTimer -= dt;
          if (bot.strafeTimer <= 0) {
            bot.strafeDir *= -1;
            bot.strafeTimer = 0.42 + Math.random() * 0.48;
          }
          let rangePush = 0;
          if (wCfg.id === 'spectre' && enemyDist > 14) rangePush = 0.35;
          else if (wCfg.id === 'operator' && enemyDist < 22) rangePush = -0.45;
          else if (enemyDist < 6.5) rangePush = -0.35;

          const sideX = Math.cos(bot.yaw) * bot.strafeDir;
          const sideZ = -Math.sin(bot.yaw) * bot.strafeDir;
          const fwdX = Math.sin(bot.yaw) * rangePush;
          const fwdZ = Math.cos(bot.yaw) * rangePush;
          const mvX = (sideX + fwdX) * speed * 0.84 * dt;
          const mvZ = (sideZ + fwdZ) * speed * 0.84 * dt;
          if (!this.world.isPositionBlocked(bot.position.x + mvX, bot.position.z + mvZ, 0.38, bot.position.y)) {
            bot.position.x += mvX;
            bot.position.z += mvZ;
            moving = true;
            strafing = true;
          } else {
            bot.strafeDir *= -1;
          }
        } else {
          bot.crouching = bot.crouchHoldTimer > 0 && bot.combatMode !== 'take_cover';
        }
      } else {
        bot.lastSeenEnemyId = null;
        bot.crouching = false;
        bot.aimPitch *= Math.exp(-8 * dt);

        // 安静间隙自动战术换弹（弹匣低于 38% 主动补满）
        if (bot.reloadTimer <= 0 && bot.magLeft < Math.ceil((wCfg.magSize || 25) * 0.38)) {
          bot.reloadTimer = (wCfg.reloadSec || 2.1) * 0.88;
        }

        // 爆破模式下包 / 拆包优先行为（队友已在拆包则主动架枪护航，绝不扎堆吃雷！）
        let doingObjective = false;
        if (matchState.mode === 'plant' && matchState.phase === 'live') {
          if (bot.team === 'atk' && !matchState.spikePlanted && matchState.spikeCarrierId === bot.id) {
            const site = mapDef.sites.find((s) => Math.hypot(s.x - bot.position.x, s.z - bot.position.z) <= s.radius - 1.5);
            if (site) {
              doingObjective = true;
              if (onBotPlantTick) onBotPlantTick(bot, site, dt);
            }
          } else if (bot.team === 'def' && matchState.spikePlanted && matchState.spikePos) {
            const distSpike = Math.hypot(matchState.spikePos.x - bot.position.x, matchState.spikePos.z - bot.position.z);
            const mateDefusing = this.bots.some((ob) => ob.id !== bot.id && ob.alive && ob.team === 'def' && ob.doingObjective);
            if (distSpike <= 2.8 && !mateDefusing) {
              doingObjective = true;
              if (onBotDefuseTick) onBotDefuseTick(bot, dt);
            }
          }
        }
        bot.doingObjective = doingObjective;

        if (!doingObjective) {
          let handledCombatMove = false;

          // A. 掩体躲避 → 探头反打闭环（躲进车/灌木后面回气/换弹后主动侧身拉出来预瞄反打！）
          if (bot.combatMode === 'take_cover' && bot.coverSpot && bot.memoryTimer > 0.4) {
            handledCombatMove = true;
            const distCov = Math.hypot(bot.coverSpot.x - bot.position.x, bot.coverSpot.z - bot.position.z);
            if (distCov > 0.72) {
              const mv = this._moveBotTowardPoint(bot, bot.coverSpot.x, bot.coverSpot.z, speed * 1.05 * dt);
              if (mv.moved) {
                moving = true;
                bot.yaw = lerpAngle(bot.yaw, mv.ang, 1 - Math.exp(-10 * dt));
              }
            } else {
              // 蹲在汽车/灌木后面预瞄来敌方向等待换弹/回气
              bot.crouching = true;
              const aimAng = Math.atan2(bot.lastEnemyPos.x - bot.position.x, bot.lastEnemyPos.z - bot.position.z);
              bot.yaw = lerpAngle(bot.yaw, aimAng, 1 - Math.exp(-12 * dt));
              if (bot.coverHoldTimer <= 0 && bot.reloadTimer <= 0 && bot.healRemaining <= 5) {
                if (bot.peekSpot) {
                  bot.combatMode = 'peek_from_cover';
                  bot.peekTimer = 1.55;
                } else {
                  bot.combatMode = 'hunt_memory';
                }
              }
            }
          } else if (bot.combatMode === 'peek_from_cover' && bot.peekSpot && bot.memoryTimer > 0.3) {
            handledCombatMove = true;
            const aimAng = Math.atan2(bot.lastEnemyPos.x - bot.position.x, bot.lastEnemyPos.z - bot.position.z);
            bot.yaw = lerpAngle(bot.yaw, aimAng, 1 - Math.exp(-16 * dt));
            const distPeek = Math.hypot(bot.peekSpot.x - bot.position.x, bot.peekSpot.z - bot.position.z);
            if (distPeek > 0.55) {
              const mv = this._moveBotTowardPoint(bot, bot.peekSpot.x, bot.peekSpot.z, speed * 0.92 * dt);
              if (mv.moved) { moving = true; strafing = true; }
            }
            if (bot.peekTimer <= 0) {
              bot.combatMode = 'hunt_memory';
              bot.coverSpot = null;
              bot.peekSpot = null;
            }
          } else if (bot.combatMode === 'take_cover' || bot.combatMode === 'peek_from_cover') {
            bot.combatMode = 'patrol';
            bot.coverSpot = null;
            bot.peekSpot = null;
          }

          // B. 残血就近直奔地上已有饮料回血（14m 内直跑捡取，绝不错过门口补给！）
          if (!handledCombatMove && bot.hp < 68 && this.world.drinkPickups && this.world.drinkPickups.length > 0) {
            let bestDk = null;
            let bestDkD = 15.0;
            for (let di = 0; di < this.world.drinkPickups.length; di++) {
              const dk = this.world.drinkPickups[di];
              const dd = Math.hypot(dk.x - bot.position.x, dk.z - bot.position.z);
              if (dd < bestDkD) {
                bestDkD = dd;
                bestDk = dk;
              }
            }
            if (bestDk) {
              const mv = this._moveBotTowardPoint(bot, bestDk.x, bestDk.z, speed * 1.05 * dt);
              if (mv.moved) {
                moving = true;
                handledCombatMove = true;
                bot.yaw = lerpAngle(bot.yaw, mv.ang, 1 - Math.exp(-10 * dt));
              }
            }
          }

          // C. 常规智能战术寻路（空投热点 + 听声追击 + 队内情报协同 + 爆破包点攻防）
          if (!handledCombatMove) {
            if (vendingHotspot && bot._contestDropId !== vendingHotspot.id) {
              bot._contestDropId = vendingHotspot.id;
              const wantsContest = bot.hp < 72 || (matchState.mode === 'tdm' ? Math.random() < 0.62 : (matchState.spikeCarrierId !== bot.id && Math.random() < 0.35));
              if (wantsContest) {
                const curWp = this.findNearestWaypoint(bot.position.x, bot.position.z, mapDef, bot.position.y);
                const dropWp = this.findNearestWaypoint(vendingHotspot.x, vendingHotspot.z, mapDef, 0.08);
                bot.path = this.computePath(curWp, dropWp, mapDef);
                bot.pathIdx = 0;
              }
            }

            if (!bot.path.length || bot.pathIdx >= bot.path.length) {
              const goalId = this._pickTacticalGoalWaypoint(bot, mapDef, matchState, vendingHotspot);
              const curWp = this.findNearestWaypoint(bot.position.x, bot.position.z, mapDef, bot.position.y);
              bot.path = this.computePath(curWp, goalId, mapDef);
              bot.pathIdx = 0;
            }
            const targetWp = mapDef.waypoints[bot.path[bot.pathIdx]];
            if (targetWp) {
              const dist = Math.hypot(targetWp.x - bot.position.x, targetWp.z - bot.position.z);
              if (dist < 2.2) {
                bot.pathIdx++;
                bot.stuckTimer = 0;
                bot.hardStuckTimer = 0;
              } else {
                const mv = this._moveBotTowardPoint(bot, targetWp.x, targetWp.z, speed * dt);
                if (mv.moved) {
                  moving = true;
                  // 若附近刚听到枪声或记着敌人消失位置（< 28m），边走边预瞄威胁拐角！
                  let lookAng = mv.ang;
                  if (bot.alertTimer > 0.2) {
                    const ad = Math.hypot(bot.alertPos.x - bot.position.x, bot.alertPos.z - bot.position.z);
                    if (ad < 32) lookAng = Math.atan2(bot.alertPos.x - bot.position.x, bot.alertPos.z - bot.position.z);
                  } else if (bot.memoryTimer > 0.8) {
                    const md = Math.hypot(bot.lastEnemyPos.x - bot.position.x, bot.lastEnemyPos.z - bot.position.z);
                    if (md < 26) lookAng = Math.atan2(bot.lastEnemyPos.x - bot.position.x, bot.lastEnemyPos.z - bot.position.z);
                  }
                  bot.yaw = lerpAngle(bot.yaw, lookAng, 1 - Math.exp(-11 * dt));
                }

                // 0.85s 卡死侦测 + 2.4s 强制脱困（彻底消除墙角原地踏步！）
                const progDist = Math.hypot(
                  bot.position.x - bot.lastProgressPos.x,
                  bot.position.z - bot.lastProgressPos.z
                );
                if (progDist > 0.55) {
                  bot.lastProgressPos.copy(bot.position);
                  bot.stuckTimer = 0;
                  bot.hardStuckTimer = 0;
                } else {
                  bot.stuckTimer += dt;
                  bot.hardStuckTimer += dt;
                  if (bot.stuckTimer >= 0.85) {
                    bot.stuckTimer = 0;
                    bot.avoidSign *= -1;
                    const curWp = this.findNearestWaypoint(bot.position.x, bot.position.z, mapDef, bot.position.y);
                    const newGoal = this._pickTacticalGoalWaypoint(bot, mapDef, matchState, vendingHotspot);
                    bot.path = this.computePath(curWp, newGoal, mapDef);
                    bot.pathIdx = 0;
                  }
                  if (bot.hardStuckTimer >= 2.4) {
                    bot.hardStuckTimer = 0;
                    const escapeId = this.findNearestWaypoint(bot.position.x, bot.position.z, mapDef, bot.position.y);
                    const ewp = mapDef.waypoints[escapeId];
                    if (ewp) {
                      const safe = this._findSafeNearby(ewp.x, ewp.z, 0.08);
                      bot.position.x = safe.x;
                      bot.position.z = safe.z;
                      bot.position.y = this.world.getGroundHeight(safe.x, safe.z, 0.4);
                      bot.lastProgressPos.copy(bot.position);
                      bot.path = [];
                    }
                  }
                }
              }
            }
          }
        }
      }

      // 落地高程 & 全身 10 骨骼第三人称战术动作驱动
      bot.position.y = this.world.getGroundHeight(bot.position.x, bot.position.z, bot.position.y + 0.45);
      bot.mesh.position.copy(bot.position);
      bot.mesh.rotation.y = bot.yaw;
      const alertAiming = !!enemy || bot.combatMode === 'peek_from_cover' || bot.alertTimer > 0.5 || bot.memoryTimer > 1.5;
      this._applyThirdPersonPose(bot, dt, elapsed, { moving, hasEnemy: alertAiming, strafing, canMove: true });
    }
  }

  /**
   * 驱动队友与对手完整第三人称战术姿态：
   * - 双手持枪高举瞄准 / 点射后坐与枪口焰 / 上下抬压枪口 / 战术蹲射
   * - 低姿横抱枪战术冲刺 + 双节屈膝奔跑步态
   * - 备战戒备呼吸与左右扫视警戒
   * - 投掷烟雾挥臂 / 下包拆包跪姿双手操作 / 受击仰头硬直
   */
  _applyThirdPersonPose(bot, dt, elapsed, st) {
    const limbs = bot.mesh.userData?.limbs;
    if (!limbs) return;
    const { bodyRoot, upperBody, headGroup, legL, legR, shinL, shinR, armL, armR, forearmL, forearmR } = limbs;
    const { moving, hasEnemy, strafing } = st;

    // 1. 平滑过渡「瞄准举枪度 aimBlend」与「蹲姿度 crouchBlend」
    const targetAim = bot.doingObjective ? 0.0 : (hasEnemy ? 1.0 : (moving ? 0.15 : 0.78));
    const targetCrouch = bot.doingObjective ? 1.0 : (bot.crouching ? 1.0 : 0.0);
    const blendSpd = Math.min(1, dt * 11);
    bot.aimBlend += (targetAim - bot.aimBlend) * blendSpd;
    bot.crouchBlend += (targetCrouch - bot.crouchBlend) * blendSpd;

    const a = bot.aimBlend;
    const c = bot.crouchBlend;
    const rec = bot.recoilKick;
    const flinch = bot.hitFlinch;
    const pitch = bot.aimPitch;

    // 2. 下半身步态（奔跑双节屈膝 vs 横向拉枪步 vs 战术蹲跪架枪）
    let bodyBobY = 0;
    if (moving && !bot.doingObjective) {
      bot.walkPhase += dt * (strafing ? 12.5 : 11.2);
      const sw = Math.sin(bot.walkPhase);
      const cs = Math.cos(bot.walkPhase);
      const amp = strafing ? 0.44 : 0.64;
      bodyBobY = Math.abs(sw) * (strafing ? 0.022 : 0.042);

      const standLegL = sw * amp;
      const standLegR = -sw * amp;
      const standShinL = Math.max(0.08, cs * (strafing ? 0.52 : 0.78));
      const standShinR = Math.max(0.08, -cs * (strafing ? 0.52 : 0.78));

      legL.rotation.set(lerpNum(standLegL, -0.78, c), 0, strafing ? -0.10 : 0);
      legR.rotation.set(lerpNum(standLegR, -0.44, c), 0, strafing ? 0.10 : 0);
      shinL.rotation.x = lerpNum(standShinL, 1.06, c);
      shinR.rotation.x = lerpNum(standShinR, 0.88, c);
    } else {
      // 站定/蹲姿/下包：一脚微前开立战术射手站姿（绝不僵尸并腿！）
      const idleLegL = 0.12;
      const idleLegR = -0.14;
      const idleShinL = 0.10;
      const idleShinR = 0.14;
      const crouchLegL = bot.doingObjective ? -1.02 : -0.80;
      const crouchLegR = bot.doingObjective ? -0.62 : -0.44;
      const crouchShinL = bot.doingObjective ? 1.38 : 1.08;
      const crouchShinR = bot.doingObjective ? 1.24 : 0.88;

      legL.rotation.set(lerpNum(idleLegL, crouchLegL, c), 0, -0.06);
      legR.rotation.set(lerpNum(idleLegR, crouchLegR, c), 0, 0.06);
      shinL.rotation.x = lerpNum(idleShinL, crouchShinL, c);
      shinR.rotation.x = lerpNum(idleShinR, crouchShinR, c);
    }

    // 整体根节点高度（蹲射压低重心 -0.13m / 下包深跪 -0.21m，保证球鞋鞋底稳贴地面不陷地）
    const crouchDrop = bot.doingObjective ? -0.21 : -0.13;
    bodyRoot.position.set(0, crouchDrop * c + bodyBobY * (1 - c * 0.6), 0);
    bodyRoot.rotation.set(0, 0, 0);

    // 3. 上半身侧身射手架姿 + 呼吸起伏 + 头部盯瞄/警戒扫视
    const breath = Math.sin(elapsed * 2.5 + bot.animSeed) * 0.010;
    upperBody.position.y = 11.6 * 0.055 + breath;

    if (bot.doingObjective) {
      // 下包/拆包：上身前倾低头操作能源核芯，步枪斜挎一侧，双手交替操作
      upperBody.rotation.set(0.46 - flinch * 0.22, 0.08, 0);
      headGroup.rotation.set(0.32 - flinch * 0.3, Math.sin(elapsed * 2.2) * 0.14, 0);
      const work = Math.sin(elapsed * 9.5);
      armL.rotation.set(-0.92 + work * 0.16, 0, 0.34);
      forearmL.rotation.set(-0.62 - work * 0.18, 0, 0.22);
      armR.rotation.set(-0.92 - work * 0.16, 0, -0.34);
      forearmR.rotation.set(-0.62 + work * 0.18, 0, -0.22);
      if (bot.gunPivot) {
        bot.gunPivot.position.set(-0.24, 0.26, 0.06);
        bot.gunPivot.rotation.set(0.85, -0.25, -0.55);
      }
      return;
    }

    const runTwist = (moving && !hasEnemy) ? Math.sin(bot.walkPhase) * 0.08 : 0;
    const flinchDir = bot.hitLocalFront >= -0.15 ? -1 : 1; // 正面受击向后仰，背后受击向前顿
    const flinchSide = bot.hitLocalSide || (bot.avoidSign || 1) * 0.35;
    const torsoYaw = lerpNum(-0.18 + runTwist, -0.34, a) + flinch * flinchSide * 0.28;
    const torsoPitch = lerpNum(moving ? 0.14 : 0.05, 0.08, a) + 0.12 * c - rec * 0.11 + flinch * flinchDir * (bot.hitHeadshot ? 0.36 : 0.26);
    upperBody.rotation.set(torsoPitch, torsoYaw, flinch * flinchSide * 0.18);

    // 头部回正盯紧枪线（受击瞬间剧烈仰头/偏头硬直；非交火站定时微微左右观察防偷袭）
    const idleScan = (!hasEnemy && !moving) ? Math.sin(elapsed * 1.1 + bot.animSeed) * 0.28 : 0;
    headGroup.rotation.set(
      pitch * 0.55 * a + flinch * flinchDir * (bot.hitHeadshot ? 0.62 : 0.30),
      -torsoYaw + idleScan + flinch * flinchSide * 0.24,
      flinch * flinchSide * 0.16
    );

    // 4. 步枪挂载姿态：高举抵肩瞄准（a=1） ↔ 胸前斜抱战术低姿冲刺（a=0）
    if (bot.gunPivot) {
      const gx = lerpNum(-0.075, -0.142, a);
      const gy = lerpNum(0.335, 0.428, a) + breath * 0.5;
      const gz = lerpNum(0.265, 0.235, a) - rec * 0.065;
      bot.gunPivot.position.set(gx, gy, gz);

      const grx = lerpNum(0.24, pitch * 0.78, a) - rec * 0.20 - flinch * 0.18;
      const gry = lerpNum(0.62, -torsoYaw, a);
      const grz = lerpNum(-0.14, 0.0, a) + flinch * flinchSide * 0.16;
      bot.gunPivot.rotation.set(grx, gry, grz);
    }

    // 5. 右侧扣扳机手（armL @ -X）：始终稳握枪柄，举枪时抬肩抵托、开火随枪后坐、受击微颤！
    const armLPitch = lerpNum(-0.62, -0.84 + pitch * 0.52, a) - rec * 0.20 + flinch * 0.22;
    const armLRoll = lerpNum(0.28, 0.22, a) - flinch * 0.18;
    armL.rotation.set(armLPitch, 0, armLRoll);
    forearmL.rotation.set(lerpNum(-0.82, -0.76, a) - rec * 0.10, 0, lerpNum(0.20, 0.14, a));

    // 6. 左侧托护木手（armR @ +X）：托稳前护木；释放烟雾技能时大弧度前挥投掷！
    if (bot.skillAnimTimer > 0) {
      const sp = Math.sin((bot.skillAnimTimer / 0.68) * Math.PI);
      armR.rotation.set(-0.85 - 1.35 * sp, 0, -0.50 + 0.58 * sp);
      forearmR.rotation.set(-0.65 + 0.42 * sp, 0, -0.35 + 0.35 * sp);
    } else {
      const armRPitch = lerpNum(-0.70, -0.92 + pitch * 0.52, a) - rec * 0.14 + flinch * 0.26;
      const armRRoll = lerpNum(-0.58, -0.76, a) + flinch * 0.24;
      armR.rotation.set(armRPitch, 0, armRRoll);
      forearmR.rotation.set(lerpNum(-0.78, -0.68, a), 0, lerpNum(-0.34, -0.46, a));
    }
  }

  /**
   * 击中倒地多方向物理演出（3 阶段：受击仰身屈膝 → 重力加速度倒地+轻微回弹+步枪滑落 → 倒卧路面 → 复活前平滑淡沉）
   * 支持：正面/爆头后仰平躺（back_sprawl）、背刺前扑伏地（front_collapse）、侧翼侧翻倒地（side_drop）
   */
  _applyDeathCollapsePose(bot, dt = 0.016) {
    const limbs = bot.mesh.userData?.limbs;
    if (!limbs) return;
    const { bodyRoot, upperBody, headGroup, legL, legR, shinL, shinR, armL, armR, forearmL, forearmR } = limbs;
    const dur = bot.deathAnimDuration || 2.65;
    const t = Math.max(0, dur - bot.deathAnimTimer);
    const side = bot.deathSide || 1;
    const fallType = bot.deathFallType || 'back_sprawl';

    // 1. 击倒前 0.36s 沿子弹冲击方向产生真实水平击退滑行（严格防穿墙/穿车）
    if (bot.deathKnockVel && t < 0.38 && dt > 0) {
      const nx = bot.position.x + bot.deathKnockVel.x * dt;
      const nz = bot.position.z + bot.deathKnockVel.z * dt;
      if (!this.world.isPositionBlocked(nx, bot.position.z, 0.36, bot.position.y)) bot.position.x = nx;
      else bot.deathKnockVel.x = 0;
      if (!this.world.isPositionBlocked(bot.position.x, nz, 0.36, bot.position.y)) bot.position.z = nz;
      else bot.deathKnockVel.z = 0;
      const gy = this.world.getGroundHeight(bot.position.x, bot.position.z, bot.position.y + 0.35);
      bot.position.y = gy;
      bot.mesh.position.copy(bot.position);
      bot.deathKnockVel.multiplyScalar(Math.exp(-7.2 * dt));
    }

    // 2. 三阶段缓动曲线：0..0.10s 屈膝仰身硬直 → 0.10..0.44s 加速倒地 + 0.40..0.56s 触地轻弹 → 末 0.28s 缓沉退场
    const stag = Math.min(1, t / 0.10);
    const fallRaw = Math.max(0, Math.min(1, (t - 0.08) / 0.34));
    const ease = fallRaw < 0.55
      ? (fallRaw / 0.55) * (fallRaw / 0.55) * 0.55
      : 0.55 + (1 - Math.pow(1 - (fallRaw - 0.55) / 0.45, 2)) * 0.45;
    const thudPhase = Math.max(0, Math.min(1, (t - 0.38) / 0.18));
    const bounce = Math.sin(thudPhase * Math.PI) * 0.055 * (1 - thudPhase * 0.5);
    const sinkOut = bot.deathAnimTimer < 0.28 ? (1 - bot.deathAnimTimer / 0.28) * 0.22 : 0;
    const hsBoost = bot.deathHeadshot ? 1.2 : 1.0;

    if (fallType === 'front_collapse') {
      // 背刺前扑面朝下倒地
      const buckleY = -0.10 * stag * (1 - ease);
      bodyRoot.position.set(0, 0.14 * ease + buckleY + bounce - sinkOut, 0.24 * ease);
      bodyRoot.rotation.set(1.50 * ease + 0.16 * stag * (1 - ease), 0.12 * side * ease, 0.14 * side * ease);
      upperBody.rotation.set(0.16 * ease, 0.08 * side * ease, 0);
      headGroup.rotation.set(-0.24 * ease, 0.72 * side * ease, 0.18 * side * ease);
      armL.rotation.set(-2.35 * ease, 0, -0.42 * ease);
      forearmL.rotation.set(-0.35 * ease, 0, 0.18 * ease);
      armR.rotation.set(-2.05 * ease, 0, 0.58 * ease);
      forearmR.rotation.set(-0.55 * ease, 0, -0.22 * ease);
      legL.rotation.set(-0.12 * ease, 0, -0.16 * ease);
      legR.rotation.set(0.18 * ease, 0, 0.14 * ease);
      shinL.rotation.x = 0.42 * ease;
      shinR.rotation.x = 0.20 * ease;
      if (bot.gunPivot) {
        bot.gunPivot.position.set(-0.36 * ease - 0.14 * (1 - ease), 0.20 * ease + 0.38 * (1 - ease), 0.42 * ease + 0.22 * (1 - ease));
        bot.gunPivot.rotation.set(-0.18 * ease, 0.55 * side * ease, -1.25 * ease);
      }
    } else if (fallType === 'side_drop') {
      // 侧翼受击侧翻倒地（一腿微曲、单臂伸展）
      const buckleY = -0.09 * stag * (1 - ease);
      bodyRoot.position.set(0.20 * side * ease, 0.16 * ease + buckleY + bounce - sinkOut, -0.08 * ease);
      bodyRoot.rotation.set(-0.28 * ease, -0.22 * side * ease, 1.48 * side * ease);
      upperBody.rotation.set(-0.14 * ease, 0.18 * side * ease, 0.10 * side * ease);
      headGroup.rotation.set(-0.18 * ease, -0.32 * side * ease, 0.26 * side * ease);
      armL.rotation.set(-0.55 * ease, 0, (-0.75 - 0.35 * side) * ease);
      forearmL.rotation.set(-0.48 * ease, 0, 0.15 * ease);
      armR.rotation.set(-0.95 * ease, 0, (0.65 - 0.35 * side) * ease);
      forearmR.rotation.set(-0.42 * ease, 0, -0.20 * ease);
      legL.rotation.set(-0.52 * ease, 0, -0.18 * ease);
      legR.rotation.set(0.16 * ease, 0, 0.22 * ease);
      shinL.rotation.x = 0.88 * ease;
      shinR.rotation.x = 0.28 * ease;
      if (bot.gunPivot) {
        bot.gunPivot.position.set(-0.34 * ease - 0.14 * (1 - ease), 0.22 * ease + 0.38 * (1 - ease), 0.28 * ease + 0.22 * (1 - ease));
        bot.gunPivot.rotation.set(0.42 * ease, 0.62 * side * ease, -0.95 * ease);
      }
    } else {
      // 正面交火 / 爆头经典后仰大字倒地（双臂张开拍地、一膝微屈、头偏侧、枪滑落身旁）
      const buckleY = -0.08 * stag * (1 - ease);
      bodyRoot.position.set(0, 0.14 * ease + buckleY + bounce - sinkOut, -0.26 * ease);
      bodyRoot.rotation.set(-1.51 * ease - 0.18 * stag * (1 - ease) * hsBoost, 0, 0.16 * side * ease);
      upperBody.rotation.set(-0.22 * ease * hsBoost, 0.10 * side * ease, 0);
      headGroup.rotation.set(-0.38 * ease * hsBoost, 0.34 * side * ease, 0.22 * side * ease);
      armL.rotation.set(-0.42 * ease, 0, -1.12 * ease);
      forearmL.rotation.set(-0.28 * ease, 0, -0.14 * ease);
      armR.rotation.set(-0.36 * ease, 0, 1.18 * ease);
      forearmR.rotation.set(-0.32 * ease, 0, 0.16 * ease);
      legL.rotation.set(-0.32 * ease, 0, -0.22 * ease);
      legR.rotation.set(0.12 * ease, 0, 0.24 * ease);
      shinL.rotation.x = 0.64 * ease;
      shinR.rotation.x = 0.18 * ease;
      if (bot.gunPivot) {
        bot.gunPivot.position.set(-0.44 * ease - 0.14 * (1 - ease), 0.16 * ease + 0.38 * (1 - ease), 0.14 * ease + 0.22 * (1 - ease));
        bot.gunPivot.rotation.set(0.24 * ease, 0.78 * ease, -1.32 * ease);
      }
    }
  }

  _pickTacticalGoalWaypoint(bot, mapDef, matchState, vendingHotspot = null) {
    const wps = mapDef.waypoints;
    if (!wps || !wps.length) return 0;

    // 1. 残血主动寻路去捡 48m 内真实刷出的回血饮料
    if (bot.hp < 68 && this.world.drinkPickups && this.world.drinkPickups.length > 0) {
      if (matchState.mode !== 'plant' || matchState.spikeCarrierId !== bot.id) {
        let bestDk = null;
        let bestD = 48;
        for (const dk of this.world.drinkPickups) {
          const d = Math.hypot(dk.x - bot.position.x, dk.z - bot.position.z);
          if (d < bestD) { bestD = d; bestDk = dk; }
        }
        if (bestDk) {
          return this.findNearestWaypoint(bestDk.x, bestDk.z, mapDef, 0.08);
        }
      }
    }

    // 2. 空投争夺热点吸引（残血优先，满血也有高概率提前赶去架点埋伏！）
    if (vendingHotspot && (bot.hp < 74 || (vendingHotspot.urgent && Math.random() < 0.58))) {
      if (matchState.mode !== 'plant' || matchState.spikeCarrierId !== bot.id) {
        return this.findNearestWaypoint(vendingHotspot.x, vendingHotspot.z, mapDef, 0.08);
      }
    }

    const intelList = this._teamIntel[bot.team] || [];

    if (matchState.mode === 'plant') {
      if (matchState.spikePlanted && matchState.spikeSiteId) {
        const list = mapDef.siteWaypoints[matchState.spikeSiteId] || [12];
        if (bot.team === 'def' && matchState.spikePos) {
          // 守方回防：主力直扑核芯拆包，绕后位顺旁路包夹
          if (bot.role === 'flanker' && list.length > 1) {
            return list[Math.floor(Math.random() * list.length)];
          }
          return this.findNearestWaypoint(matchState.spikePos.x, matchState.spikePos.z, mapDef, 0.08);
        }
        // 攻方守包：围绕包点分散占高台与交叉火力位，不扎堆！
        return list[Math.floor(Math.random() * list.length)];
      }
      if (bot.team === 'atk') {
        const chosenSite = matchState.atkPlanSite || 'A';
        // 攻方分路：绕后自由人走中路/侧翼包夹，突击手与携包人协同冲点！
        if (bot.role === 'flanker' && matchState.spikeCarrierId !== bot.id && Math.random() < 0.55) {
          const flankNodes = chosenSite === 'A' ? [18, 22, 14, 15] : [18, 19, 13, 21];
          return flankNodes[Math.floor(Math.random() * flankNodes.length)];
        }
        const list = mapDef.siteWaypoints[chosenSite] || [12];
        return list[Math.floor(Math.random() * list.length)];
      } else {
        // 守方智能动态回防：队内情报确认敌军主攻某包点时，非锚点守卫立即回防支援！
        if (intelList.length > 0 && bot.role !== 'anchor') {
          const siteIntel = intelList.find((it) => it.siteId && (it.urgent || intelList.filter((x) => x.siteId === it.siteId).length >= 2));
          if (siteIntel) {
            const list = mapDef.siteWaypoints[siteIntel.siteId] || [12];
            return list[Math.floor(Math.random() * list.length)];
          }
        }
        // 常规守方分工：均匀驻守 A-Heaven、中路环岛高台、B-Tower、知行高台与包点
        const idx = parseInt(String(bot.id).split('_').pop() || '0', 10) || 0;
        const defPosts = [19, 18, 20, 22, 12];
        return defPosts[idx % defPosts.length];
      }
    }

    // 3. 死斗追击记忆/听声辨位：优先包抄刚刚消失的敌人或听到的近距枪声
    if (bot.alertTimer > 0.6 || bot.memoryTimer > 0.8) {
      const targetPt = bot.alertTimer > 0.6 ? bot.alertPos : bot.lastEnemyPos;
      const nearWp = this.findNearestWaypoint(targetPt.x, targetPt.z, mapDef, 0.08);
      // 绕后位优先选与目标相邻的侧翼路点进行包夹！
      if (bot.role === 'flanker') {
        const edges = this.adj.get(nearWp);
        if (edges && edges.length > 0 && Math.random() < 0.65) {
          return edges[Math.floor(Math.random() * edges.length)].to;
        }
      }
      return nearWp;
    }

    // 4. 死斗协同：70% 概率奔赴队内最新交火情报区，避免满地图乱逛找不到人
    if (intelList.length > 0 && Math.random() < 0.72) {
      const latest = intelList[intelList.length - 1];
      const d = Math.hypot(latest.x - bot.position.x, latest.z - bot.position.z);
      if (d > 8 && d < 85) {
        return this.findNearestWaypoint(latest.x, latest.z, mapDef, 0.08);
      }
    }

    // 5. 常规死斗热点（高权重聚焦中路双高台、环岛、A-Heaven、B指挥塔与核心广场，保证快节奏持续交火！）
    const coreHotspots = [12, 13, 14, 15, 18, 19, 20, 22, 23];
    const outerHotspots = [3, 4, 5, 6, 16, 21, 25];
    const pool = Math.random() < 0.78 ? coreHotspots : outerHotspots;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  _botShootAt(bot, enemy, eye, actors, onBotFire, burstShotIdx = 0, enemyDist = 18) {
    const wCfg = WEAPONS[bot.weaponId] || WEAPONS.vandal;
    // 首发射击更易瞄头（模拟真实急停锁头线），后续连发逐渐压向躯干
    const headBoost = burstShotIdx === 0 ? 1.18 : (burstShotIdx === 1 ? 1.0 : 0.72);
    const wantHead = Math.random() < Math.min(0.75, bot.diff.headshotChance * headBoost);
    const aimY = enemy.position.y + (wantHead ? 1.50 : 1.08) * (enemy.crouching ? 0.78 : 1.0);

    // 速度提前量预测（高难度精准跟枪，击打横移奔跑目标不再总是打在屁股后面！）
    const leadT = Math.min(0.16, enemyDist / 105) * (bot.diff.leadFactor ?? 0.5);
    const targetPt = new THREE.Vector3(
      enemy.position.x + bot.lastEnemyVel.x * leadT,
      aimY,
      enemy.position.z + bot.lastEnemyVel.z * leadT
    );
    const dir = targetPt.sub(eye).normalize();

    // 首发射击精度曲线（第 1 发极准 0.62×，随连发略微散开；下蹲控枪 0.78×；边跑边撤 1.35×）
    const burstScale = burstShotIdx === 0 ? 0.62 : (burstShotIdx === 1 ? 0.85 : (1.0 + Math.min(0.55, (burstShotIdx - 1) * 0.16)));
    const stanceScale = bot.combatMode === 'take_cover' ? 1.35 : (bot.crouching ? 0.78 : 1.0);
    const jitter = bot.diff.aimJitter * burstScale * stanceScale
      + (bot.concussTimer > 0 ? 0.085 : 0)
      + (bot.blindTimer > 0 ? 0.24 : 0);
    dir.x += (Math.random() - 0.5) * jitter * 2;
    dir.y += (Math.random() - 0.5) * jitter * 1.35;
    dir.z += (Math.random() - 0.5) * jitter * 2;
    dir.normalize();

    // 触发第三人称枪口星芒闪光与开火后坐弹动
    bot.recoilKick = 1.0;
    bot.muzzleTimer = 0.065;
    if (bot.gunMuzzle) {
      bot.gunMuzzle.visible = true;
      bot.gunMuzzle.rotation.z = Math.random() * Math.PI;
      bot.gunMuzzle.scale.setScalar(0.85 + Math.random() * 0.35);
    }

    const staticHit = this.world.raycastStatic(eye, dir, 140);
    const maxDist = staticHit ? staticHit.dist : 140;
    const actorHit = raycastActors(eye, dir, actors, bot.id, maxDist);

    // 弹道起点严格对齐 AI 真实枪口世界坐标
    let muzzleStart;
    if (bot.gunMuzzle) {
      bot.mesh.updateMatrixWorld(true);
      bot.gunMuzzle.getWorldPosition(this._tmpMuzzleWorld);
      muzzleStart = this._tmpMuzzleWorld.clone();
    } else {
      muzzleStart = new THREE.Vector3(bot.position.x, bot.position.y + 1.25, bot.position.z);
    }
    let endPt = staticHit ? staticHit.point : eye.clone().addScaledVector(dir, 90);
    if (actorHit) {
      endPt = actorHit.point;
    }

    this.world.spawnTracer(muzzleStart, endPt, bot.isAlly ? 0x52d6ff : 0xff6b82);
    if (!actorHit && staticHit) {
      this.world.spawnImpact(staticHit.point, staticHit.normal, false, bot.isAlly ? 0x52d6ff : 0xff6b82);
    }

    if (onBotFire) {
      onBotFire(bot, wCfg, actorHit, endPt);
    }
  }

  clearBots() {
    for (const bot of this.bots) {
      if (bot.mesh && bot.mesh.parent) bot.mesh.parent.remove(bot.mesh);
      if (bot._mats) {
        for (const m of bot._mats) {
          try { m.dispose(); } catch {}
        }
      }
    }
    this.bots = [];
    this._teamIntel = { atk: [], def: [] };
    this._actorMotion.clear();
  }

  dispose() {
    this.clearBots();
    for (const d of this._disposables) {
      try { d.dispose(); } catch {}
    }
    this._disposables.length = 0;
  }
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function angleDiff(a, b) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function lerpAngle(a, b, t) {
  return a + angleDiff(a, b) * t;
}
