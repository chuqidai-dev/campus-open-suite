/**
 * 开源 3D 校园/虚拟地图工具包 · 第 1 道标准输出引擎（自适应语义区块网格体系）
 *
 * 核心原则（以「语义区块」为单位，拒绝死板等大棋盘格）：
 *   1. 6 大异构资料分类：photo / video / aerial / satellite / fire_plan / design_plan
 *   2. 双层 + 宏观标签体系：macro:* / body:* / env:*
 *   3. 区块几何贴合平面图真实形态（polygon 多边形 / bbox+rotDeg / circle 圆形 / corridor 沿线走廊）
 *   4. 区块内部按空间/立面特征自适应划分子网格（6 类标准原型 + 长边>60m 自动分段加密 + 自定义逃生舱）
 *   5. 三档可见度权重防“假红灯”：primary(主视角×1.5) / normal(常规×1.0) / hidden(贴邻/不可达豁免×0)
 *   6. 逐子网格、逐区块 0-100 量化打分 + P0/P1 精准补采清单 + 成品预期评级
 */

export const ASSET_TYPES = {
  photo: {
    id: 'photo',
    label: '照片（地面实拍）',
    shortLabel: '照片',
    minUsefulPx: 640,
    idealPx: 1400,
    defaultValue: '锁定建筑真实材质、配色、开窗韵律、转角比例及周边道路/绿化包边/街具细节',
    defaultRoute: '第 1 道双层分拣核真 → 第 3 道 arch-kit（立面/6色哑光玻璃）& garden-kit（4类包边/街具）→ 第 5 道同视角对照复验',
    defaultRisk: '单向透视与树冠易遮挡；须与航拍/卫星图交叉核验防外校错图混入',
  },
  video: {
    id: 'video',
    label: '视频（步行/骑行实拍）',
    shortLabel: '视频',
    minUsefulPx: 720,
    idealPx: 1920,
    defaultValue: '空间连续性极强，可一次串联多栋楼转角、入口台阶、桥底/连廊穿行与周边人行道/斑马线衔接',
    defaultRoute: '第 1 道抽高清关键帧（--extract-frames）→ 第 3 道校核台阶踏步数、getGroundY 连续高程与周边路绿接驳 → 第 5 道步行走查',
    defaultRisk: '需抽帧剔除运动模糊帧；大体积原视频禁止提交 Git 仓库',
  },
  aerial: {
    id: 'aerial',
    label: '航拍资料（无人机图/视频）',
    shortLabel: '航拍',
    minUsefulPx: 960,
    idealPx: 1920,
    defaultValue: '跨层黄金裁判：一次锁定真实屋顶结构（锯齿/天窗/光伏/机房）、准确楼层高度比例、内院天井与河道弧度',
    defaultRoute: '第 1 道交叉核验屋顶与层数冲突 → 第 2 道校准体量高程 → 第 3 道屋顶构筑 → 第 5 道高空鸟瞰实拍比对',
    defaultRisk: '低倾角斜拍存在屋顶透视偏移，不可直接当正射底图量取平面坐标',
  },
  satellite: {
    id: 'satellite',
    label: '卫星图（高清正射底图）',
    shortLabel: '卫星图',
    minUsefulPx: 1000,
    idealPx: 2048,
    defaultValue: '全场绝对米制平面真源：锁定 1:1 建筑外包位置、旋转角、道路真实弧度、360° 自然弯河与非规整绿地轮廓',
    defaultRoute: '第 2 道 Step 0 像素描摹与分段线性锚点校准 → <map>-plan.js 单一真源 → gen_<map>_minimap.mjs 1:1 小地图',
    defaultRisk: '高楼顶存在轻微视差、树冠遮挡底层步道；须结合设计图与地面照补全树下园路',
  },
  fire_plan: {
    id: 'fire_plan',
    label: '消防平面图（疏散/登高面图）',
    shortLabel: '消防图',
    minUsefulPx: 800,
    idealPx: 1600,
    defaultValue: '工程级 1:1 真源：精确还原建筑 L/U/回字凹口、全部出入口门洞、楼梯间/电梯核、室内布局及室外消防环路/登高面',
    defaultRoute: '第 2 道精切建筑底坪凹口与 U 形消防环路 → 第 3 道精确开门洞、配碰撞盒与独立室内空间建模',
    defaultRisk: '无立面高度、材质与配色信息；须配地面照片或航拍补足竖向造型',
  },
  design_plan: {
    id: 'design_plan',
    label: '设计平面图（总图/校园导览图）',
    shortLabel: '设计图',
    minUsefulPx: 800,
    idealPx: 2000,
    defaultValue: '提供完整楼栋命名编号、校门/水景/广场名、功能分区与被树冠遮挡的公园内部步径拓扑',
    defaultRoute: '第 1 道按区建档命名并与卫星图交叉比对冲突 → 第 2 道提取地标命名、传送点与树下园路拓扑（比例以卫星图为准）',
    defaultRisk: '高危坑点：常存在美工比例变形或“规划稿 vs 现状不符”（如规划水景实为草坪），严禁脱离卫星图盲信轮廓',
  },
};

export const LAYER_TAGS = {
  // 宏观底座层
  'macro:satellite':         { layer: 'macro', label: '宏观·正射卫星图' },
  'macro:design_plan':       { layer: 'macro', label: '宏观·设计/导览平面图' },
  'macro:fire_plan':         { layer: 'macro', label: '宏观·消防平面/登高面图' },
  'macro:aerial_overview':   { layer: 'macro', label: '宏观·鸟瞰全景' },
  'macro:aerial_multi':      { layer: 'macro', label: '宏观·多角度无人机航拍' },

  // 第一层：建筑本体
  'body:corner_2face':       { layer: 'body', label: '本体·转折点双面全景' },
  'body:front_elevation':    { layer: 'body', label: '本体·正面/立面平视图' },
  'body:key_detail':         { layer: 'body', label: '本体·关键节点(入口/平台/个性造型)' },
  'body:roof_structure':     { layer: 'body', label: '本体·屋顶/天窗/女儿墙结构' },
  'body:interior_layout':    { layer: 'body', label: '本体·室内/门洞/疏散平面' },

  // 第二层：建筑周边（带建筑锚点，主体为道路/绿化/景观）
  'env:road_layout':         { layer: 'surroundings', label: '周边·道路走向与路口衔接' },
  'env:road_material_struct':{ layer: 'surroundings', label: '周边·路面材质/标线/道牙/阻车桩' },
  'env:greenery_edging':     { layer: 'surroundings', label: '周边·绿地曲线/包边结构/植物层次' },
  'env:water_bank':          { layer: 'surroundings', label: '周边·滨水岸线/驳岸/跌水/桥梁' },
  'env:landscape_props':     { layer: 'surroundings', label: '周边·广场铺装/街具/栏杆/灯柱细节' },
};

// 三档可见度权重（防“假红灯”：贴邻暗缝或不可达背面标 hidden 自动豁免不扣分）
export const VISIBILITY_WEIGHTS = {
  primary: 1.5,
  normal: 1.0,
  hidden: 0.0,
};

// 6 类空间形态原型元信息（具体子网格按建筑/空间特征自适应生成！）
export const ZONE_ARCHETYPES = {
  rect_building: {
    id: 'rect_building',
    label: '矩形/规整建筑',
    shortLabel: '矩形建筑',
    bodyWeight: 0.60,
    envWeight: 0.40,
    ruleDesc: '4 外立面 + 4 侧周边 + 屋顶（超长边 >60m 自动分段加密）',
  },
  l_u_irregular: {
    id: 'l_u_irregular',
    label: 'L/U/多翼折线异形建筑',
    shortLabel: '折线异形',
    bodyWeight: 0.60,
    envWeight: 0.40,
    ruleDesc: '按真实多边形外边切立面 + 内凹转折/连廊 + 外围及内凹庭院周边',
  },
  courtyard_ring: {
    id: 'courtyard_ring',
    label: '合院/回字/环形连廊',
    shortLabel: '合院环廊',
    bodyWeight: 0.60,
    envWeight: 0.40,
    ruleDesc: '外圈多面/扇区 + 内院拱廊立面 + 屋顶环 + 外圈周边 + 内院景观',
  },
  curved_landmark: {
    id: 'curved_landmark',
    label: '曲面/折纸/圆形地标',
    shortLabel: '异形地标',
    bodyWeight: 0.62,
    envWeight: 0.38,
    ruleDesc: '4–8 方位观察扇环 + 个性壳体/主入口节点 + 曲率屋面 + 对应方位周边',
  },
  linear_corridor: {
    id: 'linear_corridor',
    label: '线性水系/河道/主干道',
    shortLabel: '线性走廊',
    bodyWeight: 0.0,
    envWeight: 1.0,
    ruleDesc: '按沿线自然分段走廊 + 跨河桥/跌水/关键路口节点评估',
  },
  open_park_water: {
    id: 'open_park_water',
    label: '公园/湿地/广场/运动场',
    shortLabel: '开放空间',
    bodyWeight: 0.0,
    envWeight: 1.0,
    ruleDesc: '按功能子片区或 5 维环境（总轮廓/水岸桥/园路材质/绿地包边/街具）评估',
  },
  campus_gate: {
    id: 'campus_gate',
    label: '校门/边界主入口节点',
    shortLabel: '校门入口',
    bodyWeight: 0.55,
    envWeight: 0.45,
    ruleDesc: '门外正立面 + 门内背立面 + 门楼细部 + 门前市政路 + 门内迎宾轴 + 两侧围墙绿化',
  },
};

// 转角双面全景照自动联动相邻双立面
export const CORNER_TO_FACES = {
  'corner:NE': ['N', 'E'],
  'corner:NW': ['N', 'W'],
  'corner:SE': ['S', 'E'],
  'corner:SW': ['S', 'W'],
};

export const VALID_STATUSES = new Set([
  'auto_tagged',
  'verified',
  'duplicate',
  'low_res',
  'conflict',
  'excluded_wrong_site',
  'excluded_junk',
]);

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v']);

export function inferZoneArchetype(zoneName = '') {
  const s = String(zoneName);
  if (/校门|正门|南门|北门|东门|西门|主门|入口门|gate/i.test(s)) return 'campus_gate';
  if (/河|运河|溪|主干道|大道|水廊|河道|滨水带|corridor|river|canal|avenue/i.test(s)) return 'linear_corridor';
  if (/湿地|湖|公园|绿园|广场|操场|运动场|球场|印象园|涟漪园|水岸|水景|park|lake|wetland|plaza|sport/i.test(s)) {
    return 'open_park_water';
  }
  if (/圆廊|拱廊|合院|回字|环廊|中庭|庭院|cloister|courtyard|ring/i.test(s)) return 'courtyard_ring';
  if (/报告厅|礼堂|剧场|音乐厅|体育馆|美术馆|地标|折纸|壳体|auditorium|theater|dome|landmark/i.test(s)) return 'curved_landmark';
  if (/组团|连翼|多翼|实验|科研|教学楼群|u型|l型|irregular|wing/i.test(s)) return 'l_u_irregular';
  return 'rect_building';
}

