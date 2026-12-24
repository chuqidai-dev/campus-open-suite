import * as THREE from '../../../vendor/three/build/three.module.js';
import { shiftWatercolorShade, buildWatercolorTriad } from './campus-material-presets.js';
import {
  AQUATIC_GREEN_GARDEN_PALETTE,
  createGreenGardenLilyPadGeo,
  createGreenGardenLotusPetalOuterGeo,
  createGreenGardenLotusPetalInnerGeo,
  createGreenGardenLotusCoreGeo,
  createGreenGardenReedStalkGeo,
  createGreenGardenReedPlumeGeo,
  createGreenGardenSwordBladeGeo,
} from './campus-aquatic-plants.js';
import { addCampusBenchesBatch } from './campus-benches.js';

/**
 * 开源 3D 校园/虚拟地图工具包 · 第 3 层「预制模块与水彩植物表现库」（campus-prefab-kit.js v1.0）
 *
 * 严格贯彻：
 *   1. 画前先判形（GEOMETRY_FORM_MODES）：直线平面(planar_rect) / 折线多面块面(faceted_poly) / 曲线球面(curved_smooth)；
 *   2. 植物水彩表现逻辑：严禁交叉透明薄片与塑料圆球！采用低面折面块体 + 受光上暖/阴影下冷青蓝三阶着色 + 色块点缀；
 *   3. 描边美术协同：植物标 `_campus3to2Patched`（乔木/水生 alpha=0.60 轻暗边；修剪绿篱 alpha=0.72 清晰修剪边），
 *      街具标结构物（alpha=1.00 清晰折面轮廓+亮边）；
 *   4. 零闪烁与极致性能：全部预制件按 (几何体, 材质, castShadow) 自动合批为极少数 InstancedMesh，
 *      且全部植被强制 `receiveShadow = false`（彻底根治自阴影摩尔纹闪烁），水生浮叶严格抬离水面 +18~26mm 零共面！
 */

// ==================================================
// 1. 第 1 层画前先判形规则：直线平面 / 折线多面块面 / 曲线球面
// ==================================================
export const GEOMETRY_FORM_MODES = Object.freeze({
  planar_rect: {
    id: 'planar_rect',
    label: '直线平面（Planar / Box）',
    whenToUse: '规整建筑墙体/柱墩/窗框/台阶、方正广场、修剪规整几何绿篱、分类垃圾箱、导视立牌、长椅木板、阻车钢柱',
    outlineNote: '棱线锐利清晰，供 pixel-pass 稳定勾出结构暗边与受光亮边；勿加冗余圆角浪费面数',
  },
  faceted_poly: {
    id: 'faceted_poly',
    label: '折线 / 多面块面（Faceted Low-Poly）',
    whenToUse: '全部自然植物（乔木像素树冠、松树分层锯齿裙、垂柳冠、灌木团、芦苇花穗、荷花瓣）、自然山体坡地、太湖/花岗景石、折纸地标建筑',
    outlineNote: '显式多面折角配合 flatShading，自然吃出 3 阶暖受光 + 冷青蓝阴影水彩色块，杜绝廉价塑料光滑球',
  },
  curved_smooth: {
    id: 'curved_smooth',
    label: '曲线 / 球面 / 圆柱弧面（Curved Smooth）',
    whenToUse: '360° 自然弯河岸线、圆角弯道与公园曲径、不规则曲线绿地包边（48-96 段）、圆形拱廊/拱券窗、圆形阻车石球、灯柱/树干/荷叶圆盘',
    outlineNote: '弧段充足无锯齿，但严禁把自然山体或大树冠做成单调光滑大圆球',
  },
});

export function recommendGeometryForm(objectKind = '') {
  const k = String(objectKind).toLowerCase();
  if (/tree|pine|willow|palm|shrub_mound|shrub_border|reed|lotus_bloom|mountain|hill|rock|boulder|origami|canopy|flower/.test(k)) {
    return GEOMETRY_FORM_MODES.faceted_poly;
  }
  if (/river|canal|lake|bank|road_curve|path_curve|lawn_curve|arch|dome|cloister|pole|trunk|sphere|bollard_stone|lotus_pad|waterlily/.test(k)) {
    return GEOMETRY_FORM_MODES.curved_smooth;
  }
  return GEOMETRY_FORM_MODES.planar_rect;
}

// ==================================================
// 2. 预制件标准目录（植物 14 款 + 校园街具 11 款 = 25 款开箱即用！）
// ==================================================
export const PREFAB_CATALOG = Object.freeze({
  // --- A. 乔木预设（6 款） ---
  broadleaf_camphor: { category: 'tree', form: 'faceted_poly', label: '常绿阔叶乔木（香樟/国槐）' },
  ginkgo_autumn:     { category: 'tree', form: 'faceted_poly', label: '金秋塔形银杏' },
  maple_red:         { category: 'tree', form: 'faceted_poly', label: '彩叶红枫' },
  pine_conifer:      { category: 'tree', form: 'faceted_poly', label: '分层针叶松柏 / 雪松' },
  weeping_willow:    { category: 'tree', form: 'faceted_poly', label: '岸边垂柳（拱冠+垂帘）' },
  palm_southern:     { category: 'tree', form: 'faceted_poly', label: '南方棕榈 / 椰树' },

  // --- B. 灌木预设（4 种预设形态） ---
  shrub_mound:       { category: 'shrub', form: 'faceted_poly', label: '自然球团托脚灌木（含可选花色点缀）' },
  shrub_hedge:       { category: 'shrub', form: 'planar_rect',  label: '修剪规整几何绿篱段' },
  shrub_border:      { category: 'shrub', form: 'faceted_poly', label: '多色阶花境矮灌丛（色块节奏）' },
  shrub_topiary:     { category: 'shrub', form: 'faceted_poly', label: '修剪圆球点景灌木' },

  // --- C. 水生植物预设（4 款，严格抬离水面 +18~26mm 零闪烁） ---
  aquatic_reed:      { category: 'aquatic', form: 'faceted_poly', label: '滨水芦苇 / 香蒲丛' },
  aquatic_lotus:     { category: 'aquatic', form: 'faceted_poly', label: '池面荷叶与水彩粉荷花' },
  aquatic_waterlily: { category: 'aquatic', form: 'curved_smooth', label: '贴水缺口睡莲与小白花' },
  aquatic_iris:      { category: 'aquatic', form: 'faceted_poly', label: '水岸菖蒲 / 蓝紫鸢尾丛' },

  // --- D. 照明、环卫、休憩与交通设施（11 款） ---
  lamp_road:         { category: 'prop', form: 'curved_smooth', label: '主干道高杆路灯（单/双臂）' },
  lamp_garden:       { category: 'prop', form: 'planar_rect',   label: '庭院中柱景观灯' },
  lamp_bollard:      { category: 'prop', form: 'planar_rect',   label: '步道矮草坪灯桩' },
  trash_bin_dual:    { category: 'prop', form: 'planar_rect',   label: '双桶分类垃圾箱（可回收/其他）' },
  bench_wood:        { category: 'prop', form: 'planar_rect',   label: '防腐木条公园靠背长椅' },
  bench_stone:       { category: 'prop', form: 'planar_rect',   label: '花岗岩无靠背广场坐凳' },
  bollard_steel:     { category: 'prop', form: 'curved_smooth', label: '拉丝不锈钢阻车柱' },
  bollard_stone:     { category: 'prop', form: 'curved_smooth', label: '花岗岩阻车石球' },
  bike_rack:         { category: 'prop', form: 'planar_rect',   label: 'U 形单车停放架组' },
  sign_wayfinding:   { category: 'prop', form: 'planar_rect',   label: '中性现代校园导视立牌' },
  railing_water:     { category: 'prop', form: 'planar_rect',   label: '滨水安全栏杆段（2.4m）' },
});

// ==================================================
// 2B. 第 4 阶段模块化微场景预制件目录（8 大标准组合模块，一键投放防漂浮、防孤球花坛、防裸树穿地砖！）
// ==================================================
export const MICRO_SCENE_CATALOG = Object.freeze({
  rest_bay:              { label: '休憩模块（抬高树池+乔木+2长椅+分类垃圾箱+庭院灯）', scene: '广场/人行道设施带' },
  bike_parking_bay:      { label: '非机动车划线停放区（墙脚/路边白色框线+单车泊架）', scene: '楼间窄巷/建筑墙脚/退界区' },
  raised_planter_island: { label: '硬质区抬高石材花箱/树池坐凳（石沿+木坐面+片状灌木）', scene: '纯硬质大空地与广场' },
  formal_flower_bed:     { label: '标准规范礼仪模纹花坛/花箱（4面浅灰花岗岩压边+种植土+连续低矮三阶绿篱/模纹花带+微像素花点，严禁孤立圆球！）', scene: '主入口校名墙/水池四周/国旗台/广场边界' },
  tree_pit:              { label: '标准硬质区花岗岩树池/树篦子（4面石沿+凹槽种植土+铁艺树篦，杜绝树直接长进地砖！）', scene: '广场/人行道设施带所有硬质区乔木' },
  intersection_module:   { label: '路口开口模块（净空口+两侧阻车桩+导视立牌）', scene: '斑马线端头/人行道接口' },
  node_plaza_anchor:     { label: '公园节点广场核心锚点（中心树池坐凳+孤植大树+片状托脚灌木）', scene: '公园圆形/方形节点广场' },
  tree_cluster_natural:  { label: '疏密对比自然树团（1大+2~3小+底层片状灌木，去程序化微变）', scene: '生态绿地与公园边缘' },
});

