/**
 * CampusSuite 奇迹暖暖式分部位自由换装目录 · 统一真源 (Frontend ESM)
 * - 8 大可自由混搭部位：发型(hair)、头饰(headwear)、上衣(top)、下装(bottom)、鞋履(shoes)、眼饰(face)、颈饰(neck)、背包(back) + 14 套经典速配套装(sets)
 * - 全部已有基础服装与新增基础单品均为 obtainType: 'free'（全员免费拥有权限）
 * - 预留并打通未来兑换体系：自习番茄打卡解锁(study_tomato / study_days) 与 校园活动兑换(event / redeem code)
 * - 含 16×16 像素风单品预览 SVG 生成器 + 64×128 PNG 无损 v3 编解码 + 游客联机紧凑编码
 */

export const WARDROBE_SLOTS = [
  { id: 'sets',     label: '套装', short: '套装', colorable: false, isSetTab: true },
  { id: 'hair',     label: '发型', short: '发型', colorable: true,  colorKey: 'hairColor',     colorLabel: '发色' },
  { id: 'headwear', label: '头饰', short: '头饰', colorable: true,  colorKey: 'headwearColor', colorLabel: '头饰色' },
  { id: 'top',      label: '上衣', short: '上衣', colorable: true,  colorKey: 'topColor',      colorLabel: '上衣色' },
  { id: 'bottom',   label: '下装', short: '下装', colorable: true,  colorKey: 'bottomColor',   colorLabel: '下装色' },
  { id: 'shoes',    label: '鞋履', short: '鞋履', colorable: true,  colorKey: 'shoeColor',     colorLabel: '鞋色' },
  { id: 'face',     label: '眼饰', short: '眼饰', colorable: true,  colorKey: 'faceColor',     colorLabel: '镜框色' },
  { id: 'neck',     label: '颈饰', short: '颈饰', colorable: true,  colorKey: 'neckColor',     colorLabel: '颈饰色' },
  { id: 'back',     label: '背包', short: '背包', colorable: true,  colorKey: 'backColor',     colorLabel: '背包色' },
];

export const WARDROBE_EQUIP_SLOTS = ['hair', 'headwear', 'top', 'bottom', 'shoes', 'face', 'neck', 'back'];

export const EYE_STYLE_OPTIONS = [
  { id: 'auto',  label: '智能默认' },
  { id: 'soft',  label: '萌系大眼' },
  { id: 'fresh', label: '清爽少年' },
  { id: 'kunio', label: '热血平眉' },
];