// ==================================================
// 几何辅助：多边形规范化、法向朝向推断与底图参考标尺(A1..F6)定位
// ==================================================
export function normalizeZoneGeometry(zoneSpec) {
  if (!zoneSpec || typeof zoneSpec !== 'object') return null;

  if (zoneSpec.corridor && Array.isArray(zoneSpec.corridor) && zoneSpec.corridor.length >= 2) {
    const pts = zoneSpec.corridor;
    const us = pts.map((p) => p[0]);
    const vs = pts.map((p) => p[1]);
    return {
      kind: 'corridor',
      points: pts,
      widthNorm: Number(zoneSpec.corridorWidth || 0.045),
      center: [(Math.min(...us) + Math.max(...us)) * 0.5, (Math.min(...vs) + Math.max(...vs)) * 0.5],
      bbox: [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)],
    };
  }

  if (zoneSpec.circle && typeof zoneSpec.circle === 'object') {
    const { cx, cy, r, rx, ry } = zoneSpec.circle;
    const radX = Number(rx || r || 0.07);
    const radY = Number(ry || r || 0.07);
    return {
      kind: 'circle',
      cx: Number(cx),
      cy: Number(cy),
      rx: radX,
      ry: radY,
      center: [Number(cx), Number(cy)],
      bbox: [cx - radX, cy - radY, cx + radX, cy + radY],
    };
  }

  if (Array.isArray(zoneSpec.polygon) && zoneSpec.polygon.length >= 3) {
    const pts = ensureClockwisePolygon(zoneSpec.polygon);
    const us = pts.map((p) => p[0]);
    const vs = pts.map((p) => p[1]);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    return {
      kind: 'polygon',
      points: pts,
      center: [cx, cy],
      bbox: [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)],
    };
  }

  if (Array.isArray(zoneSpec.bbox) && zoneSpec.bbox.length === 4) {
    const [u0, v0, u1, v1] = zoneSpec.bbox.map(Number);
    const cx = (u0 + u1) * 0.5;
    const cy = (v0 + v1) * 0.5;
    const hw = Math.abs(u1 - u0) * 0.5;
    const hd = Math.abs(v1 - v0) * 0.5;
    const rad = ((Number(zoneSpec.rotDeg || 0)) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rot = (dx, dy) => [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
    // 顺时针顺序（屏幕坐标 Y 向下）：顶边(N)=0->1, 右边(E)=1->2, 底边(S)=2->3, 左边(W)=3->0
    const pts = [rot(-hw, -hd), rot(hw, -hd), rot(hw, hd), rot(-hw, hd)];
    return {
      kind: 'polygon',
      points: pts,
      rotDeg: Number(zoneSpec.rotDeg || 0),
      center: [cx, cy],
      bbox: [u0, v0, u1, v1],
    };
  }

  return null;
}

function ensureClockwisePolygon(pts) {
  // 屏幕坐标（u 向右，v 向下）：顺时针顶点签面积 > 0
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area2 += (b[0] - a[0]) * (b[1] + a[1]);
  }
  // 注意鞋带公式在 Y 向下坐标系中：顺时针 area2 < 0
  return area2 <= 0 ? pts.map((p) => [Number(p[0]), Number(p[1])]) : [...pts].reverse().map((p) => [Number(p[0]), Number(p[1])]);
}

function compassFromOutwardNormal(nx, ny) {
  // 屏幕坐标 Y 向下：ny < 0 为北(N), ny > 0 为南(S), nx > 0 为东(E), nx < 0 为西(W)
  if (Math.abs(ny) >= Math.abs(nx)) return ny < 0 ? 'N' : 'S';
  return nx > 0 ? 'E' : 'W';
}

const DIR_CN = { N: '北', S: '南', E: '东', W: '西' };

export function computeRefIndex(center, cols = 6, rows = 6) {
  if (!center) return '-';
  const c = Math.max(0, Math.min(cols - 1, Math.floor(center[0] * cols)));
  const r = Math.max(0, Math.min(rows - 1, Math.floor(center[1] * rows)));
  return `${String.fromCharCode(65 + c)}${r + 1}`;
}

/**
 * 核心创新：按每个区块的真实几何与空间特征，自适应生成不固定数量/形状的子网格！
 * 支持：
 *   - rect_building 的长边自动分段（longEdgeSplits: { S: 3 } 或 edgeMeters > 60m）
 *   - l_u_irregular 按真实多边形边数自动切出每一段立面 + 内凹转角子格
 *   - courtyard_ring 外圈 + 内院双环子格
 *   - curved_landmark 4/6/8 方位观察扇环 + 标志壳体 + 屋顶
 *   - linear_corridor 沿线分段走廊 + 跨河桥/路口节点
 *   - open_park_water 功能子片区或 5 维开放空间子项 + 可选小亭本体
 *   - 三档可见度 visibilityMap: { 'body:N': 'hidden', 'body:S': 'primary', ... }
 *   - customSubZones 自由扩展/覆盖逃生舱
 */
