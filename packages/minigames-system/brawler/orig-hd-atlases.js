/**
 * 原版热血进行曲 (nekketsu_march.nes) 前景全素材 16-bit 高清真像素图集加载与精准贴图器
 * 包含 5 套经实机提取、无损还原与像素对齐验收的 2× 真像素图集：
 * - cheerleaders: 原版赛道啦啦队 3 款 + 白衣戴帽墨镜裁判 + EV3 后窗 4 位女经理啦啦队
 * - weapons: 原版全部 7 类武器/道具（木棍/铁管/哑铃/炸弹待机&红闪/体力药水/圆石/大轮胎）
 * - ev2Pink: 模式 2 彩球/粉白双爬杆/顶灯箱 + 模式 1「入 口」霓虹牌 + 模式 3 蓝窗金栏/洋红擂台面与匾额
 * - ev01Obs: 模式 0/1 万国彩旗绿篱/黑边金沙坑/红筒瓦屋顶/银滚筒红黑传送带/木栅跨栏/蓝石水渠
 * - ev3Green: 模式 3 透空绿菱形铁丝网/绿螺旋钢柱腿 + 模式 1 白钢梯/警戒弹簧机关 + 模式 0「大運動會!!」招牌/青绿瓦顶
*/

const ATLAS_FILES = {
  cheerleaders: './assets/orig_hd_cheerleaders_2x.png',
  weapons:      './assets/orig_hd_weapons_2x.png',
  ev2Pink:      './assets/orig_hd_ev2_pink_props_2x.png',
  ev01Obs:      './assets/orig_hd_ev01_obstacles_2x.png',
  ev3Green:     './assets/orig_hd_ev3_green_props_2x.png',
  finishSign:   './assets/orig_hd_finish_sign_2x.png',
  vehicles:     './assets/orig_hd_campus_vehicles_2x.png',
  tents:        './assets/orig_hd_campus_tents_2x.png',
};

// 严格对应 restore_orig_hd_atlases.mjs 实测输出的紧裁像素坐标（零溢边、零裁切）
export const ORIG_HD_CELLS = {
  cheerleaders: {
    cheer_girl_long:   { sx: 14,  sy: 19,  sw: 35, sh: 57 },
    cheer_arms_up:     { sx: 76,  sy: 20,  sw: 40, sh: 56 },
    cheer_cowlick:     { sx: 144, sy: 15,  sw: 33, sh: 61 },
    referee_white_cap: { sx: 208, sy: 3,   sw: 34, sh: 73 },
    window_girl_short: { sx: 15,  sy: 101, sw: 32, sh: 36 },
    window_girl_long:  { sx: 79,  sy: 101, sw: 32, sh: 36 },
    window_girl_side:  { sx: 143, sy: 101, sw: 36, sh: 36 },
    window_girl_braid: { sx: 208, sy: 101, sw: 34, sh: 36 },
  },
  weapons: {
    stick:      { sx: 8,   sy: 15,  sw: 50, sh: 50 },
    club:       { sx: 71,  sy: 15,  sw: 50, sh: 50 },
    dumbbell:   { sx: 131, sy: 24,  sw: 60, sh: 32 },
    bomb_idle:  { sx: 205, sy: 15,  sw: 39, sh: 48 },
    bomb_flash: { sx: 11,  sy: 92,  sw: 48, sh: 52 },
    potion:     { sx: 84,  sy: 93,  sw: 25, sh: 51 },
    rock:       { sx: 145, sy: 107, sw: 30, sh: 28 },
    tire:       { sx: 201, sy: 93,  sw: 47, sh: 55 },
  },
  ev2Pink: {
    kusudama_ball:       { sx: 11,  sy: 16,  sw: 73, sh: 56 },
    // 单独裁出圆球体与顶梁，便于精确挂杆和裂半动画
    kusudama_orb:        { sx: 22,  sy: 25,  sw: 50, sh: 47 },
    twin_climbing_poles: { sx: 118, sy: 4,   sw: 60, sh: 88 },
    single_pole:         { sx: 118, sy: 4,   sw: 18, sh: 88 },
    overhead_spotlight:  { sx: 200, sy: 10,  sw: 81, sh: 68 },
    entrance_arch_sign:  { sx: 4,   sy: 113, sw: 87, sh: 62 },
    ev3_window_gold_rail:{ sx: 101, sy: 103, sw: 86, sh: 82 },
    ev3_pink_ring_fascia:{ sx: 197, sy: 103, sw: 87, sh: 82 },
    // 细分擂台面 (上) 与擂台前沿匾额条 (下) 便于宽屏无缝延展
    ev3_pink_mat:        { sx: 197, sy: 103, sw: 87, sh: 50 },
    ev3_pink_front_trim: { sx: 197, sy: 153, sw: 87, sh: 32 },
  },
  ev01Obs: {
    bunting_hedge:   { sx: 4,   sy: 14,  sw: 88, sh: 68 },
    bunting_only:    { sx: 4,   sy: 14,  sw: 88, sh: 36 },
    hedge_only:      { sx: 4,   sy: 50,  sw: 88, sh: 32 },
    sand_pit:        { sx: 100, sy: 14,  sw: 88, sh: 72 },
    red_barrel_roof: { sx: 196, sy: 6,   sw: 88, sh: 84 },
    conveyor_belt:   { sx: 4,   sy: 102, sw: 88, sh: 84 },
    conveyor_roller: { sx: 4,   sy: 102, sw: 88, sh: 38 },
    conveyor_tread:  { sx: 4,   sy: 144, sw: 88, sh: 42 },
    wood_hurdle:     { sx: 114, sy: 102, sw: 60, sh: 84 },
    water_channel:   { sx: 196, sy: 102, sw: 88, sh: 84 },
  },
  ev3Green: {
    ev3_green_chainlink:       { sx: 35,  sy: 11,  sw: 36, sh: 76 },
    ev3_green_spiral_leg:      { sx: 126, sy: 14,  sw: 26, sh: 64 },
    ev1_steel_ladder:          { sx: 196, sy: 4,   sw: 88, sh: 88 },
    ev1_ladder_only:           { sx: 242, sy: 4,   sw: 30, sh: 88 },
    ev0_sports_banner:         { sx: 4,   sy: 100, sw: 88, sh: 88 },
    ev1_caution_spring_hazard: { sx: 100, sy: 102, sw: 88, sh: 84 },
    ev1_caution_grate:         { sx: 100, sy: 102, sw: 88, sh: 38 },
    ev1_arrow_block:           { sx: 100, sy: 142, sw: 88, sh: 44 },
    ev0_green_barrel_roof:     { sx: 196, sy: 102, sw: 74, sh: 84 },
  },
  finishSign: {
    finish_arch_sign: { sx: 0, sy: 0, sw: 87, sh: 62 },
  },
  vehicles: {
    bus_blue:    { sx: 4,   sy: 4,   sw: 214, sh: 111 },
    van_red:     { sx: 4,   sy: 119, sw: 180, sh: 111 },
    compact_car: { sx: 188, sy: 119, sw: 146, sh: 108 },
  },
  tents: {
    small_blue_front: { sx: 4,   sy: 4,   sw: 124, sh: 104 },
    small_blue_back:  { sx: 4,   sy: 134, sw: 124, sh: 104 },
    med_red_front:    { sx: 132, sy: 4,   sw: 184, sh: 121 },
    med_red_back:     { sx: 132, sy: 134, sw: 184, sh: 121 },
    large_blue_front: { sx: 320, sy: 4,   sw: 228, sh: 126 },
    large_blue_back:  { sx: 320, sy: 134, sw: 228, sh: 126 },
  },
};

