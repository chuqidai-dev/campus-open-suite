/**
 * 北航热血大运动会 · 2D 校园实景像素渲染器 & 热血 2D 角色系统
 * - 纯 2D Canvas 宽屏像素渲染（LOGICAL_H = 240, SCALE = 3, viewW ∈ [320, 560], imageSmoothingEnabled = false）
 * - 4 大北航学院路实景像素化背景：
 * 0. 绿园学院路越野赛（老东门石碑 → 老主楼 & 北航校车 → 绿园大雪松银杏 → 镜湖游泳拱桥 → 图书馆 → 体育馆终点）
 * 1. 体能走廊障碍赛（操场北红砖体能走廊 + 单双杠肋木 + 远景学生11公寓穿楼门洞 + 弹簧/跑步机/铁桩/沙坑）
 * 2. 体育馆爬杆打球（北航 2008 奥运举重体育馆双飞翼正面 + 奥运丝带火炬雕塑 + 双爬杆 240HP 航模彩球）
 * 3. 操场中央格斗擂台（北航 400m 标准红蓝操场 + 西看台白色巨幅大膜棚 + 动态欢呼观众席 + 蓝金高台擂台）
*/
import { SPECIAL_SKILLS, TEAM_STYLES, isSpecialAllowedInEvent } from './buaa-pvp-config.js';
import { SPECIAL_CHARGE_FRAMES, evaluateSpecialCondition } from './buaa-combat.js';
import { getActiveRoom } from './buaa-events.js';
import { drawNekketsuFighter } from './nekketsu-sprite-rig.js';
import { HD2DVfxEngine } from './hd2d-vfx-engine.js';
import { drawOrigHdCell, tileOrigHdHorizontal, getOrigHdAtlas, ORIG_HD_CELLS } from './orig-hd-atlases.js';
import { isMobileTouchUI } from '../../art-engine/src/campus-keybinds.js';
import { drawRoomBackdrop2D, drawRoomExtraObstacle } from './buaa-room-themes-2d.js';
import { drawHd2dBackdrop } from './buaa-hd2d-bgs.js';
import {
  drawHd2dWater,
  drawHd2dSkybridgeGap,
  drawHd2dGymPlazaGround,
  drawHd2dStadiumFieldGround,
  drawHd2dAtmosphereLighting,
  drawHd2dSoftShadow,
} from './buaa-hd2d-env.js';

export const LOGICAL_H = 240;
export const RENDER_SCALE = 3; // 720p 经典 3× 整数像素缓冲（热血三国 & 热血原版 1:1 锐利颗粒）
export const MIN_VIEW_W = 320;
export const MAX_VIEW_W = 560;
const BASE_HUD_H = 20;
const BOTTOM_HUD_H = 38;
const HEITI_FONT = '"Microsoft YaHei", "SimHei", "PingFang SC", "Heiti SC", sans-serif';
const UI_FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Heiti SC", sans-serif';

function nkRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function shadeHex(hex, factor) {
  const clean = String(hex || '#2d68c4').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const r = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

// 导出大厅预览小画布函数（支持透明房间展台模式 opts.transparent 与校园风景底卡模式）
export function drawBuaaPortrait2D(canvas, outfit, mode, frame = 0, classicCharId = 0, tkCharId = 0, hdCharId = 0, opts = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // 逻辑网格 48×56，配合 96×112 缓冲即严格 2× 整数像素，零混像素
  const lw = 48;
  const lh = 56;
  const unitScale = Math.max(1, Math.round(w / lw));
  ctx.save();
  ctx.scale(unitScale, unitScale);

  const cx = Math.floor(lw * 0.5);
  const cy = opts.transparent ? 51 : 50;

  if (!opts.transparent) {
    // 暖色北航校园像素背景（蓝天+微云+老主楼+绿篱+明黄路缘石+沥青路面）
    ctx.fillStyle = '#7bbef0';
    ctx.fillRect(0, 0, lw, 16);
    ctx.fillStyle = '#a8d8f8';
    ctx.fillRect(0, 16, lw, 10);
    ctx.fillStyle = '#d4eeff';
    ctx.fillRect(0, 26, lw, 11);
    ctx.fillStyle = '#f8fcff';
    ctx.fillRect(5, 5, 11, 2); ctx.fillRect(7, 4, 6, 1);
    ctx.fillRect(32, 8, 10, 2); ctx.fillRect(34, 7, 5, 1);

    ctx.fillStyle = '#dfd6c2';
    ctx.fillRect(5, 22, lw - 10, 15);
    ctx.fillStyle = '#5a636e';
    ctx.fillRect(3, 19, lw - 6, 4);
    ctx.fillStyle = '#707b88';
    ctx.fillRect(5, 18, lw - 10, 1);
    ctx.fillStyle = '#b44332';
    ctx.fillRect(16, 24, 16, 2);
    ctx.fillStyle = '#6c7c8c';
    for (let wx = 8; wx <= 36; wx += 6) {
      ctx.fillRect(wx, 28, 3, 3);
      ctx.fillRect(wx, 33, 3, 2);
    }

    ctx.fillStyle = '#3c7a46';
    ctx.fillRect(0, 36, lw, 4);
    ctx.fillStyle = '#569c56';
    ctx.fillRect(0, 36, lw, 1);
    ctx.fillStyle = '#efb918';
    ctx.fillRect(0, 40, lw, 2);
    ctx.fillStyle = '#686e76';
    ctx.fillRect(0, 42, lw, lh - 42);
    ctx.fillStyle = '#f2bc1b';
    ctx.fillRect(5, 49, 11, 1);
    ctx.fillRect(23, 49, 11, 1);
    ctx.fillRect(41, 49, 7, 1);
  }

  // 角色脚底柔和像素投影
  ctx.fillStyle = opts.transparent ? 'rgba(6, 16, 24, 0.48)' : 'rgba(28, 22, 16, 0.30)';
  ctx.fillRect(cx - 8, cy - 1, 16, 2);
  ctx.fillRect(cx - 6, cy - 2, 12, 4);

  const cycle = Math.floor(frame / 48) % 6;
  const demoState = opts.calmIdle
    ? (cycle === 3 ? 'victory' : 'idle')
    : (cycle === 0 ? 'idle' : cycle === 1 ? 'walk' : cycle === 2 ? 'dash' : cycle === 3 ? 'punch' : cycle === 4 ? 'kick' : 'victory');
  const dummyFighter = {
    teamId: opts.teamId ?? 0,
    facing: opts.facing ?? 1,
    state: demoState,
    stateTimer: (!opts.calmIdle && (cycle === 3 || cycle === 4)) ? 6 : 0,
    animTimer: frame,
    pvpSkillId: 'dragon_feet',
    outfit,
    skinMode: 'buaa_hd',
    hdCharId: Number(hdCharId) || 0,
    invulnTimer: 0,
    superArmorTimer: 0,
    speedBuffTimer: 0,
    afterimageTimer: 0,
    shudderTimer: 0,
    landSquashTimer: 0,
  };

  drawNekketsuFighter(ctx, dummyFighter, cx, cy, frame, { preview: true });
  ctx.restore();
}

// ======================================================
// 2. 四大北航学院路实景 2D 像素化舞台绘制（远景 1:1 实景街景长卷 + 前景拉近 2D 跑道/赛场）
// ======================================================
const BACKDROP_H = 120; // 远景实景街景带高度（y: 20 .. 140，原版顶栏收窄后天空与地标更舒展）

function drawBakedBackdrop() {
  return false;
}

function drawBeijingSkyAndSkyline(ctx, vw, camX, frame) {
  ctx.fillStyle = '#5fa8e6';
  ctx.fillRect(0, BASE_HUD_H, vw, 30);
  ctx.fillStyle = '#7ec0f2';
  ctx.fillRect(0, BASE_HUD_H + 30, vw, 30);
  ctx.fillStyle = '#a4d6fa';
  ctx.fillRect(0, BASE_HUD_H + 60, vw, 30);
  ctx.fillStyle = '#cde8fc';
  ctx.fillRect(0, BASE_HUD_H + 90, vw, 30);
  const cloudShift = (camX * 0.12 + frame * 0.08) % 240;
  ctx.fillStyle = '#ffffff';
  for (let i = -1; i < Math.ceil(vw / 120) + 2; i++) {
    const cx = Math.round(i * 120 - (cloudShift % 120));
    const cy = BASE_HUD_H + 16 + (Math.abs(i) % 3) * 12;
    ctx.fillRect(cx, cy, 28, 6);
    ctx.fillRect(cx + 6, cy - 4, 16, 4);
  }
}

function drawEvent0GreenGardenBg(ctx, ev, vw, frame) {
  const camX = Math.floor(ev.cameraX);
  if (ev.rooms && ev.rooms.length > 0) {
    const activeRoom = getActiveRoom(ev);
    drawRoomBackdrop2D(ctx, activeRoom, ev, vw, camX, frame, {
      drawBakedBackdrop,
      drawBeijingSkyAndSkyline,
      drawOrigCheerleader2D,
    });
    drawCourseObstacles(ctx, ev, camX, vw, frame);
    return;
  }
  const maxCam = Math.max(1, ev.stageLength - vw);
  const scrollRatio = Math.max(0, Math.min(1, camX / maxCam));

  // 1. 远处 1:1 真实北航校园南路 594m 连贯街景长卷（1公寓→11公寓→5公寓物美→6号楼→逸夫馆→航博→晨兴→东门）
  const hasReal = drawBakedBackdrop(ctx, 'south_road', vw, scrollRatio, 0, 1);
  if (!hasReal) {
    drawBeijingSkyAndSkyline(ctx, vw, camX, frame);
  }

  // 2. 远近景过渡带：北航校园洁净低矮护栏 + 翠绿灌木篱（无任何国旗）& 标志性明黄路缘石 + 起终点原版啦啦队/白衣裁判
  const curbY = 136;
  // 校园路侧浅灰钢护栏（紧贴绿篱后方，通透不遮挡 1:1 真实北航校园南路建筑街景）
  ctx.fillStyle = '#525c68';
  ctx.fillRect(0, curbY - 17, vw, 1);
  ctx.fillStyle = '#e4e8ee';
  ctx.fillRect(0, curbY - 16, vw, 2);
  for (let px = -(camX % 20); px < vw + 20; px += 20) {
    const rx = Math.floor(px);
    ctx.fillStyle = '#525c68';
    ctx.fillRect(rx, curbY - 17, 3, 8);
    ctx.fillStyle = '#d8dee6';
    ctx.fillRect(rx + 1, curbY - 16, 1, 6);
  }
  ctx.fillStyle = '#bcbab0';
  ctx.fillRect(0, curbY - 6, vw, 6);
  // 纯净校园翠绿灌木绿篱
  if (!tileOrigHdHorizontal(ctx, 'ev01Obs', 'hedge_only', 0, curbY - 12, vw, 12, 34, camX)) {
    ctx.fillStyle = '#3b7a46';
    ctx.fillRect(0, curbY - 12, vw, 10);
  }
  // 起点与终点经典原版「大運動會!!」竖幅招牌 + 原版啦啦队与白衣墨镜裁判助威
  for (const bx of [54, 1575]) {
    const sx = Math.round(bx - camX);
    if (sx > -40 && sx < vw + 40) {
      drawOrigHdCell(ctx, 'ev3Green', 'ev0_sports_banner', sx, curbY - 34, 28, 30);
    }
  }
  // 起点区 & 终点区原版高清啦啦队 + 白衣戴帽裁判（绝不复用玩家角色）
  const cheerAnchors0 = [
    { wx: 26, kind: 0 }, { wx: 96, kind: 1 }, { wx: 118, kind: 3 }, { wx: 140, kind: 2 },
    { wx: 1510, kind: 0 }, { wx: 1532, kind: 1 }, { wx: 1554, kind: 2 }, { wx: 1612, kind: 3 },
  ];
  for (let i = 0; i < cheerAnchors0.length; i++) {
    const a = cheerAnchors0[i];
    const sx = Math.round(a.wx - camX);
    if (sx < -24 || sx > vw + 24) continue;
    const bounce = Math.floor((frame + i * 7) / 13) % 2;
    drawOrigCheerleader2D(ctx, sx, curbY + 1 - bounce * 2, a.kind, false);
  }

  // 北侧标志性「明黄路缘石」（带黑灰分缝）
  ctx.fillStyle = '#efb918';
  ctx.fillRect(0, curbY, vw, 3);
  ctx.fillStyle = '#c48f0e';
  for (let gx = -(camX % 18); gx < vw; gx += 18) ctx.fillRect(Math.floor(gx), curbY, 1, 3);

  // 3. 拉近的前景主赛场：日照暖灰沥青「校园南路主车行道」（y: 139 .. 203）
  ctx.fillStyle = '#686e76';
  ctx.fillRect(0, 139, vw, 64);
  // 细微沥青横向分带质感
  ctx.fillStyle = '#626870';
  ctx.fillRect(0, 152, vw, 14);
  ctx.fillRect(0, 178, vw, 14);
  // 上下锐利白色边线
  ctx.fillStyle = '#edf1f5';
  ctx.fillRect(0, 142, vw, 2);
  ctx.fillRect(0, 199, vw, 2);
  // 校园南路标志性「亮黄中央虚线」（y = 170）
  ctx.fillStyle = '#f2bc1b';
  for (let gx = -(camX % 32); gx < vw + 32; gx += 32) {
    ctx.fillRect(Math.floor(gx), 170, 18, 2);
  }

  // 真实路口白色斑马线（校园东路路口 / 航博前 / 东门前）
  for (const zx of [590, 1285, 1595]) {
    const sx = Math.round(zx - camX);
    if (sx < -30 || sx > vw + 30) continue;
    ctx.fillStyle = '#f2f4f7';
    for (let zy = 146; zy <= 193; zy += 7) {
      ctx.fillRect(sx, zy, 18, 4);
    }
  }
  // 东门前标志性 45° 明黄菱形禁停网格线
  const gxEast = Math.round(1616 - camX);
  if (gxEast > -40 && gxEast < vw + 40) {
    ctx.strokeStyle = '#f2be1a';
    ctx.lineWidth = 1;
    ctx.strokeRect(gxEast, 145, 22, 52);
    for (let d = -22; d < 56; d += 8) {
      ctx.beginPath();
      ctx.moveTo(gxEast, Math.max(145, 145 + d));
      ctx.lineTo(gxEast + 22, Math.min(197, 167 + d));
      ctx.stroke();
    }
  }

  // 4. 南侧近景：明黄路缘石 + 暖红砖人行道 + 绿化边带（底部安放真实路标雷达条）
  ctx.fillStyle = '#dfb016';
  ctx.fillRect(0, 203, vw, 3);
  ctx.fillStyle = '#a46450';
  ctx.fillRect(0, 206, vw, 11);
  ctx.fillStyle = '#8b513f';
  for (let bx = -(camX % 16); bx < vw; bx += 16) ctx.fillRect(Math.floor(bx), 206, 1, 11);
  ctx.fillStyle = '#538a46';
  ctx.fillRect(0, 217, vw, LOGICAL_H - 217);

  // 赛道机关渲染
  drawCourseObstacles(ctx, ev, camX, vw, frame);
}

function drawEvent1CorridorBg(ctx, ev, vw, frame) {
  const camX = Math.floor(ev.cameraX);
  if (ev.rooms && ev.rooms.length > 0) {
    const activeRoom = getActiveRoom(ev);
    drawRoomBackdrop2D(ctx, activeRoom, ev, vw, camX, frame, {
      drawBakedBackdrop,
      drawBeijingSkyAndSkyline,
      drawOrigCheerleader2D,
    });
    drawCourseObstacles(ctx, ev, camX, vw, frame);
    return;
  }
  const maxCam = Math.max(1, ev.stageLength - vw);
  const scrollRatio = Math.max(0, Math.min(1, camX / maxCam));

  // 1. 远处 1:1 真实校园南路西段街景（1公寓 → 11公寓穿楼门洞 → 5公寓物美）
  const hasReal = drawBakedBackdrop(ctx, 'south_road', vw, scrollRatio, 0.0, 0.44);
  if (!hasReal) {
    drawBeijingSkyAndSkyline(ctx, vw, camX, frame);
  }

  // 2. 过渡带：清爽校园体育栏杆 + 纯净翠绿灌木篱（无国旗）+ 经典彩灯「入 口」招牌 + 原版啦啦队/白衣裁判
  const railY = 136;
  ctx.fillStyle = '#264f8a';
  ctx.fillRect(0, railY - 17, vw, 1);
  ctx.fillStyle = '#dfe7f2';
  ctx.fillRect(0, railY - 16, vw, 2);
  for (let px = -(camX % 22); px < vw + 22; px += 22) {
    const rx = Math.floor(px);
    ctx.fillStyle = '#264f8a';
    ctx.fillRect(rx, railY - 17, 3, 8);
    ctx.fillStyle = '#cdd9ea';
    ctx.fillRect(rx + 1, railY - 16, 1, 6);
  }
  if (!tileOrigHdHorizontal(ctx, 'ev01Obs', 'hedge_only', 0, railY - 12, vw, 12, 34, camX)) {
    ctx.fillStyle = '#204e32';
    ctx.fillRect(0, railY - 12, vw, 12);
  }
  // 障碍屋入口霓虹牌 + 钢梯指示墙（原版 EV1 标志性前景元素，不挡远景北航 1/11/5 公寓）
  for (const ex of [96, 610, 1180]) {
    const sx = Math.round(ex - camX);
    if (sx > -48 && sx < vw + 48) {
      drawOrigHdCell(ctx, 'ev2Pink', 'entrance_arch_sign', sx, railY - 28, 36, 26);
    }
  }
  for (const lx of [315, 820]) {
    const sx = Math.round(lx - camX);
    if (sx > -40 && sx < vw + 40) {
      drawOrigHdCell(ctx, 'ev3Green', 'ev1_steel_ladder', sx, railY - 30, 30, 30);
    }
  }
  // 起点 & 终点原版高清啦啦队 + 白衣戴帽墨镜裁判
  const cheerAnchors1 = [
    { wx: 26, kind: 0 }, { wx: 48, kind: 1 }, { wx: 70, kind: 3 },
    { wx: 1350, kind: 0 }, { wx: 1372, kind: 2 }, { wx: 1396, kind: 3 },
  ];
  for (let i = 0; i < cheerAnchors1.length; i++) {
    const a = cheerAnchors1[i];
    const sx = Math.round(a.wx - camX);
    if (sx < -24 || sx > vw + 24) continue;
    const bounce = Math.floor((frame + i * 7) / 13) % 2;
    drawOrigCheerleader2D(ctx, sx, railY + 1 - bounce * 2, a.kind, false);
  }

  // 3. 拉近的前景赛场：6 道暖砖红塑胶体能赛道 + 航空蓝外边道（y: 136 .. 205）
  ctx.fillStyle = '#2d68c4';
  ctx.fillRect(0, 134, vw, 5);
  ctx.fillStyle = '#bc5842';
  ctx.fillRect(0, 139, vw, 64);
  ctx.fillStyle = '#f5f0e2';
  ctx.fillRect(0, 141, vw, 2);
  ctx.fillRect(0, 159, vw, 1);
  ctx.fillRect(0, 179, vw, 1);
  ctx.fillRect(0, 200, vw, 2);
  ctx.fillStyle = '#2d68c4';
  ctx.fillRect(0, 203, vw, LOGICAL_H - 203);

  drawCourseObstacles(ctx, ev, camX, vw, frame);
}

// 原版 nekketsu_march.nes 高清重制啦啦队 & 白衣戴帽裁判绘制器（100% 原版 ROM 素材重绘，绝不复用选手精灵）
const CHEER_FULL_KEYS = ['cheer_girl_long', 'cheer_arms_up', 'cheer_cowlick', 'referee_white_cap'];
const CHEER_WIN_KEYS  = ['window_girl_short', 'window_girl_long', 'window_girl_side', 'window_girl_braid'];

function drawOrigCheerleader2D(ctx, x, footY, kindIdx, flipLeft = false, scaleMul = 1.0) {
  const key = CHEER_FULL_KEYS[((kindIdx % 4) + 4) % 4];
  const cell = ORIG_HD_CELLS.cheerleaders[key];
  const isRef = key === 'referee_white_cap';
  // 还原原版 2× 真像素比例（啦啦队高 ~25px，高个白衣墨镜裁判高 ~31px，与 32px 选手自然协调）
  const dh = Math.round((isRef ? 31 : 25) * scaleMul);
  const dw = Math.round(dh * (cell.sw / cell.sh));
  const px = Math.round(x - dw * 0.5);
  const py = Math.round(footY - dh);
  if (drawOrigHdCell(ctx, 'cheerleaders', key, px, py, dw, dh, flipLeft)) return;
  // 仅在图集尚未加载完毕的极短瞬间回退
  ctx.fillStyle = '#18121e'; ctx.fillRect(Math.round(x - 4), Math.round(footY - 14), 8, 14);
  ctx.fillStyle = isRef ? '#f8fafc' : '#3c7ed4'; ctx.fillRect(Math.round(x - 3), Math.round(footY - 9), 6, 8);
  ctx.fillStyle = '#f6d08e'; ctx.fillRect(Math.round(x - 2), Math.round(footY - 13), 4, 4);
}

// 通用全关卡的 16-bit 复古街机「校园开放式伸缩遮阳雨棚（无四周围布、仅拱形顶棚 + 银灰钢架脚轮）」双层绘制器
// 严格拆分 back（棚底阴影 + 后排钢柱）与 front（拱形顶棚 + 剪刀钢架 + 前排钢柱脚轮），
// 让角色在地面从棚底下自由穿行时真实夹在前后钢柱与顶棚之间，跳上棚顶时稳稳站在顶棚最上层
const TENT_SPECS = {
  small_blue: { key: 'small_blue', dw: 62,  dh: 52, footOff: 51, padL: 2 },
  med_red:    { key: 'med_red',    dw: 92,  dh: 61, footOff: 60, padL: 2 },
  large_blue: { key: 'large_blue', dw: 114, dh: 63, footOff: 62, padL: 2 },
};

function resolveTentSpec(ob) {
  const k = ob.tent || (ob.w > 96 ? 'large_blue' : ob.w > 66 ? 'med_red' : 'small_blue');
  return TENT_SPECS[k] || TENT_SPECS.large_blue;
}

function drawCampusTentLayer2D(ctx, ox, ob, layer = 'front') {
  const spec = resolveTentSpec(ob);
  const dx = Math.round(ox - spec.padL);
  const dy = Math.round(ob.yMax - spec.footOff);
  if (layer === 'back') {
    ctx.fillStyle = 'rgba(18, 22, 32, 0.24)';
    ctx.fillRect(dx + 3, Math.round(ob.yMin) + 1, spec.dw - 6, Math.max(8, Math.round(ob.yMax - ob.yMin) + 1));
    drawOrigHdCell(ctx, 'tents', `${spec.key}_back`, dx, dy, spec.dw, spec.dh);
    return;
  }
  if (drawOrigHdCell(ctx, 'tents', `${spec.key}_front`, dx, dy, spec.dw, spec.dh)) {
    return;
  }
  ctx.fillStyle = '#14101a';
  ctx.fillRect(dx, dy + 4, spec.dw, 14);
  ctx.fillStyle = spec.key === 'med_red' ? '#bc3830' : '#2a62c2';
  ctx.fillRect(dx + 1, dy + 5, spec.dw - 2, 12);
}

// EV0 R07 (11公寓停靠车街 & 校园报刊亭) + EV0 R14 (航博保障集装箱) 1:1 物理顶面精确对齐 16-bit 绘制器
function drawCampusVehicle2D(ctx, ox, ob, layer = 'front') {
  const v = ob.vehicle || 'red_car';
  const w = Math.round(ob.w);
  const h = Math.round(ob.h || 26);
  const topY = Math.round(ob.yMin - h);
  const frontY = Math.round(ob.yMax - h);
  const roofH = Math.max(8, frontY - topY);

  if (layer === 'back') {
    // 接地阴影
    ctx.fillStyle = 'rgba(14, 18, 26, 0.34)';
    ctx.fillRect(ox + 2, Math.round(ob.yMax) - 2, w - 2, 5);
    return;
  }

  ctx.save();
  if (v === 'kiosk') {
    // 北航校园报刊亭（顶棚精确对齐 topY..frontY，立面玻璃售卖窗 + 蓝白遮阳檐）
    ctx.fillStyle = '#14101a';
    ctx.fillRect(ox - 1, topY - 1, w + 2, roofH + h + 2);
    // 亭体下半墙
    ctx.fillStyle = '#dce4ec';
    ctx.fillRect(ox, frontY, w, h);
    ctx.fillStyle = '#285ca8';
    ctx.fillRect(ox, frontY + h - 10, w, 10);
    // 玻璃窗口
    ctx.fillStyle = '#1a2838';
    ctx.fillRect(ox + 6, frontY + 5, w - 12, h - 16);
    ctx.fillStyle = '#6eb8e8';
    ctx.fillRect(ox + 7, frontY + 6, w - 14, h - 18);
    ctx.fillStyle = '#b4e4ff';
    ctx.fillRect(ox + 10, frontY + 7, 8, Math.max(4, h - 22));
    // 报刊亭可站立平顶
    ctx.fillStyle = '#2d68c4';
    ctx.fillRect(ox - 2, topY, w + 4, roofH);
    ctx.fillStyle = '#f4f8fc';
    for (let sx = ox; sx < ox + w; sx += 12) ctx.fillRect(sx, topY + 2, 6, roofH - 3);
    ctx.fillStyle = '#1e468a';
    ctx.fillRect(ox - 2, frontY - 2, w + 4, 3);
  } else if (v === 'container') {
    // EV0 R14 航博前坪红色保障集装箱（复刻原版 R14 实体集装箱）
    ctx.fillStyle = '#14101a';
    ctx.fillRect(ox - 1, topY - 1, w + 2, roofH + h + 2);
    // 可站立钢制顶板
    ctx.fillStyle = '#d45242';
    ctx.fillRect(ox, topY, w, roofH);
    ctx.fillStyle = '#ec7666';
    ctx.fillRect(ox + 1, topY + 1, w - 2, 2);
    ctx.fillStyle = '#a83628';
    for (let rx = ox + 8; rx < ox + w - 4; rx += 10) ctx.fillRect(rx, topY + 2, 2, roofH - 3);
    // 正面波纹钢板立面
    ctx.fillStyle = '#b83c2e';
    ctx.fillRect(ox, frontY, w, h);
    for (let rx = ox + 6; rx < ox + w - 6; rx += 8) {
      ctx.fillStyle = '#8e281e';
      ctx.fillRect(rx, frontY + 2, 2, h - 4);
      ctx.fillStyle = '#d65646';
      ctx.fillRect(rx + 2, frontY + 2, 1, h - 4);
    }
    // 角件与清晰白色北航标识牌
    ctx.fillStyle = '#f2ede0';
    ctx.fillRect(ox + 22, frontY + 9, w - 44, 12);
    ctx.fillStyle = '#224a88';
    ctx.font = `bold 7px ${HEITI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('北航 · 保障箱', ox + Math.round(w * 0.5), frontY + 17.5);
  } else {
    // EV0 R07 停靠校园复古车辆（red_car / blue_car / white_car），车顶完全齐平 topY..frontY 方便踩车顶连跳
    const body = v === 'blue_car' ? '#2c6ec4' : v === 'white_car' ? '#e8eef5' : '#cc3c34';
    const shade = v === 'blue_car' ? '#1c4a8a' : v === 'white_car' ? '#bac6d4' : '#96241e';
    const hi = v === 'blue_car' ? '#62a4f0' : v === 'white_car' ? '#ffffff' : '#ee6a5e';

    ctx.fillStyle = '#14101a';
    ctx.fillRect(ox - 1, topY - 1, w + 2, roofH + h - 3);
    // 车顶面 (topY..frontY)
    ctx.fillStyle = body;
    ctx.fillRect(ox + 2, topY, w - 4, roofH);
    ctx.fillStyle = hi;
    ctx.fillRect(ox + 4, topY + 1, w - 8, 2);
    // 车身侧面 (frontY..ob.yMax-4)
    ctx.fillStyle = body;
    ctx.fillRect(ox, frontY, w, h - 4);
    ctx.fillStyle = shade;
    ctx.fillRect(ox, frontY + h - 11, w, 7);
    // 前后车窗 + A/B 柱
    ctx.fillStyle = '#1e2c3e';
    ctx.fillRect(ox + 8, frontY + 2, w - 16, 9);
    ctx.fillStyle = '#78c4f0';
    ctx.fillRect(ox + 9, frontY + 3, Math.round((w - 22) * 0.48), 7);
    ctx.fillRect(ox + 13 + Math.round((w - 22) * 0.48), frontY + 3, Math.round((w - 22) * 0.46), 7);
    // 车灯与银色保险杠
    ctx.fillStyle = '#ffe566';
    ctx.fillRect(ox + w - 4, frontY + 12, 4, 4);
    ctx.fillStyle = '#ff5442';
    ctx.fillRect(ox, frontY + 12, 3, 4);
    ctx.fillStyle = '#d4dce6';
    ctx.fillRect(ox - 1, frontY + h - 6, w + 2, 2);
    // 前后实心车轮
    for (const wx of [ox + 10, ox + w - 20]) {
      ctx.fillStyle = '#14101a';
      ctx.fillRect(wx, ob.yMax - 9, 10, 9);
      ctx.fillStyle = '#2e3440';
      ctx.fillRect(wx + 1, ob.yMax - 8, 8, 7);
      ctx.fillStyle = '#cbd4e0';
      ctx.fillRect(wx + 3, ob.yMax - 6, 4, 3);
    }
  }
  ctx.restore();
}

// 1:1 原版 FC《热血进行曲》完整立体「砂山 / 土坡」16-bit 真像素绘制器：
// 彻底去除旧切片周围未抠底的深褐方框背景，补齐上半部完整圆润坡顶（直抵 yMin-h），左右斜坡外侧100%透出真实柏油路与分道线
function drawPixelDirtMound2D(ctx, ox, ob) {
  const w = Math.round(ob.w || 72);
  const yBot = Math.round(ob.yMax || 196);
  const peakH = Math.round(ob.h || 16);
  const yPeak = Math.round((ob.yMin || 138) - peakH + 4); // ~126：宽底缓坡圆拱土堆顶，自然 ~42° 休止角
  const totalRows = Math.max(12, yBot - yPeak);
  const cx = ox + (w >> 1);

  ctx.save();
  // 1) 坡底柏油路面柔和椭圆接地阴影（仅在土堆底部，斜坡外侧100%透出柏油路与黄白标线）
  ctx.fillStyle = 'rgba(18, 14, 22, 0.30)';
  ctx.beginPath();
  ctx.ellipse(cx + 1, yBot - 6, w * 0.51, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2) 宽阔饱满圆拱土坡（宽 > 高，顶部圆润拱脊，底部自然外展裙坡 + 16-bit 像素土块肌理）
  const step = 2;
  for (let r = 0; r <= totalRows; r += step) {
    const py = yPeak + r;
    const u = r / totalRows; // 0(圆润坡冠) -> 1(宽阔坡脚)
    // 饱满拱顶曲线 (u^0.56)：告别尖窄圆锥，呈现敦实自然的堆土斜坡轮廓
    const curve = Math.pow(u, 0.56);
    const wave = Math.round(Math.sin(r * 0.45) * (u > 0.25 && u < 0.90 ? 1.2 : 0));
    const halfSpan = Math.max(6, Math.round(6 + (w * 0.5 - 6) * curve));
    const xL = cx - halfSpan + (wave < 0 ? wave : 0);
    const xR = cx + halfSpan + (wave > 0 ? wave : 0);
    const spanW = xR - xL;

    // 1px 硬边深褐黑像素外轮廓
    ctx.fillStyle = '#24160e';
    ctx.fillRect(xL - 1, py, spanW + 2, step + (r + step > totalRows ? 1 : 0));

    // 三阶自然光影坡面：左坡迎光暖黄土 -> 中腹原色砂土 -> 右坡背光赭石暗影
    const ridgeShift = Math.round(Math.sin(r * 0.32) * 2);
    const wSun = Math.max(3, Math.round(spanW * 0.38) + ridgeShift);
    const wMid = Math.max(3, Math.round(spanW * 0.34));
    const wShd = Math.max(2, spanW - wSun - wMid);

    ctx.fillStyle = u < 0.12 ? '#f0d690' : '#dfb86c';
    ctx.fillRect(xL, py, wSun, step);

    ctx.fillStyle = '#c49348';
    ctx.fillRect(xL + wSun, py, wMid, step);

    ctx.fillStyle = '#94652c';
    ctx.fillRect(xL + wSun + wMid, py, wShd, step);
    if (wShd >= 5) {
      ctx.fillStyle = '#70491c';
      ctx.fillRect(xR - 4, py, 4, step);
    }

    // 自然错落的像素砂砾与土块起伏横纹（不画机械直线，呈现真实原版像素土坡肌理）
    if (spanW >= 20 && r >= 4 && r <= totalRows - 4) {
      const h1 = (r * 13 + 5) % Math.max(5, wSun - 4);
      ctx.fillStyle = '#f4de9e';
      ctx.fillRect(xL + 2 + h1, py, 3, 1);

      const h2 = (r * 17 + 9) % Math.max(5, wMid - 3);
      ctx.fillStyle = '#9c6c30';
      ctx.fillRect(xL + wSun + h2, py + 1, 3, 1);

      if (r % 6 === 0 && spanW >= 36) {
        const ledgeX = xL + Math.round(spanW * (0.28 + ((r * 7) % 30) * 0.01));
        ctx.fillStyle = '#6e471a';
        ctx.fillRect(ledgeX, py + 1, 5, 1);
        ctx.fillStyle = '#edd086';
        ctx.fillRect(ledgeX - 1, py, 4, 1);
      }
    }
  }

  // 3) 圆润坡冠顶描边 + 坡底散落小土块碎石
  ctx.fillStyle = '#24160e';
  ctx.fillRect(cx - 6, yPeak - 1, 12, 1);
  ctx.fillRect(ox + 3, yBot, w - 6, 1);
  for (const [dx, dy, col] of [
    [-w * 0.45, -2, '#dfb86c'], [-w * 0.28, 0, '#c49348'], [-8, 1, '#e6c478'],
    [10, 1, '#94652c'], [w * 0.30, 0, '#7c5220'], [w * 0.46, -2, '#94652c'],
  ]) {
    const px = Math.round(cx + dx);
    const py = Math.round(yBot + dy);
    ctx.fillStyle = '#24160e';
    ctx.fillRect(px - 1, py - 1, 4, 3);
    ctx.fillStyle = col;
    ctx.fillRect(px, py - 1, 2, 2);
  }
  ctx.restore();
}

function isDepthSortedPlatform(ob, activeRoom) {
  return Boolean(
    ob &&
    ob.kind === 'platform' &&
    ob.solidBase &&
    !ob.sealBack &&
    ob.yMin > (activeRoom?.yMin ?? 140) + 4
  );
}

function drawCourseObstacles(ctx, ev, camX, vw, frame) {
  const activeRoom = getActiveRoom(ev);
  const obsList = activeRoom?.obstacles || ev.obstacles || [];
  // 分三遍绘制：1) 地面水域/断口坑/地洞/一楼传送带；2) 贴北墙高台平台/立体土坡/二楼传送带/天花板机关（后方留有过道的独立讲台/护墩交由 Y 深度排序层绘制以实现完美前后遮挡）；3) 钢梯/弹板/跨栏/滚筒/障碍/终点
  const passOrder = [
    (ob) => ob.kind === 'water' || ob.kind === 'pit' || ob.kind === 'hole' || ob.kind === 'sunken_trap' || (ob.kind === 'conveyor' && !(ob.baseZ > 0)),
    (ob) => (ob.kind === 'platform' && !isDepthSortedPlatform(ob, activeRoom)) || ob.kind === 'slope' || ob.kind === 'mound' || ob.kind === 'ceiling_spring' || (ob.kind === 'conveyor' && ob.baseZ > 0),
    (ob) => ob.kind === 'overhead_roller' || ob.kind === 'ladder' || ob.kind === 'spring' || ob.kind === 'hurdle' || ob.kind === 'rolling_barrel' || ob.kind === 'hazard' || ob.kind === 'finish',
  ];

  for (const match of passOrder) {
    for (const ob of obsList) {
      if (!match(ob)) continue;
      const effX = ob.curX !== undefined ? ob.curX : ob.x;
      const ox = Math.round(effX - camX);
      if (ox + ob.w < -48 || ox > vw + 48) continue;
      const baseZ = ob.baseZ || 0;

      if (ob.kind === 'platform' || ob.kind === 'slope' || ob.kind === 'ladder' || ob.kind === 'hole' || ob.kind === 'sunken_trap') {
        drawRoomExtraObstacle(ctx, ox, ob, frame);
      } else if (ob.kind === 'mound') {
        drawPixelDirtMound2D(ctx, ox, ob);
      } else if (ob.kind === 'water') {
        const rmTheme = activeRoom?.theme || '';
        const isDarkWater =
          rmTheme === 'ev1_pool_room' ||
          rmTheme === 'culvert_1' ||
          rmTheme === 'culvert_2' ||
          rmTheme === 'culvert_3' ||
          rmTheme === 'sluice_gate';
        drawHd2dWater(ctx, ox, ob, vw, frame, isDarkWater);
      } else if (ob.kind === 'ceiling_spring') {
        // 复刻原版 EV1 R01/R05 悬吊天花板弹簧陷阱
        const mountY = Math.round(ob.yMin - (ob.zMax || 52) - 8);
        const plateY = Math.round(ob.yMin - (ob.zMin || 24) + Math.sin(frame * 0.14) * 1.5);
        const cx = ox + Math.round(ob.w * 0.5);
        // 顶部暗钢固定座
        ctx.fillStyle = '#14101a'; ctx.fillRect(ox - 1, mountY - 1, ob.w + 2, 8);
        ctx.fillStyle = '#5a6678'; ctx.fillRect(ox, mountY, ob.w, 6);
        ctx.fillStyle = '#9aa8ba'; ctx.fillRect(ox + 2, mountY + 1, ob.w - 4, 2);
        // 红色螺旋金属弹簧圈
        const coilTop = mountY + 6;
        const coilBot = Math.max(coilTop + 8, plateY - 4);
        const coils = 5;
        ctx.strokeStyle = '#14101a'; ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let ci = 0; ci <= coils; ci++) {
          const py = coilTop + ((coilBot - coilTop) * ci) / coils;
          const px = cx + (ci % 2 === 0 ? -7 : 7);
          if (ci === 0) ctx.moveTo(cx, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.strokeStyle = '#f05442'; ctx.lineWidth = 1.6;
        ctx.stroke();
        // 底部黄黑警戒撞击弹板
        ctx.fillStyle = '#14101a'; ctx.fillRect(ox - 1, plateY - 4, ob.w + 2, 7);
        ctx.fillStyle = '#ffcf48'; ctx.fillRect(ox, plateY - 3, ob.w, 5);
        ctx.fillStyle = '#241c18';
        for (let sx = ox + 3; sx < ox + ob.w - 3; sx += 7) ctx.fillRect(sx, plateY - 3, 3, 5);
      } else if (ob.kind === 'rolling_barrel') {
        // 复刻原版 EV1 R03 工训中心沿地面滚动的白色金属实验圆筒
        const bh = Math.max(18, Math.round(ob.yMax - ob.yMin));
        const by = Math.round(ob.yMin - 2);
        const bw = Math.round(ob.w || 16);
        ctx.fillStyle = 'rgba(14, 18, 26, 0.34)';
        ctx.fillRect(ox + 2, by + 3, bw + 2, bh);
        ctx.fillStyle = '#14101a';
        ctx.fillRect(ox - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = '#dce4ee';
        ctx.fillRect(ox, by, bw, bh);
        ctx.fillStyle = '#9aa8ba';
        ctx.fillRect(ox + bw - 5, by, 5, bh);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox + 2, by, 3, bh);
        // 滚动转动横纹
        const phase = ((Math.floor(frame * 1.4) % 8) + 8) % 8;
        ctx.fillStyle = '#5a6e86';
        ctx.fillRect(ox + (phase < 4 ? 4 : 9), by + 2, 2, bh - 4);
        ctx.fillStyle = '#e05438';
        ctx.fillRect(ox + 1, by + 5, bw - 2, 3);
        ctx.fillRect(ox + 1, by + bh - 8, bw - 2, 3);
      } else if (ob.kind === 'overhead_roller') {
        // 复刻原版 EV1 R04 逆向跑步机上方三联巨型旋转银色滚筒（精准挂在二楼走廊底沿下方 y=136..148，绝不被二楼遮挡）
        const drumCount = 3;
        const gap = 8;
        const drumW = Math.floor((ob.w - gap * (drumCount - 1)) / drumCount);
        const drumY = 136;
        const drumH = 14;
        const spinOff = (frame * 2) % drumH;
        for (let di = 0; di < drumCount; di++) {
          const dx = ox + di * (drumW + gap);
          ctx.fillStyle = 'rgba(12, 14, 22, 0.45)';
          ctx.fillRect(dx, drumY + drumH, drumW, 3);
          ctx.fillStyle = '#14101a';
          ctx.fillRect(dx - 1, drumY - 1, drumW + 2, drumH + 2);
          ctx.fillStyle = '#8e9eb2';
          ctx.fillRect(dx, drumY, drumW, drumH);
          ctx.fillStyle = '#e8f2fc';
          ctx.fillRect(dx + 1, drumY + 2, drumW - 2, 4);
          ctx.fillStyle = '#4e5c70';
          ctx.fillRect(dx + 1, drumY + drumH - 4, drumW - 2, 3);
          const ribY = drumY + ((spinOff + di * 5) % (drumH - 3));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(dx + 2, ribY, drumW - 4, 2);
          ctx.fillStyle = '#2c3648';
          ctx.fillRect(dx + 2, Math.min(drumY + drumH - 2, ribY + 2), drumW - 4, 1);
        }
      } else if (ob.kind === 'pit') {
        const rmTheme = activeRoom?.theme || '';
        if (rmTheme === 'high_walkway_1' || rmTheme === 'high_walkway_2') {
          drawHd2dSkybridgeGap(ctx, ox, ob);
        } else {
          const ph = ob.yMax - ob.yMin;
          if (!drawOrigHdCell(ctx, 'ev01Obs', 'sand_pit', ox - 2, ob.yMin - 1, ob.w + 4, ph + 2)) {
            ctx.fillStyle = '#48301c'; ctx.fillRect(ox - 1, ob.yMin - 1, ob.w + 2, ph + 2);
            ctx.fillStyle = '#dec082'; ctx.fillRect(ox + 3, ob.yMin + 3, ob.w - 6, ph - 6);
          }
        }
      } else if (ob.kind === 'conveyor') {
        const ch = ob.yMax - ob.yMin;
        const cyTop = Math.round(ob.yMin - baseZ);
        const dir = (ob.vx || -1) >= 0 ? 1 : -1;
        const scroll = frame * dir * 1.4;
        ctx.fillStyle = '#18121e'; ctx.fillRect(ox - 1, cyTop - 1, ob.w + 2, ch + 2);
        tileOrigHdHorizontal(ctx, 'ev01Obs', 'conveyor_roller', ox, cyTop, ob.w, 10, 44, 0);
        if (!tileOrigHdHorizontal(ctx, 'ev01Obs', 'conveyor_tread', ox, cyTop + 10, ob.w, Math.max(12, ch - 14), 44, -scroll)) {
          ctx.fillStyle = '#8a2218'; ctx.fillRect(ox, cyTop + 10, ob.w, ch - 14);
        }
        ctx.fillStyle = '#242a38'; ctx.fillRect(ox, cyTop + ch - 4, ob.w, 4);
        ctx.fillStyle = dir < 0 ? '#ffe066' : '#58f0ff';
        const ash = Math.floor(((scroll) % 24 + 24) % 24);
        for (let cx = -24; cx < ob.w + 24; cx += 24) {
          const ax = ox + cx + ash;
          if (ax < ox + 6 || ax > ox + ob.w - 10) continue;
          const ay = cyTop + Math.round(ch * 0.52);
          ctx.fillRect(ax, ay, 5, 3);
          ctx.fillRect(ax + dir * 2, ay - 2, 2, 7);
        }
      } else if (ob.kind === 'spring') {
        const sh = Math.max(14, Math.round(ob.yMax - ob.yMin));
        const syTop = Math.round(ob.yMin - baseZ);
        const plateH = Math.max(8, sh - 6);
        ctx.fillStyle = 'rgba(20, 16, 26, 0.34)';
        ctx.fillRect(ox + 1, syTop + sh - 1, ob.w + 1, 3);
        ctx.fillStyle = '#14101a';
        ctx.fillRect(ox - 1, syTop - 1, ob.w + 2, sh + 2);
        if (!drawOrigHdCell(ctx, 'ev3Green', 'ev1_caution_grate', ox, syTop, ob.w, plateH)) {
          ctx.fillStyle = '#f2be1a'; ctx.fillRect(ox, syTop, ob.w, plateH);
        }
        ctx.fillStyle = '#2d3848';
        ctx.fillRect(ox + 1, syTop + plateH, ob.w - 2, sh - plateH);
        ctx.fillStyle = '#8b99ab';
        for (let sx = ox + 4; sx < ox + ob.w - 4; sx += 6) {
          ctx.fillRect(sx, syTop + plateH + 1, 3, 1);
          ctx.fillRect(sx + 1, syTop + plateH + 3, 3, 1);
        }
        ctx.fillStyle = (frame >> 3) % 2 === 0 ? '#fff2a6' : '#ffe066';
        ctx.fillRect(ox + 2, syTop, ob.w - 4, 2);
      } else if (ob.kind === 'hurdle') {
        const hh = ob.yMax - ob.yMin;
        const hy = Math.round(ob.yMin - baseZ);
        ctx.fillStyle = 'rgba(18, 14, 22, 0.30)';
        ctx.fillRect(ox + 2, hy + 2, ob.w + 2, hh);
        if (!drawOrigHdCell(ctx, 'ev01Obs', 'wood_hurdle', ox, hy, ob.w, hh)) {
          ctx.fillStyle = '#c87e28'; ctx.fillRect(ox, hy, ob.w, hh);
        }
      } else if (ob.kind === 'hazard') {
        const hh = ob.yMax - ob.yMin;
        const hy = Math.round(ob.yMin - baseZ);
        ctx.fillStyle = '#18121e'; ctx.fillRect(ox - 1, hy - 1, ob.w + 2, hh + 2);
        if (!drawOrigHdCell(ctx, 'ev3Green', 'ev1_caution_grate', ox, hy, ob.w, hh)) {
          ctx.fillStyle = '#3a4250'; ctx.fillRect(ox, hy, ob.w, hh);
        }
        if ((frame >> 2) % 2 === 0) {
          ctx.fillStyle = '#ffe868';
          ctx.fillRect(ox + 2, hy + 4, ob.w - 4, 2);
          ctx.fillRect(ox + 2, hy + hh - 8, ob.w - 4, 2);
        }
      } else if (ob.kind === 'finish') {
        // 对齐物理冲线判定线（dir='left' 冲线面在右沿 ox+ob.w，dir='right' 冲线面在左沿 ox）
        // 远处背景长卷保持完整大气，但前方赛道通过「冲线棋盘格 + 双柱冲线红带 + 终点后收尾缓冲区与红白隔离护栏」让玩家一眼看清终点判定界限
        const isLeftGoal = ob.dir === 'left' || (ev.eventId === 1 && (activeRoom?.idx ?? 0) === 7);
        const roadY0 = Math.max(136, ob.yMin);
        const roadY1 = Math.min(204, ob.yMax + 8);
        const roadH = Math.max(24, roadY1 - roadY0);
        const lineW = Math.max(12, Math.min(18, ob.w));
        const tapeX = isLeftGoal ? ox + lineW - 2 : ox + 2;

        // 1) 终点线后方的「收尾缓冲区」柔和压暗 + 斜纹缓冲带 + 赛场收口红白护栏（明确告知赛道在此结束）
        const roomLeftPx = Math.round(0 - camX);
        const roomRightPx = Math.round((activeRoom?.width || vw) - camX);
        const afterX0 = isLeftGoal ? Math.max(0, roomLeftPx) : (ox + lineW);
        const afterX1 = isLeftGoal ? ox : Math.min(vw, roomRightPx);
        const afterW = Math.max(0, afterX1 - afterX0);
        if (afterW > 2) {
          ctx.save();
          const ag = ctx.createLinearGradient(
            isLeftGoal ? afterX1 : afterX0, 0,
            isLeftGoal ? afterX0 : afterX1, 0
          );
          ag.addColorStop(0, 'rgba(255, 220, 108, 0.22)');
          ag.addColorStop(0.45, 'rgba(14, 22, 34, 0.36)');
          ag.addColorStop(1, 'rgba(10, 16, 26, 0.56)');
          ctx.fillStyle = ag;
          ctx.fillRect(afterX0, roadY0, afterW, roadH);

          // 终点后约 28px 处设置清晰的赛事红白收口隔离栏，栏外赛区柔和封口压暗，一眼看清赛道止步于此
          const barrierX = isLeftGoal
            ? Math.max(afterX0 + 4, ox - 28)
            : Math.min(afterX1 - 8, ox + lineW + 24);
          if (barrierX > -12 && barrierX < vw + 12) {
            const pastX0 = isLeftGoal ? afterX0 : (barrierX + 4);
            const pastX1 = isLeftGoal ? barrierX : afterX1;
            if (pastX1 > pastX0) {
              ctx.fillStyle = 'rgba(12, 18, 28, 0.44)';
              ctx.fillRect(pastX0, roadY0, pastX1 - pastX0, roadH);
            }
            for (let by = roadY0 + 3; by < roadY1 - 4; by += 12) {
              ctx.fillStyle = '#141820';
              ctx.fillRect(barrierX - 1, by - 1, 6, 9);
              ctx.fillStyle = ((Math.floor((by - roadY0) / 12)) & 1) === 0 ? '#e04248' : '#f4f7fb';
              ctx.fillRect(barrierX, by, 4, 7);
            }
            // 红白收尾警示横绳
            ctx.fillStyle = '#ff5454';
            ctx.fillRect(barrierX + 1, roadY0 + 2, 2, roadH - 4);
          }
          ctx.restore();
        }

        // 2) 清晰醒目的全幅 14px 黑白棋盘终点线 + 外框亮白边
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox - 1, roadY0, 1.5, roadH);
        ctx.fillRect(ox + lineW, roadY0, 1.5, roadH);
        const sq = 5;
        for (let fy = roadY0; fy < roadY1; fy += sq) {
          const fh = Math.min(sq, roadY1 - fy);
          const row = Math.floor((fy - roadY0) / sq);
          for (let col = 0; col < 3; col++) {
            const cw = Math.min(sq, ox + lineW - (ox + col * sq));
            if (cw <= 0) break;
            ctx.fillStyle = ((row + col) & 1) === 0 ? '#f6f8fa' : '#1e2430';
            ctx.fillRect(ox + col * sq, fy, cw, fh);
          }
        }

        // 3) 紧绷红金冲线撞线带（连接后沿主柱与前沿矮柱，跨过即触发 GOAL）
        ctx.fillStyle = 'rgba(20, 12, 16, 0.45)';
        ctx.fillRect(tapeX + 1, roadY0 - 8, 2, roadH + 8);
        ctx.fillStyle = '#e83846';
        ctx.fillRect(tapeX - 1, roadY0 - 10, 3, roadH + 10);
        ctx.fillStyle = '#ffe578';
        ctx.fillRect(tapeX, roadY0 - 10, 1, roadH + 10);

        // 4) 后沿主终点立柱 + 顶拱门牌 + 前沿对应护柱
        const postX = isLeftGoal ? ox + lineW - 6 : ox - 2;
        ctx.fillStyle = '#181c24'; ctx.fillRect(postX - 1, roadY0 - 54, 9, 56);
        ctx.fillStyle = '#ede6d6'; ctx.fillRect(postX, roadY0 - 53, 7, 54);
        ctx.fillStyle = '#d63e48'; ctx.fillRect(postX, roadY0 - 46, 7, 5);
        ctx.fillRect(postX, roadY0 - 20, 7, 5);
        // 前沿底柱（与后柱成对构成清晰终点门框）
        ctx.fillStyle = '#181c24'; ctx.fillRect(postX - 1, roadY1 - 12, 8, 14);
        ctx.fillStyle = '#ede6d6'; ctx.fillRect(postX, roadY1 - 11, 6, 12);
        ctx.fillStyle = '#e04248'; ctx.fillRect(postX, roadY1 - 10, 6, 3);

        if (!drawOrigHdCell(ctx, 'finishSign', 'finish_arch_sign', postX - 20, roadY0 - 70, 48, 34)) {
          ctx.fillStyle = '#bc4a64'; ctx.fillRect(postX - 20, roadY0 - 70, 48, 34);
        }
        ctx.fillStyle = 'rgba(10, 26, 36, 0.92)'; ctx.fillRect(postX - 21, roadY0 - 35, 50, 12);
        ctx.strokeStyle = 'rgba(255, 224, 122, 0.78)'; ctx.lineWidth = 0.9; ctx.strokeRect(postX - 20.6, roadY0 - 34.6, 49.2, 11.2);
        ctx.fillStyle = '#ffe888';
        ctx.font = `bold 6.8px ${UI_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(ev.eventId === 0 ? '东门终点' : '老东门终点', postX + 4, roadY0 - 26.5);
      }
    }
  }

  // U 字双层折返房清晰路标：放在爬梯【左侧】一楼墙面（绝不横切遮挡爬梯横档），并采用大厅统一青石毛玻璃胶囊风格
  if (activeRoom?.uTurnX) {
    const ux = Math.round(activeRoom.uTurnX - camX);
    const pulse = (frame >> 4) % 2 === 0;
    if (ux > -40 && ux < vw + 60) {
      const signX = ux - 52;
      const signY = 148;
      nkRoundRect(ctx, signX, signY, 50, 12, 3);
      ctx.fillStyle = 'rgba(10, 26, 36, 0.90)';
      ctx.fill();
      ctx.strokeStyle = pulse ? 'rgba(116, 238, 188, 0.85)' : 'rgba(162, 220, 242, 0.62)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = pulse ? '#9ef8c8' : '#eaf7ff';
      ctx.font = `bold 6.2px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('↺ 折返爬梯↑', signX + 25, signY + 8.5);
    }
    const exX = Math.round((activeRoom.exit?.x || 34) - camX);
    if (exX > -40 && exX < vw + 40) {
      nkRoundRect(ctx, exX - 6, 86, 42, 12, 3);
      ctx.fillStyle = 'rgba(12, 32, 46, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 128, 0.72)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = '#ffe888';
      ctx.font = `bold 6.2px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('← 2F出口', exX + 15, 94.5);
    }
  }
}