// =========================================================================
// 各部位单品清单（每部位精选 3~5 款基础免费，其余通过自习打卡 / 校园活动解锁）
// =========================================================================
export const WARDROBE_ITEMS = {
  hair: [
    { id: 'short',     name: '校园短发',   tag: '基础', obtainType: 'free', defaultColor: '#261e1b' },
    { id: 'crew',      name: '利落寸头',   tag: '基础', obtainType: 'free', defaultColor: '#1f1d20' },
    {
      id: 'pigtails', name: '元气双马尾', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 4 }, obtainLabel: '自习打卡 4 番茄免费领',
      defaultColor: '#6e3b24',
    },
    { id: 'ponytail',  name: '俏皮高马尾', tag: '基础', obtainType: 'free', defaultColor: '#1f1d20' },
    {
      id: 'bun', name: '软萌丸子头', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 2 }, obtainLabel: '自习打卡 2 番茄免费领',
      defaultColor: '#5a3822',
    },
    { id: 'bob',       name: '齐肩短发',   tag: '基础', obtainType: 'free', defaultColor: '#5a3822' },
    {
      id: 'long', name: '温柔长直发', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 2 }, obtainLabel: '累计自习打卡 2 天免费领',
      defaultColor: '#1f1d20',
    },
    {
      id: 'spiky', name: '活力刺猬头', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 8 }, obtainLabel: '自习打卡 8 番茄免费领',
      defaultColor: '#261e1b',
    },
    {
      id: 'pompadour', name: '复古飞机头', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 5 }, obtainLabel: '累计自习打卡 5 天免费领',
      defaultColor: '#1f1d20',
    },
  ],
  headwear: [
    { id: 'none',       name: '不戴头饰',   tag: '无',   obtainType: 'free', colorable: false, defaultColor: '' },
    { id: 'cap',        name: '校园棒球帽', tag: '基础', obtainType: 'free', defaultColor: '#2d68c4' },
    { id: 'bucket',     name: '学院渔夫帽', tag: '基础', obtainType: 'free', defaultColor: '#c4b496' },
    {
      id: 'beanie', name: '针织毛线帽', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 5 }, obtainLabel: '自习打卡 5 番茄免费领',
      defaultColor: '#d4682c',
    },
    { id: 'sport_band', name: '运动发带',   tag: '基础', obtainType: 'free', defaultColor: '#c83846' },
    {
      id: 'hair_clip', name: '甜美发卡', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 2 }, obtainLabel: '自习打卡 2 番茄免费领',
      defaultColor: '#ecc434',
    },
    {
      id: 'kunio_band', name: '热血飘带', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 5 }, obtainLabel: '累计自习打卡 5 天免费领',
      defaultColor: '#c83846',
    },
    {
      id: 'beret', name: '学院贝雷帽', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 3 }, obtainLabel: '累计自习打卡 3 天免费领',
      defaultColor: '#7a2838',
    },
    {
      id: 'headphone', name: '头戴式耳机', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 8 }, obtainLabel: '自习打卡 8 番茄免费领',
      defaultColor: '#3a3d46',
    },
    {
      id: 'tomato_crown', name: '番茄专注发箍', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 12 }, obtainLabel: '自习打卡 12 番茄免费领',
      defaultColor: '#d85c48',
    },
    {
      id: 'grad_cap', name: '毕业学士帽', tag: '活动兑换', obtainType: 'event',
      obtainLabel: '校园活动限定兑换',
      defaultColor: '#1f1d20',
    },
    {
      id: 'aero_goggles', name: '航空护目镜', tag: '活动兑换', obtainType: 'event',
      obtainLabel: '航空特色活动兑换',
      defaultColor: '#a66c38',
    },
  ],
  top: [
    { id: 'varsity',     name: '学院棒球服',   tag: '基础', obtainType: 'free', defaultColor: '#2d68c4', sleeveColor: '#f2f4f6', stripeColor: '#f2f4f6' },
    { id: 'hoodie',      name: '学院连帽卫衣', tag: '基础', obtainType: 'free', defaultColor: '#c83846', stripeColor: '#e8e0d0' },
    {
      id: 'cargo_jacket', name: '工装夹克', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 6 }, obtainLabel: '自习打卡 6 番茄免费领',
      defaultColor: '#5a6b42', stripeColor: '#c4b496',
    },
    {
      id: 'pilot_jacket', name: '飞行员毛领夹克', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 7 }, obtainLabel: '累计自习打卡 7 天免费领',
      defaultColor: '#8c6a4a', collarColor: '#e8e0d0', stripeColor: '#a66c38',
    },
    {
      id: 'sailor', name: '学院水手服', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 4 }, obtainLabel: '累计自习打卡 4 天免费领',
      defaultColor: '#8cb8d8', collarColor: '#263c68', stripeColor: '#c83846',
    },
    {
      id: 'track_zip', name: '运动拉链卫衣', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 1 }, obtainLabel: '自习打卡 1 番茄免费领',
      defaultColor: '#ecc434', stripeColor: '#2d68c4',
    },
    {
      id: 'lab_coat', name: '科研白大褂', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 16 }, obtainLabel: '自习打卡 16 番茄免费领',
      defaultColor: '#f2f4f6', collarColor: '#2d68c4', stripeColor: '#2d68c4', longCoat: true,
    },
    { id: 'plaid_shirt', name: '格纹衬衫',     tag: '基础', obtainType: 'free', defaultColor: '#5c8ab8', stripeColor: '#f2f4f6', plaid: true },
    {
      id: 'windbreaker', name: '拼色冲锋衣', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 12 }, obtainLabel: '自习打卡 12 番茄免费领',
      defaultColor: '#263c68', sleeveColor: '#1f1d20', stripeColor: '#f2f4f6',
    },
    {
      id: 'denim_jacket', name: '复古牛仔外套', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 5 }, obtainLabel: '自习打卡 5 番茄免费领',
      defaultColor: '#5c8ab8', stripeColor: '#e8e0d0',
    },
    {
      id: 'cable_sweater', name: '绞花针织毛衣', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 2 }, obtainLabel: '累计自习打卡 2 天免费领',
      defaultColor: '#e8e0d0', stripeColor: '',
    },
    { id: 'lilac_knit',  name: '温柔针织衫',   tag: '基础', obtainType: 'free', defaultColor: '#b496d4', stripeColor: '#f2f4f6' },
    {
      id: 'cardigan', name: '翻领针织开衫', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 9 }, obtainLabel: '自习打卡 9 番茄免费领',
      defaultColor: '#a66c38', collarColor: '#e8e0d0', stripeColor: '#e8e0d0',
    },
    {
      id: 'sport_vest', name: '热血无袖背心', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 3 }, obtainLabel: '自习打卡 3 番茄免费领',
      defaultColor: '#1f1d20', sleeveless: true,
    },
    { id: 'campus_tee',  name: '校园短袖T恤',  tag: '基础', obtainType: 'free', defaultColor: '#5c8ab8', stripeColor: '#f2f4f6', shortSleeve: true },
    {
      id: 'study_hoodie', name: '学霸冲刺卫衣', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 24 }, obtainLabel: '自习打卡 24 番茄免费领',
      defaultColor: '#263c68', stripeColor: '#ecc434',
    },
    {
      id: 'aero_flight_suit', name: '蓝天纪念飞行服', tag: '活动兑换', obtainType: 'event',
      obtainLabel: '校园活动限定兑换',
      defaultColor: '#2d68c4', collarColor: '#e8e0d0', stripeColor: '#ecc434',
    },
  ],
  bottom: [
    { id: 'straight_pants', name: '经典直筒长裤', tag: '基础', obtainType: 'free', defaultColor: '#263c68' },
    {
      id: 'cargo_pants', name: '侧兜工装裤', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 3 }, obtainLabel: '自习打卡 3 番茄免费领',
      defaultColor: '#c4b496',
    },
    { id: 'jeans',          name: '单宁牛仔裤',   tag: '基础', obtainType: 'free', defaultColor: '#5c8ab8' },
    { id: 'sport_shorts',   name: '活力运动短裤', tag: '基础', obtainType: 'free', defaultColor: '#f2f4f6', shorts: true },
    { id: 'pleated_skirt',  name: '学院百褶裙',   tag: '基础', obtainType: 'free', defaultColor: '#263c68', skirt: true },
    {
      id: 'sailor_skirt', name: '双白边水手裙', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 2 }, obtainLabel: '累计自习打卡 2 天免费领',
      defaultColor: '#263c68', skirt: true,
    },
    {
      id: 'plaid_skirt', name: '英伦格纹百褶裙', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 8 }, obtainLabel: '自习打卡 8 番茄免费领',
      defaultColor: '#7a2838', skirt: true,
    },
  ],
  shoes: [
    { id: 'sneakers',     name: '校园系带板鞋', tag: '基础', obtainType: 'free', defaultColor: '#2d68c4' },
    { id: 'canvas_shoes', name: '经典帆布鞋',   tag: '基础', obtainType: 'free', defaultColor: '#c83846' },
    { id: 'loafer',       name: '学院乐福皮鞋', tag: '基础', obtainType: 'free', defaultColor: '#382318' },
    {
      id: 'sport_runner', name: '竞速运动跑鞋', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 4 }, obtainLabel: '自习打卡 4 番茄免费领',
      defaultColor: '#3a8a9c',
    },
    {
      id: 'boots', name: '复古马丁短靴', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 3 }, obtainLabel: '累计自习打卡 3 天免费领',
      defaultColor: '#5a3822',
    },
    {
      id: 'aero_boots', name: '星航翼纹战靴', tag: '活动兑换', obtainType: 'event',
      obtainLabel: '校园活动限定兑换',
      defaultColor: '#2d68c4',
    },
  ],
  face: [
    { id: 'none',           name: '无眼饰',     tag: '无',   obtainType: 'free', colorable: false, defaultColor: '' },
    { id: 'glasses_square', name: '黑框方眼镜', tag: '基础', obtainType: 'free', defaultColor: '#1f1d20' },
    { id: 'glasses_round',  name: '金丝圆框镜', tag: '基础', obtainType: 'free', defaultColor: '#d8a848' },
    {
      id: 'sunglasses', name: '酷炫像素墨镜', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 5 }, obtainLabel: '自习打卡 5 番茄免费领',
      defaultColor: '#1f1d20',
    },
    { id: 'cheek_bandaid',  name: '活力创可贴', tag: '基础', obtainType: 'free', defaultColor: '#e8e0d0' },
    {
      id: 'star_glasses', name: '星穹闪光镜', tag: '自习兑换', obtainType: 'study_days',
      unlockReq: { type: 'study_days', count: 4 }, obtainLabel: '累计自习打卡 4 天免费领',
      defaultColor: '#ecc434',
    },
  ],
  neck: [
    { id: 'none',           name: '无颈饰',       tag: '无',   obtainType: 'free', colorable: false, defaultColor: '' },
    {
      id: 'scarf', name: '暖意针织围巾', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 4 }, obtainLabel: '自习打卡 4 番茄免费领',
      defaultColor: '#a66c38',
    },
    { id: 'bow_tie',        name: '学院领结',     tag: '基础', obtainType: 'free', defaultColor: '#c83846' },
    { id: 'campus_lanyard', name: '校园校园卡绳', tag: '基础', obtainType: 'free', defaultColor: '#2d68c4' },
    {
      id: 'anniversary_scarf', name: '蓝金校庆围巾', tag: '活动兑换', obtainType: 'event',
      obtainLabel: '校园活动限定兑换',
      defaultColor: '#2d68c4',
    },
  ],
  back: [
    { id: 'none',       name: '不背包',     tag: '无',   obtainType: 'free', colorable: false, defaultColor: '' },
    { id: 'backpack',   name: '校园双肩包', tag: '基础', obtainType: 'free', defaultColor: '#3a3d46' },
    {
      id: 'messenger', name: '复古帆布斜挎', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 3 }, obtainLabel: '自习打卡 3 番茄免费领',
      defaultColor: '#c4b496',
    },
    { id: 'drawstring', name: '轻便抽绳包', tag: '基础', obtainType: 'free', defaultColor: '#2d68c4' },
    {
      id: 'study_wings', name: '卷卷书页小翼', tag: '自习兑换', obtainType: 'study_tomato',
      unlockReq: { type: 'study_tomato', count: 15 }, obtainLabel: '自习打卡 15 番茄免费领',
      defaultColor: '#f2f4f6',
    },
    {
      id: 'jetpack', name: '星航微型喷气包', tag: '活动兑换', obtainType: 'event',
      obtainLabel: '航空特色活动兑换',
      defaultColor: '#2d68c4',
    },
  ],
};

