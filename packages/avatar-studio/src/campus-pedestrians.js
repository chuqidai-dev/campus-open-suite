import * as THREE from '../../../vendor/three/build/three.module.js';
import { createPixelHuman3D, buildCampusOutfit, applyStridePose, applyActionPose, applyNoseCoverOverlay, applySnowHitOverlay, resetNeutralPose, smoothYaw } from './character.js';

/**
 * 北航学院路校区 · 全校动态低模行人系统（v14.6）
 * - 100% 复用运动场同款 createPixelHuman3D 分节低模角色（~1.75m 身高、双节肘/膝、分层发型/鸭舌帽/毛线帽、书包、白底球鞋）
 * 与 applyStridePose / smoothYaw 步态动画体系；
 * - 全校 12 大核心片区共 ~92 名师生行人：
 * 1. 单人通勤漫步（校园中路白杨大道、校园南路、校园北路、校园东/西路、公寓核心区、1/2 & 3/4 号楼拱门连廊等）；
 * 2. 结伴同行同学（双人并肩漫步 + 周期性转头轻聊，拉满校园烟火气）；
 * 3. 立体高程漫步（自动调用 campus.getGroundY(x,z)：真实拾级上下新主楼 24 级彩绘大台阶与 3.60m 二层平台、
 * 上下北区 15/13 公寓 -4.20m 负一层下沉花境大台阶、登上海棠咖啡露台）；
 * 4. 校园慢跑者（运动短袖/短裤 + 屈肘屈膝奔跑步态，沿东路、南路、老主楼西路、西路晨跑）；
 * 5. 景观点停驻交谈小组（求是广场图书馆前、绿园中心雪松、老主楼前广场、新主楼二层平台、海棠咖啡、8公寓南内院、北区B1下沉广场）；
 * - 性能保障：共享几何/材质池 + 轻量脚底投影盘 + 基于 controls.target 距离的三级 LOD（>440m 雾外隐藏、210~440m 降频更新、<=210m 满帧丝滑）。
*/

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 精选 34 套北航校园路人穿搭池：覆盖全部 13 种版型剪影（连帽卫衣+百褶裙、渔夫帽工装外套、毛领飞行员夹克、
// 水手服、运动发带卫衣、科研白大褂、格纹衬衫+双肩包、拼色冲锋衣、牛仔外套叠穿、丸子头麻花毛衣+3D围巾、
// 丁香紫/奶白针织衫、焦糖针织开衫+百褶裙、蓝白/酒红棒球服）+ 丰富校园和谐配色；
// 固定 34+6=40 套精选贴图 100% 命中 LRU 贴图池（零重复销毁、显存极低、60FPS 无损）
const PEDESTRIAN_CASUAL_WARDROBE = [
  // #1 连帽卫衣 + 百褶裙 / 双马尾（4 配色）
  { hdCharId: 1, customShirtColor: '#c83846', customPantsColor: '#2c3858', backpack: true, packColor: '#374659' },
  { hdCharId: 1, customShirtColor: '#4f9c7a', customPantsColor: '#2b3240', customHairColor: '#241d1a', backpack: false },
  { hdCharId: 1, customShirtColor: '#e8e0d0', customPantsColor: '#5a3822', customHairColor: '#4a2e1d', backpack: true, packColor: '#6e4f3a' },
  { hdCharId: 1, customShirtColor: '#d87a8c', customPantsColor: '#2c3858', customHairColor: '#1f1c20', backpack: false },

  // #2 渔夫帽工装外套 + 眼镜（3 配色）
  { hdCharId: 2, customShirtColor: '#5a6b42', customPantsColor: '#9c8c68', backpack: true, packColor: '#4c563a' },
  { hdCharId: 2, customShirtColor: '#3a3d46', customPantsColor: '#c4b496', customHairColor: '#24201c', backpack: true, packColor: '#2b303a' },
  { hdCharId: 2, customShirtColor: '#a66c38', customPantsColor: '#344156', customHairColor: '#524432', backpack: false },

  // #3 毛线帽 + 3D 翻毛领飞行员夹克（3 配色）
  { hdCharId: 3, customShirtColor: '#6e442c', customPantsColor: '#3b2a20', backpack: true, packColor: '#4a3528' },
  { hdCharId: 3, customShirtColor: '#263c68', customPantsColor: '#252930', customHairColor: '#c4493b', backpack: false },
  { hdCharId: 3, customShirtColor: '#426b54', customPantsColor: '#5c5346', customHairColor: '#c88c32', backpack: true, packColor: '#3e5c52' },

  // #4 高马尾学院水手服 + 百褶裙（3 配色）
  { hdCharId: 4, customShirtColor: '#a4cce8', customPantsColor: '#263654', backpack: true, packColor: '#354054' },
  { hdCharId: 4, customShirtColor: '#f2f4f6', customPantsColor: '#263654', customHairColor: '#382318', backpack: false },
  { hdCharId: 4, customShirtColor: '#e8e0d0', customPantsColor: '#7a2838', customHairColor: '#1f1c20', backpack: true, packColor: '#6e4f3a' },

  // #5 运动发带拉链卫衣 + 百褶裙（2 配色）
  { hdCharId: 5, customShirtColor: '#ecc434', customPantsColor: '#284fa4', backpack: false },
  { hdCharId: 5, customShirtColor: '#3a8a9c', customPantsColor: '#263c68', customHairColor: '#382318', backpack: true, packColor: '#374659' },

  // #6 眼镜科研白大褂（2 配色，高辨识度北航科研学霸）
  { hdCharId: 6, customShirtColor: '#f2f4f6', customPantsColor: '#363c48', backpack: true, packColor: '#2b303a' },
  { hdCharId: 6, customShirtColor: '#f2f4f6', customPantsColor: '#263c68', customHairColor: '#382318', backpack: false },

  // #7 格纹衬衫 + 双肩包（4 配色）
  { hdCharId: 7, customShirtColor: '#3a78c4', customPantsColor: '#2e4060', backpack: true, packColor: '#323842' },
  { hdCharId: 7, customShirtColor: '#9e3f49', customPantsColor: '#252930', customHairColor: '#2b221e', backpack: true, packColor: '#374659' },
  { hdCharId: 7, customShirtColor: '#426b54', customPantsColor: '#5c5346', customHairColor: '#3a2b22', backpack: true, packColor: '#6e4f3a' },
  { hdCharId: 7, customShirtColor: '#d4682c', customPantsColor: '#2b3a54', customHairColor: '#1f1d20', backpack: true, packColor: '#2b303a' },

  // #8 寸头拼色冲锋衣（3 配色）
  { hdCharId: 8, customShirtColor: '#2b3e58', customPantsColor: '#242c38', backpack: true, packColor: '#2e3540' },
  { hdCharId: 8, customShirtColor: '#3a8a9c', customPantsColor: '#2a3342', backpack: false },
  { hdCharId: 8, customShirtColor: '#d85c48', customPantsColor: '#252930', backpack: true, packColor: '#374659' },

  // #9 复古牛仔外套叠穿白卫衣（3 配色）
  { hdCharId: 9, customShirtColor: '#7ca4cc', customPantsColor: '#dcd5c4', backpack: false },
  { hdCharId: 9, customShirtColor: '#3f5f8a', customPantsColor: '#252930', customHairColor: '#1f1d20', backpack: true, packColor: '#4d5b70' },
  { hdCharId: 9, customShirtColor: '#c4b496', customPantsColor: '#344156', customHairColor: '#473326', backpack: true, packColor: '#6e4f3a' },

  // #10 丸子头麻花针织毛衣 + 3D 暖色围巾（2 配色）
  { hdCharId: 10, customShirtColor: '#ede6d8', customPantsColor: '#5c8ab8', backpack: false },
  { hdCharId: 10, customShirtColor: '#8cb8d8', customPantsColor: '#3a3d46', customHairColor: '#241e1c', backpack: true, packColor: '#6c5a48' },

  // #11 温柔针织开衫 + 长发（2 配色）
  { hdCharId: 11, customShirtColor: '#b496d4', customPantsColor: '#383a44', backpack: false },
  { hdCharId: 11, customShirtColor: '#4f9c7a', customPantsColor: '#e8e0d0', customHairColor: '#4a2e1d', backpack: true, packColor: '#6e4f3a' },

  // #12 焦糖/酒红针织开衫 + 发卡 + 百褶裙（2 配色）
  { hdCharId: 12, customShirtColor: '#a66c38', customPantsColor: '#2c4260', backpack: true, packColor: '#c8a878' },
  { hdCharId: 12, customShirtColor: '#7a2838', customPantsColor: '#252930', customHairColor: '#1f1c20', backpack: false },

  // #0 北航蓝白/酒红棒球服（仅占 2/34 ≈ 6%，再也不会满街撞衫）
  { hdCharId: 0, customShirtColor: '#2d68c4', customPantsColor: '#2b3a54', backpack: true, packColor: '#374659' },
  { hdCharId: 0, customShirtColor: '#7a2838', customPantsColor: '#252930', customHairColor: '#7a2838', backpack: false },
];