export function buildAdaptiveBlockSubZones(zoneSpec, archetypeId, geom) {
  const visMap = (typeof zoneSpec === 'object' && zoneSpec.visibilityMap) ? zoneSpec.visibilityMap : {};
  const longSplits = (typeof zoneSpec === 'object' && zoneSpec.longEdgeSplits) ? zoneSpec.longEdgeSplits : {};
  const edgeMeters = (typeof zoneSpec === 'object' && zoneSpec.edgeMeters) ? zoneSpec.edgeMeters : {};
  const defaultPrimaryDirs = new Set((typeof zoneSpec === 'object' && Array.isArray(zoneSpec.primarySides)) ? zoneSpec.primarySides : ['S']);
  const defaultHiddenDirs = new Set((typeof zoneSpec === 'object' && Array.isArray(zoneSpec.hiddenSides)) ? zoneSpec.hiddenSides : []);

  const resolveVis = (id, dir) => {
    if (visMap[id]) return visMap[id];
    if (dir && defaultHiddenDirs.has(dir)) return 'hidden';
    if (dir && defaultPrimaryDirs.has(dir)) return 'primary';
    return 'normal';
  };

  const makeSub = ({ id, label, short, layer, kind, dir = 'TOP', baseWeight = 1.0, hint = '', edgeIndex = null, segIndex = 0, segCount = 1, sectorIndex = null, sectorCount = null, subPolygon = null }) => {
    const visibility = resolveVis(id, dir);
    const visMul = VISIBILITY_WEIGHTS[visibility] ?? 1.0;
    return {
      id,
      label,
      short,
      layer,
      kind,
      dir,
      visibility,
      weight: baseWeight * visMul,
      hint,
      edgeIndex,
      segIndex,
      segCount,
      sectorIndex,
      sectorCount,
      subPolygon,
    };
  };

  const body = [];
  const surroundings = [];

  // 如果区块提供了完全自定义子网格（逃生舱 override），直接采用
  if (typeof zoneSpec === 'object' && Array.isArray(zoneSpec.customSubZones) && zoneSpec.replaceSubZones) {
    for (const c of zoneSpec.customSubZones) {
      const item = makeSub({
        id: c.id,
        label: c.label || c.id,
        short: c.short || c.label || c.id,
        layer: c.layer === 'body' ? 'body' : 'surroundings',
        kind: c.kind || (c.layer === 'body' ? 'facade' : 'env_side'),
        dir: c.dir || 'TOP',
        baseWeight: Number(c.weight || 1.0),
        hint: c.hint || `补齐 ${c.label || c.id} 清晰实拍`,
        edgeIndex: c.edgeIndex ?? null,
        subPolygon: c.polygon || null,
      });
      if (item.layer === 'body') body.push(item);
      else surroundings.push(item);
    }
    return { body, surroundings };
  }

  if (archetypeId === 'rect_building') {
    const faces = [
      { dir: 'N', edgeIndex: 0 },
      { dir: 'E', edgeIndex: 1 },
      { dir: 'S', edgeIndex: 2 },
      { dir: 'W', edgeIndex: 3 },
    ];
    for (const f of faces) {
      // 长边加密：显式指定段数，或提供边长 > 60m 自动按每 50m 一段切分（最多 3 段）
      let splits = Number(longSplits[f.dir] || 0);
      if (!splits && Number(edgeMeters[f.dir] || 0) > 60) {
        splits = Math.min(3, Math.ceil(Number(edgeMeters[f.dir]) / 50));
      }
      splits = Math.max(1, Math.min(4, splits || 1));

      if (splits === 1) {
        body.push(makeSub({
          id: `body:${f.dir}`,
          label: `${DIR_CN[f.dir]}立面`,
          short: DIR_CN[f.dir],
          layer: 'body',
          kind: 'facade',
          dir: f.dir,
          edgeIndex: f.edgeIndex,
          hint: `${DIR_CN[f.dir]}立面正视照或相邻转角双面照`,
        }));
        surroundings.push(makeSub({
          id: `env:${f.dir}`,
          label: `${DIR_CN[f.dir]}侧道路与绿化`,
          short: `${DIR_CN[f.dir]}周`,
          layer: 'surroundings',
          kind: 'env_side',
          dir: f.dir,
          edgeIndex: f.edgeIndex,
          hint: `带建筑锚点的${DIR_CN[f.dir]}侧道路材质与绿地包边照`,
        }));
      } else {
        const segNames = splits === 2 ? ['前段', '后段'] : ['左段', '中段', '右段'];
        for (let s = 0; s < splits; s++) {
          const sn = segNames[s] || `${s + 1}段`;
          body.push(makeSub({
            id: `body:${f.dir}_${s + 1}`,
            label: `${DIR_CN[f.dir]}立面(${sn})`,
            short: `${DIR_CN[f.dir]}${s + 1}`,
            layer: 'body',
            kind: 'facade',
            dir: f.dir,
            edgeIndex: f.edgeIndex,
            segIndex: s,
            segCount: splits,
            hint: `超长${DIR_CN[f.dir]}立面·${sn}近景正拍（防单一角拍漏看局部）`,
          }));
          surroundings.push(makeSub({
            id: `env:${f.dir}_${s + 1}`,
            label: `${DIR_CN[f.dir]}侧周边(${sn})`,
            short: `${DIR_CN[f.dir]}周${s + 1}`,
            layer: 'surroundings',
            kind: 'env_side',
            dir: f.dir,
            edgeIndex: f.edgeIndex,
            segIndex: s,
            segCount: splits,
            hint: `${DIR_CN[f.dir]}侧${sn}周边道路与绿地包边照`,
          }));
        }
      }
    }
    body.push(makeSub({ id: 'body:roof', label: '屋顶构造', short: '顶', layer: 'body', kind: 'roof', dir: 'TOP', baseWeight: 0.8, hint: '航拍/鸟瞰锁定真实屋面、天窗与女儿墙' }));
  } else if (archetypeId === 'l_u_irregular') {
    if (geom && geom.kind === 'polygon' && geom.points.length >= 5) {
      // 按真实多边形边数动态切分每一条外立面与对应周边！
      const pts = geom.points;
      const dirCount = { N: 0, S: 0, E: 0, W: 0 };
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 0.008) continue;
        // 顺时针多边形（Y 向下），外法向 = (dy, -dx)
        const dir = compassFromOutwardNormal(dy, -dx);
        dirCount[dir]++;
        const suffix = dirCount[dir] > 1 ? `_${dirCount[dir]}` : '';
        const cnSuffix = dirCount[dir] > 1 ? `${dirCount[dir]}` : '';
        body.push(makeSub({
          id: `body:${dir}${suffix}`,
          label: `${DIR_CN[dir]}向翼面${cnSuffix}`,
          short: `${DIR_CN[dir]}${cnSuffix}`,
          layer: 'body',
          kind: 'facade',
          dir,
          edgeIndex: i,
          hint: `折线建筑第 ${i + 1} 边（${DIR_CN[dir]}向）立面照`,
        }));
        surroundings.push(makeSub({
          id: `env:${dir}${suffix}`,
          label: `${DIR_CN[dir]}向翼侧周边${cnSuffix}`,
          short: `${DIR_CN[dir]}周${cnSuffix}`,
          layer: 'surroundings',
          kind: 'env_side',
          dir,
          edgeIndex: i,
          hint: `折线建筑第 ${i + 1} 边外侧道路与绿化包边照`,
        }));
      }
    } else {
      for (const [dir, ei] of [['N', 0], ['E', 1], ['S', 2], ['W', 3]]) {
        body.push(makeSub({ id: `body:${dir}`, label: `${DIR_CN[dir]}翼外立面`, short: DIR_CN[dir], layer: 'body', kind: 'facade', dir, edgeIndex: ei, hint: `${DIR_CN[dir]}翼立面或转角全景照` }));
        surroundings.push(makeSub({ id: `env:${dir}`, label: `${DIR_CN[dir]}翼周边`, short: `${DIR_CN[dir]}周`, layer: 'surroundings', kind: 'env_side', dir, edgeIndex: ei, hint: `${DIR_CN[dir]}翼周边路绿照` }));
      }
    }
    body.push(makeSub({ id: 'body:recess', label: '内凹转折/连廊节点', short: '内凹', layer: 'body', kind: 'inner_facade', dir: 'IN', baseWeight: 1.2, hint: 'L/U形内凹阴角、连桥或架空转折近照' }));
    body.push(makeSub({ id: 'body:roof', label: '多翼错层屋面', short: '顶', layer: 'body', kind: 'roof', dir: 'TOP', baseWeight: 0.8, hint: '航拍确认多翼高低错层与连廊屋顶' }));
    surroundings.push(makeSub({ id: 'env:recess', label: '内凹庭院与铺装', short: '凹庭', layer: 'surroundings', kind: 'inner_env', dir: 'IN', baseWeight: 1.2, hint: '内凹广场铺装、台阶与景观小品照' }));
  } else if (archetypeId === 'courtyard_ring') {
    const sectors = Math.max(4, Math.min(8, Number((typeof zoneSpec === 'object' && zoneSpec.sectorCount) || 4)));
    const dirs4 = ['N', 'E', 'S', 'W'];
    for (let i = 0; i < sectors; i++) {
      const dir = sectors === 4 ? dirs4[i] : `${Math.round((i * 360) / sectors)}°`;
      const idDir = sectors === 4 ? dirs4[i] : `sec_${i}`;
      const cn = sectors === 4 ? `${DIR_CN[dir]}外立面` : `${dir}外环立面`;
      const sh = sectors === 4 ? DIR_CN[dir] : dir;
      body.push(makeSub({
        id: `body:${idDir}`,
        label: cn,
        short: sh,
        layer: 'body',
        kind: 'facade',
        dir: sectors === 4 ? dir : 'N',
        edgeIndex: sectors === 4 ? i : null,
        sectorIndex: i,
        sectorCount: sectors,
        hint: `${cn}正视或转角照`,
      }));
      surroundings.push(makeSub({
        id: `env:${idDir}`,
        label: `${sh}侧外圈周边`,
        short: `${sh}周`,
        layer: 'surroundings',
        kind: 'env_side',
        dir: sectors === 4 ? dir : 'N',
        edgeIndex: sectors === 4 ? i : null,
        sectorIndex: i,
        sectorCount: sectors,
        hint: `${sh}侧外圈道路与绿地包边照`,
      }));
    }
    body.push(makeSub({ id: 'body:courtyard', label: '内院/环廊立面', short: '内院', layer: 'body', kind: 'inner_facade', dir: 'IN', baseWeight: 1.3, hint: '内院拱廊/中庭仰拍与柱廊细节照' }));
    body.push(makeSub({ id: 'body:roof', label: '屋顶与环廊顶', short: '顶', layer: 'body', kind: 'roof', dir: 'TOP', baseWeight: 0.9, hint: '航拍锁定内院天井与环廊屋面' }));
    surroundings.push(makeSub({ id: 'env:courtyard', label: '内院铺装与绿化', short: '院景', layer: 'surroundings', kind: 'inner_env', dir: 'IN', baseWeight: 1.3, hint: '内院草坪包边、铺装拼花与雕塑小品照' }));
  } else if (archetypeId === 'curved_landmark') {
    const sectors = Math.max(4, Math.min(8, Number((typeof zoneSpec === 'object' && zoneSpec.sectorCount) || 4)));
    const dirs4 = ['N', 'E', 'S', 'W'];
    for (let i = 0; i < sectors; i++) {
      const deg = Math.round((i * 360) / sectors);
      const idDir = sectors === 4 ? dirs4[i] : `deg${deg}`;
      const labelDir = sectors === 4 ? `${deg}°${DIR_CN[dirs4[i]]}扇区` : `${deg}°方位扇区`;
      const shortDir = sectors === 4 ? DIR_CN[dirs4[i]] : `${deg}°`;
      body.push(makeSub({
        id: `body:${idDir}`,
        label: `${labelDir}立面`,
        short: shortDir,
        layer: 'body',
        kind: 'facade',
        dir: sectors === 4 ? dirs4[i] : 'N',
        sectorIndex: i,
        sectorCount: sectors,
        hint: `${labelDir}曲面轮廓全景照`,
      }));
      surroundings.push(makeSub({
        id: `env:${idDir}`,
        label: `${labelDir}周边`,
        short: `${shortDir}周`,
        layer: 'surroundings',
        kind: 'env_side',
        dir: sectors === 4 ? dirs4[i] : 'N',
        sectorIndex: i,
        sectorCount: sectors,
        hint: `${labelDir}周边广场、道路与绿地包边照`,
      }));
    }
    body.push(makeSub({ id: 'body:shell', label: '个性壳体/主入口造型', short: '壳体', layer: 'body', kind: 'detail', dir: 'IN', baseWeight: 1.3, hint: '折纸表皮/大悬挑/入口雨棚近景特写' }));
    body.push(makeSub({ id: 'body:roof', label: '地标曲率屋面', short: '顶', layer: 'body', kind: 'roof', dir: 'TOP', baseWeight: 1.0, hint: '多角度无人机航拍锁定屋面曲率与高低差' }));
  } else if (archetypeId === 'campus_gate') {
    body.push(makeSub({ id: 'body:S', label: '门外正立面', short: '门外', layer: 'body', kind: 'facade', dir: 'S', baseWeight: 1.3, edgeIndex: 2, hint: '校门外侧正视全景照' }));
    body.push(makeSub({ id: 'body:N', label: '门内背立面', short: '门内', layer: 'body', kind: 'facade', dir: 'N', baseWeight: 1.0, edgeIndex: 0, hint: '入校后回望校门内侧照' }));
    body.push(makeSub({ id: 'body:detail', label: '门楼/岗亭/闸机细部', short: '细部', layer: 'body', kind: 'detail', dir: 'IN', baseWeight: 1.1, hint: '门楼造型、岗亭、道闸与中性牌坊结构近照' }));
    surroundings.push(makeSub({ id: 'env:S', label: '门前市政路与阻车桩', short: '门前', layer: 'surroundings', kind: 'env_side', dir: 'S', baseWeight: 1.3, edgeIndex: 2, hint: '门前道路材质、斑马线、石球/阻车桩照' }));
    surroundings.push(makeSub({ id: 'env:N', label: '门内迎宾轴线广场', short: '门内', layer: 'surroundings', kind: 'env_side', dir: 'N', baseWeight: 1.1, edgeIndex: 0, hint: '进门广场铺装、绿化轴线与导视牌照' }));
    surroundings.push(makeSub({ id: 'env:E', label: '两侧围墙与绿化包边', short: '两侧', layer: 'surroundings', kind: 'env_side', dir: 'E', baseWeight: 0.9, edgeIndex: 1, hint: '校门左右翼围墙、绿地包边与辅道衔接照' }));
  } else if (archetypeId === 'linear_corridor') {
    const segLabels = (typeof zoneSpec === 'object' && Array.isArray(zoneSpec.segmentLabels) && zoneSpec.segmentLabels.length)
      ? zoneSpec.segmentLabels
      : ['起始段', '中段', '末端'];
    for (let i = 0; i < segLabels.length; i++) {
      surroundings.push(makeSub({
        id: `env:seg_${i + 1}`,
        label: `${segLabels[i]}(岸线/路面/绿化)`,
        short: segLabels[i].slice(0, 4),
        layer: 'surroundings',
        kind: 'env_water',
        dir: 'TOP',
        segIndex: i,
        segCount: segLabels.length,
        hint: `沿线「${segLabels[i]}」驳岸/路面材质与两侧绿地包边照`,
      }));
    }
    const nodes = (typeof zoneSpec === 'object' && Array.isArray(zoneSpec.nodes)) ? zoneSpec.nodes : [];
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const name = typeof nd === 'string' ? nd : nd.label;
      surroundings.push(makeSub({
        id: `env:node_${i + 1}`,
        label: `关键节点:${name}`,
        short: name.slice(0, 4),
        layer: 'surroundings',
        kind: 'env_water',
        dir: 'IN',
        baseWeight: 1.2,
        hint: `跨水桥梁/跌水/关键路口「${name}」近景结构照`,
      }));
    }
    surroundings.push(makeSub({ id: 'env:contour', label: '全线自然弧度轮廓', short: '轮廓', layer: 'surroundings', kind: 'env_contour', dir: 'TOP', baseWeight: 1.1, hint: '高清卫星图+航拍锁定 360° 弯曲走向' }));
  } else {
    // open_park_water（面状开放空间：支持功能子片区或标准 5 维环境）
    if (typeof zoneSpec === 'object' && zoneSpec.hasPavilion) {
      body.push(makeSub({ id: 'body:detail', label: '园区亭廊/驿站小建筑', short: '亭廊', layer: 'body', kind: 'detail', dir: 'IN', baseWeight: 0.8, hint: '园内亭台、亲水廊架或驿站实拍' }));
    }
    const funcSubs = (typeof zoneSpec === 'object' && Array.isArray(zoneSpec.functionalSubZones)) ? zoneSpec.functionalSubZones : null;
    if (funcSubs && funcSubs.length) {
      for (let i = 0; i < funcSubs.length; i++) {
        const fs = funcSubs[i];
        surroundings.push(makeSub({
          id: fs.id || `env:area_${i + 1}`,
          label: fs.label || `功能子区${i + 1}`,
          short: (fs.short || fs.label || `区${i + 1}`).slice(0, 4),
          layer: 'surroundings',
          kind: fs.kind || 'env_green',
          dir: 'TOP',
          baseWeight: Number(fs.weight || 1.0),
          hint: fs.hint || `功能片区「${fs.label}」铺装/驳岸/绿地包边与小品照`,
          subPolygon: fs.polygon || null,
        }));
      }
      surroundings.push(makeSub({ id: 'env:contour', label: '全园总平面轮廓', short: '轮廓', layer: 'surroundings', kind: 'env_contour', dir: 'TOP', baseWeight: 1.1, hint: '高清卫星图+航拍锁定不规则绿地与水岸曲线' }));
    } else {
      surroundings.push(makeSub({ id: 'env:contour', label: '总平面自然轮廓', short: '轮廓', layer: 'surroundings', kind: 'env_contour', dir: 'TOP', baseWeight: 1.2, hint: '高清卫星图+航拍锁定弯曲岸线与非规整绿地' }));
      surroundings.push(makeSub({ id: 'env:water_bank', label: '驳岸/跌水/桥梁', short: '水桥', layer: 'surroundings', kind: 'env_water', dir: 'W', baseWeight: 1.1, hint: '水体驳岸材质、阶梯跌水与跨水桥梁照' }));
      surroundings.push(makeSub({ id: 'env:road_paving', label: '园路走向与铺装材质', short: '路铺', layer: 'surroundings', kind: 'env_road', dir: 'S', baseWeight: 1.0, hint: '步道曲线、地砖/沥青材质与道牙细节照' }));
      surroundings.push(makeSub({ id: 'env:greenery_edge', label: '绿地包边与植栽层次', short: '绿边', layer: 'surroundings', kind: 'env_green', dir: 'N', baseWeight: 1.0, hint: '草坪微起伏、4类包边样式与乔灌层次照' }));
      surroundings.push(makeSub({ id: 'env:props', label: '景观小品/灯柱/长椅', short: '街具', layer: 'surroundings', kind: 'env_props', dir: 'E', baseWeight: 0.8, hint: '护栏、灯具、长椅、指示牌与雕塑照' }));
    }
  }

  // 自定义逃生舱追加项（不覆盖模板，只追加个性特殊子网格）
  if (typeof zoneSpec === 'object' && Array.isArray(zoneSpec.customSubZones) && !zoneSpec.replaceSubZones) {
    for (const c of zoneSpec.customSubZones) {
      const item = makeSub({
        id: c.id,
        label: c.label || c.id,
        short: c.short || c.label || c.id,
        layer: c.layer === 'body' ? 'body' : 'surroundings',
        kind: c.kind || (c.layer === 'body' ? 'detail' : 'env_props'),
        dir: c.dir || 'IN',
        baseWeight: Number(c.weight || 1.0),
        hint: c.hint || `补齐 ${c.label || c.id} 清晰实拍`,
        subPolygon: c.polygon || null,
      });
      if (item.layer === 'body') body.push(item);
      else surroundings.push(item);
    }
  }

  return { body, surroundings };
}