// =========================================================================
// 14 套经典校园校园一键速配套装（与旧版 CAMPUS_13_OUTFITS 0..13 一一对应，全免费）
// =========================================================================
export const WARDROBE_PRESET_SETS = [
  {
    id: 'buaa_varsity', hdCharId: 0, name: '学院棒球服',
    outfit: {
      hdCharId: 0, hair: 'short', headwear: 'cap', top: 'varsity', bottom: 'straight_pants', shoes: 'sneakers',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#261e1b', headwearColor: '#2d68c4', topColor: '#2d68c4', bottomColor: '#2b3a54',
      shoeColor: '#2d68c4', faceColor: '#1f1d20', neckColor: '#c49054', backColor: '#3b4859',
    },
  },
  {
    id: 'pigtail_hoodie', hdCharId: 1, name: '双马尾卫衣',
    outfit: {
      hdCharId: 1, hair: 'pigtails', headwear: 'none', top: 'hoodie', bottom: 'pleated_skirt', shoes: 'canvas_shoes',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#6e3b24', headwearColor: '#c83846', topColor: '#c83846', bottomColor: '#2c3858',
      shoeColor: '#c83846', faceColor: '#1f1d20', neckColor: '#c83846', backColor: '#3b4859',
    },
  },
  {
    id: 'bucket_cargo', hdCharId: 2, name: '渔夫帽工装',
    outfit: {
      hdCharId: 2, hair: 'short', headwear: 'bucket', top: 'cargo_jacket', bottom: 'cargo_pants', shoes: 'boots',
      face: 'glasses_square', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#2c241e', headwearColor: '#b49e72', topColor: '#5a6b42', bottomColor: '#9c8c68',
      shoeColor: '#5c4330', faceColor: '#1f1d20', neckColor: '#b49e72', backColor: '#4c563a',
    },
  },
  {
    id: 'pilot_beanie', hdCharId: 3, name: '飞行员毛线帽',
    outfit: {
      hdCharId: 3, hair: 'short', headwear: 'beanie', top: 'pilot_jacket', bottom: 'straight_pants', shoes: 'boots',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#302218', headwearColor: '#d45828', topColor: '#6e442c', bottomColor: '#3b2a20',
      shoeColor: '#523828', faceColor: '#1f1d20', neckColor: '#d45828', backColor: '#4a3528',
    },
  },
  {
    id: 'ponytail_sailor', hdCharId: 4, name: '高马尾水手服',
    outfit: {
      hdCharId: 4, hair: 'ponytail', headwear: 'none', top: 'sailor', bottom: 'sailor_skirt', shoes: 'loafer',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#1f1c20', headwearColor: '#d9444c', topColor: '#a4cce8', bottomColor: '#263654',
      shoeColor: '#2a3242', faceColor: '#1f1d20', neckColor: '#d9444c', backColor: '#354054',
    },
  },
  {
    id: 'cheer_tracksuit', hdCharId: 5, name: '运动发带校服',
    outfit: {
      hdCharId: 5, hair: 'bob', headwear: 'sport_band', top: 'track_zip', bottom: 'sailor_skirt', shoes: 'sport_runner',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#241d1a', headwearColor: '#d93842', topColor: '#ecc434', bottomColor: '#284fa4',
      shoeColor: '#284fa4', faceColor: '#1f1d20', neckColor: '#d93842', backColor: '#354054',
    },
  },
  {
    id: 'labcoat_scholar', hdCharId: 6, name: '科研白大褂',
    outfit: {
      hdCharId: 6, hair: 'short', headwear: 'none', top: 'lab_coat', bottom: 'straight_pants', shoes: 'loafer',
      face: 'glasses_square', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#1f1d20', headwearColor: '#3868b0', topColor: '#f2f4f6', bottomColor: '#363c48',
      shoeColor: '#242830', faceColor: '#1f1d20', neckColor: '#3868b0', backColor: '#353c48',
    },
  },
  {
    id: 'plaid_backpack', hdCharId: 7, name: '格纹双肩包',
    outfit: {
      hdCharId: 7, hair: 'short', headwear: 'none', top: 'plaid_shirt', bottom: 'straight_pants', shoes: 'sneakers',
      face: 'none', neck: 'none', back: 'backpack', eyeStyle: 'auto',
      hairColor: '#1f1d20', headwearColor: '#3a78c4', topColor: '#3a78c4', bottomColor: '#2e4060',
      shoeColor: '#2a3242', faceColor: '#1f1d20', neckColor: '#3a78c4', backColor: '#323842',
    },
  },
  {
    id: 'crew_windbreaker', hdCharId: 8, name: '寸头冲锋衣',
    outfit: {
      hdCharId: 8, hair: 'crew', headwear: 'none', top: 'windbreaker', bottom: 'straight_pants', shoes: 'sport_runner',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#1d1b1e', headwearColor: '#2b3e58', topColor: '#2b3e58', bottomColor: '#242c38',
      shoeColor: '#222832', faceColor: '#1f1d20', neckColor: '#e6ebf0', backColor: '#2e3540',
    },
  },
  {
    id: 'denim_layered', hdCharId: 9, name: '复古牛仔叠穿',
    outfit: {
      hdCharId: 9, hair: 'short', headwear: 'none', top: 'denim_jacket', bottom: 'straight_pants', shoes: 'sneakers',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#5a3a24', headwearColor: '#7ca4cc', topColor: '#7ca4cc', bottomColor: '#dcd5c4',
      shoeColor: '#58524c', faceColor: '#1f1d20', neckColor: '#7ca4cc', backColor: '#526072',
    },
  },
  {
    id: 'bun_scarf', hdCharId: 10, name: '丸子头围巾',
    outfit: {
      hdCharId: 10, hair: 'bun', headwear: 'none', top: 'cable_sweater', bottom: 'jeans', shoes: 'boots',
      face: 'none', neck: 'scarf', back: 'none', eyeStyle: 'auto',
      hairColor: '#523420', headwearColor: '#c49054', topColor: '#ede6d8', bottomColor: '#5c8ab8',
      shoeColor: '#6e4e36', faceColor: '#1f1d20', neckColor: '#c49054', backColor: '#6c5a48',
    },
  },
  {
    id: 'lilac_longhair', hdCharId: 11, name: '丁香长直发',
    outfit: {
      hdCharId: 11, hair: 'long', headwear: 'none', top: 'lilac_knit', bottom: 'straight_pants', shoes: 'canvas_shoes',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'auto',
      hairColor: '#221e26', headwearColor: '#b496d4', topColor: '#b496d4', bottomColor: '#383a44',
      shoeColor: '#3a3648', faceColor: '#1f1d20', neckColor: '#b496d4', backColor: '#484056',
    },
  },
  {
    id: 'caramel_cardigan', hdCharId: 12, name: '焦糖开衫发卡',
    outfit: {
      hdCharId: 12, hair: 'bob', headwear: 'hair_clip', top: 'cardigan', bottom: 'pleated_skirt', shoes: 'loafer',
      face: 'none', neck: 'none', back: 'backpack', eyeStyle: 'auto',
      hairColor: '#5a341e', headwearColor: '#f2cf78', topColor: '#a66c38', bottomColor: '#2c4260',
      shoeColor: '#543826', faceColor: '#1f1d20', neckColor: '#f2cf78', backColor: '#c8a878',
    },
  },
  {
    id: 'classic_kunio', hdCharId: 13, name: '热血国夫',
    outfit: {
      hdCharId: 13, hair: 'pompadour', headwear: 'none', top: 'sport_vest', bottom: 'sport_shorts', shoes: 'sneakers',
      face: 'none', neck: 'none', back: 'none', eyeStyle: 'kunio',
      hairColor: '#1f1d20', headwearColor: '#c83846', topColor: '#22242a', bottomColor: '#f2f4f6',
      shoeColor: '#22242a', faceColor: '#1f1d20', neckColor: '#c83846', backColor: '#353a44',
    },
  },
];