const SPORT_SHIRTS = [
  { shirt: '#2b66c4', stripe: '#f2f4f8', pants: '#25324a', hairStyle: 'cap', cap: '#244d8f' },
  { shirt: '#d44c3c', stripe: '#fff4e6', pants: '#232833', hairStyle: 'short', cap: '#b84238' },
  { shirt: '#2f8a74', stripe: '#eef7f4', pants: '#222b36', hairStyle: 'ponytail', cap: '#335d49' },
  { shirt: '#e6a832', stripe: '#22334f', pants: '#262d38', hairStyle: 'cap', cap: '#2e3440' },
  { shirt: '#e8ecf2', stripe: '#2b5ca8', pants: '#2b3545', hairStyle: 'bob_band', cap: '#244d8f' },
  { shirt: '#6a58a8', stripe: '#f2f0fa', pants: '#242936', hairStyle: 'short', cap: '#2e3440' },
];

function pickOutfit(rnd, isJogger = false, avoidCharIds = null) {
  if (isJogger) {
    const sp = SPORT_SHIRTS[Math.floor(rnd() * SPORT_SHIRTS.length)];
    return {
      hdCharId: 0,
      shirtColor: sp.shirt,
      sleeveColor: sp.shirt,
      stripeColor: sp.stripe,
      pantsColor: sp.pants,
      hairColor: '#241e1c',
      hairStyle: sp.hairStyle,
      capColor: sp.cap,
      shoeColor: '#2a3240',
      skinColor: '#f1c7a2',
      shorts: true,
      shortSleeve: true,
      backpack: false,
      ambientNpc: true,
    };
  }

  let spec = PEDESTRIAN_CASUAL_WARDROBE[Math.floor(rnd() * PEDESTRIAN_CASUAL_WARDROBE.length)];
  if (avoidCharIds && avoidCharIds.size > 0) {
    for (let tries = 0; tries < 10; tries++) {
      const cand = PEDESTRIAN_CASUAL_WARDROBE[Math.floor(rnd() * PEDESTRIAN_CASUAL_WARDROBE.length)];
      if (!avoidCharIds.has(cand.hdCharId)) {
        spec = cand;
        break;
      }
    }
  }

  const full = buildCampusOutfit(spec.hdCharId, {
    customHairColor: spec.customHairColor || '',
    customShirtColor: spec.customShirtColor || '',
    customPantsColor: spec.customPantsColor || '',
  });
  return {
    ...full,
    backpack: spec.backpack ?? full.backpack,
    packColor: spec.packColor || full.packColor,
    ambientNpc: true,
  };
}

