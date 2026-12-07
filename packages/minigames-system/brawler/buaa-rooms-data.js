/**
 * 北航热血大运动会 · 复刻 1990 原版 FC《热血进行曲》全 24 间房空间语义、多路线与原版道具表
 *
 * 经实机双开 nekketsu_march.nes ($55/$7B/$A1 空间探针 + $07C8 道具表 + 全景截图) 逐房对齐：
 * 1. 空间含义 100% 还原：
 * - EV0 R02（穿堂教室）：中央讲桌前后双过道 + 可翻越桌面 + 右侧实体墙垛夹出真实教室门洞，配原版「药水 + 爆弹」；
 * - EV0 R03（知行庭院阶梯）：完整复刻「左斜阶抢上二楼贯穿北连廊 / 中央爬梯上楼 / 一楼碎石庭院激战接右斜阶」三路线；
 * - EV0 R04 & R05（坡屋顶与檐下深巷）：去除假瞬移黑洞，失足跌下屋檐或楼间缺口会真实落入 z=0 一楼深巷（含原版巷底补偿大轮胎），须爬梯重返屋顶出房；
 * - EV0 R07 ➔ R08（停车街爬楼 ➔ 高架绿墙步道）：修正反转的空间关系，R07 右端被公寓封路，须踩车顶或沿双「↑」爬梯登二楼出房；R08 全员承接出生在宽阔高架步道顶面（z=28），被踹下前缘才落入墙根沟道；
 * - EV0 R10（求是水闸）：上层干爽水闸桥（双道具）接右端 45° 斜滑道冲入拱门，下层中段提前入水游泳；
 * - EV0 R11~R13（地下管廊三段）：还原左进水砖台、双瀑布石墩双轮胎、深水铁栅渠爬梯出井；
 * - EV1 R04（双层逆向跑步机）：一楼逆向履带+三联旋转银滚筒，二楼同步还原原版折返逆向传送带；
 * - EV1 R06（全黑暗室塌陷水坑）：去除生硬瞬移回退，踩上洋红「陷」毯即轰然塌陷落入 z=-12 下沉积水坑游泳减速，跃上右岸脱困，配原版「药水 + 爆弹」
 * 2. 严密防贴底边白嫖 & 双层稳稳卡脚零卡身。
*/

