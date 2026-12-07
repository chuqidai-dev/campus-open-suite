import * as THREE from '../../../vendor/three/build/three.module.js';
import { getNpcDialoguesForLang } from '../../community-system/client/i18n.js';
import { trackFeature } from '../../art-engine/src/campus-analytics.js';
import { isMobileTouchUI } from '../../art-engine/src/campus-keybinds.js';

/**
 * 北航学院路 3D 校园 · NPC 区域自动对话与主动交互系统
 * - 所有校园行人（CampusPedestrians）与操场运动/观战同学（CampusNPCs）均按活动区域划分；
 * - 靠近 NPC（<= 3.6m）自动停步转头并触发一句对应区域的校园对话气泡；
 * - 按交互键（F / E / Space / Enter / 手机右下 ◯）可在 <= 4.8m 内主动与最近 NPC 搭话切换下一句；
 * - 对话词库实时从 GET /api/npcs/dialogues 拉取（对接飞书多维表格，修改后 60 秒内全服自动同步）。
*/

const ROUTE_TO_ZONE = {
  // 1. 校园中路（白杨大道）
  middle_n_west: 'middle_road',
  middle_n_solo: 'middle_road',
  middle_s_pair: 'middle_road',
  middle_s_solo1: 'middle_road',
  middle_gate_w: 'middle_road',
  middle_e_pair: 'middle_road',
  middle_e_solo: 'middle_road',

  // 2. 绿园
  green_axis_pair: 'green_garden',
  green_axis_solo: 'green_garden',
  green_se_walk: 'green_garden',
  green_w_stroll: 'green_garden',
  chat_green: 'green_garden',

  // 3. 图书馆与求是广场
  lib_ns_pair: 'library_plaza',
  lib_ew_solo1: 'library_plaza',
  lib_ew_solo2: 'library_plaza',
  chat_library: 'library_plaza',

  // 4. 老主楼与静园
  oldmain_ax_n: 'old_main',
  oldmain_ax_s: 'old_main',
  oldmain_west: 'old_main',
  oldmain_jog: 'old_main',
  morning_gdn: 'old_main',
  bldg12_arch: 'old_main',
  bldg34_arch: 'old_main',
  bldg12_south_ew: 'old_main',
  chat_oldmain: 'old_main',

  // 5. 新主楼
  newmain_steps_p: 'new_main',
  newmain_steps_s: 'new_main',
  newmain_deck_ew: 'new_main',
  chat_newmain: 'new_main',

  // 6. 知行楼与南区食堂
  zhixing_ns_pair: 'zhixing_canteen',
  zhixing_ns_solo: 'zhixing_canteen',
  zhixing_ew_solo: 'zhixing_canteen',
  dorm5_east_walk: 'zhixing_canteen',
  dorm5_north_stroll: 'zhixing_canteen',
  wumart_interior_walk: 'zhixing_canteen',

  // 7. 海棠咖啡与航博区
  haitang_walk: 'haitang_museum',
  museum_front: 'haitang_museum',
  east_research_w: 'haitang_museum',
  chat_haitang: 'haitang_museum',

  // 8. 体育馆与游泳馆
  gym_plaza_pair: 'gym_complex',
  gym_drive_solo: 'gym_complex',
  chat_gym: 'gym_complex',

  // 9. 北区宿舍与新北食堂
  ncanteen_w: 'north_dorm',
  dorm15_east: 'north_dorm',
  sunken_stairs1: 'north_dorm',
  sunken_stairs2: 'north_dorm',
  chat_sunken: 'north_dorm',

  // 10. 学生公寓区
  dorm_axis_pair: 'south_dorm',
  dorm_axis_solo: 'south_dorm',
  ginkgo_21_6: 'south_dorm',
  dorm8_lane: 'south_dorm',
  dorm9_10_ew: 'south_dorm',
  heyi_east_walk: 'south_dorm',
  chat_dorm8: 'south_dorm',

  // 11. 校园主干道
  north_rd_w: 'main_roads',
  north_rd_m: 'main_roads',
  north_rd_e: 'main_roads',
  south_rd_w_n: 'main_roads',
  south_rd_w_s: 'main_roads',
  south_rd_m_pair: 'main_roads',
  south_rd_e_pair: 'main_roads',
  south_rd_e_solo: 'main_roads',
  south_rd_jog: 'main_roads',
  east_rd_n_pair: 'main_roads',
  east_rd_s_solo1: 'main_roads',
  east_rd_s_jog: 'main_roads',
  west_rd_n_solo: 'main_roads',
  west_rd_s_jog: 'main_roads',
  south_cross_ew: 'main_roads',
};