// ========================
// 全校经碰撞盒/水体/高程校验的行人路径与景观点清单
// ========================
export const CAMPUS_PEDESTRIAN_ROUTES = [
  // ---- 1. 校园中路 · 白杨林荫大道 (校准至 World Z=-336.85，北人行道 5.08m / 南人行道 2.78m) ----
  { id: 'middle_n_west',  mode: 'pair', pts: [[-130.5, -343.8], [-78.0, -343.8], [-22.6, -343.8], [40.0, -343.8], [102.2, -343.8]], speed: 1.50, t0: 0.12 },
  { id: 'middle_n_solo',  mode: 'walk', pts: [[102.2, -343.5], [30.0, -343.5], [-45.0, -343.5], [-130.5, -343.5]], speed: 1.72, t0: 0.48 },
  { id: 'middle_s_pair',  mode: 'pair', pts: [[98.0, -331.2], [45.0, -331.2], [-22.6, -331.2], [-80.0, -331.2], [-132.0, -331.2]], speed: 1.48, t0: 0.25 },
  { id: 'middle_s_solo1', mode: 'walk', pts: [[-132.0, -331.0], [-68.0, -331.0], [10.0, -331.0], [96.0, -331.0]], speed: 1.82, t0: 0.68 },
  { id: 'middle_gate_w',  mode: 'walk', pts: [[-153.0, -343.6], [-142.2, -343.6], [-130.0, -343.6], [-112.0, -343.6]], speed: 1.62, t0: 0.35 },
  { id: 'middle_e_pair',  mode: 'pair', pts: [[268.0, -341.5], [336.0, -341.5], [405.0, -341.5], [454.0, -341.5]], speed: 1.52, t0: 0.30 },
  { id: 'middle_e_solo',  mode: 'walk', pts: [[454.0, -334.5], [385.0, -334.5], [320.0, -334.5], [268.0, -334.5]], speed: 1.76, t0: 0.62 },

  // ---- 2. 绿园 (整体北移 -56m + 东侧 5.20m 宽人行道 World X∈[99.8, 105.0]) ----
  { id: 'green_axis_pair', mode: 'pair', pts: [[-22.6, -302.0], [-22.6, -338.0], [-22.6, -366.0], [-22.6, -398.5]], speed: 1.40, t0: 0.22 },
  { id: 'green_axis_solo', mode: 'walk', pts: [[-22.6, -398.5], [-22.6, -371.0], [-22.6, -338.0], [-22.6, -306.0]], speed: 1.58, t0: 0.70 },
  { id: 'green_se_walk',   mode: 'walk', pts: [[94.5, -343.6], [102.3, -343.6], [102.3, -395.0], [102.3, -460.0]], speed: 1.48, t0: 0.15 },
  { id: 'green_w_stroll',  mode: 'walk', pts: [[-105.0, -344.2], [-65.0, -344.2], [-28.0, -344.2]], speed: 1.55, t0: 0.55 },

  // ---- 3. 图书馆 & 求是广场（严格对齐校园中路 Z=-338、步行区西2门/求是广场 Z=-301.5 与南移归位后的六号楼） ----
  { id: 'lib_ns_pair',   mode: 'pair', pts: [[179.0, -346.0], [179.0, -301.5], [179.0, -264.0]], speed: 1.45, t0: 0.28 },
  { id: 'lib_ew_solo1',  mode: 'walk', pts: [[121.8, -338.0], [160.0, -338.0], [200.0, -338.0], [236.0, -338.0]], speed: 1.66, t0: 0.18 },
  { id: 'lib_ew_solo2',  mode: 'walk', pts: [[236.0, -301.5], [198.0, -301.5], [160.0, -301.5], [126.8, -301.5]], speed: 1.56, t0: 0.72 },

  // ---- 4. 老主楼群 / 老东门 / 晨读园 / 静园 (整体北移 -56m) ----
  { id: 'oldmain_ax_n',  mode: 'pair', pts: [[384.0, -414.8], [428.0, -414.8], [476.0, -414.8]], speed: 1.48, t0: 0.34 },
  { id: 'oldmain_ax_s',  mode: 'walk', pts: [[476.0, -405.2], [430.0, -405.2], [384.0, -405.2]], speed: 1.68, t0: 0.52 },
  { id: 'oldmain_west',  mode: 'walk', pts: [[264.9, -468.0], [264.9, -410.0], [264.9, -348.0]], speed: 1.64, t0: 0.20 },
  { id: 'oldmain_jog',   mode: 'jog',  pts: [[266.2, -350.0], [266.2, -410.0], [266.2, -470.0]], speed: 3.05, t0: 0.65 },
  { id: 'morning_gdn',   mode: 'walk', pts: [[248.5, -440.0], [248.5, -410.0], [248.5, -378.0]], speed: 1.38, t0: 0.40 },

  // ---- 5. 校园北路 & 东北教学区 (整体北移 -56m) ----
  { id: 'north_rd_w',    mode: 'pair', pts: [[-138.0, -481.2], [-60.0, -481.2], [30.0, -481.2], [104.0, -481.2]], speed: 1.54, t0: 0.22 },
  { id: 'north_rd_m',    mode: 'walk', pts: [[118.0, -491.6], [135.5, -491.6], [136.0, -487.2], [182.0, -487.2], [255.0, -487.2], [336.0, -487.2]], speed: 1.75, t0: 0.45 },
  { id: 'north_rd_e',    mode: 'walk', pts: [[445.0, -481.0], [390.0, -481.0], [336.0, -481.0], [275.0, -481.0]], speed: 1.68, t0: 0.72 },
  { id: 'bldg12_arch',   mode: 'walk', pts: [[336.0, -344.0], [336.0, -320.0], [336.0, -295.0]], speed: 1.60, t0: 0.30 },
  { id: 'bldg34_arch',   mode: 'walk', pts: [[336.0, -485.0], [364.0, -485.0], [393.0, -485.0], [425.0, -485.0]], speed: 1.58, t0: 0.58 },

  // ---- 6. 北区宿舍 / 15-13公寓 B1 下沉花境大台阶 / 新北食堂 (整体北移 -56m) ----
  { id: 'ncanteen_w',    mode: 'pair', pts: [[-79.0, -596.0], [-79.0, -552.0], [-79.0, -501.0]], speed: 1.48, t0: 0.35 },
  { id: 'dorm15_east',   mode: 'walk', pts: [[38.5, -592.0], [38.5, -552.0], [38.5, -501.0]], speed: 1.64, t0: 0.25 },
  { id: 'sunken_stairs1', mode: 'walk', pts: [[-51.6, -546.0], [-36.0, -546.0], [-22.0, -546.0], [-6.0, -546.0], [10.5, -546.0]], speed: 1.42, t0: 0.18 },
  { id: 'sunken_stairs2', mode: 'walk', pts: [[10.5, -544.2], [-8.0, -544.2], [-22.0, -544.2], [-38.0, -544.2], [-51.6, -544.2]], speed: 1.50, t0: 0.66 },

  // ---- 7. 学生公寓核心区 / 知行楼 / 南区食堂 / 21-6银杏道 / 8公寓 (v16.0 宽敞展开) ----
  // 穿行 11 公寓八角切角穿楼门洞，（-294 -> -124）
  { id: 'dorm_axis_pair', mode: 'pair', pts: [[-22.0, -294.0], [-22.0, -242.0], [-22.0, -168.0], [-22.0, -124.0]], speed: 1.50, t0: 0.26 },
  { id: 'dorm_axis_solo', mode: 'walk', pts: [[-22.0, -124.0], [-22.0, -168.0], [-22.0, -242.0], [-22.0, -294.0]], speed: 1.72, t0: 0.74 },
  // 宿舍—知行南北大道（贴合西移后的知行楼西沿 X=50.3 与 7/21公寓东沿 X=44.6~46.0 之间）
  { id: 'zhixing_ns_pair', mode: 'pair', pts: [[47.6, -300.0], [47.6, -248.0], [47.6, -196.0], [47.6, -158.0]], speed: 1.52, t0: 0.30 },
  { id: 'zhixing_ns_solo', mode: 'walk', pts: [[48.9, -160.0], [48.9, -218.0], [48.9, -296.0]], speed: 1.70, t0: 0.62 },
  // 知行楼—南区食堂（第二食堂）贯通东西干道
  { id: 'zhixing_ew_solo', mode: 'walk', pts: [[48.0, -225.3], [78.0, -225.3], [107.0, -225.3]], speed: 1.62, t0: 0.44 },
  // 21/6 公寓金秋银杏步行道
  { id: 'ginkgo_21_6',     mode: 'walk', pts: [[-3.0, -229.4], [20.0, -229.4], [44.0, -229.4]], speed: 1.44, t0: 0.50 },
  // 8/10/9公寓南侧 ↔ 知行楼/7/3公寓北侧 贯通东西向主路（Z = -301.6）
  { id: 'dorm8_lane',      mode: 'pair', pts: [[48.0, -301.6], [76.0, -301.6], [102.0, -301.6]], speed: 1.48, t0: 0.24 },
  { id: 'dorm9_10_ew',     mode: 'walk', pts: [[-78.0, -301.6], [-22.6, -301.6], [46.0, -301.6]], speed: 1.66, t0: 0.58 },
  // 5公寓东侧物美人行道（沿 R=9.9m 圆角人行道平滑转弯）、北街宽阔车行道、合一楼东街 & 独立「物美室内空间」
  { id: 'dorm5_east_walk', mode: 'pair', pts: [[103.0, -160.0], [103.0, -144.0], [103.0, -133.8], [98.6, -126.8]], speed: 1.50, t0: 0.35 },
  { id: 'dorm5_north_stroll', mode: 'walk', pts: [[40.0, -159.3], [72.5, -159.3], [102.0, -159.3]], speed: 1.52, t0: 0.25 },
  { id: 'heyi_east_walk', mode: 'pair', pts: [[-98.4, -290.0], [-98.4, -235.0], [-98.4, -165.0]], speed: 1.50, t0: 0.30 },
  { id: 'wumart_interior_walk', mode: 'walk', pts: [[1269.0, -118.0], [1280.0, -118.0], [1290.5, -118.0], [1290.5, -128.0], [1290.5, -118.0], [1269.0, -118.0]], speed: 1.25, t0: 0.15 },

  // ---- 8. 校园南路 (v16.0: Z=-116，串联 1公寓闸机 / 操场北运动区 / 11公寓 / 体育馆 / 九号楼 / 如心楼 / 逸夫馆 / 航博 / 晨兴 / 新主楼 / 东门) ----
  { id: 'south_rd_w_n',   mode: 'pair', pts: [[-144.0, -120.8], [-98.0, -120.8], [-45.0, -120.8], [20.0, -120.8], [88.0, -120.8]], speed: 1.52, t0: 0.16 },
  { id: 'south_rd_w_s',   mode: 'walk', pts: [[88.0, -113.2], [35.0, -113.2], [-32.0, -113.2], [-82.0, -113.2]], speed: 1.70, t0: 0.58 },
  { id: 'south_rd_m_pair', mode: 'pair', pts: [[136.0, -126.8], [185.0, -126.8], [248.0, -126.8], [290.0, -126.8]], speed: 1.50, t0: 0.32 },
  { id: 'south_rd_e_pair', mode: 'pair', pts: [[312.0, -111.8], [379.0, -111.8], [436.0, -111.8], [474.0, -111.8]], speed: 1.54, t0: 0.22 },
  { id: 'south_rd_e_solo', mode: 'walk', pts: [[474.0, -120.4], [415.0, -120.4], [355.0, -120.4], [285.0, -120.4]], speed: 1.78, t0: 0.64 },
  { id: 'south_rd_jog',    mode: 'jog',  pts: [[128.0, -111.2], [210.0, -111.2], [295.0, -111.2], [379.0, -111.2]], speed: 3.15, t0: 0.45 },

  // ---- 9. 新主楼 24 级彩绘大台阶 & 3.60m 二层平台（整体北移 -14m） ----
  { id: 'newmain_steps_p', mode: 'pair', pts: [[377.5, -82.0], [377.5, -62.0], [377.5, -38.0], [377.5, 2.0]], speed: 1.42, t0: 0.24 },
  { id: 'newmain_steps_s', mode: 'walk', pts: [[381.0, 6.0], [381.0, -38.0], [381.0, -62.0], [381.0, -82.0]], speed: 1.56, t0: 0.66 },
  { id: 'newmain_deck_ew', mode: 'walk', pts: [[352.0, -12.0], [379.0, -12.0], [406.0, -12.0]], speed: 1.46, t0: 0.42 },

  // ---- 10. 体育馆/游泳馆广场、东区步行道、海棠园咖啡露台 & 航天博物馆前 ----
  { id: 'gym_plaza_pair',  mode: 'pair', pts: [[134.0, -90.0], [176.0, -90.0], [228.0, -90.0]], speed: 1.48, t0: 0.28 },
  { id: 'gym_drive_solo',  mode: 'walk', pts: [[163.5, -108.0], [163.5, -86.0], [202.0, -86.0]], speed: 1.62, t0: 0.60 },
  { id: 'east_research_w', mode: 'walk', pts: [[247.77, -320.0], [247.77, -220.0], [247.77, -122.0]], speed: 1.66, t0: 0.38 },
  { id: 'bldg12_south_ew', mode: 'walk', pts: [[254.0, -293.5], [336.0, -293.5], [448.0, -293.5]], speed: 1.68, t0: 0.55 },
  { id: 'haitang_walk',    mode: 'walk', pts: [[255.0, -239.2], [267.0, -239.2], [278.0, -239.2]], speed: 1.38, t0: 0.30 },
  { id: 'museum_front',    mode: 'walk', pts: [[300.0, -125.5], [324.0, -125.5], [346.0, -125.5]], speed: 1.52, t0: 0.48 },

  // ---- 11. 校园东路 (X=112) & 校园西路 (X=-156) & 南边界路 (Z=100) ----
  { id: 'east_rd_n_pair',  mode: 'pair', pts: [[116.5, -468.0], [116.5, -346.0], [116.5, -220.0], [116.5, -140.0]], speed: 1.54, t0: 0.20 },
  { id: 'east_rd_s_solo1', mode: 'walk', pts: [[107.2, -92.0], [107.2, 0.0], [107.2, 88.0]], speed: 1.68, t0: 0.42 },
  { id: 'east_rd_s_jog',   mode: 'jog',  pts: [[116.8, 90.0], [116.8, 0.0], [116.8, -92.0]], speed: 3.20, t0: 0.15 },
  { id: 'west_rd_n_solo',  mode: 'walk', pts: [[-152.2, -468.0], [-152.2, -348.0], [-152.2, -180.0]], speed: 1.66, t0: 0.33 },
  { id: 'west_rd_s_jog',   mode: 'jog',  pts: [[-152.2, -98.0], [-152.2, 10.0], [-152.2, 92.0]], speed: 3.00, t0: 0.58 },
  { id: 'south_cross_ew',  mode: 'walk', pts: [[124.0, 100.0], [266.0, 100.0], [380.0, 100.0], [456.0, 100.0]], speed: 1.68, t0: 0.36 },
];