// ======================================================
// 模式 0：16 间房（复刻原版 EV0 R00..R15 空间结构、路线与道具）
// ======================================================
export function buildEvent0Rooms() {
  return [
    // R00: 1公寓起跑线 + 全纵深宽阔跳远土坡（原版道具：木棍 + 石块）
    {
      idx: 0,
      shortName: '1公寓起跑',
      name: '01/16 1公寓起跑坪',
      theme: 'campus_start',
      width: 640,
      yMin: 140,
      yMax: 188,
      spawn: { x: 170, y: 164, z: 0, facing: 1 },
      exit: { dir: 'right', x: 614, zMin: 0 },
      obstacles: [
        { x: 386, yMin: 138, yMax: 190, w: 96, h: 16, kind: 'mound', label: '起跑土坡' },
      ],
      weapons: [
        { kind: 'stick', x: 295, y: 164, z: 0 },
        { kind: 'rock',  x: 510, y: 172, z: 0 },
      ],
    },

    // R01: 合一楼西街（紧凑街道鼓励近身肉搏抢道具，原版双木棍/铁管）
    {
      idx: 1,
      shortName: '合一楼街',
      name: '02/16 合一楼西街',
      theme: 'campus_street',
      width: 520,
      yMin: 140,
      yMax: 186,
      spawn: { x: 38, y: 162, z: 0, facing: 1 },
      exit: { dir: 'right', x: 494, zMin: 0 },
      obstacles: [],
      weapons: [
        { kind: 'stick', x: 205, y: 168, z: 0 },
        { kind: 'club',  x: 342, y: 156, z: 0 },
      ],
    },

    // R02: 穿堂北航教室（1:1 原版民居客厅空间：中央讲台课桌可从前后过道绕行或跳上桌面翻越；右侧实体南墙垛夹出清晰门洞；原版道具：药水 + 爆弹）
    {
      idx: 2,
      shortName: '穿堂教室',
      name: '03/16 穿堂北航教室',
      theme: 'buaa_classroom',
      width: 448,
      yMin: 144,
      yMax: 188,
      spawn: { x: 36, y: 166, z: 0, facing: 1 },
      exit: { dir: 'right', x: 422, zMin: 0, yMin: 144, yMax: 172 },
      obstacles: [
        { x: 136, yMin: 154, yMax: 176, w: 156, h: 16, kind: 'platform', style: 'classroom_podium', solidBase: true, label: '教室讲台课桌' },
        // 右侧门洞下方的实体教室隔墙立柱（让玩家肉眼直接看清上方门洞，贴下边走自然被门框导向门洞，零空气墙疑惑）
        { x: 412, yMin: 173, yMax: 190, w: 36,  h: 34, kind: 'platform', style: 'stone_step', solidBase: true, label: '教室右墙垛' },
      ],
      weapons: [
        { kind: 'potion', x: 196, y: 164, z: 16 },
        { kind: 'bomb',   x: 318, y: 178, z: 0 },
      ],
    },

    // R03: 知行庭院双阶上连廊（还原原版 Row 4 三路线：左黄斜阶直上二楼贯穿北连廊 / 中央「↑」爬梯 / 一楼碎石庭院接右黄斜阶）
    {
      idx: 3,
      shortName: '知行阶梯',
      name: '04/16 知行庭院双阶连廊',
      theme: 'courtyard_stairs',
      width: 496,
      yMin: 140,
      yMax: 190,
      spawn: { x: 36, y: 174, z: 0, facing: 1 },
      exit: { dir: 'right', x: 470, zMin: 24 },
      obstacles: [
        // 路线1：进门左侧黄色斜向宽台阶（x=68..126）平滑跑上 z=32 二楼北侧贯穿连廊
        { x: 68,  yMin: 140, yMax: 162, w: 58,  h: 32, zLeft: 0, zRight: 32, kind: 'slope', style: 'yellow_stairs', label: '左侧上楼斜阶' },
        { x: 124, yMin: 140, yMax: 162, w: 372, h: 32, kind: 'platform', style: 'campus_walkway_warm', solidBase: true, sealBack: true, label: '二楼贯穿连廊' },
        // 路线2：庭院正中央白墙「↑」镂空外挂钢梯，全纵深可抓梯随时爬上二楼连廊
        { x: 236, yMin: 146, yMax: 186, visualFootY: 176, deckYMin: 140, w: 22, h: 32, topZ: 32, topSnapX: 247, kind: 'ladder', style: 'steel_ladder', label: '中庭爬梯' },
        // 路线3：一楼碎石庭院激战至右端，沿右侧黄色斜阶登上二楼出口台
        { x: 366, yMin: 162, yMax: 190, w: 62,  h: 32, zLeft: 0, zRight: 32, kind: 'slope', style: 'yellow_stairs', label: '右侧上楼斜阶' },
        { x: 426, yMin: 162, yMax: 190, w: 70,  h: 32, kind: 'platform', style: 'stone_step', solidBase: true, label: '二楼右出口台' },
      ],
      weapons: [
        { kind: 'rock',  x: 182, y: 178, z: 0 },
        { kind: 'stick', x: 196, y: 150, z: 32 },
      ],
    },

    // R04: 老主楼红绿坡屋顶与深巷（1:1 原版双层空间：屋顶占 y=142..176，掉进楼间缺口或滑出前檐真实落到 z=0 一楼深巷捡补偿大轮胎，爬钢梯重返屋顶出房）
    {
      idx: 4,
      shortName: '老主楼屋顶',
      name: '05/16 老主楼屋顶与深巷',
      theme: 'high_walkway_1',
      width: 540,
      yMin: 142,
      yMax: 190,
      spawn: { x: 38, y: 158, z: 36, facing: 1 },
      exit: { dir: 'right', x: 514, zMin: 24, yMin: 142, yMax: 178 },
      obstacles: [
        { x: 0,   yMin: 142, yMax: 176, w: 236, h: 36, kind: 'platform', style: 'red_roof', solidBase: true, sealBack: true, label: '西翼红瓦屋顶' },
        { x: 292, yMin: 142, yMax: 176, w: 248, h: 36, kind: 'platform', style: 'green_roof', solidBase: true, sealBack: true, label: '东翼绿瓦屋顶' },
        // 楼间深巷与右端檐下双钢梯：梯脚稳踩 z=0 一楼深巷地面（y=186），梯顶直通屋顶走道面并探出弯头扶手
        { x: 266, yMin: 146, yMax: 190, visualFootY: 186, deckYMin: 142, w: 24, h: 36, topZ: 36, topSnapX: 306, kind: 'ladder', style: 'steel_ladder', label: '深巷爬梯' },
        { x: 484, yMin: 164, yMax: 190, visualFootY: 188, deckYMin: 142, w: 24, h: 36, topZ: 36, topSnapX: 495, kind: 'ladder', style: 'steel_ladder', label: '右端登顶梯' },
      ],
      weapons: [
        { kind: 'tire', x: 172, y: 184, z: 0 },
        { kind: 'tire', x: 382, y: 158, z: 36 },
      ],
    },

    // R05: 三四号教学楼高低屋顶与深巷（1:1 原版三段高低瓦顶 + 真实 z=0 檐下深巷 + 原版双大轮胎）
    {
      idx: 5,
      shortName: '三四号屋顶',
      name: '06/16 三四号楼高低屋顶',
      theme: 'high_walkway_2',
      width: 560,
      yMin: 142,
      yMax: 190,
      spawn: { x: 38, y: 158, z: 40, facing: 1 },
      exit: { dir: 'right', x: 534, zMin: 22, yMin: 142, yMax: 178 },
      obstacles: [
        { x: 0,   yMin: 142, yMax: 176, w: 168, h: 40, kind: 'platform', style: 'red_roof', solidBase: true, sealBack: true, label: '西高屋顶' },
        { x: 214, yMin: 142, yMax: 176, w: 182, h: 24, kind: 'platform', style: 'blue_roof', solidBase: true, sealBack: true, label: '中段蓝瓦顶' },
        { x: 442, yMin: 142, yMax: 176, w: 118, h: 34, kind: 'platform', style: 'red_roof', solidBase: true, sealBack: true, label: '桥头高檐' },
        { x: 190, yMin: 146, yMax: 190, visualFootY: 186, deckYMin: 142, w: 24, h: 24, topZ: 24, topSnapX: 226, kind: 'ladder', style: 'steel_ladder', label: '中巷爬梯' },
        { x: 416, yMin: 146, yMax: 190, visualFootY: 186, deckYMin: 142, w: 24, h: 34, topZ: 34, topSnapX: 456, kind: 'ladder', style: 'steel_ladder', label: '东檐钢梯' },
        { x: 504, yMin: 164, yMax: 190, visualFootY: 188, deckYMin: 142, w: 24, h: 34, topZ: 34, topSnapX: 515, kind: 'ladder', style: 'steel_ladder', label: '右端登顶梯' },
      ],
      weapons: [
        { kind: 'tire', x: 280, y: 158, z: 24 },
        { kind: 'tire', x: 412, y: 183, z: 0 },
      ],
    },

    // R06: 绿园跨湖双层桥（1:1 原版连续窄上桥 z=40，架空 solidBase:false 桥下可畅游，水域覆盖全纵深）
    {
      idx: 6,
      shortName: '绿园双层桥',
      name: '07/16 绿园跨湖双层桥',
      theme: 'double_bridge',
      width: 580,
      yMin: 142,
      yMax: 190,
      spawn: { x: 38, y: 154, z: 40, facing: 1 },
      exit: { dir: 'right', x: 554, zMin: 0 },
      obstacles: [
        { x: 0,   yMin: 142, yMax: 166, w: 580, h: 40, kind: 'platform', style: 'bridge_deck', label: '绿园跨湖高架桥' },
        { x: 190, yMin: 140, yMax: 192, w: 390, h: 0,  kind: 'water', label: '绿园河道' },
      ],
      weapons: [
        { kind: 'stick', x: 148, y: 154, z: 40 },
        { kind: 'club',  x: 455, y: 154, z: 40 },
      ],
    },

    // R07: 11公寓沿街停车区·爬楼上天桥（还原原版 Row 8 空间：踩红/蓝/白车与报刊亭顶连跳，右端一楼被公寓封死，沿双「↑」爬梯登二楼天桥出房）
    {
      idx: 7,
      shortName: '11公寓车街',
      name: '08/16 11公寓车街·爬楼上桥',
      theme: 'parked_cars',
      backdropKey: 'buaa_dorms_11', // 可直接替换为任意北航公寓街背景 key，道路截断与爬梯由 obstacles 自动驱动
      roadEndX: 448,
      width: 600,
      yMin: 140,
      yMax: 186,
      spawn: { x: 38, y: 176, z: 0, facing: 1 },
      exit: { dir: 'right', x: 574, zMin: 24 },
      obstacles: [
        { x: 104, yMin: 140, yMax: 168, w: 64, h: 24, kind: 'roof', vehicle: 'red_car',   solidBody: true, sealBack: true, label: '复古红车' },
        { x: 180, yMin: 140, yMax: 168, w: 64, h: 24, kind: 'roof', vehicle: 'blue_car',  solidBody: true, sealBack: true, label: '复古蓝车' },
        { x: 256, yMin: 140, yMax: 168, w: 66, h: 24, kind: 'roof', vehicle: 'white_car', solidBody: true, sealBack: true, label: '校园白车' },
        { x: 336, yMin: 140, yMax: 168, w: 72, h: 30, kind: 'roof', vehicle: 'kiosk',     solidBody: true, sealBack: true, label: '校园报刊亭' },
        // 右端封路公寓二楼过街天桥台
        { x: 436, yMin: 140, yMax: 186, visualFootY: 184, deckYMin: 140, w: 26, h: 34, topZ: 34, topSnapX: 476, deadEndClimb: true, kind: 'ladder', style: 'steel_ladder', label: '公寓登桥爬梯' },
        { x: 460, yMin: 140, yMax: 188, w: 140, h: 34, kind: 'platform', style: 'campus_walkway_warm', solidBase: true, sealBack: true, label: '11公寓过街天桥' },
      ],
      weapons: [
        { kind: 'stick', x: 208, y: 178, z: 0 },
        { kind: 'club',  x: 418, y: 178, z: 0 },
      ],
    },

    // R08: 如心楼高架绿墙步道（还原原版 Row 9 空间：承接 R07 二楼，全员出生在宽阔高架步道顶面 z=28 狂奔，掉下前缘才落入墙根沟道）
    {
      idx: 8,
      shortName: '如心高架道',
      name: '09/16 如心楼高架绿墙道',
      theme: 'overpass_wall',
      width: 540,
      yMin: 140,
      yMax: 188,
      spawn: { x: 42, y: 156, z: 28, facing: 1 },
      exit: { dir: 'right', x: 514, zMin: 0 },
      obstacles: [
        { x: 0, yMin: 140, yMax: 174, w: 492, h: 28, kind: 'platform', style: 'green_wall_top', solidBase: true, sealBack: true, label: '如心高架步道' },
      ],
      weapons: [
        { kind: 'stick',    x: 242, y: 156, z: 28 },
        { kind: 'dumbbell', x: 432, y: 158, z: 28 },
      ],
    },

    // R09: 绿园林荫土路（紧凑林荫土路，原版石块 + 木棍 + 爆弹混战）
    {
      idx: 9,
      shortName: '绿园林荫路',
      name: '10/16 绿园林荫土路',
      theme: 'grove_dirt',
      width: 500,
      yMin: 140,
      yMax: 186,
      spawn: { x: 38, y: 164, z: 0, facing: 1 },
      exit: { dir: 'right', x: 474, zMin: 0 },
      obstacles: [],
      weapons: [
        { kind: 'rock',  x: 158, y: 172, z: 0 },
        { kind: 'stick', x: 265, y: 154, z: 0 },
        { kind: 'bomb',  x: 372, y: 172, z: 0 },
      ],
    },

    // R10: 求是水闸·45°斜滑道管廊口（贴图与水闸滑道完全解耦，后续可随时替换 backdropKey 为更贴合北航水系实景的贴图）
    {
      idx: 10,
      shortName: '求是水闸',
      name: '11/16 求是水闸·斜滑道入口',
      theme: 'sluice_gate',
      backdropKey: 'buaa_sluice_wall',
      width: 480,
      yMin: 142,
      yMax: 188,
      spawn: { x: 38, y: 168, z: 0, facing: 1 },
      exit: { dir: 'right', x: 432, zMin: 0, yMin: 142, yMax: 172 },
      obstacles: [
        { x: 102, yMin: 142, yMax: 186, visualFootY: 180, deckYMin: 142, w: 26, h: 38, topZ: 38, topSnapX: 132, kind: 'ladder', style: 'iron_climb_mesh', label: '水闸铁格爬网' },
        { x: 100, yMin: 142, yMax: 170, w: 232, h: 38, kind: 'platform', style: 'sluice_deck', label: '水闸顶管道桥' },
        // 原版水闸右端 45° 青色斜向滑水槽：从 z=38 平滑加速俯冲滑入暗渠拱门
        { x: 332, yMin: 142, yMax: 170, w: 72,  h: 38, zLeft: 38, zRight: 4, slideVx: 0.85, kind: 'slope', style: 'sluice_slide', label: '水闸斜滑道' },
        { x: 196, yMin: 140, yMax: 190, w: 284, h: 0,  kind: 'water', label: '入水暗渠口' },
        // 右下角低矮水闸混凝土导流护墩（不遮挡后方石拱门洞，自然引导下路选手进门）
        { x: 430, yMin: 175, yMax: 190, w: 50,  h: 16, kind: 'platform', style: 'sluice_deck', solidBase: true, label: '水闸南护墩' },
      ],
      weapons: [
        { kind: 'stick',  x: 168, y: 156, z: 38 },
        { kind: 'potion', x: 276, y: 156, z: 38 },
      ],
    },

    // R11: 北航地下管廊 1（左进水砖台 z=22 + 全纵深暗渠水 + 架空上层检修铁桥 + 右端衔接砖台）
    {
      idx: 11,
      shortName: '地下管廊1',
      name: '12/16 校园地下管廊 · 第一段',
      theme: 'culvert_1',
      width: 540,
      yMin: 144,
      yMax: 188,
      spawn: { x: 38, y: 164, z: 22, facing: 1 },
      exit: { dir: 'right', x: 514, zMin: 0 },
      obstacles: [
        { x: 0,   yMin: 144, yMax: 188, w: 74,  h: 22, kind: 'platform', style: 'sewer_stone', label: '进渠砖阶' },
        { x: 74,  yMin: 142, yMax: 190, w: 466, h: 0,  kind: 'water', label: '暗渠深水' },
        { x: 130, yMin: 144, yMax: 186, visualFootY: 180, deckYMin: 144, w: 24, h: 40, topZ: 40, topSnapX: 152, kind: 'ladder', style: 'steel_ladder', label: '检修扶梯' },
        { x: 130, yMin: 144, yMax: 170, w: 274, h: 40, kind: 'platform', style: 'sewer_grate', label: '上层检修铁桥' },
        { x: 468, yMin: 144, yMax: 188, w: 72,  h: 16, kind: 'platform', style: 'sewer_stone', label: '东段砖台' },
      ],
      weapons: [
        { kind: 'rock',  x: 195, y: 156, z: 40 },
        { kind: 'stick', x: 320, y: 156, z: 40 },
      ],
    },

    // R12: 北航地下管廊 2（贴图与瀑布管口位置由 backdropKey / waterfalls 配置驱动，换北航新贴图时改 waterfalls: [] 即可无痕切换）
    {
      idx: 12,
      shortName: '地下管廊2',
      name: '13/16 校园地下管廊 · 瀑布石墩',
      theme: 'culvert_2',
      backdropKey: 'buaa_culvert_2',
      waterfalls: [0.248, 0.752],
      width: 540,
      yMin: 144,
      yMax: 188,
      spawn: { x: 38, y: 160, z: 40, facing: 1 },
      exit: { dir: 'right', x: 514, zMin: 0 },
      obstacles: [
        { x: 0,   yMin: 144, yMax: 174, w: 92,  h: 40, kind: 'platform', style: 'sewer_stone', label: '进水高台' },
        { x: 92,  yMin: 142, yMax: 190, w: 448, h: 0,  kind: 'water', label: '瀑布蓄水渠' },
        { x: 164, yMin: 144, yMax: 184, w: 86,  h: 18, kind: 'platform', style: 'sewer_stone', label: '石砖墩 1' },
        { x: 318, yMin: 144, yMax: 184, w: 92,  h: 18, kind: 'platform', style: 'sewer_stone', label: '石砖墩 2' },
        { x: 452, yMin: 144, yMax: 176, w: 88,  h: 22, kind: 'platform', style: 'sewer_grate', label: '排水铁栅台' },
      ],
      weapons: [
        { kind: 'tire', x: 206, y: 164, z: 18 },
        { kind: 'tire', x: 362, y: 164, z: 18 },
      ],
    },

    // R13: 北航地下管廊 3（左高砖台入铁栅深水池 + 右端出井高台 solidBase:true 挂壁钢梯爬升出井）
    {
      idx: 13,
      shortName: '地下管廊3',
      name: '14/16 校园地下管廊 · 出井口',
      theme: 'culvert_3',
      width: 520,
      yMin: 144,
      yMax: 188,
      spawn: { x: 38, y: 162, z: 28, facing: 1 },
      exit: { dir: 'right', x: 494, zMin: 24 },
      obstacles: [
        { x: 0,   yMin: 144, yMax: 178, w: 84,  h: 28, kind: 'platform', style: 'sewer_stone', label: '西高砖台' },
        { x: 84,  yMin: 142, yMax: 190, w: 300, h: 0,  kind: 'water', label: '深水铁栅渠' },
        { x: 205, yMin: 144, yMax: 176, w: 112, h: 20, kind: 'platform', style: 'sewer_grate', label: '中央铁栅台' },
        { x: 360, yMin: 144, yMax: 188, visualFootY: 184, deckYMin: 144, w: 26, h: 38, topZ: 38, topSnapX: 398, deadEndClimb: true, kind: 'ladder', style: 'steel_ladder', label: '出井钢梯' },
        { x: 384, yMin: 144, yMax: 188, w: 136, h: 38, kind: 'platform', style: 'sewer_stone', solidBase: true, label: '出井高台' },
      ],
      weapons: [
        { kind: 'rock',  x: 235, y: 160, z: 20 },
        { kind: 'stick', x: 292, y: 160, z: 20 },
      ],
    },

    // R14: 航博前坪后勤街（实心红色保障集装箱占上半区，踩箱顶高跳或走窄道冲刺）
    {
      idx: 14,
      shortName: '航博坪',
      name: '15/16 航博前坪后勤街',
      theme: 'campus_yard',
      width: 540,
      yMin: 140,
      yMax: 184,
      spawn: { x: 38, y: 172, z: 0, facing: 1 },
      exit: { dir: 'right', x: 514, zMin: 0 },
      obstacles: [
        { x: 242, yMin: 140, yMax: 168, w: 104, h: 30, kind: 'roof', vehicle: 'container', solidBody: true, sealBack: true, label: '航博保障集装箱' },
      ],
      weapons: [
        { kind: 'rock',  x: 155, y: 174, z: 0 },
        { kind: 'stick', x: 395, y: 172, z: 0 },
      ],
    },

    // R15: 学院路37号东门终点坪（全纵深终点沙坑坡 + GOAL 冲线）
    {
      idx: 15,
      shortName: '东门GOAL',
      name: '16/16 学院路东门终点坪',
      theme: 'campus_finish',
      width: 520,
      yMin: 140,
      yMax: 188,
      spawn: { x: 38, y: 164, z: 0, facing: 1 },
      exit: null,
      obstacles: [
        { x: 174, yMin: 138, yMax: 190, w: 96, h: 16, kind: 'mound', label: '终点沙坑坡' },
        { x: 432, yMin: 136, yMax: 196, w: 16, h: 64, kind: 'finish', dir: 'right', label: 'GOAL' },
      ],
      weapons: [
        { kind: 'stick', x: 122, y: 168, z: 0 },
        { kind: 'stick', x: 335, y: 166, z: 0 },
      ],
    },
  ];
}