/**
 * 从路径、文件名、备注与已有标签中自动推导方向性子区块
 */
export function inferSubZonesFromText(text = '', tags = [], type = 'photo') {
  const s = String(text || '');
  const tagSet = new Set(tags || []);
  const out = new Set();

  const hasBody = [...tagSet].some((t) => t.startsWith('body:')) || type === 'photo' || type === 'video';
  const hasEnv = [...tagSet].some((t) => t.startsWith('env:')) || type === 'video';

  if (/东北角|东北转角|东北双面|northeast|\bne\b/i.test(s)) out.add('corner:NE');
  if (/西北角|西北转角|西北双面|northwest|\bnw\b/i.test(s)) out.add('corner:NW');
  if (/东南角|东南转角|东南双面|southeast|\bse\b/i.test(s)) out.add('corner:SE');
  if (/西南角|西南转角|西南双面|southwest|\bsw\b/i.test(s)) out.add('corner:SW');

  const dirs = [];
  if (/北立面|北面|北侧|北门|朝北|向北|north[_-]?side|north[_-]?face/i.test(s)) dirs.push('N');
  if (/南立面|南面|南侧|南门|正门|正立面|正面|朝南|向南|south[_-]?side|south[_-]?face|main[_-]?front/i.test(s)) dirs.push('S');
  if (/东立面|东面|东侧|东门|朝东|向东|east[_-]?side|east[_-]?face/i.test(s)) dirs.push('E');
  if (/西立面|西面|西侧|西门|朝西|向西|west[_-]?side|west[_-]?face/i.test(s)) dirs.push('W');

  for (const d of dirs) {
    if (hasBody) out.add(`body:${d}`);
    if (hasEnv) out.add(`env:${d}`);
  }

  if (/内院|中庭|天井|拱廊|圆廊|回廊|courtyard|atrium|cloister/i.test(s)) {
    out.add('body:courtyard');
    if (hasEnv || /草|铺装|广场|树|园/i.test(s)) out.add('env:courtyard');
  }
  if (/内凹|凹口|连廊|连桥|天桥|转折|recess|bridge_link/i.test(s)) {
    out.add('body:recess');
    if (hasEnv) out.add('env:recess');
  }
  if (/壳体|折纸|曲面|挑檐|雨棚|门厅|入口|大门|台阶|造型|shell|canopy|entry|gate/i.test(s) || tagSet.has('body:key_detail')) {
    out.add('body:shell');
    out.add('body:detail');
  }
  if (type === 'aerial' || tagSet.has('body:roof_structure') || /航拍|无人机|鸟瞰|俯拍|屋顶|天窗/i.test(s)) {
    out.add('body:roof');
    out.add('env:contour');
  }
  if (type === 'satellite' || type === 'design_plan') out.add('env:contour');
  if (tagSet.has('env:water_bank')) out.add('env:water_bank');
  if (tagSet.has('env:road_material_struct') || tagSet.has('env:road_layout')) out.add('env:road_paving');
  if (tagSet.has('env:greenery_edging')) out.add('env:greenery_edge');
  if (tagSet.has('env:landscape_props')) out.add('env:props');

  return [...out].sort();
}

export function classifyAssetHeuristics(relPath, meta = {}) {
  const norm = String(relPath || '').replace(/\\/g, '/');
  const lower = norm.toLowerCase();
  const ext = (meta.ext || '').toLowerCase();
  const isVideo = VIDEO_EXTS.has(ext);
  const w = Number(meta.width || 0);
  const h = Number(meta.height || 0);
  const maxDim = Math.max(w, h);
  const minDim = Math.min(w, h);

  let status = 'auto_tagged';
  if (/(^|\/)(_?excluded[^/]*|[^/]*(错图|非本校|wrong[_-]?campus|wrong[_-]?site|junk|废图)[^/]*)(\/|$)/i.test(norm)) {
    status = /wrong|错图|非本校/i.test(norm) ? 'excluded_wrong_site' : 'excluded_junk';
  } else if (/qrcode|二维码|广告|poster_ad|banner_ad|weixin_qr/i.test(lower)) {
    status = 'excluded_junk';
  } else if (!isVideo && maxDim > 0 && maxDim < 500) {
    status = 'low_res';
  }

  let type = isVideo ? 'video' : 'photo';
  if (/消防|疏散|登高面|fire[_-]?plan|evac|escape[_-]?map/i.test(norm)) type = 'fire_plan';
  else if (/卫星|正射|google[_-]?map|google[_-]?earth|satellite|ortho|z1[789]|z20|高德卫星|天地图/i.test(norm)) type = 'satellite';
  else if (/总平面|平面图|导览图|导视地图|总图|masterplan|site[_-]?plan|campus[_-]?map|floor[_-]?plan|minimap|矢量图/i.test(norm)) type = 'design_plan';
  else if (/航拍|无人机|鸟瞰|俯拍|高空|drone|aerial|uav|bird[_-]?eye|topdown|pano[_-]?air/i.test(norm)) type = 'aerial';
  else if (isVideo) type = 'video';

  const tags = new Set();
  if (type === 'satellite') {
    tags.add('macro:satellite'); tags.add('env:road_layout'); tags.add('env:greenery_edging');
  } else if (type === 'design_plan') {
    tags.add('macro:design_plan'); tags.add('env:road_layout');
  } else if (type === 'fire_plan') {
    tags.add('macro:fire_plan'); tags.add('body:interior_layout'); tags.add('env:road_layout');
  } else if (type === 'aerial') {
    tags.add('macro:aerial_overview'); tags.add('body:roof_structure');
    if (/多角度|环绕|360|video|mp4|mov/i.test(lower) || isVideo) tags.add('macro:aerial_multi');
    tags.add('env:road_layout'); tags.add('env:greenery_edging');
  } else if (type === 'video') {
    tags.add('body:corner_2face'); tags.add('env:road_layout'); tags.add('env:road_material_struct');
  }

  if (/转角|对角|双面|全景|拐角|corner|oblique|pano|45deg|全景照/i.test(norm)) tags.add('body:corner_2face');
  if (/正面|正立面|立面|南立面|北立面|东立面|西立面|front|facade|elevation/i.test(norm)) tags.add('body:front_elevation');
  if (/入口|大门|门厅|台阶|平台|雨棚|柱廊|天窗|连桥|造型|detail|entry|gate|stair|terrace|plaza|arch|dome|atrium|庭院|天井/i.test(norm)) tags.add('body:key_detail');
  if (/屋顶|屋面|女儿墙|机房|光伏|roof|skylight/i.test(norm)) tags.add('body:roof_structure');
  if (/室内|大厅|走廊|楼层|interior|floor|lobby/i.test(norm)) tags.add('body:interior_layout');
  if (/道路|马路|路口|车道|人行道|斑马线|转弯|road|street|avenue|crosswalk|intersection|sidewalk/i.test(norm)) {
    tags.add('env:road_layout'); tags.add('env:road_material_struct');
  }
  if (/阻车桩|道牙|路缘|材质|铺装|地砖|透水砖|沥青|bollard|curb|paving|asphalt|brick/i.test(norm)) {
    tags.add('env:road_material_struct'); tags.add('env:landscape_props');
  }
  if (/绿化|绿地|草坪|公园|花园|树|灌木|包边|garden|lawn|park|green|tree|hedge/i.test(norm)) tags.add('env:greenery_edging');
  if (/水系|运河|河|湖|湿地|跌水|驳岸|栈道|桥|bridge|river|canal|lake|pond|wetland|waterfront/i.test(norm)) tags.add('env:water_bank');
  if (/广场|长椅|路灯|道旗|灯柱|廊亭|雕塑|标牌|围墙|单车|bench|lamp|pergola|plaza|sign|fence/i.test(norm)) tags.add('env:landscape_props');
  if (type === 'photo' && tags.size === 0) tags.add('body:front_elevation');

  const zones = inferZonesFromPath(norm, type);
  const tagArr = [...tags].sort();
  const subzones = inferSubZonesFromText(norm, tagArr, type);

  const minPx = ASSET_TYPES[type]?.minUsefulPx || 640;
  if (status === 'auto_tagged' && !isVideo && maxDim > 0 && (maxDim < minPx || minDim < 320)) status = 'low_res';

  return { type, status, zones, tags: tagArr, subzones };
}

function inferZonesFromPath(normPath, type) {
  const parts = normPath.split('/').filter(Boolean);
  const fileName = parts[parts.length - 1] || '';
  const stem = fileName.replace(/\.[^.]+$/, '');

  if (type === 'satellite' || type === 'design_plan') {
    if (!/局部|单体|某楼|detail|zone|building/i.test(normPath)) return ['_GLOBAL_MACRO'];
  }
  if (type === 'aerial' && /全景|全校|鸟瞰|overview|full|campus/i.test(normPath)) return ['_GLOBAL_MACRO'];

  const genericDirRe = /^(inbox|raw|raw_assets|photos|videos|images|pics|00_macro|01_building_body|02_surroundings|02_建筑单体|_excluded|excluded|_excluded_wrong_campus|待核实|_待核实|未分类|downloads)$/i;
  for (let i = parts.length - 2; i >= 0; i--) {
    const seg = parts[i].trim();
    if (!seg || genericDirRe.test(seg)) continue;
    const cleaned = seg.replace(/^\d+[_-\s]+/, '').trim();
    if (cleaned.length >= 2) return [cleaned];
  }

  const knownPatterns = [
    ['正门与主广场', /正门|南门|大门|主门|校门|main[_-]?gate|south[_-]?gate/i],
    ['西门与西区入口', /西门|west[_-]?gate/i],
    ['东门与东区入口', /东门|east[_-]?gate/i],
    ['北门与北区入口', /北门|north[_-]?gate/i],
    ['图书馆', /图书馆|library/i],
    ['报告厅与礼堂', /报告厅|礼堂|剧场|音乐厅|auditorium|theater|hall/i],
    ['圆形拱廊与核心内院', /圆廊|拱廊|内院|中庭|cloister|arcade|courtyard/i],
    ['教学楼组团', /教学楼|主楼|教[1-9一二三四五]|teaching|main[_-]?bldg|academic/i],
    ['实验科研楼组团', /实验|科研|风洞|工训|lab|research|(?:^|[\s_-])[rlt][1-6](?:$|[\s_.-])/i],
    ['学生公寓与宿舍', /公寓|宿舍|dorm|apartment|(?:^|[\s_-])[da][1-9](?:$|[\s_.-])/i],
    ['食堂与生活服务', /食堂|餐厅|咖啡|超市|快递|校医院|canteen|dining|clinic/i],
    ['体育场馆与球场', /体育馆|体育场|操场|足球|篮球|游泳|gym|stadium|sport|(?:^|[\s_-])s[1-8](?:$|[\s_.-])/i],
    ['中心水系与湿地公园', /湿地|印象园|涟漪园|中心湖|绿园|公园|河|桥|滨水|水岸|lake|wetland|park|river|canal|bridge/i],
  ];
  for (const [zoneLabel, re] of knownPatterns) {
    if (re.test(stem)) return [zoneLabel];
  }
  return ['_UNASSIGNED'];
}