// 全校统一低饱和和谐模纹花坛配色方案（严禁高饱和塑料荧光糖果球！）
export const FORMAL_FLOWER_PALETTES = Object.freeze({
  ceremonial_coral_gold:     { primary: 0xc86458, secondary: 0xdcb45c, accent: 0xf2ead6, foliage: 0x4c8240 },
  ceremonial_lavender_gold:  { primary: 0x8d729c, secondary: 0xdcb45c, accent: 0xe2d6ea, foliage: 0x4b7f42 },
  ceremonial_coral_lavender: { primary: 0xc4645c, secondary: 0x8c729c, accent: 0xf0dcd4, foliage: 0x4c8240 },
  campus_spring_mix:         { primary: 0xd17e8e, secondary: 0xdcc66c, accent: 0xf4efe0, foliage: 0x528a44 },
  evergreen_minimal:         { primary: 0x4b7f40, secondary: 0x5c924e, accent: 0x73a85c, foliage: 0x3b6c34 },
});

// 确定性伪随机（避免每次刷新校园植物乱跳）
function _seededRand(seed) {
  let s = (Math.floor(seed * 9301 + 49297) % 233280 + 233280) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// ==================================================
// 3. 共享几何体池（按形体三选一精心定段数，极低面数 + 锐利折面轮廓）
// ==================================================
function _createSharedGeometries() {
  // 折面块体（植物水彩团冠 / 灌木 / 景石）
  const facetedBlob = new THREE.DodecahedronGeometry(1.0, 0);
  // 折面锥裙（松树分层枝裙 / 芦苇穗 / 莲花瓣）
  const facetedCone = new THREE.ConeGeometry(1.0, 1.0, 7, 1);
  // 折面细柱（芦苇茎 / 树干 / 柳帘）
  const facetedCyl = new THREE.CylinderGeometry(0.75, 1.0, 1.0, 6, 1);
  // 平滑圆柱（路灯杆 / 不锈钢阻车柱）
  const smoothCyl = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 12, 1);
  // 平滑球体（阻车石球 / 灯珠）
  const smoothSphere = new THREE.SphereGeometry(1.0, 12, 10);
  // 直线平面方盒（绿篱 / 垃圾桶 / 长椅 / 导视牌 / 护栏）
  const unitBox = new THREE.BoxGeometry(1.0, 1.0, 1.0);
  // 学院路绿园 1:1 固定模板水生植物与芦苇几何（严禁尖锥假芦苇与球体假荷花！）
  const lotusPad      = createGreenGardenLilyPadGeo();
  const ggLotusOuter  = createGreenGardenLotusPetalOuterGeo();
  const ggLotusInner  = createGreenGardenLotusPetalInnerGeo();
  const ggLotusCore   = createGreenGardenLotusCoreGeo();
  const ggReedStalk   = createGreenGardenReedStalkGeo();
  const ggReedPlume   = createGreenGardenReedPlumeGeo();
  const ggSwordBlade  = createGreenGardenSwordBladeGeo();

  return {
    facetedBlob,
    facetedCone,
    facetedCyl,
    smoothCyl,
    smoothSphere,
    unitBox,
    lotusPad,
    ggLotusOuter,
    ggLotusInner,
    ggLotusCore,
    ggReedStalk,
    ggReedPlume,
    ggSwordBlade,
  };
}

/**
 * 创建第 3 层预制模块构建器（全自动 InstancedMesh 合批 + 水彩色彩分层 + 防自阴影闪烁）
 */
