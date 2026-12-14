/**
 * CampusSuite 共创新场景插卡式注册表（Custom Scene Registry）
 *
 * 任何通过共创工作台「✨ AI 对话新增新场景」创建的新 3D 室内空间、室外新建筑/景观或独立主题场景，
 * 均将独立代码文件放在 `demo3d/zones/custom-scenes/<slug>.js`（或 `<slug>/`），并在此数组中登记 1 条声明式记录，
 * 无需触碰 `main.js`、`campus-world.js` 或其他校区主装配文件，彻底隔离风险与合并冲突！
 *
 * 单条登记格式：
 * {
 *   id: 'newscene-newmain-1f',                // 唯一场景 ID（对应共创工作台 moduleId）
 *   slug: 's12-newmain-1f',                   // 对应文件 ./s12-newmain-1f.js
 *   name: '新主楼·1F学术大厅(室内)',           // 展示名称
 *   mode: 'new_interior',                     // 'new_interior' | 'new_outdoor' | 'new_standalone'
 *   campus: 'xueyuanlu',                      // 'xueyuanlu' | 'shahe' | 'hangzhou' | 'baimahu'
 *   parentBuildingId: 'xyl-new-main',         // 可选：室内挂接的父建筑 ID
 *   parentBuildingName: '新主楼',              // 可选：父建筑名称
 *   x: 379, z: -74,                           // 室外参考/入口坐标
 *   indoorOriginX: 7000,                      // 仅室内/独立场景：自动分配 >= 7000（步长 300），与既有室内零冲突
 *   indoorOriginZ: -260,
 *   tpKey: 'custom_s12_newmain_1f',           // 默认传送键
 *   desc: '简短场景简介',
 *   focusScope: '后续精修重点提示',
 *   floors: [                                 // 可选：多层室内楼层列表（同步至共创工作台楼层直达）
 *     { id: '1F', label: '1F 学术大厅', tpKey: 'custom_s12_newmain_1f' },
 *   ],
 *   teleports: {                              // 自动合并至校区 teleports 表
 *     custom_s12_newmain_1f: {
 *       name: '新主楼·1F学术大厅(室内)',
 *       x: 7000, z: -260, y: 0.12,
 *       camOff: [0, 12, 16], yaw: Math.PI, isInterior: true,
 *     },
 *   },
 *   portals: [                                // 可选：室外入口传送门（靠近按 F 或走入即传送进室内）
 *     {
 *       id: 'custom_s12_in',
 *       x: 379, z: -87, radius: 2.2,
 *       label: '进入 新主楼·1F学术大厅',
 *       dest: { x: 7000, z: -260, y: 0.12, yaw: Math.PI, camOff: [0, 12, 16] },
 *       isInterior: true,
 *     },
 *   ],
 *   load: () => import('./s12-newmain-1f.js'), // 懒加载动态 import()，不影响首屏加载
 *   buildExport: 'buildCustomScene',           // 导出构建函数名，返回 { group, colliders?, portals?, interiorBounds?, getGroundY?, update? }
 * }
 */

export const CUSTOM_SCENES = [
  // 由共创工作台「✨ AI 对话新增新场景」经审批采纳后自动合入此列表
];

export function getCustomTeleportsForCampus(campusId) {
  const out = {};
  for (const s of CUSTOM_SCENES) {
    if (!s || (s.campus || 'xueyuanlu') !== campusId) continue;
    if (s.teleports && typeof s.teleports === 'object') {
      Object.assign(out, s.teleports);
    }
  }
  return out;
}

/**
 * 将登记在 CUSTOM_SCENES 中属于当前校区的自定义场景（新室内 / 新室外 / 独立主题场景）
 * 统一挂载到校区对象上：零首屏开销、支持按需懒加载、自动挂接传送点/传送门/地面高程/显隐隔离。
 */