/**
 * 一图双轨强制分打标准化：将单张/单帧素材拆分为独立的「建筑本体提取卡 bodyTrack」与「周边道路/景观提取卡 envTrack」
 * 目的：当同一张照片、无人机航拍或视频帧同时包含建筑与周边景观/道路时，严防 AI 只顾建楼而忽视前景/周边道路材质、绿地包边与街具！
 */
export function syncAssetDualTracks(asset) {
  const macroTags = (asset.tags || []).filter((t) => t.startsWith('macro:'));
  const prevBody = asset.bodyTrack || {};
  const prevEnv = asset.envTrack || {};

  const bodyTags = [...new Set([
    ...(prevBody.tags || []),
    ...(asset.tags || []).filter((t) => t.startsWith('body:')),
  ])].sort();
  const envTags = [...new Set([
    ...(prevEnv.tags || []),
    ...(asset.tags || []).filter((t) => t.startsWith('env:')),
  ])].sort();

  const bodySubzones = [...new Set([
    ...(prevBody.subzones || []),
    ...(asset.subzones || []).filter((s) => s.startsWith('body:') || s.startsWith('corner:')),
  ])].sort();
  const envSubzones = [...new Set([
    ...(prevEnv.subzones || []),
    ...(asset.subzones || []).filter((s) => s.startsWith('env:')),
  ])].sort();

  const bodyPresent = bodyTags.length > 0 || bodySubzones.length > 0 || !!prevBody.note || !!prevBody.materialCue;
  const envPresent = envTags.length > 0 || envSubzones.length > 0 || !!prevEnv.roadDetail || !!prevEnv.greeneryDetail || !!prevEnv.propsDetail || !!prevEnv.note;

  asset.bodyTrack = {
    present: bodyPresent,
    tags: bodyTags,
    subzones: bodySubzones,
    geometryForm: prevBody.geometryForm || '',
    materialCue: prevBody.materialCue || '',
    note: prevBody.note || '',
  };
  asset.envTrack = {
    present: envPresent,
    absentExplicit: !!prevEnv.absentExplicit,
    tags: envTags,
    subzones: envSubzones,
    roadDetail: prevEnv.roadDetail || '',
    greeneryDetail: prevEnv.greeneryDetail || '',
    propsDetail: prevEnv.propsDetail || '',
    note: prevEnv.note || '',
  };

  // 回合并集到顶层 tags / subzones，保持全链路无缝兼容
  asset.tags = [...new Set([...macroTags, ...bodyTags, ...envTags])].sort();
  asset.subzones = [...new Set([...bodySubzones, ...envSubzones])].sort();
  return asset;
}

export function evaluateAssetValue(asset) {
  syncAssetDualTracks(asset);
  const spec = ASSET_TYPES[asset.type] || ASSET_TYPES.photo;
  const tags = new Set(asset.tags || []);
  const w = Number(asset.width || 0);
  const h = Number(asset.height || 0);
  const maxDim = Math.max(w, h);

  if (asset.status === 'excluded_wrong_site' || asset.status === 'excluded_junk') {
    return {
      usableScore: 0,
      dualTrackMode: 'excluded',
      envNeglectWarn: false,
      bodyExtract: '-',
      envExtract: '-',
      valueSummary: asset.status === 'excluded_wrong_site' ? '非目标园区错图（已隔离防误导）' : '非建模杂图/废图（已隔离）',
      workflowRoute: '已移入 _excluded/，不参与任何建模步骤',
      riskNote: asset.note || '严禁引入建模参考',
    };
  }
  if (asset.status === 'duplicate') {
    return {
      usableScore: 0,
      dualTrackMode: 'duplicate',
      envNeglectWarn: false,
      bodyExtract: '-',
      envExtract: '-',
      valueSummary: `与 ${asset.duplicateOf || '已有素材'} 完全重复（SHA-256 一致）`,
      workflowRoute: '跳过重复读图，直接复用主文件',
      riskNote: '冗余重复副本',
    };
  }

  let score = 70;
  if (asset.status === 'verified') score += 15;
  if (asset.status === 'low_res') score -= 35;
  if (asset.status === 'conflict') score -= 10;
  if (maxDim >= spec.idealPx) score += 10;
  else if (maxDim > 0 && maxDim < spec.minUsefulPx) score -= 20;

  const hasBody = !!asset.bodyTrack?.present;
  const hasEnv = !!asset.envTrack?.present;
  if (hasBody && hasEnv) score += 10; // 一图双轨（建筑+周边道路景观分别打标）高价值复合素材！
  score = Math.max(5, Math.min(100, score));

  const bodyBits = [];
  if (asset.bodyTrack.geometryForm) bodyBits.push(`形体:${asset.bodyTrack.geometryForm}`);
  if (asset.bodyTrack.materialCue) bodyBits.push(`材质:${asset.bodyTrack.materialCue}`);
  if (asset.bodyTrack.subzones.length) bodyBits.push(`方位:${asset.bodyTrack.subzones.join('/')}`);
  if (asset.bodyTrack.note) bodyBits.push(asset.bodyTrack.note);

  const envBits = [];
  if (asset.envTrack.roadDetail) envBits.push(`道路:${asset.envTrack.roadDetail}`);
  if (asset.envTrack.greeneryDetail) envBits.push(`绿化:${asset.envTrack.greeneryDetail}`);
  if (asset.envTrack.propsDetail) envBits.push(`街具:${asset.envTrack.propsDetail}`);
  if (asset.envTrack.subzones.length) envBits.push(`方位:${asset.envTrack.subzones.join('/')}`);
  if (asset.envTrack.note) envBits.push(asset.envTrack.note);

  // 防“忽视周边道路与景观”硬预警：照片/航拍/视频仅标了建筑却未提取周边道路/景观，且未显式声明 --env-absent！
  const isVisualMedia = asset.type === 'photo' || asset.type === 'video' || asset.type === 'aerial';
  const envNeglectWarn = isVisualMedia && hasBody && !hasEnv && !asset.envTrack.absentExplicit;

  const valueBits = [];
  if (asset.type === 'satellite') valueBits.push('锁定 1:1 绝对米制平面坐标、道路弧度、弯曲水系与非规整绿地边界');
  else if (asset.type === 'design_plan') valueBits.push('提供分区楼栋命名、校门/广场名与树下园路拓扑');
  else if (asset.type === 'fire_plan') valueBits.push('精确锁定建筑平面凹口、全部出入口门洞、楼梯间/室内分区与消防环路');
  else if (asset.type === 'aerial') valueBits.push('核实真实屋顶造型、层数高差、内院天井与全局比例');
  else if (asset.type === 'video') valueBits.push('连续动线实拍：抽帧后可同时校核转角体量、台阶踏步与周边道路绿地衔接');

  if (tags.has('body:corner_2face')) valueBits.push('锁死相邻双立面转角收口与长宽高比例');
  if (tags.has('body:front_elevation')) valueBits.push('精确计数层数、开窗列数、窗墙比与外立面材质配色');
  if (tags.has('body:key_detail')) valueBits.push('1:1 还原入口门厅/台阶/平台/个性造型节点');
  if (tags.has('body:roof_structure') && asset.type !== 'aerial') valueBits.push('补充屋顶天窗/女儿墙/机房构造');
  if (tags.has('env:road_layout') || tags.has('env:road_material_struct')) valueBits.push('还原建筑周边道路走向、材质（沥青/砖/石）、标线与阻车桩结构');
  if (tags.has('env:greenery_edging')) valueBits.push('还原周边绿地曲线轮廓、包边样式（石缘/齐平带/坐凳墙/钢边）与植物层次');
  if (tags.has('env:water_bank')) valueBits.push('还原滨水驳岸、阶梯跌水与跨水桥梁结构');
  if (tags.has('env:landscape_props')) valueBits.push('补全广场铺装拼花与长椅/灯柱/标牌细节');

  const routeSteps = [];
  if (asset.type === 'video' || (asset.type === 'aerial' && asset.isVideo)) routeSteps.push('①抽高清关键帧(--extract-frames)');
  if (asset.type === 'satellite' || asset.type === 'design_plan' || asset.type === 'fire_plan') {
    routeSteps.push('②Step0 CAD锚点校准(<map>-plan.js + gen_minimap)');
  }
  if (hasBody) routeSteps.push('③A-建筑本体(arch-kit + material-presets)');
  if (tags.has('body:interior_layout')) routeSteps.push('③A-门洞碰撞与室内分区');
  if (hasEnv) routeSteps.push('③B-周边道路/绿地包边/预制植物街具(water/garden/prefab-kit)');
  routeSteps.push('④flicker_gate治闪 → ⑤同视角实拍复核');

  const risks = [];
  if (envNeglectWarn) risks.push('⚠️ENV_NEGLECT_WARN：仅标了建筑，未分别提取同图前景/周边道路与景观（请补标 envTrack 或确认无周边加 --env-absent）');
  if (asset.status === 'auto_tagged') risks.push('启发式初标，开工前须 AI 看图复核并标记 verified');
  if (asset.status === 'low_res') risks.push(`分辨率偏低(${w}x${h})，仅可参考体量/色块，不宜细数窗格`);
  if (asset.status === 'conflict') risks.push(asset.conflictNote || '与卫星图/其他资料存在冲突，需用户拍板裁定');
  if (asset.type === 'design_plan') risks.push('防美工比例变形与旧规划差异，轮廓尺寸一律以卫星图校准');
  if (asset.type === 'aerial' && !tags.has('macro:satellite')) risks.push('斜拍存在视差，平面坐标以卫星图为准');
  if (asset.type === 'video' && !(asset.keyframes && asset.keyframes.length)) risks.push('尚未抽帧，建议加 --extract-frames 提取关键帧');

  return {
    usableScore: score,
    dualTrackMode: hasBody && hasEnv ? 'dual_body_and_env' : (hasBody ? 'body_only' : (hasEnv ? 'env_only' : 'macro_only')),
    envNeglectWarn,
    bodyExtract: hasBody ? (bodyBits.join('；') || asset.bodyTrack.tags.join(',')) : (asset.type === 'satellite' ? '平面轮廓' : '—'),
    envExtract: hasEnv ? (envBits.join('；') || asset.envTrack.tags.join(',')) : (asset.envTrack.absentExplicit ? '确认无周边地面' : '⚠️未提取周边道路/景观'),
    valueSummary: valueBits.length ? valueBits.join('；') : spec.defaultValue,
    workflowRoute: routeSteps.join(' → '),
    riskNote: risks.length ? risks.join('；') : '无显著风险',
  };
}