function drawEvent2GymBg(ctx, ev, vw, frame) {
  const camX = Math.floor(ev.cameraX);
  const wx = (x) => Math.round(x - camX);

  // 1. 远处原生 720p HD-2D 背景（通过 ev.backdropKey 可配置热替换，绝不写死贴图名）
  if (!drawHd2dBackdrop(ctx, ev.backdropKey || 'buaa_gym_front', vw, 0.5, BASE_HUD_H, 116, { parallax: 0 })) {
    drawBeijingSkyAndSkyline(ctx, vw, 0, frame);
  }

  // 1.5 原版模式 2 左右顶角蓝色金属聚光灯吊箱（高清重制原素材）
  drawOrigHdCell(ctx, 'ev2Pink', 'overhead_spotlight', 10, BASE_HUD_H + 2, 34, 28);
  drawOrigHdCell(ctx, 'ev2Pink', 'overhead_spotlight', vw - 44, BASE_HUD_H + 2, 34, 28, true);

  // 2. 原生 720p HD-2D 暖阳北京花岗岩台阶与斜拼地砖广场（人物、啦啦队与双爬杆彩球继续保持锐利 16-bit 复古风）
  drawHd2dGymPlazaGround(ctx, vw);

  // 3. 过渡带：原版高清重制啦啦队 & 白衣墨镜裁判跳跃应援（稳稳踏在花岗岩台阶上）
  const gx = wx(128);
  const excited = ev.ballShake > 0 || ev.ballBroken;
  const leftKinds = [0, 1, 2, 0, 1, 3]; // 右端靠近场中站白衣墨镜裁判
  const rightKinds = [2, 1, 0, 2, 1, 0];
  for (let i = 0; i < 6; i++) {
    const bounce = Math.floor((frame + i * 7) / (excited ? 7 : 15)) % 2;
    drawOrigCheerleader2D(ctx, gx - 156 + i * 21, 141 - bounce * (excited ? 4 : 2), leftKinds[i], false, 0.96);
    drawOrigCheerleader2D(ctx, gx + 54 + i * 21, 141 - (1 - bounce) * (excited ? 4 : 2), rightKinds[i], true, 0.96);
  }

  // ---- 中央原版高清重制「粉白凹槽双爬杆 + 亮洋红漆面彩球」， ----
  const pole0X = wx(ev.poles[0].x);
  const pole1X = wx(ev.poles[1].x);
  const poleBaseY = ev.poles[0].y;
  const poleTopY = poleBaseY - ev.poles[0].topZ - 26;

  // 顶钢桁架横梁
  ctx.fillStyle = '#18121e'; ctx.fillRect(pole0X - 10, poleTopY - 4, pole1X - pole0X + 20, 7);
  ctx.fillStyle = '#546478'; ctx.fillRect(pole0X - 9, poleTopY - 3, pole1X - pole0X + 18, 5);
  ctx.fillStyle = '#b8cadc'; ctx.fillRect(pole0X - 9, poleTopY - 3, pole1X - pole0X + 18, 1);

  for (const px of [pole0X, pole1X]) {
    ctx.fillStyle = 'rgba(20, 16, 14, 0.28)';
    ctx.fillRect(px - 10, poleBaseY + 2, 20, 4);
    const ph = poleBaseY - poleTopY + 2;
    // 用原版高清重制粉白垂直凹槽爬杆无拉伸拼接（2 段 44px 无缝拼出修长双爬杆）
    const segH = 44;
    let drawn = false;
    for (let y = poleTopY; y < poleBaseY; y += segH) {
      const h = Math.min(segH, poleBaseY - y + 2);
      if (drawOrigHdCell(ctx, 'ev2Pink', 'single_pole', px - 5, y, 10, h)) drawn = true;
    }
    if (!drawn) {
      ctx.fillStyle = '#d41a64'; ctx.fillRect(px - 5, poleTopY, 10, ph);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px - 1, poleTopY, 2, ph);
    }
    // 金属基座
    ctx.fillStyle = '#18121e'; ctx.fillRect(px - 10, poleBaseY - 3, 20, 7);
    ctx.fillStyle = '#50627a'; ctx.fillRect(px - 9, poleBaseY - 2, 18, 5);
    ctx.fillStyle = '#9db4d2'; ctx.fillRect(px - 8, poleBaseY - 2, 16, 2);
  }

  const bx = wx(ev.ballX) + (ev.ballShake > 0 ? Math.sin(ev.ballShake * 2.1) * 3 : 0);
  const by = ev.ballY - ev.ballZ - 6;
  ctx.fillStyle = '#e8ecf2';
  ctx.fillRect(bx - 1, poleTopY + 2, 2, Math.max(4, by - poleTopY - 14));

  if (!ev.ballBroken) {
    const hpRatio = ev.ballHp / Math.max(1, ev.ballMaxHp);
    const orbW = 36, orbH = 34;
    // 原版亮洋红高光彩球 16-bit 高清贴图
    if (!drawOrigHdCell(ctx, 'ev2Pink', 'kusudama_orb', bx - orbW * 0.5, by - orbH * 0.5, orbW, orbH)) {
      ctx.fillStyle = '#d81a62'; ctx.beginPath(); ctx.arc(bx, by, 16, 0, Math.PI * 2); ctx.fill();
    }
    // 破损阶段立体裂纹 + 濒爆金光渗出
    if (hpRatio < 0.75) {
      if (hpRatio < 0.28) {
        ctx.strokeStyle = '#fff08a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bx - 10, by + 3); ctx.lineTo(bx + 10, by - 3); ctx.stroke();
      }
      ctx.strokeStyle = '#180c14'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(bx - 7, by - 9); ctx.lineTo(bx - 2, by); ctx.lineTo(bx - 6, by + 9); ctx.stroke();
    }
    if (hpRatio < 0.45) {
      ctx.strokeStyle = '#180c14'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(bx + 7, by - 8); ctx.lineTo(bx + 2, by + 2); ctx.lineTo(bx + 8, by + 9); ctx.stroke();
    }
    // 彩球血条（大厅统一青石毛玻璃胶囊轨）
    nkRoundRect(ctx, bx - 26, by - 26, 52, 8, 3);
    ctx.fillStyle = 'rgba(10, 26, 36, 0.90)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(162, 220, 242, 0.65)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    const fillW = Math.max(0, Math.round(48 * hpRatio));
    if (fillW > 0) {
      nkRoundRect(ctx, bx - 24, by - 24, fillW, 4, 1.5);
      ctx.fillStyle = hpRatio > 0.4 ? '#52cf88' : '#f06b59';
      ctx.fill();
    }
  } else {
    // 原版高清彩球左右裂成两半 + 垂落烫金「祝 优 胜 !」竖幅 + 漫天缤纷像素纸屑飘落
    const img = getOrigHdAtlas('ev2Pink');
    const c = ORIG_HD_CELLS.ev2Pink.kusudama_orb;
    if (img && c) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const halfSrc = Math.floor(c.sw / 2);
      ctx.drawImage(img, c.sx, c.sy, halfSrc, c.sh, Math.round(bx - 24), Math.round(by - 17), 16, 30);
      ctx.drawImage(img, c.sx + halfSrc, c.sy, c.sw - halfSrc, c.sh, Math.round(bx + 8), Math.round(by - 17), 16, 30);
      ctx.restore();
    }
    ctx.fillStyle = '#c81c34'; ctx.fillRect(bx - 9, by - 2, 18, 46);
    ctx.fillStyle = '#fff2b0'; ctx.fillRect(bx - 7, by, 14, 42);
    ctx.fillStyle = '#c8142a'; ctx.font = 'bold 8px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
    ['祝', '优', '胜', '!'].forEach((ch, idx) => ctx.fillText(ch, bx, by + 10 + idx * 10));

    // 原版彩球破球经典漫天像素彩纸（纯硬边像素小纸片，零光污染）
    const confCols = ['#ff4d6d', '#ffe052', '#52e8ff', '#68f79e', '#ffffff', '#ff9f43'];
    const fallT = Math.max(0, (ev.eventDoneMaxTimer || 108) - (ev.eventDoneTimer || 0));
    for (let ci = 0; ci < 22; ci++) {
      const sway = Math.sin(fallT * 0.18 + ci * 1.7) * 6;
      const cxp = Math.round(bx + ((ci % 7) - 3) * 11 + sway);
      const cyp = Math.round(by - 6 + ((fallT * (1.1 + (ci % 4) * 0.32) + ci * 9) % 92));
      ctx.fillStyle = confCols[ci % confCols.length];
      ctx.fillRect(cxp, cyp, ci % 2 === 0 ? 3 : 2, 2);
    }
  }
}