export function attachCustomScenesToCampus(campus, campusId) {
  if (!campus || !CUSTOM_SCENES.length) return campus;
  const list = CUSTOM_SCENES.filter((s) => s && (s.campus || 'xueyuanlu') === campusId);
  if (!list.length) return campus;

  // 1) 合并自定义传送点（主场景/共创工作台 3D 传送/verify_shot 共用）
  const baseTeleports = campus.teleports && typeof campus.teleports === 'object' ? campus.teleports : {};
  const extraTps = getCustomTeleportsForCampus(campusId);
  if (Object.keys(extraTps).length) {
    campus.teleports = Object.assign({}, baseTeleports, extraTps);
  }

  // 2) 合并室外入口传送门（靠近父建筑入口直接进入新室内）
  if (!Array.isArray(campus.portals)) campus.portals = [];
  const portalIds = new Set(campus.portals.map((p) => p && p.id).filter(Boolean));
  for (const s of list) {
    if (!Array.isArray(s.portals)) continue;
    for (const p of s.portals) {
      if (!p || (p.id && portalIds.has(p.id))) continue;
      if (p.id) portalIds.add(p.id);
      campus.portals.push(p);
    }
  }

  if (!Array.isArray(campus.colliders)) campus.colliders = [];
  if (!Array.isArray(campus.interiorBounds)) campus.interiorBounds = [];
  if (!campus.zones || typeof campus.zones !== 'object') campus.zones = {};

  const customGroundQueries = [];
  const customUpdaters = [];
  const customInteriorGroups = [];
  const loadedSet = new Set();
  const loadingPromises = new Map();

  const registerBuilt = (entry, built, colBuf, hooks) => {
    if (!built || !built.group) return;
    const zoneKey = `Zone_Custom_${entry.id}`;
    const isIso = entry.mode === 'new_interior' || entry.mode === 'new_standalone' || Number(entry.indoorOriginX || 0) > 1100;
    built.group.name = built.group.name || zoneKey;
    built.group.userData = Object.assign({}, built.group.userData, {
      customSceneId: entry.id,
      isCustomInterior: isIso,
    });
    if (isIso) {
      built.group.visible = true;
      customInteriorGroups.push({
        group: built.group,
        originX: Number.isFinite(Number(entry.indoorOriginX)) ? Number(entry.indoorOriginX) : 0,
      });
    }
    campus.root.add(built.group);
    campus.zones[zoneKey] = built.group;
    if (Array.isArray(built.colliders)) {
      for (const box of built.colliders) {
        campus.colliders.push(box);
        colBuf.push(box);
      }
    }
    if (Array.isArray(built.portals)) {
      for (const p of built.portals) {
        if (!p || (p.id && portalIds.has(p.id))) continue;
        if (p.id) portalIds.add(p.id);
        campus.portals.push(p);
      }
    }
    if (Array.isArray(built.interiorBounds)) {
      campus.interiorBounds.push(...built.interiorBounds);
    }
    if (typeof built.getGroundY === 'function') customGroundQueries.push(built.getGroundY);
    if (typeof built.update === 'function') customUpdaters.push(built.update);
    if (hooks && typeof hooks.onMounted === 'function') {
      hooks.onMounted({ zoneKey, group: built.group, colliders: colBuf });
    }
  };

  const loadEntry = (entry, hooks = null) => {
    if (loadedSet.has(entry.id)) return Promise.resolve(false);
    if (loadingPromises.has(entry.id)) return loadingPromises.get(entry.id);
    const p = (async () => {
      const mod = await entry.load();
      const fn = mod[entry.buildExport || 'buildCustomScene'] || mod.default;
      if (typeof fn !== 'function') {
        throw new Error(`自定义场景 ${entry.id} 缺少导出函数 ${entry.buildExport || 'buildCustomScene'}`);
      }
      const colBuf = [];
      const addCollider = (minX, maxX, minZ, maxZ) => {
        const box = {
          minX: Math.min(minX, maxX),
          maxX: Math.max(minX, maxX),
          minZ: Math.min(minZ, maxZ),
          maxZ: Math.max(minZ, maxZ),
        };
        campus.colliders.push(box);
        colBuf.push(box);
      };
      const origin = {
        x: Number.isFinite(Number(entry.indoorOriginX)) ? Number(entry.indoorOriginX) : Number(entry.x || 0),
        z: Number.isFinite(Number(entry.indoorOriginZ)) ? Number(entry.indoorOriginZ) : Number(entry.z || 0),
      };
      const built = fn({ origin, entry, addCollider, campusId });
      registerBuilt(entry, built, colBuf, hooks);
      loadedSet.add(entry.id);
      return true;
    })().catch((err) => {
      loadingPromises.delete(entry.id);
      console.error('[CustomScenes] load failed:', entry.id, err);
      throw err;
    });
    loadingPromises.set(entry.id, p);
    return p;
  };

  // 3) 室外新增场景自动异步加载挂载
  const outdoorEntries = list.filter((s) => s.mode === 'new_outdoor' && !(Number(s.indoorOriginX || 0) > 1100));
  for (const entry of outdoorEntries) {
    loadEntry(entry, null).catch(() => {});
  }

  // 4) 包装懒加载室内探针（x >= 6800 命中自定义室内/独立场景槽位）
  const isolatedEntries = list.filter((s) => s.mode === 'new_interior' || s.mode === 'new_standalone' || Number(s.indoorOriginX || 0) > 1100);
  const findIsolatedAt = (x) => {
    if (!(x >= 6800)) return null;
    for (const s of isolatedEntries) {
      const ox = Number(s.indoorOriginX || 0);
      if (ox >= 6800 && Math.abs(x - ox) < 150) return s;
    }
    return null;
  };

  const origEnsure = typeof campus.ensureInteriorAt === 'function' ? campus.ensureInteriorAt.bind(campus) : null;
  const origIsLoaded = typeof campus.isInteriorLoadedAt === 'function' ? campus.isInteriorLoadedAt.bind(campus) : null;
  campus.ensureInteriorAt = (x, z, hooks = null) => {
    const custom = findIsolatedAt(x);
    if (custom) return loadEntry(custom, hooks);
    return origEnsure ? origEnsure(x, z, hooks) : Promise.resolve(false);
  };
  campus.isInteriorLoadedAt = (x, z) => {
    const custom = findIsolatedAt(x);
    if (custom) return loadedSet.has(custom.id);
    return origIsLoaded ? origIsLoaded(x, z) : true;
  };

  // 5) 包装地面高程查询与帧更新（自动控制自定义室内显隐隔离）
  const origGetGroundY = typeof campus.getGroundY === 'function' ? campus.getGroundY.bind(campus) : null;
  campus.getGroundY = (x, z) => {
    let best = origGetGroundY ? origGetGroundY(x, z) : 0;
    for (const q of customGroundQueries) {
      const y = q(x, z);
      if (Number.isFinite(y) && y > best) best = y;
    }
    return best;
  };

  const origUpdate = typeof campus.update === 'function' ? campus.update.bind(campus) : null;
  campus.update = (dt, elapsed, envState) => {
    if (origUpdate) origUpdate(dt, elapsed, envState);
    const px = envState && envState.playerPos ? envState.playerPos.x : 0;
    const cx = envState && envState.camera && envState.camera.position ? envState.camera.position.x : 0;
    for (const item of customInteriorGroups) {
      const nearPlayer = px > 1100 && (item.originX < 6800 || Math.abs(px - item.originX) < 160);
      const nearCam = cx > 6800 && item.originX >= 6800 && Math.abs(cx - item.originX) < 180;
      const wantVis = !!(nearPlayer || nearCam);
      if (item.group.visible !== wantVis) item.group.visible = wantVis;
    }
    for (const u of customUpdaters) {
      try { u(dt, elapsed, envState); } catch {}
    }
  };

  return campus;
}
