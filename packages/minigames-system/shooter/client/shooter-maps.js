/**
 * 《航迹协议 · BUAA VALOR》唯一精雕战区：北航南区生活核心大区（精确对齐用户蓝圈 · 立体无树遮挡版）
 *
 * 覆盖建筑（13 栋高精实景楼群，205m × 211.5m）：
 * - 北排：学生 9 公寓、学生 10 公寓、学生 8 公寓（紧贴校园中路南沿，西北切角避开 4 公寓）
 * - 中排：学生 3/7/20/21/2/6 公寓 + 中心环岛 + 银杏大道 + 东侧 37 知行南北楼 + 20 南区学二食堂
 * - 南排：学生 11 公寓（西/主/东含中央穿楼过洞）+ 学生 5 公寓（紧贴校园南路北沿，西南切角避开 1 公寓）
 *
 * 立体关卡亮点（全部高台与斜坡精准落在纯净无树冠宽阔沥青大道与硬质路口，视野 100% 晴朗通透）：
 * - 8 顶点精确多边形光子结界墙（1:1 贴合蓝色范围轮廓）
 * - 6 座二层架空战术平台（中路南北错位双高台 / A-Heaven 守望台 / 知行西街 B-Tower 指挥塔 / 学二-5公寓空中桥台 / 10公寓北街高台）
 * - 9 条丝滑步行斜坡 + 3 处光子跃迁跳板 + 双层叠放重货柜/沙袋垒/爆头线矮墙 + 地面 A/MID/B 导视
 * - 28 节点全区立体 AI 路点网（AI 主动顺坡登高台架枪与全区回防）
 */

export const CAMPUS_SHOOTER_PORTAL = {
  x: -7.2,
  z: -253.4,
  yaw: -0.25,
  radius: 3.8,
  label: '无畏北航 · 校园战术射击演习门',
};

