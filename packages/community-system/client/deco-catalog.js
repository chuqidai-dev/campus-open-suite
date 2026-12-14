/**
 * CampusSuite 星布谷地式空间装修目录 · 前端统一真源 (demo3d/community/deco-catalog.js)
 * - 全部 43 款已有基础家具与 24 款已有墙地/窗型/立面均为 obtainType: 'free'（全员免费开放）
 * - 新增 8 款可兑换 3D 家具 + 2 款可兑换硬装材质（与服装衣橱完全一致的自习番茄/打卡天数/活动兑换码体系）
 * - 内置 16×16 像素风家具与硬装材质图标 SVG 生成器，供底部星布谷地悬浮家具栏渲染
 */

export const DECO_TABS = [
  { id: 'all',     label: '全部' },
  { id: 'seating', label: '桌椅学习' },
  { id: 'cozy',    label: '居家起居' },
  { id: 'decor',   label: '绿植氛围' },
  { id: 'buaa',    label: '校园创客' },
  { id: 'hard',    label: '墙面地板' },
  { id: 'themes',  label: '整屋主题' },
];

export const DECO_COLOR_SWATCHES = [
  { hex: '#c89b6e', name: '暖原木' },
  { hex: '#7a5434', name: '深胡桃' },
  { hex: '#ebe7dd', name: '奶油白' },
  { hex: '#d8ccb8', name: '砂岩米' },
  { hex: '#2b78b8', name: '深海蓝' },
  { hex: '#58b4dc', name: '晴空青' },
  { hex: '#4e8c58', name: '绿园绿' },
  { hex: '#9db2a2', name: '豆沙绿' },
  { hex: '#dfa944', name: '银杏金' },
  { hex: '#d98496', name: '海棠粉' },
  { hex: '#c95e54', name: '红砖红' },
  { hex: '#8a82ba', name: '星夜紫' },
  { hex: '#3a424c', name: '极客灰' },
];