// =========================================================================
// 索引查询与规范化工具
// =========================================================================
const ITEM_MAPS = {};
for (const slot of WARDROBE_EQUIP_SLOTS) {
  ITEM_MAPS[slot] = new Map(WARDROBE_ITEMS[slot].map((it, idx) => [it.id, { ...it, idx }]));
}

export function getWardrobeItem(slot, itemId) {
  return ITEM_MAPS[slot]?.get(String(itemId || '')) || WARDROBE_ITEMS[slot]?.[0] || null;
}

export function itemKeyOf(slot, itemId) {
  return `${slot}:${itemId}`;
}

export function isWardrobeItemFree(slot, itemId) {
  const it = getWardrobeItem(slot, itemId);
  return !it || it.obtainType === 'free';
}

export function listAllFreeItemKeys() {
  const keys = [];
  for (const slot of WARDROBE_EQUIP_SLOTS) {
    for (const it of WARDROBE_ITEMS[slot]) {
      if (it.obtainType === 'free') keys.push(itemKeyOf(slot, it.id));
    }
  }
  return keys;
}

function normHex(hex, fallback = '') {
  if (!hex || typeof hex !== 'string') return fallback;
  const m = hex.trim().match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!m) return fallback;
  const raw = m[1].toLowerCase();
  return '#' + (raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw);
}

export const DEFAULT_WARDROBE_STATE = { ...WARDROBE_PRESET_SETS[0].outfit };

export function normalizeWardrobeState(raw = {}) {
  const baseIdx = Number.isFinite(Number(raw?.hdCharId))
    ? Math.max(0, Math.min(WARDROBE_PRESET_SETS.length - 1, Number(raw.hdCharId) | 0))
    : 0;
  const preset = WARDROBE_PRESET_SETS[baseIdx].outfit;
  const out = {
    hdCharId: baseIdx,
    hair: ITEM_MAPS.hair.has(raw?.hair) ? raw.hair : preset.hair,
    headwear: ITEM_MAPS.headwear.has(raw?.headwear) ? raw.headwear : preset.headwear,
    top: ITEM_MAPS.top.has(raw?.top) ? raw.top : preset.top,
    bottom: ITEM_MAPS.bottom.has(raw?.bottom) ? raw.bottom : preset.bottom,
    shoes: ITEM_MAPS.shoes.has(raw?.shoes) ? raw.shoes : preset.shoes,
    face: ITEM_MAPS.face.has(raw?.face) ? raw.face : preset.face,
    neck: ITEM_MAPS.neck.has(raw?.neck) ? raw.neck : preset.neck,
    back: ITEM_MAPS.back.has(raw?.back) ? raw.back : preset.back,
    eyeStyle: ['auto', 'soft', 'fresh', 'kunio'].includes(raw?.eyeStyle) ? raw.eyeStyle : (preset.eyeStyle || 'auto'),
    hairColor: normHex(raw?.hairColor, preset.hairColor),
    headwearColor: normHex(raw?.headwearColor, preset.headwearColor),
    topColor: normHex(raw?.topColor, preset.topColor),
    bottomColor: normHex(raw?.bottomColor, preset.bottomColor),
    shoeColor: normHex(raw?.shoeColor, preset.shoeColor),
    faceColor: normHex(raw?.faceColor, preset.faceColor),
    neckColor: normHex(raw?.neckColor, preset.neckColor),
    backColor: normHex(raw?.backColor, preset.backColor),
  };
  return out;
}

/**
 * 将旧版角色配置（hdCharId 0..13 + 3色自定义 或 单属性配置）无损转为新版 8 部位衣橱状态
 */
export function wardrobeFromLegacyOutfit(cfg = {}) {
  if (cfg && typeof cfg.wardrobe === 'object' && cfg.wardrobe) {
    return normalizeWardrobeState(cfg.wardrobe);
  }
  if (cfg && cfg.topStyle && ITEM_MAPS.top.has(cfg.topStyle)) {
    return normalizeWardrobeState({
      hdCharId: cfg.hdCharId ?? 0,
      hair: cfg.hairStyle === 'bob_band' || cfg.hairStyle === 'bob_clip' ? 'bob' : (ITEM_MAPS.hair.has(cfg.hairStyle) ? cfg.hairStyle : 'short'),
      headwear: ITEM_MAPS.headwear.has(cfg.headwearStyle) ? cfg.headwearStyle : 'none',
      top: cfg.topStyle,
      bottom: ITEM_MAPS.bottom.has(cfg.bottomStyle) ? cfg.bottomStyle : 'straight_pants',
      shoes: ITEM_MAPS.shoes.has(cfg.shoeStyle) ? cfg.shoeStyle : 'sneakers',
      face: ITEM_MAPS.face.has(cfg.faceStyle) ? cfg.faceStyle : (cfg.glasses ? 'glasses_square' : 'none'),
      neck: ITEM_MAPS.neck.has(cfg.neckStyle) ? cfg.neckStyle : (cfg.scarfColor ? 'scarf' : 'none'),
      back: ITEM_MAPS.back.has(cfg.backStyle) ? cfg.backStyle : (cfg.backpack ? 'backpack' : 'none'),
      eyeStyle: cfg.eyeStyle || 'auto',
      hairColor: cfg.hairColor,
      headwearColor: cfg.headwearColor || cfg.capColor || cfg.beanieColor || cfg.headbandColor,
      topColor: cfg.shirtColor,
      bottomColor: cfg.pantsColor,
      shoeColor: cfg.shoeColor,
      faceColor: cfg.faceColor || '#1f1d20',
      neckColor: cfg.neckColor || cfg.scarfColor || '#c49054',
      backColor: cfg.packColor || '#3b4859',
    });
  }
  const id = Math.max(0, Math.min(WARDROBE_PRESET_SETS.length - 1, Number(cfg?.hdCharId) || 0));
  const preset = { ...WARDROBE_PRESET_SETS[id].outfit };
  const isHatPreset = preset.headwear === 'cap' || preset.headwear === 'bucket' || preset.headwear === 'beanie';
  if (cfg?.customHairColor) {
    if (isHatPreset) preset.headwearColor = normHex(cfg.customHairColor, preset.headwearColor);
    else preset.hairColor = normHex(cfg.customHairColor, preset.hairColor);
  } else if (cfg?.hairColor && !cfg?.hdCharId) {
    preset.hairColor = normHex(cfg.hairColor, preset.hairColor);
  }
  if (cfg?.customShirtColor) preset.topColor = normHex(cfg.customShirtColor, preset.topColor);
  else if (cfg?.shirtColor && !cfg?.hdCharId) preset.topColor = normHex(cfg.shirtColor, preset.topColor);
  if (cfg?.customPantsColor) preset.bottomColor = normHex(cfg.customPantsColor, preset.bottomColor);
  else if (cfg?.pantsColor && !cfg?.hdCharId) preset.bottomColor = normHex(cfg.pantsColor, preset.bottomColor);
  return normalizeWardrobeState(preset);
}

/**
 * 将 8 部位衣橱状态编译为 character.js + pixel-human-skin.js 可直接渲染的完整 cfg
 */