// 景观点三两停驻轻聊的同学小组
export const CAMPUS_CHAT_CLUSTERS = [
  { id: 'chat_library',  members: [{ x: 173.2, z: -343.5 }, { x: 174.6, z: -343.0 }] },
  { id: 'chat_green',    members: [{ x: -21.2, z: -400.6 }, { x: -22.8, z: -400.2 }] },
  { id: 'chat_oldmain',  members: [{ x: 381.2, z: -402.5 }, { x: 382.5, z: -403.4 }] },
  { id: 'chat_newmain',  members: [{ x: 385.5, z: -28.2 }, { x: 386.9, z: -29.1 }] }, // 二层平台 Y=3.60m!
  { id: 'chat_haitang',  members: [{ x: 271.8, z: -196.2 }, { x: 273.0, z: -197.0 }] }, // 海棠咖啡露台!
  { id: 'chat_dorm8',    members: [{ x: 84.3, z: -309.0 }, { x: 85.7, z: -308.6 }] },
  { id: 'chat_sunken',   members: [{ x: -16.8, z: -553.4 }, { x: -15.4, z: -554.2 }] }, // 北区B1下沉花境 Y=-4.20m!
  { id: 'chat_gym',      members: [{ x: 207.5, z: -91.2 }, { x: 209.0, z: -90.8 }] },
];