// =========================================================================
// 51 款 3D 家具目录（43 款基础免费 + 8 款打卡/活动可兑换）
// =========================================================================
export const COZY_FURNITURE_ITEMS = [
  // ---- 桌椅学习 (seating) ----
  { id: 'wide_study_desk',       cat: 'seating', name: '1.9m超大双区学习桌', obtainType: 'free', color: '#b88656', iconKind: 'wide_desk' },
  { id: 'gaming_esports_desk',   cat: 'seating', name: '2.0m双屏电竞桌',     obtainType: 'free', color: '#384654', iconKind: 'esports_desk' },
  { id: 'walnut_executive_desk', cat: 'seating', name: '1.85m胡桃木大书桌',  obtainType: 'free', color: '#6b482e', iconKind: 'wide_desk' },
  { id: 'l_corner_workstation',  cat: 'seating', name: 'L型转角工程师书桌',  obtainType: 'free', color: '#46586a', iconKind: 'l_desk' },
  { id: 'personal_desk',         cat: 'seating', name: '护眼台灯原木书桌',   obtainType: 'free', color: '#b47c4e', iconKind: 'personal_desk' },
  { id: 'magic_study_desk', cat: 'seating', name: '魔法星象书桌',   obtainType: 'free', color: '#6b4c7a', iconKind: 'magic_desk' },
  { id: 'cozy_armchair',    cat: 'seating', name: '软糯单人沙发',   obtainType: 'free', color: '#e2c4a8', iconKind: 'armchair' },
  { id: 'bay_window_nook',  cat: 'seating', name: '飘窗阅读榻',     obtainType: 'free', color: '#d8b48c', iconKind: 'bay_window' },
  { id: 'book_stack_pouf',  cat: 'seating', name: '针织坐墩读物堆', obtainType: 'free', color: '#d49468', iconKind: 'pouf' },
  { id: 'tea_chabudai',     cat: 'seating', name: '和风矮茶席',     obtainType: 'free', color: '#a87848', iconKind: 'chabudai' },
  { id: 'study_carrel',     cat: 'seating', name: '静音自习卡座',   obtainType: 'free', color: '#a8764c', iconKind: 'desk' },
  { id: 'desk_set',       cat: 'seating', name: '暖灯自习桌椅',   obtainType: 'free', color: '#c89b6e', iconKind: 'desk' },
  { id: 'long_table',     cat: 'seating', name: '多人长桌套装',   obtainType: 'free', color: '#b48658', iconKind: 'long_table' },
  { id: 'code_station',   cat: 'seating', name: '双屏代码站',     obtainType: 'free', color: '#3a4a5c', iconKind: 'computer' },
  { id: 'geek_rig',       cat: 'seating', name: '三屏极客主机桌', obtainType: 'free', color: '#2e3a46', iconKind: 'computer' },
  { id: 'lab_bench',      cat: 'seating', name: '科研精密实验台', obtainType: 'free', color: '#5c7894', iconKind: 'lab' },
  { id: 'sofa_l',         cat: 'seating', name: 'L形布艺沙发',    obtainType: 'free', color: '#58829a', iconKind: 'sofa' },
  { id: 'coffee_table',   cat: 'seating', name: '原木矮茶几',     obtainType: 'free', color: '#c89b6e', iconKind: 'table' },
  { id: 'beanbag',        cat: 'seating', name: '懒人豆袋',       obtainType: 'free', color: '#dfa944', iconKind: 'beanbag' },
  { id: 'campus_bench',   cat: 'seating', name: '校园长木椅',     obtainType: 'free', color: '#a8784c', iconKind: 'bench' },
  { id: 'cafe_umbrella',  cat: 'seating', name: '外摆遮阳伞桌',   obtainType: 'free', color: '#4e8c58', iconKind: 'umbrella' },
  { id: 'podium',         cat: 'seating', name: '木质讲台',       obtainType: 'free', color: '#9c6e44', iconKind: 'podium' },
  {
    id: 'cloud_sofa', cat: 'seating', name: '云朵双人沙发', obtainType: 'study_tomato',
    unlockReq: { type: 'study_tomato', count: 8 }, obtainLabel: '自习打卡 8 番茄免费领',
    color: '#dcebf8', iconKind: 'cloud_sofa',
  },

  // ---- 居家起居 (cozy) ----
  { id: 'giant_mecha_showcase', cat: 'cozy', name: '2.0m巨型手办机甲展柜', obtainType: 'free', color: '#384654', iconKind: 'giant_showcase' },
  { id: 'starry_canopy_bed',  cat: 'cozy', name: '星梦幔帐软床',   obtainType: 'free', color: '#e8c4c8', iconKind: 'canopy_bed' },
  { id: 'cozy_bed',           cat: 'cozy', name: '原木温馨单人床', obtainType: 'free', color: '#d89a5a', iconKind: 'bed' },
  { id: 'mini_kitchen_bar',   cat: 'cozy', name: '迷你烘焙茶饮角', obtainType: 'free', color: '#e6c8a2', iconKind: 'kitchen_bar' },
  { id: 'wood_arch_shelf',    cat: 'cozy', name: '圆弧拱门展示柜', obtainType: 'free', color: '#d8be9e', iconKind: 'arch_shelf' },
  { id: 'potion_apothecary',  cat: 'cozy', name: '魔法魔药藏书柜', obtainType: 'free', color: '#6b527c', iconKind: 'potion_shelf' },
  { id: 'full_mirror_rack',   cat: 'cozy', name: '穿衣镜与挂衣架', obtainType: 'free', color: '#c49668', iconKind: 'mirror_rack' },
  { id: 'low_tv_console',     cat: 'cozy', name: '复古影音收纳柜', obtainType: 'free', color: '#a8784c', iconKind: 'tv_console' },
  { id: 'vanity_mirror',      cat: 'cozy', name: '法式圆镜梳妆台', obtainType: 'free', color: '#ead8c4', iconKind: 'vanity' },
  { id: 'hearth_fireplace',   cat: 'cozy', name: '壁炉书香壁龛',   obtainType: 'free', color: '#d69864', iconKind: 'fireplace' },
  { id: 'wardrobe_chest',     cat: 'cozy', name: '原木收纳衣柜',   obtainType: 'free', color: '#b88454', iconKind: 'wardrobe' },
  { id: 'bookshelf',        cat: 'cozy', name: '实木书柜',       obtainType: 'free', color: '#8c5e38', iconKind: 'bookshelf' },
  { id: 'figure_showcase',  cat: 'cozy', name: '手办玻璃展示柜', obtainType: 'free', color: '#58b4dc', iconKind: 'showcase' },
  { id: 'otaku_wall_shelf', cat: 'cozy', name: '漫画海报书架',   obtainType: 'free', color: '#d98496', iconKind: 'bookshelf' },
  { id: 'water_bar',        cat: 'cozy', name: '自习静音水吧',   obtainType: 'free', color: '#9a6842', iconKind: 'bar' },
  { id: 'coffee_bar',       cat: 'cozy', name: '海棠咖啡吧',     obtainType: 'free', color: '#a66e46', iconKind: 'bar' },
  { id: 'snack_cart',       cat: 'cozy', name: '复古饮品小推车', obtainType: 'free', color: '#c95e54', iconKind: 'cart' },
  { id: 'cat_bed',          cat: 'cozy', name: '社团猫窝垫',     obtainType: 'free', color: '#dfa944', iconKind: 'cat_bed' },
  { id: 'cat_tree',         cat: 'cozy', name: '多层实木猫爬架', obtainType: 'free', color: '#c89b6e', iconKind: 'cat_tree' },
  {
    id: 'study_trophy_shelf', cat: 'cozy', name: '学霸荣誉书架', obtainType: 'study_tomato',
    unlockReq: { type: 'study_tomato', count: 12 }, obtainLabel: '自习打卡 12 番茄免费领',
    color: '#dfa944', iconKind: 'trophy_shelf',
  },
  {
    id: 'astro_cat_capsule', cat: 'cozy', name: '太空舱猫爬架', obtainType: 'event',
    obtainLabel: '航空特色活动兑换',
    color: '#58b4dc', iconKind: 'cat_capsule',
  },

  // ---- 绿植氛围 (decor) ----
  { id: 'cool_designer_toy',     cat: 'decor', name: '巨型潮玩机甲熊摆件',   obtainType: 'free', color: '#3a4a5c', iconKind: 'designer_toy' },
  { id: 'skateboard_sport_rack', cat: 'decor', name: '滑板球鞋运动收纳架',   obtainType: 'free', color: '#d8703c', iconKind: 'skate_rack' },
  { id: 'vinyl_hifi_wall',       cat: 'decor', name: '黑胶唱片墙与HiFi音箱', obtainType: 'free', color: '#6e4a30', iconKind: 'vinyl_wall' },
  { id: 'plushie_basket',        cat: 'decor', name: '毛绒玩偶收纳篮', obtainType: 'free', color: '#d8a878', iconKind: 'plush_basket' },
  { id: 'lantern_floor_cluster', cat: 'decor', name: '暖光纸灯抱枕角', obtainType: 'free', color: '#f4ce78', iconKind: 'lanterns' },
  { id: 'cozy_screen_divider',   cat: 'decor', name: '木格布艺屏风',   obtainType: 'free', color: '#c89b6e', iconKind: 'screen' },
  { id: 'plant_sun_shelf',       cat: 'decor', name: '森系阶梯花架',   obtainType: 'free', color: '#589c62', iconKind: 'plant_shelf' },
  { id: 'potted_plant',          cat: 'decor', name: '水彩绿植盆栽',   obtainType: 'free', color: '#4e8c58', iconKind: 'plant' },
  { id: 'flower_vase',      cat: 'decor', name: '鲜花花瓶',       obtainType: 'free', color: '#f2b830', iconKind: 'flower' },
  { id: 'flower_pot',       cat: 'decor', name: '鲜花花盆',       obtainType: 'free', color: '#f29ab4', iconKind: 'flower' },
  { id: 'bonsai_tree',      cat: 'decor', name: '室内景观树盆',   obtainType: 'free', color: '#42784c', iconKind: 'bonsai' },
  { id: 'study_lamp',       cat: 'decor', name: '暖光落地灯',     obtainType: 'free', color: '#f0cc68', iconKind: 'lamp' },
  { id: 'street_lamp',      cat: 'decor', name: '复古校园路灯',   obtainType: 'free', color: '#42505e', iconKind: 'lamp' },
  { id: 'string_lights',    cat: 'decor', name: '氛围暖串灯',     obtainType: 'free', color: '#f4d272', iconKind: 'lights' },
  { id: 'vinyl_player',     cat: 'decor', name: '黑胶唱片机',     obtainType: 'free', color: '#7a5434', iconKind: 'vinyl' },
  { id: 'guitar_amp',       cat: 'decor', name: '吉他与音箱',     obtainType: 'free', color: '#c87452', iconKind: 'guitar' },
  { id: 'piano_upright',    cat: 'decor', name: '立式木质钢琴',   obtainType: 'free', color: '#3c2a22', iconKind: 'piano' },
  { id: 'easel',            cat: 'decor', name: '木质画架',       obtainType: 'free', color: '#c89b6e', iconKind: 'easel' },
  { id: 'paint_cart',       cat: 'decor', name: '颜料推车',       obtainType: 'free', color: '#58b4dc', iconKind: 'cart' },
  { id: 'projector_screen', cat: 'decor', name: '落地投影幕布',   obtainType: 'free', color: '#d8e0e8', iconKind: 'board' },
  { id: 'stage_deck',       cat: 'decor', name: '表演小舞台',     obtainType: 'free', color: '#8a5248', iconKind: 'stage' },
  { id: 'arcade_table',     cat: 'decor', name: '桌游棋牌桌',     obtainType: 'free', color: '#4e8c58', iconKind: 'table' },
  { id: 'blackboard',       cat: 'decor', name: '社团大黑板',     obtainType: 'free', color: '#325a48', iconKind: 'board' },
  { id: 'bulletin_board',   cat: 'decor', name: '蓝底公告栏',     obtainType: 'free', color: '#2b78b8', iconKind: 'board' },
  { id: 'banner_flag',      cat: 'decor', name: '社团荣誉旗',     obtainType: 'free', color: '#c95e54', iconKind: 'flag' },
  { id: 'club_sign',        cat: 'decor', name: '社团灯牌',       obtainType: 'free', color: '#58b4dc', iconKind: 'board' },
  {
    id: 'tomato_clock_stand', cat: 'decor', name: '番茄专注落地钟', obtainType: 'study_tomato',
    unlockReq: { type: 'study_tomato', count: 5 }, obtainLabel: '自习打卡 5 番茄免费领',
    color: '#d85c48', iconKind: 'clock',
  },
  {
    id: 'sakura_bonsai', cat: 'decor', name: '海棠花枝盆景', obtainType: 'study_days',
    unlockReq: { type: 'study_days', count: 3 }, obtainLabel: '累计自习打卡 3 天免费领',
    color: '#f29ab4', iconKind: 'sakura',
  },
  {
    id: 'star_projector', cat: 'decor', name: '星空氛围投影仪', obtainType: 'study_tomato',
    unlockReq: { type: 'study_tomato', count: 18 }, obtainLabel: '自习打卡 18 番茄免费领',
    color: '#6472c8', iconKind: 'star_lamp',
  },
  {
    id: 'golden_piano', cat: 'decor', name: '星光三角钢琴', obtainType: 'event',
    obtainLabel: '校园活动限定兑换',
    color: '#263c68', iconKind: 'grand_piano',
  },

  // ---- 校园创客 (buaa) ----
  { id: 'road_bike_rack',        cat: 'buaa', name: '公路自行车与装备架',   obtainType: 'free', color: '#d85842', iconKind: 'road_bike' },
  { id: 'tech_gadget_wall',      cat: 'buaa', name: '数码极客硬件收藏墙',   obtainType: 'free', color: '#3c5268', iconKind: 'tech_wall' },
  { id: 'model_plane',    cat: 'buaa', name: '北京一号航模', obtainType: 'free', color: '#58b4dc', iconKind: 'plane' },
  { id: 'aero_workbench', cat: 'buaa', name: '航模工作台',   obtainType: 'free', color: '#7a8a9a', iconKind: 'lab' },
  { id: 'server_rack',    cat: 'buaa', name: '算力机柜',     obtainType: 'free', color: '#2e3a46', iconKind: 'server' },
  { id: 'display_case',   cat: 'buaa', name: '模型展示柜',   obtainType: 'free', color: '#8cb8d8', iconKind: 'showcase' },
  { id: 'telescope',      cat: 'buaa', name: '天文望远镜',   obtainType: 'free', color: '#c4b496', iconKind: 'telescope' },
  {
    id: 'buaa_rocket_model', cat: 'buaa', name: '长征火箭模型架', obtainType: 'event',
    obtainLabel: '航空特色活动兑换',
    color: '#2b78b8', iconKind: 'rocket',
  },
];