export function resolveCharacterCfgFromWardrobe(rawWardrobe = {}) {
  const w = normalizeWardrobeState(rawWardrobe);
  const topMeta = getWardrobeItem('top', w.top);
  const botMeta = getWardrobeItem('bottom', w.bottom);
  const topPresetId = WARDROBE_PRESET_SETS.find((s) => s.outfit.top === w.top)?.hdCharId ?? w.hdCharId ?? 0;
  const presetMatch = WARDROBE_PRESET_SETS[w.hdCharId]?.outfit || WARDROBE_PRESET_SETS[0].outfit;
  const topColor = w.topColor || topMeta.defaultColor || '#2d68c4';
  const bottomColor = w.bottomColor || botMeta.defaultColor || '#2b3a54';

  // 棒球服保留标志性白袖；冲锋衣保留撞色深袖；其余上衣随主色自然联动
  let sleeveColor = '';
  if (w.top === 'varsity') sleeveColor = '#f2f4f8';
  else if (w.top === 'windbreaker' && topColor === '#263c68') sleeveColor = '#1e2838';

  const hasHeadwearHat = ['cap', 'bucket', 'beanie', 'beret', 'grad_cap'].includes(w.headwear);
  const customHairHex = hasHeadwearHat
    ? (w.headwearColor !== presetMatch.headwearColor ? w.headwearColor : '')
    : (w.hairColor !== presetMatch.hairColor ? w.hairColor : '');

  return {
    hdCharId: topPresetId,
    wardrobe: w,
    // 8 部位精准式样键（供 character.js 与 pixel-human-skin.js 独立渲染）
    hairStyle: w.hair,
    headwearStyle: w.headwear,
    topStyle: w.top,
    bottomStyle: w.bottom,
    shoeStyle: w.shoes,
    faceStyle: w.face,
    neckStyle: w.neck,
    backStyle: w.back,
    eyeStyle: w.eyeStyle || 'auto',
    // 8 部位精准颜色键
    hairColor: w.hairColor,
    headwearColor: w.headwearColor,
    capColor: w.headwearColor,
    beanieColor: w.headwearColor,
    headbandColor: w.headwearColor,
    shirtColor: topColor,
    sleeveColor,
    stripeColor: topMeta.stripeColor || '#f2f4f6',
    collarColor: topMeta.collarColor || '',
    pantsColor: bottomColor,
    shoeColor: w.shoeColor,
    faceColor: w.faceColor,
    neckColor: w.neckColor,
    scarfColor: (w.neck === 'scarf' || w.neck === 'anniversary_scarf') ? w.neckColor : '',
    packColor: w.backColor,
    // 结构布尔标记（与 3D 骨架/裙摆/大褂/眼镜/背包 100% 同步）
    skirt: Boolean(botMeta.skirt),
    shorts: Boolean(botMeta.shorts),
    longCoat: Boolean(topMeta.longCoat),
    plaid: Boolean(topMeta.plaid),
    sleeveless: Boolean(topMeta.sleeveless),
    shortSleeve: Boolean(topMeta.shortSleeve),
    glasses: w.face === 'glasses_square' || w.face === 'glasses_round' || w.face === 'sunglasses' || w.face === 'star_glasses',
    backpack: w.back !== 'none',
    showHeadband: w.headwear === 'kunio_band',
    // 兼容旧版 2D 热血联机回退字段
    customHairColor: customHairHex,
    customShirtColor: topColor !== presetMatch.topColor ? topColor : '',
    customPantsColor: bottomColor !== presetMatch.bottomColor ? bottomColor : '',
  };
}

// =========================================================================
// 64×128 PNG 无损 v3 编解码（写入底行 y=127 的 x=44..58 共 15 个不透明像素，完全不干扰 2D 精灵与 v2 兼容块）
// =========================================================================
function hex2rgb(hex) {
  const h = normHex(hex, '#2d68c4').slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgb2hex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
}

export function writeWardrobeV3ToCanvas(ctx, rawWardrobe) {
  if (!ctx) return;
  const w = normalizeWardrobeState(rawWardrobe);
  const idxOf = (slot, id) => Math.max(0, ITEM_MAPS[slot]?.get(id)?.idx ?? 0);
  const eyeIdx = Math.max(0, EYE_STYLE_OPTIONS.findIndex((x) => x.id === w.eyeStyle));
  const bytes = new Uint8Array(45); // 15 px × 3 RGB
  bytes[0] = 0xB0;
  bytes[1] = 0xAA;
  bytes[2] = 0xC3; // v3 magic
  bytes[3] = w.hdCharId & 0xFF;
  bytes[4] = idxOf('hair', w.hair) & 0xFF;
  bytes[5] = idxOf('headwear', w.headwear) & 0xFF;
  bytes[6] = idxOf('top', w.top) & 0xFF;
  bytes[7] = idxOf('bottom', w.bottom) & 0xFF;
  bytes[8] = idxOf('shoes', w.shoes) & 0xFF;
  bytes[9] = idxOf('face', w.face) & 0xFF;
  bytes[10] = idxOf('neck', w.neck) & 0xFF;
  bytes[11] = idxOf('back', w.back) & 0xFF;
  bytes[12] = eyeIdx & 0x0F;
  bytes[13] = 0x5A; // version marker
  const colKeys = ['hairColor', 'headwearColor', 'topColor', 'bottomColor', 'shoeColor', 'faceColor', 'neckColor', 'backColor'];
  let off = 14;
  for (const k of colKeys) {
    const [r, g, b] = hex2rgb(w[k]);
    bytes[off++] = r;
    bytes[off++] = g;
    bytes[off++] = b;
  }
  // 简易校验和防误读
  let sum = 0x3C;
  for (let i = 0; i < 44; i++) sum = (sum + bytes[i]) & 0xFF;
  bytes[44] = sum;

  const img = ctx.createImageData(15, 1);
  const d = img.data;
  for (let p = 0; p < 15; p++) {
    d[p * 4 + 0] = bytes[p * 3 + 0];
    d[p * 4 + 1] = bytes[p * 3 + 1];
    d[p * 4 + 2] = bytes[p * 3 + 2];
    d[p * 4 + 3] = 255;
  }
  ctx.putImageData(img, 44, 127);
}

export function readWardrobeV3FromCanvas(ctx) {
  if (!ctx) return null;
  try {
    const d = ctx.getImageData(44, 127, 15, 1).data;
    for (let p = 0; p < 15; p++) {
      if (d[p * 4 + 3] !== 255) return null;
    }
    const bytes = new Uint8Array(45);
    for (let p = 0; p < 15; p++) {
      bytes[p * 3 + 0] = d[p * 4 + 0];
      bytes[p * 3 + 1] = d[p * 4 + 1];
      bytes[p * 3 + 2] = d[p * 4 + 2];
    }
    if (bytes[0] !== 0xB0 || bytes[1] !== 0xAA || bytes[2] !== 0xC3 || bytes[13] !== 0x5A) return null;
    let sum = 0x3C;
    for (let i = 0; i < 44; i++) sum = (sum + bytes[i]) & 0xFF;
    if (sum !== bytes[44]) return null;

    const idAt = (slot, idx) => WARDROBE_ITEMS[slot]?.[idx]?.id || WARDROBE_ITEMS[slot]?.[0]?.id;
    const eyeStyle = EYE_STYLE_OPTIONS[bytes[12] & 0x0F]?.id || 'auto';
    const colKeys = ['hairColor', 'headwearColor', 'topColor', 'bottomColor', 'shoeColor', 'faceColor', 'neckColor', 'backColor'];
    const cols = {};
    let off = 14;
    for (const k of colKeys) {
      cols[k] = rgb2hex(bytes[off], bytes[off + 1], bytes[off + 2]);
      off += 3;
    }
    return normalizeWardrobeState({
      hdCharId: bytes[3],
      hair: idAt('hair', bytes[4]),
      headwear: idAt('headwear', bytes[5]),
      top: idAt('top', bytes[6]),
      bottom: idAt('bottom', bytes[7]),
      shoes: idAt('shoes', bytes[8]),
      face: idAt('face', bytes[9]),
      neck: idAt('neck', bytes[10]),
      back: idAt('back', bytes[11]),
      eyeStyle,
      ...cols,
    });
  } catch {
    return null;
  }
}