// 赛场台下两大院系助威方阵预设（左翼：北航凌云蓝白方阵；右翼：赤焰红金方阵 —— 统一队服色、同频人浪应援，告别散乱赶大集）
const BLUE_SQUAD_UNIFORMS = [
  { hdCharId: 0,  shirt: '#2360c4', pants: '#1f2c40', hair: '#201a18', stick: '#ffd84d' },
  { hdCharId: 4,  shirt: '#e8f2fc', pants: '#23426e', hair: '#2a201c', stick: '#48b2ff' },
  { hdCharId: 8,  shirt: '#2b72dc', pants: '#1f2c40', hair: '#241c18', stick: '#ffd84d' },
  { hdCharId: 10, shirt: '#dcebfa', pants: '#23426e', hair: '#1e1816', stick: '#48b2ff' },
];

const RED_SQUAD_UNIFORMS = [
  { hdCharId: 1,  shirt: '#d43b38', pants: '#2a2228', hair: '#221a18', stick: '#ffd84d' },
  { hdCharId: 5,  shirt: '#fff0d4', pants: '#682428', hair: '#2c201a', stick: '#ff5c4d' },
  { hdCharId: 9,  shirt: '#e04e3e', pants: '#2a2228', hair: '#1e1816', stick: '#ffd84d' },
  { hdCharId: 11, shirt: '#f6c244', pants: '#34262c', hair: '#281e18', stick: '#ff5c4d' },
];

function drawSquadMember2D(ctx, x, footY, squadSide, memberIdx, colIdx, rowIdx, frame, roarActive) {
  const palette = squadSide === 'left' ? BLUE_SQUAD_UNIFORMS : RED_SQUAD_UNIFORMS;
  const u = palette[memberIdx % palette.length];
  const faceRight = squadSide === 'left';
  const dir = faceRight ? 1 : -1;

  // 平时：由内向外整齐推进的体育场「人浪律动」；场上爆发重击/必杀/KO时：全场方阵同频双倍速沸腾起跳
  let isUpBeat = false;
  if (roarActive) {
    isUpBeat = (Math.floor(frame / 5) + rowIdx) % 2 === 0;
  } else {
    const wave = Math.sin(frame * 0.20 - colIdx * 0.68 - rowIdx * 0.25);
    isUpBeat = wave > 0.22;
  }
  const bounce = isUpBeat ? (roarActive ? 3 : 2) : 0;
  // 仅在整齐待机(idle)与高举右拳欢呼(victory -> col 23)间同频切换，绝不原地乱走或乱挥平拳
  const forcePose = isUpBeat ? 'victory' : 'idle';

  const rx = Math.round(x);
  const ry = Math.round(footY - bounce);
  drawHd2dSoftShadow(ctx, rx, footY + 1, 6.2, 2.0, 0.28);

  ctx.save();
  ctx.translate(rx, ry);
  ctx.scale(0.78, 0.78);
  // 裁去 col 23 头顶自带的零星白点，保持方阵干净利落
  ctx.beginPath();
  ctx.rect(-20, -32, 40, 36);
  ctx.clip();
  drawNekketsuFighter(
    ctx,
    {
      facing: dir,
      state: 'idle',
      animTimer: frame,
      skinMode: 'buaa_hd',
      hdCharId: u.hdCharId,
      outfit: {
        customHairColor: u.hair,
        customShirtColor: u.shirt,
        customPantsColor: u.pants,
      },
    },
    0,
    0,
    frame,
    { preview: true, forcePose }
  );
  ctx.restore();

  // 手持统一院系应援加油棒（高举节拍时整齐举过头顶挥动，无光晕纯像素实色）
  const bx = rx + dir * (isUpBeat ? 5 : 4);
  const by = isUpBeat ? (ry - 25) : (ry - 15);
  ctx.fillStyle = '#18121e';
  ctx.fillRect(bx - 2, by - 5, 4, 7);
  ctx.fillStyle = u.stick;
  ctx.fillRect(bx - 1, by - 4, 2, 5);
}

