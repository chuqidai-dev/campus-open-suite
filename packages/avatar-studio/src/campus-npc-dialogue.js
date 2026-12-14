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

  // 12. 白马湖院区（杭州创新研究院）六大片区
  bmh_gate_east_in: 'bmh_gate',
  bmh_gate_west_in: 'bmh_gate',
  bmh_flag_plaza_pair: 'bmh_gate',
  bmh_conv_front_walk: 'bmh_gate',
  bmh_chat_gate: 'bmh_gate',

  bmh_core_ring_pair: 'bmh_courtyard',
  bmh_core_ring_solo: 'bmh_courtyard',
  bmh_core_arcade_walk: 'bmh_courtyard',
  bmh_core_diag_nw_se: 'bmh_courtyard',
  bmh_core_diag_ne_sw: 'bmh_courtyard',
  bmh_chat_mirror: 'bmh_courtyard',
  bmh_chat_arcade: 'bmh_courtyard',

  bmh_bridge_pair: 'bmh_bridge',
  bmh_bridge_solo: 'bmh_bridge',
  bmh_chat_bridge: 'bmh_bridge',

  bmh_west_lake_jog: 'bmh_lakeside',
  bmh_south_shore_pair: 'bmh_lakeside',
  bmh_t3_south_prom: 'bmh_lakeside',
  bmh_ne_river_walk: 'bmh_lakeside',
  bmh_chat_se_stage: 'bmh_lakeside',
  bmh_chat_t3_plaza: 'bmh_lakeside',

  bmh_east_lake_jog: 'bmh_gym_canteen',
  bmh_gym_canteen_pair: 'bmh_gym_canteen',
  bmh_gym_canteen_pair_b: 'bmh_gym_canteen',
  bmh_gym_dorm_ew: 'bmh_gym_canteen',
  bmh_chat_canteen: 'bmh_gym_canteen',

  bmh_dorm_river_pair: 'bmh_dorms',
  bmh_dorm12_court: 'bmh_dorms',
  bmh_dorm23_court: 'bmh_dorms',
  bmh_se_gate_corridor: 'bmh_dorms',
  bmh_chat_dorms: 'bmh_dorms',

  // 13. 沙河校区七大片区
  sh_axis_west_walk: 'sh_axis',
  sh_axis_east_pair: 'sh_axis',
  sh_axis_center_stroll: 'sh_axis',
  sh_south_gate_in_west: 'sh_axis',
  sh_south_gate_in_east: 'sh_axis',
  sh_sw_gate_park_walk: 'sh_axis',
  sh_se_gate_park_walk: 'sh_axis',
  sh_chat_century_bell: 'sh_axis',
  sh_chat_motto_stone: 'sh_axis',

  sh_lake_south_terrace_pair: 'sh_lake',
  sh_lake_arch_bridge_walk: 'sh_lake',
  sh_lake_arch_bridge_pair: 'sh_lake',
  sh_lake_east_park_walk: 'sh_lake',
  sh_chat_lake_deck: 'sh_lake',

  sh_skymirror_west_walk: 'sh_skymirror',
  sh_skymirror_east_pair: 'sh_skymirror',
  sh_skymirror_bridge_cross: 'sh_skymirror',
  sh_main_forecourt_pair: 'sh_skymirror',
  sh_main_forecourt_west_walk: 'sh_skymirror',
  sh_library_west_promenade: 'sh_skymirror',
  sh_chat_skymirror: 'sh_skymirror',
  sh_chat_main_steps: 'sh_skymirror',
  sh_chat_library: 'sh_skymirror',

  sh_teaching_west_walk: 'sh_academic',
  sh_teaching_courtyard_pair: 'sh_academic',
  sh_teaching_courtyard_walk: 'sh_academic',
  sh_labs_east_pair: 'sh_academic',
  sh_lab1to4_portico_walk: 'sh_academic',
  sh_labs8to10_north_walk: 'sh_academic',
  sh_west1to4_courtyard_pair: 'sh_academic',
  sh_west5to7_courtyard_walk: 'sh_academic',
  sh_bldg8_forecourt_pair: 'sh_academic',
  sh_chat_teaching_deck: 'sh_academic',
  sh_chat_lab_portico: 'sh_academic',

  sh_west_eco_park_pair: 'sh_westgarden',
  sh_west_park_blue_jog_w: 'sh_westgarden',
  sh_west_park_blue_jog_e: 'sh_westgarden',
  sh_chat_motto_tree: 'sh_westgarden',

  sh_west_dorms_east_walk: 'sh_dorms',
  sh_west_dorms_heyun_b1_walk: 'sh_dorms',
  sh_west_dorms_tianwen_b1_pair: 'sh_dorms',
  sh_west_canteen_plaza_pair: 'sh_dorms',
  sh_west_canteen_forecourt_pair: 'sh_dorms',
  sh_east_dorms_south_pair: 'sh_dorms',
  sh_east_dorms_north_walk: 'sh_dorms',
  sh_east_canteen_walk: 'sh_dorms',
  sh_chat_heyun_b1: 'sh_dorms',
  sh_chat_west_canteen: 'sh_dorms',

  sh_aircraft_park_west_pair: 'sh_eastpark',
  sh_aircraft_park_east_walk: 'sh_eastpark',
  sh_sports_avenue_pair: 'sh_eastpark',
  sh_sports_stadium_walk: 'sh_eastpark',
  sh_gym_west_walk: 'sh_eastpark',
  sh_stadium_track_jog_1: 'sh_eastpark',
  sh_stadium_track_jog_2: 'sh_eastpark',
  sh_nc_jogger_1: 'sh_eastpark',
  sh_nc_jogger_2: 'sh_eastpark',
  sh_central_ave_north_sw: 'sh_eastpark',
  sh_central_ave_east_sw: 'sh_eastpark',
  sh_east_main_road_sw: 'sh_eastpark',
  sh_chat_aircraft_park: 'sh_eastpark',
  sh_chat_cosmos_flowers: 'sh_eastpark',
  sh_chat_gym_plaza: 'sh_eastpark',
  sh_chat_stadium_vip: 'sh_eastpark',

  // 14. 杭州国际校园七大片区
  hz_south_gate_west_in: 'hz_southgate',
  hz_south_gate_east_out: 'hz_southgate',
  hz_south_plaza_axis_pair: 'hz_southgate',
  hz_south_plaza_east_park: 'hz_southgate',
  hz_south_plaza_west_park: 'hz_southgate',
  hz_chat_south_gate: 'hz_southgate',
  hz_chat_south_plaza: 'hz_southgate',
  hz_chat_east_ring: 'hz_southgate',

  hz_south_stairs_prom_pair: 'hz_core',
  hz_south_stairs_axis_walk: 'hz_core',
  hz_lianyi_ripple_stroll: 'hz_core',
  hz_c5_east_west_walk: 'hz_core',
  hz_chat_ilovebuaa: 'hz_core',
  hz_chat_c2_library: 'hz_core',
  hz_chat_lianyi_ripple: 'hz_core',

  hz_wetland_park_pair: 'hz_wetland',
  hz_wetland_park_jog: 'hz_wetland',
  hz_chat_wetland: 'hz_wetland',

  hz_impression_garden_pair: 'hz_impression',
  hz_impression_garden_walk: 'hz_impression',
  hz_chat_impression: 'hz_impression',

  hz_r1_east_plaza_pair: 'hz_research',
  hz_r1_aprc_west_walk: 'hz_research',
  hz_r2_east_plaza_pair: 'hz_research',
  hz_r3_west_plaza_walk: 'hz_research',
  hz_west_avenue_walk: 'hz_research',
  hz_west_avenue_jog: 'hz_research',
  hz_east_avenue_pair: 'hz_research',
  hz_chat_r1_zfai: 'hz_research',
  hz_chat_r2_tms: 'hz_research',
  hz_chat_r3_court: 'hz_research',

  hz_l1l4_courtyard_pair: 'hz_labs_sports',
  hz_s2s4_arena_east_walk: 'hz_labs_sports',
  hz_s1_track_jog_1: 'hz_labs_sports',
  hz_s1_track_jog_2: 'hz_labs_sports',
  hz_south_ring_ew_pair: 'hz_labs_sports',
  hz_north_ring_ew_walk: 'hz_labs_sports',
  hz_chat_l1l4_court: 'hz_labs_sports',

  hz_south_dorm_axis_pair: 'hz_dorms',
  hz_north_dorm_axis_pair: 'hz_dorms',
  hz_chat_south_canteen: 'hz_dorms',
  hz_chat_north_canteen: 'hz_dorms',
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

  bmh_gate: [
    { npc: '杭研院新生', line: '刚刷脸过炬航弄正门闸机，迎宾镜面水池倒映着校名墙太气派了！' },
    { npc: '国旗广场同学', line: '红砖棋盘广场配两侧银杏台，在白马湖这边做科研心情都舒畅不少。' },
    { npc: '会议中心听众', line: '刚听完会议中心的学术报告，准备去圆形中庭走走消化一下灵感。' },
  ],
  bmh_courtyard: [
    { npc: '圆形拱廊同学', line: '27 跨白石圆形拱廊把 1 到 5 号科研楼串成一圈，下雨天串门也不湿鞋！' },
    { npc: '水镜中庭博士生', line: '傍晚站在中央水镜旁看红砖塔楼和晚霞倒影，简直是白马湖最出片的机位。' },
    { npc: '3号楼科研人', line: '组会刚开完，绕着中庭红砖环道走两圈顺便理一下实验数据！' },
  ],
  bmh_bridge: [
    { npc: '跨桥干饭人', line: '每天最快乐的时刻就是走过东侧红砖白石拱桥，直奔对岸食堂干饭！' },
    { npc: '拱桥散步同学', line: '站在拱桥桥顶吹着白马湖水系的微风，西边科研区东边生活区一览无余。' },
  ],
  bmh_lakeside: [
    { npc: '滨湖慢跑同学', line: '沿白马湖岸线从西岸一路跑到东南跌级看台，空气清甜得不像在市区！' },
    { npc: '东南看台同学', line: '午后坐在东南弧形草阶看台上晒太阳聊天，听着水声特别治愈。' },
    { npc: 'T3南广场同学', line: '从南岸仰拍 3 号主楼通高罗马大拱和双亭，红砖配蓝天太有质感了！' },
  ],
  bmh_gym_canteen: [
    { npc: '5食堂常客', line: '今天食堂的杭帮小炒和铁板饭都超香，吃完顺路去旁边文体馆打场球！' },
    { npc: '文体馆球友', line: '穿过二楼玻璃连桥就是文体馆，晚上约了实验室同学打羽毛球！' },
    { npc: '东岸跑者', line: '东半岛这条滨河步道又宽又直，每天晚饭后刷个五公里刚好。' },
  ],
  bmh_dorms: [
    { npc: '东区公寓同学', line: '公寓红砖楼下就是滨水绿坡，推窗能看见运河和拱桥，住着超舒服！' },
    { npc: 'BUAA墙打卡同学', line: '1 号公寓西头那面 BUAA 红砖景墙超适合拍毕业照，快去合张影！' },
    { npc: '篮球场球友', line: '东南门房旁边就是室外篮球场，刚组好三对三，来不来一局？' },
  ],

  // 沙河校区专属区域对话
  sh_axis: [
    { npc: '世纪之声同学', line: '每次从沙河南门沿着双玄武岩步道走到世纪之声大钟，都会被这开阔的中轴惊艳到！' },
    { npc: '校训石打卡同学', line: '校训石旁边总有灰喜鹊飞来飞去，新生报到第一张合照就是在这里拍的。' },
  ],
  sh_lake: [
    { npc: '中心湖散步同学', line: '傍晚走过中心湖的弧形木拱桥，看水面倒映着晚霞和飞过湖面的鸟儿，超治愈！' },
    { npc: '湖畔观景同学', line: '东南木栈台的风最舒服了，考完高数一定要来湖边吹吹风发会儿呆。' },
  ],
  sh_skymirror: [
    { npc: '天空之镜摄影师', line: '晴天来天空之镜拍主楼倒影绝美，水池像镜子一样把蓝天白云全装进来了！' },
    { npc: '沙河图书馆学霸', line: '图书馆西侧的落地窗采光无敌，趁着早八刚下课去占个靠窗好位置！' },
  ],
  sh_academic: [
    { npc: '教学楼中庭同学', line: '1到5号教学楼中间的木甲板庭院和露天空中连廊太酷了，下课走黑钢楼梯串楼超快！' },
    { npc: '实验楼同学', line: '刚在实验楼四柱门廊前和组员对完实验报告，准备去西边花园散步放松一下。' },
  ],
  sh_westgarden: [
    { npc: '西边花园跑者', line: '西边花园这条晴空蓝健步道跑起来脚感超棒，林间还能遇见成群的大山雀和灰喜鹊！' },
    { npc: '校训树打卡同学', line: '古铜色的校训树雕塑配旁边这片开满小花和蒲公英的草坪，随便一拍都是壁纸！' },
  ],
  sh_dorms: [
    { npc: '西区下沉庭院同学', line: '沿着荷韵园下沉庭院的蜿蜒石砖路走一圈，满眼黄绿灌木和紫色花境，回宿舍心情都变好了！' },
    { npc: '西区食堂干饭人', line: '走过绿篱玻璃连桥就是西区食堂，二楼窗口的干锅和拌面每次必点！' },
  ],
  sh_eastpark: [
    { npc: '停机坪花海同学', line: '北京一号真机旁边种了大片波斯菊花海，蓝天、飞机、鲜花同框太有北航味儿了！' },
    { npc: '沙河田径跑者', line: '晚上来400米标准跑道刷十圈，吹着沙河的晚风特别畅快！' },
  ],

  // 杭州国际校园专属区域对话
  hz_southgate: [
    { npc: '杭校迎新同学', line: '穿过南门四座镂空白石大门框，前面就是规整大气的矩形绿毯和南广场，仪式感拉满！' },
    { npc: '南广场散步同学', line: '西边有纯白流线云朵矮墙，东边有青石弧形下沉看台，南广场每个角落都像美术馆！' },
  ],
  hz_core: [
    { npc: '大屋顶打卡同学', line: '395米超长飞檐大屋顶把C1到C9全连在一起，下大雨从图书馆走到会议中心也不用打伞！' },
    { npc: '涟漪园同学', line: '站在涟漪园的同心石环水池边，看白鹭和斑鸠掠过，整个庭院安静得像江南园林。' },
    { npc: 'I♥北航拍照同学', line: '南端大台阶前的 I ♥ 北航 雕塑是杭州校区头号打卡点，快站过来帮你拍一张！' },
  ],
  hz_wetland: [
    { npc: '湿地园观鸟同学', line: '西侧湿地园经常能看到雪白的江南白鹭在水边踱步、低空掠过荷塘，生态太棒了！' },
    { npc: '湿地栈道跑者', line: '沿着湿地园的曲桥和木栈道晨跑，一边看大屋顶飞檐一边听鸟叫，简直神仙校园！' },
  ],
  hz_impression: [
    { npc: '印象园同学', line: '东侧印象园的双环白石路和水景太出片了，课间来这里绕一圈灵感立马就来！' },
  ],
  hz_research: [
    { npc: '中法航空学院同学', line: 'R1楼的暖香槟金挑檐配姜黄陶板横带超有法式现代感，刚上完法语强化课准备去食堂！' },
    { npc: '天目山实验室博士', line: 'R2下沉花园的三层流线花带设计太优雅了，做完仿真下来喝杯咖啡歇一会儿！' },
    { npc: '亚太区域中心同学', line: '从R1西翼亚太区域中心大台阶出来，正对着湿地园的树冠和白鹭，视野太开阔了！' },
  ],
  hz_labs_sports: [
    { npc: '波浪馆球友', line: 'S2到S4体育馆的白色波浪大屋顶辨识度拉满，晚上亮起电青光带更是赛博感十足！' },
    { npc: 'L1-L4实验同学', line: '穿过L1到L4的二层玻璃连廊做实验真方便，楼下中庭的条纹广场和树池整洁又敞亮。' },
  ],
  hz_dorms: [
    { npc: '北区连廊同学', line: '南北宿舍组团二层全是贯通的条纹空中连廊，去南北食堂干饭风雨无阻！' },
    { npc: '南食堂常客', line: '刚走上南食堂的条纹双跑大台阶，今天一定要试试三楼新开的杭帮特色菜！' },
  ],
};