function expandAssetSubZones(asset) {
  const raw = new Set(asset.subzones || []);
  const tags = new Set(asset.tags || []);
  const hasEnv = [...tags].some((t) => t.startsWith('env:'));
  const expanded = new Set();

  for (const sz of raw) {
    if (CORNER_TO_FACES[sz]) {
      for (const dir of CORNER_TO_FACES[sz]) {
        expanded.add(`body:${dir}`);
        if (hasEnv) expanded.add(`env:${dir}`);
      }
    } else {
      expanded.add(sz);
    }
  }
  if (asset.type === 'aerial' || tags.has('body:roof_structure')) {
    expanded.add('body:roof');
    expanded.add('env:contour');
  }
  if (asset.type === 'satellite') expanded.add('env:contour');
  if (tags.has('body:key_detail')) {
    expanded.add('body:detail');
    expanded.add('body:shell');
  }
  if (tags.has('env:water_bank')) expanded.add('env:water_bank');
  if (tags.has('env:road_material_struct') || tags.has('env:road_layout')) expanded.add('env:road_paving');
  if (tags.has('env:greenery_edging')) expanded.add('env:greenery_edge');
  if (tags.has('env:landscape_props')) expanded.add('env:props');
  return expanded;
}

// 支持超长面分段子格与多扇区方位匹配
function assetMatchesSubZone(asset, sz) {
  const exp = expandAssetSubZones(asset);
  if (exp.has(sz.id)) return 'exact';
  // 6/8 扇区曲面地标支持通用方位 N/E/S/W 精准映射（如 deg0←N, deg60←N/E, deg120←E/S, deg180←S, deg240←S/W, deg300←N/W）
  const degM = sz.id.match(/^(body|env):deg(\d+)$/);
  if (degM) {
    const layer = degM[1];
    const deg = Number(degM[2]) % 360;
    const dirs = [];
    if (deg <= 60 || deg >= 300) dirs.push('N');
    if (deg >= 30 && deg <= 150) dirs.push('E');
    if (deg >= 120 && deg <= 240) dirs.push('S');
    if (deg >= 210 && deg <= 330) dirs.push('W');
    if (dirs.some((d) => exp.has(`${layer}:${d}`))) return 'exact';
  }
  // 分段边（如 body:S_2）遇到整面泛标（body:S）→ partial，避免一张角照把百米长墙全段算满分！
  const m = sz.id.match(/^(body|env):([NSEW])_\d+$/);
  if (m && exp.has(`${m[1]}:${m[2]}`)) return 'partial_parent';
  // 线性走廊段遇到 env:water_bank / env:road_paving 时，若未指定具体 seg_i 则计为 partial_parent
  if (sz.id.startsWith('env:seg_') && (exp.has('env:water_bank') || exp.has('env:road_paving') || exp.has('env:greenery_edge'))) {
    return 'partial_parent';
  }
  return null;
}

export function statusFromScore(score) {
  if (score === null || score === undefined) return 'na';
  if (score >= 75) return 'green';
  if (score >= 40) return 'yellow';
  return 'red';
}

export function tierFromScore(score, hasSatellite = true) {
  if (score >= 82 && hasSatellite) return 'Tier S';
  if (score >= 66 && hasSatellite) return 'Tier A';
  if (score >= 42) return 'Tier B';
  return 'Tier C';
}

/**
 * 标准化区块 × 自适应子网格量化打分引擎
 */
export const EVIDENCE_TIERS = Object.freeze({
  L1: {
    id: 'L1',
    label: 'L1 实拍实锤',
    badge: '🟢L1',
    buildPolicy: '100% 忠实实拍还原，严禁套用脑补模板覆盖真实构造与配色',
    verifyPolicy: '阶段 4 强制「原实拍图 vs 同角度 3D 截图」并排比对',
  },
  L2: {
    id: 'L2',
    label: 'L2 卫星/图纸推演',
    badge: '🟡L2',
    buildPolicy: '轮廓与功能定位 100% 按图；材质与街具样式承袭全区 5 大视觉标准件',
    verifyPolicy: '核对 2D 叠图贴合度与全区画风统一性',
  },
  L3: {
    id: 'L3',
    label: 'L3 盲区/缺照止损',
    badge: '🔴L3',
    buildPolicy: '严禁臆造未经证实的复杂造型；优先只修硬 BUG 并出补采清单，仅命中留白红线时克制补全并标 [待实拍复核]',
    verifyPolicy: '4 条硬红线 + 12 维反向排错终审',
  },
});