// =========================================================================
// 硬装材质目录（地板 / 墙面 / 窗型 / 后墙立面，全部原款免费 + 2 款新增兑换款）
// =========================================================================
export const COZY_HARD_GROUPS = [
  {
    shellKey: 'floorStyle',
    kind: 'floor',
    label: '地板材质',
    items: [
      { id: 'oak_planks',       name: '暖橡木地板',    obtainType: 'free', swatch: ['#c89b6e', '#a4784c'] },
      { id: 'herringbone',      name: '人字拼木板',    obtainType: 'free', swatch: ['#d4a878', '#b08252'] },
      { id: 'dark_walnut',      name: '深胡桃实木板',  obtainType: 'free', swatch: ['#76553c', '#4e3524'] },
      { id: 'dark_herringbone', name: '深胡桃人字拼',  obtainType: 'free', swatch: ['#6b4b34', '#462e1e'] },
      { id: 'aero_concrete',    name: '浅灰水磨石',    obtainType: 'free', swatch: ['#c5cbd1', '#9aa4ae'] },
      { id: 'cream_terrazzo',   name: '奶油彩点水磨石', obtainType: 'free', swatch: ['#efe9dc', '#d28668'], swatchBg: 'radial-gradient(circle at 28% 30%, #d28668 10%, transparent 12%), radial-gradient(circle at 72% 36%, #7ea088 10%, transparent 12%), radial-gradient(circle at 48% 72%, #dfb462 10%, transparent 12%), linear-gradient(135deg, #f2ece0 0%, #e4dccb 100%)' },
      { id: 'slate_tile',       name: '极简深岩大砖',  obtainType: 'free', swatch: ['#464f5a', '#2c323b'] },
      { id: 'checkered_retro',  name: '复古黑白棋盘格', obtainType: 'free', swatch: ['#ebe5d8', '#38404a'], swatchBg: 'repeating-conic-gradient(#ebe5d8 0% 25%, #38404a 0% 50%) 0 0 / 50% 50%' },
      { id: 'cyber_grid_floor', name: '赛博冰蓝格栅地', obtainType: 'free', swatch: ['#242b36', '#48d4ff'], swatchBg: 'linear-gradient(135deg, #1d2430 0%, #2a3546 66%, #48d4ff 100%)' },
      { id: 'rgb_edge_floor',   name: 'RGB流光灯带地板', obtainType: 'free', swatch: ['#3e3b44', '#ff54b0'], swatchBg: 'linear-gradient(90deg, #ff4898 0%, #ffe04a 26%, #3ef09a 52%, #36d6ff 76%, #cf58ff 100%)' },
      { id: 'tatami_warm',      name: '温润榻榻米',    obtainType: 'free', swatch: ['#d8ca9c', '#b4a472'] },
      { id: 'plaza_stone',      name: '校园石板地',    obtainType: 'free', swatch: ['#b8b6ae', '#8e8c84'] },
      { id: 'rooftop_deck',     name: '露台防腐木',    obtainType: 'free', swatch: ['#9e724e', '#765032'] },
      { id: 'street_asphalt',   name: '林荫柏油街',    obtainType: 'free', swatch: ['#586068', '#3e444c'] },
      { id: 'grass_park',       name: '绿园草坪地',    obtainType: 'free', swatch: ['#6ea862', '#4c8444'] },
      {
        id: 'starry_wood', name: '星夜胡桃木', obtainType: 'study_days',
        unlockReq: { type: 'study_days', count: 2 }, obtainLabel: '累计自习打卡 2 天免费领',
        swatch: ['#3c324a', '#dfa944'],
      },
    ],
  },
  {
    shellKey: 'wallStyle',
    kind: 'wall',
    label: '墙面材质',
    items: [
      { id: 'sandstone',           name: '砂岩米黄墙',    obtainType: 'free', swatch: ['#e0d5c0', '#c4b49a'] },
      { id: 'cream_microcement',   name: '奶油微水泥墙',  obtainType: 'free', swatch: ['#f2ecdf', '#ddd4c4'] },
      { id: 'warm_wood',           name: '暖米木饰墙',    obtainType: 'free', swatch: ['#e8d4b8', '#c89b6e'] },
      { id: 'modern_gray',         name: '现代冷灰墙',    obtainType: 'free', swatch: ['#cfd6dc', '#9aa8b4'] },
      { id: 'industrial_concrete', name: '清水工业模板墙', obtainType: 'free', swatch: ['#889098', '#636b74'] },
      { id: 'charcoal_slate',      name: '深岩灰水泥墙',  obtainType: 'free', swatch: ['#4b535e', '#323842'] },
      { id: 'dark_acoustic_panel', name: '黑胡桃吸音木墙', obtainType: 'free', swatch: ['#5e4430', '#202329'], swatchBg: 'repeating-linear-gradient(90deg, #5e4430 0 6px, #202329 6px 10px)' },
      { id: 'cyber_hex_wall',      name: '赛博碳纤六边墙', obtainType: 'free', swatch: ['#2c3440', '#50a6dc'], swatchBg: 'linear-gradient(135deg, #222832 0%, #344052 72%, #52b8f0 100%)' },
      { id: 'navy_blueprint',      name: '深海蓝极简墙',  obtainType: 'free', swatch: ['#2c445c', '#5ca6dc'] },
      { id: 'olive_plaster',       name: '复古墨绿灰泥墙', obtainType: 'free', swatch: ['#5e7060', '#415044'] },
      { id: 'brick_red',           name: '复古红砖墙',    obtainType: 'free', swatch: ['#b8664e', '#8e4834'] },
      { id: 'sage_plaster',        name: '豆沙绿灰泥',    obtainType: 'free', swatch: ['#a8beb0', '#7e9888'] },
      { id: 'rooftop_stone',       name: '浅石露台墙',    obtainType: 'free', swatch: ['#d6d8d4', '#aeb2ac'] },
      {
        id: 'sakura_plaster', name: '海棠樱花墙', obtainType: 'event',
        obtainLabel: '校园活动限定兑换',
        swatch: ['#f0d0dc', '#d88ca4'],
      },
    ],
  },
  {
    shellKey: 'windowStyle',
    kind: 'window',
    label: '采光窗型',
    items: [
      { id: 'classic_grid',  name: '经典三联格窗', obtainType: 'free', swatch: ['#8cb8d8', '#68503c'] },
      { id: 'curtain_glass', name: '现代落地幕墙', obtainType: 'free', swatch: ['#78b4dc', '#3a4a58'] },
      { id: 'wood_full',     name: '原木全景大窗', obtainType: 'free', swatch: ['#9ac8e4', '#b88656'] },
      { id: 'open_terrace',  name: '敞开露台花架', obtainType: 'free', swatch: ['#7ec296', '#b88656'] },
      { id: 'solid',         name: '简约实心墙',   obtainType: 'free', swatch: ['#d8ccb8', '#a89c88'] },
    ],
  },
  {
    shellKey: 'backWallFeature',
    kind: 'backfeat',
    label: '墙面与RGB灯效',
    items: [
      { id: 'none',              name: '极简净墙',         obtainType: 'free', swatch: ['#e0d5c0', '#c8bca6'] },
      { id: 'wainscot',          name: '经典护墙板',       obtainType: 'free', swatch: ['#d4c2a6', '#9e8260'] },
      { id: 'wood_slats',        name: '原木竖格栅',       obtainType: 'free', swatch: ['#c89b6e', '#865c38'] },
      { id: 'blue_stripe',       name: '航宇蓝腰线',       obtainType: 'free', swatch: ['#cfd6dc', '#2b78b8'] },
      { id: 'gallery_rail',      name: '画廊挂画轨',       obtainType: 'free', swatch: ['#e4d8c8', '#dfa944'] },
      { id: 'rgb_marquee_strip', name: 'RGB幻彩跑马灯带',   obtainType: 'free', swatch: ['#ff4898', '#36d6ff'], swatchBg: 'linear-gradient(90deg, #ff4898 0%, #ffa038 24%, #3ef09a 50%, #36d6ff 76%, #cf58ff 100%)' },
      { id: 'nanoleaf_rgb',      name: '六边形量子RGB灯板', obtainType: 'free', swatch: ['#32dcff', '#c854ff'], swatchBg: 'linear-gradient(135deg, #2ce6ff 0%, #5a7eff 36%, #c054ff 70%, #ff48a8 100%)' },
      { id: 'cyber_slats_rgb',   name: '暗黑木格栅+流光槽', obtainType: 'free', swatch: ['#4b382b', '#38dcff'], swatchBg: 'repeating-linear-gradient(90deg, #4b382b 0 7px, #1c2129 7px 10px, #38dcff 10px 13px, #b454ff 13px 15px)' },
      { id: 'pixel_eq_bars',     name: '像素频谱律动光墙',  obtainType: 'free', swatch: ['#0d131d', '#36e0ff'], swatchBg: 'linear-gradient(180deg, #101622 25%, #ff58b8 48%, #7078ff 72%, #32e2ff 100%)' },
      { id: 'neon_tube_lines',   name: '赛博线性霓虹灯管',  obtainType: 'free', swatch: ['#1c2432', '#36f4aa'], swatchBg: 'linear-gradient(135deg, #1a212e 20%, #36f4aa 48%, #36d8ff 68%, #b858ff 95%)' },
    ],
  },
];