export function createPrefabKitBuilder(parent, {
  name = 'CampusPrefabKit',
  disposable = true,
  addCollider = null,
} = {}) {
  const group = new THREE.Group();
  group.name = name;
  group.userData.noBuildingFade = true;
  if (parent) parent.add(group);

  const GEO = _createSharedGeometries();

  // 材质分桶（严守描边分类 + 纯哑光防闪 + 水彩色彩变色规律；植被强制 shadowSide=DoubleSide 零白缝贴地阴影）
  const mkMat = (hex, { roughness = 0.88, metalness = 0.0, flatShading = false, foliageTag = null, emissive = 0x000000, emissiveIntensity = 0, noSnow = false, shadowSide = null } = {}) => {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness,
      metalness,
      envMapIntensity: 0,
      flatShading,
      emissive,
      emissiveIntensity,
    });
    if (shadowSide !== null) m.shadowSide = shadowSide;
    if (disposable) m.userData._disposableCampusMat = true;
    if (foliageTag) m.userData._campus3to2Patched = foliageTag;
    if (noSnow) m.userData.noSnow = true;
    return m;
  };

  // 支持 instanceColor 的通用水彩块面植被材质（1 个材质通过实例色表达全校多树种暖顶/冷影三阶变色，极限降 DrawCall！）
  const MAT = {
    // 植被白底实例色材质（flatShading 吃出鲜明水彩折面，alpha=0.60 轻暗描边，双面阴影零白缝）
    foliageFaceted: mkMat(0xffffff, { roughness: 0.92, flatShading: true, foliageTag: 'prefab_tree', shadowSide: THREE.DoubleSide }),
    // 修剪绿篱实例色材质（alpha=0.72 清晰 1px 顶棱与贴地描边，双面阴影零白缝）
    hedgeFaceted:   mkMat(0xffffff, { roughness: 0.92, flatShading: false, foliageTag: 'prefab_hedge', shadowSide: THREE.DoubleSide }),
    // 水生植物实例色材质（1:1 对齐学院路绿园：双面零白缝、noSnow 避免荷叶积雪）
    aquaticFaceted: mkMat(0xffffff, { roughness: 0.84, flatShading: true, foliageTag: 'prefab_aquatic', noSnow: true, shadowSide: THREE.DoubleSide }),
    aquaticPad:     (() => {
      const m = mkMat(0xffffff, { roughness: 0.72, flatShading: false, foliageTag: 'prefab_aquatic', noSnow: true, shadowSide: THREE.DoubleSide });
      m.side = THREE.DoubleSide;
      return m;
    })(),
    aquaticBlade:   (() => {
      const m = mkMat(0xffffff, { roughness: 0.84, flatShading: true, foliageTag: 'prefab_aquatic', noSnow: true, shadowSide: THREE.DoubleSide });
      m.side = THREE.DoubleSide;
      return m;
    })(),
    aquaticPetal:   mkMat(0xffffff, { roughness: 0.58, flatShading: false, foliageTag: 'prefab_aquatic', noSnow: true, shadowSide: THREE.DoubleSide }),
    // 树干暖棕木皮
    trunk:          mkMat(0xffffff, { roughness: 0.94, flatShading: true }),
    // 结构街具实例色材质（alpha=1.00 清晰结构描边 + 受光亮边）
    propMatte:      mkMat(0xffffff, { roughness: 0.84, metalness: 0.05 }),
    propMetal:      mkMat(0xffffff, { roughness: 0.52, metalness: 0.35 }),
    lampGlow:       mkMat(0xfff4d6, { roughness: 0.45, emissive: 0xffe6a3, emissiveIntensity: 0.65, noSnow: true }),
  };

  // 自动合批容器：key = `${geoKey}|${matKey}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`
  const buckets = new Map();
  const _mat4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scale = new THREE.Vector3();
  let placedCount = 0;
  const treePitCenters = [];
  const standardFlowerBeds = [];
  const pendingPublicBenches = [];

  function pushInst(geoKey, matKey, x, y, z, sx, sy, sz, colorHex, { rx = 0, ry = 0, rz = 0, castShadow = true, receiveShadow = false } = {}) {
    // 绝对防闪烁红线：所有植被材质（foliageFaceted / hedgeFaceted / aquatic*）永远强制 receiveShadow = false！
    const isFoliageMat = matKey === 'foliageFaceted' || matKey === 'hedgeFaceted' || matKey.startsWith('aquatic');
    const safeRecv = isFoliageMat ? false : !!receiveShadow;
    const key = `${geoKey}|${matKey}|${castShadow ? 1 : 0}|${safeRecv ? 1 : 0}`;
    let arr = buckets.get(key);
    if (!arr) {
      arr = { geoKey, matKey, castShadow: !!castShadow, receiveShadow: safeRecv, items: [] };
      buckets.set(key, arr);
    }
    _euler.set(rx, ry, rz, 'YXZ');
    _quat.setFromEuler(_euler);
    _pos.set(x, y, z);
    _scale.set(sx, sy, sz);
    _mat4.compose(_pos, _quat, _scale);
    arr.items.push({ matrix: _mat4.clone(), color: colorHex });
  }

  // 局部坐标旋转偏移（支持沿路任意朝向摆放街具与植物）
  function toWorld(ox, oz, rotY, lx, lz) {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    return [ox + lx * c + lz * s, oz - lx * s + lz * c];
  }

  // ==================================================
  // A. 植物表现逻辑（上暖受光 / 中固有 / 下冷青蓝影 + 色块花叶点缀）
  // ==================================================
  function _buildBroadleafTree(x, y, z, { scale = 1.0, rotY = 0, baseColor = 0x5c9648, trunkColor = 0x735842, seed = 1, crownStyle = 'camphor' } = {}) {
    const rand = _seededRand(seed + x * 13.7 + z * 7.3);
    const triad = buildWatercolorTriad(baseColor, { litDelta: 0.30, shadowDelta: -0.34 });
    const trunkH = (crownStyle === 'ginkgo' ? 2.8 : 2.3) * scale;
    const trunkR = 0.22 * scale;
    pushInst('facetedCyl', 'trunk', x, y + trunkH * 0.5, z, trunkR, trunkH, trunkR, trunkColor, { ry: rotY, castShadow: true, receiveShadow: true });

    if (crownStyle === 'ginkgo') {
      // 塔形银杏：由下往上逐级收窄，底冷橙影 → 中金黄 → 顶暖亮金
      const tiers = [
        { dy: 0.2, rx: 1.55, ry: 0.95, col: triad.shadow },
        { dy: 1.25, rx: 1.30, ry: 0.95, col: triad.mid },
        { dy: 2.30, rx: 0.92, ry: 0.85, col: triad.lit },
      ];
      for (const t of tiers) {
        pushInst('facetedBlob', 'foliageFaceted', x, y + trunkH + t.dy * scale, z, t.rx * scale, t.ry * scale, t.rx * scale, t.col, { ry: rand() * 6.28, castShadow: true });
      }
      return;
    }

    // 多团像素折面冠：底部冷影托冠 + 中部 3 团主冠 + 顶部暖日光亮冠 + 1 颗色块点缀亮叶团
    pushInst('facetedBlob', 'foliageFaceted', x, y + trunkH + 0.35 * scale, z, 1.55 * scale, 0.95 * scale, 1.55 * scale, triad.shadow, { ry: rand() * 6.28, castShadow: true });
    for (let i = 0; i < 3; i++) {
      const ang = rotY + (i * Math.PI * 2) / 3 + rand() * 0.5;
      const dist = (0.68 + rand() * 0.25) * scale;
      const r = (1.05 + rand() * 0.24) * scale;
      pushInst('facetedBlob', 'foliageFaceted', x + Math.cos(ang) * dist, y + trunkH + (0.95 + rand() * 0.35) * scale, z + Math.sin(ang) * dist, r, r * 0.82, r, i === 0 ? triad.lit : triad.mid, { ry: rand() * 6.28, castShadow: true });
    }
    pushInst('facetedBlob', 'foliageFaceted', x + 0.15 * scale, y + trunkH + 1.85 * scale, z - 0.10 * scale, 1.12 * scale, 0.84 * scale, 1.12 * scale, triad.lit, { ry: rand() * 6.28, castShadow: false });
  }

  function _buildPineConifer(x, y, z, { scale = 1.0, rotY = 0, baseColor = 0x3b6e4c, seed = 1 } = {}) {
    const rand = _seededRand(seed + x * 9.1 + z * 5.7);
    const triad = buildWatercolorTriad(baseColor, { litDelta: 0.28, shadowDelta: -0.36 });
    const trunkH = 2.0 * scale;
    pushInst('facetedCyl', 'trunk', x, y + trunkH * 0.5, z, 0.20 * scale, trunkH, 0.20 * scale, 0x624a38, { ry: rotY, castShadow: true, receiveShadow: true });

    // 4 层错叠折面针叶锥裙：下宽冷蓝杉影 → 上尖暖松绿受光，轮廓棱角鲜明！
    const layers = [
      { dy: 1.55, r: 1.85, h: 1.65, col: triad.shadow },
      { dy: 2.65, r: 1.48, h: 1.55, col: shiftWatercolorShade(baseColor, -0.14) },
      { dy: 3.70, r: 1.12, h: 1.45, col: triad.mid },
      { dy: 4.65, r: 0.72, h: 1.30, col: triad.lit },
    ];
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      pushInst('facetedCone', 'foliageFaceted', x, y + l.dy * scale, z, l.r * scale, l.h * scale, l.r * scale, l.col, { ry: rotY + i * 0.48 + rand() * 0.25, castShadow: i < 3 });
    }
  }

  function _buildWeepingWillow(x, y, z, { scale = 1.0, rotY = 0, baseColor = 0x76a852, seed = 1 } = {}) {
    const rand = _seededRand(seed + x * 11.3 + z * 8.9);
    const triad = buildWatercolorTriad(baseColor, { litDelta: 0.34, shadowDelta: -0.28 });
    const trunkH = 2.4 * scale;
    pushInst('facetedCyl', 'trunk', x, y + trunkH * 0.5, z, 0.24 * scale, trunkH, 0.24 * scale, 0x6b5540, { ry: rotY, rz: 0.06, castShadow: true, receiveShadow: true });

    // 柔和暖亮拱形主冠
    pushInst('facetedBlob', 'foliageFaceted', x, y + trunkH + 1.15 * scale, z, 1.85 * scale, 1.05 * scale, 1.85 * scale, triad.lit, { ry: rotY, castShadow: true });
    pushInst('facetedBlob', 'foliageFaceted', x, y + trunkH + 0.65 * scale, z, 1.95 * scale, 0.82 * scale, 1.95 * scale, triad.mid, { ry: rotY + 0.7, castShadow: true });

    // 7 束垂直垂坠水彩像素柳帘（环绕滴落至近岸水面，不杂乱、高辨识度！）
    for (let i = 0; i < 7; i++) {
      const ang = rotY + (i / 7) * Math.PI * 2 + rand() * 0.25;
      const rad = (1.28 + rand() * 0.36) * scale;
      const drapeH = (1.65 + rand() * 0.75) * scale;
      const drapeW = (0.28 + rand() * 0.10) * scale;
      const col = i % 2 === 0 ? triad.mid : triad.shadow;
      pushInst('facetedCyl', 'foliageFaceted', x + Math.cos(ang) * rad, y + trunkH + 0.75 * scale - drapeH * 0.5, z + Math.sin(ang) * rad, drapeW, drapeH, drapeW, col, { ry: ang, castShadow: false });
    }
  }

  function _buildPalmSouthern(x, y, z, { scale = 1.0, rotY = 0, baseColor = 0x5d9448, seed = 1 } = {}) {
    const triad = buildWatercolorTriad(baseColor, { litDelta: 0.30, shadowDelta: -0.32 });
    const h = 4.6 * scale;
    pushInst('facetedCyl', 'trunk', x, y + h * 0.5, z, 0.16 * scale, h, 0.23 * scale, 0x8a7058, { ry: rotY, rz: 0.05, castShadow: true, receiveShadow: true });
    // 6 片放射状折面棕榈叶（上微扬、梢轻垂）
    for (let i = 0; i < 6; i++) {
      const ang = rotY + (i / 6) * Math.PI * 2;
      const col = i % 2 === 0 ? triad.lit : triad.mid;
      const fx = x + Math.cos(ang) * 0.95 * scale;
      const fz = z + Math.sin(ang) * 0.95 * scale;
      pushInst('unitBox', 'foliageFaceted', fx, y + h + 0.15 * scale, fz, 1.85 * scale, 0.14 * scale, 0.42 * scale, col, { ry: -ang, rz: -0.26, castShadow: true });
    }
    pushInst('facetedBlob', 'foliageFaceted', x, y + h + 0.25 * scale, z, 0.45 * scale, 0.35 * scale, 0.45 * scale, triad.shadow, { castShadow: false });
  }

  function _buildShrub(presetId, x, y, z, { scale = 1.0, rotY = 0, length = 2.4, width = 0.75, height = 0.72, baseColor = 0x5c9644, flowerColor = 0xe8a0b2, withFlowers = true, seed = 1 } = {}) {
    const rand = _seededRand(seed + x * 17.3 + z * 23.1);
    const triad = buildWatercolorTriad(baseColor, { litDelta: 0.28, shadowDelta: -0.34 });

    if (presetId === 'shrub_hedge') {
      // 直线平面修剪绿篱（规范 3 阶植物水彩染色：冷青影底层 + 翠绿中层 + 暖青柠顶冠 + 顶面像素色块点缀，严禁纯色塑料块！）
      const h = height * scale;
      const w = width * scale;
      const l = length * scale;
      pushInst('unitBox', 'hedgeFaceted', x, y + h * 0.18, z, l * 0.99, h * 0.36, w * 0.99, triad.shadow, { ry: rotY, castShadow: true });
      pushInst('unitBox', 'hedgeFaceted', x, y + h * 0.56, z, l, h * 0.44, w, triad.mid, { ry: rotY, castShadow: true });
      pushInst('unitBox', 'hedgeFaceted', x, y + h * 0.89, z, l * 0.96, h * 0.22, w * 0.94, triad.lit, { ry: rotY, castShadow: false });
      // 顶面与棱边像素色块叶簇点缀（增强水彩像素画风与呼吸感）
      const tuftCount = Math.max(2, Math.min(8, Math.round(l * 1.4)));
      const accentCols = [triad.lit, triad.shadow, 0xc7df6e, flowerColor];
      for (let i = 0; i < tuftCount; i++) {
        const frac = (i + 0.5) / tuftCount - 0.5;
        const lx = frac * l * 0.84 + (rand() - 0.5) * 0.16;
        const lz = (rand() - 0.5) * w * 0.52;
        const [wx, wz] = toWorld(x, z, rotY, lx, lz);
        const col = accentCols[i % accentCols.length];
        pushInst('unitBox', 'hedgeFaceted', wx, y + h * 1.02, wz, (0.20 + rand() * 0.16) * scale, 0.08 * scale, (0.18 + rand() * 0.14) * scale, col, { ry: rotY, castShadow: false });
      }
      return;
    }

    if (presetId === 'shrub_topiary') {
      // 修剪圆球点景灌（低底座茎 + 双阶折面球冠）
      pushInst('facetedCyl', 'trunk', x, y + 0.24 * scale, z, 0.08 * scale, 0.48 * scale, 0.08 * scale, 0x6f5742, { castShadow: false });
      pushInst('facetedBlob', 'hedgeFaceted', x, y + 0.72 * scale, z, 0.56 * scale, 0.52 * scale, 0.56 * scale, triad.mid, { ry: rotY, castShadow: true });
      pushInst('facetedBlob', 'hedgeFaceted', x + 0.06 * scale, y + 0.88 * scale, z - 0.05 * scale, 0.42 * scale, 0.34 * scale, 0.42 * scale, triad.lit, { ry: rotY + 0.9, castShadow: false });
      return;
    }

    if (presetId === 'shrub_border') {
      // 多色阶花境矮灌丛（3 团不同明度/色相像素块节奏交替）
      const colors = [triad.shadow, triad.lit, 0x9b5a52]; // 深青绿 / 暖嫩绿 / 红叶石楠色块点缀
      for (let i = 0; i < 3; i++) {
        const lx = (i - 1) * 0.65 * scale;
        const [wx, wz] = toWorld(x, z, rotY, lx, (rand() - 0.5) * 0.25 * scale);
        const r = (0.42 + rand() * 0.16) * scale;
        pushInst('facetedBlob', 'foliageFaceted', wx, y + r * 0.68, wz, r * 1.15, r * 0.75, r, colors[i], { ry: rand() * 6.28, castShadow: false });
      }
      return;
    }

    // 默认 shrub_mound（自然团状托脚灌木：冷影底团 + 暖亮顶团 + 克制像素花色点缀）
    pushInst('facetedBlob', 'foliageFaceted', x, y + 0.34 * scale, z, 0.74 * scale, 0.46 * scale, 0.68 * scale, triad.shadow, { ry: rand() * 6.28, castShadow: true });
    pushInst('facetedBlob', 'foliageFaceted', x + 0.16 * scale, y + 0.52 * scale, z - 0.10 * scale, 0.54 * scale, 0.40 * scale, 0.52 * scale, triad.lit, { ry: rand() * 6.28, castShadow: false });
    if (withFlowers) {
      for (let i = 0; i < 3; i++) {
        const ang = rand() * Math.PI * 2;
        const rad = (0.20 + rand() * 0.32) * scale;
        pushInst('unitBox', 'foliageFaceted', x + Math.cos(ang) * rad, y + (0.64 + rand() * 0.16) * scale, z + Math.sin(ang) * rad, 0.13 * scale, 0.11 * scale, 0.13 * scale, flowerColor, { ry: rand() * 3.14, castShadow: false });
      }
    }
  }

  function _buildAquatic(presetId, x, waterY, z, { scale = 1.0, rotY = 0, seed = 1 } = {}) {
    // 100% 写死复用学院路绿园水面植物与芦苇固定模板（zones/campus-aquatic-plants.js）
    const rand = _seededRand(seed + x * 31.1 + z * 19.7);
    const stagger = (Math.floor(Math.abs(x * 7 + z * 13)) % 6) * 0.005;
    const emitLotusBlossom = (fx, fy, fz, fScale, petalHex, yaw) => {
      const cY = Math.cos(yaw), sY = Math.sin(yaw);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const lx = Math.cos(a) * 0.16 * fScale, lz = Math.sin(a) * 0.16 * fScale;
        const px = fx + lx * cY + lz * sY, pz = fz - lx * sY + lz * cY;
        pushInst('ggLotusOuter', 'aquaticPetal', px, fy + 0.09 * fScale, pz, fScale, fScale, fScale, petalHex, { rx: Math.sin(a) * 0.96, ry: yaw, rz: -Math.cos(a) * 0.96, castShadow: false });
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const lx = Math.cos(a) * 0.085 * fScale, lz = Math.sin(a) * 0.085 * fScale;
        const px = fx + lx * cY + lz * sY, pz = fz - lx * sY + lz * cY;
        pushInst('ggLotusInner', 'aquaticPetal', px, fy + 0.14 * fScale, pz, fScale, fScale, fScale, AQUATIC_GREEN_GARDEN_PALETTE.lotusInner, { rx: Math.sin(a) * 0.45, ry: yaw, rz: -Math.cos(a) * 0.45, castShadow: false });
      }
      pushInst('ggLotusCore', 'aquaticPetal', fx, fy + 0.11 * fScale, fz, fScale, fScale, fScale, AQUATIC_GREEN_GARDEN_PALETTE.lotusCore, { ry: yaw, castShadow: false });
    };

    if (presetId === 'aquatic_reed') {
      // 绿园 1:1 滨水香蒲/芦苇：纤细 6 边苇秆（扎入水面 -0.24m）+ 深棕圆柱香蒲穗（0x865736，绝不用尖锥！）+ 3 片外挑剑形三角苇叶
      const nStalks = 4;
      for (let i = 0; i < nStalks; i++) {
        const ang = (i / nStalks) * Math.PI * 2 + rand() * 0.7;
        const rad = (0.08 + rand() * 0.28) * scale;
        const sx = x + Math.cos(ang) * rad;
        const sz = z + Math.sin(ang) * rad;
        const h = (1.22 + rand() * 0.36) * scale;
        const baseY = waterY - 0.24;
        const tx = (rand() - 0.5) * 0.12;
        const tz = (rand() - 0.5) * 0.12;
        const sCol = AQUATIC_GREEN_GARDEN_PALETTE.reedStalks[i % AQUATIC_GREEN_GARDEN_PALETTE.reedStalks.length];
        pushInst('ggReedStalk', 'aquaticFaceted', sx, baseY, sz, scale, h, scale, sCol, { rx: tz, rz: -tx, castShadow: true });
        const headStart = h * 0.72;
        pushInst('ggReedPlume', 'aquaticFaceted', sx + tx * headStart, baseY + headStart, sz + tz * headStart, scale, h * 0.20, scale, AQUATIC_GREEN_GARDEN_PALETTE.reedPlume, { rx: tz, rz: -tx, castShadow: true });
        for (let b = 0; b < 3; b++) {
          const yaw = (b / 3) * Math.PI * 2 + rand() * 1.4;
          const bh = h * (0.48 + rand() * 0.24);
          const lean = 0.22 + rand() * 0.26;
          const hw = (0.038 + rand() * 0.016) * scale;
          const bCol = AQUATIC_GREEN_GARDEN_PALETTE.reedBlades[(i + b) % AQUATIC_GREEN_GARDEN_PALETTE.reedBlades.length];
          pushInst('ggSwordBlade', 'aquaticBlade', sx, baseY + 0.12, sz, hw, bh, lean * bh, bCol, { ry: yaw, castShadow: true });
        }
      }
      return;
    }

    if (presetId === 'aquatic_lotus') {
      // 绿园 1:1 缺口翠绿荷叶 + 双层十瓣粉白莲花（严禁圆球/冰激凌假荷花！）
      const nPads = 3;
      for (let k = 0; k < nPads; k++) {
        const a = rotY + (k / nPads) * Math.PI * 2 + rand() * 0.55;
        const d = k === 0 ? 0.0 : (0.58 + rand() * 0.34) * scale;
        const r = (0.50 + rand() * 0.26) * scale;
        const pCol = AQUATIC_GREEN_GARDEN_PALETTE.lilyPads[(Math.floor(Math.abs(x)) + k) % AQUATIC_GREEN_GARDEN_PALETTE.lilyPads.length];
        pushInst('lotusPad', 'aquaticPad', x + Math.cos(a) * d, waterY + 0.022 + stagger + k * 0.004, z + Math.sin(a) * d, r, 1.0, r, pCol, { ry: rand() * Math.PI * 2, castShadow: false });
      }
      const outerHex = AQUATIC_GREEN_GARDEN_PALETTE.lotusOuter[Math.floor(Math.abs(x + z)) % 2];
      emitLotusBlossom(x, waterY + 0.042 + stagger, z, 0.96 * scale, outerHex, rotY);
      return;
    }

    if (presetId === 'aquatic_waterlily') {
      // 绿园 1:1 缺口翠绿睡莲叶 + 迷你双层乳白睡莲花
      for (let k = 0; k < 3; k++) {
        const a = rotY + (k / 3) * Math.PI * 2 + rand() * 0.5;
        const d = k === 0 ? 0.0 : (0.40 + rand() * 0.24) * scale;
        const r = (0.34 + rand() * 0.16) * scale;
        const pCol = AQUATIC_GREEN_GARDEN_PALETTE.lilyPads[(Math.floor(Math.abs(z)) + k) % AQUATIC_GREEN_GARDEN_PALETTE.lilyPads.length];
        pushInst('lotusPad', 'aquaticPad', x + Math.cos(a) * d, waterY + 0.020 + stagger + k * 0.004, z + Math.sin(a) * d, r, 1.0, r, pCol, { ry: rand() * Math.PI * 2, castShadow: false });
      }
      emitLotusBlossom(x, waterY + 0.036 + stagger, z, 0.72 * scale, 0xfce6ee, rotY);
      return;
    }

    // aquatic_iris（绿园 1:1 水岸锐利单片外挑三角水草簇）
    const baseY = waterY - 0.10;
    for (let i = 0; i < 6; i++) {
      const angP = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * 0.28 * scale;
      const bx = x + Math.cos(angP) * dist;
      const bz = z + Math.sin(angP) * dist;
      const bh = (0.48 + rand() * 0.28) * scale;
      const hw = (0.048 + rand() * 0.036) * scale;
      const lean = 0.10 + rand() * 0.26;
      const yaw = rand() * Math.PI * 2;
      const gCol = AQUATIC_GREEN_GARDEN_PALETTE.wetlandGrass[i % AQUATIC_GREEN_GARDEN_PALETTE.wetlandGrass.length];
      pushInst('ggSwordBlade', 'aquaticBlade', bx, baseY, bz, hw, bh, lean * bh, gCol, { ry: yaw, castShadow: true });
    }
  }

  // ==================================================
  // B. 校园街具与设施预制（清晰折面轮廓，配合 pixel-pass 1px 描边）
  // ==================================================
  function _buildProp(presetId, x, y, z, { scale = 1.0, rotY = 0, doubleArm = false, metalColor = 0x49515c, woodColor = 0xb08358, stoneColor = 0xcfd3d6 } = {}) {
    if (presetId === 'lamp_road') {
      const h = 5.4 * scale;
      pushInst('smoothCyl', 'propMetal', x, y + 0.22 * scale, z, 0.16 * scale, 0.44 * scale, 0.16 * scale, shiftWatercolorShade(metalColor, -0.2), { castShadow: true, receiveShadow: true });
      pushInst('smoothCyl', 'propMetal', x, y + h * 0.5, z, 0.075 * scale, h, 0.075 * scale, metalColor, { castShadow: true, receiveShadow: true });
      const sides = doubleArm ? [1, -1] : [1];
      for (const s of sides) {
        const [ax, az] = toWorld(x, z, rotY, s * 0.52 * scale, 0);
        const [hx, hz] = toWorld(x, z, rotY, s * 0.92 * scale, 0);
        pushInst('unitBox', 'propMetal', ax, y + h - 0.12 * scale, az, 1.02 * scale, 0.07 * scale, 0.07 * scale, metalColor, { ry: rotY, castShadow: false });
        pushInst('unitBox', 'propMetal', hx, y + h - 0.06 * scale, hz, 0.44 * scale, 0.08 * scale, 0.22 * scale, shiftWatercolorShade(metalColor, 0.15), { ry: rotY, castShadow: false });
        pushInst('unitBox', 'lampGlow', hx, y + h - 0.13 * scale, hz, 0.36 * scale, 0.06 * scale, 0.16 * scale, 0xfff3cf, { ry: rotY, castShadow: false });
      }
      return;
    }

    if (presetId === 'lamp_garden') {
      const h = 2.85 * scale;
      pushInst('unitBox', 'propMetal', x, y + h * 0.5, z, 0.11 * scale, h, 0.11 * scale, metalColor, { ry: rotY, castShadow: true, receiveShadow: true });
      pushInst('unitBox', 'lampGlow', x, y + h + 0.14 * scale, z, 0.24 * scale, 0.26 * scale, 0.24 * scale, 0xfff3cf, { ry: rotY, castShadow: false });
      pushInst('facetedCone', 'propMetal', x, y + h + 0.35 * scale, z, 0.34 * scale, 0.18 * scale, 0.34 * scale, shiftWatercolorShade(metalColor, -0.15), { ry: rotY + 0.4, castShadow: false });
      return;
    }

    if (presetId === 'lamp_bollard') {
      const h = 0.72 * scale;
      pushInst('unitBox', 'propMetal', x, y + h * 0.42, z, 0.14 * scale, h * 0.84, 0.14 * scale, metalColor, { ry: rotY, castShadow: false, receiveShadow: true });
      pushInst('unitBox', 'lampGlow', x, y + h * 0.88, z, 0.12 * scale, h * 0.16, 0.12 * scale, 0xfff3cf, { ry: rotY, castShadow: false });
      pushInst('unitBox', 'propMetal', x, y + h * 0.99, z, 0.16 * scale, 0.05 * scale, 0.16 * scale, shiftWatercolorShade(metalColor, 0.12), { ry: rotY, castShadow: false });
      return;
    }

    if (presetId === 'trash_bin_dual') {
      // 双桶分类垃圾箱（左蓝可回收 + 右深灰其他 + 防雨顶檐 + 外框）
      const [lx, lz] = toWorld(x, z, rotY, -0.23 * scale, 0);
      const [rx, rz] = toWorld(x, z, rotY, 0.23 * scale, 0);
      pushInst('unitBox', 'propMatte', lx, y + 0.42 * scale, lz, 0.40 * scale, 0.84 * scale, 0.42 * scale, 0x4573a6, { ry: rotY, castShadow: true, receiveShadow: true });
      pushInst('unitBox', 'propMatte', rx, y + 0.42 * scale, rz, 0.40 * scale, 0.84 * scale, 0.42 * scale, 0x626a72, { ry: rotY, castShadow: true, receiveShadow: true });
      // 投递口深色标识条 + 统一遮雨顶盖
      pushInst('unitBox', 'propMetal', x, y + 0.94 * scale, z, 0.92 * scale, 0.08 * scale, 0.50 * scale, metalColor, { ry: rotY, castShadow: false, receiveShadow: true });
      if (addCollider) addCollider(x - 0.48 * scale, x + 0.48 * scale, z - 0.30 * scale, z + 0.30 * scale);
      return;
    }

    if (presetId === 'bench_wood') {
      // 全校统一公共座椅（合批入 campus-benches.js，自动支持交互坐下与双座防重叠）
      pendingPublicBenches.push({ x, y, z, rotY, scale });
      if (addCollider) {
        const hw = 0.96 * scale;
        const hd = 0.34 * scale;
        const c = Math.abs(Math.cos(rotY));
        const s = Math.abs(Math.sin(rotY));
        const ex = hw * c + hd * s;
        const ez = hw * s + hd * c;
        addCollider(x - ex, x + ex, z - ez, z + ez);
      }
      return;
    }

    if (presetId === 'bench_stone') {
      pushInst('unitBox', 'propMatte', x, y + 0.23 * scale, z, 1.85 * scale, 0.46 * scale, 0.52 * scale, stoneColor, { ry: rotY, castShadow: true, receiveShadow: true });
      pushInst('unitBox', 'propMatte', x, y + 0.48 * scale, z, 1.92 * scale, 0.06 * scale, 0.58 * scale, shiftWatercolorShade(stoneColor, 0.16), { ry: rotY, castShadow: false, receiveShadow: true });
      return;
    }

    if (presetId === 'bollard_steel') {
      pushInst('smoothCyl', 'propMetal', x, y + 0.38 * scale, z, 0.065 * scale, 0.76 * scale, 0.065 * scale, 0xaab2bc, { castShadow: false, receiveShadow: true });
      pushInst('smoothCyl', 'propMatte', x, y + 0.64 * scale, z, 0.069 * scale, 0.08 * scale, 0.069 * scale, 0xe8c44a, { castShadow: false });
      return;
    }

    if (presetId === 'bollard_stone') {
      pushInst('smoothCyl', 'propMatte', x, y + 0.06 * scale, z, 0.20 * scale, 0.12 * scale, 0.20 * scale, shiftWatercolorShade(stoneColor, -0.18), { castShadow: false, receiveShadow: true });
      pushInst('smoothSphere', 'propMatte', x, y + 0.30 * scale, z, 0.24 * scale, 0.24 * scale, 0.24 * scale, stoneColor, { castShadow: true, receiveShadow: true });
      return;
    }

    if (presetId === 'bike_rack') {
      // 4 组 U 形单车停放泊架
      pushInst('unitBox', 'propMetal', x, y + 0.03 * scale, z, 2.4 * scale, 0.05 * scale, 0.56 * scale, metalColor, { ry: rotY, castShadow: false, receiveShadow: true });
      for (let i = 0; i < 4; i++) {
        const lx = (-0.9 + i * 0.6) * scale;
        const [px, pz] = toWorld(x, z, rotY, lx, 0);
        pushInst('unitBox', 'propMetal', px, y + 0.38 * scale, pz, 0.06 * scale, 0.70 * scale, 0.48 * scale, 0x7c8692, { ry: rotY, castShadow: false });
      }
      return;
    }

    if (presetId === 'sign_wayfinding') {
      // 中性现代校园导视立牌（深灰钢基座 + 浅米面板 + 顶部色带）
      pushInst('unitBox', 'propMetal', x, y + 0.14 * scale, z, 0.74 * scale, 0.28 * scale, 0.22 * scale, metalColor, { ry: rotY, castShadow: true, receiveShadow: true });
      pushInst('unitBox', 'propMatte', x, y + 1.18 * scale, z, 0.68 * scale, 1.82 * scale, 0.12 * scale, 0x3a526e, { ry: rotY, castShadow: true, receiveShadow: true });
      pushInst('unitBox', 'propMatte', x, y + 1.98 * scale, z, 0.70 * scale, 0.22 * scale, 0.14 * scale, 0xd8b45c, { ry: rotY, castShadow: false });
      return;
    }

    if (presetId === 'railing_water') {
      // 2.4m 滨水安全护栏段
      const span = 2.4 * scale;
      pushInst('unitBox', 'propMetal', x, y + 0.96 * scale, z, span, 0.06 * scale, 0.06 * scale, woodColor, { ry: rotY, castShadow: false });
      pushInst('unitBox', 'propMetal', x, y + 0.52 * scale, z, span, 0.04 * scale, 0.04 * scale, metalColor, { ry: rotY, castShadow: false });
      for (const s of [-1.12, 0, 1.12]) {
        const [px, pz] = toWorld(x, z, rotY, s * scale, 0);
        pushInst('unitBox', 'propMetal', px, y + 0.48 * scale, pz, 0.06 * scale, 0.96 * scale, 0.06 * scale, metalColor, { ry: rotY, castShadow: false });
      }
    }
  }

  // ==================================================
  // C. 公开摆放 API：place / placeLine / placeCluster / flush
  // ==================================================
  function place(presetId, x, y, z, opts = {}) {
    placedCount++;
    const seed = opts.seed ?? placedCount * 17;
    if (presetId === 'broadleaf_camphor') return _buildBroadleafTree(x, y, z, { baseColor: 0x5c9648, ...opts, seed, crownStyle: 'camphor' });
    if (presetId === 'ginkgo_autumn') return _buildBroadleafTree(x, y, z, { baseColor: 0xe3b848, ...opts, seed, crownStyle: 'ginkgo' });
    if (presetId === 'maple_red') return _buildBroadleafTree(x, y, z, { baseColor: 0xcc5848, ...opts, seed, crownStyle: 'camphor' });
    if (presetId === 'pine_conifer') return _buildPineConifer(x, y, z, { ...opts, seed });
    if (presetId === 'weeping_willow') return _buildWeepingWillow(x, y, z, { ...opts, seed });
    if (presetId === 'palm_southern') return _buildPalmSouthern(x, y, z, { ...opts, seed });
    if (presetId.startsWith('shrub_')) return _buildShrub(presetId, x, y, z, { ...opts, seed });
    if (presetId.startsWith('aquatic_')) return _buildAquatic(presetId, x, y, z, { ...opts, seed });
    return _buildProp(presetId, x, y, z, opts);
  }

  /**
   * 沿道路/水岸折线自动等距排布（一键铺设整条路的灯杆、行道树、垃圾桶、阻车桩、绿篱或沿河芦苇！）
   */
  function placeLine(presetId, ptsXZ, { spacing = 12, offsetSide = 0, y = 0, jitter = 0, scaleMin = 0.92, scaleMax = 1.08, seed = 101, ...extraOpts } = {}) {
    if (!Array.isArray(ptsXZ) || ptsXZ.length < 2) return 0;
    const rand = _seededRand(seed);
    let count = 0;
    let carry = spacing * 0.35;
    for (let i = 0; i < ptsXZ.length - 1; i++) {
      const [x0, z0] = ptsXZ[i];
      const [x1, z1] = ptsXZ[i + 1];
      const dx = x1 - x0;
      const dz = z1 - z0;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.1) continue;
      const tx = dx / segLen;
      const tz = dz / segLen;
      const nx = -tz;
      const nz = tx;
      const rotY = Math.atan2(-dz, dx);
      let d = carry;
      while (d <= segLen) {
        const jx = jitter ? (rand() - 0.5) * jitter : 0;
        const jz = jitter ? (rand() - 0.5) * jitter : 0;
        const px = x0 + tx * d + nx * offsetSide + jx;
        const pz = z0 + tz * d + nz * offsetSide + jz;
        const sc = scaleMin + rand() * (scaleMax - scaleMin);
        const py = typeof y === 'function' ? y(px, pz) : y;
        place(presetId, px, py, pz, { ...extraOpts, rotY, scale: sc, seed: seed + count * 13 });
        count++;
        d += spacing;
      }
      carry = d - segLen;
    }
    return count;
  }

  /**
   * 自然群落散点成团（内置 ±15% 随机缩放 + 360° 旋转打破机械感，一键种一簇湿地芦苇、一片荷塘、一片边缘灌木群）
   */
  function placeCluster(presetId, cx, y, cz, { count = 5, radius = 2.6, scaleMin = 0.85, scaleMax = 1.15, seed = 202, ...extraOpts } = {}) {
    const rand = _seededRand(seed + cx * 3.1 + cz * 5.7);
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + rand() * 0.8;
      const rad = Math.sqrt(rand()) * radius;
      const px = cx + Math.cos(ang) * rad;
      const pz = cz + Math.sin(ang) * rad;
      const sc = scaleMin + rand() * (scaleMax - scaleMin);
      const py = typeof y === 'function' ? y(px, pz) : y;
      place(presetId, px, py, pz, { ...extraOpts, rotY: rand() * Math.PI * 2, scale: sc, seed: seed + i * 29 });
    }
    return count;
  }

  // ==================================================
  // E. 第 4 阶段模块化微场景预制件（组合投放 + 靠边吸附 + 去程序化！）
  // ==================================================

  /**
   * 1) 休憩模块：石沿树池 + 乔木 + 1~2 靠背长椅 + 双桶分类垃圾箱 + 庭院灯（成组投放，严禁单品孤立漂浮）
   */
  function placeRestBay(x, y, z, {
    rotY = 0,
    withTree = true,
    treeKind = 'broadleaf_camphor',
    benchCount = 2,
    withLamp = true,
    withTrash = true,
    pitSize = 2.4,
    seed = 301,
  } = {}) {
    const rand = _seededRand(seed + x * 4.3 + z * 2.9);
    const half = pitSize * 0.5;
    const curbH = 0.24;
    const curbT = 0.22;
    // 1. 抬高石材树池四边围沿 + 深褐植土（高出铺装 +24cm 清晰高差，绝不共面）
    for (const s of [-1, 1]) {
      const [wx, wz] = toWorld(x, z, rotY, 0, s * (half - curbT * 0.5));
      pushInst('unitBox', 'propMatte', wx, y + curbH * 0.5, wz, pitSize, curbH, curbT, 0xc8c5be, { ry: rotY, receiveShadow: true });
      const [ex, ez] = toWorld(x, z, rotY, s * (half - curbT * 0.5), 0);
      pushInst('unitBox', 'propMatte', ex, y + curbH * 0.5, ez, curbT, curbH, Math.max(0.2, pitSize - curbT * 2), 0xc8c5be, { ry: rotY, receiveShadow: true });
    }
    pushInst('unitBox', 'propMatte', x, y + (curbH - 0.05) * 0.5, z, Math.max(0.4, pitSize - curbT * 2), curbH - 0.05, Math.max(0.4, pitSize - curbT * 2), 0x5d4b3b, { ry: rotY, castShadow: false, receiveShadow: true });
    if (addCollider) addCollider(x - half, x + half, z - half, z + half);

    if (withTree) {
      const sc = 0.92 + rand() * 0.22;
      place(treeKind, x, y + curbH - 0.06, z, { scale: sc, rotY: rand() * Math.PI * 2, seed: seed + 7 });
    }
    // 2. 紧贴树池两侧布置全校统一公共座椅（背靠树池、面向外侧开阔广场，留足腿部与起身空间！）
    const benchOff = half + 0.58;
    if (benchCount >= 1) {
      const [bx, bz] = toWorld(x, z, rotY, -benchOff, 0);
      place('bench_wood', bx, y, bz, { rotY: rotY - Math.PI * 0.5, scale: 1.0 });
    }
    if (benchCount >= 2) {
      const [bx2, bz2] = toWorld(x, z, rotY, benchOff, 0);
      place('bench_wood', bx2, y, bz2, { rotY: rotY + Math.PI * 0.5, scale: 1.0 });
    }
    if (withTrash) {
      const [tx, tz] = toWorld(x, z, rotY, half + 0.52, half - 0.35);
      place('trash_bin_dual', tx, y, tz, { rotY });
    }
    if (withLamp) {
      const [lx, lz] = toWorld(x, z, rotY, -(half + 0.52), -(half - 0.35));
      place('lamp_garden', lx, y, lz, { rotY });
    }
    placedCount++;
  }

  /**
   * 2) 非机动车划线停放区：靠墙脚/路缘白色实线停车框 + 等距 U 形单车泊架（严格抬离地面 +26mm 零闪烁！）
   */
  function placeBikeParkingBay(x, y, z, {
    rotY = 0,
    length = 8.0,
    depth = 2.2,
    rackCount = 4,
    paintColor = 0xf0f2f4,
  } = {}) {
    const lineH = 0.026;
    const lineW = 0.12;
    const halfL = length * 0.5;
    const halfD = depth * 0.5;
    // 三面/闭合白色标线框（严格避让共面，无投影防杂影）
    for (const s of [-1, 1]) {
      const [lx, lz] = toWorld(x, z, rotY, 0, s * (halfD - lineW * 0.5));
      pushInst('unitBox', 'propMatte', lx, y + lineH * 0.5, lz, length, lineH, lineW, paintColor, { ry: rotY, castShadow: false, receiveShadow: true });
      const [sx, sz] = toWorld(x, z, rotY, s * (halfL - lineW * 0.5), 0);
      pushInst('unitBox', 'propMatte', sx, y + lineH * 0.5, sz, lineW, lineH, Math.max(0.2, depth - lineW * 2), paintColor, { ry: rotY, castShadow: false, receiveShadow: true });
    }
    const n = Math.max(1, Math.round(rackCount));
    const usable = Math.max(1.2, length - 1.6);
    for (let i = 0; i < n; i++) {
      const lx = n === 1 ? 0 : -usable * 0.5 + (i / (n - 1)) * usable;
      const [rx, rz] = toWorld(x, z, rotY, lx, -halfD * 0.18);
      place('bike_rack', rx, y, rz, { rotY, scale: 0.96 });
    }
    placedCount++;
  }

  /**
   * 3) 硬质区抬高石材花箱 / 树池坐凳：不改变大空地硬质属性却大幅提神，自带防腐木坐边与片状染色灌木群！
   */
  function placeRaisedPlanterIsland(x, y, z, {
    rotY = 0,
    w = 4.4,
    d = 1.9,
    h = 0.46,
    withBench = true,
    withTree = false,
    treeKind = 'broadleaf_camphor',
    shrubKind = 'shrub_border',
    seed = 401,
  } = {}) {
    const rand = _seededRand(seed + x * 2.7 + z * 6.1);
    const wallT = 0.24;
    // 深灰勒脚 + 花岗岩主体池壁 + 土壤层
    pushInst('unitBox', 'propMatte', x, y + 0.05, z, w + 0.08, 0.10, d + 0.08, 0x5c6066, { ry: rotY, receiveShadow: true });
    pushInst('unitBox', 'propMatte', x, y + h * 0.5, z, w, h, d, 0xd4cfc4, { ry: rotY, receiveShadow: true });
    pushInst('unitBox', 'propMatte', x, y + h - 0.02, z, Math.max(0.4, w - wallT * 2), 0.08, Math.max(0.4, d - wallT * 2), 0x564536, { ry: rotY, castShadow: false, receiveShadow: true });
    if (withBench) {
      // 长边外沿嵌入式防腐木坐面（坐凳与花池一体化）
      const [bx, bz] = toWorld(x, z, rotY, 0, d * 0.5 + 0.14);
      pushInst('unitBox', 'propMatte', bx, y + h - 0.03, bz, w * 0.84, 0.06, 0.36, 0xa8764b, { ry: rotY, receiveShadow: true });
    }
    if (addCollider) {
      const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
      const ex = (w * 0.5) * c + (d * 0.5) * s;
      const ez = (w * 0.5) * s + (d * 0.5) * c;
      addCollider(x - ex, x + ex, z - ez, z + ez);
    }
    // 池内连续片状灌木群（绝非孤立绿豆！）
    const shrubCnt = Math.max(3, Math.round(w / 0.85));
    for (let i = 0; i < shrubCnt; i++) {
      const lx = -w * 0.36 + (shrubCnt > 1 ? (i / (shrubCnt - 1)) * w * 0.72 : 0);
      const lz = (rand() - 0.5) * (d * 0.24);
      const [sx, sz] = toWorld(x, z, rotY, lx, lz);
      place(shrubKind, sx, y + h - 0.02, sz, { scale: 0.78 + rand() * 0.28, rotY: rand() * Math.PI * 2, seed: seed + i * 19 });
    }
    if (withTree) {
      place(treeKind, x, y + h - 0.04, z, { scale: 0.88 + rand() * 0.18, rotY: rand() * Math.PI * 2, seed: seed + 97 });
    }
    placedCount++;
  }

  /**
   * 4) 路口开口模块：确保斑马线/步径主开口绝对净空，仅在两侧齐平布设阻车石球/钢柱与导视立牌！
   */
  function placeIntersectionModule(x, y, z, {
    rotY = 0,
    openingWidth = 4.6,
    bollardKind = 'bollard_stone',
    sidePairs = 2,
    spacing = 1.35,
    withSign = true,
  } = {}) {
    const startOff = openingWidth * 0.5 + 0.55;
    for (const s of [-1, 1]) {
      for (let i = 0; i < sidePairs; i++) {
        const [bx, bz] = toWorld(x, z, rotY, s * (startOff + i * spacing), 0);
        place(bollardKind, bx, y, bz, { rotY });
      }
    }
    if (withSign) {
      const [sx, sz] = toWorld(x, z, rotY, startOff + sidePairs * spacing + 0.45, -0.45);
      place('sign_wayfinding', sx, y, sz, { rotY });
    }
    placedCount++;
  }

  /**
   * 5) 公园节点广场核心锚点：中心抬高树池坐凳 + 孤植大乔木 + 边缘片状灌木群 + 四向对景长椅，彻底消除“空荡停机坪”！
   */
  function placeNodePlazaAnchor(x, y, z, {
    radius = 2.6,
    treeKind = 'broadleaf_camphor',
    benchCount = 4,
    withShrubs = true,
    seed = 501,
  } = {}) {
    const rand = _seededRand(seed + x * 1.9 + z * 3.7);
    const pitH = 0.44;
    // 圆形抬高石材坐凳树池 + 植土
    pushInst('smoothCyl', 'propMatte', x, y + pitH * 0.5, z, radius, pitH, radius, 0xd4cfc5, { receiveShadow: true });
    pushInst('smoothCyl', 'propMatte', x, y + pitH + 0.02, z, radius - 0.34, 0.06, radius - 0.34, 0x574637, { castShadow: false, receiveShadow: true });
    if (addCollider) addCollider(x - radius, x + radius, z - radius, z + radius);
    // 中心孤植大乔木（尺度自然校准：总高 ~8–11m，绝不超五层楼）
    place(treeKind, x, y + pitH - 0.04, z, { scale: 1.18 + rand() * 0.14, rotY: rand() * Math.PI * 2, seed: seed + 11 });
    if (withShrubs) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rand() * 0.35;
        const r = radius * 0.58;
        place('shrub_border', x + Math.cos(a) * r, y + pitH - 0.02, z + Math.sin(a) * r, {
          scale: 0.72 + rand() * 0.26,
          rotY: rand() * Math.PI * 2,
          seed: seed + 30 + i * 7,
        });
      }
    }
    const bn = Math.max(0, Math.min(4, Math.round(benchCount)));
    for (let i = 0; i < bn; i++) {
      const a = (i / Math.max(1, bn)) * Math.PI * 2 + Math.PI * 0.25;
      const br = radius + 0.62;
      place('bench_wood', x + Math.cos(a) * br, y, z + Math.sin(a) * br, { rotY: -a + Math.PI * 0.5, scale: 0.96 });
    }
    placedCount++;
  }

  /**
   * 6) 疏密对比自然树团（1大 + 2~3小 + 底层贴脚片状灌木群）：内置 ±15% 随机缩放 + 360° 旋转，杜绝撒胡椒面与绿豆灌木！
   */
  function placeTreeClusterNatural(cx, y, cz, {
    mainKind = 'broadleaf_camphor',
    subKind = 'broadleaf_camphor',
    accentKind = 'pine_conifer',
    subCount = 2,
    shrubCount = 5,
    radius = 3.8,
    seed = 601,
  } = {}) {
    const rand = _seededRand(seed + cx * 5.3 + cz * 2.1);
    const getY = (px, pz) => (typeof y === 'function' ? y(px, pz) : y);
    // 1 棵主景大乔木
    place(mainKind, cx, getY(cx, cz), cz, { scale: 1.08 + rand() * 0.15, rotY: rand() * Math.PI * 2, seed: seed + 1 });
    // 2~3 棵错落配景中小乔木
    const nSub = Math.max(1, Math.min(4, Math.round(subCount)));
    for (let i = 0; i < nSub; i++) {
      const a = (i / nSub) * Math.PI * 2 + rand() * 0.9;
      const r = radius * (0.55 + rand() * 0.42);
      const px = cx + Math.cos(a) * r;
      const pz = cz + Math.sin(a) * r;
      const kind = (i === nSub - 1 && accentKind) ? accentKind : subKind;
      place(kind, px, getY(px, pz), pz, { scale: 0.78 + rand() * 0.20, rotY: rand() * Math.PI * 2, seed: seed + 20 + i * 13 });
    }
    // 底层紧贴树脚的片状托脚灌木群（紧聚成片而非草坪孤球）
    for (let i = 0; i < shrubCount; i++) {
      const a = (i / Math.max(1, shrubCount)) * Math.PI * 2 + rand() * 0.5;
      const r = radius * (0.35 + rand() * 0.48);
      const px = cx + Math.cos(a) * r;
      const pz = cz + Math.sin(a) * r;
      place(i % 2 === 0 ? 'shrub_mound' : 'shrub_border', px, getY(px, pz), pz, {
        scale: 0.85 + rand() * 0.30,
        rotY: rand() * Math.PI * 2,
        seed: seed + 70 + i * 11,
      });
    }
    placedCount++;
  }

  /**
   * 7) 全校统一标准规范礼仪模纹花坛 / 抬高石材花箱（唯一推荐方案！严禁再手搓无边石高饱和孤立圆球！）
   * 结构分层（严格防共面 ≥22mm + 全植被 receiveShadow=false 零闪烁）：
   *   ① 四面闭合浅灰花岗岩压边墙（非重叠拼接）+ 微挑浅白石压顶帽石
   *   ② 内沉 4.5cm 深褐种植土层
   *   ③ 连续低矮修剪绿篱外框托底（3阶水彩暖顶冷影，绝非塑料纯色块）
   *   ④ 连续阶梯式低矮模纹花带色块（低饱和和谐校园色盘，主带 + 抬升中脊双层节奏）
   *   ⑤ 表面克制点缀手绘微像素花簇与嫩叶点（近看有细腻像素生机，远看如丝滑水彩花带）
   */
  function placeFormalFlowerBed(x, y, z, {
    rotY = 0,
    length = 6.0,
    width = 1.35,
    curbH = null,
    curbW = 0.16,
    style = 'parterre', // 'parterre' (礼仪地面模纹花坛) | 'planter_box' (抬高石材花箱) | 'mixed_border' (公园连续花境)
    palette = 'ceremonial_coral_gold',
    withHedgeBorder = true,
    withBench = false,
    seed = 701,
  } = {}) {
    const rand = _seededRand(seed + x * 3.7 + z * 5.9);
    const pal = typeof palette === 'string'
      ? (FORMAL_FLOWER_PALETTES[palette] || FORMAL_FLOWER_PALETTES.ceremonial_coral_gold)
      : { ...FORMAL_FLOWER_PALETTES.ceremonial_coral_gold, ...palette };

    const isBox = style === 'planter_box';
    const hCurb = curbH ?? (isBox ? 0.42 : 0.20);
    const wCurb = Math.min(curbW, width * 0.24, length * 0.24);
    const halfL = length * 0.5;
    const halfW = width * 0.5;
    const innerL = Math.max(0.32, length - wCurb * 2);
    const innerW = Math.max(0.32, width - wCurb * 2);

    // 1. 抬高花箱深灰勒脚底座 + 四面非重叠浅灰花岗岩边石 + 顶面浅石压顶收口
    const capH = 0.044;
    const wallH = Math.max(0.08, hCurb - capH);
    const curbWallCol = isBox ? 0xd2cdc4 : 0xc8c4bc;
    const curbCapCol  = isBox ? 0xe1ded7 : 0xdcd9d1;

    if (isBox) {
      // 抬高石材花箱暗影踢脚勒脚
      pushInst('unitBox', 'propMatte', x, y + 0.035, z, length + 0.06, 0.07, width + 0.06, 0x676b70, { ry: rotY, castShadow: false, receiveShadow: true });
    }
    const emitHollowFrame = (frameL, frameW, borderT, botY, segH, colHex, castS = false) => {
      const cy = botY + segH * 0.5;
      const sideInnerW = Math.max(0.08, frameW - borderT * 2);
      for (const s of [-1, 1]) {
        const [fx, fz] = toWorld(x, z, rotY, 0, s * (frameW * 0.5 - borderT * 0.5));
        pushInst('unitBox', 'propMatte', fx, cy, fz, frameL, segH, borderT, colHex, { ry: rotY, castShadow: castS, receiveShadow: true });
        const [ex, ez] = toWorld(x, z, rotY, s * (frameL * 0.5 - borderT * 0.5), 0);
        pushInst('unitBox', 'propMatte', ex, cy, ez, borderT, segH, sideInnerW, colHex, { ry: rotY, castShadow: castS, receiveShadow: true });
      }
    };
    emitHollowFrame(length, width, wCurb, y, wallH, curbWallCol, isBox);
    emitHollowFrame(length + 0.04, width + 0.04, wCurb + 0.025, y + wallH, capH, curbCapCol, false);
    if (isBox && withBench) {
      // 抬高石材花箱一体化防腐木坐面（不改变硬质广场属性且兼顾休憩坐凳功能）
      const [bx, bz] = toWorld(x, z, rotY, 0, halfW + 0.16);
      pushInst('unitBox', 'propMatte', bx, y + hCurb - 0.025, bz, Math.max(0.8, length * 0.86), 0.055, 0.36, 0xa8764b, { ry: rotY, castShadow: false, receiveShadow: true });
    }

    // 2. 内沉深褐种植土层（低出压顶 45mm，彻底零共面）
    const soilTop = y + hCurb - 0.045;
    const soilH = Math.max(0.06, hCurb - 0.055);
    pushInst('unitBox', 'propMatte', x, soilTop - soilH * 0.5, z, innerL - 0.02, soilH, innerW - 0.02, 0x544436, { ry: rotY, castShadow: false, receiveShadow: true });

    // 3. 连续低矮修剪绿篱外框托底（3 阶水彩染色，饱满贴合石沿）
    const hedgeTriad = buildWatercolorTriad(pal.foliage, { litDelta: 0.24, shadowDelta: -0.28 });
    let floralBaseY = soilTop;
    let flL = innerL - 0.06;
    let flW = innerW - 0.06;
    if (withHedgeBorder) {
      const hBaseH = 0.065;
      const hTopH = 0.075;
      pushInst('unitBox', 'hedgeFaceted', x, soilTop + hBaseH * 0.5, z, innerL - 0.03, hBaseH, innerW - 0.03, hedgeTriad.shadow, { ry: rotY, castShadow: false });
      pushInst('unitBox', 'hedgeFaceted', x, soilTop + hBaseH + hTopH * 0.5, z, innerL - 0.06, hTopH, innerW - 0.06, hedgeTriad.mid, { ry: rotY, castShadow: false });
      floralBaseY = soilTop + hBaseH + hTopH; // y + hCurb + 0.095
      const borderInset = Math.min(0.28, innerW * 0.28);
      flL = Math.max(0.26, innerL - borderInset * 1.15);
      flW = Math.max(0.26, innerW - borderInset);
    }

    // 4. 连续低矮阶梯模纹花带色块（主花带 + 抬升中脊花带，彻底杜绝孤立糖果球！）
    const priTriad = buildWatercolorTriad(pal.primary, { litDelta: 0.20, shadowDelta: -0.22 });
    const secTriad = buildWatercolorTriad(pal.secondary, { litDelta: 0.20, shadowDelta: -0.22 });
    const priH = 0.085;
    const priCapH = 0.035;
    pushInst('unitBox', 'hedgeFaceted', x, floralBaseY + priH * 0.5, z, flL, priH, flW, priTriad.mid, { ry: rotY, castShadow: false });
    pushInst('unitBox', 'hedgeFaceted', x, floralBaseY + priH + priCapH * 0.5, z, Math.max(0.20, flL - 0.05), priCapH, Math.max(0.20, flW - 0.05), priTriad.lit, { ry: rotY, castShadow: false });

    const priTopY = floralBaseY + priH + priCapH;
    let crestTopY = priTopY;
    const hasInnerRibbon = flW >= 0.42 && flL >= 0.85;
    const secL = Math.max(0.24, flL - 0.28);
    const secW = Math.max(0.18, flW * 0.46);
    if (hasInnerRibbon) {
      const secH = 0.062;
      pushInst('unitBox', 'hedgeFaceted', x, priTopY + secH * 0.5, z, secL, secH, secW, secTriad.mid, { ry: rotY, castShadow: false });
      pushInst('unitBox', 'hedgeFaceted', x, priTopY + secH + 0.014, z, Math.max(0.20, secL - 0.05), 0.028, Math.max(0.14, secW - 0.04), secTriad.lit, { ry: rotY, castShadow: false });
      crestTopY = priTopY + secH + 0.028;
    }

    // 5. 细腻手绘微像素花瓣与嫩叶点缀（近看有呼吸感像素色块，远看柔和水彩花带）
    const nx = Math.max(3, Math.min(48, Math.round(flL / 0.48)));
    const accentCols = [pal.accent, priTriad.lit, secTriad.lit, hedgeTriad.lit];
    for (let i = 0; i < nx; i++) {
      const frac = (i + 0.5) / nx - 0.5;
      const lx = frac * (flL - 0.16) + (rand() - 0.5) * 0.14;
      // 沿中脊与双侧交替轻点 2 枚微像素小花点
      const lz1 = (rand() - 0.5) * (hasInnerRibbon ? secW * 0.72 : flW * 0.65);
      const [wx1, wz1] = toWorld(x, z, rotY, lx, lz1);
      const s1 = 0.10 + rand() * 0.05;
      pushInst('unitBox', 'hedgeFaceted', wx1, crestTopY + 0.024, wz1, s1 * 1.15, 0.048, s1, accentCols[i % accentCols.length], { ry: rotY + (rand() - 0.5) * 0.6, castShadow: false });

      if (flW >= 0.55) {
        const sideSign = (i % 2 === 0 ? 1 : -1);
        const lz2 = sideSign * (flW * 0.34 + (rand() - 0.5) * 0.08);
        const [wx2, wz2] = toWorld(x, z, rotY, lx, lz2);
        const s2 = 0.095 + rand() * 0.045;
        pushInst('unitBox', 'hedgeFaceted', wx2, priTopY + 0.022, wz2, s2, 0.044, s2 * 1.1, accentCols[(i + 2) % accentCols.length], { ry: rotY + (rand() - 0.5) * 0.5, castShadow: false });
      }
    }

    if (addCollider && isBox) {
      const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
      const ex = halfL * c + halfW * s;
      const ez = halfL * s + halfW * c;
      addCollider(x - ex, x + ex, z - ez, z + ez);
    }
    standardFlowerBeds.push({ x, z, length, width, style });
    placedCount++;
  }

  /**
   * 8) 全校统一硬质区花岗岩树池 / 树篦子（彻底落实“万物皆有根”，禁止树直接长进硬质石砖！）
   */
  function placeTreePit(x, y, z, {
    size = 1.65,
    curbH = 0.14,
    curbW = 0.15,
    rotY = 0,
    withGrate = true,
  } = {}) {
    const half = size * 0.5;
    const inner = Math.max(0.60, size - curbW * 2);
    // 4 面非重叠浅灰花岗岩树池压边
    for (const s of [-1, 1]) {
      const [fx, fz] = toWorld(x, z, rotY, 0, s * (half - curbW * 0.5));
      pushInst('unitBox', 'propMatte', fx, y + curbH * 0.5, fz, size, curbH, curbW, 0xcac6be, { ry: rotY, castShadow: false, receiveShadow: true });
      const [ex, ez] = toWorld(x, z, rotY, s * (half - curbW * 0.5), 0);
      pushInst('unitBox', 'propMatte', ex, y + curbH * 0.5, ez, curbW, curbH, inner, 0xcac6be, { ry: rotY, castShadow: false, receiveShadow: true });
    }
    // 凹槽深褐种植土（低出边石 45mm 零共面）
    const soilH = Math.max(0.05, curbH - 0.045);
    pushInst('unitBox', 'propMatte', x, y + soilH * 0.5, z, inner - 0.02, soilH, inner - 0.02, 0x544436, { ry: rotY, castShadow: false, receiveShadow: true });
    // 可选深铸铁树篦子（留出中心 0.62m 树干呼吸孔）
    if (withGrate && inner >= 1.0) {
      const gy = y + curbH - 0.024;
      const holeHalf = 0.31;
      const stripW = Math.max(0.14, inner * 0.5 - holeHalf);
      for (const s of [-1, 1]) {
        const [gx, gz] = toWorld(x, z, rotY, 0, s * (holeHalf + stripW * 0.5));
        pushInst('unitBox', 'propMetal', gx, gy, gz, inner - 0.06, 0.022, stripW - 0.04, 0x4b5158, { ry: rotY, castShadow: false, receiveShadow: true });
        const [sx, sz] = toWorld(x, z, rotY, s * (holeHalf + stripW * 0.5), 0);
        pushInst('unitBox', 'propMetal', sx, gy, sz, stripW - 0.04, 0.022, holeHalf * 2, 0x4b5158, { ry: rotY, castShadow: false, receiveShadow: true });
      }
    }
    treePitCenters.push({ x, z, size });
    placedCount++;
  }

  function flush() {
    let drawCalls = 0;
    let totalInstances = 0;
    let foliageShadowViolations = 0;
    const tmpColor = new THREE.Color();

    for (const b of buckets.values()) {
      const n = b.items.length;
      if (!n) continue;
      const inst = new THREE.InstancedMesh(GEO[b.geoKey], MAT[b.matKey], n);
      inst.name = `${name}_${b.matKey}_${b.geoKey}`;
      inst.castShadow = b.castShadow;
      inst.receiveShadow = b.receiveShadow;
      inst.userData.noBuildingFade = true;
      if (MAT[b.matKey].userData._campus3to2Patched && inst.receiveShadow) {
        foliageShadowViolations++;
      }
      for (let i = 0; i < n; i++) {
        inst.setMatrixAt(i, b.items[i].matrix);
        tmpColor.setHex(b.items[i].color);
        inst.setColorAt(i, tmpColor);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
      drawCalls++;
      totalInstances += n;
    }

    if (pendingPublicBenches.length) {
      addCampusBenchesBatch(group, pendingPublicBenches, {
        name: `${name}_PublicBenches`,
        castShadow: true,
      });
      drawCalls += 2;
      totalInstances += pendingPublicBenches.length * 2;
    }

    const stats = {
      placedPrefabs: placedCount,
      drawCalls,
      totalInstances,
      foliageShadowViolations,
      treePitCount: treePitCenters.length,
      standardFlowerBedCount: standardFlowerBeds.length,
    };
    group.userData.prefabStats = stats;
    group.userData.treePitCenters = treePitCenters;
    group.userData.standardFlowerBeds = standardFlowerBeds;
    return { group, stats };
  }

  return {
    group,
    place,
    placeLine,
    placeCluster,
    placeRestBay,
    placeBikeParkingBay,
    placeRaisedPlanterIsland,
    placeFormalFlowerBed,
    placeTreePit,
    placeIntersectionModule,
    placeNodePlazaAnchor,
    placeTreeClusterNatural,
    flush,
  };
}