function drawCheeringBanner2D(ctx, cx, baseY, bgHex, trimHex, text, frame, roarActive) {
  const w = 70, h = 12;
  const bob = Math.floor(frame / (roarActive ? 5 : 12)) % 2;
  const x0 = Math.round(cx - w * 0.5);
  const y0 = Math.round(baseY - 43 - bob); // 高举于后排应援棒之上，绝不被举手遮挡文字
  // 左右双举旗铝合金细杆
  ctx.fillStyle = '#18121e';
  ctx.fillRect(x0 + 5, y0 + h, 3, 26 + bob);
  ctx.fillRect(x0 + w - 8, y0 + h, 3, 26 + bob);
  ctx.fillStyle = '#dfe6f0';
  ctx.fillRect(x0 + 6, y0 + h, 1, 25 + bob);
  ctx.fillRect(x0 + w - 7, y0 + h, 1, 25 + bob);
  // 院系横幅主体
  ctx.fillStyle = '#18121e';
  ctx.fillRect(x0 - 1, y0 - 1, w + 2, h + 2);
  ctx.fillStyle = bgHex;
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = trimHex;
  ctx.fillRect(x0, y0, w, 1.5);
  ctx.fillRect(x0, y0 + h - 1.5, w, 1.5);
  ctx.fillRect(x0 + 2, y0 + 3, 2, h - 6);
  ctx.fillRect(x0 + w - 4, y0 + 3, 2, h - 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 6.5px ${HEITI_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, y0 + 8.5);
}

function drawCourtsideBarrier2D(ctx, x0, x1, y, mainHex, accentHex) {
  const w = Math.round(x1 - x0);
  if (w < 24) return;
  const rx = Math.round(x0);
  const ry = Math.round(y);
  const h = 8;
  ctx.fillStyle = 'rgba(14, 20, 28, 0.28)';
  ctx.fillRect(rx + 1, ry + h, w, 2);
  ctx.fillStyle = '#18121e';
  ctx.fillRect(rx - 1, ry - 1, w + 2, h + 2);
  ctx.fillStyle = mainHex;
  ctx.fillRect(rx, ry, w, h);
  ctx.fillStyle = accentHex;
  ctx.fillRect(rx, ry, w, 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let sx = rx + 10; sx < rx + w - 8; sx += 18) {
    ctx.fillRect(sx, ry + 2, 4, h - 3);
  }
  ctx.fillStyle = '#e8eef6';
  ctx.fillRect(rx + 2, ry + 1, 2, h - 2);
  ctx.fillRect(rx + w - 4, ry + 1, 2, h - 2);
}

// 校运会标志性「院系助威战鼓」（随全场鼓点微震，瞬间点燃校运会擂台氛围）
function drawCheerWarDrum2D(ctx, cx, footY, bodyHex, frame, roarActive) {
  const beat = Math.floor(frame / (roarActive ? 5 : 11)) % 2 === 0;
  const jolt = beat ? 1 : 0;
  const x = Math.round(cx);
  const y = Math.round(footY);
  drawHd2dSoftShadow(ctx, x, y + 1, 8.5, 2.5, 0.34);
  // 木质交叉鼓架
  ctx.fillStyle = '#18121e';
  ctx.fillRect(x - 7, y - 6, 4, 6);
  ctx.fillRect(x + 3, y - 6, 4, 6);
  ctx.fillStyle = '#8c5428';
  ctx.fillRect(x - 6, y - 5, 2, 5);
  ctx.fillRect(x + 4, y - 5, 2, 5);
  // 大鼓桶身与米白鼓面（击鼓拍微膨 1px）
  const dy = y - 16 + jolt;
  ctx.fillStyle = '#18121e';
  ctx.fillRect(x - 8, dy - 1, 16, 13);
  ctx.fillStyle = bodyHex;
  ctx.fillRect(x - 7, dy, 14, 11);
  ctx.fillStyle = '#f6ecd2';
  ctx.fillRect(x - 5, dy + 1, 10, 9);
  ctx.fillStyle = '#f2c444';
  ctx.fillRect(x - 7, dy + 1, 2, 9);
  ctx.fillRect(x + 5, dy + 1, 2, 9);
  // 鼓心太极/校徽圆印
  ctx.fillStyle = bodyHex;
  ctx.fillRect(x - 2, dy + 4, 4, 3);
}

function drawEvent3StadiumBg(ctx, ev, vw, frame, fighters = []) {
  const camX = Math.floor(ev.cameraX);
  const wx = (x) => Math.round(x - camX);

  // 1. 远处原生 720p HD-2D 背景（通过 ev.backdropKey 可配置热替换，绝不写死贴图名）
  if (!drawHd2dBackdrop(ctx, ev.backdropKey || 'buaa_west_stand', vw, 0.5, BASE_HUD_H, 118, { parallax: 0 })) {
    drawBeijingSkyAndSkyline(ctx, vw, 0, frame);
  }

  const rl = wx(ev.ringLeft);
  const rr = wx(ev.ringRight);
  const rt = ev.ringTopY - ev.ringZ;
  const rb = ev.ringBottomY - ev.ringZ;
  const rw = rr - rl;
  const rh = rb - rt;

  // 2. 原生 720p HD-2D 北航 400m 条纹绿茵草坪 + 航空蓝跑道 + 擂台柔和环境光投影
  drawHd2dStadiumFieldGround(ctx, vw, rl, rr, rt, rb);

  // 检测场上重击/击飞/必杀/KO，触发持续 42 帧的全场方阵同频沸腾欢呼
  const triggerRoarNow = fighters.some((f) => !f.eliminated && (f.state === 'knockback' || f.state === 'ko' || f.state === 'special'));
  if (triggerRoarNow) ev._crowdRoarTimer = 42;
  else if ((ev._crowdRoarTimer || 0) > 0) ev._crowdRoarTimer--;
  const roarActive = (ev._crowdRoarTimer || 0) > 0;

  // 2.2 台下左右整齐「院系助威方阵 + 高举助威横幅 + 赛场广告围挡 + 前排领操啦啦队」
  const colSpacing = 16;
  const leftEnd = rl - 14;
  const leftStart = 8;
  const leftW = Math.max(0, leftEnd - leftStart);
  const leftCols = Math.max(3, Math.min(8, Math.floor(leftW / colSpacing)));

  const rightStart = rr + 14;
  const rightEnd = vw - 8;
  const rightW = Math.max(0, rightEnd - rightStart);
  const rightCols = Math.max(3, Math.min(8, Math.floor(rightW / colSpacing)));

  // (a) 后排高举院系助威横幅（位于草坪方阵后上方，不遮挡中央西看台大字）
  if (leftW >= 64) {
    drawCheeringBanner2D(ctx, leftEnd - Math.min(leftW * 0.48, 46), 149, '#1e54ab', '#f4c84b', '北航凌云 · 加油', frame, roarActive);
  }
  if (rightW >= 64) {
    drawCheeringBanner2D(ctx, rightStart + Math.min(rightW * 0.48, 46), 149, '#b83238', '#f4c84b', '热血争霸 · 必胜', frame, roarActive);
  }

  // (b) 第一排（后排 y=150）与第二排（中排 y=164）整齐错位院系方阵：全员面朝擂台，同频掀起人浪
  for (let row = 0; row < 2; row++) {
    const rowY = row === 0 ? 150 : 164;
    const rowShift = row === 0 ? 0 : 7;
    for (let c = 0; c < leftCols; c++) {
      const sx = leftEnd - 6 - c * colSpacing - rowShift;
      if (sx < leftStart + 4) continue;
      drawSquadMember2D(ctx, sx, rowY, 'left', c + row * 2, c, row, frame, roarActive);
    }
    for (let c = 0; c < rightCols; c++) {
      const sx = rightStart + 6 + c * colSpacing + rowShift;
      if (sx > rightEnd - 4) continue;
      drawSquadMember2D(ctx, sx, rowY, 'right', c + row * 2, c, row, frame, roarActive);
    }
  }

  // (c) 草坪与跑道分界线处的整齐赛场围挡板
  drawCourtsideBarrier2D(ctx, leftStart, leftEnd + 2, 166, '#1e54ab', '#f2c444');
  drawCourtsideBarrier2D(ctx, rightStart - 2, rightEnd, 166, '#b83238', '#f2c444');

  // (d) 围挡前方跑道上的「院系助威战鼓 + 2对同频领操啦啦队」（击鼓带节奏，全方阵同频呼应）
  const leadBounce = Math.floor(frame / (roarActive ? 5 : 11)) % 2;
  if (leftW >= 68) {
    drawCheerWarDrum2D(ctx, leftEnd - 60, 185, '#1e54ab', frame, roarActive);
  }
  if (rightW >= 68) {
    drawCheerWarDrum2D(ctx, rightStart + 60, 185, '#b83238', frame, roarActive);
  }
  for (let i = 0; i < 2; i++) {
    const lx = leftEnd - 12 - i * 22;
    if (lx > leftStart + 10) {
      drawHd2dSoftShadow(ctx, lx, 186, 6.2, 2.1, 0.30);
      drawOrigCheerleader2D(ctx, lx, 185 - leadBounce * (roarActive ? 3 : 2), i === 0 ? 1 : 2, false, 0.90);
    }
    const rx = rightStart + 12 + i * 22;
    if (rx < rightEnd - 10) {
      drawHd2dSoftShadow(ctx, rx, 186, 6.2, 2.1, 0.30);
      drawOrigCheerleader2D(ctx, rx, 185 - leadBounce * (roarActive ? 3 : 2), i === 0 ? 1 : 2, true, 0.90);
    }
  }

  // ---- 3. 中央高台格斗擂台本体（露天三道围绳 + 台内走位执裁主裁判）----
  // 3.1 4 根原版高清绿色螺旋钢柱支腿（立在台底）
  const legXs = [rl + 10, rl + Math.round(rw * 0.35), rl + Math.round(rw * 0.65), rr - 10];
  for (const lx of legXs) {
    if (!drawOrigHdCell(ctx, 'ev3Green', 'ev3_green_spiral_leg', lx - 6, rb + 9, 12, 22)) {
      ctx.fillStyle = '#208844'; ctx.fillRect(lx - 3, rb + 10, 6, 20);
    }
  }

  // 3.2 暖珊瑚擂台高台台面
  ctx.fillStyle = '#22262c'; ctx.fillRect(rl - 1, rt - 1, rw + 2, rh + 14);
  if (!tileOrigHdHorizontal(ctx, 'ev2Pink', 'ev3_pink_mat', rl, rt, rw, rh, 64, 0)) {
    ctx.fillStyle = '#d8889c'; ctx.fillRect(rl, rt, rw, rh);
  }
  ctx.strokeStyle = '#923d54'; ctx.lineWidth = 2; ctx.strokeRect(rl + 1, rt + 1, rw - 2, rh - 2);
  ctx.strokeStyle = 'rgba(255, 246, 248, 0.48)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(rl + rw * 0.5, rt + rh * 0.5, 28, 12, 0, 0, Math.PI * 2); ctx.stroke();

  // 3.3 复刻原版 EV3 高台空间语义：后侧金框护栏 + 左右两侧高耸绿色菱形铁丝网护墙（ev3_green_chainlink）+ 前缘敞开无绳断崖
  if ((ev._ropeBounceTimer || 0) > 0) ev._ropeBounceTimer--;
  const fenceJolt = (ev._ropeBounceTimer || 0) > 0 ? ((ev._ropeBounceTimer % 2 === 0 ? 1.5 : -1.5)) : 0;
  // (a) 后沿金黄实心看台护墙与三道顶栏
  ctx.fillStyle = '#18121e';
  ctx.fillRect(rl + 2, rt - 16, rw - 4, 16);
  ctx.fillStyle = '#d89e28';
  ctx.fillRect(rl + 4, rt - 14, rw - 8, 12);
  ctx.fillStyle = '#ffe270';
  ctx.fillRect(rl + 4, rt - 14, rw - 8, 3);
  ctx.fillStyle = '#9c6814';
  ctx.fillRect(rl + 4, rt - 5, rw - 8, 3);

  // (b) 左右两侧原版高大绿色菱形铁丝网护墙（覆盖 yMin .. yMax - fenceFrontGap，撞网微震反弹；最前侧留出原版敞口）
  const fenceFrontY = rb - (ev.fenceFrontGap ?? 10);
  const fenceTopY = rt - 30;
  const fenceSpanH = Math.max(24, fenceFrontY - fenceTopY);
  for (const [fxBase, isRight] of [[rl - 2, false], [rr - 10, true]]) {
    const fx = Math.round(fxBase + (isRight ? fenceJolt : -fenceJolt));
    const fw = 12;
    // 透空铁丝网背框与原版绿网贴图
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, fenceTopY, fw, fenceSpanH);
    ctx.clip();
    if (!drawOrigHdCell(ctx, 'ev3Green', 'ev3_green_chainlink', fx, fenceTopY, fw, fenceSpanH, isRight)) {
      ctx.strokeStyle = '#38c858';
      ctx.lineWidth = 1;
      for (let gy = fenceTopY - 12; gy < fenceFrontY + 12; gy += 6) {
        ctx.beginPath();
        ctx.moveTo(fx, gy); ctx.lineTo(fx + fw, gy + 8);
        ctx.moveTo(fx + fw, gy); ctx.lineTo(fx, gy + 8);
        ctx.stroke();
      }
    }
    ctx.restore();
    // 前后两根原版粗壮绿色钢管立柱
    for (const postX of [isRight ? fx + fw - 4 : fx, isRight ? fx : fx + fw - 4]) {
      ctx.fillStyle = '#14101a'; ctx.fillRect(postX - 1, fenceTopY - 1, 5, fenceSpanH + 2);
      ctx.fillStyle = '#1f8c3c'; ctx.fillRect(postX, fenceTopY, 3, fenceSpanH);
      ctx.fillStyle = '#6ef28c'; ctx.fillRect(postX + 1, fenceTopY, 1, fenceSpanH);
    }
  }

  // 3.4 台内专属白衣墨镜主裁判（站在台子里后沿执裁，智能走位至交战团侧后方观察）
  const activeFs = fighters.filter((f) => !f.eliminated);
  const ringMidX = rl + rw * 0.5;
  const avgFx = activeFs.length > 0
    ? activeFs.reduce((s, f) => s + wx(f.x), 0) / activeFs.length
    : ringMidX;
  const targetRefX = avgFx >= ringMidX
    ? Math.max(rl + 24, avgFx - 38)
    : Math.min(rr - 24, avgFx + 38);
  ev._smoothRefX = ev._smoothRefX === undefined
    ? targetRefX
    : ev._smoothRefX + (targetRefX - ev._smoothRefX) * 0.12;
  const refX = Math.round(Math.max(rl + 22, Math.min(rr - 22, ev._smoothRefX)));
  const refFootY = rt + 8;
  const refBounce = roarActive ? (Math.floor(frame / 6) % 2) * 2 : 0;
  const refFlipLeft = avgFx < refX;
  drawHd2dSoftShadow(ctx, refX, refFootY + 1, 7.5, 2.6, 0.36);
  drawOrigCheerleader2D(ctx, refX, refFootY - refBounce, 3, refFlipLeft, 0.96);

  // 3.5 前方完全敞开的高台断崖前檐（无任何前绳遮挡，复刻原版摔下前檐直接淘汰的刺激悬崖感）
  ctx.fillStyle = '#22262c'; ctx.fillRect(rl - 1, rb, rw + 2, 13);
  ctx.fillStyle = '#b44c66'; ctx.fillRect(rl, rb + 1, rw, 11);
  ctx.fillStyle = '#ffd85c'; ctx.fillRect(rl, rb, rw, 1.5);
  ctx.fillStyle = '#782c42'; ctx.fillRect(rl, rb + 10, rw, 2);
  ctx.fillStyle = '#f4ce58';
  ctx.fillRect(rl + 4, rb + 3, 3, 6);
  ctx.fillRect(rr - 7, rb + 3, 3, 6);
  ctx.fillStyle = '#fff8ec';
  ctx.font = `bold 7px ${HEITI_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('北航学院路 · 热血大运动会', rl + rw * 0.5, rb + 9.5);
}

// ======================================================
// 3. 原版 nekketsu_march.nes 全部 7 类道具/武器 16-bit 高清像素重绘
// ======================================================
function drawWeapon2D(ctx, w, sx, sy, frame, holder = null) {
  // 原版武器耐久耗尽弹飞闪烁消失
  if ((w.brokenTimer || 0) > 0 && Math.floor(w.brokenTimer / 2) % 2 === 0) return;

  const px = Math.round(sx);
  const py = Math.round(sy);
  let cellKey = 'tire';
  let dw = 18, dh = 18, oy = -14;
  const isMeleeClub = w.kind === 'stick' || w.kind === 'club' || w.kind === 'dumbbell';
  if (w.kind === 'stick') {
    cellKey = 'stick'; dw = 18; dh = 18; oy = -15;
  } else if (w.kind === 'club') {
    cellKey = 'club'; dw = 18; dh = 18; oy = -15;
  } else if (w.kind === 'dumbbell') {
    cellKey = 'dumbbell'; dw = 20; dh = 11; oy = -10;
  } else if (w.kind === 'bomb') {
    const blink = w.fuseTimer > 0 && Math.floor(frame / (w.fuseTimer < 24 ? 2 : 3)) % 2 === 0;
    cellKey = blink ? 'bomb_flash' : 'bomb_idle';
    dw = blink ? 17 : 15; dh = 18; oy = -16;
  } else if (w.kind === 'potion') {
    cellKey = 'potion'; dw = 10; dh = 19; oy = -17;
  } else if (w.kind === 'rock') {
    cellKey = 'rock'; dw = 13; dh = 12; oy = -11;
  } else {
    cellKey = 'tire'; dw = 17; dh = 20; oy = -17;
  }

  // 手持长柄器械斜扛劈砸；冰泉/爆弹/轮胎端正捧握；投掷或碎裂弹飞时全品类高速旋转
  const isSpinningFlight = (w.thrownBySlot !== null && w.kind !== 'potion') || (w.brokenTimer || 0) > 0;
  if (holder || isSpinningFlight) {
    ctx.save();
    const dir = holder ? (holder.facing >= 0 ? 1 : -1) : (w.vx >= 0 ? 1 : -1);
    let ang = 0;
    let offX = 0, offY = 0;
    if (holder) {
      if (holder.state === 'weapon_swing') {
        const maxT = holder.attackMaxTimer || 14;
        if (holder.stateTimer > maxT - 3) {
          ang = -1.25; offX = -dir * 12; offY = -8;
        } else if (holder.stateTimer >= 4) {
          ang = 0.78; offX = dir * 6; offY = 4;
        } else {
          ang = 0.35; offX = dir * 2; offY = 2;
        }
      } else if (isMeleeClub) {
        ang = -0.48; offX = -dir * 4; offY = -3;
      } else {
        // 冰泉瓶、航模爆弹、轮胎、排球端正握在胸前双手中，不再歪斜穿背
        ang = 0; offX = dir * 6; offY = -4;
      }
    } else {
      ang = (frame * (w.kind === 'tire' || w.kind === 'rock' ? 0.38 : 0.52)) % (Math.PI * 2);
    }
    ctx.translate(px + offX, py + oy * 0.5 + offY);
    ctx.scale(dir, 1);
    ctx.rotate(ang);
    if (drawOrigHdCell(ctx, 'weapons', cellKey, -dw * 0.5, -dh * 0.5, dw, dh)) {
      ctx.restore();
      return;
    }
    ctx.restore();
  }

  if (drawOrigHdCell(ctx, 'weapons', cellKey, px - dw * 0.5, py + oy, dw, dh)) {
    return;
  }
  // 图集加载前极短瞬间的轻量占位
  ctx.fillStyle = '#18121e';
  ctx.fillRect(px - 6, py - 8, 12, 8);
  ctx.fillStyle = '#d99a4e';
  ctx.fillRect(px - 5, py - 7, 10, 6);
}

// ======================================================
// 4. 游戏大厅统一青石深海毛玻璃（HD-2D Teal-Slate Frosted Glass）原生 720p 局内 HUD 与结算面板
// ======================================================
function drawMatchHud(ctx, state, vw, frame) {
  const { ev, fighters, teamScores } = state;
  const S = RENDER_SCALE; // 3× 原生 720p 超清矢量抗锯齿渲染
  const W = vw * S;
  const H = LOGICAL_H * S;
  const topBarH = BASE_HUD_H * S; // 60px

  // 进房黑场转场（赛场区域平滑暗切）
  if (ev.roomTransitionTimer > 0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(8, 20, 28, ${Math.min(0.86, (ev.roomTransitionTimer / 14) * 0.86)})`;
    ctx.fillRect(0, topBarH, W, H - topBarH);
    ctx.restore();
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;

  // ---- 1) 顶部青石深海毛玻璃导航顶栏（对齐大厅 .nk-topbar + .nk-room-pill）----
  const topGrad = ctx.createLinearGradient(0, 0, 0, topBarH);
  topGrad.addColorStop(0, 'rgba(8, 21, 30, 0.95)');
  topGrad.addColorStop(1, 'rgba(13, 32, 44, 0.88)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, topBarH);

  // 冰青微光底部分割线（替代旧版土黄横线）
  ctx.fillStyle = 'rgba(162, 216, 236, 0.38)';
  ctx.fillRect(0, topBarH - 1.5, W, 1.5);

  const midX = Math.round(W * 0.5);
  const sec = Math.max(0, Math.ceil(ev.timerFrames / 60));
  const timeFmt = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  const lowTime = sec <= 10 && ev.timerFrames > 0;
  const pulseAlert = lowTime && (Math.floor(ev.timerFrames / 12) % 2 === 0);

  // 中央时间胶囊（.nk-room-pill）
  const pillW = 152;
  const pillH = 34;
  const pillX = Math.round(midX - pillW * 0.5);
  const pillY = Math.round((topBarH - pillH) * 0.5);
  nkRoundRect(ctx, pillX, pillY, pillW, pillH, 17);
  ctx.fillStyle = pulseAlert ? 'rgba(68, 20, 26, 0.90)' : 'rgba(10, 26, 36, 0.88)';
  ctx.fill();
  ctx.strokeStyle = pulseAlert ? 'rgba(246, 128, 120, 0.78)' : 'rgba(162, 220, 242, 0.52)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 胶囊左侧呼吸状态指示灯（对齐大厅 .nk-room-dot）
  const dotX = pillX + 20;
  const dotY = pillY + pillH * 0.5;
  ctx.beginPath();
  ctx.arc(dotX, dotY, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = lowTime ? '#f06b59' : '#52e088';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dotX, dotY, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = lowTime ? 'rgba(240, 107, 89, 0.24)' : 'rgba(82, 224, 136, 0.22)';
  ctx.fill();

  ctx.fillStyle = lowTime ? (pulseAlert ? '#ffb4ae' : '#ffe888') : '#eaf7ff';
  ctx.font = `700 15px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`时间  ${timeFmt}`, midX + 7, dotY + 0.5);

  // ---- 2) 底部居中 4 人状态坞（对齐大厅 .nk-glass-panel + .nk-room-slot 青石毛玻璃卡片）----
  const dockMaxLogicalW = Math.min(236, vw - 12);
  const dockW = Math.round(dockMaxLogicalW * S);
  const dockH = 104; // 约 34.6 逻辑像素，完全位于 y=202..240 安全底栏区内，零遮挡赛道且两侧不碰触屏键
  const dockX = Math.round((W - dockW) * 0.5);
  const dockY = H - dockH - 4;
  const padX = 10;
  const padY = 8;
  const gap = 8;
  const cardW = Math.floor((dockW - padX * 2 - gap * 3) / 4);
  const actualDockW = cardW * 4 + gap * 3 + padX * 2;
  const actualDockX = Math.round((W - actualDockW) * 0.5);

  // 外层毛玻璃坞投影 + 青石渐变底板 + 冰青外框 + 顶缘高光丝
  nkRoundRect(ctx, actualDockX, dockY + 3, actualDockW, dockH, 10);
  ctx.fillStyle = 'rgba(2, 10, 16, 0.46)';
  ctx.fill();

  nkRoundRect(ctx, actualDockX, dockY, actualDockW, dockH, 10);
  const dockGrad = ctx.createLinearGradient(0, dockY, 0, dockY + dockH);
  dockGrad.addColorStop(0, 'rgba(19, 45, 59, 0.90)');
  dockGrad.addColorStop(1, 'rgba(11, 27, 38, 0.96)');
  ctx.fillStyle = dockGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(162, 216, 236, 0.48)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  nkRoundRect(ctx, actualDockX + 1.5, dockY + 1.5, actualDockW - 3, dockH - 3, 8.5);
  ctx.strokeStyle = 'rgba(214, 244, 255, 0.10)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const cardY = dockY + padY;
  const cardH = dockH - padY * 2; // 88px
  const spAllowed = isSpecialAllowedInEvent(ev);

  for (let i = 0; i < fighters.length; i++) {
    const f = fighters[i];
    const team = TEAM_STYLES[f.teamId] || TEAM_STYLES[0];
    const cx = actualDockX + padX + i * (cardW + gap);
    const is1P = Boolean(f.isHuman);

    // 选手席位卡底板（1P 对应大厅 .nk-room-slot.is-host 暖金冰青席，2P-4P 对应标准青石毛玻璃席）
    nkRoundRect(ctx, cx, cardY, cardW, cardH, 7);
    const cGrad = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
    if (is1P) {
      cGrad.addColorStop(0, 'rgba(38, 82, 104, 0.72)');
      cGrad.addColorStop(0.35, 'rgba(24, 54, 70, 0.80)');
      cGrad.addColorStop(1, 'rgba(13, 32, 44, 0.92)');
    } else {
      cGrad.addColorStop(0, 'rgba(18, 44, 58, 0.66)');
      cGrad.addColorStop(1, 'rgba(10, 25, 35, 0.90)');
    }
    ctx.fillStyle = cGrad;
    ctx.fill();

    // 卡片顶部微柔聚光洗光（与大厅 .nk-room-slot 顶部径向洗光一致）
    ctx.save();
    nkRoundRect(ctx, cx, cardY, cardW, cardH, 7);
    ctx.clip();
    const washGrad = ctx.createLinearGradient(0, cardY, 0, cardY + 28);
    washGrad.addColorStop(0, is1P ? 'rgba(255, 232, 152, 0.16)' : 'rgba(132, 224, 255, 0.11)');
    washGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = washGrad;
    ctx.fillRect(cx, cardY, cardW, 28);
    ctx.restore();

    nkRoundRect(ctx, cx, cardY, cardW, cardH, 7);
    ctx.strokeStyle = is1P ? 'rgba(255, 224, 128, 0.68)' : 'rgba(160, 218, 240, 0.36)';
    ctx.lineWidth = is1P ? 1.5 : 1.25;
    ctx.stroke();

    // 第 1 行：队伍色圆点/星标 + 角色名 + 右侧得分
    const padIn = 8;
    const row1Y = cardY + 15;
    let nameLeftX = cx + padIn;
    if (!is1P) {
      ctx.beginPath();
      ctx.arc(cx + padIn + 3.5, row1Y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = team.color || '#5ec8f8';
      ctx.fill();
      nameLeftX += 10;
    }

    ctx.fillStyle = is1P ? '#ffe888' : '#eaf6fc';
    ctx.font = `700 13px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const shortName = (f.displayName || '选手').slice(0, 5);
    ctx.fillText(is1P ? `★${shortName}` : shortName, nameLeftX, row1Y);

    ctx.fillStyle = '#ffd458';
    ctx.font = `700 12.5px ${UI_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${teamScores[f.teamId] ?? 0}分`, cx + cardW - padIn, row1Y);

    // 第 2~3 行：原版 FC 亮牌状态（淘汰 / GOAL / 出房顺位）或 血条 + 必杀蓄力状态栏
    const innerX = cx + padIn;
    const innerW = cardW - padIn * 2;
    const badgeY = cardY + 28;
    const badgeH = 52;

    if (f.eliminated) {
      nkRoundRect(ctx, innerX, badgeY, innerW, badgeH, 5);
      ctx.fillStyle = 'rgba(92, 26, 36, 0.58)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 140, 148, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const rkTxt = ev.eventId === 3 && f.eliminatedRank ? `第 ${f.eliminatedRank} 名` : '淘  汰';
      ctx.fillStyle = '#ffb8bc';
      ctx.font = `700 16px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(rkTxt, innerX + innerW * 0.5, badgeY + 20);

      ctx.fillStyle = '#e2bcc0';
      ctx.font = `600 11px ${UI_FONT}`;
      ctx.fillText(ev.eventId === 3 ? '擂台出局' : '体力耗尽', innerX + innerW * 0.5, badgeY + 39);
    } else if (f.finished && f.finishOrder > 0) {
      const isFirst = f.finishOrder === 1;
      nkRoundRect(ctx, innerX, badgeY, innerW, badgeH, 5);
      ctx.fillStyle = isFirst ? 'rgba(82, 62, 18, 0.56)' : 'rgba(18, 62, 54, 0.56)';
      ctx.fill();
      ctx.strokeStyle = isFirst ? 'rgba(255, 224, 122, 0.68)' : 'rgba(116, 236, 176, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = isFirst ? '#ffe888' : '#94f4c0';
      ctx.font = `700 15.5px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`第 ${f.finishOrder} 名`, innerX + innerW * 0.5, badgeY + 19);
      ctx.fillStyle = '#dff6fc';
      ctx.font = `600 11px ${UI_FONT}`;
      ctx.fillText('GOAL 冲线!', innerX + innerW * 0.5, badgeY + 38);
    } else if (f.roomExited && f.roomExitOrder > 0) {
      const isFirst = f.roomExitOrder === 1;
      const bonus = [4, 2, 1, 0][f.roomExitOrder - 1] ?? 0;
      nkRoundRect(ctx, innerX, badgeY, innerW, badgeH, 5);
      ctx.fillStyle = isFirst ? 'rgba(82, 62, 18, 0.54)' : 'rgba(18, 56, 76, 0.58)';
      ctx.fill();
      ctx.strokeStyle = isFirst ? 'rgba(255, 224, 122, 0.66)' : 'rgba(138, 228, 255, 0.54)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = isFirst ? '#ffe888' : '#9ee8ff';
      ctx.font = `700 15px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`第${f.roomExitOrder}顺位`, innerX + innerW * 0.5, badgeY + 19);
      ctx.fillStyle = '#d4eef8';
      ctx.font = `600 11px ${UI_FONT}`;
      ctx.fillText(bonus > 0 ? `过房 +${bonus}分` : '等待切房', innerX + innerW * 0.5, badgeY + 38);
    } else {
      // 血量槽（青石深渊底槽 + 大厅翡翠绿渐变血条 + 高清白字）
      const hpRatio = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
      const dangerPulse = hpRatio <= 0.25 && f.hp > 0 && Math.floor(frame / 5) % 2 === 0;
      const hpY = cardY + 29;
      const hpH = spAllowed ? 19 : 23;

      nkRoundRect(ctx, innerX, hpY, innerW, hpH, 4.5);
      ctx.fillStyle = 'rgba(7, 18, 26, 0.90)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(154, 210, 232, 0.26)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const hpFillW = Math.round((innerW - 2) * hpRatio);
      if (hpFillW > 0) {
        nkRoundRect(ctx, innerX + 1, hpY + 1, Math.max(4, hpFillW), hpH - 2, 3.5);
        const hpGrad = ctx.createLinearGradient(0, hpY, 0, hpY + hpH);
        if (hpRatio > 0.45) {
          hpGrad.addColorStop(0, '#62e296');
          hpGrad.addColorStop(1, '#3bc274');
        } else if (hpRatio > 0.25) {
          hpGrad.addColorStop(0, '#fad668');
          hpGrad.addColorStop(1, '#e2ac34');
        } else if (dangerPulse) {
          hpGrad.addColorStop(0, '#ffe484');
          hpGrad.addColorStop(1, '#f49842');
        } else {
          hpGrad.addColorStop(0, '#fb7c6b');
          hpGrad.addColorStop(1, '#df483a');
        }
        ctx.fillStyle = hpGrad;
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(4, 14, 20, 0.72)';
      ctx.font = `700 12px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.ceil(f.hp)}/${f.maxHp}`, innerX + innerW * 0.5, hpY + hpH * 0.5 + 1.5);
      ctx.fillStyle = '#f6fcff';
      ctx.fillText(`${Math.ceil(f.hp)}/${f.maxHp}`, innerX + innerW * 0.5, hpY + hpH * 0.5 + 0.5);

      if (!spAllowed) {
        // 赛事 0/1/2 原版规则禁用个人必杀：显示清爽青雾规则胶囊
        const pillSubY = cardY + 57;
        nkRoundRect(ctx, innerX, pillSubY, innerW, 21, 4);
        ctx.fillStyle = 'rgba(8, 22, 32, 0.62)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(150, 208, 232, 0.20)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = is1P ? '#9ed6ec' : '#82b4ca';
        ctx.font = `600 11.5px ${UI_FONT}`;
        ctx.textAlign = 'center';
        const modeSub = is1P
          ? '原版 · 禁必杀'
          : (ev.eventId === 0 ? '越野竞速' : ev.eventId === 1 ? '障碍闯关' : '爬杆夺球');
        ctx.fillText(modeSub, innerX + innerW * 0.5, pillSubY + 11);
      } else {
        // 格斗擂台赛（EV3）：必杀能量细轨 + 触发条件提示
        const sk = SPECIAL_SKILLS[f.pvpSkillId] || SPECIAL_SKILLS.dragon_feet;
        const charging = (f.chargeFrames || 0) > 0;
        const chargeRatio = Math.min(1, (f.chargeFrames || 0) / SPECIAL_CHARGE_FRAMES);
        const cdRatio = f.specialMaxCdFrames > 0 ? 1 - f.specialCdFrames / f.specialMaxCdFrames : 1;
        const condNow = f.specialCdFrames === 0
          ? evaluateSpecialCondition(f, ev, { left: false, right: false })
          : { conditionMet: false };

        const spBarY = cardY + 52;
        const spBarH = 8;
        nkRoundRect(ctx, innerX, spBarY, innerW, spBarH, 4);
        ctx.fillStyle = 'rgba(7, 18, 26, 0.88)';
        ctx.fill();

        const ratio = charging ? chargeRatio : Math.max(0, Math.min(1, cdRatio));
        const spFillW = Math.round(innerW * ratio);
        if (spFillW > 0) {
          nkRoundRect(ctx, innerX, spBarY, Math.max(4, spFillW), spBarH, 4);
          if (charging) {
            ctx.fillStyle = chargeRatio >= 1 ? ((Math.floor(frame / 4) % 2 === 0) ? '#ffffff' : '#ffe888') : '#5ef2ff';
          } else {
            ctx.fillStyle = f.specialCdFrames === 0
              ? (condNow.conditionMet ? (Math.floor(frame / 6) % 2 === 0 ? '#fff6a8' : '#ffd858') : (sk.color || '#5ec8f8'))
              : '#4a7c9b';
          }
          ctx.fill();
        }

        ctx.fillStyle = charging
          ? (chargeRatio >= 1 ? '#ffe888' : '#8ef4ff')
          : f.specialCdFrames === 0
            ? (condNow.conditionMet ? '#ffe888' : '#cbeaf8')
            : '#89aebf';
        ctx.font = `600 11.5px ${UI_FONT}`;
        ctx.textAlign = 'left';
        const statusTxt = charging
          ? (chargeRatio >= 1 ? '蓄力满 · 松开!' : '蓄力中…')
          : f.specialCdFrames > 0
            ? `${sk.shortName} ${(f.specialCdFrames / 60).toFixed(1)}s`
            : (condNow.conditionMet ? `${sk.shortName} 可发!` : sk.conditionShort);
        ctx.fillText(statusTxt, innerX + 1, cardY + 72);
      }
    }
  }

  ctx.restore();
}

function sortMatchStandings(fighters, teamScores) {
  return [...fighters].sort((a, b) => {
    const sa = teamScores[a.teamId] ?? 0;
    const sb = teamScores[b.teamId] ?? 0;
    if (sb !== sa) return sb - sa;
    const fa = a.finishOrder > 0 ? a.finishOrder : 99;
    const fb = b.finishOrder > 0 ? b.finishOrder : 99;
    if (fa !== fb) return fa - fb;
    if ((b.koCount || 0) !== (a.koCount || 0)) return (b.koCount || 0) - (a.koCount || 0);
    if ((b.hp || 0) !== (a.hp || 0)) return (b.hp || 0) - (a.hp || 0);
    return a.slot - b.slot;
  });
}

// 矢量六角/盾形名次徽章
function drawRankShield2D(ctx, cx, cy, r, rankIdx) {
  const palettes = [
    { top: '#ffe888', mid: '#e2a82e', bot: '#9a6814', stroke: '#fff4c2', num: '#1a1204' }, // 1st Gold
    { top: '#eef8ff', mid: '#8fc6e0', bot: '#467490', stroke: '#ffffff', num: '#0c2030' }, // 2nd Ice-Silver
    { top: '#ffd8a8', mid: '#d08448', bot: '#7d441e', stroke: '#ffe8cc', num: '#1e1006' }, // 3rd Warm-Bronze
    { top: '#78acc6', mid: '#3a6882', bot: '#1e3c4e', stroke: '#a8d4ea', num: '#e8f6ff' }, // 4th Teal-Slate
  ];
  const pal = palettes[rankIdx] || palettes[3];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.88, cy - r * 0.48);
  ctx.lineTo(cx + r * 0.80, cy + r * 0.44);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.80, cy + r * 0.44);
  ctx.lineTo(cx - r * 0.88, cy - r * 0.48);
  ctx.closePath();

  const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  g.addColorStop(0, pal.top);
  g.addColorStop(0.52, pal.mid);
  g.addColorStop(1, pal.bot);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = pal.stroke;
  ctx.lineWidth = Math.max(1.2, r * 0.085);
  ctx.stroke();

  // 内层细菱形微光高光
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.72);
  ctx.lineTo(cx + r * 0.62, cy - r * 0.34);
  ctx.lineTo(cx, cy - r * 0.02);
  ctx.lineTo(cx - r * 0.62, cy - r * 0.34);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.fill();

  ctx.fillStyle = pal.num;
  ctx.font = `900 ${Math.round(r * 0.98)}px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(rankIdx + 1), cx, cy + r * 0.06);
  ctx.restore();
}

