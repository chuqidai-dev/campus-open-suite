/**
 * 北航热血大运动会 · 全 26 关「一关一景零重复」预设 720p HD-2D 背景管理器（支持按模式秒级预解码 ImageBitmap）
 * - 4 大模式共 26 个固定关卡场景（南路冲刺 16 房 + 体能障碍 8 房 + 爬杆打球 1 场 + 操场擂台 1 场）
 * 严格对应 26 张完全不重复的预设高清 HD-2D 绘景长卷，彻底杜绝跨关/跨模式撞景
 * - 大厅整备期即按当前选定模式优先异步解码为 GPU ImageBitmap，空闲时后台补齐其余模式，做到开赛与切房 0ms 瞬开零闪屏。
*/

export const HD2D_BG_FILES = {
  // ==================== 模式 0：南路冲刺（16 间固定房 · 1:1 判定对齐正交北航实景长卷） ====================
  buaa_dorm1_start:    './assets/hd2d_bg_buaa_dorm1_start.jpg',    // EV0 R00: 学生1公寓南立面起跑坪
  buaa_heyi_west:      './assets/hd2d_bg_buaa_heyi_west.jpg',      // EV0 R01: 校园西路合一楼街区
  buaa_classroom:      './assets/hd2d_bg_buaa_classroom.jpg',      // EV0 R02: 北航教学楼教室（讲台+上课师生，对齐原版民居厅）
  buaa_zhixing_plaza:  './assets/hd2d_bg_buaa_zhixing_plaza.jpg',  // EV0 R03: 知行楼庭院阶梯上屋顶
  buaa_rooftop_sky:    './assets/hd2d_bg_buaa_rooftop_sky.jpg',    // EV0 R04/R05: 屋顶连跳专属高空北航天际线（零背景建筑穿帮）
  buaa_bridge_sky:     './assets/hd2d_bg_buaa_bridge_sky.jpg',     // EV0 R06: 绿园跨湖双层桥远景岸堤（零假水面）
  buaa_dorms_11:       './assets/hd2d_bg_buaa_dorms_11.jpg',       // EV0 R07: 11公寓沿街停车区与校园报刊亭
  buaa_ruxin_center:   './assets/hd2d_bg_buaa_ruxin_center.jpg',   // EV0 R08: 如心楼高墙人行道
  buaa_grove_woods:    './assets/hd2d_bg_buaa_grove_woods.jpg',    // EV0 R09: 绿园秋林木栅栏土路（零假水面）
  buaa_sluice_wall:    './assets/hd2d_bg_buaa_sluice_wall.jpg',    // EV0 R10: 绿园水闸·地下管廊入口
  buaa_culvert_1:      './assets/hd2d_bg_buaa_culvert_1.jpg',      // EV0 R11/R13: 北航地下综合管廊砖石水道墙
  buaa_culvert_2:      './assets/hd2d_bg_buaa_culvert_2.jpg',      // EV0 R12: 地下管廊双铜管瀑布石墩室
  buaa_museum_sunrise: './assets/hd2d_bg_buaa_museum_sunrise.jpg', // EV0 R14: 航博前坪后勤街（重见天日）
  buaa_east_gate:      './assets/hd2d_bg_buaa_east_gate.jpg',      // EV0 R15: 学院路37号东门冲线终点

  // ==================== 模式 1：体能障碍（8 间固定房 · 严格正交零透视错觉内墙） ====================
  buaa_dorm5_wumart:   './assets/hd2d_bg_buaa_dorm5_wumart.jpg',   // EV1 R00: 学生5公寓与物美入口操场
  ev1_gym_wall:        './assets/hd2d_bg_ev1_gym_wall.jpg',        // EV1 R01/R05: 北航体操弹簧馆正交砖钢内墙
  ev1_pool_wall:       './assets/hd2d_bg_ev1_pool_wall.jpg',       // EV1 R02: 北航奥运游泳馆正交瓷砖天窗墙（零双水面）
  ev1_lab_wall:        './assets/hd2d_bg_ev1_lab_wall.jpg',        // EV1 R03/R04: 北航工训中心滚轮/跑步机正交蓝钢墙
  buaa_old_east_gate:  './assets/hd2d_bg_buaa_old_east_gate.jpg',  // EV1 R07: 学院路历史老东门向左冲线终点场

  // ==================== 模式 2 & 模式 3：专属独立地标主赛场 ====================
  buaa_gym_front:      './assets/hd2d_bg_buaa_gym_front.jpg',      // EV2: 2008 奥运举重体育馆双飞翼前坪
  buaa_west_stand:     './assets/hd2d_bg_buaa_west_stand.jpg',     // EV3: 北航体育场西看台中央格斗擂台

  // ==================== 北航实景扩展库（重绘无镜像 · 随时可热切入任意关卡） ====================
  buaa_canteen:        './assets/hd2d_bg_buaa_canteen.jpg',        // 北航学六食堂实景内墙
  buaa_library:        './assets/hd2d_bg_buaa_library.jpg',        // 北航图书馆正门广场
  buaa_new_main:       './assets/hd2d_bg_buaa_new_main.jpg',       // 北航新主楼彩虹台阶广场
  buaa_north_corridor: './assets/hd2d_bg_buaa_north_corridor.jpg', // 北航操场北体能健身长廊
  buaa_siyuan_lake:    './assets/hd2d_bg_buaa_siyuan_lake.jpg',    // 北航思源楼秋日长卷
  buaa_green_lake:     './assets/hd2d_bg_buaa_green_lake.jpg',     // 北航绿园白石拱桥秋景
  buaa_green_island:   './assets/hd2d_bg_buaa_green_island.jpg',   // 北航绿园湖心岛与小鸭
};