// =========================================================================
// 游客联机紧凑编解码（w3:...）
// =========================================================================
export function encodeCompactWardrobeCode(rawWardrobe) {
  const w = normalizeWardrobeState(rawWardrobe);
  const i = (slot, id) => (ITEM_MAPS[slot]?.get(id)?.idx ?? 0).toString(36);
  const c = (hex) => normHex(hex, '#2d68c4').slice(1);
  const e = Math.max(0, EYE_STYLE_OPTIONS.findIndex((x) => x.id === w.eyeStyle)).toString(36);
  return [
    'w3',
    `${i('hair', w.hair)}${i('headwear', w.headwear)}${i('top', w.top)}${i('bottom', w.bottom)}${i('shoes', w.shoes)}${i('face', w.face)}${i('neck', w.neck)}${i('back', w.back)}${e}`,
    c(w.hairColor), c(w.headwearColor), c(w.topColor), c(w.bottomColor),
    c(w.shoeColor), c(w.faceColor), c(w.neckColor), c(w.backColor),
  ].join(':');
}

export function decodeCompactWardrobeCode(code) {
  const parts = String(code || '').trim().split(':');
  if (parts[0] !== 'w3' || parts.length !== 10 || parts[1].length !== 9) return null;
  const idx = (ch) => parseInt(ch, 36);
  const s = parts[1];
  const idAt = (slot, k) => WARDROBE_ITEMS[slot]?.[idx(k)]?.id || WARDROBE_ITEMS[slot]?.[0]?.id;
  return normalizeWardrobeState({
    hair: idAt('hair', s[0]),
    headwear: idAt('headwear', s[1]),
    top: idAt('top', s[2]),
    bottom: idAt('bottom', s[3]),
    shoes: idAt('shoes', s[4]),
    face: idAt('face', s[5]),
    neck: idAt('neck', s[6]),
    back: idAt('back', s[7]),
    eyeStyle: EYE_STYLE_OPTIONS[idx(s[8])]?.id || 'auto',
    hairColor: `#${parts[2]}`,
    headwearColor: `#${parts[3]}`,
    topColor: `#${parts[4]}`,
    bottomColor: `#${parts[5]}`,
    shoeColor: `#${parts[6]}`,
    faceColor: `#${parts[7]}`,
    neckColor: `#${parts[8]}`,
    backColor: `#${parts[9]}`,
  });
}

// =========================================================================
// 16×16 像素风单品图标 SVG 生成器（供换装卡片网格使用，跟随颜色实时变色）
// =========================================================================
function shadeColor(hex, mul) {
  const [r, g, b] = hex2rgb(hex || '#5c8ab8');
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = mul < 1 ? clamp(r * mul * 0.92) : clamp(r * mul + 16);
  const ng = mul < 1 ? clamp(g * mul * 0.97) : clamp(g * mul + 14);
  const nb = mul < 1 ? clamp(b * mul * 1.08 + 8) : clamp(b * mul + 8);
  return rgb2hex(nr, ng, nb);
}