const _state = {};

function ensureLoaded() {
  if (typeof Image === 'undefined') return;
  for (const [key, relPath] of Object.entries(ATLAS_FILES)) {
    if (_state[key]) continue;
    const entry = { img: new Image(), ready: false, failed: false };
    entry.img.onload = () => {
      if (entry.img.naturalWidth > 0) entry.ready = true;
    };
    entry.img.onerror = () => {
      entry.failed = true;
    };
    try {
      entry.img.src = new URL(relPath, import.meta.url).href;
    } catch {
      entry.img.src = relPath;
    }
    _state[key] = entry;
  }
}

ensureLoaded();

export function getOrigHdAtlas(key) {
  ensureLoaded();
  const st = _state[key];
  return st && st.ready ? st.img : null;
}

/**
 * 精准绘制单个原版高清图集单元格（自动保持 imageSmoothingEnabled = false 锐利像素）
*/
export function drawOrigHdCell(ctx, atlasKey, cellKey, dx, dy, dw, dh, flipX = false) {
  const img = getOrigHdAtlas(atlasKey);
  const cell = ORIG_HD_CELLS[atlasKey]?.[cellKey];
  if (!img || !cell) return false;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const rx = Math.round(dx);
  const ry = Math.round(dy);
  const rw = Math.max(1, Math.round(dw));
  const rh = Math.max(1, Math.round(dh));
  if (flipX) {
    ctx.translate(rx + rw, ry);
    ctx.scale(-1, 1);
    ctx.drawImage(img, cell.sx, cell.sy, cell.sw, cell.sh, 0, 0, rw, rh);
  } else {
    ctx.drawImage(img, cell.sx, cell.sy, cell.sw, cell.sh, rx, ry, rw, rh);
  }
  ctx.restore();
  return true;
}

/**
 * 横向无缝平铺绘制原版高清图块（适合屋顶/绿篱/彩旗/传送带/水渠/擂台面）
*/
export function tileOrigHdHorizontal(ctx, atlasKey, cellKey, x, y, totalW, h, tileW, scrollOffset = 0) {
  const img = getOrigHdAtlas(atlasKey);
  const cell = ORIG_HD_CELLS[atlasKey]?.[cellKey];
  if (!img || !cell || totalW <= 0 || h <= 0) return false;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.beginPath();
  ctx.rect(Math.round(x), Math.round(y), Math.round(totalW), Math.round(h));
  ctx.clip();
  const tw = Math.max(4, Math.round(tileW));
  const shift = ((Math.round(scrollOffset) % tw) + tw) % tw;
  const startX = Math.round(x) - shift;
  const endX = Math.round(x + totalW);
  const ry = Math.round(y);
  const rh = Math.round(h);
  for (let px = startX; px < endX; px += tw) {
    ctx.drawImage(img, cell.sx, cell.sy, cell.sw, cell.sh, px, ry, tw, rh);
  }
  ctx.restore();
  return true;
}