export function scoreZoneStandard(zoneSpec, zoneAssets, globalMacroAssets = []) {
  const zoneName = typeof zoneSpec === 'string' ? zoneSpec : (zoneSpec.name || zoneSpec.id);
  const zoneId = typeof zoneSpec === 'string' ? zoneSpec : (zoneSpec.id || zoneSpec.name);
  const archetypeId = (typeof zoneSpec === 'object' && zoneSpec.archetype && ZONE_ARCHETYPES[zoneSpec.archetype])
    ? zoneSpec.archetype
    : inferZoneArchetype(zoneName);
  const archetype = ZONE_ARCHETYPES[archetypeId];
  const geometry = normalizeZoneGeometry(zoneSpec);
  const refIndex = computeRefIndex(geometry?.center);

  const usable = zoneAssets.filter((a) => !['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status));
  const usableMacro = globalMacroAssets.filter((a) => !['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status));
  const combined = [...usable, ...usableMacro];

  const typeCounts = { photo: 0, video: 0, aerial: 0, satellite: 0, fire_plan: 0, design_plan: 0 };
  const tagSet = new Set();
  const macroTagSet = new Set();
  let verifiedCount = 0;
  const conflicts = [];

  for (const a of usable) {
    if (typeCounts[a.type] !== undefined) typeCounts[a.type]++;
    if (a.status === 'verified') verifiedCount++;
    if (a.status === 'conflict') conflicts.push(a.conflictNote || `${a.relPath} 存在多源冲突`);
    for (const t of (a.tags || [])) tagSet.add(t);
  }
  for (const a of combined) {
    for (const t of (a.tags || [])) macroTagSet.add(t);
  }

  const hasSatellite = macroTagSet.has('macro:satellite') || combined.some((a) => a.type === 'satellite');
  const hasDesignPlan = macroTagSet.has('macro:design_plan') || combined.some((a) => a.type === 'design_plan');
  const hasAerial = macroTagSet.has('macro:aerial_overview') || macroTagSet.has('macro:aerial_multi') || combined.some((a) => a.type === 'aerial');
  const hasFirePlan = macroTagSet.has('macro:fire_plan') || tagSet.has('body:interior_layout') || combined.some((a) => a.type === 'fire_plan');

  const genericBodyGround = usable.filter((a) => {
    if (a.type !== 'photo' && a.type !== 'video') return false;
    const exp = expandAssetSubZones(a);
    const hasSpecific = [...exp].some((k) => k.startsWith('body:') && !['body:roof', 'body:detail', 'body:shell'].includes(k));
    const hasBodyTag = (a.tags || []).some((t) => t.startsWith('body:'));
    return hasBodyTag && !hasSpecific;
  });
  const genericEnvGround = usable.filter((a) => {
    if (a.type !== 'photo' && a.type !== 'video') return false;
    const exp = expandAssetSubZones(a);
    const hasSpecific = [...exp].some((k) => k.startsWith('env:') && !['env:contour', 'env:road_paving', 'env:greenery_edge', 'env:props', 'env:water_bank'].includes(k));
    const hasEnvTag = (a.tags || []).some((t) => t.startsWith('env:'));
    return hasEnvTag && !hasSpecific;
  });

  const adaptive = buildAdaptiveBlockSubZones(zoneSpec, archetypeId, geometry);

  function evaluateSubZone(sz) {
    // 不可见/贴邻暗缝：直接豁免（权重=0，不扣分，图上画浅灰虚线）
    if (sz.visibility === 'hidden') {
      return {
        ...sz,
        score: null,
        status: 'exempt',
        evidenceTier: 'EXEMPT',
        evidenceCount: 0,
        evidenceIds: [],
        missingNote: '',
      };
    }

    let exactGround = 0;
    let partialGround = 0;
    let directVerified = 0;
    let directCorner = 0;
    let directAerial = 0;
    let directDetailOrMat = 0;
    let lowResOnly = true;
    const evidenceIds = [];

    for (const a of combined) {
      const match = assetMatchesSubZone(a, sz);
      if (!match) continue;
      // 宏观资产仅对 roof / contour / water 生效，避免全校卫星图计入某栋楼的立面证据数
      const isZoneOwned = usable.includes(a);
      if (!isZoneOwned && sz.kind !== 'roof' && sz.kind !== 'env_contour' && a.type !== 'aerial') continue;

      evidenceIds.push(a.id);
      if (a.status !== 'low_res') lowResOnly = false;
      if (a.status === 'verified') directVerified++;
      if (a.type === 'photo' || a.type === 'video') {
        if (match === 'exact') exactGround++;
        else partialGround++;
        if ((a.tags || []).includes('body:corner_2face') || (a.subzones || []).some((s) => s.startsWith('corner:'))) directCorner++;
        if ((a.tags || []).includes('body:key_detail') || (a.tags || []).includes('env:road_material_struct') || (a.tags || []).includes('env:greenery_edging')) {
          directDetailOrMat++;
        }
      } else if (a.type === 'aerial') {
        directAerial++;
      }
    }

    let score = 0;
    let note = '';

    if (sz.kind === 'roof') {
      if (directAerial >= 2) score = 95;
      else if (directAerial === 1) score = 82;
      else if (exactGround >= 1) score = 68;
      else if (hasSatellite) score = 45;
      if (directVerified > 0 && score > 0) score = Math.min(100, score + 8);
      if (score < 40) note = `缺${sz.label}（${sz.hint}）`;
      else if (score < 75) note = `${sz.label}仅有正射线索，建议补无人机航拍确认屋面构筑`;
    } else if (sz.kind === 'env_contour') {
      if (hasSatellite && hasAerial) score = 95;
      else if (hasSatellite) score = 82;
      else if (hasAerial || hasDesignPlan) score = 55;
      if (score < 75) note = `缺${sz.label}（${sz.hint}）`;
    } else if (sz.kind === 'facade' || sz.kind === 'inner_facade' || sz.kind === 'detail') {
      if (exactGround > 0) {
        score = 64;
        if (exactGround >= 2) score += 15;
        if (directCorner > 0) score += 8;
        if (directDetailOrMat > 0) score += 6;
        if (directVerified > 0) score += 10;
        if (hasAerial && sz.kind === 'facade') score += 5;
        if (lowResOnly) score -= 22;
      } else if (partialGround > 0) {
        score = Math.min(54, 38 + partialGround * 8);
        note = `${sz.label}仅有整面/泛拍参考，建议补该段近景正拍`;
      } else if (directAerial > 0 && sz.kind === 'facade') {
        score = 42;
        note = `${sz.label}仅有航拍斜视，缺地面平视/转角细节`;
      } else if (sz.kind === 'facade' && genericBodyGround.length > 0) {
        score = Math.min(36, 20 + genericBodyGround.length * 5);
        note = `${sz.label}方位未确认（区内存有 ${genericBodyGround.length} 份未标方位图，请核对或补拍）`;
      } else {
        score = 0;
        note = `缺${sz.label}（${sz.hint}）`;
      }
    } else {
      if (exactGround > 0) {
        score = 62;
        if (exactGround >= 2) score += 16;
        if (directDetailOrMat > 0) score += 10;
        if (directVerified > 0) score += 10;
        if (hasSatellite) score += 6;
        if (lowResOnly) score -= 20;
      } else if (partialGround > 0) {
        score = Math.min(58, 40 + partialGround * 8 + (hasSatellite ? 6 : 0));
        note = `${sz.label}仅有同区泛拍，建议补该段清晰近照`;
      } else if (sz.kind === 'env_side' && genericEnvGround.length > 0) {
        score = Math.min(42, 22 + genericEnvGround.length * 6 + (hasSatellite ? 6 : 0));
        note = `${sz.label}方位未确认（建议补带建筑锚点的该侧道路与绿地包边照）`;
      } else if (hasSatellite && (sz.kind === 'env_side' || sz.kind === 'env_road' || sz.kind === 'env_green' || sz.kind === 'env_water')) {
        score = hasAerial && sz.kind === 'env_water' ? 42 : 28;
        note = `缺${sz.label}地面近照（正射仅见轮廓，缺材质/包边/驳岸细节）`;
      } else {
        score = 0;
        note = `缺${sz.label}（${sz.hint}）`;
      }
    }

    score = Math.max(0, Math.min(100, Math.round(score)));
    const st = statusFromScore(score);
    if (!note && st !== 'green') {
      note = st === 'yellow' ? `${sz.label}覆盖偏弱，建议补清晰近景` : `缺${sz.label}（${sz.hint}）`;
    }
    let evidenceTier = 'L3';
    if (((exactGround > 0 || directAerial > 0) && score >= 70 && !lowResOnly) || (sz.kind === 'env_contour' && hasSatellite && score >= 75)) {
      evidenceTier = 'L1';
    } else if (score >= 28 || partialGround > 0 || directAerial > 0 || (hasSatellite && (sz.kind === 'roof' || sz.kind.startsWith('env_'))) || hasDesignPlan || hasFirePlan) {
      evidenceTier = 'L2';
    }
    return {
      ...sz,
      score,
      status: st,
      evidenceTier,
      evidenceCount: evidenceIds.length,
      evidenceIds: evidenceIds.slice(0, 6),
      missingNote: st === 'green' ? '' : note,
    };
  }

  const bodyResults = adaptive.body.map(evaluateSubZone);
  const envResults = adaptive.surroundings.map(evaluateSubZone);

  const weightedAvg = (arr) => {
    const activeItems = arr.filter((it) => it.status !== 'exempt' && it.weight > 0 && it.score !== null);
    if (!activeItems.length) return null;
    let sum = 0;
    let wSum = 0;
    for (const it of activeItems) {
      sum += it.score * it.weight;
      wSum += it.weight;
    }
    return wSum > 0 ? Math.round(sum / wSum) : 0;
  };

  let bodyScore = weightedAvg(bodyResults);
  if (bodyScore !== null && hasFirePlan) bodyScore = Math.min(100, bodyScore + 5);
  const envScore = weightedAvg(envResults) ?? 0;

  let overallScore = bodyScore === null
    ? envScore
    : Math.round(bodyScore * archetype.bodyWeight + envScore * archetype.envWeight);
  if (!hasSatellite) overallScore = Math.max(0, overallScore - 15);

  const tier = tierFromScore(overallScore, hasSatellite);

  if (hasDesignPlan && !hasSatellite) {
    conflicts.push('仅有设计平面图而缺高清正射卫星图，存在比例变形或“规划稿与现状不符”风险');
  }
  if (usable.length > 0 && verifiedCount === 0) {
    conflicts.push('当前素材均为启发式自动初标，开工前须由 AI 逐图目视交叉核验并标记 verified');
  }

  // 生成优先级排序后的精准缺口清单（primary 主视角缺口标 P0 置顶，exempt 豁免项绝不出现！）
  const allMissing = [...bodyResults, ...envResults]
    .filter((r) => r.status === 'red' || r.status === 'yellow')
    .sort((a, b) => {
      const pa = a.visibility === 'primary' ? 0 : 1;
      const pb = b.visibility === 'primary' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return (a.score ?? 0) - (b.score ?? 0);
    })
    .map((r) => ({
      priority: (r.status === 'red' && r.visibility === 'primary') ? 'P0' : (r.status === 'red' ? 'P1' : 'P2'),
      subZoneId: r.id,
      layer: r.layer,
      label: r.label,
      score: r.score,
      visibility: r.visibility,
      note: r.missingNote,
    }));

  const missingBodyTxt = bodyResults
    .filter((r) => r.status === 'red' || r.status === 'yellow')
    .map((r) => `${r.visibility === 'primary' ? '★' : ''}${r.label}(${r.score})`);
  const missingEnvTxt = envResults
    .filter((r) => r.status === 'red' || r.status === 'yellow')
    .map((r) => `${r.visibility === 'primary' ? '★' : ''}${r.label}(${r.score})`);

  const missingToNextTier = [];
  if (!hasSatellite) missingToNextTier.push('【P0 宏观】高清正射卫星图');
  if (missingBodyTxt.length) missingToNextTier.push(`【本体】${missingBodyTxt.join('、')}`);
  if (missingEnvTxt.length) missingToNextTier.push(`【周边】${missingEnvTxt.join('、')}`);

  let expectedOutcome = '';
  if (tier === 'Tier S') {
    expectedOutcome = bodyScore === null
      ? '可 1:1 还原自然曲线岸线/路网、驳岸桥梁、铺装材质、绿地包边与全套街具'
      : '可 1:1 还原各主/次立面开窗模数与材质、屋顶构筑、转角比例及四侧周边路绿细节';
  } else if (tier === 'Tier A') {
    expectedOutcome = '主视角立面与主体轮廓可高精度还原；偏弱面或局部街具按同栋模数克制延续（绝不臆造）';
  } else if (tier === 'Tier B') {
    expectedOutcome = '1:1 平面轮廓与主路网可精准落地；缺失立面/周边将采用克制哑光素面与标准路绿占位，补图后零破坏升级';
  } else {
    expectedOutcome = hasSatellite
      ? '仅可按底图生成精准坐标占位体量与路网骨架，严禁瞎猜贴砖/假造型；强烈建议先按缺口清单补拍'
      : '缺正射卫星底图与实拍，暂无法建立可靠 1:1 坐标系';
  }

  const hasRealMedia = usable.some((a) => a.type === 'photo' || a.type === 'aerial' || a.type === 'video');
  const zoneEvidenceTier = (overallScore >= 75 && hasRealMedia)
    ? 'L1'
    : ((hasSatellite || hasDesignPlan || hasFirePlan || overallScore >= 35) ? 'L2' : 'L3');

  return {
    id: zoneId,
    zone: zoneName,
    refIndex,
    archetype: archetypeId,
    archetypeLabel: archetype.shortLabel,
    geometry,
    bbox: geometry?.bbox || null,
    bodyScore,
    envScore,
    overallScore,
    status: statusFromScore(overallScore),
    tier,
    evidenceTier: zoneEvidenceTier,
    evidencePolicy: EVIDENCE_TIERS[zoneEvidenceTier],
    usableCount: usable.length,
    verifiedCount,
    exemptCount: [...bodyResults, ...envResults].filter((r) => r.status === 'exempt').length,
    subZoneCount: bodyResults.length + envResults.length,
    typeCounts,
    subZones: {
      body: bodyResults,
      surroundings: envResults,
    },
    missingChecklist: allMissing,
    expectedOutcome,
    missingToNextTier,
    conflicts,
  };
}

export function forecastZoneExpectation(zoneName, zoneAssets, globalMacroAssets = []) {
  return scoreZoneStandard(zoneName, zoneAssets, globalMacroAssets);
}

/**
 * 汇总全图「语义区块拓扑网格」总评估指标与全校 Top 补采清单
 */
export function summarizeSemanticMesh(zoneEvaluations = [], hasSatellite = true) {
  const realZones = zoneEvaluations.filter((z) => z.zone !== '全图宏观底座' && z.zone !== '_UNASSIGNED');
  const bodyVals = realZones.map((z) => z.bodyScore).filter((v) => v !== null && v !== undefined);
  const envVals = realZones.map((z) => z.envScore).filter((v) => v !== null && v !== undefined);
  const avgOverall = realZones.length ? Math.round(realZones.reduce((s, z) => s + z.overallScore, 0) / realZones.length) : 0;
  const avgBody = bodyVals.length ? Math.round(bodyVals.reduce((s, v) => s + v, 0) / bodyVals.length) : null;
  const avgEnv = envVals.length ? Math.round(envVals.reduce((s, v) => s + v, 0) / envVals.length) : 0;

  const tierCounts = { 'Tier S': 0, 'Tier A': 0, 'Tier B': 0, 'Tier C': 0 };
  const evidenceTierCounts = { L1: 0, L2: 0, L3: 0 };
  const zoneEvidenceCounts = { L1: 0, L2: 0, L3: 0 };
  let totalSubZones = 0;
  let greenSubZones = 0;
  let yellowSubZones = 0;
  let redSubZones = 0;
  let exemptSubZones = 0;
  const topMissing = [];

  for (const z of realZones) {
    tierCounts[z.tier] = (tierCounts[z.tier] || 0) + 1;
    if (z.evidenceTier && zoneEvidenceCounts[z.evidenceTier] !== undefined) zoneEvidenceCounts[z.evidenceTier]++;
    const allSz = [...(z.subZones?.body || []), ...(z.subZones?.surroundings || [])];
    for (const s of allSz) {
      totalSubZones++;
      if (s.status === 'green') greenSubZones++;
      else if (s.status === 'yellow') yellowSubZones++;
      else if (s.status === 'red') redSubZones++;
      else if (s.status === 'exempt') exemptSubZones++;
      if (s.evidenceTier && evidenceTierCounts[s.evidenceTier] !== undefined) evidenceTierCounts[s.evidenceTier]++;
    }
    for (const m of (z.missingChecklist || [])) {
      topMissing.push({
        zone: z.zone,
        refIndex: z.refIndex,
        ...m,
      });
    }
  }

  const prioRank = { P0: 0, P1: 1, P2: 2 };
  topMissing.sort((a, b) => {
    const d = (prioRank[a.priority] ?? 9) - (prioRank[b.priority] ?? 9);
    if (d !== 0) return d;
    return (a.score ?? 0) - (b.score ?? 0);
  });

  return {
    blockCount: realZones.length,
    totalSubZones,
    greenSubZones,
    yellowSubZones,
    redSubZones,
    exemptSubZones,
    avgBody,
    avgEnv,
    avgOverall,
    overallTier: tierFromScore(avgOverall, hasSatellite),
    tierCounts,
    evidenceTierCounts,
    zoneEvidenceCounts,
    topMissing: topMissing.slice(0, 20),
  };
}

/**
 * 渲染人类可读的《第 1 道标准输出：自适应语义区块网格素材体检与补采报告》（Markdown）
 */
export function renderAuditMarkdown(manifest) {
  const assets = manifest.assets || [];
  const active = assets.filter((a) => !['duplicate', 'excluded_wrong_site', 'excluded_junk'].includes(a.status));
  const dups = assets.filter((a) => a.status === 'duplicate');
  const excluded = assets.filter((a) => a.status === 'excluded_wrong_site' || a.status === 'excluded_junk');
  const lowRes = active.filter((a) => a.status === 'low_res');
  const unverified = active.filter((a) => a.status === 'auto_tagged');

  const typeStats = {};
  for (const k of Object.keys(ASSET_TYPES)) typeStats[k] = 0;
  for (const a of active) typeStats[a.type] = (typeStats[a.type] || 0) + 1;

  const mesh = manifest.semanticMesh || summarizeSemanticMesh(manifest.zoneForecasts || []);
  const lines = [];
  lines.push(`# 第 1 道标准输出：语义区块自适应网格体检与补采报告（\`${manifest.mapId}\`）`);
  lines.push('');
  lines.push(`> **扫描时间**：${manifest.generatedAt}  `);
  lines.push(`> **素材源目录**：\`${manifest.sourceDir}\`  `);
  lines.push(`> **总素材数**：${assets.length}（有效 ${active.length}｜去重 ${dups.length}｜隔离 ${excluded.length}｜低清 ${lowRes.length}｜待看图核实 ${unverified.length}）  `);
  lines.push(`> **全图语义网格总评**：共 **${mesh.blockCount}** 个一级区块 / **${mesh.totalSubZones}** 个自适应子网格（🟢${mesh.greenSubZones} · 🟡${mesh.yellowSubZones} · 🔴${mesh.redSubZones} · ⚪豁免${mesh.exemptSubZones}），综合准备度 **${mesh.avgOverall} 分（${mesh.overallTier}）**  `);
  if (mesh.evidenceTierCounts) {
    const ec = mesh.evidenceTierCounts;
    lines.push(`> **v2.0 三级证据账本（子网格）**：🟢 **L1 实拍实锤** ${ec.L1 || 0}（100% 忠实并排复核） · 🟡 **L2 卫星/图纸推演** ${ec.L2 || 0}（按图+5大标准件） · 🔴 **L3 盲区止损** ${ec.L3 || 0}（禁臆造，仅修硬BUG或补采）  `);
  }
  if (manifest.readinessGridOutputs?.png || manifest.readinessGridOutputs?.svg) {
    const imgFile = manifest.readinessGridOutputs.png ? 'ASSET_READINESS_GRID.png' : 'ASSET_READINESS_GRID.svg';
    lines.push(`> **平面底图语义网格评估图**：\`${imgFile}\`（无损矢量版 \`ASSET_READINESS_GRID.svg\`）`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');

  // 一、6 大资料类型汇总
  lines.push('## 一、6 大异构资料盘点与工作流套用方式');
  lines.push('');
  lines.push('| 资料类型 | 有效数量 | 本套工作流核心可实现价值 | 标准套用路径 |');
  lines.push('|---|---:|---|---|');
  for (const [k, spec] of Object.entries(ASSET_TYPES)) {
    const cnt = typeStats[k] || 0;
    const badge = cnt > 0 ? `**${cnt}**` : '0 *(缺失)*';
    lines.push(`| **${spec.label}** | ${badge} | ${spec.defaultValue} | ${spec.defaultRoute} |`);
  }
  lines.push('');

  // 二、语义区块 × 自适应子网格打分表
  const forecasts = manifest.zoneForecasts || [];
  const iconOf = (st) => (st === 'green' ? '🟢' : st === 'yellow' ? '🟡' : st === 'red' ? '🔴' : st === 'exempt' ? '⚪' : '·');
  lines.push('## 二、一级语义区块 × 自适应子网格资源打分表');
  lines.push('');
  lines.push('> 网格按建筑/空间形态自适应切分（非死板正方形）：🟢 `>=75` 完备 ｜ 🟡 `40–74` 偏弱 ｜ 🔴 `<40` 缺失 ｜ ⚪ 不可见/贴邻豁免（权重0不扣分）｜ `★` 主视角 P0 面');
  lines.push('');
  lines.push('| 坐标 | 一级区块名称 | 空间形态标准 | 子格数 | 有效图 | 本体分 | 环境分 | 综合 / 档位 | 证据分级 | 自适应子网格逐项得分 | 精准补采清单（缺什么） |');
  lines.push('|---|---|---|---:|---:|---:|---:|---|---|---|---|');
  for (const f of forecasts) {
    const bScoreStr = f.bodyScore === null ? '— *(纯环境)*' : `**${f.bodyScore}**`;
    const eScoreStr = `**${f.envScore}**`;
    const evTier = f.evidenceTier || (f.overallScore >= 75 ? 'L1' : (f.overallScore >= 35 ? 'L2' : 'L3'));
    const evBadge = EVIDENCE_TIERS[evTier]?.badge || evTier;
    const fmtSub = (s) => s.status === 'exempt'
      ? `⚪${s.short}(豁免)`
      : `${iconOf(s.status)}${s.visibility === 'primary' ? '★' : ''}${s.short}:${s.score}`;
    const subB = (f.subZones?.body || []).map(fmtSub).join(' ');
    const subE = (f.subZones?.surroundings || []).map(fmtSub).join(' ');
    const subSummary = [subB ? `体: ${subB}` : '', subE ? `周: ${subE}` : ''].filter(Boolean).join('<br>');
    const miss = f.missingToNextTier.length ? f.missingToNextTier.join('；') : '✅ 满配就绪';
    lines.push(`| \`${f.refIndex || '-'}\` | **${f.zone}** | ${f.archetypeLabel} | ${f.subZoneCount} | ${f.usableCount} | ${bScoreStr} | ${eScoreStr} | ${iconOf(f.status)} **${f.overallScore}** (${f.tier}) | ${evBadge} | ${subSummary} | ${miss} |`);
  }
  lines.push('');

  // 三、全图 P0 / P1 优先补采行动清单
  if (mesh.topMissing.length) {
    lines.push('## 三、创作者优先补采清单（按主视角 P0 → 缺口严重度排序）');
    lines.push('');
    lines.push('| 优先级 | 底图参考位 | 所属区块 | 缺失子网格 | 当前分 | 建议拍摄/补找内容 |');
    lines.push('|---|---|---|---|---:|---|');
    for (const m of mesh.topMissing.slice(0, 15)) {
      const pBadge = m.priority === 'P0' ? '🔴 **P0 主视角必补**' : (m.priority === 'P1' ? '🟠 P1 缺失' : '🟡 P2 增强');
      lines.push(`| ${pBadge} | \`${m.refIndex || '-'}\` | **${m.zone}** | ${m.label} | ${m.score} | ${m.note} |`);
    }
    lines.push('');
  }

  // 交叉验证冲突提醒
  const allConflicts = forecasts.flatMap((f) => (f.conflicts || []).map((c) => `- **${f.zone}**：${c}`));
  if (allConflicts.length) {
    lines.push('### ⚠️ 交叉验证风险与冲突提醒（动工前需核实/拍板）');
    lines.push(...allConflicts);
    lines.push('');
  }

  // 四、逐份素材「建筑本体 vs 周边道路景观」双轨独立打标清单（防忽视周边道路与景观！）
  const envNeglectList = active.filter((a) => a.evaluation?.envNeglectWarn);
  const dualCount = active.filter((a) => a.evaluation?.dualTrackMode === 'dual_body_and_env').length;
  lines.push(`## 四、逐份素材双轨分别打标清单（建筑本体卡 vs 周边道路景观卡｜一图双用 ${dualCount} 份｜漏标周边预警 ${envNeglectList.length} 份）`);
  lines.push('');
  if (envNeglectList.length) {
    lines.push(`> ⚠️ **防忽视周边预警**：有 **${envNeglectList.length}** 份照片/航拍/视频仅打了建筑本体标签，未分别提取同画面中的周边道路材质、绿地包边、植物与街具！请使用 \`--env-tags / --env-road / --env-green / --env-props\` 补标，或确认画面确实不含地面周边后加 \`--env-absent\`。`);
    lines.push('');
  }
  lines.push('| ID / 路径 | 类型 | 归属区块 | 尺寸 | 轨道A·建筑本体打标 (bodyTrack) | 轨道B·周边道路与景观打标 (envTrack) | 工作流套用路径 | 状态与风险 |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const a of assets) {
    const dim = a.isVideo
      ? (a.durationSec ? `${a.width || '?'}x${a.height || '?'} / ${a.durationSec.toFixed(1)}s` : '视频')
      : (a.width ? `${a.width}x${a.height}` : '-');
    const typeLabel = ASSET_TYPES[a.type]?.shortLabel || a.type;
    const bodyCol = a.bodyTrack?.present
      ? `${(a.bodyTrack.tags || []).map((t) => `\`${t}\``).join(' ')} ${a.evaluation?.bodyExtract || ''}`.trim()
      : '—';
    const envCol = a.envTrack?.present
      ? `${(a.envTrack.tags || []).map((t) => `\`${t}\``).join(' ')} ${a.evaluation?.envExtract || ''}`.trim()
      : (a.evaluation?.envExtract || '—');
    const st = a.status === 'verified' ? '✅已核实'
      : a.status === 'duplicate' ? '♻️重复'
      : a.status === 'excluded_wrong_site' ? '🚫错图隔离'
      : a.status === 'excluded_junk' ? '🚫杂图隔离'
      : a.status === 'low_res' ? '⚠️低清'
      : a.status === 'conflict' ? '❗冲突'
      : '🔍待看图复核';
    const dualBadge = a.evaluation?.dualTrackMode === 'dual_body_and_env' ? '🔀双轨 ' : '';
    const note = a.evaluation?.riskNote ? `${dualBadge}${st}（${a.evaluation.riskNote}）` : `${dualBadge}${st}`;
    lines.push(`| \`${a.id}\` \`${a.relPath}\` | ${typeLabel} | ${(a.zones || []).join(',')} | ${dim} | ${bodyCol} | ${envCol} | ${a.evaluation?.workflowRoute || '-'} | ${note} |`);
  }
  lines.push('');

  // 五、强制人工拍板确认区
  lines.push('---');
  lines.push('## 五、★ CP1 人工拍板确认清单（30 秒定调门 · 未确认前严禁进入阶段 2/3）');
  lines.push('');
  lines.push('1. **确认三级证据分工（L1 / L2 / L3）**：🟢 `L1` 区块 100% 忠实实拍并在阶段 4 并排比图；🟡 `L2` 按卫星/图纸轮廓并继承 5 大标准件；🔴 `L3` 缺照盲区严禁瞎编造型，确认哪些先去补拍、哪些暂以克制素面占位？');
  lines.push('2. **锁定全区 5 大通用视觉标准件**：从已有实拍抽样确认①铺装主色调/材质、②优势树种配比、③路灯与阻车桩样式、④灌木修剪风格、⑤建筑基座/围墙/水岸驳岸色调。');
  lines.push('3. **核对自适应切分与豁免面**：检查各区块的子网格切分（如超长边分段、内院、线性河道分段）以及标为 ⚪ 豁免的不可见面是否符合现场实况。');
  lines.push('4. **多源冲突裁定**：若设计平面图与卫星图/航拍不一致，确认以哪一方为准（默认：现状轮廓听卫星图+航拍，命名与树下步径参考设计图）。');
  lines.push(`5. **去重隔离与抽帧确认**：已检出重复 \`${dups.length}\` 份、安全隔离错/杂图 \`${excluded.length}\` 份；视频建议先 \`--extract-frames\` 抽帧后再逐帧核标。`);
  lines.push('');
  lines.push('> 💡 **施工期快速按区块/层级/子网格调取已核实素材**：');
  lines.push('> ```bash');
  lines.push(`> node tools/audit_assets.mjs --manifest="${manifest.manifestPath || 'asset_manifest.json'}" --query --zone="<区块名>"`);
  lines.push('> ```');
  lines.push('');

  return lines.join('\n');
}