function computePolylineMeta(pts, loop = false) {
  const segs = [];
  let total = 0;
  const n = loop ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1e-4;
    segs.push({
      ax: a[0], az: a[1],
      bx: b[0], bz: b[1],
      dx: dx / len, dz: dz / len,
      nx: -dz / len, nz: dx / len, // 左侧法向（用于双人并肩横向偏移）
      len,
      start: total,
    });
    total += len;
  }
  return { segs, total: Math.max(total, 1e-4), loop };
}

function samplePolyline(meta, dist, latOffset = 0, reverse = false) {
  let d = dist;
  if (meta.loop) {
    d = ((d % meta.total) + meta.total) % meta.total;
  } else {
    d = THREE.MathUtils.clamp(d, 0, meta.total);
  }
  let seg = meta.segs[meta.segs.length - 1];
  for (let i = 0; i < meta.segs.length; i++) {
    if (d <= meta.segs[i].start + meta.segs[i].len) {
      seg = meta.segs[i];
      break;
    }
  }
  const u = THREE.MathUtils.clamp((d - seg.start) / seg.len, 0, 1);
  const dirSign = reverse ? -1 : 1;
  const vx = seg.dx * dirSign;
  const vz = seg.dz * dirSign;
  const x = seg.ax + (seg.bx - seg.ax) * u + seg.nx * latOffset;
  const z = seg.az + (seg.bz - seg.az) * u + seg.nz * latOffset;
  const yaw = Math.atan2(vx, vz);
  return { x, z, yaw };
}