const FALLBACK_BY_ZONE = {
  playground: [{ npc: '跑道同学', line: '晚上来操场刷个三公里，吹着风特别解压！' }],
  green_garden: [{ npc: '绿园散步同学', line: '绿园的银杏和池塘倒影超好看，考完试一定要来发会儿呆。' }],
  library_plaza: [{ npc: '自习同学', line: '早八去图书馆抢到靠窗座位，一整天心情都变好了！' }],
  old_main: [{ npc: '老主楼同学', line: '穿过一号楼和二号楼的拱门连廊，总觉得像走在电影画面里。' }],
  new_main: [{ npc: '新主楼同学', line: '从新主楼北门洞正好能框住晨兴音乐厅，北航经典机位！' }],
  zhixing_canteen: [{ npc: '学生大厅同学', line: '办证明和补卡直接去知行北楼学生大厅，自助机几分钟搞定！' }],
  haitang_museum: [{ npc: '咖啡厅同学', line: '在海棠咖啡厅点杯热拿铁讨论项目，氛围超棒！' }],
  gym_complex: [{ npc: '羽毛球同学', line: '好不容易抢到今晚体育馆的羽毛球场地，必须打个痛快！' }],
  north_dorm: [{ npc: '新北干饭王', line: '新北食堂花样超多，今天纠结好久选烤盘饭还是拉面！' }],
  south_dorm: [{ npc: '11公寓同学', line: '穿过11公寓的八角门洞直接就能到操场，太方便啦！' }],
  middle_road: [{ npc: '白杨大道同学', line: '走在校园中路的白杨林荫道上，上下课的路上都变成享受了。' }],
  main_roads: [{ npc: '指路同学', line: '按 M 键可以随时打开全校大地图，点击建筑就能一键传送过去！' }],
};

function resolveRouteZone(npcId) {
  const base = String(npcId || '').replace(/_\d+$/, '');
  return ROUTE_TO_ZONE[base] || 'main_roads';
}