function resolveRouteZone(npcId) {
  const base = String(npcId || '').replace(/_\d+$/, '');
  return ROUTE_TO_ZONE[base] || 'main_roads';
}

export function initCampusNpcDialogues({ player, npcs, pedestrians, getCamera, isBlockedUI, localActors = null, useServerDialogues = true, autoRadius = 3.6 }) {
  const layer = document.getElementById('overhead-layer');
  let byZone = { ...FALLBACK_BY_ZONE };
  let zoneCursor = new Map(); // zone -> next dialogue index for smooth rotation

  // 收集全校所有可交互 NPC 引用（无每帧垃圾分配，支持懒加载校区动态注册）
  const actors = [];
  const registeredPedGroups = new Set();

  function registerPedestrians(pedInst) {
    if (!pedInst || registeredPedGroups.has(pedInst)) return;
    registeredPedGroups.add(pedInst);
    for (const w of (pedInst.walkers || [])) {
      actors.push({
        id: `ped_${w.id}`,
        zone: resolveRouteZone(w.id),
        kind: 'walker',
        ref: w,
        getPos: () => w.root.position,
        isVisible: () => !!(pedInst.group.visible && w.root.visible),
        pauseAndFace(px, pz, sec) {
          w.talkTimer = Math.max(w.talkTimer || 0, sec);
          w.talkYaw = Math.atan2(px - w.root.position.x, pz - w.root.position.z);
        },
      });
    }
    for (const c of (pedInst.chatters || [])) {
      actors.push({
        id: `chat_${c.id}`,
        zone: resolveRouteZone(c.id),
        kind: 'chatter',
        ref: c,
        getPos: () => c.root.position,
        isVisible: () => !!(pedInst.group.visible && c.root.visible),
        pauseAndFace(px, pz, sec) {
          c.talkTimer = Math.max(c.talkTimer || 0, sec);
          c.talkYaw = Math.atan2(px - c.root.position.x, pz - c.root.position.z);
        },
      });
    }
  }

  if (pedestrians) {
    registerPedestrians(pedestrians);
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
  if (Array.isArray(localActors) && localActors.length) {
    for (let i = 0; i < localActors.length; i++) {
      if (localActors[i]) actors.push(localActors[i]);
    }
  }

  // 活跃气泡池（同屏只保留 1 个 NPC 气泡，杜绝双人同行/聊天组气泡互相遮挡）
  const activeBubbles = new Map(); // actor.id -> { actor, dom, lineEl, expiresAt, npc, line }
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

  let refreshTimer = null;
  if (useServerDialogues) {
    refreshDialogues();
    refreshTimer = setInterval(refreshDialogues, 60000);
  }

  function pickZoneDialogue(zone) {
    const langMap = getNpcDialoguesForLang();
    const pool = langMap || byZone;
    const fallback = langMap ? langMap.main_roads : FALLBACK_BY_ZONE.main_roads;
    const list = (pool[zone] && pool[zone].length)
      ? pool[zone]
      : ((byZone[zone] && byZone[zone].length) ? byZone[zone] : fallback);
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
    const picked = typeof actor.nextDialogue === 'function' ? actor.nextDialogue() : pickZoneDialogue(actor.zone);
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
      const lineEl = document.createElement('div');
      lineEl.className = 'oh-npc-line';
      bub.appendChild(lineEl);
      dom.appendChild(bub);
      layer.appendChild(dom);
      rec = { actor, dom, lineEl, expiresAt: 0, npc: '', line: '' };
      activeBubbles.set(actor.id, rec);
    }

    rec.npc = picked.npc || '校园同学';
    rec.tag = picked.tag || '';
    let lineText = String(picked.line || '');
    if (isMobileTouchUI()) {
      lineText = lineText
        .replace(/按\s*M\s*键/g, '点击左上角小地图')
        .replace(/\bPress M\b/gi, 'Tap the top-left minimap')
        .replace(/\bAppuyez sur M\b/gi, 'Touchez la mini-carte en haut à gauche');
    }
    rec.line = lineText;
    // 全校对话气泡只展示说话内容，不再显示“某某某同学 · 在干什么”头栏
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
        if (typeof a.canTalk === 'function' && !a.canTalk()) continue;
        bestD2 = d2;
        best = a;
      }
    }
    return best;
  }

  function tryInteract(actorId = null) {
    if (isBlockedUI && isBlockedUI()) return false;
    const now = performance.now();
    if (!actorId && now - lastManualInteractAt < 450) return false;
    let target = null;
    if (actorId) {
      const candidate = actors.find((a) => a.id === actorId);
      if (candidate && candidate.isVisible()) {
        const pos = candidate.getPos();
        const dist = Math.hypot(pos.x - player.position.x, pos.z - player.position.z);
        if (Math.abs(pos.y - player.position.y) <= 2.6 && dist <= 9.5 && (typeof candidate.canTalk !== 'function' || candidate.canTalk())) {
          target = candidate;
        }
      }
    } else {
      target = findNearestActor(4.8);
    }
    if (!target) return false;
    lastManualInteractAt = now;
    trackFeature('campus_npc_talk');
    showNpcBubble(target, now, 5200);
    return true;
  }

  const _proj = new THREE.Vector3();

  function update(_dt, viewSpan = 60) {
    const now = performance.now();
    const uiBlocked = !!(isBlockedUI && isBlockedUI());
    const hideAll = uiBlocked || viewSpan > 150;

    // 1) 自动靠近触发（每 220ms 扫一次，当前无活跃 NPC 气泡且距最近 NPC <= autoRadius 自动触发一句对话）
    if (!hideAll && now - lastAutoScanAt >= 220) {
      lastAutoScanAt = now;
      if (activeBubbles.size === 0 && now - lastAutoTriggerAt >= 1200) {
        const px = player.position.x;
        const py = player.position.y;
        const pz = player.position.z;
        const defaultR2 = autoRadius * autoRadius;
        let cand = null;
        let bestD2 = defaultR2;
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
          const actorR2 = a.autoRadius ? a.autoRadius * a.autoRadius : defaultR2;
          if (d2 < Math.min(bestD2, actorR2)) {
            if (typeof a.canTalk === 'function' && !a.canTalk()) continue;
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

    // 2) 更新所有活跃气泡的屏幕投影位置、走远即时淡出清理与防边缘裁切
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
      const actorPos = rec.actor.getPos();
      const distPlayer = Math.hypot(actorPos.x - player.position.x, actorPos.z - player.position.z);
      if (distPlayer > 8.5 || Math.abs(actorPos.y - player.position.y) > 2.6) {
        removeBubble(id);
        continue;
      }
      if (typeof rec.actor.getBubblePos === 'function') {
        const bp = rec.actor.getBubblePos();
        _proj.set(bp.x, bp.y, bp.z);
      } else {
        _proj.set(actorPos.x, actorPos.y + 2.02, actorPos.z);
      }
      _proj.project(cam);
      if (_proj.z < -1 || _proj.z > 1) {
        rec.dom.style.display = 'none';
        continue;
      }
      const rawX = (_proj.x * 0.5 + 0.5) * w;
      const rawY = (-_proj.y * 0.5 + 0.5) * h;
      if (rawX < -160 || rawX > w + 160 || rawY < -80 || rawY > h + 80) {
        rec.dom.style.display = 'none';
        continue;
      }
      const sx = Math.max(128, Math.min(w - 128, rawX));
      const sy = Math.max(92, Math.min(h - 76, rawY));
      const remain = rec.expiresAt - now;
      rec.dom.style.opacity = remain < 350 ? String(Math.max(0, remain / 350).toFixed(2)) : '1';
      rec.dom.style.display = 'flex';
      rec.dom.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) translate(-50%, -100%)`;
    }
  }

  function clearBubbles() {
    for (const id of [...activeBubbles.keys()]) {
      removeBubble(id);
    }
  }

  function dispose() {
    clearBubbles();
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  const apiObj = {
    update,
    tryInteract,
    clearBubbles,
    dispose,
    registerPedestrians,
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
  if (useServerDialogues && typeof window !== 'undefined') window.__campusNpcDialogues = apiObj;
  return apiObj;
}