const ITEM_PIXEL_ART = {
  // ---- 发型 ----
  'hair:short': [
    '....MMMMMMMM....', '...MHHHHHHHHM...', '..MMHHHHHHHHMM..', '..MMHMMMMMMHMM..',
    '..MMSSSSSSSSMM..', '..MMSS....SSMM..', '..MMS......SMM..', '..M..........M..',
  ],
  'hair:crew': [
    '....MMMMMMMM....', '...MHHHHHHHHM...', '...MMMMMMMMMM...', '...MSSMMMMSSM...',
    '...MS......SM...', '................',
  ],
  'hair:pigtails': [
    '....MMMMMMMM....', '...MHHHHHHHHM...', '..MMHMMMMMMHMM..', '.AMMM......MMMA.',
    'MM.MS......SM.MM', 'MM............MM', 'MS............SM', 'SS............SS',
  ],
  'hair:ponytail': [
    '....MMMMMMMA....', '...MHHHHHHMMAA..', '..MMHMMMMMMHMMM.', '..MMSS....SSMMM.',
    '..MMS......SMMM.', '............SMS.', '............SSS.',
  ],
  'hair:bun': [
    '......MMMM......', '.....MHHHHM.....', '....MMMMMMMM....', '...MHHHHHHHHM...',
    '..MMHMMMMMMHMM..', '..MMSS....SSMM..', '..MMS......SMM..',
  ],
  'hair:bob': [
    '....MMMMMMMM....', '...MHHHHHHHHM...', '..MMHMMMMMMHMM..', '..MMSS....SSMM..',
    '..MMM......MMM..', '..MMM......MMM..', '..MSS......SSM..', '..SS........SS..',
  ],
  'hair:long': [
    '....MMMMMMMM....', '...MHHHHHHHHM...', '..MMHMMMMMMHMM..', '..MMM......MMM..',
    '..MMM......MMM..', '..MMM......MMM..', '..MMM......MMM..', '..MSS......SSM..',
    '..SSS......SSS..',
  ],
  'hair:spiky': [
    '....M..MM..M....', '...MM.MHHM.MM...', '..MHHMHHHHMHHM..', '..MMMMMMMMMMMM..',
    '..MMSS....SSMM..', '..MMS......SMM..',
  ],
  'hair:pompadour': [
    '...MMMMMMMMMM...', '..MHHHHHHHHHHM..', '.MHHHHHHHHHHMMM.', '..MMMMMMMMMMMM..',
    '..MMSS....SSMM..', '..MMS......SMM..',
  ],

  // ---- 头饰 ----
  'headwear:none': [
    '................', '.....SSSSSS.....', '....S......S....', '...S..S.....S...',
    '...S...S....S...', '...S....S...S...', '....S......S....', '.....SSSSSS.....',
  ],
  'headwear:cap': [
    '....MMMMMMMM....', '...MMWWWWWWMM...', '..MMWWMMMMWWMM..', '..MMMMMMMMMMMM..',
    '..SSSSSSSSMMMMM.', '...........MMMM.',
  ],
  'headwear:bucket': [
    '....MMMMMMMM....', '...MHHHHHHHHM...', '...MMMMMMMMMM...', '...SSSSSSSSSS...',
    '.MMMMMMMMMMMMMM.', 'SSSSSSSSSSSSSSSS',
  ],
  'headwear:beanie': [
    '......WWWW......', '......WWWW......', '....MHMHMHMH....', '...MHMHMHMHMH...',
    '...MHMHMHMHMH...', '..SSSSSSSSSSSS..', '..SMMSMMMSMMMS..',
  ],
  'headwear:sport_band': [
    '................', '..MMMMMMMMMMMM..', '..WWWWWWWWWWWW..', '..SSSSSSSSSSSS..',
    '................',
  ],
  'headwear:hair_clip': [
    '................', '...MMMMMMMMMM...', '..MHHHHHHHHHHM..', '..MHHWWWWWWWHM..',
    '...SSSSSSSSSS...',
  ],
  'headwear:kunio_band': [
    '..MMMMMMMMMMMM..', '..HHHHHHHHHHHH..', '..SSSSSSSSSSMM..', '............MMS.',
    '.............SS.',
  ],
  'headwear:beret': [
    '.......MM.......', '...MMMMMMMMMM...', '..MHHHHHHHHHHM..', '.MMMMMMMMMMMMMM.',
    '..SSSSSSSSSSSS..',
  ],
  'headwear:headphone': [
    '....MMMMMMMM....', '...MM......MM...', '..MM........MM..', '.AMM........MMA.',
    '.AMM........MMA.', '.ASS........SSA.',
  ],
  'headwear:tomato_crown': [
    '......GGGG......', '.....GMMMMG.....', '....MHHMMMMM....', '....MMMMMMMM....',
    '..SSSSSSSSSSSS..', '..S..........S..',
  ],
  'headwear:grad_cap': [
    '....MMMMMMMM....', '..MMHHHHHHHHMM..', 'MMMMMMMMMMMMMMMM', '..SSSSSSSSSSSS.A',
    '....SSSSSSSS...A', '...............A',
  ],
  'headwear:aero_goggles': [
    '..MMMMMMMMMMMM..', '.MMWWWWMMWWWWMM.', '.MMWAAWMMWAAWMM.', '.MMWWWWMMWWWWMM.',
    '..SSSSSSSSSSSS..',
  ],

  // ---- 上衣 ----
  'top:varsity': [
    '..WWMMWWWWMMWW..', '.WWWMMMMMMMMWWW.', 'WWWM.MMWWMM.MWWW', 'WWWM.MMMMMM.MWWW',
    'WWWM.MMWWMM.MWWW', 'WWWM.MMMMMM.MWWW', 'SSSS.WWWWWW.SSSS', '.....SSSSSS.....',
  ],
  'top:hoodie': [
    '...MMSSSSSSMM...', '..MMMMWWWWMMMM..', '.MMMMMW..WMMMMM.', 'MMMMMMW..WMMMMMM',
    'MMM.MMMMMMMM.MMM', 'MMM.MMSSSSMM.MMM', 'SSS.MMMMMMMM.SSS', '....SSSSSSSS....',
  ],
  'top:cargo_jacket': [
    '...MMWWWWWWMM...', '..MMMMWSSWMMMM..', '.MMMM.MSSM.MMMM.', 'MMMMM.MSSM.MMMMM',
    'MMM.SSMSSMSS.MMM', 'MMM.MMMMMMMM.MMM', 'SSS.SSMSSMSS.SSS', '....SSSSSSSS....',
  ],
  'top:pilot_jacket': [
    '..WWWWWWWWWWWW..', '..WMMMMMMMMMMW..', '.MMMMMMAAAMMMMM.', 'MMMM.MMAAAM.MMMM',
    'MMM..MMAAAM..MMM', 'MMM..MMMMMM..MMM', 'SSS..SSSSSS..SSS',
  ],
  'top:sailor': [
    '..SSMMMMMMMMSS..', '.SSSWWMMMMWWSSS.', '.MM.SSWAAWSS.MM.', 'MMM..MMAAAM..MMM',
    'MMM..MMAAAM..MMM', 'MMM..MMMMMM..MMM', 'SSS..SSSSSS..SSS',
  ],
  'top:track_zip': [
    '....SSSSSSSS....', '..MMMMMMMMMMMM..', '.MMMMMMMMMMMMMM.', 'WWWWWWWWWWWWWWWW',
    'SSSSSSSSSSSSSSSS', 'MMM..MMSSMM..MMM', 'SSS..SSSSSS..SSS',
  ],
  'top:lab_coat': [
    '...MMSSSSSSMM...', '..MMWSMMMMSWMM..', '.MMMWSMWWMSWMMM.', 'MMMM..MLLM..MMMM',
    'MMM...MLLM...MMM', 'MMM...MLLM...MMM', 'MMM...MLLM...MMM', 'SSS...SSSS...SSS',
  ],
  'top:plaid_shirt': [
    '...MMWWWWWWMM...', '..MMMWWWWWWWMM..', '.MWMWMWMWMWMWMM.', 'MMMMWWWWWWWWMMMM',
    'MWM.MWMWMWMW.MWM', 'MMM.WWWWWWWW.MMM', 'SSS.SWMWSWMW.SSS',
  ],
  'top:windbreaker': [
    '..SSSSSSSSSSSS..', '.SSSSSSSSSSSSSS.', 'WWWWWWWWWWWWWWWW', 'MMMM.MMSSMM.MMMM',
    'MMM..MMSSMM..MMM', 'MMM..MMMMMM..MMM', 'SSS..SSSSSS..SSS',
  ],
  'top:denim_jacket': [
    '...MMWWWWWWMM...', '..MMMSWWWWSMMM..', '.MMMASWWWWSAAMM.', 'MMMM.SWWWWS.MMMM',
    'MMM..SWWWWS..MMM', 'MMM..SWWWWS..MMM', 'SSS..SSSSSS..SSS',
  ],
  'top:cable_sweater': [
    '...MMMMMMMMMM...', '..MMHMHMHMHMHM..', '.MMMHMHMHMHMHMM.', 'MMMMHMHMHMHMHMMM',
    'MMM.MHMHMHMH.MMM', 'MMM.MMMMMMMM.MMM', 'SSS.SSSSSSSS.SSS',
  ],
  'top:lilac_knit': [
    '...MMWWWWWWMM...', '..MMMMWWWWMMMM..', '.MMMMMMWWMMMMMM.', 'MMMM.MMWWMM.MMMM',
    'MMM..MMMMMM..MMM', 'MMM..MMWWMM..MMM', 'SSS..WWWWWW..SSS',
  ],
  'top:cardigan': [
    '..WWWWWWWWWWWW..', '.MMMWWWWWWWWMMM.', 'MMMM.MWWWWM.MMMM', 'MMM..MWSSWM..MMM',
    'MMM..MWWWWM..MMM', 'MMM..MWSSWM..MMM', 'SSS..SSSSSS..SSS',
  ],
  'top:sport_vest': [
    '....W......W....', '...WW......WW...', '...WM......MW...', '...WMMMMMMMMW...',
    '...MMMMMMMMMM...', '...MMMMMMMMMM...', '...SSSSSSSSSS...',
  ],
  'top:campus_tee': [
    '...MMWWWWWWMM...', '..MMMMMMMMMMMM..', '.MMMMMHHHHMMMMM.', 'MMMM.MMMMMM.MMMM',
    'SSS..MMWWMM..SSS', '.....MMMMMM.....', '.....SSSSSS.....',
  ],
  'top:study_hoodie': [
    '...MMAAAAAMMM...', '..MMMMAAAAMMMM..', '.MMMMMAAAAAMMMM.', 'MMMM.MMAAAM.MMMM',
    'MMM..MMSSMM..MMM', 'MMM..MMMMMM..MMM', 'SSS..AAAAAA..SSS',
  ],
  'top:aero_flight_suit': [
    '..WWWWWWWWWWWW..', '.MMMMMMMMMMMMMM.', 'MMMM.MMAAAM.MMMM', 'MMM..MMWWMM..MMM',
    'MMM..MMAAAM..MMM', 'SSS..AAAAAA..SSS',
  ],

  // ---- 下装 ----
  'bottom:straight_pants': [
    '...SSSSSSSSSS...', '...MMMAAMMMMM...', '...MMMMMMMMMM...', '...MMMM..MMMM...',
    '...MMMM..MMMM...', '...MMMM..MMMM...', '...MMMM..MMMM...', '...SSSS..SSSS...',
  ],
  'bottom:cargo_pants': [
    '...SSSSSSSSSS...', '...MMMMMMMMMM...', '..SMMMM..MMMMS..', '..SMMMM..MMMMS..',
    '...MMMM..MMMM...', '...MMMM..MMMM...', '...SSSS..SSSS...',
  ],
  'bottom:jeans': [
    '...SSSSSSSSSS...', '...MMMAAMMMMM...', '...MHMH..MHMH...', '...HMHM..HMHM...',
    '...MHMH..MHMH...', '...HMHM..HMHM...', '...SSSS..SSSS...',
  ],
  'bottom:sport_shorts': [
    '...WWWWWWWWWW...', '...MMMMMMMMMM...', '..WMMMM..MMMMW..', '..WMMMM..MMMMW..',
    '..WSSSS..SSSSW..',
  ],
  'bottom:pleated_skirt': [
    '...SSSSSSSSSS...', '..SMHSMHSMHSMH..', '..SMHSMHSMHSMH..', '.SMHSMHSMHSMHSM.',
    '.SMHSMHSMHSMHSM.', '.SSSSSSSSSSSSSS.',
  ],
  'bottom:sailor_skirt': [
    '...SSSSSSSSSS...', '..SMHSMHSMHSMH..', '..SMHSMHSMHSMH..', '.SMHSMHSMHSMHSM.',
    '.WWWWWWWWWWWWWW.', '.SSSSSSSSSSSSSS.',
  ],
  'bottom:plaid_skirt': [
    '...SSSSSSSSSS...', '..SMWSMWSMWSMW..', '..AWWAWWAWWAWW..', '.SMWSMWSMWSMWSM.',
    '.AWWAWWAWWAWWAW.', '.SSSSSSSSSSSSSS.',
  ],

  // ---- 鞋履 ----
  'shoes:sneakers': [
    '....MMMMMM......', '....MMWWMM......', '...MMMWWMMMM....', '..MMMMWWMMMMWW..',
    '..MMMMMMMMMWWW..', '..WWWWWWWWWWWW..', '..SSSSSSSSSSSS..',
  ],
  'shoes:canvas_shoes': [
    '....MMMMMM......', '....MMWWMM......', '...MMMWWMMMM....', '..MMMMWWMMMWWW..',
    '..WWWWWWWWWWWW..', '..SSSSSSSSSSSS..',
  ],
  'shoes:loafer': [
    '....MMMMMM......', '...MMMMMMMM.....', '..MMMMAAAMMMM...', '..MMMMMMMMMMMM..',
    '..SSSSSSSSSSSS..',
  ],
  'shoes:sport_runner': [
    '....MMMMMM......', '...MMWWWWMMM....', '..MMMWWWWMMMMM..', '..MMMMMMMMMMWW..',
    '.WWWWWWWWWWWWWW.', '.SSSSSSSSSSSSSS.',
  ],
  'shoes:boots': [
    '....MMMMMM......', '....MMWWMM......', '....MMMMMM......', '...MMMWWMMMM....',
    '..MMMMMMMMMMMM..', '..SSSSSSSSSSSS..', '..SSSSSSSSSSSS..',
  ],
  'shoes:aero_boots': [
    '....MMMMMM......', '....MMAAAM......', '...MMMWWWMMM....', '..MMMMWWMMMMAA..',
    '..WWWWWWWWWWWW..', '..SSSSSSSSSSSS..',
  ],

  // ---- 眼饰 ----
  'face:none': [
    '................', '.....SSSSSS.....', '....S......S....', '...S..S.....S...',
    '...S...S....S...', '...S....S...S...', '....S......S....', '.....SSSSSS.....',
  ],
  'face:glasses_square': [
    '.MMMMMM..MMMMMM.', '.M....M..M....M.', '.M....MMMM....M.', '.M....M..M....M.',
    '.MMMMMM..MMMMMM.',
  ],
  'face:glasses_round': [
    '..MMMM....MMMM..', '.M....M..M....M.', '.M....MMMM....M.', '.M....M..M....M.',
    '..MMMM....MMMM..',
  ],
  'face:sunglasses': [
    '.MMMMMMMMMMMMMM.', '.MWSSSMMMWSSSMM.', '.MSSWSMMMSSWSMM.', '..SSSS....SSSS..',
  ],
  'face:cheek_bandaid': [
    '................', '..MMMMMMMMMMMM..', '..MHHW.WW.WHHM..', '..MHHWWWWWWWHM..',
    '..SSSSSSSSSSSS..',
  ],
  'face:star_glasses': [
    '...AA......AA...', '.AAAAAA..AAAAAA.', '..AAAAAMMMAAAA..', '.AA..AA..AA..AA.',
  ],

  // ---- 颈饰 ----
  'neck:none': [
    '................', '.....SSSSSS.....', '....S......S....', '...S..S.....S...',
    '...S...S....S...', '...S....S...S...', '....S......S....', '.....SSSSSS.....',
  ],
  'neck:scarf': [
    '..MHMHMHMHMHMH..', '..SSSSSSSSSSSS..', '.........MHMH...', '.........MHMH...',
    '.........MHMH...', '.........W.W....',
  ],
  'neck:bow_tie': [
    '..MM........MM..', '..MMMM....MMMM..', '..MMMMAAAAMMMM..', '..MMMM....MMMM..',
    '..SS........SS..',
  ],
  'neck:campus_lanyard': [
    '....M......M....', '.....M....M.....', '......M..M......', '.......MM.......',
    '.....WWWWWW.....', '.....WMMMMW.....', '.....WWWWWW.....',
  ],
  'neck:anniversary_scarf': [
    '..MMAAAMMAAAMM..', '..SSSSSSSSSSSS..', '.........MMAA...', '.........AAMM...',
    '.........MMAA...', '.........A.A....',
  ],

  // ---- 背包 ----
  'back:none': [
    '................', '.....SSSSSS.....', '....S......S....', '...S..S.....S...',
    '...S...S....S...', '...S....S...S...', '....S......S....', '.....SSSSSS.....',
  ],
  'back:backpack': [
    '.....MMMMMM.....', '...MMMMMMMMMM...', '..MMWWWWWWWWMM..', '..MMMMMMMMMMMM..',
    '..MMHHHHHHHHMM..', '..MMHWWWWWWHMM..', '..MMHHHHHHHHMM..', '..SSSSSSSSSSSS..',
  ],
  'back:messenger': [
    '....S...........', '.....S..........', '......S.........', '...MMMMMMMMMM...',
    '..MHHHHHHHHHHM..', '..MMMMAAAAAMMM..', '..MMMMMMMMMMMM..', '..SSSSSSSSSSSS..',
  ],
  'back:drawstring': [
    '....W......W....', '...WMMMMMMMMW...', '..WMMMMMMMMMMW..', '..WMMWWWWWWMMW..',
    '..WMMMMMMMMMMW..', '..SSSSSSSSSSSS..',
  ],
  'back:study_wings': [
    '.WWW........WWW.', 'WWWWW......WWWWW', '.WWWWW.AA.WWWWW.', '..WWWWWWWWWWWW..',
    '...WWW....WWW...', '....W......W....',
  ],
  'back:jetpack': [
    '...MMM....MMM...', '..MHHHM..MHHHM..', '..MMMMMWWMMMMM..', '..MMMMMMMMMMMM..',
    '..SSSS....SSSS..', '...AA......AA...', '...AA......AA...',
  ],
};

export function renderWardrobeItemSvg(slot, itemId, colorHex) {
  const meta = getWardrobeItem(slot, itemId);
  const base = normHex(colorHex, meta?.defaultColor || '#5c8ab8') || '#5c8ab8';
  const hi = shadeColor(base, 1.24);
  const sh = shadeColor(base, 0.68);
  const isNone = itemId === 'none';
  const pal = {
    M: isNone ? '#6c7c8c' : base,
    H: isNone ? '#8ca0b4' : hi,
    S: isNone ? '#5c7286' : sh,
    W: '#f4f7fb',
    A: '#f2c852',
    G: '#58b468',
    L: '#2d68c4',
  };
  const art = ITEM_PIXEL_ART[`${slot}:${itemId}`] || ITEM_PIXEL_ART['headwear:none'];
  const rows = art.length;
  const cols = art[0]?.length || 16;
  const oy = Math.floor((16 - rows) / 2);
  const ox = Math.floor((16 - cols) / 2);

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', 'wd-item-svg');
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