export function initCampusNpcDialogues({ player, npcs, pedestrians, getCamera, isBlockedUI }) {
  const layer = document.getElementById('overhead-layer');
  let byZone = { ...FALLBACK_BY_ZONE };
  let zoneCursor = new Map(); // zone -> next dialogue index for smooth rotation

  // 收集全校所有可交互 NPC 引用（无每帧垃圾分配）
  const actors = [];

  if (pedestrians) {
    for (const w of (pedestrians.walkers || [])) {
      actors.push({
        id: `ped_${w.id}`,
        zone: resolveRouteZone(w.id),
        kind: 'walker',
        ref: w,
        getPos: () => w.root.position,
        isVisible: () => !!(pedestrians.group.visible && w.root.visible),
        pauseAndFace(px, pz, sec) {
          w.talkTimer = Math.max(w.talkTimer || 0, sec);
          w.talkYaw = Math.atan2(px - w.root.position.x, pz - w.root.position.z);
        },
      });
    }
    for (const c of (pedestrians.chatters || [])) {
      actors.push({
        id: `chat_${c.id}`,
        zone: resolveRouteZone(c.id),
        kind: 'chatter',
        ref: c,
        getPos: () => c.root.position,
        isVisible: () => !!(pedestrians.group.visible && c.root.visible),
        pauseAndFace(px, pz, sec) {
          c.talkTimer = Math.max(c.talkTimer || 0, sec);
          c.talkYaw = Math.atan2(px - c.root.position.x, pz - c.root.position.z);
        },
      });
    }
  }

  if (npcs) {
    (npcs.runners || []).forEach((r, idx) => {
      actors.push({
        id: `pg_runner_${idx}`,
        zone: 'playground',
        kind: 'runner',
        ref: r,
        getPos: () => r.mesh.position,
        isVisible: () => !!(npcs.group.visible && r.mesh.visible),
        pauseAndFace: null,
      });
    });
    (npcs.spectators || []).forEach((sp, idx) => {
      actors.push({
        id: `pg_spec_${idx}`,
        zone: 'playground',
        kind: 'spectator',
        ref: sp,
        getPos: () => sp.mesh.position,
        isVisible: () => !!(npcs.group.visible && sp.mesh.visible),
        pauseAndFace: null,
      });
    });
    const addSoccer = (sim, prefix) => {
      if (!sim) return;
      (sim.players || []).forEach((p, idx) => {
        if (!p.mesh) return;
        actors.push({
          id: `${prefix}_p_${idx}`,
          zone: 'playground',
          kind: 'athlete',
          ref: p,
          getPos: () => p.mesh.position,
          isVisible: () => !!(npcs.group.visible && p.mesh.visible),
          pauseAndFace: null,
        });
      });
    };
    addSoccer(npcs.bigSoccer, 'pg_bigsoc');
    (npcs.smallSoccers || []).forEach((s, i) => addSoccer(s, `pg_smsoc${i}`));
  }

  // 活跃气泡池（同屏只保留 1 个 NPC 气泡，杜绝双人同行/聊天组气泡互相遮挡）
  const activeBubbles = new Map(); // actor.id -> { actor, dom, speakerEl, lineEl, expiresAt, npc, line }
  const autoCooldown = new Map();  // actor.id -> nextAutoAllowedMs
  let lastManualInteractAt = 0;
  let lastAutoScanAt = 0;
  let lastAutoTriggerAt = 0;

  async function refreshDialogues() {
    try {
      const res = await fetch('/api/npcs/dialogues', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data && data.byZone && typeof data.byZone === 'object') {
        const merged = { ...FALLBACK_BY_ZONE };
        for (const [z, list] of Object.entries(data.byZone)) {
          if (Array.isArray(list) && list.length > 0) merged[z] = list;
        }
        byZone = merged;
      }
    } catch {}
  }

  refreshDialogues();
  setInterval(refreshDialogues, 60000);

  function pickZoneDialogue(zone) {
    const langMap = getNpcDialoguesForLang();
    const pool = langMap || byZone;
    const fallback = langMap ? langMap.main_roads : FALLBACK_BY_ZONE.main_roads;
    const list = pool[zone] && pool[zone].length ? pool[zone] : fallback;
    const prev = zoneCursor.has(zone) ? zoneCursor.get(zone) : Math.floor(Math.random() * list.length);
    const idx = prev % list.length;
    zoneCursor.set(zone, (idx + 1) % list.length);
    return list[idx];
  }

  function removeBubble(actorId) {
    const b = activeBubbles.get(actorId);
    if (!b) return;
    if (b.dom && b.dom.parentNode) b.dom.parentNode.removeChild(b.dom);
    activeBubbles.delete(actorId);
  }

  function showNpcBubble(actor, nowMs, durationMs = 4800) {
    if (!layer || !actor) return null;
    const picked = pickZoneDialogue(actor.zone);
    if (!picked || !picked.line) return null;

    if (actor.pauseAndFace) {
      actor.pauseAndFace(player.position.x, player.position.z, Math.min(3.0, durationMs / 1000));
    }

    let rec = activeBubbles.get(actor.id);
    if (!rec) {
      // 同屏只保留 1 个 NPC 对话气泡，避免相邻 NPC 气泡叠压遮字
      for (const oldId of [...activeBubbles.keys()]) {
        removeBubble(oldId);
      }
      const dom = document.createElement('div');
      dom.className = 'oh-tag oh-npc-tag';
      const bub = document.createElement('div');
      bub.className = 'oh-bubble oh-npc-bub';
      const speakerEl = document.createElement('div');
      speakerEl.className = 'oh-npc-speaker';
      const lineEl = document.createElement('div');
      lineEl.className = 'oh-npc-line';
      bub.append(speakerEl, lineEl);
      dom.appendChild(bub);
      layer.appendChild(dom);
      rec = { actor, dom, speakerEl, lineEl, expiresAt: 0, npc: '', line: '' };
      activeBubbles.set(actor.id, rec);
    }

    rec.npc = picked.npc || '校园同学';
    let lineText = String(picked.line || '');
    if (isMobileTouchUI()) {
      lineText = lineText
        .replace(/按\s*M\s*键/g, '点击左上角小地图')
        .replace(/\bPress M\b/gi, 'Tap the top-left minimap')
        .replace(/\bAppuyez sur M\b/gi, 'Touchez la mini-carte en haut à gauche');
    }
    rec.line = lineText;
    rec.speakerEl.textContent = rec.npc;
    rec.lineEl.textContent = rec.line;
    rec.expiresAt = nowMs + durationMs;
    rec.dom.classList.remove('pop');
    void rec.dom.offsetWidth;
    rec.dom.classList.add('pop');
    autoCooldown.set(actor.id, nowMs + 18000);
    return rec;
  }

  function findNearestActor(maxDist) {
    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;
    const maxD2 = maxDist * maxDist;
    let best = null;
    let bestD2 = maxD2;
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (!a.isVisible()) continue;
      const pos = a.getPos();
      const dy = Math.abs(pos.y - py);
      if (dy > 2.4) continue;
      const dx = pos.x - px;
      const dz = pos.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = a;
      }
    }
    return best;
  }

  function tryInteract() {
    if (isBlockedUI && isBlockedUI()) return false;
    const now = performance.now();
    if (now - lastManualInteractAt < 450) return false;
    const nearest = findNearestActor(4.8);
    if (!nearest) return false;
    lastManualInteractAt = now;
    trackFeature('campus_npc_talk');
    showNpcBubble(nearest, now, 5200);
    return true;
  }

  const _proj = new THREE.Vector3();

  function update(_dt, viewSpan = 60) {
    const now = performance.now();
    const uiBlocked = !!(isBlockedUI && isBlockedUI());
    const hideAll = uiBlocked || viewSpan > 150;

    // 1) 自动靠近触发（每 220ms 扫一次，当前无活跃 NPC 气泡且距最近 NPC <= 3.6m 自动触发一句对话）
    if (!hideAll && now - lastAutoScanAt >= 220) {
      lastAutoScanAt = now;
      if (activeBubbles.size === 0 && now - lastAutoTriggerAt >= 1200) {
        const px = player.position.x;
        const py = player.position.y;
        const pz = player.position.z;
        const AUTO_R2 = 3.6 * 3.6;
        let cand = null;
        let bestD2 = AUTO_R2;
        for (let i = 0; i < actors.length; i++) {
          const a = actors[i];
          if (!a.isVisible() || activeBubbles.has(a.id)) continue;
          const nextOk = autoCooldown.get(a.id) || 0;
          if (now < nextOk) continue;
          const pos = a.getPos();
          if (Math.abs(pos.y - py) > 2.2) continue;
          const dx = pos.x - px;
          const dz = pos.z - pz;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            cand = a;
          }
        }
        if (cand) {
          lastAutoTriggerAt = now;
          showNpcBubble(cand, now, 4800);
        }
      }
    }

    // 2) 更新所有活跃气泡的屏幕投影位置与到期清理
    if (!activeBubbles.size) return;
    const cam = getCamera ? getCamera() : null;
    if (cam) cam.updateMatrixWorld();
    const w = (layer && layer.clientWidth) || window.innerWidth || 1280;
    const h = (layer && layer.clientHeight) || window.innerHeight || 720;

    for (const [id, rec] of [...activeBubbles.entries()]) {
      if (now >= rec.expiresAt) {
        removeBubble(id);
        continue;
      }
      if (hideAll || !cam || !rec.actor.isVisible()) {
        rec.dom.style.display = 'none';
        continue;
      }
      const pos = rec.actor.getPos();
      _proj.set(pos.x, pos.y + 2.02, pos.z);
      _proj.project(cam);
      if (_proj.z < -1 || _proj.z > 1) {
        rec.dom.style.display = 'none';
        continue;
      }
      const sx = (_proj.x * 0.5 + 0.5) * w;
      const sy = (-_proj.y * 0.5 + 0.5) * h;
      if (sx < -160 || sx > w + 160 || sy < -80 || sy > h + 80) {
        rec.dom.style.display = 'none';
        continue;
      }
      rec.dom.style.display = 'flex';
      rec.dom.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) translate(-50%, -100%)`;
    }
  }

  const apiObj = {
    update,
    tryInteract,
    refresh: refreshDialogues,
    getActorCount: () => actors.length,
    getActiveBubbles: () => Array.from(activeBubbles.values()).map((b) => ({
      actorId: b.actor.id,
      zone: b.actor.zone,
      npc: b.npc,
      line: b.line,
    })),
    getDialoguesByZone: () => byZone,
  };
  if (typeof window !== 'undefined') window.__campusNpcDialogues = apiObj;
  return apiObj;
}