// ======================================================
// 模式 1：8 间房（复刻原版 EV1 R00..R07 障碍屋空间、机关与道具）
// ======================================================
export function buildEvent1Rooms() {
  return [
    // R00: 5公寓体能馆入口操场（全纵深木跨栏 + 右下护栏墩引导对齐右上角彩灯「入口」大门）
    {
      idx: 0,
      shortName: '5公寓入口',
      name: '01/08 5公寓物美入口坪',
      theme: 'ev1_entrance',
      width: 580,
      yMin: 140,
      yMax: 188,
      spawn: { x: 170, y: 164, z: 0, facing: 1 },
      exit: { dir: 'right', x: 534, zMin: 0, yMin: 140, yMax: 168 },
      obstacles: [
        { x: 356, yMin: 138, yMax: 190, w: 16, h: 14, kind: 'hurdle', label: '入口木栏' },
        { x: 524, yMin: 169, yMax: 190, w: 56, h: 28, kind: 'platform', style: 'stone_step', solidBase: true, label: '入口南侧护台' },
      ],
      weapons: [
        { kind: 'rock',  x: 280, y: 170, z: 0 },
        { kind: 'stick', x: 455, y: 156, z: 0 },
      ],
    },

    // R01: 体操馆天花板弹簧 + 红钢梯 U 字房（右端设真实敞口梯井 + 实体封底墙，一楼绝不穿梯白跑）
    {
      idx: 1,
      shortName: '体操弹簧馆',
      name: '02/08 体操弹簧梯房',
      theme: 'ev1_spring_room',
      width: 456,
      yMin: 146,
      yMax: 190,
      uTurnX: 356,
      spawn: { x: 42, y: 170, z: 0, facing: 1 },
      exit: { dir: 'left', x: 34, zMin: 34 },
      obstacles: [
        { x: 144, yMin: 144, yMax: 184, w: 28, h: 16, zMin: 24, zMax: 52, kind: 'ceiling_spring', label: '天花板弹簧1' },
        { x: 248, yMin: 144, yMax: 184, w: 28, h: 16, zMin: 24, zMax: 52, kind: 'ceiling_spring', label: '天花板弹簧2' },
        { x: 376, yMin: 146, yMax: 190, visualFootY: 184, deckYMin: 146, deadEndClimb: true, style: 'red_gym_ladder', w: 28, h: 44, topZ: 44, topSnapX: 366, kind: 'ladder', label: '红钢爬梯' },
        { x: 0,   yMin: 146, yMax: 182, w: 122, h: 44, solidCeiling: true, kind: 'platform', style: 'gym_catwalk', label: '二楼左出口台' },
        { x: 184, yMin: 146, yMax: 182, w: 54,  h: 44, solidCeiling: true, kind: 'platform', style: 'gym_catwalk', label: '二楼中跳台' },
        { x: 292, yMin: 146, yMax: 182, w: 84,  h: 44, solidCeiling: true, kind: 'platform', style: 'gym_catwalk', label: '二楼东桥' },
        { x: 404, yMin: 146, yMax: 190, w: 52,  h: 44, solidBase: true, sealBack: true, kind: 'platform', style: 'gym_catwalk', label: '东端封底台' },
      ],
      weapons: [
        { kind: 'rock',  x: 198, y: 174, z: 0 },
        { kind: 'stick', x: 348, y: 164, z: 44 },
      ],
    },

    // R02: 北航游泳馆双层长桥（一楼全纵深真泳池 + 二楼跳水长桥 + 左右通底白钢泳池梯）
    {
      idx: 2,
      shortName: '泳池长桥',
      name: '03/08 游泳馆双层长桥',
      theme: 'ev1_pool_room',
      width: 480,
      yMin: 146,
      yMax: 190,
      spawn: { x: 42, y: 160, z: 44, facing: 1 },
      exit: { dir: 'right', x: 454, zMin: 34 },
      obstacles: [
        { x: 0,   yMin: 144, yMax: 192, w: 480, h: 0, kind: 'water', label: '奥运泳池' },
        { x: 52,  yMin: 146, yMax: 190, visualFootY: 184, deckYMin: 146, style: 'pool_ladder', w: 24, h: 44, topZ: 44, topSnapX: 84, kind: 'ladder', label: '西泳池白梯' },
        { x: 392, yMin: 146, yMax: 190, visualFootY: 184, deckYMin: 146, style: 'pool_ladder', w: 24, h: 44, topZ: 44, topSnapX: 424, kind: 'ladder', label: '东泳池白梯' },
        { x: 0,   yMin: 146, yMax: 174, w: 480, h: 44, kind: 'platform', style: 'purple_deck', label: '二楼跳水长桥' },
      ],
      weapons: [
        { kind: 'rock',  x: 175, y: 160, z: 44 },
        { kind: 'stick', x: 305, y: 160, z: 44 },
      ],
    },

    // R03: 工训中心滚动圆筒室（3 根错峰滚动白圆筒 + 右端敞口绿宽阶梯井 + 实体封底墙）
    {
      idx: 3,
      shortName: '工训滚筒室',
      name: '04/08 工训滚动圆筒室',
      theme: 'ev1_roller_room',
      width: 480,
      yMin: 146,
      yMax: 190,
      uTurnX: 386,
      spawn: { x: 42, y: 170, z: 0, facing: 1 },
      exit: { dir: 'left', x: 34, zMin: 34 },
      obstacles: [
        { x: 145, curX: 145, minX: 68, maxX: 376, vx: -1.15, yMin: 144, yMax: 192, w: 16, h: 14, kind: 'rolling_barrel', label: '实验滚筒1' },
        { x: 252, curX: 252, minX: 68, maxX: 376, vx: -1.15, yMin: 144, yMax: 192, w: 16, h: 14, kind: 'rolling_barrel', label: '实验滚筒2' },
        { x: 358, curX: 358, minX: 68, maxX: 376, vx: -1.15, yMin: 144, yMax: 192, w: 16, h: 14, kind: 'rolling_barrel', label: '实验滚筒3' },
        { x: 404, yMin: 146, yMax: 190, visualFootY: 184, deckYMin: 146, deadEndClimb: true, style: 'green_wide_stairs', w: 28, h: 44, topZ: 44, topSnapX: 394, kind: 'ladder', label: '工训绿阶梯' },
        { x: 0,   yMin: 146, yMax: 180, w: 404, h: 44, solidCeiling: true, kind: 'platform', style: 'blue_deck', label: '二楼蓝钢廊' },
        { x: 432, yMin: 146, yMax: 190, w: 48,  h: 44, solidBase: true, sealBack: true, kind: 'platform', style: 'blue_deck', label: '工训东封底台' },
      ],
      weapons: [
        { kind: 'rock',  x: 310, y: 174, z: 0 },
        { kind: 'stick', x: 215, y: 162, z: 44 },
      ],
    },

    // R04: 双层逆向跑步机 + 三联银滚筒房（右端敞口折返梯井 + 实体封底墙 + 二楼红黑逆向传送带）
    {
      idx: 4,
      shortName: '跑步机滚筒',
      name: '05/08 双层逆向跑步机房',
      theme: 'ev1_conveyor_room',
      width: 500,
      yMin: 146,
      yMax: 190,
      uTurnX: 400,
      spawn: { x: 42, y: 170, z: 0, facing: 1 },
      exit: { dir: 'left', x: 34, zMin: 34 },
      obstacles: [
        { x: 96,  yMin: 144, yMax: 192, w: 288, h: 2,  kind: 'conveyor', vx: -0.95, label: '一楼逆向跑步机' },
        { x: 112, yMin: 144, yMax: 192, w: 252, h: 12, zMin: 22, zMax: 40, kind: 'overhead_roller', label: '三联银滚筒' },
        { x: 418, yMin: 146, yMax: 190, visualFootY: 184, deckYMin: 146, deadEndClimb: true, style: 'steel_ladder', w: 28, h: 44, topZ: 44, topSnapX: 408, kind: 'ladder', label: '折返白钢梯' },
        { x: 0,   yMin: 146, yMax: 180, w: 418, h: 44, solidCeiling: true, kind: 'platform', style: 'conveyor_upper', label: '二楼滚筒廊' },
        { x: 446, yMin: 146, yMax: 190, w: 54,  h: 44, solidBase: true, sealBack: true, kind: 'platform', style: 'conveyor_upper', label: '跑步机房东封底台' },
        // 复刻原版 EV1 R04 二楼红黑逆向传送带（向左折返时受到向右 +0.78 逆向履带阻力，冲刺连跳破局）
        { x: 86,  yMin: 148, yMax: 178, w: 132, h: 1, baseZ: 44, kind: 'conveyor', vx: 0.78, label: '二楼西逆向带' },
        { x: 244, yMin: 148, yMax: 178, w: 136, h: 1, baseZ: 44, kind: 'conveyor', vx: 0.78, label: '二楼东逆向带' },
      ],
      weapons: [
        { kind: 'rock',  x: 348, y: 174, z: 0 },
        { kind: 'stick', x: 388, y: 162, z: 44 },
      ],
    },

    // R05: 无梯横杠弹簧馆（右端全纵深助跳弹板 + 原版绿色中继横台 z=22 + 封底护台，贴任意纵深跑到底均能顺畅弹上二楼）
    {
      idx: 5,
      shortName: '无梯弹簧馆',
      name: '06/08 高难无梯弹簧馆',
      theme: 'ev1_spring_room2',
      width: 456,
      yMin: 146,
      yMax: 190,
      uTurnX: 348,
      spawn: { x: 42, y: 170, z: 0, facing: 1 },
      exit: { dir: 'left', x: 34, zMin: 34 },
      obstacles: [
        { x: 144, yMin: 144, yMax: 186, w: 28, h: 16, zMin: 24, zMax: 52, kind: 'ceiling_spring', label: '天花板弹簧1' },
        { x: 248, yMin: 144, yMax: 186, w: 28, h: 16, zMin: 24, zMax: 52, kind: 'ceiling_spring', label: '天花板弹簧2' },
        { x: 364, yMin: 144, yMax: 192, w: 36, h: 8,  kind: 'spring', label: '右侧高弹跳板' },
        { x: 400, yMin: 146, yMax: 190, w: 46, h: 22, kind: 'platform', style: 'gym_catwalk', label: '原版绿中继横台' },
        { x: 0,   yMin: 146, yMax: 182, w: 122, h: 44, solidCeiling: true, kind: 'platform', style: 'gym_catwalk', label: '二楼出口台' },
        { x: 184, yMin: 146, yMax: 182, w: 54,  h: 44, solidCeiling: true, kind: 'platform', style: 'gym_catwalk', label: '二楼中岛' },
        { x: 292, yMin: 146, yMax: 182, w: 54,  h: 44, solidCeiling: true, kind: 'platform', style: 'gym_catwalk', label: '二楼东桥' },
        { x: 346, yMin: 146, yMax: 184, w: 110, h: 44, kind: 'platform', style: 'gym_catwalk', label: '二楼着陆台' },
      ],
      weapons: [
        { kind: 'rock',  x: 324, y: 174, z: 0 },
        { kind: 'stick', x: 84,  y: 164, z: 44 },
      ],
    },

    // R06: 全黑暗室吊灯塌陷水坑厅（还原原版 st=0x37：踩穿洋红「陷」毯即落入 z=-12 下沉积水暗坑游泳起跳脱困，零瞬移，原版药水+爆弹）
    {
      idx: 6,
      shortName: '暗室陷阱坑',
      name: '07/08 全黑暗室塌陷坑',
      theme: 'ev1_dark_trap',
      width: 456,
      yMin: 146,
      yMax: 190,
      spawn: { x: 38, y: 168, z: 0, facing: 1 },
      exit: { dir: 'right', x: 430, zMin: 0 },
      obstacles: [
        { x: 176, yMin: 144, yMax: 192, w: 88, h: 0, depthZ: -12, kind: 'sunken_trap', style: 'red_carpet_trap', label: '塌陷积水暗坑' },
      ],
      weapons: [
        { kind: 'potion', x: 112, y: 162, z: 0 },
        { kind: 'bomb',   x: 138, y: 180, z: 0 },
      ],
    },

    // R07: 老东门「出口」向左冲线终点场（地洞1封死上沿、地洞2封死下沿、木栏封死全纵深）
    {
      idx: 7,
      shortName: '老东门GOAL',
      name: '08/08 老东门冲刺终点',
      theme: 'ev1_exit_finish',
      width: 520,
      yMin: 140,
      yMax: 188,
      spawn: { x: 458, y: 164, z: 0, facing: -1 },
      exit: null,
      obstacles: [
        { x: 356, yMin: 138, yMax: 166, w: 24, h: 0,  kind: 'hole', label: '地洞1' },
        { x: 274, yMin: 164, yMax: 190, w: 24, h: 0,  kind: 'hole', label: '地洞2' },
        { x: 188, yMin: 138, yMax: 190, w: 16, h: 14, kind: 'hurdle', label: '终点木栏' },
        { x: 76,  yMin: 136, yMax: 196, w: 16, h: 64, kind: 'finish', dir: 'left', label: 'GOAL' },
      ],
      weapons: [
        { kind: 'rock',  x: 392, y: 152, z: 0 },
        { kind: 'stick', x: 232, y: 172, z: 0 },
      ],
    },
  ];
}