// 全校行人全面接入 character.js 的 12 层「真实人形平面投影水彩影」系统
const LEG_LEN_BASE = 11.6 * 0.055 * 0.94; // 0.5997m：与 character.js 精准同步的单腿髋-鞋底长

export class CampusPedestrians {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.getGroundY = options.getGroundY || (() => 0.08);
    this.group = new THREE.Group();
    this.group.name = 'Campus_Pedestrians_Group';
    this.walkers = [];
    this.chatters = [];
    this.frameCount = 0;

    const rnd = mulberry32(20261125);

    // 1. 生成全校行走/结伴/慢跑行人
    for (const route of CAMPUS_PEDESTRIAN_ROUTES) {
      const meta = computePolylineMeta(route.pts, !!route.loop);
      const isJog = route.mode === 'jog';
      const offsets = route.mode === 'pair' ? [-0.46, 0.46] : [0];
      const baseDist = ((route.t0 ?? rnd()) * meta.total);

      const usedInPair = new Set();
      offsets.forEach((latOff, slotIdx) => {
        const outfit = pickOutfit(rnd, isJog, usedInPair);
        if (typeof outfit.hdCharId === 'number') usedInPair.add(outfit.hdCharId);
        const human = createPixelHuman3D(outfit);
        const root = new THREE.Group();
        const scale = 0.94 + rnd() * 0.11; // 1.65m ~ 1.84m 自然身高微差
        human.scale.setScalar(scale);
        human.userData.worldAnchor = root;
        root.add(human);

        const sample = samplePolyline(meta, baseDist, latOff, false);
        const gy = this.getGroundY(sample.x, sample.z);
        root.position.set(sample.x, gy, sample.z);
        root.rotation.y = sample.yaw;
        this.group.add(root);

        this.walkers.push({
          id: `${route.id}_${slotIdx}`,
          root,
          human,
          limbs: human.userData.limbs,
          scale,
          meta,
          isJog,
          isPair: route.mode === 'pair',
          pairSide: latOff < 0 ? -1 : 1,
          latOff,
          speed: route.speed,
          dist: baseDist,
          y: gy,
          dir: 1, // +1 正向 / -1 折返（非 loop 路径）
          yaw: sample.yaw,
          phase: rnd() * Math.PI * 2 + slotIdx * 0.95,
          moveBlend: 1,
          seed: rnd() * 20,
          pauseTimer: 0,
          talkTimer: 0,
          talkYaw: sample.yaw,
        });
      });
    }

    // 2. 生成景观点停驻轻聊的同学小组
    for (const cluster of CAMPUS_CHAT_CLUSTERS) {
      const cx = cluster.members.reduce((s, m) => s + m.x, 0) / cluster.members.length;
      const cz = cluster.members.reduce((s, m) => s + m.z, 0) / cluster.members.length;
      const usedInCluster = new Set();
      cluster.members.forEach((m, idx) => {
        const outfit = pickOutfit(rnd, false, usedInCluster);
        if (typeof outfit.hdCharId === 'number') usedInCluster.add(outfit.hdCharId);
        const human = createPixelHuman3D(outfit);
        const root = new THREE.Group();
        const scale = 0.94 + rnd() * 0.10;
        human.scale.setScalar(scale);
        human.userData.worldAnchor = root;
        root.add(human);

        const gy = this.getGroundY(m.x, m.z);
        const yaw = Math.atan2(cx - m.x, cz - m.z);
        root.position.set(m.x, gy, m.z);
        root.rotation.y = yaw;
        resetNeutralPose(human.userData.limbs);
        this.group.add(root);

        this.chatters.push({
          id: `${cluster.id}_${idx}`,
          root,
          human,
          limbs: human.userData.limbs,
          x: m.x,
          z: m.z,
          baseYaw: yaw,
          seed: rnd() * 18 + idx * 2.7,
          talkTimer: 0,
          talkYaw: yaw,
        });
      });
    }