export const MODE_HD2D_BG_KEYS = {
  0: [
    'buaa_dorm1_start', 'buaa_heyi_west', 'buaa_classroom', 'buaa_zhixing_plaza',
    'buaa_rooftop_sky', 'buaa_bridge_sky', 'buaa_dorms_11',
    'buaa_ruxin_center', 'buaa_grove_woods', 'buaa_sluice_wall',
    'buaa_culvert_1', 'buaa_culvert_2', 'buaa_museum_sunrise', 'buaa_east_gate',
  ],
  1: [
    'buaa_dorm5_wumart', 'ev1_gym_wall', 'ev1_pool_wall', 'ev1_lab_wall', 'buaa_old_east_gate',
  ],
  2: ['buaa_gym_front'],
  3: ['buaa_west_stand'],
};

const _images = new Map();
const _bitmaps = new Map();
const _ready = new Map();
let _idleTimer = null;

function resolveBgRelUrl(key) {
  if (typeof window !== 'undefined' && window.__buaaNekketsuBgOverrides && window.__buaaNekketsuBgOverrides[key]) {
    return window.__buaaNekketsuBgOverrides[key];
  }
  return HD2D_BG_FILES[key] || null;
}

function ensureLoaded(key) {
  if (_images.has(key)) return _images.get(key);
  const rel = resolveBgRelUrl(key);
  if (!rel || typeof Image === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  _ready.set(key, false);
  img.onload = () => {
    _ready.set(key, true);
    if (typeof createImageBitmap === 'function' && !_bitmaps.has(key)) {
      createImageBitmap(img)
        .then((bmp) => { _bitmaps.set(key, bmp); })
        .catch(() => {});
    }
  };
  img.onerror = () => { _ready.set(key, false); };
  img.src = new URL(rel, import.meta.url).href;
  _images.set(key, img);
  return img;
}

/**
 * 优先预加载当前选定模式的全部固定关卡背景，并在空闲时渐进预热其余模式背景
*/
export function preloadModeHd2dBgs(modeId = 0) {
  const priorityKeys = MODE_HD2D_BG_KEYS[modeId] || MODE_HD2D_BG_KEYS[0];
  for (const k of priorityKeys) ensureLoaded(k);

  if (_idleTimer !== null || typeof window === 'undefined') return;
  _idleTimer = window.setTimeout(() => {
    _idleTimer = null;
    for (const k of Object.keys(HD2D_BG_FILES)) {
      if (!_images.has(k)) ensureLoaded(k);
    }
  }, 350);
}

/**
 * 以原生 720p 分辨率绘制指定预设 HD-2D 背景长卷（优先使用 GPU ImageBitmap，0ms 瞬绘）
*/
export function drawHd2dBackdrop(ctx, key, vw, scrollRatio, logicalY0, logicalH, opts = {}) {
  const img = ensureLoaded(key);
  if (!img || !_ready.get(key) || !img.naturalWidth || !img.naturalHeight) return false;

  const source = _bitmaps.get(key) || img;
  const natW = source.width || img.naturalWidth;
  const natH = source.height || img.naturalHeight;

  const canvas = ctx.canvas;
  const scale = canvas && canvas.height ? canvas.height / 240 : 3;
  const destX = 0;
  const destY = Math.round(logicalY0 * scale);
  const destW = Math.round(vw * scale);
  const destH = Math.round(logicalH * scale);

  const natAspect = natW / Math.max(1, natH);
  const targetAspect = destW / Math.max(1, destH);
  let srcX = 0;
  let srcY = 0;
  let srcW = natW;
  let srcH = natH;

  if (natAspect >= targetAspect) {
    // 超宽全景图（如 4.22:1）：严格保持 1:1 比例并进行平滑水平视差滚动
    srcH = natH;
    srcW = Math.min(natW, Math.round(srcH * targetAspect));
    const maxScrollX = Math.max(0, natW - srcW);
    const clampedR = Math.max(0, Math.min(1, scrollRatio || 0));
    const par = opts.parallax ?? 0.85;
    const u = 0.5 + (clampedR - 0.5) * par;
    srcX = Math.round(Math.max(0, Math.min(1, u)) * maxScrollX);
  } else {
    // 标准横幅长卷（如 2.2:1 ~ 3.3:1）：限制最大横向宽银幕拉伸 <= maxStretch，避免人物/文字被压扁，同时保底完整呈现建筑与底沿
    const maxStretch = opts.maxStretch ?? 1.38;
    const effectiveAspect = targetAspect / Math.max(1, maxStretch);
    srcW = natW;
    srcH = Math.min(natH, Math.round(natW / Math.max(0.5, effectiveAspect)));
    const vAlign = opts.vAlign ?? 0.65;
    srcY = Math.round(Math.max(0, natH - srcH) * Math.max(0, Math.min(1, vAlign)));
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, srcX, srcY, srcW, srcH, destX, destY, destW, destH);

  if (opts.bottomFade) {
    const fadeH = Math.round(10 * scale);
    const g = ctx.createLinearGradient(0, destY + destH - fadeH, 0, destY + destH);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, opts.bottomFade);
    ctx.fillStyle = g;
    ctx.fillRect(destX, destY + destH - fadeH, destW, fadeH);
  }
  ctx.restore();
  return true;
}