function drawOverlayCards(ctx, state, vw, frame) {
  const { screen, ev, fighters, teamScores, eventStartScores, resultEnterFrame, isCupMode } = state;
  const S = RENDER_SCALE;
  const W = vw * S;
  const H = LOGICAL_H * S;

  // 0. 终场哨响 1.6 秒赛场高光横幅（1:1 统一大厅 .nk-glass-panel 青石深海毛玻璃风格，零模糊 Emoji）
  if (screen === 'playing' && ev && ev.eventDone) {
    const maxT = ev.eventDoneMaxTimer || 105;
    const elapsed = Math.max(0, maxT - (ev.eventDoneTimer || 0));
    const pop = Math.min(1, elapsed / 8);
    const ranked = sortMatchStandings(fighters, teamScores);
    const myIdx = Math.max(0, ranked.findIndex((f) => f.isHuman));
    const myRank = myIdx + 1;
    const myFighter = ranked[myIdx] || fighters[0];
    const myScore = myFighter ? (teamScores[myFighter.teamId] ?? 0) : 0;
    const rankColors = ['#ffe888', '#eaf6ff', '#ffd4a0', '#9fd0ec'];
    const rkCol = rankColors[myIdx] || '#ffe888';

    const bw = Math.min(W - 80, 760);
    const bh = 166;
    const bx = Math.round((W - bw) * 0.5);
    const by = 178;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.translate(W * 0.5, by + bh * 0.5);
    ctx.scale(0.90 + 0.10 * pop, 0.82 + 0.18 * pop);
    ctx.translate(-W * 0.5, -(by + bh * 0.5));

    nkRoundRect(ctx, bx, by + 8, bw, bh, 6);
    ctx.fillStyle = 'rgba(2, 10, 16, 0.56)';
    ctx.fill();

    nkRoundRect(ctx, bx, by, bw, bh, 6);
    const bgGrad = ctx.createLinearGradient(0, by, 0, by + bh);
    bgGrad.addColorStop(0, 'rgba(19, 45, 59, 0.94)');
    bgGrad.addColorStop(1, 'rgba(11, 27, 38, 0.97)');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    ctx.save();
    nkRoundRect(ctx, bx, by, bw, bh, 6);
    ctx.clip();
    const headGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
    headGrad.addColorStop(0, 'rgba(24, 62, 84, 0.96)');
    headGrad.addColorStop(0.5, 'rgba(30, 76, 102, 0.96)');
    headGrad.addColorStop(1, 'rgba(14, 38, 52, 0.96)');
    ctx.fillStyle = headGrad;
    ctx.fillRect(bx, by, bw, 44);
    ctx.fillStyle = 'rgba(162, 220, 242, 0.34)';
    ctx.fillRect(bx, by + 43, bw, 1);
    // 顶部微光高光线
    ctx.fillStyle = 'rgba(220, 246, 255, 0.16)';
    ctx.fillRect(bx, by + 1, bw, 1);
    ctx.restore();

    nkRoundRect(ctx, bx, by, bw, bh, 6);
    ctx.strokeStyle = 'rgba(162, 218, 240, 0.56)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#eaf8ff';
    ctx.font = `700 19px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`FINISH  ·  ${ev.eventDoneReason || '比赛结束'}`, W * 0.5, by + 23);

    // 居中动态排版：矢量盾徽 + 第X名 | 分数（无论 5 分还是 240 分皆严格水平居中）
    ctx.font = `800 36px ${UI_FONT}`;
    const rankStr = `第 ${myRank} 名`;
    const scoreStr = `${myScore} 分`;
    const rankW = ctx.measureText(rankStr).width;
    const scoreW = ctx.measureText(scoreStr).width;
    const shieldR = 23;
    const groupW = shieldR * 2 + 16 + rankW + 26 + 2 + 26 + scoreW;
    const startX = Math.round(W * 0.5 - groupW * 0.5);

    drawRankShield2D(ctx, startX + shieldR, by + 98, shieldR, myIdx);
    ctx.fillStyle = rkCol;
    ctx.font = `800 36px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(rankStr, startX + shieldR * 2 + 16, by + 98);

    const divX = Math.round(startX + shieldR * 2 + 16 + rankW + 26);
    ctx.fillStyle = 'rgba(162, 218, 240, 0.38)';
    ctx.fillRect(divX, by + 78, 2, 40);

    ctx.fillStyle = '#ffe888';
    ctx.font = `800 36px ${UI_FONT}`;
    ctx.fillText(scoreStr, divX + 28, by + 98);

    const progRatio = Math.max(0, Math.min(1, 1 - (ev.eventDoneTimer || 0) / maxT));
    nkRoundRect(ctx, bx + 44, by + bh - 22, bw - 88, 7, 3.5);
    ctx.fillStyle = 'rgba(7, 18, 26, 0.86)';
    ctx.fill();
    if (progRatio > 0) {
      nkRoundRect(ctx, bx + 44, by + bh - 22, Math.max(8, (bw - 88) * progRatio), 7, 3.5);
      const pg = ctx.createLinearGradient(bx + 44, 0, bx + bw - 44, 0);
      pg.addColorStop(0, '#36b8e0');
      pg.addColorStop(1, '#7cf4c0');
      ctx.fillStyle = pg;
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 原版 FC 风格无遮挡发令倒计时：3 → 2 → 1 → GO!（无黑框、无多余文字，直透晴朗赛场）
  if (screen === 'playing' && ev && (ev.countdownFrames > 0 || (ev.goFlashFrames || 0) > 0)) {
    const isGo = ev.countdownFrames <= 0;
    const cd = ev.countdownFrames;
    const label = isGo ? 'GO!' : cd > 64 ? '3' : cd > 32 ? '2' : '1';
    const beatRem = isGo ? (ev.goFlashFrames || 0) : ((cd - 1) % 32);
    const beatMax = isGo ? 26 : 32;
    const popScale = 1 + Math.max(0, (beatRem - (beatMax - 7)) / 7) * 0.22;
    const fadeAlpha = isGo && beatRem < 8 ? beatRem / 8 : 1;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = fadeAlpha;
    ctx.translate(Math.round(W * 0.5), 228);
    ctx.scale(popScale, popScale);
    ctx.font = `900 ${isGo ? 72 : 78}px "Arial Black", "Impact", ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    ctx.fillStyle = 'rgba(8, 20, 28, 0.88)';
    ctx.fillText(label, 5, 7);
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(8, 22, 32, 0.94)';
    ctx.strokeText(label, 0, 0);

    const grad = ctx.createLinearGradient(0, -36, 0, 36);
    if (isGo) {
      grad.addColorStop(0, '#e8fff2');
      grad.addColorStop(0.5, '#68f4a2');
      grad.addColorStop(1, '#26c46e');
    } else {
      grad.addColorStop(0, '#fff9c4');
      grad.addColorStop(0.55, '#ffd44c');
      grad.addColorStop(1, '#eb8424');
    }
    ctx.fillStyle = grad;
    ctx.fillText(label, 0, 0);
    ctx.restore();
    return;
  }

  // 兼容兜底：若外部直接置为 event_intro，绝不绘制大段说明弹窗，仅显示极简「开始」字样
  if (screen === 'event_intro' && ev) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.font = `800 44px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(8, 22, 32, 0.92)';
    ctx.strokeText('▶ 点击开始', W * 0.5, 258);
    ctx.fillStyle = '#ffe888';
    ctx.fillText('▶ 点击开始', W * 0.5, 258);
    ctx.restore();
    return;
  }

  // 单项结束 / 四项总决赛【与游戏大厅 1:1 统一的青石深海毛玻璃聚光颁奖台 + 积分明细结算面板】（原生 720p 超清渲染）
  if (screen === 'event_result' || screen === 'cup_result') {
    const topBarH = BASE_HUD_H * S;
    const stageH = (LOGICAL_H - BASE_HUD_H - BOTTOM_HUD_H) * S;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;

    // 柔和深海暗幕遮罩（保留四周若隐若现的北航实景赛场氛围）
    const veilGrad = ctx.createRadialGradient(W * 0.5, topBarH + stageH * 0.48, 60, W * 0.5, topBarH + stageH * 0.5, W * 0.62);
    veilGrad.addColorStop(0, 'rgba(5, 16, 25, 0.64)');
    veilGrad.addColorStop(1, 'rgba(3, 10, 16, 0.84)');
    ctx.fillStyle = veilGrad;
    ctx.fillRect(0, topBarH, W, stageH + 16);

    const elapsed = Math.max(0, frame - (resultEnterFrame || 0));
    const countRoll = Math.min(1, elapsed / 24);
    const unlocked = elapsed >= 48;

    const ranked = sortMatchStandings(fighters, teamScores);
    const myIdx = Math.max(0, ranked.findIndex((f) => f.isHuman));
    const myRank = myIdx + 1;
    const myF = ranked[myIdx] || fighters[0];
    const myScore = myF ? (teamScores[myF.teamId] ?? 0) : 0;
    const shownMyScore = Math.round(myScore * (0.25 + 0.75 * countRoll));
    const topScore = ranked[0] ? (teamScores[ranked[0].teamId] ?? 0) : 0;
    const secondScore = ranked[1] ? (teamScores[ranked[1].teamId] ?? 0) : 0;
    const maxListScore = Math.max(1, topScore);
    const myEventGain = myF && eventStartScores ? Math.max(0, myScore - (eventStartScores[myF.teamId] || 0)) : myScore;

    const cw = Math.min(W - 44, 1060);
    const ch = 506;
    const cx = Math.round((W - cw) * 0.5);
    const cy = Math.round(topBarH + Math.max(8, (stageH - ch) * 0.5));

    // 1. 主面板外框（复刻大厅 .nk-glass-panel / .nk-ml-card：锐利 6px 圆角 + 青石深海渐变 + 冰青高光边）
    nkRoundRect(ctx, cx, cy + 10, cw, ch, 6);
    ctx.fillStyle = 'rgba(2, 9, 15, 0.58)';
    ctx.fill();

    nkRoundRect(ctx, cx, cy, cw, ch, 6);
    const panelGrad = ctx.createLinearGradient(0, cy, 0, cy + ch);
    panelGrad.addColorStop(0, 'rgba(19, 45, 59, 0.94)');
    panelGrad.addColorStop(0.55, 'rgba(13, 32, 44, 0.96)');
    panelGrad.addColorStop(1, 'rgba(9, 22, 31, 0.98)');
    ctx.fillStyle = panelGrad;
    ctx.fill();

    // 2. 顶部赛事标题横栏（带居中冰青光晕与左右对称模式胶囊，完全对齐 .nk-topbar / .nk-ml-head）
    ctx.save();
    nkRoundRect(ctx, cx, cy, cw, ch, 6);
    ctx.clip();
    const headGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy);
    headGrad.addColorStop(0, 'rgba(16, 42, 58, 0.96)');
    headGrad.addColorStop(0.5, screen === 'cup_result' ? 'rgba(34, 68, 88, 0.96)' : 'rgba(24, 62, 84, 0.96)');
    headGrad.addColorStop(1, 'rgba(14, 36, 50, 0.96)');
    ctx.fillStyle = headGrad;
    ctx.fillRect(cx, cy, cw, 50);
    // 顶部 1px 内高光 & 底部 1px 冰青分割线
    ctx.fillStyle = 'rgba(218, 244, 255, 0.16)';
    ctx.fillRect(cx, cy + 1, cw, 1);
    ctx.fillStyle = 'rgba(162, 218, 240, 0.34)';
    ctx.fillRect(cx, cy + 49, cw, 1);
    ctx.restore();

    // 左侧菱形标签胶囊（加粗大字号保证任意缩放清晰锐利）
    nkRoundRect(ctx, cx + 18, cy + 11, 126, 28, 99);
    ctx.fillStyle = 'rgba(10, 28, 40, 0.84)';
    ctx.fill();
    ctx.strokeStyle = screen === 'cup_result' ? 'rgba(255, 224, 128, 0.62)' : 'rgba(154, 218, 242, 0.48)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = screen === 'cup_result' ? '#ffe888' : '#8ee4ff';
    ctx.font = `700 14px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(screen === 'cup_result' ? '❖ 四项总决赛' : '❖ 终场成绩单', cx + 81, cy + 25.5);

    // 右侧对称赛事进度/人数胶囊
    const rightPillTxt = screen === 'cup_result'
      ? '四项总积分'
      : isCupMode
        ? `杯赛 第${(ev?.eventId ?? 0) + 1}/4 项`
        : '单项赛 · 4人';
    nkRoundRect(ctx, cx + cw - 140, cy + 11, 122, 28, 99);
    ctx.fillStyle = 'rgba(10, 28, 40, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(154, 218, 242, 0.36)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#bfe6f8';
    ctx.font = `700 13.5px ${UI_FONT}`;
    ctx.fillText(rightPillTxt, cx + cw - 79, cy + 25.5);

    ctx.fillStyle = '#eff9ff';
    ctx.font = `700 20px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      screen === 'cup_result' ? '北航热血大运动会 · 总决赛授奖典礼' : `北航热血大运动会 · ${ev?.name || '热血赛事'}`,
      W * 0.5,
      cy + 25.5
    );

    // 3. 个人战绩头牌青石玻璃舱
    const rankMeta = [
      { accent: '#ffe478', wash: 'rgba(255, 224, 118, 0.16)', border: 'rgba(255, 224, 128, 0.56)', title: '全场冠军' },
      { accent: '#bfe8ff', wash: 'rgba(148, 220, 250, 0.15)', border: 'rgba(166, 224, 248, 0.48)', title: '全场亚军' },
      { accent: '#ffcf96', wash: 'rgba(248, 192, 124, 0.13)', border: 'rgba(244, 198, 138, 0.44)', title: '全场季军' },
      { accent: '#98cce2', wash: 'rgba(120, 192, 224, 0.11)', border: 'rgba(154, 212, 236, 0.34)', title: '再接再厉' },
    ];
    const rm = rankMeta[myIdx] || rankMeta[3];
    const heroX = cx + 20, heroY = cy + 64, heroW = cw - 40, heroH = 94;

    ctx.save();
    nkRoundRect(ctx, heroX, heroY, heroW, heroH, 5);
    const heroGrad = ctx.createLinearGradient(heroX, heroY, heroX, heroY + heroH);
    heroGrad.addColorStop(0, 'rgba(26, 62, 82, 0.72)');
    heroGrad.addColorStop(1, 'rgba(13, 32, 44, 0.88)');
    ctx.fillStyle = heroGrad;
    ctx.fill();
    ctx.clip();
    // 顶部左侧柔和聚光洗光（呼应大厅 .nk-room-slot.is-host 顶部暖光）
    const hWash = ctx.createRadialGradient(heroX + 160, heroY, 8, heroX + 160, heroY + 20, 280);
    hWash.addColorStop(0, rm.wash);
    hWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hWash;
    ctx.fillRect(heroX, heroY, heroW, heroH);
    // 左侧 4px 高光竖条
    ctx.fillStyle = rm.accent;
    ctx.fillRect(heroX, heroY, 4, heroH);
    ctx.restore();

    nkRoundRect(ctx, heroX, heroY, heroW, heroH, 5);
    ctx.strokeStyle = rm.border;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // 左侧矢量名次盾徽 + 「第 X 名」 + 「全场冠军/亚军/季军」玻璃胶囊
    drawRankShield2D(ctx, heroX + 48, heroY + heroH * 0.5, 26, myIdx);

    ctx.fillStyle = rm.accent;
    ctx.font = `800 38px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`第 ${myRank} 名`, heroX + 88, heroY + 36);

    nkRoundRect(ctx, heroX + 88, heroY + 61, 88, 24, 4);
    ctx.fillStyle = 'rgba(9, 25, 36, 0.80)';
    ctx.fill();
    ctx.strokeStyle = rm.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = rm.accent;
    ctx.font = `700 14px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(rm.title, heroX + 132, heroY + 73.5);

    ctx.fillStyle = '#c0e4f4';
    ctx.font = `700 15px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${(myF?.displayName || '北航学子').slice(0, 7)}`, heroX + 188, heroY + 73.5);

    // 中右区：大厅 .nk-achip 同款青石数据芯片组（加粗 13.5px/19px 清晰字号）
    const diffLabel = myRank === 1 ? '领先第2名' : '距第1名差';
    const diffVal = myRank === 1 ? `+${Math.max(0, myScore - secondScore)}` : `${Math.max(0, topScore - myScore)}`;
    const chips = [
      { lbl: '击倒 KO', val: `${myF?.koCount || 0} 人`, col: '#84f4c0' },
      { lbl: diffLabel, val: `${diffVal} 分`, col: myRank === 1 ? '#ffe888' : '#8ee4ff' },
    ];
    if (isCupMode && screen === 'event_result') {
      chips.unshift({ lbl: '本项得分', val: `+${myEventGain}`, col: '#ffe888' });
    }
    const chipW = 122;
    const chipH = 58;
    const chipGap = 10;
    const scoreBlockW = 186;
    const chipsRightEdge = heroX + heroW - scoreBlockW - 22;
    chips.forEach((chItem, cIdx) => {
      const chX = chipsRightEdge - (chips.length - cIdx) * chipW - (chips.length - 1 - cIdx) * chipGap;
      const chY = heroY + Math.round((heroH - chipH) * 0.5);
      nkRoundRect(ctx, chX, chY, chipW, chipH, 4);
      ctx.fillStyle = 'rgba(8, 22, 32, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(154, 212, 238, 0.30)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#9ecae0';
      ctx.font = `700 13.5px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(chItem.lbl, chX + chipW * 0.5, chY + 18);

      ctx.fillStyle = chItem.col;
      ctx.font = `800 19.5px ${UI_FONT}`;
      ctx.fillText(chItem.val, chX + chipW * 0.5, chY + 41);
    });

    // 最右总得分展示（数字与「分」主次分明 + 竖向微光分割线）
    ctx.fillStyle = 'rgba(154, 212, 238, 0.24)';
    ctx.fillRect(heroX + heroW - scoreBlockW - 8, heroY + 16, 1, heroH - 32);

    ctx.fillStyle = '#9ecae0';
    ctx.font = `700 14px ${UI_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(isCupMode ? '总积分' : '本场得分', heroX + heroW - 22, heroY + 23);

    ctx.fillStyle = '#ffe888';
    ctx.font = `800 44px ${UI_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(shownMyScore), heroX + heroW - 50, heroY + 61);
    ctx.fillStyle = '#d4eef9';
    ctx.font = `700 19px ${UI_FONT}`;
    ctx.fillText('分', heroX + heroW - 22, heroY + 67);

    // 4. 下半区左右分栏：左栏【大厅同源聚光灯玻璃领奖舞台】 + 右栏【四强成绩明细表】
    const bodyY = cy + 172;
    const bodyH = 254;
    const podW = Math.round((cw - 56) * 0.44);
    const podX = cx + 20;
    const listX = podX + podW + 16;
    const listW = cw - 40 - podW - 16;

    // 4A. 左栏舞台背板（复刻大厅 .nk-room-diorama 径向柔和舞台聚光 + 地平微光网格）
    ctx.save();
    nkRoundRect(ctx, podX, bodyY, podW, bodyH, 5);
    const stgGrad = ctx.createLinearGradient(0, bodyY, 0, bodyY + bodyH);
    stgGrad.addColorStop(0, 'rgba(16, 44, 60, 0.74)');
    stgGrad.addColorStop(0.72, 'rgba(9, 24, 35, 0.84)');
    stgGrad.addColorStop(1, 'rgba(6, 16, 24, 0.94)');
    ctx.fillStyle = stgGrad;
    ctx.fill();
    ctx.clip();

    // 顶部宽域柔和舞台径向天光（自然羽化，零生硬矩形边线）
    const beam1 = ctx.createRadialGradient(podX + podW * 0.44, bodyY - 8, 10, podX + podW * 0.44, bodyY + 120, podW * 0.56);
    beam1.addColorStop(0, 'rgba(255, 234, 160, 0.22)');
    beam1.addColorStop(0.45, 'rgba(116, 212, 245, 0.11)');
    beam1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beam1;
    ctx.fillRect(podX, bodyY, podW, bodyH);

    // 舞台底面青石微光地台线
    const floorY = bodyY + bodyH - 18;
    const flGrad = ctx.createLinearGradient(podX, floorY, podX + podW, floorY);
    flGrad.addColorStop(0, 'rgba(130, 214, 244, 0)');
    flGrad.addColorStop(0.5, 'rgba(130, 214, 244, 0.44)');
    flGrad.addColorStop(1, 'rgba(130, 214, 244, 0)');
    ctx.fillStyle = flGrad;
    ctx.fillRect(podX + 12, floorY, podW - 24, 1.5);

    // 左上角清晰舞台角标
    ctx.fillStyle = 'rgba(168, 224, 246, 0.76)';
    ctx.font = `700 13.5px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('授奖台 · AWARD STAGE', podX + 14, bodyY + 18);

    const slotsOrder = [
      { rIdx: 1, rx: 0.19, stepH: 52, topCol: 'rgba(166, 224, 248, 0.90)', bodyTop: 'rgba(42, 92, 118, 0.82)', bodyBot: 'rgba(16, 42, 58, 0.92)', border: 'rgba(166, 224, 248, 0.52)', numCol: '#dff4ff', num: '2' },
      { rIdx: 0, rx: 0.44, stepH: 76, topCol: 'rgba(255, 228, 128, 0.95)', bodyTop: 'rgba(148, 112, 36, 0.72)', bodyBot: 'rgba(48, 38, 16, 0.92)', border: 'rgba(255, 224, 128, 0.68)', numCol: '#fff2b0', num: '1' },
      { rIdx: 2, rx: 0.69, stepH: 38, topCol: 'rgba(244, 190, 134, 0.88)', bodyTop: 'rgba(98, 66, 44, 0.72)', bodyBot: 'rgba(32, 24, 22, 0.92)', border: 'rgba(240, 184, 128, 0.48)', numCol: '#ffe2be', num: '3' },
      { rIdx: 3, rx: 0.89, stepH: 22, topCol: 'rgba(116, 172, 198, 0.68)', bodyTop: 'rgba(28, 56, 74, 0.76)', bodyBot: 'rgba(12, 28, 40, 0.92)', border: 'rgba(136, 196, 222, 0.36)', numCol: '#a4cce2', num: '4' },
    ];

    for (const sp of slotsOrder) {
      const f = ranked[sp.rIdx];
      if (!f) continue;
      const sx = Math.round(podX + podW * sp.rx);
      const sw = sp.rIdx === 3 ? Math.round(podW * 0.145) : Math.round(podW * 0.215);
      const topY = floorY - sp.stepH;

      // 柔和径向羽化聚光晕
      const glowR = sp.rIdx === 0 || f.isHuman ? sw * 1.05 : sw * 0.85;
      const aura = ctx.createRadialGradient(sx, topY - 26, 4, sx, topY - 26, glowR);
      if (sp.rIdx === 0 || f.isHuman) {
        aura.addColorStop(0, 'rgba(255, 232, 146, 0.20)');
        aura.addColorStop(0.55, 'rgba(255, 224, 120, 0.06)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        aura.addColorStop(0, 'rgba(136, 218, 248, 0.11)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = aura;
      ctx.fillRect(sx - glowR, topY - 26 - glowR, glowR * 2, glowR * 2);

      // 青石发光玻璃台柱（告别扁平硬方块）
      nkRoundRect(ctx, sx - sw * 0.5, topY, sw, sp.stepH, 3);
      const pGrad = ctx.createLinearGradient(0, topY, 0, floorY);
      pGrad.addColorStop(0, sp.bodyTop);
      pGrad.addColorStop(1, sp.bodyBot);
      ctx.fillStyle = pGrad;
      ctx.fill();
      ctx.strokeStyle = sp.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 金属拉丝顶边高光条
      ctx.fillStyle = sp.topCol;
      ctx.fillRect(sx - sw * 0.5 + 1, topY + 0.5, sw - 2, 4);

      ctx.fillStyle = sp.numCol;
      ctx.font = `800 ${sp.stepH >= 32 ? 20 : 14}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sp.num, sx, topY + sp.stepH * 0.58 + (sp.stepH >= 32 ? 0 : 1));

      // 脚底椭圆柔和接触投影
      ctx.fillStyle = 'rgba(4, 12, 18, 0.42)';
      ctx.beginPath();
      ctx.ellipse(sx, topY + 2, 18, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 领奖台像素小人保持锐利整数像素渲染
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(sx, topY + 3);
      ctx.scale(0.74 * S, 0.74 * S);
      const poseState = sp.rIdx === 0 ? 'victory' : sp.rIdx === 3 ? 'crouch' : 'idle';
      drawNekketsuFighter(
        ctx,
        {
          ...f,
          facing: sp.rIdx >= 2 ? -1 : 1,
          state: poseState,
          animTimer: frame + sp.rIdx * 7,
          heldWeaponId: null,
          carryingSlot: null,
        },
        0,
        0,
        frame,
        { preview: true }
      );
      ctx.restore();

      if (f.isHuman) {
        const bob = Math.sin(frame * 0.14) * 3.5;
        const tagY = topY - 82 + bob;
        nkRoundRect(ctx, sx - 28, tagY - 13, 56, 25, 4);
        ctx.fillStyle = 'rgba(20, 48, 66, 0.94)';
        ctx.fill();
        ctx.strokeStyle = '#ffe484';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // 小三角指针精准指向玩家小人头顶
        ctx.fillStyle = '#ffe484';
        ctx.beginPath();
        ctx.moveTo(sx - 4.5, tagY + 12);
        ctx.lineTo(sx + 4.5, tagY + 12);
        ctx.lineTo(sx, tagY + 17);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffe888';
        ctx.font = `800 14.5px ${UI_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('★ 你', sx, tagY);
      }
    }
    ctx.restore();

    nkRoundRect(ctx, podX, bodyY, podW, bodyH, 5);
    ctx.strokeStyle = 'rgba(156, 214, 236, 0.34)';
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // 4B. 右栏：四强积分明细表（矢量名次盾徽 + 左侧队色/金边竖条 + 相对分值细进度条 + KO 胶囊）
    const rowGap = 64;
    const rh = 56;
    ranked.forEach((f, idx) => {
      const ry = bodyY + 2 + idx * rowGap;
      const fScore = teamScores[f.teamId] ?? 0;
      const team = TEAM_STYLES[f.teamId] || TEAM_STYLES[0];
      const scorePct = Math.max(0.06, Math.min(1, fScore / maxListScore));

      ctx.save();
      nkRoundRect(ctx, listX, ry, listW, rh, 5);
      const rGrad = ctx.createLinearGradient(listX, ry, listX, ry + rh);
      if (f.isHuman) {
        rGrad.addColorStop(0, 'rgba(38, 84, 108, 0.72)');
        rGrad.addColorStop(1, 'rgba(17, 42, 58, 0.88)');
      } else {
        rGrad.addColorStop(0, idx % 2 === 0 ? 'rgba(20, 48, 64, 0.72)' : 'rgba(14, 34, 48, 0.66)');
        rGrad.addColorStop(1, 'rgba(9, 23, 33, 0.86)');
      }
      ctx.fillStyle = rGrad;
      ctx.fill();
      ctx.clip();

      // 左侧 3.5px 辨识光条
      ctx.fillStyle = f.isHuman ? '#ffe484' : (team.color || '#5ec8f8');
      ctx.fillRect(listX, ry, 3.5, rh);

      // 底部 2.5px 相对积分进度微光轨
      ctx.fillStyle = 'rgba(6, 16, 24, 0.68)';
      ctx.fillRect(listX + 3.5, ry + rh - 3, listW - 3.5, 3);
      ctx.fillStyle = f.isHuman ? 'rgba(255, 224, 122, 0.76)' : 'rgba(98, 206, 244, 0.45)';
      ctx.fillRect(listX + 3.5, ry + rh - 3, Math.round((listW - 3.5) * scorePct), 3);
      ctx.restore();

      nkRoundRect(ctx, listX, ry, listW, rh, 5);
      ctx.strokeStyle = f.isHuman ? 'rgba(255, 224, 128, 0.72)' : 'rgba(154, 212, 236, 0.28)';
      ctx.lineWidth = f.isHuman ? 1.5 : 1;
      ctx.stroke();

      const textY = ry + rh * 0.5 - 1;
      // 统一矢量名次盾徽（1 / 2 / 3 / 4）+ 清晰「第X名」
      drawRankShield2D(ctx, listX + 28, textY, 15, idx);

      ctx.fillStyle = idx === 0 ? '#ffe888' : idx === 1 ? '#eaf6ff' : idx === 2 ? '#ffd4a0' : '#96bfd6';
      ctx.font = `700 16px ${UI_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`第${idx + 1}名`, listX + 52, textY);

      const dispName = (f.displayName || '选手').slice(0, 6);
      ctx.fillStyle = f.isHuman ? '#fff6c4' : '#eaf6fc';
      ctx.font = `700 19px ${UI_FONT}`;
      ctx.fillText(dispName, listX + 112, textY);

      if (f.isHuman) {
        const nw = ctx.measureText(dispName).width;
        nkRoundRect(ctx, listX + 120 + nw, textY - 12, 38, 24, 4);
        ctx.fillStyle = 'rgba(255, 224, 122, 0.24)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 224, 128, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#ffe888';
        ctx.font = `800 14px ${UI_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('你', listX + 139 + nw, textY + 0.5);
      }

      // 紧凑青石 KO 徽章芯片
      const koChipX = listX + listW - 186;
      nkRoundRect(ctx, koChipX, textY - 13, 72, 26, 4);
      ctx.fillStyle = 'rgba(8, 22, 32, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 210, 236, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#a8d4ea';
      ctx.font = `700 14px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`KO ${f.koCount || 0}`, koChipX + 36, textY + 0.5);

      ctx.fillStyle = f.isHuman ? '#ffe888' : '#7ee2ff';
      ctx.font = `800 22px ${UI_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${fScore} 分`, listX + listW - 16, textY);
    });

    // 5. 底部操作栏
    const footY = cy + ch - 38;
    const btnW = 254;
    const btnH = 42;
    const btnX = Math.round(W * 0.5 - btnW * 0.5);
    const btnY = Math.round(footY - btnH * 0.5);

    if (!unlocked) {
      const lockRatio = Math.min(1, elapsed / 48);
      nkRoundRect(ctx, btnX, btnY, btnW, btnH, 4);
      ctx.fillStyle = 'rgba(10, 26, 38, 0.88)';
      ctx.fill();
      if (lockRatio > 0) {
        ctx.save();
        nkRoundRect(ctx, btnX, btnY, btnW, btnH, 4);
        ctx.clip();
        const lGrad = ctx.createLinearGradient(btnX, btnY, btnX + btnW, btnY);
        lGrad.addColorStop(0, 'rgba(44, 178, 216, 0.42)');
        lGrad.addColorStop(1, 'rgba(92, 224, 248, 0.56)');
        ctx.fillStyle = lGrad;
        ctx.fillRect(btnX, btnY, Math.round(btnW * lockRatio), btnH);
        ctx.restore();
      }
      nkRoundRect(ctx, btnX, btnY, btnW, btnH, 4);
      ctx.strokeStyle = 'rgba(154, 214, 238, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#a8d4ea';
      ctx.font = `700 16px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('正在结算成绩…', W * 0.5, footY);
    } else {
      const ctaLabel =
        screen === 'cup_result'
          ? '▶  返回赛事大厅'
          : isCupMode && ev.eventId < 3
            ? '▶  进入下一项赛事'
            : '▶  返回赛事大厅';

      // 大厅 .nk-start-btn 同款发光底晕 + 青蓝渐变 + 暖金描边
      const pulse = 0.5 + 0.5 * Math.sin(frame * 0.11);
      nkRoundRect(ctx, btnX - 2, btnY - 2, btnW + 4, btnH + 4, 5);
      ctx.fillStyle = `rgba(52, 188, 232, ${(0.16 + 0.12 * pulse).toFixed(3)})`;
      ctx.fill();

      nkRoundRect(ctx, btnX, btnY, btnW, btnH, 4);
      const ctaGrad = ctx.createLinearGradient(btnX, btnY, btnX + btnW, btnY + btnH);
      ctaGrad.addColorStop(0, '#2cb2d8');
      ctaGrad.addColorStop(0.55, '#1d80a8');
      ctaGrad.addColorStop(1, '#155878');
      ctx.fillStyle = ctaGrad;
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillRect(btnX + 2, btnY + 1.5, btnW - 4, 1.5);

      nkRoundRect(ctx, btnX, btnY, btnW, btnH, 4);
      ctx.strokeStyle = '#ffe48a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 17.5px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ctaLabel, W * 0.5, footY + 0.5);

      // 按钮右侧温和操作快捷键提示（清晰 14.5px 字号 + 自动留白防窄屏裁切）
      if (cx + cw - (btnX + btnW) >= 240) {
        ctx.fillStyle = '#9ecae0';
        ctx.font = `700 14.5px ${UI_FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(isMobileTouchUI() ? '点击画面继续' : '按 空格 / 回车 或点击画面继续', btnX + btnW + 18, footY + 0.5);
      }
    }

    // 主面板外框描边最后叠绘，保证四周高光锐利干净
    nkRoundRect(ctx, cx, cy, cw, ch, 6);
    ctx.strokeStyle = 'rgba(162, 220, 242, 0.54)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }
}

// ======================================================
// 5. 主渲染器类（纯 2D 北航实景背景 + 原生 720p HD-2D 31 套全量特效层）
// ======================================================
export class BuaaNekketsuRenderer2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (this.ctx && !this.ctx.__i18nWrapped) {
      const tr2d = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__ ? window.__CAMPUS_I18N__.tr(s) : s);
      const rawFill = this.ctx.fillText.bind(this.ctx);
      const rawStroke = this.ctx.strokeText.bind(this.ctx);
      const rawMeasure = this.ctx.measureText.bind(this.ctx);
      this.ctx.fillText = (text, ...rest) => rawFill(tr2d(text), ...rest);
      this.ctx.strokeText = (text, ...rest) => rawStroke(tr2d(text), ...rest);
      this.ctx.measureText = (text) => rawMeasure(tr2d(text));
      this.ctx.__i18nWrapped = true;
    }
    this.viewW = 426;
    this.vfx = new HD2DVfxEngine();
    this.hdVfxEnabled = true;
    this._obs = null;
    this._lastFrame = -1;
    this.updateCanvasSize();
  }

  updateCanvasSize() {
    if (!this.canvas) return 426;
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : 960;
    const h = parent ? parent.clientHeight : 540;
    const aspect = w > 40 && h > 40 ? w / h : 16 / 9;
    this.viewW = Math.max(MIN_VIEW_W, Math.min(MAX_VIEW_W, Math.round(LOGICAL_H * aspect)));
    const targetW = this.viewW * RENDER_SCALE;
    const targetH = LOGICAL_H * RENDER_SCALE;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    return this.viewW;
  }

  // 纯视觉状态观察器（零改动任何游戏数值/物理，实时驱动全部 31 套 HD-2D 特效）
  _syncHd2dVfx(state, vw) {
    const { screen, ev, fighters, weapons, frame } = state;
    const W = vw * RENDER_SCALE;
    const H = LOGICAL_H * RENDER_SCALE;
    const camX = Math.floor(ev.cameraX);
    const toScrX = (wx) => (wx - camX) * RENDER_SCALE;
    const toScrY = (wy, wz = 0) => (wy - wz) * RENDER_SCALE;

    // 换项目、换房或重开时重置观察状态与残留光效
    if (!this._obs || this._obs.evRef !== ev || this._obs.prevRoomIdx !== (ev.activeRoomIdx || 0)) {
      this.vfx.clear();
      this._obs = {
        evRef: ev,
        prevRoomIdx: ev.activeRoomIdx || 0,
        prevScreen: screen,
        prevCountdown: ev.countdownFrames,
        prevBallHp: ev.ballHp,
        prevBallBroken: ev.ballBroken,
        prevGoalTriggered: false,
        prevWeaponIds: new Set(weapons.filter((w) => w.active).map((w) => w.id)),
        prevBombs: new Map(),
        fighters: fighters.map((f) => ({
          hp: f.hp, state: f.state, vz: f.vz, z: f.z, finished: f.finished,
          specialCool: 0, gimmickCool: 0,
        })),
      };
      return;
    }

    const obs = this._obs;

    // 1) 开赛倒计时已由主渲染层无遮挡像素字呈现，不叠加暗底横条
    obs.prevCountdown = ev.countdownFrames;

    // 2) 模式 2：彩球击打 & 尾刀击碎超新星
    if (ev.eventId === 2) {
      const bx = toScrX(ev.ballX);
      const by = toScrY(ev.ballY, ev.ballZ + 6);
      const footY = toScrY(ev.ballY, 0);
      if (!obs.prevBallBroken && ev.ballBroken) {
        this.vfx.triggerModeEvent('ball_break', bx, by, footY);
        this.vfx.dimTarget = 0;
      } else if (ev.ballHp < obs.prevBallHp) {
        const dmg = obs.prevBallHp - ev.ballHp;
        this.vfx.triggerModeEvent('ball_hit', bx, by, footY, { noPropOrb: true, label: `彩球 -${dmg} (+5)` });
      }
      obs.prevBallHp = ev.ballHp;
      obs.prevBallBroken = ev.ballBroken;
    }

    // 3) 模式 3 校园空投光柱 + 全模式航模爆弹引爆检测
    const curWeaponIds = new Set();
    const curBombs = new Map();
    for (const w of weapons) {
      if (!w.active) continue;
      curWeaponIds.add(w.id);
      if (w.kind === 'bomb') curBombs.set(w.id, { x: w.x, y: w.y, z: w.z });
      if (ev.eventId === 3 && !obs.prevWeaponIds.has(w.id) && frame > 140) {
        this.vfx.triggerModeEvent('airdrop_beam', toScrX(w.x), toScrY(w.y, w.z), toScrY(w.y, 0));
      }
    }
    for (const [bid, bpos] of obs.prevBombs.entries()) {
      if (!curBombs.has(bid)) {
        this.vfx.triggerBombExplode(toScrX(bpos.x), toScrY(bpos.y, bpos.z + 10), toScrY(bpos.y, 0), 86);
        this.vfx.dimTarget = 0;
      }
    }
    obs.prevWeaponIds = curWeaponIds;
    obs.prevBombs = curBombs;

    // 4) 逐选手检测（仅针对当前同房间的可见选手触发画面特效）
    const activeRmVfx = ev.activeRoomIdx || 0;
    for (let i = 0; i < fighters.length; i++) {
      const f = fighters[i];
      const pf = obs.fighters[i];
      if (!pf) continue;
      if ((ev.rooms && (f.roomIdx || 0) !== activeRmVfx) || f.roomExited || (f.roomEntryDelay || 0) > 0) {
        pf.hp = f.hp; pf.state = f.state; pf.vz = f.vz; pf.z = f.z; pf.finished = f.finished;
        continue;
      }
      if (pf.specialCool > 0) pf.specialCool--;
      if (pf.gimmickCool > 0) pf.gimmickCool--;

      const sx = toScrX(f.x);
      const footY = toScrY(f.y, f.z);
      const hitY = footY - 46;

      // (a) 10 大专属必杀技演出（AI 互殴不震屏不闪屏，保持画面清爽）
      if (f.state === 'special' && pf.state !== 'special' && pf.specialCool === 0) {
        pf.specialCool = 26;
        let defX = sx + f.facing * 135;
        let defFootY = footY;
        let bestD = 9999;
        for (let j = 0; j < fighters.length; j++) {
          if (j === i || fighters[j].eliminated) continue;
          const d = Math.hypot(fighters[j].x - f.x, fighters[j].y - f.y);
          if (d < bestD && d < 180) {
            bestD = d;
            defX = toScrX(fighters[j].x);
            defFootY = toScrY(fighters[j].y, fighters[j].z);
          }
        }
        this.vfx.triggerSpecial(f.pvpSkillId, { x: sx, footY }, { x: defX, footY: defFootY }, null, { isAiOnly: !f.isHuman });
        this.vfx.dimTarget = 0;
      }

      // (b) 血量变化：精准取真实拳脚接触点 hitSparks 坐标，杜绝受击点偏离与双套特效叠爆
      if (f.hp < pf.hp - 0.5) {
        const dmg = Math.round(pf.hp - f.hp);
        const attackerObj = fighters.find((o, j) => j !== i && !o.eliminated && (o.state === 'punch' || o.state === 'kick' || o.state === 'jump_kick' || o.state === 'weapon_swing' || o.state === 'special') && Math.abs(o.x - f.x) < 46);
        const hitOpts = { isAiOnly: !f.isHuman && !(attackerObj && attackerObj.isHuman) };
        const recentSpark = state.hitSparks?.find((sp) => Math.abs(sp.x - f.x) < 26 && sp.timer >= sp.maxTimer - 1);
        const impX = recentSpark ? toScrX(recentSpark.x) : sx + f.facing * 14;
        const impY = recentSpark ? toScrY(recentSpark.y, recentSpark.z) : hitY;
        const onHazard = ev.obstacles?.some((ob) => ob.kind === 'hazard' && f.x >= ob.x - 14 && f.x <= ob.x + ob.w + 14);
        const ringOut = ev.eventId === 3 && (f.x < ev.ringLeft || f.x > ev.ringRight || f.y < ev.ringTopY || f.y > ev.ringBottomY) && dmg >= 15;
        if (ringOut) {
          this.vfx.triggerModeEvent('ring_out', sx, hitY, footY, hitOpts);
        } else if (onHazard) {
          this.vfx.triggerModeEvent('hazard_shock', sx, hitY, footY, hitOpts);
        } else if (f.state === 'guard') {
          this.vfx.triggerGuard(impX, impY, footY, f.facing, dmg, hitOpts);
        } else if (f.superArmorTimer > 0) {
          this.vfx.triggerSuperArmor(impX, impY, footY, dmg, hitOpts);
        } else if (f.state === 'knockback' || dmg >= 18) {
          const attackerSwinging = attackerObj && attackerObj.state === 'weapon_swing';
          if (attackerSwinging) this.vfx.triggerWeaponHeavy(impX, impY, footY, -f.facing, '重击', dmg, hitOpts);
          else this.vfx.triggerCritical(impX, impY, footY, -f.facing, dmg, hitOpts);
        } else {
          this.vfx.triggerHit(impX, impY, footY, -f.facing, dmg, hitOpts);
        }
      } else if (f.hp > pf.hp + 5) {
        this.vfx.triggerPotionHeal(sx, footY, Math.round(f.hp - pf.hp));
      }

      // (c) 仅真 K.O. 触发眩晕星，普通倒地清爽不叠光圈
      if (f.state === 'ko' && pf.state !== 'ko') {
        this.vfx.triggerStunKO(sx, footY, 0, -64, 1.8);
      }

      // (d) 模式 0/1 赛道机关清爽反应（落水仅入水刹那溅水花，弹板仅小巧弹跳提示，不刷屏不卡帧）
      if (f.state === 'swim' && pf.state !== 'swim') {
        this.vfx.triggerModeEvent('water_splash', sx, footY, footY, { silent: false });
      }
      if (f.vz > 4.2 && pf.vz <= 1.5 && ev.obstacles?.some((ob) => ob.kind === 'spring' && f.x >= ob.x - 10 && f.x <= ob.x + ob.w + 10 && f.y >= ob.yMin - 2 && f.y <= ob.yMax + 2)) {
        this.vfx.triggerModeEvent('spring_boost', sx, footY, footY);
      }
      if (pf.gimmickCool === 0 && f.z <= 1 && ev.eventId === 1) {
        const onConv = ev.obstacles?.find((ob) => ob.kind === 'conveyor' && f.x >= ob.x && f.x <= ob.x + ob.w);
        const onPit = ev.obstacles?.find((ob) => ob.kind === 'pit' && f.x >= ob.x && f.x <= ob.x + ob.w);
        if (onConv && Math.abs(f.vx) > 0.4) {
          this.vfx.triggerModeEvent('conveyor_spark', sx, footY, footY);
          pf.gimmickCool = 48;
        } else if (onPit) {
          this.vfx.triggerModeEvent('pit_dust', sx, footY, footY);
          pf.gimmickCool = 52;
        }
      }
      if (f.finished && !pf.finished && !obs.prevGoalTriggered) {
        obs.prevGoalTriggered = true;
        this.vfx.triggerModeEvent('finish_goal', sx, hitY, footY);
        this.vfx.dimTarget = 0;
      }

      pf.hp = f.hp; pf.state = f.state; pf.vz = f.vz; pf.z = f.z; pf.finished = f.finished;
    }

    // 5) 结算界面保持清爽干净（不再叠加五道冲天圣光柱防刺眼）
    obs.prevScreen = screen;
  }

  render(state) {
    const ctx = this.ctx;
    if (!ctx || !state.ev) return;
    const vw = this.updateCanvasSize();
    state.ev.viewWidth = vw;
    if (state.ev.eventId === 2 || state.ev.eventId === 3) {
      state.ev.cameraX = -Math.floor((vw - 256) / 2);
    }
    const W = vw * RENDER_SCALE;
    const H = LOGICAL_H * RENDER_SCALE;

    if (this.hdVfxEnabled) {
      if (state.frame !== this._lastFrame) {
        this._syncHd2dVfx(state, vw);
        const effDt = (state.hitstop?.freezeFrames || 0) > 0 ? (1 / 180) : (1 / 60);
        this.vfx.update(effDt);
        this._lastFrame = state.frame;
      }
    }

    const vsh = this.hdVfxEnabled ? this.vfx.getCameraShake() : { x: 0, y: 0 };

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.scale(RENDER_SCALE, RENDER_SCALE);

    const { ev, fighters, weapons, hitSparks, floatingTexts, particles, hitstop, frame } = state;
    const camX = Math.floor(ev.cameraX);

    // 打击微震屏仅作用于世界层（顶栏 HUD 稳如磐石）
    ctx.save();
    const shX = (hitstop?.shakeX || 0) + vsh.x * 0.14;
    const shY = (hitstop?.shakeY || 0) + vsh.y * 0.14;
    if (shX || shY) ctx.translate(shX, shY);

    // 1. 四大北航实景像素背景 + HD 高清前景赛场
    if (ev.eventId === 0) drawEvent0GreenGardenBg(ctx, ev, vw, frame);
    else if (ev.eventId === 1) drawEvent1CorridorBg(ctx, ev, vw, frame);
    else if (ev.eventId === 2) drawEvent2GymBg(ctx, ev, vw, frame);
    else drawEvent3StadiumBg(ctx, ev, vw, frame, fighters);

    // 1.2 原生 720p HD-2D 背景聚光压暗 + 地面实时反射光层（位于人物脚下，真实照亮北航跑道与擂台）
    if (this.hdVfxEnabled) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.vfx.renderBackdropVfx(ctx, W, H);
      this.vfx.renderFloorLights(ctx);
      ctx.restore();
    }

    // 1.5 物理尘烟粒子（冲刺起步 / 刹车滑步白烟 / 落地与踩头灰尘）
    if (particles && particles.length > 0) {
      for (const p of particles) {
        const px = Math.round(p.x - camX);
        const py = Math.round(p.y - p.z);
        if (px < -16 || px > vw + 16) continue;
        const alpha = Math.max(0.15, p.timer / Math.max(1, p.maxTimer));
        ctx.fillStyle = p.color || '#f2ede0';
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillRect(px - (p.size >> 1), py - (p.size >> 1), p.size, p.size);
      }
      ctx.globalAlpha = 1;
    }

    // 2. 按 Y 深度排序绘制当前房间的校园车辆 + 道具 + 选手（真 2.5D 车前/车后/车顶/二楼高台完美遮挡关系）
    const activeRoomIdx = ev.activeRoomIdx || 0;
    const activeRoom = getActiveRoom(ev);
    const curObstacles = activeRoom?.obstacles || ev.obstacles || [];
    const roofObstacles = (ev.eventId === 0 || ev.eventId === 1)
      ? curObstacles.filter((ob) => ob.kind === 'roof')
      : [];
    const depthPlatforms = (ev.eventId === 0 || ev.eventId === 1)
      ? curObstacles.filter((ob) => isDepthSortedPlatform(ob, activeRoom))
      : [];
    const elevatedSurfaces = (ev.eventId === 0 || ev.eventId === 1)
      ? curObstacles.filter((ob) => ob.kind === 'roof' || ob.kind === 'platform' || ob.kind === 'slope')
      : [];
    const findSupportingSurface = (x, y, z) => {
      let best = null;
      let bestH = -1;
      for (const ob of elevatedSurfaces) {
        const surfH = ob.kind === 'slope'
          ? Math.round((ob.zLeft ?? 0) + ((ob.zRight ?? ob.h ?? 32) - (ob.zLeft ?? 0)) * Math.max(0, Math.min(1, (x - ob.x) / Math.max(1, ob.w))))
          : ob.h;
        if (x >= ob.x - 6 && x <= ob.x + ob.w + 6 && y >= ob.yMin - 2 && y <= ob.yMax + 2 && z >= surfH - 10) {
          if (surfH > bestH) { best = ob; bestH = surfH; }
        }
      }
      return best ? { ob: best, h: bestH } : null;
    };

    const drawables = [];
    for (const ob of roofObstacles) {
      const ox = Math.round(ob.x - camX);
      if (ox + ob.w < -48 || ox > vw + 48) continue;
      // 开放式遮阳棚真 2.5D 三明治层级：后柱在 ob.yMin 后 → 棚底穿行者夹在中间 → 顶棚与前柱在 ob.yMax → 棚顶跑酷者在最上层
      drawables.push({ sortY: ob.yMin - 0.1, kind: 'tent_back', obj: ob, ox });
      drawables.push({ sortY: ob.yMax - 0.05, kind: 'tent_front', obj: ob, ox });
    }
    for (const ob of depthPlatforms) {
      const ox = Math.round(ob.x - camX);
      if (ox + ob.w < -48 || ox > vw + 48) continue;
      // 独立立体讲台/护墩（如 EV0 R02 北航教室讲台课桌）：走北侧后过道的角色自然被讲台遮住下半身，跳上讲台或走前过道则位于讲台前景
      drawables.push({ sortY: ob.yMax - 0.08, kind: 'depth_platform', obj: ob, ox });
    }
    for (const w of weapons) {
      if (!w.active) continue;
      if (ev.rooms && (w.roomIdx || 0) !== activeRoomIdx) continue;
      if (w.heldBySlot !== null) {
        const holder = fighters[w.heldBySlot];
        if (holder && (holder.roomExited || (holder.roomEntryDelay || 0) > 0)) continue;
      }
      const wSurf = findSupportingSurface(w.x, w.y, w.z);
      const onDepthObj = wSurf && (wSurf.ob.kind === 'roof' || isDepthSortedPlatform(wSurf.ob, activeRoom));
      const sortY = onDepthObj ? Math.max(w.y, wSurf.ob.yMax + 0.8) : (w.y + (w.heldBySlot !== null ? 0.5 : 0));
      drawables.push({ sortY, kind: 'weapon', obj: w, roof: wSurf });
    }
    for (const f of fighters) {
      if (f.eliminated || f.roomExited || (f.roomEntryDelay || 0) > 0) continue;
      if (ev.rooms && (f.roomIdx || 0) !== activeRoomIdx) continue;
      const fSurf = findSupportingSurface(f.x, f.y, f.z);
      const onDepthObj = fSurf && (fSurf.ob.kind === 'roof' || isDepthSortedPlatform(fSurf.ob, activeRoom));
      const sortY = onDepthObj ? Math.max(f.y, fSurf.ob.yMax + 1.0) : f.y;
      drawables.push({ sortY, kind: 'fighter', obj: f, roof: fSurf });
    }
    drawables.sort((a, b) => a.sortY - b.sortY);

    for (const item of drawables) {
      if (item.kind === 'tent_back') {
        if (item.obj.vehicle) drawCampusVehicle2D(ctx, item.ox, item.obj, 'back');
        else drawCampusTentLayer2D(ctx, item.ox, item.obj, 'back');
      } else if (item.kind === 'tent_front') {
        if (item.obj.vehicle) drawCampusVehicle2D(ctx, item.ox, item.obj, 'front');
        else drawCampusTentLayer2D(ctx, item.ox, item.obj, 'front');
      } else if (item.kind === 'depth_platform') {
        drawRoomExtraObstacle(ctx, item.ox, item.obj, frame);
      } else if (item.kind === 'weapon') {
        const w = item.obj;
        const holder = w.heldBySlot !== null ? fighters[w.heldBySlot] : null;
        const sx = w.x - camX;
        const sy = w.y - w.z;
        if (sx < -24 || sx > vw + 24) continue;
        const wGroundY = w.y - (item.roof ? item.roof.h : 0);
        if (!holder) drawHd2dSoftShadow(ctx, sx, wGroundY, 6, 2.4, 0.34);
        drawWeapon2D(ctx, w, sx, sy, frame, holder);
      } else {
        const f = item.obj;
        const sx = f.x - camX;
        const sy = f.y - f.z;
        if (sx < -36 || sx > vw + 36) continue;

        const elevFloor = item.roof
          ? item.roof.h
          : (ev.eventId === 3 && f.x >= ev.ringLeft && f.x <= ev.ringRight && f.y >= ev.ringTopY && f.y <= ev.ringBottomY ? ev.ringZ : 0);
        const relZ = Math.max(0, f.z - elevFloor);
        const shadowScale = Math.max(0.45, 1 - relZ * 0.008);
        const groundY = f.y - elevFloor;
        drawHd2dSoftShadow(ctx, sx, groundY + 1, 10.2 * shadowScale, 3.6 * shadowScale, 0.42 * shadowScale);

        // 必杀技蓄力气场光环
        if (isSpecialAllowedInEvent(ev) && (f.chargeFrames || 0) >= 8) {
          const full = f.chargeFrames >= SPECIAL_CHARGE_FRAMES;
          ctx.save();
          ctx.strokeStyle = full ? ((Math.floor(frame / 3) % 2 === 0) ? '#ffffff' : '#ffe55c') : '#6cf4ff';
          ctx.lineWidth = full ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.ellipse(sx, sy - 14, 11 + (full ? (frame % 3) : 0), 15, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        drawNekketsuFighter(ctx, f, sx, sy, frame, { relZ });
      }
    }

    // 2.1 经典原版 FC 接触点硬边 8-bit 像素十字受击星 & 爆弹像素烟团（零柔光污染，锐利标识拳拳落点）
    if (hitSparks && hitSparks.length > 0) {
      for (const sp of hitSparks) {
        if (ev.rooms && (sp.roomIdx || 0) !== activeRoomIdx) continue;
        const sx = Math.round(sp.x - camX);
        const sy = Math.round(sp.y - sp.z);
        if (sx < -32 || sx > vw + 32) continue;
        if (sp.big) {
          // 爆弹原版 8-bit 硬边像素爆炸团
          const prog = 1 - sp.timer / Math.max(1, sp.maxTimer);
          const r = Math.round(6 + prog * 14);
          ctx.fillStyle = '#181018';
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + prog * 1.2;
            ctx.fillRect(Math.round(sx + Math.cos(a) * r) - 4, Math.round(sy + Math.sin(a) * r * 0.7) - 4, 8, 8);
          }
          ctx.fillStyle = sp.timer % 2 === 0 ? '#ff5228' : '#ffe252';
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + prog * 1.2;
            ctx.fillRect(Math.round(sx + Math.cos(a) * r) - 3, Math.round(sy + Math.sin(a) * r * 0.7) - 3, 6, 6);
          }
          if (sp.timer > 8) {
            ctx.fillStyle = '#fffdf0';
            ctx.fillRect(sx - 5, sy - 5, 10, 10);
          }
        } else {
          // 拳脚/器械接触点 8×8 / 11×11 硬边像素十字受击花（带 1px 深黑像素底边，绝不刺眼）
          const isHvy = sp.kind === 'heavy';
          const isGrd = sp.kind === 'guard';
          const arm = isHvy ? 5 : 4;
          ctx.fillStyle = '#181018';
          ctx.fillRect(sx - arm - 1, sy - 2, (arm + 1) * 2, 4);
          ctx.fillRect(sx - 2, sy - arm - 1, 4, (arm + 1) * 2);
          ctx.fillStyle = isGrd ? '#4ee8ff' : (isHvy ? '#ff4a28' : '#ffb82e');
          ctx.fillRect(sx - arm, sy - 1, arm * 2, 2);
          ctx.fillRect(sx - 1, sy - arm, 2, arm * 2);
          if (isHvy) {
            for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
              ctx.fillStyle = '#181018'; ctx.fillRect(sx + dx - 1, sy + dy - 1, 3, 3);
              ctx.fillStyle = '#ffe252'; ctx.fillRect(sx + dx, sy + dy, 1, 1);
            }
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
        }
      }
    }

    // 2.25 全局原生 720p HD-2D 丁达尔体积阳光 / 大气透视光晕（温柔浸润实景建筑与复古人物，绝不遮挡人物 ID 与 HUD）
    const curTheme = activeRoom?.theme || '';
    const lightMode =
      (curTheme === 'buaa_classroom' || curTheme === 'dorm_canteen' || curTheme === 'ev1_spring_room') ? 'canteen'
      : (curTheme === 'culvert_1' || curTheme === 'culvert_2' || curTheme === 'culvert_3' || curTheme === 'sluice_gate' || curTheme === 'ev1_roller_room' || curTheme === 'ev1_spring_room2') ? 'sewer'
      : (curTheme === 'ev1_conveyor_room' || curTheme === 'ev1_pool_room') ? 'conveyor'
      : curTheme === 'ev1_dark_trap' ? 'dark'
      : 'outdoor';
    if (lightMode !== 'dark') {
      drawHd2dAtmosphereLighting(ctx, vw, lightMode, frame);
    }

    // 2.5 角色头顶 ID 与 1P 指示三角独立置顶层：白字黑体 + 极细描边 + 零 shadowBlur 极速双层黑影（永不被遮挡且零卡顿）
    for (const f of fighters) {
      if (f.eliminated || f.roomExited || (f.roomEntryDelay || 0) > 0) continue;
      if (ev.rooms && (f.roomIdx || 0) !== activeRoomIdx) continue;
      const sx = f.x - camX;
      const sy = f.y - f.z;
      if (sx < -36 || sx > vw + 36) continue;

      const tagY = sy - 39;
      const nameStr = (f.displayName || '').slice(0, 4);
      const nameY = f.isHuman ? tagY - 3 : tagY - 1;
      ctx.save();
      if (f.isHuman) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.beginPath();
        ctx.moveTo(sx + 0.8, tagY + 4.9);
        ctx.lineTo(sx - 2.8, tagY + 0.1);
        ctx.lineTo(sx + 4.4, tagY + 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe55c';
        ctx.beginPath();
        ctx.moveTo(sx, tagY + 4);
        ctx.lineTo(sx - 3.6, tagY - 0.8);
        ctx.lineTo(sx + 3.6, tagY - 0.8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.font = `bold 6.5px ${HEITI_FONT}`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      // 柔和双层黑影（替代高开销 shadowBlur）
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillText(nameStr, sx + 1.15, nameY + 1.35);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fillText(nameStr, sx + 0.65, nameY + 0.85);
      // 极细深色描边 + 纯白正文
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(16, 14, 22, 0.84)';
      ctx.strokeText(nameStr, sx, nameY);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(nameStr, sx, nameY);
      ctx.restore();
    }

    // 3. 气功震波飞行道具
    for (const p of ev.projectiles) {
      if (!p.active) continue;
      if (ev.rooms && (p.roomIdx || 0) !== activeRoomIdx) continue;
      const sx = Math.round(p.x - camX);
      const sy = Math.round(p.y - p.z);
      const dir = p.vx >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(dir, 1);
      ctx.fillStyle = '#181024';
      ctx.fillRect(-7, -7, 15, 14);
      ctx.fillStyle = p.color || '#b866ff';
      ctx.fillRect(-6, -6, 13, 12);
      ctx.fillStyle = '#7ef4ff';
      ctx.fillRect(-3, -5, 9, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, -4, 4, 8);
      ctx.restore();
    }

    // 4. 零遮挡纯净画面：保留顺位/彩球得分与原版必杀触发条件反馈提示（大厅青石毛玻璃胶囊）
    for (const ft of floatingTexts) {
      if (ev.rooms && ft.roomIdx !== undefined && ft.roomIdx !== activeRoomIdx) continue;
      if (/^(-|格挡|霸体|场外|爆弹|航模爆弹|霸体冲撞|音速加速|绊倒|撞桩|陷坑|踩头|撞墙|受身|摔)/.test(ft.text || '')) continue;
      const sx = Math.max(38, Math.min(vw - 38, ft.x - camX));
      const sy = Math.max(30, ft.y - ft.z - (ft.maxTimer - ft.timer) * 0.42);
      ctx.save();
      ctx.font = `bold 6.4px ${UI_FONT}`;
      ctx.textAlign = 'center';
      if ((ft.text || '').length >= 5) {
        const tw = ctx.measureText(ft.text).width + 9;
        nkRoundRect(ctx, Math.round(sx - tw * 0.5), Math.round(sy - 7.8), Math.round(tw), 10.5, 3);
        ctx.fillStyle = 'rgba(10, 26, 36, 0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(162, 220, 242, 0.58)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(4, 14, 22, 0.82)';
      ctx.fillText(ft.text, sx + 0.6, sy + 0.8);
      ctx.fillStyle = ft.color || '#ffe888';
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }

    ctx.restore(); // 结束微震屏偏移

    // 5. 原生 720p HD-2D 前景绚丽特效层（冲天光针/纯白核/残影/双螺旋气场/眩晕金星/彩纸/横幅）
    if (this.hdVfxEnabled) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.vfx.renderForegroundVfx(ctx, W, H);
      ctx.restore();
    }

    // 6. 开场/结算卡片与顶栏 + 底部居中 4:3 状态坞
    drawOverlayCards(ctx, state, vw, frame);
    drawMatchHud(ctx, state, vw, frame);

    ctx.restore();
  }
}