    this.totalCount = this.walkers.length + this.chatters.length;
    scene.add(this.group);
  }

  getSnowTargets() {
    const out = [];
    if (!this.group.visible) return out;
    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i];
      if (!w || !w.root?.visible) continue;
      if (w.snowHp === undefined) w.snowHp = 5;
      out.push({ id: `ped_w_${i}`, label: '北航同学', root: w.root, ped: w });
    }
    for (let i = 0; i < this.chatters.length; i++) {
      const c = this.chatters[i];
      if (!c || !c.root?.visible) continue;
      if (c.snowHp === undefined) c.snowHp = 5;
      out.push({ id: `ped_c_${i}`, label: '北航同学', root: c.root, ped: c });
    }
    return out;
  }

  _tickPedSnowBattle(p, dt) {
    if (p.snowHp === undefined) p.snowHp = 5;
    if (p.snowShieldTimer > 0) p.snowShieldTimer = Math.max(0, p.snowShieldTimer - dt);
    if (p.snowFaintTimer > 0) {
      p.snowFaintTimer = Math.max(0, p.snowFaintTimer - dt);
      p.snowFaintElapsed = (p.snowFaintElapsed || 0) + dt;
      if (p.snowFaintTimer <= 0) {
        p.snowHp = 5;
        p.snowRegenTimer = 0;
        p.snowShieldTimer = 10.0;
        p.snowHitTimer = 0;
      }
      return 'faint';
    }
    if (p.snowHp < 5) {
      p.snowRegenTimer = (p.snowRegenTimer || 0) + dt;
      if (p.snowRegenTimer >= 30.0) {
        p.snowRegenTimer -= 30.0;
        p.snowHp = Math.min(5, p.snowHp + 1);
        if (p.snowHp >= 5) p.snowRegenTimer = 0;
      }
    }
    return '';
  }

  update(dt, elapsed, focusPos = null, viewSpan = 60, smellSources = null) {
    // 远距全校俯瞰（视野跨度 > 245m 时 1.7m 行人仅 1~2 像素）整组隐藏，省下上千次无效 DrawCall
    const overviewHide = viewSpan > 245;
    if (overviewHide) {
      if (this.group.visible) this.group.visible = false;
      return;
    }
    if (!this.group.visible) this.group.visible = true;
    this.frameCount++;

    const hasSmellSrc = Array.isArray(smellSources) && smellSources.length > 0;
    const nearSmell = (x, y, z) => {
      if (!hasSmellSrc) return false;
      for (let s = 0; s < smellSources.length; s++) {
        const src = smellSources[s];
        if (!src || src.indoor) continue;
        const dx = x - src.x;
        const dz = z - src.z;
        if (dx * dx + dz * dz <= 100 && Math.abs((y || 0) - (src.y || 0)) <= 3.5) return true;
      }
      return false;
    };

    const fx = focusPos ? focusPos.x : 0;
    const fz = focusPos ? focusPos.z : 0;
    const hasFocus = !!focusPos;
    const cullR = Math.min(185, Math.max(95, viewSpan * 1.15 + 35));
    const CULL_D2 = cullR * cullR;
    const MID_D2 = 115 * 115; // 115m 内与阴影范围对齐，全员满帧同步步态；之外降频但仍连续累加 phase 绝不滑步

    // 1. 更新行走/结伴/慢跑行人
    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i];

      // 精确按腿长、摆幅反推物理零滑步角频率（每半周期 π 对应的真实迈步距离 = 2 * L * sin(swPeak)）
      const baseAmp = w.isJog
        ? 0.74
        : THREE.MathUtils.clamp(0.46 + (w.speed - 1.2) * 0.22, 0.46, 0.62);
      const swPeak = w.isJog ? baseAmp * 1.12 : baseAmp;
      const stepLen = 2 * LEG_LEN_BASE * w.scale * Math.sin(swPeak) * (w.isJog ? 1.08 : 0.96);
      const strideRate = (Math.PI * w.speed) / Math.max(0.32, stepLen);

      // 打雪仗：归 0 昏倒（同高空坠落 2s 平躺眩晕）或被雪球命中受击甩雪
      const wBattle = this._tickPedSnowBattle(w, dt);
      if (wBattle === 'faint') {
        if (!w.root.visible) w.root.visible = true;
        w.moveBlend = 0;
        applyActionPose(w.limbs, 'faint', w.snowFaintElapsed || 0, { isSilhouette: false });
        if (w.limbs._snowHitFx?.group?.visible) applySnowHitOverlay(w.limbs, 0, 2.6, false);
        continue;
      }
      if (w.snowHitTimer > 0) {
        w.snowHitTimer = Math.max(0, w.snowHitTimer - dt);
        if (!w.root.visible) w.root.visible = true;
        w.moveBlend = Math.max(0, w.moveBlend - dt * 8.0);
        resetNeutralPose(w.limbs);
        applySnowHitOverlay(w.limbs, w.snowHitTimer, 2.6, false);
        continue;
      } else if (w.limbs._snowHitFx?.group?.visible) {
        applySnowHitOverlay(w.limbs, 0, 2.6, false);
      }

      // 与玩家对话中：柔和收步停稳并转身面向玩家，说完平滑恢复漫步
      if (w.talkTimer > 0) {
        w.talkTimer = Math.max(0, w.talkTimer - dt);
        if (!w.root.visible) w.root.visible = true;
        w.moveBlend = Math.max(0, w.moveBlend - dt * 6.0);
        w.yaw = smoothYaw(w.yaw, w.talkYaw, dt * 9.0);
        w.root.rotation.y = w.yaw;
        if (w.moveBlend > 0.04) {
          applyStridePose(w.limbs, w.phase, baseAmp * w.moveBlend, false);
        } else {
          resetNeutralPose(w.limbs);
        }
        w.limbs.headGroup.rotation.y = Math.sin(elapsed * 2.4 + w.seed) * 0.10;
        if (nearSmell(w.root.position.x, w.y, w.root.position.z)) {
          applyNoseCoverOverlay(w.limbs, elapsed + w.seed);
        }
        continue;
      }

      // 推进路径距离与步态相位（极轻量纯算术，确保远近切换与跨帧零滑步）
      const isPaused = w.pauseTimer > 0;
      if (isPaused) {
        w.pauseTimer = Math.max(0, w.pauseTimer - dt);
        w.moveBlend = Math.max(0, w.moveBlend - dt * 5.5);
      } else {
        w.moveBlend = Math.min(1, w.moveBlend + dt * 5.0);
        const effSpeed = w.speed * w.moveBlend;
        w.dist += w.dir * effSpeed * dt;
        w.phase += dt * strideRate * w.moveBlend;
        if (w.meta.loop) {
          if (w.dist >= w.meta.total) w.dist -= w.meta.total;
          else if (w.dist < 0) w.dist += w.meta.total;
        } else {
          if (w.dist >= w.meta.total) {
            w.dist = w.meta.total;
            w.dir = -1;
            if (!w.isJog) w.pauseTimer = 0.55;
          } else if (w.dist <= 0) {
            w.dist = 0;
            w.dir = 1;
            if (!w.isJog) w.pauseTimer = 0.55;
          }
        }
      }

      const sample = samplePolyline(w.meta, w.dist, w.latOff, w.dir < 0);

      if (hasFocus) {
        const dx = sample.x - fx;
        const dz = sample.z - fz;
        const d2 = dx * dx + dz * dz;
        if (d2 > CULL_D2) {
          if (w.root.visible) w.root.visible = false;
          continue;
        }
        if (!w.root.visible) w.root.visible = true;
        if (d2 > MID_D2 && ((this.frameCount + i) % 3 !== 0)) {
          w.root.position.x = sample.x;
          w.root.position.z = sample.z;
          continue;
        }
      } else if (!w.root.visible) {
        w.root.visible = true;
      }

      const gy = this.getGroundY(sample.x, sample.z, w.y);
      w.y += (gy - w.y) * Math.min(1, dt * 18);
      w.root.position.set(sample.x, w.y, sample.z);
      w.yaw = smoothYaw(w.yaw, sample.yaw, dt * 10.5);
      w.root.rotation.y = w.yaw;

      if (w.moveBlend <= 0.04) {
        resetNeutralPose(w.limbs);
        w.limbs.headGroup.rotation.y = Math.sin(elapsed * 2.0 + w.seed) * 0.25;
      } else {
        applyStridePose(w.limbs, w.phase, baseAmp * w.moveBlend, w.isJog);
        // 结伴同行时偶发向身旁同伴微偏头交谈，单人漫步偶发轻眺校园风景
        if (w.isPair) {
          const chatWave = Math.max(0, Math.sin(elapsed * 0.75 + w.seed));
          w.limbs.headGroup.rotation.y = -w.pairSide * chatWave * 0.34;
        } else if (!w.isJog) {
          w.limbs.headGroup.rotation.y = Math.sin(elapsed * 0.55 + w.seed) * 0.14;
        } else {
          w.limbs.headGroup.rotation.y = 0;
        }
      }
      if (nearSmell(sample.x, w.y, sample.z)) {
        applyNoseCoverOverlay(w.limbs, elapsed + w.seed);
      }
    }

    // 2. 更新景观点停驻轻聊的同学
    for (let i = 0; i < this.chatters.length; i++) {
      const c = this.chatters[i];
      if (hasFocus) {
        const dx = c.x - fx;
        const dz = c.z - fz;
        const d2 = dx * dx + dz * dz;
        if (d2 > CULL_D2) {
          if (c.root.visible) c.root.visible = false;
          continue;
        }
        if (!c.root.visible) c.root.visible = true;
        if (d2 > MID_D2 && ((this.frameCount + i) % 4 !== 0)) continue;
      }

      const limbs = c.limbs;
      const t = elapsed + c.seed;
      if (c.talkTimer > 0) {
        c.talkTimer = Math.max(0, c.talkTimer - dt);
        c.root.rotation.y = smoothYaw(c.root.rotation.y, c.talkYaw, dt * 8.5);
      } else {
        c.root.rotation.y = smoothYaw(c.root.rotation.y, c.baseYaw, dt * 4.0);
      }
      // 轻柔呼吸、点头与交谈手势
      limbs.bodyRoot.position.y = Math.sin(t * 2.2) * 0.012;
      limbs.upperBody.rotation.set(Math.sin(t * 1.4) * 0.03, Math.sin(t * 0.8) * 0.06, 0);
      limbs.headGroup.rotation.set(Math.sin(t * 2.6) * 0.07, Math.sin(t * 1.1) * 0.18, 0);

      const talking = Math.sin(t * 0.9) > 0.15;
      if (talking) {
        const g = Math.sin(t * 4.2) * 0.22;
        limbs.armR.rotation.set(-0.42 + g * 0.5, 0, -0.10);
        limbs.forearmR.rotation.set(-0.78 - Math.abs(g) * 0.35, 0, 0);
        limbs.armL.rotation.set(-0.18, 0, 0.08);
        limbs.forearmL.rotation.set(-0.36, 0, 0);
      } else {
        limbs.armL.rotation.set(-0.08, 0, 0.07);
        limbs.forearmL.rotation.set(-0.24, 0, 0);
        limbs.armR.rotation.set(-0.08, 0, -0.07);
        limbs.forearmR.rotation.set(-0.24, 0, 0);
      }
      const cBattle = this._tickPedSnowBattle(c, dt);
      if (cBattle === 'faint') {
        applyActionPose(limbs, 'faint', c.snowFaintElapsed || 0, { isSilhouette: false });
        if (limbs._snowHitFx?.group?.visible) applySnowHitOverlay(limbs, 0, 2.6, false);
        continue;
      }
      if (c.snowHitTimer > 0) {
        c.snowHitTimer = Math.max(0, c.snowHitTimer - dt);
        resetNeutralPose(limbs);
        applySnowHitOverlay(limbs, c.snowHitTimer, 2.6, false);
        continue;
      } else if (limbs._snowHitFx?.group?.visible) {
        applySnowHitOverlay(limbs, 0, 2.6, false);
      }
      if (nearSmell(c.x, c.root.position.y, c.z)) {
        applyNoseCoverOverlay(limbs, elapsed + c.seed);
      }
    }
  }
}