export const SHOOTER_MAPS = {
  dorms_core: {
    id: 'dorms_core',
    name: '南区公寓 · 知行核心战区',
    enName: 'SOUTH LIVING CORE',
    subtitle: '8/9/10/3/7/20/21/2/6/11/5 公寓 · 知行楼 · 学二食堂 · 实景校园巷战',
    available: true,
    sizeLabel: '205m × 211m · 13 栋楼实景大区',
    tag: '唯一精雕战区',
    desc: '纯净还原北航南区 11 栋宿舍楼、知行南北楼与学二食堂：路边合理停放全实体轿车/快递车/大小公交车掩体、原场地垃圾桶与原有/草坪灌木全实心可蹲伏掩体。',
    bounds: {
      minX: -96.5,
      maxX: 108.5,
      minZ: -333.5,
      maxZ: -122.0,
    },
    // 精确多边形蓝圈结界（顺时针 8 顶点：西北切角排 4 公寓，西南切角排 1 公寓）
    perimeterPolygon: [
      { x: -81.0, z: -333.5 },
      { x: 108.5, z: -333.5 },
      { x: 108.5, z: -122.0 },
      { x: -78.5, z: -122.0 },
      { x: -78.5, z: -168.0 },
      { x: -96.5, z: -168.0 },
      { x: -96.5, z: -303.5 },
      { x: -81.0, z: -303.5 },
    ],
    excludedRects: [
      { minX: -999, maxX: -81.0, minZ: -999,   maxZ: -303.5 }, // 排除 4 公寓
      { minX: -999, maxX: -78.5, minZ: -168.0, maxZ: 999 },    // 排除 1 公寓
    ],
    lobbyCamera: {
      target: [6.0, 4.0, -230.0],
      radius: 118,
      height: 84,
      speed: 0.028,
    },
    radarBuildings: [
      { label: '9公寓',  minX: -78.5, maxX: -34.5, minZ: -327.0, maxZ: -312.5 },
      { label: '10公寓', minX: -11.0, maxX: 36.0,  minZ: -327.0, maxZ: -312.5 },
      { label: '8公寓',  minX: 50.2,  maxX: 98.2,  minZ: -327.0, maxZ: -306.8 },
      { label: '3公寓',  minX: -89.2, maxX: -37.2, minZ: -292.2, maxZ: -276.8 },
      { label: '7公寓',  minX: -8.2,  maxX: 36.4,  minZ: -295.8, maxZ: -275.6 },
      { label: '知行楼', minX: 50.3,  maxX: 103.5, minZ: -295.5, maxZ: -233.8 },
      { label: '20公寓', minX: -86.6, maxX: -46.4, minZ: -246.6, maxZ: -231.4 },
      { label: '21公寓', minX: 2.4,   maxX: 42.6,  minZ: -246.6, maxZ: -233.8 },
      { label: '2公寓',  minX: -89.2, maxX: -37.2, minZ: -198.5, maxZ: -184.5 },
      { label: '6公寓',  minX: -6.5,  maxX: 43.0,  minZ: -198.6, maxZ: -184.4 },
      { label: '学二食堂', minX: 54.0, maxX: 101.0, minZ: -219.5, maxZ: -171.1 },
      { label: '11公寓', minX: -71.0, maxX: 27.0,  minZ: -157.2, maxZ: -138.2 },
      { label: '5公寓',  minX: 46.0,  maxX: 100.8, minZ: -157.4, maxZ: -139.2 },
    ],
    callouts: [
      { name: '中路 · 中心环岛', x: -22, z: -239, r: 18 },
      { name: '3公寓南街', x: -55, z: -261, r: 11 },
      { name: 'A点 · 20北广场', x: -70, z: -260, r: 16 },
      { name: '银杏知行路口', x: 46, z: -222, r: 12 },
      { name: 'B点 · 银杏知行枢纽', x: 34, z: -218, r: 16 },
      { name: '学二 · 5公寓广场', x: 74, z: -163, r: 16 },
      { name: '10公寓 · 北主街', x: 15, z: -302, r: 16 },
      { name: '8公寓 · 守方东北街', x: 72, z: -302, r: 22 },
      { name: '9公寓 · 西北内巷', x: -56, z: -303, r: 20 },
      { name: '11公寓 · 攻方南广场', x: -22, z: -166, r: 24 },
      { name: '5公寓 · 东南广场', x: 70, z: -131, r: 24 },
      { name: '校园东路 · 东侧长廊', x: 105, z: -228, r: 18 },
      { name: 'A 咽喉门廊 (西街)', x: -91, z: -246, r: 15 },
      { name: '20南巷 · 战术通道', x: -64, z: -217, r: 16 },
      { name: '21北巷 · 回防通道', x: 20, z: -261, r: 16 },
    ],
    sites: [
      { id: 'A', name: 'A · 20公寓北广场',   x: -70.0, z: -260.0, radius: 9.5,  color: 0xffb84d },
      { id: 'B', name: 'B · 银杏知行交汇坪', x: 34.0,  z: -217.5, radius: 10.0, color: 0x52d6ff },
    ],
    atkSpawns: [
      { x: -14.8, z: -165.0, yaw: 0.08 },
      { x: -29.2, z: -165.0, yaw: -0.08 },
      { x: 12.0,  z: -165.0, yaw: 0.12 },
      { x: 38.0,  z: -164.0, yaw: 0.0 },
      { x: -42.0, z: -165.0, yaw: -0.10 },
    ],
    defSpawns: [
      { x: -15.0, z: -302.5, yaw: Math.PI },
      { x: -29.0, z: -302.5, yaw: Math.PI },
      { x: 28.0,  z: -303.0, yaw: Math.PI },
      { x: 46.5,  z: -302.5, yaw: Math.PI },
      { x: -48.0, z: -302.5, yaw: Math.PI },
    ],
    tdmSpawns: [
      { x: -14.8, z: -167.0, yaw: 0.08 },
      { x: -58.0, z: -175.0, yaw: 0 },
      { x: 34.0,  z: -166.0, yaw: 0 },
      { x: 64.0,  z: -164.0, yaw: Math.PI * 0.5 },
      { x: -15.0, z: -302.0, yaw: Math.PI },
      { x: -50.0, z: -303.0, yaw: Math.PI },
      { x: 46.5,  z: -302.0, yaw: Math.PI },
      { x: 78.0,  z: -301.5, yaw: Math.PI },
      { x: -74.0, z: -259.0, yaw: Math.PI * 0.5 },
      { x: 30.0,  z: -261.0, yaw: -Math.PI * 0.5 },
      { x: -94.2, z: -236.0, yaw: 0 },
      { x: 46.5,  z: -242.0, yaw: Math.PI },
      { x: 105.0, z: -225.0, yaw: -Math.PI * 0.5 },
      { x: -48.0, z: -217.0, yaw: Math.PI * 0.5 },
      { x: 24.0,  z: -206.0, yaw: -Math.PI * 0.5 },
      { x: 18.0,  z: -129.0, yaw: 0 },
    ],
    buyBarriers: [
      { x: -22.0, z: -181.0, w: 32.0, d: 0.45, h: 4.5, team: 'atk' },
      { x: -91.0, z: -183.0, w: 10.0, d: 0.45, h: 4.5, team: 'atk' },
      { x: 47.0,  z: -182.0, w: 12.0, d: 0.45, h: 4.5, team: 'atk' },
      { x: 104.5, z: -175.0, w: 7.5,  d: 0.45, h: 4.5, team: 'atk' },
      { x: -22.0, z: -286.0, w: 32.0, d: 0.45, h: 4.5, team: 'def' },
      { x: -66.0, z: -297.0, w: 42.0, d: 0.45, h: 4.5, team: 'def' },
      { x: 45.0,  z: -296.0, w: 12.0, d: 0.45, h: 4.5, team: 'def' },
      { x: 104.5, z: -296.0, w: 7.5,  d: 0.45, h: 4.5, team: 'def' },
    ],

    // =================================================================
    // 一、纯粹北航实景校园（彻底清空全部高台/斜坡/跳板等不明置物！）
    // =================================================================
    tacticalPlatforms: [],
    tacticalRamps: [],
    jumpPads: [],

    // =================================================================
    // 二、宿舍门前原有实景自动贩卖机「定时随机空投饮料补给站」（严格仅复用校园已有 6 台实景售货机，零新增售货机！）
    // =================================================================
    vendingStations: [
      { id: 'vm_d20', meshName: 'Dorm20_North_VendingMachine', name: '20公寓北门售货机', x: -63.95, z: -248.20, machineX: -63.95, machineY: 0.04, machineZ: -247.04, dirX: 0, dirZ: -1 },
      { id: 'vm_d21', meshName: 'Dorm21_North_VendingMachine', name: '21公寓北门售货机', x:  14.35, z: -248.20, machineX:  14.35, machineY: 0.04, machineZ: -247.04, dirX: 0, dirZ: -1 },
      { id: 'vm_d3',  meshName: 'Dorm3_North_VendingMachine',  name: '3公寓北门售货机',  x: -54.22, z: -295.60, machineX: -54.22, machineY: 0.90, machineZ: -291.86, dirX: 0, dirZ: -1 },
      { id: 'vm_d7',  meshName: 'Dorm7_North_VendingMachine',  name: '7公寓北门售货机',  x:  14.25, z: -296.80, machineX:  14.25, machineY: 0.90, machineZ: -293.12, dirX: 0, dirZ: -1 },
      { id: 'vm_d6',  meshName: 'Dorm6_South_VendingMachine',  name: '6公寓南门售货机',  x:  17.25, z: -181.20, machineX:  17.25, machineY: 0.90, machineZ: -184.58, dirX: 0, dirZ:  1 },
      { id: 'vm_d8',  meshName: 'Dorm8_SW_VendingMachine',     name: '8公寓24H售货亭',   x:  63.30, z: -307.45, machineX:  61.65, machineY: 0.11, machineZ: -307.45, dirX: 1, dirZ:  0 },
    ],

    // =================================================================
    // 三、纯实景掩体体系：路边合理停放的各类校园车辆（汽车/快递车/大小公交车）+ 草坪大灌木方块模型
    //    （原场地所有停放车辆、垃圾桶/垃圾分类亭、原有灌木与绿篱均在原地自动实心化为可蹲伏掩体！）
    // =================================================================
    tacticalCovers: [
      // ---- 1. 中路南北主道两侧路缘顺停（大校巴 + 中巴 + 快递车 + 家用车，填平南入口与环岛上下口空档，车轮严落沥青贴路缘！）----
      { style: 'car', kind: 'sedan',    hex: 0xd5dbe3, x: -14.6, z: -184.5, yaw: 0.02 },
      { style: 'car', kind: 'bus',      hex: 0x2b6cb0, x: -14.9, z: -206.0, yaw: 0.01 },
      { style: 'car', kind: 'mini',     hex: 0xe4b84e, x: -14.6, z: -251.5, yaw: 0.01 },
      { style: 'car', kind: 'delivery', hex: 0x2b7cb8, x: -14.6, z: -263.5, yaw: Math.PI - 0.02 },
      { style: 'car', kind: 'suv',      hex: 0xf2f4f7, x: -14.6, z: -275.5, yaw: 0.02 },
      { style: 'car', kind: 'minibus',  hex: 0x3b8ea5, x: -29.2, z: -267.5, yaw: Math.PI },
      { style: 'car', kind: 'suv',      hex: 0x4e8c68, x: -29.4, z: -254.0, yaw: 0.02 },
      { style: 'car', kind: 'sedan',    hex: 0xf2f4f7, x: -29.4, z: -217.5, yaw: Math.PI },
      { style: 'car', kind: 'sedan',    hex: 0xc8383c, x: -29.4, z: -284.5, yaw: 0.02 },
      { style: 'car', kind: 'delivery', hex: 0xd99b26, x: -29.4, z: -204.0, yaw: 0.01 },
      { style: 'car', kind: 'suv',      hex: 0x2c3440, x: -29.4, z: -190.0, yaw: Math.PI - 0.02 },

      // ---- 2. 北排东西干道（9/10/8 公寓南路缘 & 3/7/知行北路缘：南北两侧均衡掩体，严让 3/7/8 售货机）----
      { style: 'car', kind: 'bus',      hex: 0x2f7d57, x: 15.0,  z: -305.4, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'minibus',  hex: 0x4a76a8, x: -55.0, z: -305.5, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'delivery', hex: 0xc8383c, x: -39.0, z: -305.6, yaw: Math.PI * 0.5 - 0.02 },
      { style: 'car', kind: 'suv',      hex: 0xf2f4f7, x: -69.5, z: -305.8, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xd9c7ad, x: -4.5,  z: -305.8, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'suv',      hex: 0x2c3440, x: 72.5,  z: -305.9, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xd5dbe3, x: 82.0,  z: -305.9, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xd5dbe3, x: -74.0, z: -296.8, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'mini',     hex: 0xe4b84e, x: -42.5, z: -296.8, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'delivery', hex: 0x2b7cb8, x: -2.0,  z: -296.8, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xc8383c, x: 24.2,  z: -297.2, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'suv',      hex: 0xd9c7ad, x: 58.0,  z: -297.2, yaw: Math.PI * 0.5 },

      // ---- 3. A点 · 3/20公寓便道路缘（中巴 + 快递车 + 轿车/小电车）& 西侧南北路东路缘 ----
      { style: 'car', kind: 'sedan',    hex: 0xf2f4f7, x: -79.0, z: -264.0, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'minibus',  hex: 0x4a76a8, x: -67.5, z: -264.0, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'delivery', hex: 0x2b7cb8, x: -54.0, z: -263.4, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'mini',     hex: 0x6ca6c1, x: -42.5, z: -263.4, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xf2f4f7, x: -91.6, z: -282.0, yaw: Math.PI },
      { style: 'car', kind: 'minibus',  hex: 0x3b8ea5, x: -91.8, z: -257.5, yaw: 0.01 },
      { style: 'car', kind: 'suv',      hex: 0xd5dbe3, x: -91.6, z: -241.0, yaw: Math.PI - 0.02 },
      { style: 'car', kind: 'delivery', hex: 0xe4b84e, x: -91.6, z: -214.0, yaw: 0.01 },
      { style: 'car', kind: 'suv',      hex: 0x4e8c68, x: -91.6, z: -191.5, yaw: Math.PI },

      // ---- 4. B点 · 银杏东街 & 校园东路（中巴 + 快递车 + 大校巴 + 家用车，构建双侧路缘卡点）----
      { style: 'car', kind: 'sedan',    hex: 0xd5dbe3, x: 36.5,  z: -224.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'delivery', hex: 0x2b7cb8, x: 45.2,  z: -225.0, yaw: 0.01 },
      { style: 'car', kind: 'minibus',  hex: 0x2b6cb0, x: 51.5,  z: -222.5, yaw: Math.PI },
      { style: 'car', kind: 'mini',     hex: 0xe4b84e, x: 45.2,  z: -208.5, yaw: Math.PI - 0.02 },
      { style: 'car', kind: 'delivery', hex: 0xc8383c, x: 51.8,  z: -206.5, yaw: 0.01 },
      { style: 'car', kind: 'sedan',    hex: 0xf2f4f7, x: 45.2,  z: -193.5, yaw: 0.02 },
      { style: 'car', kind: 'suv',      hex: 0x4a76a8, x: 45.2,  z: -185.5, yaw: Math.PI - 0.02 },
      { style: 'car', kind: 'sedan',    hex: 0x2c3440, x: 51.8,  z: -181.5, yaw: 0.02 },
      { style: 'car', kind: 'delivery', hex: 0xd99b26, x: 103.0, z: -238.0, yaw: Math.PI },
      { style: 'car', kind: 'bus',      hex: 0x2b6cb0, x: 103.2, z: -201.0, yaw: 0.01 },
      { style: 'car', kind: 'suv',      hex: 0x2c3440, x: 102.6, z: -184.0, yaw: Math.PI },
      { style: 'car', kind: 'sedan',    hex: 0xc8383c, x: 103.3, z: -146.5, yaw: 0.02 },

      // ---- 5. 南排东西主道（2/6/学二南路缘 & 11/5 北路缘：大公交 + 中巴 + 快递车 + 家用车）----
      { style: 'car', kind: 'delivery', hex: 0x2b7cb8, x: -72.0, z: -175.0, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0x6ca6c1, x: -52.0, z: -175.2, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'mini',     hex: 0xf2f4f7, x: -40.0, z: -175.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xd9c7ad, x: 2.5,   z: -175.2, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'mpv',      hex: 0x4a76a8, x: 30.5,  z: -175.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xf2f4f7, x: -60.0, z: -160.2, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'minibus',  hex: 0x4a76a8, x: -43.0, z: -160.0, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0x6ca6c1, x: -22.0, z: -160.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0x5a6472, x: 5.0,   z: -160.2, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'suv',      hex: 0x4e8c68, x: 21.5,  z: -160.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'bus',      hex: 0x2f7d57, x: 74.0,  z: -159.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0xd5dbe3, x: 52.5,  z: -159.0, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'mpv',      hex: 0x2c3440, x: 94.0,  z: -159.0, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'delivery', hex: 0xd99b26, x: 54.0,  z: -167.8, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0x6ca6c1, x: 95.5,  z: -166.5, yaw: Math.PI * 0.5 },

      // ---- 6. 11/5 公寓南沿路缘顺停（中巴 + 家用车）----
      { style: 'car', kind: 'sedan',    hex: 0xd5dbe3, x: -48.0, z: -133.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'minibus',  hex: 0x3b8ea5, x: -14.0, z: -133.0, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'mini',     hex: 0xe4b84e, x: 16.0,  z: -133.2, yaw: Math.PI * 0.5 },
      { style: 'car', kind: 'mpv',      hex: 0xf2f4f7, x: 62.0,  z: -133.2, yaw: -Math.PI * 0.5 },
      { style: 'car', kind: 'sedan',    hex: 0x4e8c68, x: 84.0,  z: -133.2, yaw: Math.PI * 0.5 },

      // ---- 7. 公寓间大草坪与环岛绿化带内的「高低错落方块大灌木掩体」（7~10m 舒服跳点！）----
      //   - 高灌木（h=1.55~1.72m）：立姿全身遮挡，用于草坪转点、断视线、侧身拉枪
      //   - 矮灌木（h=1.08~1.15m）：专属蹲伏架枪掩体（站起直接打马路、按 Ctrl/Z 蹲下完全藏头！）
      // 3公寓 ↔ 20公寓草坪（A 点草坪区 · 9 组）
      { style: 'bush', x: -82.0, z: -269.0, w: 2.8, d: 2.0, h: 1.12 },
      { style: 'bush', x: -75.5, z: -268.0, w: 3.2, d: 2.2, h: 1.62 },
      { style: 'bush', x: -64.0, z: -269.5, w: 3.0, d: 2.0, h: 1.10 },
      { style: 'bush', x: -53.0, z: -269.0, w: 3.2, d: 2.2, h: 1.65 },
      { style: 'bush', x: -42.5, z: -269.5, w: 2.8, d: 2.2, h: 1.52 },
      { style: 'bush', x: -81.0, z: -254.0, w: 2.8, d: 2.2, h: 1.66 },
      { style: 'bush', x: -71.5, z: -254.0, w: 3.0, d: 2.0, h: 1.12 },
      { style: 'bush', x: -56.5, z: -254.5, w: 3.0, d: 2.0, h: 1.56 },
      { style: 'bush', x: -46.5, z: -255.0, w: 2.8, d: 2.0, h: 1.10 },

      // 20公寓 ↔ 2公寓大草坪（西区核心草坪 · 10 组）
      { style: 'bush', x: -81.5, z: -222.5, w: 3.0, d: 2.2, h: 1.12 },
      { style: 'bush', x: -73.0, z: -220.5, w: 3.4, d: 2.4, h: 1.64 },
      { style: 'bush', x: -61.5, z: -222.0, w: 3.0, d: 2.0, h: 1.12 },
      { style: 'bush', x: -49.5, z: -222.0, w: 3.2, d: 2.2, h: 1.60 },
      { style: 'bush', x: -40.5, z: -217.5, w: 2.8, d: 2.0, h: 1.10 },
      { style: 'bush', x: -80.5, z: -207.5, w: 3.0, d: 2.2, h: 1.58 },
      { style: 'bush', x: -71.0, z: -206.5, w: 2.8, d: 2.0, h: 1.12 },
      { style: 'bush', x: -61.0, z: -211.0, w: 3.6, d: 2.4, h: 1.66 },
      { style: 'bush', x: -51.5, z: -206.5, w: 2.8, d: 2.0, h: 1.10 },
      { style: 'bush', x: -43.0, z: -207.5, w: 3.2, d: 2.2, h: 1.64 },

      // 7公寓 ↔ 21公寓草坪（东北核心草坪 · 9 组）
      { style: 'bush', x: -1.5,  z: -268.0, w: 3.0, d: 2.0, h: 1.12 },
      { style: 'bush', x: 6.5,   z: -266.5, w: 3.2, d: 2.2, h: 1.60 },
      { style: 'bush', x: 16.5,  z: -268.5, w: 3.0, d: 2.0, h: 1.10 },
      { style: 'bush', x: 28.5,  z: -268.0, w: 3.2, d: 2.2, h: 1.58 },
      { style: 'bush', x: 35.5,  z: -261.0, w: 2.8, d: 2.0, h: 1.12 },
      { style: 'bush', x: 0.5,   z: -256.5, w: 3.0, d: 2.2, h: 1.62 },
      { style: 'bush', x: 9.5,   z: -255.5, w: 2.8, d: 2.0, h: 1.12 },
      { style: 'bush', x: 18.0,  z: -259.5, w: 3.4, d: 2.2, h: 1.68 },
      { style: 'bush', x: 31.5,  z: -254.0, w: 2.8, d: 2.0, h: 1.10 },

      // 21公寓 ↔ 6公寓银杏大草坪（B 点核心草坪 · 10 组）
      { style: 'bush', x: -2.0,  z: -222.5, w: 3.0, d: 2.2, h: 1.12 },
      { style: 'bush', x: 5.5,   z: -219.5, w: 3.4, d: 2.4, h: 1.64 },
      { style: 'bush', x: 15.5,  z: -223.5, w: 3.2, d: 2.2, h: 1.56 },
      { style: 'bush', x: 25.0,  z: -222.5, w: 3.0, d: 2.0, h: 1.12 },
      { style: 'bush', x: 32.5,  z: -211.0, w: 3.0, d: 2.0, h: 1.12 },
      { style: 'bush', x: -1.0,  z: -208.0, w: 3.2, d: 2.2, h: 1.60 },
      { style: 'bush', x: 8.0,   z: -207.0, w: 3.0, d: 2.2, h: 1.12 },
      { style: 'bush', x: 17.5,  z: -213.5, w: 3.4, d: 2.2, h: 1.66 },
      { style: 'bush', x: 19.5,  z: -205.5, w: 3.0, d: 2.0, h: 1.52 },
      { style: 'bush', x: 28.0,  z: -214.0, w: 3.2, d: 2.2, h: 1.64 },

      // 中心环岛草坪（4 组）& 11/5 南草带（6 组）
      { style: 'bush', x: -22.0, z: -243.5, w: 2.8, d: 2.0, h: 1.52 },
      { style: 'bush', x: -22.0, z: -234.5, w: 2.8, d: 2.0, h: 1.52 },
      { style: 'bush', x: -25.8, z: -239.0, w: 2.2, d: 2.6, h: 1.12 },
      { style: 'bush', x: -18.2, z: -239.0, w: 2.2, d: 2.6, h: 1.12 },
      { style: 'bush', x: -62.0, z: -135.8, w: 3.2, d: 2.0, h: 1.54 },
      { style: 'bush', x: -42.0, z: -135.8, w: 2.8, d: 2.0, h: 1.12 },
      { style: 'bush', x: -24.0, z: -135.8, w: 3.2, d: 2.0, h: 1.54 },
      { style: 'bush', x: 14.0,  z: -135.8, w: 3.2, d: 2.0, h: 1.12 },
      { style: 'bush', x: 66.0,  z: -136.2, w: 3.4, d: 2.0, h: 1.56 },
      { style: 'bush', x: 88.0,  z: -136.2, w: 3.0, d: 2.0, h: 1.12 },
    ],

    // =================================================================
    // 四、28 节点全区地面 AI 路点网（全部对齐纯净沥青路与广场！）
    // =================================================================
    waypoints: [
      { id: 0,  x: -14.8, z: -166, zone: 'atk_mid_e' },
      { id: 1,  x: -66.0, z: -169, zone: 'atk_w' },
      { id: 2,  x: 34.0,  z: -167, zone: 'atk_e' },
      { id: 3,  x: -17.4, z: -196, zone: 'mid_s_e' },
      { id: 4,  x: -29.2, z: -239, zone: 'mid_w' },
      { id: 5,  x: -14.8, z: -239, zone: 'mid_e' },
      { id: 6,  x: -26.5, z: -268, zone: 'mid_n_w' },
      { id: 7,  x: -15.0, z: -302, zone: 'def_mid' },
      { id: 8,  x: -60.0, z: -302, zone: 'def_w_9' },
      { id: 9,  x: 46.5,  z: -302, zone: 'def_e_8' },
      { id: 10, x: -94.2, z: -218, zone: 'a_main_s' },
      { id: 11, x: -48.0, z: -218, zone: 'a_south_lane' },
      { id: 12, x: -73.0, z: -261, zone: 'site_a' },
      { id: 13, x: -42.0, z: -261, zone: 'a_link' },
      { id: 14, x: 48.0,  z: -210, zone: 'b_main_s' },
      { id: 15, x: 28.0,  z: -216, zone: 'site_b' },
      { id: 16, x: 1.0,   z: -217, zone: 'b_link' },
      { id: 17, x: 16.0,  z: -265, zone: 'b_north_lane' },
      { id: 18, x: -17.4, z: -255, zone: 'mid_north_lane' },
      { id: 19, x: -55.0, z: -260, zone: 'a_mid_street' },
      { id: 20, x: 47.5,  z: -222, zone: 'b_crossroad' },
      { id: 21, x: -26.5, z: -221, zone: 'mid_south_lane' },
      { id: 22, x: 74.0,  z: -163, zone: 'canteen_plaza' },
      { id: 23, x: 105.5, z: -226, zone: 'east_road_mid' },
      { id: 24, x: 105.0, z: -302, zone: 'east_road_n_8' },
      { id: 25, x: 15.0,  z: -301, zone: 'north_ave_mid' },
      { id: 26, x: 105.0, z: -163, zone: 'east_road_s_5' },
      { id: 27, x: -94.2, z: -266, zone: 'a_main_n' },
    ],
    waypointEdges: [
      [0, 1], [0, 2], [0, 3],
      [1, 10], [1, 11],
      [2, 14], [2, 22],
      [3, 5], [3, 16], [3, 21],
      [5, 18], [18, 7],
      [4, 21], [21, 11],
      [4, 6], [4, 13],
      [5, 17],
      [6, 7], [6, 13], [6, 17],
      [7, 8], [7, 25], [25, 9], [8, 27], [9, 17], [9, 24],
      [13, 19], [19, 12],
      [10, 27], [27, 12], [12, 13], [10, 11],
      [14, 20], [20, 9], [14, 15], [15, 16], [20, 15], [20, 23],
      [22, 26], [26, 23], [23, 24],
      [14, 17],
    ],
    siteWaypoints: {
      A: [12, 19, 13, 27],
      B: [15, 20, 14, 16, 22],
    },
  },
};

export const SHOOTER_MAP_LIST = ['dorms_core'];