// =========================================================================
// 索引查询与未解锁试摆检查工具
// =========================================================================
const FURN_MAP = new Map(COZY_FURNITURE_ITEMS.map((it) => [it.id, it]));
const HARD_MAPS = {};
for (const grp of COZY_HARD_GROUPS) {
  HARD_MAPS[grp.kind] = new Map(grp.items.map((it) => [it.id, { ...it, kind: grp.kind, shellKey: grp.shellKey }]));
}

export function decoItemKeyOf(kind, id) {
  return `${kind}:${id}`;
}

export function getFurnitureMeta(type) {
  return FURN_MAP.get(String(type || '')) || null;
}

export function getHardDecoMeta(kind, id) {
  return HARD_MAPS[kind]?.get(String(id || '')) || null;
}

export function isDecoFree(kind, id) {
  const m = kind === 'furn' ? getFurnitureMeta(id) : getHardDecoMeta(kind, id);
  return !m || m.obtainType === 'free';
}

/**
 * 扫描当前 3D 空间草稿蓝图中所有未解锁的试摆家具/硬装材质
 */
export function findLockedDecoInLayout(layout, unlockedSet) {
  const locked = [];
  const seen = new Set();
  if (!layout || typeof layout !== 'object') return locked;
  const check = (kind, id) => {
    const meta = kind === 'furn' ? getFurnitureMeta(id) : getHardDecoMeta(kind, id);
    if (!meta || meta.obtainType === 'free') return;
    const key = decoItemKeyOf(kind, id);
    if (unlockedSet && unlockedSet.has(key)) return;
    if (seen.has(key)) return;
    seen.add(key);
    locked.push({ kind, id, itemKey: key, name: meta.name, obtainType: meta.obtainType, obtainLabel: meta.obtainLabel || '需兑换解锁' });
  };
  for (const it of (layout.items || [])) {
    if (it && it.type) check('furn', it.type);
  }
  if (layout.shell) {
    if (layout.shell.floorStyle) check('floor', layout.shell.floorStyle);
    if (layout.shell.wallStyle) check('wall', layout.shell.wallStyle);
  }
  return locked;
}

/**
 * 一键收回房间中所有未解锁的试摆家具，并把未解锁墙地材质退回默认免费款
 */
export function stripLockedDecoFromLayout(layout, unlockedSet) {
  if (!layout || typeof layout !== 'object') return layout;
  const next = JSON.parse(JSON.stringify(layout));
  const owned = (kind, id) => {
    const meta = kind === 'furn' ? getFurnitureMeta(id) : getHardDecoMeta(kind, id);
    if (!meta || meta.obtainType === 'free') return true;
    return Boolean(unlockedSet && unlockedSet.has(decoItemKeyOf(kind, id)));
  };
  if (Array.isArray(next.items)) {
    next.items = next.items.filter((it) => it && owned('furn', it.type));
  }
  if (next.shell) {
    if (next.shell.floorStyle && !owned('floor', next.shell.floorStyle)) next.shell.floorStyle = 'oak_planks';
    if (next.shell.wallStyle && !owned('wall', next.shell.wallStyle)) next.shell.wallStyle = 'sandstone';
  }
  return next;
}

// =========================================================================
// 16×16 像素风家具/材质缩略图 SVG 生成器
// =========================================================================
function hex2rgb(hex) {
  const s = String(hex || '#c89b6e').replace('#', '').trim();
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.padEnd(6, '8');
  return [parseInt(f.slice(0, 2), 16) || 120, parseInt(f.slice(2, 4), 16) || 120, parseInt(f.slice(4, 6), 16) || 120];
}
function shadeHex(hex, mul) {
  const [r, g, b] = hex2rgb(hex);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r * mul)}${c(g * mul)}${c(b * mul)}`;
}

const DECO_ART = {
  desk: [
    '................', '..HHHHHHHHHHHH..', '..MMMMMMMMMMMM..', '..SS........SS..',
    '..SS..WWWW..SS..', '..SS..MMMM..SS..', '..SS..S..S..SS..', '..SS........SS..',
  ],
  long_table: [
    '................', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.', '.SS..SS..SS..SS.',
    '.SS..SS..SS..SS.', '.SS..........SS.',
  ],
  computer: [
    '..SSSSSSSSSSSS..', '..SWWWWS.SWWWS..', '..SWAAWS.SWWWS..', '..SSSSSS.SSSSS..',
    '.....SS...SS....', '.HHHHHHHHHHHHHH.', '.SS..........SS.', '.SS..........SS.',
  ],
  lab: [
    '....G..A..W.....', '....G..A..W.....', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '.MSSSMMMMMMSSSM.', '.MSSSMMMMMMSSSM.', '.SSSSSSSSSSSSSS.',
  ],
  sofa: [
    '..MMMMMMMMMMMM..', '..HHHHHHHHHHHH..', '.MMHHHHHHHHHHMM.', '.MMHHHHHHHHHHMM.',
    '.MMMMMMMMMMMMMM.', '.SSSSSSSSSSSSSS.', '..SS........SS..',
  ],
  cloud_sofa: [
    '....WWWWWWWW....', '..WWHHHHHHHHWW..', '.WWWHHHHHHHHWWW.', '.WWWWWAAAAWWWWW.',
    '.WWWWWWWWWWWWWW.', '..SS........SS..',
  ],
  table: [
    '................', '..HHHHHHHHHHHH..', '..MMMMMMMMMMMM..', '...SS......SS...',
    '...SS......SS...',
  ],
  beanbag: [
    '.....MMMMMM.....', '...MMHHHHHHMM...', '..MMHHHHHHHHMM..', '..MMMMMMMMMMMM..',
    '..SSSSSSSSSSSS..',
  ],
  bench: [
    '..HHHHHHHHHHHH..', '..MMMMMMMMMMMM..', '..HHHHHHHHHHHH..', '..SS........SS..',
    '..SS........SS..',
  ],
  umbrella: [
    '....MMMMMMMM....', '..MMHHHHHHHHMM..', '.MMMMMMMMMMMMMM.', '.......SS.......',
    '....HHHHHHHH....', '.......SS.......', '.....SSSSSS.....',
  ],
  podium: [
    '...HHHHHHHHHH...', '....MMMMMMMM....', '....MMWWWWMM....', '....MMMMMMMM....',
    '....MMMMMMMM....', '...SSSSSSSSSS...',
  ],
  bed: [
    '..SS............', '..SSWWWW........', '..SSHHHHMMMMMM..', '..SSMMMMMMMMMM..',
    '..SSMMMMMMMMMM..', '..SSSSSSSSSSSS..', '..SS........SS..',
  ],
  wardrobe: [
    '...HHHHHHHHHH...', '...MMMMSSMMMM...', '...MMMMAAMMMM...', '...MMMMSSMMMM...',
    '...MMMMSSMMMM...', '...MMMMSSMMMM...', '...SSSSSSSSSS...',
  ],
  bookshelf: [
    '..SSSSSSSSSSSS..', '..SAAWWMGGAAWS..', '..SSSSSSSSSSSS..', '..SMMAWWSSGGMS..',
    '..SSSSSSSSSSSS..', '..SWWGGMMAAWWS..', '..SSSSSSSSSSSS..',
  ],
  trophy_shelf: [
    '..SSSSSSSSSSSS..', '..S....AA....S..', '..S...AAAA...S..', '..SSSSSSSSSSSS..',
    '..SMMAWWSSGGMS..', '..SSSSSSSSSSSS..', '..SWWGGMMAAWWS..', '..SSSSSSSSSSSS..',
  ],
  showcase: [
    '..SSSSSSSSSSSS..', '..SWWWWWWWWWWS..', '..SWWAAWWMMWWS..', '..SWWWWWWWWWWS..',
    '..SWWMMWWAAWWS..', '..SSSSSSSSSSSS..',
  ],
  bar: [
    '...WW....AA.....', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.', '.MSSSMMMMMMSSSM.',
    '.MMMMMMMMMMMMMM.', '.SSSSSSSSSSSSSS.',
  ],
  cart: [
    '....WW...AA.....', '..HHHHHHHHHHHH..', '..MMMMMMMMMMMM..', '..SS........SS..',
    '..HHHHHHHHHHHH..', '...SS......SS...',
  ],
  cat_bed: [
    '................', '...MM......MM...', '..MHHMMMMMMHHM..', '..MHHWWWWWWWHM..',
    '..MMMMMMMMMMMM..', '...SSSSSSSSSS...',
  ],
  cat_tree: [
    '....HHHHHHHH....', '.......MM.......', '..HHHHHHHH......', '.......MM.......',
    '.....MMWWMM.....', '.....MMMMMM.....', '...SSSSSSSSSS...',
  ],
  cat_capsule: [
    '....WWWWWWWW....', '...WWHHHHHHWW...', '...WWHHAAHHWW...', '....WWWWWWWW....',
    '.......SS.......', '....HHHHHHHH....', '...SSSSSSSSSS...',
  ],
  plant: [
    '.....GG..GG.....', '....GGGGGGGG....', '...GGGGGGGGGG...', '.....GGGGGG.....',
    '....MMMMMMMM....', '.....MMMMMM.....', '.....SSSSSS.....',
  ],
  flower: [
    '.....AA..AA.....', '....AAAAAAAA....', '.....GGGGGG.....', '.......GG.......',
    '.....WWWWWW.....', '.....WMMMMW.....', '......SSSS......',
  ],
  bonsai: [
    '...GGGGGGGGGG...', '..GGGGGGGGGGGG..', '.....SSSSSS.....', '.......SS.......',
    '...MMMMMMMMMM...', '....SSSSSSSS....',
  ],
  sakura: [
    '...MMWMMMMWMM...', '..MMWMMHHMMWMM..', '...MMWMMMMWMM...', '......SSSS......',
    '.....WWWWWW.....', '.....WSSSSW.....',
  ],
  lamp: [
    '.....AAAAAA.....', '....AAWWWWAA....', '....AAAAAAAA....', '.......SS.......',
    '.......SS.......', '.......SS.......', '.....SSSSSS.....',
  ],
  lights: [
    'S..............S', '.SS..AA..AA..SS.', '...SS..AA..SS...', '.....SSSSSS.....',
  ],
  vinyl: [
    '..HHHHHHHHHHHH..', '..HSSSSSSSSSSH..', '..HSWWSSSSWWSH..', '..HSSSSAASSSSH..',
    '..HHHHHHHHHHHH..', '...SS......SS...',
  ],
  guitar: [
    '.......SS.......', '.......SS.......', '.....MMMMMM.....', '....MMWWWWMM....',
    '....MMMMMMMM....', '....MMSSSSMM....', '.....SSSSSS.....',
  ],
  piano: [
    '..MMMMMMMMMMMM..', '..MMMMMMMMMMMM..', '..MWWMWWMWWWMM..', '..MMMMMMMMMMMM..',
    '..MM........MM..', '..SS........SS..',
  ],
  grand_piano: [
    '..MMMMMMMM......', '..MMHHHHMMMM....', '..MMHHHHHHMMMM..', '..MWWMWWMWWWMM..',
    '..MAAAAAAAAAAAM.', '..SS........SS..',
  ],
  easel: [
    '......SS........', '...WWWWWWWW.....', '...WWAAGGWW.....', '...WWMMAAWW.....',
    '...WWWWWWWW.....', '....SS..SS......', '...SS....SS.....',
  ],
  board: [
    '.SSSSSSSSSSSSSS.', '.SMMMMMMMMMMMMS.', '.SMWWWWWMMMMMMS.', '.SMMMWWWWMMMMMS.',
    '.SSSSSSSSSSSSSS.', '...SS......SS...',
  ],
  flag: [
    '...SS...........', '...SSMMMMMMMM...', '...SSMMAAAAMM...', '...SSMMMMMMMM...',
    '...SSMMMMMM.....', '...SS...........', '..SSSS..........',
  ],
  stage: [
    '................', '.AAAAAAAAAAAAAA.', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '.SSSSSSSSSSSSSS.',
  ],
  clock: [
    '......GGGG......', '.....GMMMMG.....', '....MMWWWWMM....', '....MMWAAWMM....',
    '....MMMMMMMM....', '.....SSSSSS.....', '.....SS..SS.....',
  ],
  star_lamp: [
    '....A....A......', '..A...AA...A....', '.....MMMMMM.....', '....MMWWWWMM....',
    '....MMMMMMMM....', '.....SSSSSS.....',
  ],
  plane: [
    '.......WW.......', '......WWWW......', '..WWWWMMMMWWWW..', '......MMMM......',
    '.....WWMMWW.....', '......SSSS......',
  ],
  rocket: [
    '.......AA.......', '......AAAA......', '.....WWWWWW.....', '.....WMMMMW.....',
    '....WWMMMMWW....', '....W..AA..W....', '...SSSSSSSSSS...',
  ],
  server: [
    '....SSSSSSSS....', '....SMMGAMMS....', '....SSSSSSSS....', '....SMMGAMMS....',
    '....SSSSSSSS....', '....SMMMMMMS....', '....SSSSSSSS....',
  ],
  telescope: [
    '.........WWW....', '......WWMMMM....', '....WWMMMM......', '......SSSS......',
    '.....SS..SS.....', '....SS....SS....',
  ],
  personal_desk: [
    '..SS..WWAA..SS..', '..SS..WWWW..SS..', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '.SS..WWWW..MMMS.', '.SS..MMMM..MMMS.', '.SS..S..S..SSSS.',
  ],
  wide_desk: [
    '..AA....SSSSSS..', '..S....SWWWWWWS.', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '.SS..WWWW..MMMS.', '.SS........MMMS.', '.SS........SSSS.',
  ],
  esports_desk: [
    '.SSS.SSSSSSSS.S.', '.SWS.SWAAAAWS.S.', '.SSS.SSSSSSSS.S.', '.AAAAAAAAAAAAAA.',
    '.SSSSSSSSSSSSSS.', '.SS..........SS.', '.SS..........SS.',
  ],
  l_desk: [
    '..AA...SSSSSS...', '..S...SWWWWWWS..', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '.MMMMM.....SSSS.', '.MMMMM.......SS.', '.SSSSS.......SS.',
  ],
  giant_showcase: [
    '.SSSSSSSSSSSSSS.', '.S.A..WWWW..A.S.', '.S.W..WAAW..W.S.', '.SSSSSSSSSSSSSS.',
    '.SGG..AAAA..WWS.', '.SSSSSSSSSSSSSS.', '.S.W...AA...MMS.', '.SSSSSSSSSSSSSS.',
  ],
  designer_toy: [
    '...SS......AA...', '..S..SSSSSS..A..', '....SMMMMMMA....', '....SWAWWAA.....',
    '...SMMMMMMMAA...', '..SS.MMMMAA.AA..', '.....SS..AA.....', '...SSSSSSSSSS...',
  ],
  road_bike: [
    '....SS....SS....', '.....MM..MM.....', '...MMMMMMMMM....', '..SS..M..M..SS..',
    '.S..S.MM...S..S.', '.S..S......S..S.', '..SS........SS..', '.HHHHHHHHHHHHHH.',
  ],
  skate_rack: [
    '.SSSSSSSSSSSSSS.', '.S.A.W.G.S.WW.S.', '.S.A.W.G.S.AA.S.', '.S.A.W.G.SSSSSS.',
    '.S.A.W.G.S.WW.S.', '.S.......S.GG.S.', '.SHHHHHHHSSSSSS.', '.SS..........SS.',
  ],
  vinyl_wall: [
    '.SS..WW.AA.WW.SS', '.SM..SS.SS.SS.MS', '.SM.HHHHHHHHH.MS', '.SM.S.SS.AA.S.MS',
    '.SA.MMMMMMMMM.AS', '.SA.MWGAAWGAM.AS', '.SS.SSSSSSSSS.SS',
  ],
  tech_wall: [
    '.SSSSSSSSSSSSSS.', '.S.WW.AAAA.WW.S.', '.S....WWWW....S.', '.S.WW.AAAA.SS.S.',
    '.HHHHHHHHHHHHHH.', '.SMMWM.AA.WMMMS.', '.SSSSSSSSSSSSSS.',
  ],
  bay_window: [
    '..WW........AA..', '..WWWWWWWWWWMM..', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '.MGGMWAAMGGMWWM.', '.SSSSSSSSSSSSSS.',
  ],
  chabudai: [
    '......WWWW......', '.....WAAWW......', '...HHHHHHHHHH...', '.MM.MMMMMMMM.MM.',
    '.MM..S....S..MM.', '.SS..S....S..SS.',
  ],
  vanity: [
    '.....AAAAAA.....', '....AAWWWWAA....', '....AAWWWWAA....', '.....AAAAAA.....',
    '..HHHHHHHHHHHH..', '..MMSSMMMMSSMM..', '..SS..WWWW..SS..',
  ],
  fireplace: [
    '..GG..WWWW..AA..', '.HHHHHHHHHHHHHH.', '.MMSSSSSSSSSSMM.', '.MMS..AAAA..SMM.',
    '.MMS.AAWWAA.SMM.', '.MMSSSSSSSSSSMM.', '.SSSSSSSSSSSSSS.',
  ],
  plant_shelf: [
    '...GG.AAAA.GG...', '..GGGGGGGGGGGG..', '...HHHHHHHHHH...', '..GG.MM..MM.GG..',
    '..HHHHHHHHHHHH..', '.GG..MM..MM..GG.', '.SS..........SS.',
  ],
  armchair: [
    '...HHHHHHHHHH...', '..HMMMMMMMMMMH..', '..HMWWWWWWWWMH..', '.HHMMMMMMMMMMHH.',
    '.MMMMMMMMMMMMMM.', '..SS........SS..',
  ],
  kitchen_bar: [
    '..WW..AA..GG....', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.', '.MWWMMSSSSMMWWM.',
    '.MMMMMMMMMMMMMM.', '.SSSSSSSSSSSSSS.',
  ],
  plush_basket: [
    '....WW....MM....', '...WWWW..MMMM...', '..HHHHHHHHHHHH..', '..MSMSMSMSMSMS..',
    '...SSSSSSSSSS...',
  ],
  pouf: [
    '....WW...AA.....', '...HHHHHHHHHH...', '..MMMMMMMMMMMM..', '..MHMHMHMHMHMH..',
    '...SSSSSSSSSS...',
  ],
  mirror_rack: [
    '..SS....WWWW....', '..S.SS..WAAW....', '..SMMS..WWWW....', '..SMMS..WWWW....',
    '..SS....SSSS....', '.SSSS...SSSS....',
  ],
  tv_console: [
    '....SSSSSSSS....', '....SWWWWWWS....', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '..SS........SS..',
  ],
  potion_shelf: [
    '..SSSSSSSSSSSS..', '..SG.AA.WW.GGS..', '..SSSSSSSSSSSS..', '..SAA.GG.WW.AS..',
    '..SSSSSSSSSSSS..', '..SMM.AA.GG.MS..', '..SSSSSSSSSSSS..',
  ],
  magic_desk: [
    '...AA...WW..AA..', '...AA..WWWW.AA..', '.HHHHHHHHHHHHHH.', '.MMMMMMMMMMMMMM.',
    '.SS...MMMM...SS.', '.SS..........SS.',
  ],
  canopy_bed: [
    '.S.AA.WWWW.AA.S.', '.S.WW......WW.S.', '.S.WWWW..MMMM.S.', '.S.HHHHHHHHHH.S.',
    '.S.MMMMMMMMMM.S.', '.SSSSSSSSSSSSSS.',
  ],
  arch_shelf: [
    '....HHHHHHHH....', '..HHWWWWWWWWWH..', '..HWWAAWWGGWWH..', '..HWWWWWWWWWW..',
    '..HWWMMWWAAWWH..', '..SSSSSSSSSSSS..',
  ],
  screen: [
    '.HHHH.HHHH.HHHH.', '.HWW..HWW..HWW..', '.HWW..HWW..HWW..', '.HWW..HWW..HWW..',
    '.SSSS.SSSS.SSSS.',
  ],
  lanterns: [
    '......AAAA......', '.....AAWWAA.....', '..AA..AAAA..AA..', '.AWWA......AWWA.',
    '..SS...SS...SS..',
  ],
};

export function renderDecoItemSvg(item) {
  const base = item?.color || '#c89b6e';
  const pal = {
    M: base,
    H: shadeHex(base, 1.24),
    S: shadeHex(base, 0.65),
    W: '#f4f7fb',
    A: '#f2c852',
    G: '#58b468',
  };
  const art = DECO_ART[item?.iconKind] || DECO_ART.table;
  const rows = art.length;
  const cols = art[0]?.length || 16;
  const oy = Math.floor((16 - rows) / 2);
  const ox = Math.floor((16 - cols) / 2);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', 'sd-item-svg');
  svg.setAttribute('shape-rendering', 'crispEdges');
  for (let y = 0; y < rows; y++) {
    const line = art[y];
    let x = 0;
    while (x < line.length) {
      const ch = line[x];
      if (ch === '.' || !pal[ch]) { x++; continue; }
      let run = 1;
      while (x + run < line.length && line[x + run] === ch) run++;
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(ox + x));
      r.setAttribute('y', String(oy + y));
      r.setAttribute('width', String(run));
      r.setAttribute('height', '1');
      r.setAttribute('fill', pal[ch]);
      svg.appendChild(r);
      x += run;
    }
  }
  return svg;
}
