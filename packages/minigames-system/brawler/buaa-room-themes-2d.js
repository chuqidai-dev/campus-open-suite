/**
 * 北航热血大运动会 · 16-bit 复古街机全 24 房场景背景与机关绘制模块
 * 对齐 1990 原版 FC《热血进行曲》关卡几何与判定边界，全正交零透视错觉北航实景：
 * - 模式 0（16 房北航学院路大越野）：1公寓起跑土坡/合一楼街/穿堂北航教室(讲台+上课师生)/知行石阶/老主楼&三四号红绿蓝坡屋顶/绿园双层桥真湖水/11公寓车街/如心高墙/绿园林荫土路/求是水闸/地下管廊3段(含双铜管瀑布)/航博坪/东门终点
 * - 模式 1（8 房体能障碍屋）：5公寓入口/体操天花板弹簧红梯/游泳馆双层长桥/工训滚动圆筒/逆向跑步机三联银滚筒/无梯高难弹簧馆/漆黑吊灯暗室陷阱/老东门向左冲线场
*/
import { drawOrigHdCell, tileOrigHdHorizontal } from './orig-hd-atlases.js';
import { drawHd2dBackdrop } from './buaa-hd2d-bgs.js';
import {
  drawHd2dCampusRailingAndHedge,
  drawHd2dAsphaltGround,
  drawHd2dCampusBuildingWalkway,
  drawHd2dArchitecturalPlatform,
  drawHd2dCourtyardGround,
  drawHd2dRedTrackGround,
  drawHd2dIndoorFloor,
  drawHd2dSewerWaterfall,
} from './buaa-hd2d-env.js';

const HUD_H = 20;
const LOG_H = 240;
const HEITI_FONT = '"Microsoft YaHei", "SimHei", "PingFang SC", "Heiti SC", sans-serif';

/**
 * 可热配置的场景主题视觉预设表（与关卡碰撞几何、爬梯井道完全解耦）
 * 后续替换任何不符合北航实景的房间贴图/地面/色调时，只需修改本表或房间上的 backdropKey / floorType / sceneProps，
 * 所有 3D 镂空爬梯、二楼井道开口、死胡同路障与物理判定均自动适配，零硬编码耦合
*/
export const SCENE_THEME_PRESETS = {
  campus_start:     { backdropKey: 'buaa_dorm1_start',    floorType: 'asphalt',   parallax: 0.72, hasRailing: true, startLineX: 180, bannerX: 218 },
  campus_street:    { backdropKey: 'buaa_heyi_west',      floorType: 'asphalt',   parallax: 0.72, hasRailing: true, bulletinBoardX: 235 },
  buaa_classroom:   { backdropKey: 'buaa_classroom',      floorType: 'wood',      parallax: 0,    bottomFade: 'rgba(64, 42, 22, 0.22)', classroomActors: true, sideDoors: true },
  dorm_canteen:     { backdropKey: 'buaa_canteen',        floorType: 'wood',      parallax: 0,    bottomFade: 'rgba(32, 36, 44, 0.16)', sideDoors: false },
  courtyard_stairs: { backdropKey: 'buaa_zhixing_plaza',  floorType: 'courtyard', parallax: 0.72, steppingStones: [[112, 178], [164, 174], [220, 182], [286, 175], [334, 183]] },
  high_walkway_1:   { backdropKey: 'buaa_rooftop_sky',    floorType: 'alley',     parallax: 0.25 },
  high_walkway_2:   { backdropKey: 'buaa_rooftop_sky',    floorType: 'alley',     parallax: 0.25 },
  double_bridge:    { backdropKey: 'buaa_bridge_sky',     floorType: 'courtyard', parallax: 0.35 },
  new_main_walkway: { backdropKey: 'buaa_new_main',       floorType: 'courtyard', parallax: 0.45 },
  parked_cars:      { backdropKey: 'buaa_dorms_11',       floorType: 'asphalt',   parallax: 0.72, hasRailing: true, crosswalkXs: [340] },
  overpass_wall:    { backdropKey: 'buaa_ruxin_center',   floorType: 'asphalt',   parallax: 0.72, hasRailing: true },
  grove_dirt:       { backdropKey: 'buaa_grove_woods',    floorType: 'dirt',      parallax: 0.45 },
  sluice_gate:      { backdropKey: 'buaa_sluice_wall',    floorType: 'sluice',    parallax: 0.45, fallbackBrick: ['#143844', '#266c7a', '#1e5c68', 18, 10] },
  library_plaza:    { backdropKey: 'buaa_library',        floorType: 'courtyard', parallax: 0.45 },
  north_corridor:   { backdropKey: 'buaa_north_corridor', floorType: 'red_track', parallax: 0.55, hasRailing: true },
  siyuan_plaza:     { backdropKey: 'buaa_siyuan_lake',    floorType: 'courtyard', parallax: 0.45 },
  green_lake_park:  { backdropKey: 'buaa_green_lake',     floorType: 'courtyard', parallax: 0.45 },
  green_island_park:{ backdropKey: 'buaa_green_island',   floorType: 'courtyard', parallax: 0.45 },
  culvert_1:        { backdropKey: 'buaa_culvert_1',      floorType: 'culvert',   parallax: 0.45, fallbackBrick: ['#101a24', '#26384e', '#1e2e42', 16, 8] },
  culvert_2:        { backdropKey: 'buaa_culvert_2',      floorType: 'culvert',   parallax: 0,    waterfalls: [0.248, 0.752], fallbackBrick: ['#101a24', '#344c2e', '#2a3e24', 16, 8] },
  culvert_3:        { backdropKey: 'buaa_culvert_1',      floorType: 'culvert',   parallax: 0.45, fallbackBrick: ['#101a24', '#26384e', '#1e2e42', 16, 8] },
  ev1_entrance:     { backdropKey: 'buaa_dorm5_wumart',   floorType: 'red_track', parallax: 0.62, hasRailing: true, isTrackBlue: true, startLineX: 180, gateX: 516 },
  ev1_exit_finish:  { backdropKey: 'buaa_old_east_gate',  floorType: 'red_track', parallax: 0.62, hasRailing: true, isTrackBlue: true, gateX: 448 },
  ev1_spring_room:  { backdropKey: 'ev1_gym_wall',        floorType: 'teal_gym',  parallax: 0,    bottomFade: 'rgba(14, 34, 42, 0.22)', fallbackBrick: ['#1e3842', '#2c6c84', '#24586c', 18, 10] },
  ev1_spring_room2: { backdropKey: 'ev1_gym_wall',        floorType: 'teal_gym',  parallax: 0,    bottomFade: 'rgba(14, 34, 42, 0.22)', tintOverlay: 'rgba(10, 42, 68, 0.14)', fallbackBrick: ['#1e3842', '#2c6c84', '#24586c', 18, 10] },
  ev1_pool_room:    { backdropKey: 'ev1_pool_wall',       floorType: 'pool',      parallax: 0,    bottomFade: 'rgba(14, 52, 82, 0.18)', fallbackBrick: ['#1e3448', '#4276a2', '#386892', 16, 12] },
  ev1_roller_room:  { backdropKey: 'ev1_lab_wall',        floorType: 'lab_steel', parallax: 0,    bottomFade: 'rgba(16, 26, 46, 0.18)', fallbackBrick: ['#162244', '#2c4a8c', '#26407a', 20, 12] },
  ev1_conveyor_room:{ backdropKey: 'ev1_lab_wall',        floorType: 'conveyor',  parallax: 0,    bottomFade: 'rgba(16, 26, 46, 0.18)', tintOverlay: 'rgba(26, 34, 72, 0.14)', fallbackBrick: ['#162244', '#2c4a8c', '#26407a', 20, 12] },
  ev1_dark_trap:    { backdropKey: null,                  floorType: 'dark_trap', parallax: 0 },
  campus_yard:      { backdropKey: 'buaa_museum_sunrise', floorType: 'asphalt',   parallax: 0.72, hasRailing: true },
  campus_finish:    { backdropKey: 'buaa_east_gate',      floorType: 'asphalt',   parallax: 0.72, hasRailing: true, crosswalkXs: [395], bannerX: 355 },
};

/**
 * 可配置爬梯配色样式表（支持任意房间通过 ladder.style 或 ladder.palette 动态切换，绝不烘死在背景图上）
*/
export const LADDER_STYLE_PALETTES = {
  steel_ladder:      { kind: 'rung',   railMain: '#dce6f2', railHi: '#ffffff', railDark: '#64768c', rungCol: '#f4f8fc' },
  red_gym_ladder:    { kind: 'rung',   railMain: '#e04238', railHi: '#ff8e84', railDark: '#8c1e18', rungCol: '#f6d8c8' },
  pool_ladder:       { kind: 'rung',   railMain: '#d8ecfa', railHi: '#ffffff', railDark: '#5b7a96', rungCol: '#f4faff' },
  buaa_blue_ladder:  { kind: 'rung',   railMain: '#3c8ce4', railHi: '#9ad0ff', railDark: '#1c4678', rungCol: '#eaf6ff' },
  warm_brass_ladder: { kind: 'rung',   railMain: '#d9a442', railHi: '#ffe498', railDark: '#7c5618', rungCol: '#fff2c6' },
  green_wide_stairs: { kind: 'stairs', bgCol: '#1e5430', railMain: '#4ad272', stepHi: '#7ef59c', stepShadow: '#102c1a' },
  iron_climb_mesh:   { kind: 'mesh',   bgCol: '#26343c', railMain: '#b8622a', rungCol: '#d47c3c', wireCol: '#9c4e20' },
};

// 复古 16-bit 像素方向指示牌（复刻原版经典白底黑框 → / ← / ↑ 指示牌）
export function drawRetroArrowSign(ctx, x, y, dir = 'right', frame = 0, accent = '#fff4d6') {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const pulse = ((frame >> 4) & 1) === 0;
  ctx.fillStyle = '#14101a';
  ctx.fillRect(rx - 1, ry - 1, 16, 14);
  ctx.fillStyle = pulse ? accent : '#dce6f2';
  ctx.fillRect(rx, ry, 14, 12);
  ctx.fillStyle = '#14101a';
  if (dir === 'right') {
    ctx.fillRect(rx + 3, ry + 5, 6, 2);
    ctx.fillRect(rx + 7, ry + 3, 2, 6);
    ctx.fillRect(rx + 9, ry + 4, 2, 4);
    ctx.fillRect(rx + 11, ry + 5, 1, 2);
  } else if (dir === 'left') {
    ctx.fillRect(rx + 5, ry + 5, 6, 2);
    ctx.fillRect(rx + 5, ry + 3, 2, 6);
    ctx.fillRect(rx + 3, ry + 4, 2, 4);
    ctx.fillRect(rx + 2, ry + 5, 1, 2);
  } else {
    ctx.fillRect(rx + 6, ry + 4, 2, 6);
    ctx.fillRect(rx + 4, ry + 4, 6, 2);
    ctx.fillRect(rx + 5, ry + 2, 4, 2);
    ctx.fillRect(rx + 6, ry + 1, 2, 1);
  }
}

// 通用复古 16-bit 砖墙平铺背景辅助
function drawBrickWall(ctx, x0, y0, w, h, camX, mortar, brickA, brickB, bw = 16, bh = 8) {
  ctx.fillStyle = mortar;
  ctx.fillRect(x0, y0, w, h);
  for (let row = 0; row * bh < h; row++) {
    const py = y0 + row * bh;
    const shift = (row % 2 === 0 ? 0 : (bw >> 1)) + (camX % bw);
    for (let px = -bw; px < w + bw; px += bw) {
      const bx = Math.round(x0 + px - (shift % bw));
      ctx.fillStyle = ((row + Math.floor((px + camX) / bw)) & 1) === 0 ? brickA : brickB;
      ctx.fillRect(bx + 1, py + 1, bw - 2, bh - 2);
    }
  }
}

function drawCampusRailingAndHedge(ctx, vw, camX, curbY, isTrackBlue = false) {
  drawHd2dCampusRailingAndHedge(ctx, vw, camX, curbY, isTrackBlue);
}

function drawCampusAsphaltGround(ctx, vw, camX, withCrosswalkAt = []) {
  drawHd2dAsphaltGround(ctx, vw, camX, withCrosswalkAt);
}

function drawCampusRedTrackGround(ctx, vw, camX = 0) {
  drawHd2dRedTrackGround(ctx, vw, camX);
}

// 暖木北航教室地板（严格对齐 y = 146 踢脚线，零透视地砖冲突）
function drawClassroomWoodFloor(ctx, vw, camX) {
  ctx.fillStyle = '#5c3c22';
  ctx.fillRect(0, 144, vw, 3);
  ctx.fillStyle = '#c49662';
  ctx.fillRect(0, 146, vw, 60);
  // 柔和横向木板条与交错接缝
  const plankH = 10;
  for (let row = 0; row < 6; row++) {
    const py = 146 + row * plankH;
    ctx.fillStyle = row % 2 === 0 ? '#cc9e68' : '#bc8e58';
    ctx.fillRect(0, py, vw, plankH - 1);
    ctx.fillStyle = '#9a6e3e';
    ctx.fillRect(0, py + plankH - 1, vw, 1);
    const shift = ((row * 27 + Math.round(camX)) % 52 + 52) % 52;
    for (let gx = -shift; gx < vw + 52; gx += 52) {
      ctx.fillRect(gx, py, 1, plankH);
    }
  }
  // 墙根踢脚线微投影
  ctx.fillStyle = 'rgba(28, 18, 10, 0.22)';
  ctx.fillRect(0, 146, vw, 4);
  ctx.fillStyle = '#4a301a';
  ctx.fillRect(0, 206, vw, LOG_H - 206);
}

// 简洁正交林荫土路地面（直接衔接 buaa_grove_woods 木栅栏底边，绝不叠画第二道围栏）
function drawCleanForestDirtGround(ctx, vw, camX) {
  ctx.fillStyle = '#3c6e34';
  ctx.fillRect(0, 137, vw, 4);
  ctx.fillStyle = '#9a5838';
  ctx.fillRect(0, 140, vw, 66);
  ctx.fillStyle = '#84482c';
  ctx.fillRect(0, 140, vw, 6);
  ctx.fillStyle = '#ab6642';
  ctx.fillRect(0, 154, vw, 16);
  ctx.fillRect(0, 180, vw, 14);
  // 细碎石子与车辙纹理
  ctx.fillStyle = '#6c3820';
  const shift = ((Math.round(camX) % 36) + 36) % 36;
  for (let gx = -shift; gx < vw + 36; gx += 36) {
    ctx.fillRect(gx + 6, 150, 4, 2);
    ctx.fillRect(gx + 22, 174, 5, 2);
    ctx.fillRect(gx + 14, 192, 4, 2);
  }
  ctx.fillStyle = '#c4865a';
  for (let gx = -shift; gx < vw + 36; gx += 36) {
    ctx.fillRect(gx + 18, 160, 3, 1);
    ctx.fillRect(gx + 3, 184, 3, 1);
  }
  ctx.fillStyle = '#284d26';
  ctx.fillRect(0, 206, vw, LOG_H - 206);
}

/**
 * 绘制任意房间主题的完整 16-bit 复古场景背景（正交墙景 + 实景地面）
*/
export function drawRoomBackdrop2D(ctx, room, ev, vw, camX, frame, helpers) {
  const { drawBeijingSkyAndSkyline, drawOrigCheerleader2D } = helpers;
  const maxCam = Math.max(1, room.width - vw);
  const scrollRatio = Math.max(0, Math.min(1, camX / maxCam));
  const theme = room.theme || 'campus_street';
  const preset = SCENE_THEME_PRESETS[theme] || SCENE_THEME_PRESETS.campus_street;
  const hdKey = room.backdropKey !== undefined ? room.backdropKey : preset.backdropKey;
  const floorType = room.floorType || preset.floorType || 'asphalt';
  const parallax = room.parallax ?? preset.parallax ?? 0.72;
  const bottomFade = room.bottomFade ?? preset.bottomFade ?? null;
  const tintOverlay = room.tintOverlay ?? preset.tintOverlay ?? null;

  // ---- A. 室外北航街区 / 校园道路类场景（完全数据驱动：支持随时通过 room.backdropKey / roadEndX / crosswalkXs 换景）----
  if (floorType === 'asphalt') {
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollRatio, HUD_H, 118, { parallax })) {
      drawBeijingSkyAndSkyline(ctx, vw, camX, frame);
    }
    if (room.hasRailing ?? preset.hasRailing) {
      drawCampusRailingAndHedge(ctx, vw, camX, 136, Boolean(room.isTrackBlue ?? preset.isTrackBlue));
    }
    if (tintOverlay) {
      ctx.fillStyle = tintOverlay;
      ctx.fillRect(0, HUD_H, vw, 118);
    }

    const bannerX = room.bannerX ?? preset.bannerX;
    if (typeof bannerX === 'number') {
      const sx = Math.round(bannerX - camX);
      if (sx > -40 && sx < vw + 40) drawOrigHdCell(ctx, 'ev3Green', 'ev0_sports_banner', sx, 102, 28, 30);
    }
    if (theme === 'campus_start' && room.showCheerleaders !== false) {
      for (const [i, a] of [[0, 96], [1, 126], [3, 196], [2, 264]].entries()) {
        const cx = Math.round(a[1] - camX);
        if (cx > -24 && cx < vw + 24) drawOrigCheerleader2D(ctx, cx, 137 - (Math.floor((frame + i * 7) / 13) % 2) * 2, a[0], a[0] === 3);
      }
    } else if ((room.bulletinBoardX ?? preset.bulletinBoardX) !== undefined && room.bulletinBoardX !== false) {
      const bx = Math.round((room.bulletinBoardX ?? preset.bulletinBoardX) - camX);
      if (bx > -80 && bx < vw + 80) {
        ctx.fillStyle = '#14101a'; ctx.fillRect(bx - 1, 94, 70, 38);
        ctx.fillStyle = '#7c4828'; ctx.fillRect(bx, 95, 68, 34);
        ctx.fillStyle = '#2d5c48'; ctx.fillRect(bx + 3, 98, 62, 28);
        ctx.fillStyle = '#f5eedc'; ctx.fillRect(bx + 7, 101, 14, 18);
        ctx.fillStyle = '#ffcf54'; ctx.fillRect(bx + 25, 101, 16, 12);
        ctx.fillStyle = '#6ec8f0'; ctx.fillRect(bx + 45, 102, 16, 16);
        ctx.fillStyle = '#e05848'; ctx.fillRect(bx + 26, 116, 14, 7);
      }
    } else if (theme === 'campus_finish' && room.showCheerleaders !== false) {
      for (let i = 0; i < 6; i++) {
        const cx = Math.round(95 + i * 38 - camX);
        if (cx > -24 && cx < vw + 24) drawOrigCheerleader2D(ctx, cx, 137 - (Math.floor((frame + i * 5) / 12) % 2) * 2, i % 4, false);
      }
    }

    const crosswalkXs = room.crosswalkXs ?? preset.crosswalkXs ?? [];
    drawCampusAsphaltGround(ctx, vw, camX, crosswalkXs);

    // 动态死胡同道路截断与路障桩（由 room.roadEndX 或 deadEndClimb 爬梯坐标自动驱动，绝不写死固定像素或主题名）
    const autoDeadEndLad = room.roadEndX === undefined
      ? (room.obstacles || []).find((o) => o.kind === 'ladder' && o.deadEndClimb)
      : null;
    const roadEndWorldX = typeof room.roadEndX === 'number'
      ? room.roadEndX
      : autoDeadEndLad
        ? autoDeadEndLad.x + Math.round(autoDeadEndLad.w * 0.5)
        : null;
    if (roadEndWorldX !== null && room.roadEndX !== false) {
      const cutX = Math.round(roadEndWorldX - camX);
      if (cutX < vw + 8) {
        const rx = Math.max(0, cutX);
        const rw = vw - rx + 8;
        ctx.fillStyle = '#363e4a';
        ctx.fillRect(rx, 136, rw, LOG_H - 136);
        if (cutX > -24 && cutX < vw + 24) {
          ctx.fillStyle = '#18141c';
          ctx.fillRect(cutX - 6, 139, 7, 65);
          for (let by = 141; by <= 197; by += 12) {
            ctx.fillStyle = '#f4c430';
            ctx.fillRect(cutX - 5, by, 5, 6);
            ctx.fillStyle = '#1e222a';
            ctx.fillRect(cutX - 5, by + 6, 5, 5);
          }
        }
      }
    }

    const startLineX = room.startLineX ?? preset.startLineX;
    if (typeof startLineX === 'number') {
      const slx = Math.round(startLineX - camX);
      if (slx > -10 && slx < vw + 10) {
        ctx.fillStyle = 'rgba(20, 24, 32, 0.38)';
        ctx.fillRect(slx - 1, 138, 5, 64);
        ctx.fillStyle = '#f5f7fa';
        ctx.fillRect(slx, 138, 3, 64);
      }
    }
  }

  // ---- B. 室内木地板场景（如 EV0 R02 穿堂北航教室 / EV1 R01 体操馆等，背景贴图与人物摆件完全可配置）----
  else if (floorType === 'wood') {
    const hasHd = hdKey && drawHd2dBackdrop(ctx, hdKey, vw, parallax === 0 ? 0.5 : scrollRatio, HUD_H, 126, {
      parallax,
      bottomFade,
    });
    if (!hasHd) {
      const fb = room.fallbackBrick || preset.fallbackBrick;
      if (fb) {
        drawBrickWall(ctx, 0, HUD_H, vw, 126, camX, fb[0], fb[1], fb[2], fb[3], fb[4]);
      } else {
        ctx.fillStyle = '#e8dfc8'; ctx.fillRect(0, HUD_H, vw, 126);
        ctx.fillStyle = '#1e4a38'; ctx.fillRect(Math.round(vw * 0.26), 44, Math.round(vw * 0.48), 54);
      }
    }
    if (tintOverlay) {
      ctx.fillStyle = tintOverlay;
      ctx.fillRect(0, HUD_H, vw, 126);
    }

    if (room.classroomActors ?? preset.classroomActors) {
      const bob = (frame >> 4) & 1;
      const teachWave = (frame >> 5) & 1;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, HUD_H, vw, 136 - HUD_H);
      ctx.clip();
      const profX = Math.round(176 - camX);
      if (profX > -24 && profX < vw + 24) {
        drawOrigHdCell(ctx, 'cheerleaders', 'referee_white_cap', profX - 10, 102 + bob, 20, 38, false);
        ctx.strokeStyle = '#6b4222';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(profX + 5, 118 + bob);
        ctx.lineTo(profX + 19, 102 - teachWave * 4);
        ctx.stroke();
        ctx.fillStyle = '#ffdf70';
        ctx.fillRect(profX + 18, 100 - teachWave * 4, 2, 2);
      }
      const stu1X = Math.round(224 - camX);
      const stu2X = Math.round(258 - camX);
      if (stu1X > -24 && stu1X < vw + 24) {
        drawOrigHdCell(ctx, 'cheerleaders', 'window_girl_long', stu1X - 9, 113 + bob, 18, 22, true);
      }
      if (stu2X > -24 && stu2X < vw + 24) {
        drawOrigHdCell(ctx, 'cheerleaders', 'cheer_cowlick', stu2X - 9, 111 + (1 - bob), 18, 32, true);
      }
      ctx.restore();
    }

    drawClassroomWoodFloor(ctx, vw, camX);

    if (room.sideDoors ?? preset.sideDoors) {
      for (const [doorX, isExit] of [[8, false], [room.width - 28, true]]) {
        const dx = Math.round(doorX - camX);
        if (dx > -36 && dx < vw + 36) {
          ctx.fillStyle = '#4a2e18';
          ctx.fillRect(dx, 108, 20, 39);
          ctx.fillStyle = '#120e16';
          ctx.fillRect(dx + 3, 112, 14, 35);
          ctx.fillStyle = isExit ? 'rgba(126, 247, 180, 0.22)' : 'rgba(255, 232, 140, 0.16)';
          ctx.fillRect(dx - (isExit ? 8 : -2), 148, 24, 24);
        }
      }
    }
  }

  // ---- C & E. 庭院石砖地面（如 EV0 R03 知行庭院 / R06 绿园桥头岸堤）----
  else if (floorType === 'courtyard') {
    const bgH = theme === 'double_bridge' || theme === 'new_main_walkway' ? 122 : 118;
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollRatio, HUD_H, bgH, { parallax })) {
      drawBeijingSkyAndSkyline(ctx, vw, camX, frame);
    }
    drawHd2dCourtyardGround(ctx, vw, camX, room.width);
    const stones = room.steppingStones ?? preset.steppingStones;
    if (Array.isArray(stones)) {
      for (const [sxW, sy] of stones) {
        const rx = Math.round(sxW - camX);
        if (rx > -20 && rx < vw + 20) {
          ctx.fillStyle = '#18141c'; ctx.fillRect(rx - 7, sy - 4, 14, 7);
          ctx.fillStyle = '#cfd6de'; ctx.fillRect(rx - 6, sy - 3, 12, 5);
          ctx.fillStyle = '#eef3f8'; ctx.fillRect(rx - 5, sy - 3, 9, 2);
        }
      }
    }
    if (theme === 'double_bridge' || theme === 'new_main_walkway') {
      ctx.fillStyle = '#36444e';
      ctx.fillRect(0, 204, vw, LOG_H - 204);
    }
  }

  // ---- D. 高空屋顶天际线 + 檐下一楼真实街道（EV0 R04 / R05）----
  else if (floorType === 'alley') {
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollRatio, HUD_H, 126, { parallax })) {
      drawBeijingSkyAndSkyline(ctx, vw, camX, frame);
    }
    ctx.fillStyle = '#4e5866';
    ctx.fillRect(0, 142, vw, 50);
    ctx.fillStyle = '#647080';
    ctx.fillRect(0, 175, vw, 17);
    ctx.fillStyle = '#8a96a6';
    ctx.fillRect(0, 175, vw, 2);
    ctx.fillStyle = '#2d6e38';
    ctx.fillRect(0, 191, vw, 5);
    ctx.fillStyle = '#4da454';
    ctx.fillRect(0, 191, vw, 1.5);
    ctx.fillStyle = '#383e48';
    ctx.fillRect(0, 196, vw, LOG_H - 196);
    const cobShift = ((Math.round(camX) % 12) + 12) % 12;
    for (let gx = -cobShift; gx < vw + 12; gx += 12) {
      ctx.fillStyle = '#9aa2ae';
      ctx.fillRect(gx + 1, 197, 5, 3);
      ctx.fillStyle = '#7c8490';
      ctx.fillRect(gx + 7, 198, 4, 3);
    }
  }

  // ---- F. 林荫土路场景（EV0 R09）----
  else if (floorType === 'dirt') {
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollRatio, HUD_H, 120, { parallax })) {
      ctx.fillStyle = '#1d4c2c'; ctx.fillRect(0, HUD_H, vw, 120);
    }
    drawCleanForestDirtGround(ctx, vw, camX);
  }

  // ---- G. 水闸混凝土堤岸场景（EV0 R10）----
  else if (floorType === 'sluice') {
    const fb = room.fallbackBrick || preset.fallbackBrick || ['#143844', '#266c7a', '#1e5c68', 18, 10];
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollRatio, HUD_H, 124, { parallax })) {
      drawBrickWall(ctx, 0, HUD_H, vw, 124, camX, fb[0], fb[1], fb[2], fb[3], fb[4]);
    }
    ctx.fillStyle = '#7e8c98';
    ctx.fillRect(0, 142, vw, 64);
    ctx.fillStyle = '#9aa8b4';
    ctx.fillRect(0, 142, vw, 4);
    ctx.fillStyle = '#62707c';
    const shift = ((Math.round(camX) % 32) + 32) % 32;
    for (let gx = -shift; gx < vw + 32; gx += 32) ctx.fillRect(gx, 142, 1, 64);
    ctx.fillStyle = '#20303c';
    ctx.fillRect(0, 206, vw, LOG_H - 206);
  }

  // ---- H. 地下管廊 / 水渠场景（瀑布位置通过 room.waterfalls 数据驱动，换贴图时随时可调或关闭）----
  else if (floorType === 'culvert') {
    const fb = room.fallbackBrick || preset.fallbackBrick || ['#101a24', '#26384e', '#1e2e42', 16, 8];
    const scrollArg = parallax === 0 ? 0.5 : scrollRatio;
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollArg, HUD_H, 124, { parallax })) {
      drawBrickWall(ctx, 0, HUD_H, vw, 124, camX, fb[0], fb[1], fb[2], fb[3], fb[4]);
    }
    const waterfalls = room.waterfalls ?? preset.waterfalls ?? [];
    for (let wi = 0; wi < waterfalls.length; wi++) {
      const wfSpec = waterfalls[wi];
      const u = typeof wfSpec === 'number' ? wfSpec : wfSpec.u;
      const wfY = typeof wfSpec === 'object' && wfSpec.y !== undefined ? wfSpec.y : 76;
      const wfW = typeof wfSpec === 'object' && wfSpec.w !== undefined ? wfSpec.w : 22;
      const wfH = typeof wfSpec === 'object' && wfSpec.h !== undefined ? wfSpec.h : 72;
      drawHd2dSewerWaterfall(ctx, Math.round(vw * u - wfW * 0.5), wfY, wfW, wfH, frame + wi * 11);
    }
    ctx.fillStyle = '#0e2436';
    ctx.fillRect(0, 144, vw, 62);
    ctx.fillStyle = '#182430';
    ctx.fillRect(0, 206, vw, LOG_H - 206);
  }

  // ---- I. 校园红塑胶跑道场景（EV1 R00 / R07 等）----
  else if (floorType === 'red_track') {
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollRatio, HUD_H, 118, { parallax })) {
      drawBeijingSkyAndSkyline(ctx, vw, camX, frame);
    }
    drawCampusRailingAndHedge(ctx, vw, camX, 136, Boolean(room.isTrackBlue ?? preset.isTrackBlue));
    if (room.showCheerleaders !== false) {
      const cheerXs = theme === 'ev1_entrance' ? [96, 126, 232, 196, 386, 418] : [135, 165, 295, 325, 360, 392];
      cheerXs.forEach((wx, i) => {
        const sx = Math.round(wx - camX);
        if (sx > -24 && sx < vw + 24) drawOrigCheerleader2D(ctx, sx, 137 - (Math.floor((frame + i * 7) / 13) % 2) * 2, i % 4, (i % 4) === 3);
      });
    }
    const gateWorldX = room.gateX ?? preset.gateX;
    if (typeof gateWorldX === 'number') {
      const gateX = Math.round(gateWorldX - camX);
      if (gateX > -60 && gateX < vw + 60) {
        ctx.fillStyle = '#14101a'; ctx.fillRect(gateX - 2, 102, 44, 38);
        ctx.fillStyle = '#2a2232'; ctx.fillRect(gateX + 4, 114, 32, 26);
        drawOrigHdCell(ctx, 'ev2Pink', 'entrance_arch_sign', gateX - 2, 92, 44, 28);
      }
    }
    drawCampusRedTrackGround(ctx, vw, camX);
    const startLineX = room.startLineX ?? preset.startLineX;
    if (typeof startLineX === 'number') {
      const slx = Math.round(startLineX - camX);
      if (slx > -10 && slx < vw + 10) {
        ctx.fillStyle = 'rgba(60, 20, 18, 0.35)';
        ctx.fillRect(slx - 1, 138, 5, 64);
        ctx.fillStyle = '#f5f7fa';
        ctx.fillRect(slx, 138, 3, 64);
      }
    }
  }

  // ---- J2 / K / L / M. 室内体能/泳池/工训/跑步机地板（全部支持任意正交背景贴图热替换 + 砖墙兜底）----
  else if (floorType === 'teal_gym' || floorType === 'pool' || floorType === 'lab_steel' || floorType === 'conveyor') {
    const fb = room.fallbackBrick || preset.fallbackBrick || ['#1e2c3e', '#345478', '#2a4464', 18, 10];
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, parallax === 0 ? 0.5 : scrollRatio, HUD_H, 126, { parallax, bottomFade })) {
      drawBrickWall(ctx, 0, HUD_H, vw, 126, camX, fb[0], fb[1], fb[2], fb[3], fb[4]);
    }
    if (tintOverlay) {
      ctx.fillStyle = tintOverlay;
      ctx.fillRect(0, HUD_H, vw, 126);
    }
    if (floorType === 'teal_gym') {
      ctx.fillStyle = '#2b5458'; ctx.fillRect(0, 146, vw, 60);
      ctx.fillStyle = '#407c82'; ctx.fillRect(0, 146, vw, 3);
      ctx.fillStyle = '#1e3e42';
      for (let gx = -(camX % 28); gx < vw + 28; gx += 28) ctx.fillRect(Math.floor(gx), 146, 1, 60);
      ctx.fillStyle = '#142628'; ctx.fillRect(0, 206, vw, LOG_H - 206);
    } else if (floorType === 'pool') {
      ctx.fillStyle = '#144c72'; ctx.fillRect(0, 146, vw, 60);
      ctx.fillStyle = '#122436'; ctx.fillRect(0, 206, vw, LOG_H - 206);
    } else if (floorType === 'conveyor') {
      drawHd2dIndoorFloor(ctx, vw, camX, 'conveyor');
    } else {
      ctx.fillStyle = '#4c6c88'; ctx.fillRect(0, 146, vw, 60);
      ctx.fillStyle = '#78a4c6'; ctx.fillRect(0, 146, vw, 3);
      ctx.fillStyle = '#38526a';
      for (let gx = -(camX % 32); gx < vw + 32; gx += 32) ctx.fillRect(Math.floor(gx), 146, 1, 60);
      ctx.fillStyle = '#182436'; ctx.fillRect(0, 206, vw, LOG_H - 206);
    }
  }

  // ---- N. 全黑暗室吊灯陷阱厅（EV1 R06，同样支持传入可选 hdKey 作为光锥内墙面贴图）----
  else if (floorType === 'dark_trap') {
    const bulbX = Math.round((room.spotlightX ?? 224) - camX);
    ctx.fillStyle = '#08070e';
    ctx.fillRect(0, HUD_H, vw, LOG_H - HUD_H);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bulbX, HUD_H + 14);
    ctx.lineTo(bulbX - 128, 206);
    ctx.lineTo(bulbX + 128, 206);
    ctx.closePath();
    ctx.clip();
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, 0.5, HUD_H, 126, { parallax: 0 })) {
      drawBrickWall(ctx, Math.max(0, bulbX - 132), HUD_H, 264, 126, camX, '#140e16', '#3a262c', '#2d1c22', 16, 8);
    }
    ctx.fillStyle = '#2d1c24';
    ctx.fillRect(Math.max(0, bulbX - 132), 146, 264, 60);
    ctx.fillStyle = '#5c3840';
    ctx.fillRect(Math.max(0, bulbX - 132), 146, 264, 2);
    const coneG = ctx.createRadialGradient(bulbX, HUD_H + 34, 8, bulbX, 148, 142);
    coneG.addColorStop(0, 'rgba(255, 232, 148, 0.34)');
    coneG.addColorStop(0.55, 'rgba(255, 198, 96, 0.14)');
    coneG.addColorStop(1, 'rgba(8, 7, 14, 0)');
    ctx.fillStyle = coneG;
    ctx.fillRect(bulbX - 140, HUD_H, 280, 190);
    ctx.restore();

    if (bulbX > -24 && bulbX < vw + 24) {
      const flicker = ((frame >> 5) % 5) === 0 ? 0.85 : 1;
      ctx.fillStyle = '#484a58';
      ctx.fillRect(bulbX - 1, HUD_H, 2, 16);
      ctx.fillStyle = '#1e202a';
      ctx.fillRect(bulbX - 7, HUD_H + 15, 14, 4);
      ctx.fillStyle = '#70788c';
      ctx.fillRect(bulbX - 6, HUD_H + 16, 12, 2);
      ctx.fillStyle = flicker < 1 ? '#ffd864' : '#fff7b8';
      ctx.fillRect(bulbX - 3, HUD_H + 19, 6, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bulbX - 1, HUD_H + 20, 2, 2);
    }

    ctx.fillStyle = 'rgba(130, 86, 110, 0.25)';
    ctx.fillRect(0, 146, vw, 1);
    ctx.fillRect(0, 198, vw, 1);
  } else {
    if (!hdKey || !drawHd2dBackdrop(ctx, hdKey, vw, scrollRatio, HUD_H, 118, { parallax })) {
      drawBeijingSkyAndSkyline(ctx, vw, camX, frame);
    }
    drawCampusAsphaltGround(ctx, vw, camX, []);
  }

  // ---- 房间出口判定线与换段提示带（与 ex.x / ex.yMin..yMax / ex.zMin 1:1 严格对齐，背景长卷仍完整延展，但玩家一眼看清“跨线即进入下一段”）----
  if (room.exit) {
    const ex = room.exit;
    const isLeftExit = ex.dir === 'left';
    const exZ = ex.zMin || 0;
    const exWorldX = ex.x;
    const lineX = Math.round(exWorldX - camX);
    const bandY0 = Math.round((ex.yMin ?? room.yMin ?? 140) - exZ);
    const bandY1 = Math.round((ex.yMax ?? room.yMax ?? 190) - exZ);
    const bandH = Math.max(14, bandY1 - bandY0);
    const pulse = ((frame >> 4) & 1) === 0;

    // 1) 出口判定线后方的“换段过渡区”微光遮罩 + 贴地发光棋盘门槛线（只在地面/一楼绘制；二楼高台另由前景平台与高空标牌呈现）
    if (exZ <= 8 && lineX > -48 && lineX < vw + 48) {
      ctx.save();
      const tailX = isLeftExit ? Math.max(0, Math.round(0 - camX)) : lineX;
      const tailW = isLeftExit
        ? Math.max(0, lineX - tailX)
        : Math.max(0, Math.min(vw, Math.round(room.width - camX)) - lineX);
      if (tailW > 1) {
        const g = ctx.createLinearGradient(
          isLeftExit ? lineX : lineX,
          0,
          isLeftExit ? lineX - tailW : lineX + tailW,
          0
        );
        g.addColorStop(0, isLeftExit ? 'rgba(98, 245, 178, 0.26)' : 'rgba(255, 224, 108, 0.28)');
        g.addColorStop(1, 'rgba(10, 18, 28, 0.48)');
        ctx.fillStyle = g;
        ctx.fillRect(tailX, bandY0, tailW, bandH);
      }

      // 精确对齐 ex.x 的 6px 双列黑白/金黑过线标尺（玩家跨过即出房）
      const stripX = isLeftExit ? lineX - 3 : lineX - 3;
      const cell = 5;
      for (let sy = bandY0; sy < bandY1; sy += cell) {
        const ch = Math.min(cell, bandY1 - sy);
        const odd = Math.floor((sy - bandY0) / cell) & 1;
        ctx.fillStyle = odd ? (isLeftExit ? '#78f5a4' : '#ffe46c') : '#1c2430';
        ctx.fillRect(stripX, sy, 3, ch);
        ctx.fillStyle = odd ? '#1c2430' : '#f4f7fb';
        ctx.fillRect(stripX + 3, sy, 3, ch);
      }

      // 后沿迷你警戒桩（不遮挡角色与景深，清晰锚定判定线起点）
      ctx.fillStyle = '#141820';
      ctx.fillRect(lineX - 2, bandY0 - 16, 5, 17);
      ctx.fillStyle = isLeftExit ? '#6df2a0' : '#ffd858';
      ctx.fillRect(lineX - 1, bandY0 - 15, 3, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lineX - 1, bandY0 - 15, 3, 3);
      ctx.restore();
    }

    // 2) 出口方向箭头牌 + 紧凑“出口”标签（严格对齐门洞坐标与二楼高程）
    const signX = isLeftExit
      ? Math.round(Math.max(10, exWorldX - 6) - camX)
      : Math.round((ex.yMin !== undefined ? exWorldX - 16 : exWorldX - 18) - camX);
    const signY = exZ > 10
      ? Math.round(150 - exZ - 24)
      : Math.round(bandY0 - 28);
    if (signX > -28 && signX < vw + 28) {
      drawRetroArrowSign(ctx, signX, signY, ex.dir, frame, isLeftExit ? '#78f5a4' : '#ffe878');
      ctx.save();
      ctx.fillStyle = 'rgba(10, 22, 34, 0.88)';
      ctx.fillRect(signX - 3, signY - 10, 20, 9);
      ctx.fillStyle = pulse ? (isLeftExit ? '#8cffb8' : '#ffe878') : '#e8f4ff';
      ctx.font = `bold 6px ${HEITI_FONT}`;
      ctx.textAlign = 'center';
      const _tr = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__ ? window.__CAMPUS_I18N__.tr(s) : s);
      ctx.fillText(_tr('出口'), signX + 7, signY - 3.5);
      ctx.restore();
    }
  }
}

/**
 * 绘制复古 16-bit 实体坡屋顶（红瓦 / 绿瓦 / 北航蓝瓦 + 檐口 + 建筑立面窗，1:1 匹配 EV0 R04/R05 物理碰撞箱）
*/
function drawPitchedCampusRoof(ctx, ox, ob, topY, frontY, deckH, h) {
  const st = ob.style;
  const pal = st === 'green_roof'
    ? { tileA: '#2a7c58', tileB: '#1f6244', ridge: '#58b488', eave: '#e6dec8', wallA: '#d4ccb8', wallB: '#b8ae98', win: '#4278a8' }
    : st === 'blue_roof'
      ? { tileA: '#2f6cb0', tileB: '#22528a', ridge: '#6aa4e2', eave: '#e8eef5', wallA: '#ced6e0', wallB: '#aeb8c6', win: '#386292' }
      : { tileA: '#c24632', tileB: '#983222', ridge: '#ea7c5e', eave: '#f0e4cc', wallA: '#dcd2be', wallB: '#beb29c', win: '#447aa8' };

  // 1) 建筑立面墙体（frontY .. ob.yMax）
  ctx.fillStyle = '#14101a';
  ctx.fillRect(ox - 1, topY - 1, ob.w + 2, deckH + h + 2);
  ctx.fillStyle = pal.wallA;
  ctx.fillRect(ox, frontY, ob.w, h);
  ctx.fillStyle = pal.wallB;
  ctx.fillRect(ox, frontY + 4, ob.w, Math.max(0, h - 4));
  // 墙面阳光教学楼窗户
  if (h >= 18) {
    for (let wx = ox + 12; wx < ox + ob.w - 22; wx += 30) {
      ctx.fillStyle = '#1c2430';
      ctx.fillRect(wx - 1, frontY + 7, 16, Math.min(14, h - 10));
      ctx.fillStyle = pal.win;
      ctx.fillRect(wx, frontY + 8, 14, Math.min(12, h - 12));
      ctx.fillStyle = '#92cef2';
      ctx.fillRect(wx + 2, frontY + 9, 4, Math.min(6, h - 14));
      ctx.fillStyle = '#e8eef6';
      ctx.fillRect(wx + 6, frontY + 8, 1, Math.min(12, h - 12));
    }
  }
  // 悬挑白色檐口
  ctx.fillStyle = pal.eave;
  ctx.fillRect(ox - 2, frontY - 2, ob.w + 4, 5);
  ctx.fillStyle = '#6e6456';
  ctx.fillRect(ox - 2, frontY + 2, ob.w + 4, 1);

  // 2) 可站立的筒瓦坡屋顶顶面（topY .. frontY）
  const atlasDrawn = st === 'red_roof'
    ? tileOrigHdHorizontal(ctx, 'ev01Obs', 'red_barrel_roof', ox, topY, ob.w, deckH, 44, 0)
    : st === 'green_roof'
      ? tileOrigHdHorizontal(ctx, 'ev3Green', 'ev0_green_barrel_roof', ox, topY, ob.w, deckH, 38, 0)
      : false;
  if (!atlasDrawn) {
    ctx.fillStyle = pal.tileA;
    ctx.fillRect(ox, topY, ob.w, deckH);
    // 纵向筒瓦沟槽 + 横向搭接瓦楞
    for (let tx = ox; tx < ox + ob.w; tx += 8) {
      ctx.fillStyle = pal.tileB;
      ctx.fillRect(tx, topY, 3, deckH);
      ctx.fillStyle = pal.ridge;
      ctx.fillRect(tx + 4, topY + 2, 1, Math.max(2, deckH - 4));
    }
    ctx.fillStyle = 'rgba(20, 14, 18, 0.24)';
    for (let ty = topY + 8; ty < frontY - 2; ty += 9) {
      ctx.fillRect(ox, ty, ob.w, 1);
    }
  }
  // 顶脊高光边（清晰勾勒屋顶上沿碰撞线）
  ctx.fillStyle = pal.ridge;
  ctx.fillRect(ox, topY, ob.w, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 2, topY + 1, ob.w - 4, 1);
}

/**
 * 绘制高台平台（platform）、钢梯（ladder）与地洞/红毯陷坑（hole）
*/
export function drawRoomExtraObstacle(ctx, ox, ob, frame) {
  if (ob.kind === 'platform') {
    const h = Math.max(8, Math.round(ob.h));
    const topY = Math.round(ob.yMin - h);
    const frontY = Math.round(ob.yMax - h);
    const deckH = Math.max(6, frontY - topY);
    const st = ob.style || 'bridge_deck';

    // 1) EV0 R02 北航教室讲台 + 前排学生课桌（对齐物理碰撞箱 h=16）
    if (st === 'classroom_podium' || st === 'dining_table') {
      ctx.fillStyle = 'rgba(18, 14, 10, 0.26)';
      ctx.fillRect(ox + 2, ob.yMax - 2, ob.w - 4, 4);

      const podW = Math.round(ob.w * 0.44);
      const deskX = ox + podW + 4;
      const deskW = Math.max(24, ob.w - podW - 4);

      // (a) 左半：北航实木教师讲台（稳固立柜底座 + 暖木台面 + 摊开教材与红色激光笔）
      ctx.fillStyle = '#14101a';
      ctx.fillRect(ox - 1, topY - 1, podW + 2, deckH + h + 2);
      ctx.fillStyle = '#7e4e28';
      ctx.fillRect(ox, frontY, podW, h);
      ctx.fillStyle = '#9a6436';
      ctx.fillRect(ox + 3, frontY + 2, podW - 6, h - 4);
      ctx.fillStyle = '#5c361a';
      ctx.fillRect(ox + 6, frontY + 4, podW - 12, Math.max(2, h - 8));
      // 讲台顶面
      ctx.fillStyle = '#d69c56';
      ctx.fillRect(ox, topY, podW, deckH);
      ctx.fillStyle = '#f2c482';
      ctx.fillRect(ox + 2, topY + 1, podW - 4, 2);
      ctx.fillStyle = '#a46c32';
      ctx.fillRect(ox, frontY - 2, podW, 3);
      // 讲台上的教案本 + 粉笔盒
      ctx.fillStyle = '#f8f6ee';
      ctx.fillRect(ox + 12, topY + 6, 16, 10);
      ctx.fillStyle = '#2d68c4';
      ctx.fillRect(ox + 13, topY + 7, 6, 8);
      ctx.fillStyle = '#dce8f6';
      ctx.fillRect(ox + 21, topY + 7, 6, 8);
      ctx.fillStyle = '#e05848';
      ctx.fillRect(ox + 34, topY + 9, 10, 4);

      // (b) 右半：连排北航前排课桌（钢木桌腿 + 课桌桌面 + 笔记本与笔袋）
      ctx.fillStyle = '#14101a';
      ctx.fillRect(deskX + 3, frontY, 5, h);
      ctx.fillRect(deskX + deskW - 8, frontY, 5, h);
      ctx.fillStyle = '#4c5868';
      ctx.fillRect(deskX + 4, frontY, 3, h - 1);
      ctx.fillRect(deskX + deskW - 7, frontY, 3, h - 1);
      ctx.fillStyle = '#14101a';
      ctx.fillRect(deskX - 1, topY - 1, deskW + 2, deckH + 6);
      ctx.fillStyle = '#dca664';
      ctx.fillRect(deskX, topY, deskW, deckH);
      ctx.fillStyle = '#f5ca8e';
      ctx.fillRect(deskX + 2, topY + 1, deskW - 4, 2);
      ctx.fillStyle = '#9e6830';
      ctx.fillRect(deskX, frontY, deskW, 4);
      // 两张课桌中间分缝 + 两本摊开笔记
      const midD = deskX + Math.round(deskW * 0.5);
      ctx.fillStyle = '#805224';
      ctx.fillRect(midD, topY, 1, deckH);
      for (const nx of [deskX + 8, midD + 8]) {
        if (nx + 14 < deskX + deskW) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(nx, topY + 6, 13, 9);
          ctx.fillStyle = '#5c94d8';
          ctx.fillRect(nx + 2, topY + 8, 9, 1);
          ctx.fillRect(nx + 2, topY + 11, 7, 1);
        }
      }
      return;
    }

    // 2) EV0 R04 / R05 实体筒瓦坡屋顶（红瓦 / 绿瓦 / 蓝瓦）
    if (st === 'red_roof' || st === 'green_roof' || st === 'blue_roof') {
      drawPitchedCampusRoof(ctx, ox, ob, topY, frontY, deckH, h);
      return;
    }

    // 3) EV0 R08 如心楼整排连贯绿色校园围墙（复刻原版 R08 可跳上墙头奔跑的绿砖墙）
    if (st === 'green_wall_top') {
      ctx.fillStyle = 'rgba(14, 20, 18, 0.34)';
      ctx.fillRect(ox + 2, ob.yMax - 1, ob.w, 4);
      ctx.fillStyle = '#14101a';
      ctx.fillRect(ox - 1, topY - 1, ob.w + 2, deckH + h + 2);
      // 顶面米黄花岗岩墙帽（清晰可站立跑道）
      ctx.fillStyle = '#e8dfbe';
      ctx.fillRect(ox, topY, ob.w, deckH);
      ctx.fillStyle = '#fff9e6';
      ctx.fillRect(ox, topY, ob.w, 3);
      ctx.fillStyle = '#c4b892';
      for (let tx = ox + 20; tx < ox + ob.w - 4; tx += 22) ctx.fillRect(tx, topY, 1, deckH);
      ctx.fillStyle = '#a89c78';
      ctx.fillRect(ox, frontY - 2, ob.w, 2);
      // 立面深绿釉面砖墙身 + 白色墙柱垛
      ctx.fillStyle = '#2d7a52';
      ctx.fillRect(ox, frontY, ob.w, h);
      ctx.fillStyle = '#226240';
      for (let wy = frontY + 5; wy < ob.yMax; wy += 6) ctx.fillRect(ox, wy, ob.w, 1);
      for (let wx = ox + 16; wx < ox + ob.w - 16; wx += 48) {
        ctx.fillStyle = '#3c9466';
        ctx.fillRect(wx, frontY, 8, h);
        ctx.fillStyle = '#1a4c32';
        ctx.fillRect(wx + 8, frontY, 2, h);
      }
      ctx.fillStyle = '#1a4830';
      ctx.fillRect(ox, ob.yMax - 3, ob.w, 3);
      return;
    }

    if (st === 'campus_walkway_warm' || st === 'campus_walkway_blue' || st === 'campus_walkway_slate') {
      drawHd2dCampusBuildingWalkway(ctx, ox, ob);
      return;
    }

    drawHd2dArchitecturalPlatform(ctx, ox, ob);
    return;
  }

  if (ob.kind === 'ladder') {
    const topZ = ob.topZ || ob.h || 40;
    const footY = Math.round(ob.visualFootY ?? Math.max(ob.yMax, 182));
    const deckTopY = Math.round((ob.deckYMin ?? ob.yMin) - topZ);
    const spanH = Math.max(24, footY - deckTopY);
    const lw = Math.max(20, Math.round(ob.w));
    const lx = Math.round(ox);
    const st = ob.style || 'steel_ladder';
    const pal = {
      ...(LADDER_STYLE_PALETTES[st] || LADDER_STYLE_PALETTES.steel_ladder),
      ...(ob.palette || {}),
    };
    const topArchH = ob.topArchH ?? 7;

    ctx.save();
    // 1) 二楼登顶井道开口底槽与双侧弯头护手（由 ob 坐标参数化生成，更换任何背景贴图均自动对齐井道）
    ctx.fillStyle = 'rgba(10, 16, 24, 0.72)';
    ctx.fillRect(lx - 2, deckTopY - 1, lw + 4, 8);
    ctx.fillStyle = '#dce8f4';
    ctx.fillRect(lx - 2, deckTopY, 3, 7);
    ctx.fillRect(lx + lw - 1, deckTopY, 3, 7);

    // 2) 梯脚接地底座阴影（稳稳踩在一楼地面，绝不悬空）
    ctx.fillStyle = 'rgba(10, 14, 22, 0.42)';
    ctx.fillRect(lx - 3, footY - 1, lw + 6, 4);

    if (pal.kind === 'mesh') {
      ctx.fillStyle = 'rgba(18, 22, 28, 0.45)';
      ctx.fillRect(lx + 2, deckTopY + 2, lw, spanH);
      ctx.fillStyle = '#181214';
      ctx.fillRect(lx - 1, deckTopY - 2, lw + 2, spanH + 3);
      ctx.fillStyle = pal.bgCol || '#26343c';
      ctx.fillRect(lx + 2, deckTopY, lw - 4, spanH);
      ctx.fillStyle = pal.railMain || '#b8622a';
      ctx.fillRect(lx, deckTopY - 2, 3, spanH + 3);
      ctx.fillRect(lx + lw - 3, deckTopY - 2, 3, spanH + 3);
      for (let ry = deckTopY + 4; ry < footY - 2; ry += 6) {
        ctx.fillStyle = pal.rungCol || '#d47c3c';
        ctx.fillRect(lx + 2, ry, lw - 4, 2);
      }
      for (let cx = lx + 6; cx < lx + lw - 4; cx += 5) {
        ctx.fillStyle = pal.wireCol || '#9c4e20';
        ctx.fillRect(cx, deckTopY + 2, 1.5, spanH - 3);
      }
    } else if (pal.kind === 'stairs') {
      ctx.fillStyle = '#0e1620';
      ctx.fillRect(lx - 2, deckTopY - 2, lw + 4, spanH + 4);
      ctx.fillStyle = pal.bgCol || '#1e5430';
      ctx.fillRect(lx, deckTopY, lw, spanH);
      ctx.fillStyle = pal.railMain || '#4ad272';
      ctx.fillRect(lx, deckTopY - 5, 3, spanH + 6);
      ctx.fillRect(lx + lw - 3, deckTopY - 5, 3, spanH + 6);
      for (let ry = deckTopY + 4; ry < footY - 1; ry += 6) {
        ctx.fillStyle = pal.stepHi || '#7ef59c';
        ctx.fillRect(lx + 3, ry, lw - 6, 2.5);
        ctx.fillStyle = pal.stepShadow || '#102c1a';
        ctx.fillRect(lx + 3, ry + 2.5, lw - 6, 2);
      }
    } else {
      const railMain = pal.railMain || '#dce6f2';
      const railHi   = pal.railHi   || '#ffffff';
      const railDark = pal.railDark || '#64768c';
      const rungCol  = pal.rungCol  || '#f4f8fc';

      // 墙面挂梯立体投影（横档之间完全镂空透出任意底层背景贴图，换图零重绘）
      ctx.fillStyle = 'rgba(12, 16, 24, 0.38)';
      ctx.fillRect(lx + 3, deckTopY + 2, 3, spanH - 2);
      ctx.fillRect(lx + lw, deckTopY + 2, 3, spanH - 2);

      const archTop = deckTopY - topArchH;
      for (const rxRail of [lx + 1, lx + lw - 5]) {
        ctx.fillStyle = '#14101a';
        ctx.fillRect(rxRail - 1, archTop - 1, 6, spanH + topArchH + 2);
        ctx.fillStyle = railDark;
        ctx.fillRect(rxRail + 2, archTop, 2, spanH + topArchH);
        ctx.fillStyle = railMain;
        ctx.fillRect(rxRail, archTop, 3, spanH + topArchH);
        ctx.fillStyle = railHi;
        ctx.fillRect(rxRail, archTop, 1, spanH + topArchH - 1);
        ctx.fillStyle = '#14101a';
        ctx.fillRect(rxRail - 1, archTop - 1, 7, 4);
        ctx.fillStyle = railMain;
        ctx.fillRect(rxRail, archTop, 5, 2);
      }

      for (let ry = deckTopY + 4; ry <= footY - 4; ry += 6) {
        ctx.fillStyle = 'rgba(12, 16, 24, 0.42)';
        ctx.fillRect(lx + 5, ry + 3, lw - 8, 1.5);
        ctx.fillStyle = '#14101a';
        ctx.fillRect(lx + 4, ry - 1, lw - 8, 4);
        ctx.fillStyle = rungCol;
        ctx.fillRect(lx + 4, ry, lw - 8, 2);
      }
    }

    if (ob.showClimbSign !== false) {
      const signX = lx - 18;
      const signY = Math.round(footY - Math.min(28, spanH * 0.48));
      drawRetroArrowSign(ctx, signX, signY, 'up', frame, '#7ef7b4');
    }
    ctx.restore();
    return;
  }

  if (ob.kind === 'slope') {
    const zL = ob.zLeft ?? 0;
    const zR = ob.zRight ?? ob.h ?? 32;
    const deckH = Math.max(8, Math.round(ob.yMax - ob.yMin));
    const steps = Math.max(6, Math.round(ob.w / 7));
    const stepW = ob.w / steps;

    if (ob.style === 'sluice_slide') {
      // 复刻原版 EV0 R10 水闸右端 45° 青色混凝土斜滑道（带白色水流冲刷高光纹）
      const topYL = Math.round(ob.yMin - zL);
      const botYL = Math.round(ob.yMax - zL);
      const topYR = Math.round(ob.yMin - zR);
      const botYR = Math.round(ob.yMax - zR);
      ctx.save();
      // 斜坡侧立面青蓝混凝土墙体
      ctx.fillStyle = '#14242c';
      ctx.beginPath();
      ctx.moveTo(ox - 1, topYL - 1);
      ctx.lineTo(ox + ob.w + 1, topYR - 1);
      ctx.lineTo(ox + ob.w + 1, ob.yMax + 1);
      ctx.lineTo(ox - 1, ob.yMax + 1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#24889c';
      ctx.beginPath();
      ctx.moveTo(ox, botYL);
      ctx.lineTo(ox + ob.w, botYR);
      ctx.lineTo(ox + ob.w, ob.yMax);
      ctx.lineTo(ox, ob.yMax);
      ctx.closePath();
      ctx.fill();

      // 45° 斜滑道顶面
      ctx.fillStyle = '#42bcd0';
      ctx.beginPath();
      ctx.moveTo(ox, topYL);
      ctx.lineTo(ox + ob.w, topYR);
      ctx.lineTo(ox + ob.w, botYR);
      ctx.lineTo(ox, botYL);
      ctx.closePath();
      ctx.fill();

      // 动态水膜滑流线
      ctx.strokeStyle = 'rgba(224, 252, 255, 0.78)';
      ctx.lineWidth = 1.4;
      const rush = (frame * 1.8) % 18;
      for (let ry = 4; ry < deckH - 3; ry += 7) {
        ctx.beginPath();
        ctx.moveTo(ox + 2, topYL + ry);
        ctx.lineTo(ox + ob.w - 2, topYR + ry);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      const fx = ox + Math.round((rush / 18) * (ob.w - 10));
      const ft = (fx - ox) / Math.max(1, ob.w);
      const fy = Math.round(topYL + (topYR - topYL) * ft + deckH * 0.45);
      ctx.fillRect(fx, fy, 8, 2);
      ctx.restore();
      return;
    }

    // 复刻原版 EV0 R03 左右两侧暖黄石阶斜坡（逐级台阶与侧面石垛一目了然）
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sz = Math.round(zL + (zR - zL) * t);
      const sx = Math.round(ox + i * stepW);
      const sw = Math.max(2, Math.ceil(stepW));
      const syTop = Math.round(ob.yMin - sz);
      const syFront = Math.round(ob.yMax - sz);
      // 侧面石基墙
      if (sz > 1) {
        ctx.fillStyle = '#18121a';
        ctx.fillRect(sx - 1, syTop - 1, sw + 2, deckH + sz + 2);
        ctx.fillStyle = '#9c7840';
        ctx.fillRect(sx, syFront, sw, sz);
        ctx.fillStyle = '#7c5c2e';
        ctx.fillRect(sx, ob.yMax - 3, sw, 3);
      }
      // 暖黄踏步台面 + 亮边台阶棱线
      ctx.fillStyle = i % 2 === 0 ? '#ecc260' : '#dfb24c';
      ctx.fillRect(sx, syTop, sw, deckH);
      ctx.fillStyle = '#fff0a8';
      ctx.fillRect(sx, syTop, 2, deckH);
      ctx.fillStyle = '#6c4e24';
      ctx.fillRect(sx + sw - 1, syTop, 1, deckH);
    }
    drawRetroArrowSign(ctx, ox + Math.round(ob.w * 0.35), Math.round(ob.yMin - Math.max(zL, zR) - 14), 'right', frame, '#ffe878');
    return;
  }

  if (ob.kind === 'hole' || ob.kind === 'sunken_trap') {
    const hh = Math.max(12, Math.round(ob.yMax - ob.yMin));
    const hy = Math.round(ob.yMin);
    if (ob.style === 'red_carpet_trap') {
      // 复刻原版 EV1 R06 暗室经典洋红「陷」字塌陷积水暗坑 + 左右绿色木护栏
      ctx.fillStyle = '#14101a'; ctx.fillRect(ox - 10, hy - 2, ob.w + 20, hh + 4);
      // 左右原版绿色护栏桩
      ctx.fillStyle = '#246c3c';
      ctx.fillRect(ox - 8, hy, 7, hh);
      ctx.fillRect(ox + ob.w + 1, hy, 7, hh);
      ctx.fillStyle = '#d4a644';
      ctx.fillRect(ox - 8, hy, 7, 3);
      ctx.fillRect(ox + ob.w + 1, hy, 7, 3);
      // 洋红坑沿与下沉式暗水池内壁（角色踩中落入 z=-12 时真实泡在坑底水波里）
      ctx.fillStyle = '#d82872'; ctx.fillRect(ox, hy, ob.w, hh);
      ctx.fillStyle = '#ff74b2'; ctx.fillRect(ox + 2, hy + 1, ob.w - 4, 2);
      ctx.fillStyle = '#4e1028'; ctx.fillRect(ox + 4, hy + 4, ob.w - 8, hh - 6);
      ctx.fillStyle = '#123652'; ctx.fillRect(ox + 6, hy + 10, ob.w - 12, Math.max(8, hh - 14));
      // 坑底微光水波纹
      const rip = ((frame >> 3) % 6) * 2;
      ctx.fillStyle = 'rgba(138, 226, 255, 0.55)';
      ctx.fillRect(ox + 12 + rip, hy + 15, 14, 1.5);
      ctx.fillRect(ox + ob.w - 28 - rip, hy + hh - 12, 14, 1.5);
      ctx.fillStyle = ((frame >> 4) & 1) === 0 ? '#ffe568' : '#ff98c4';
      ctx.font = `bold 9px ${HEITI_FONT}`;
      ctx.textAlign = 'center';
      const _tr = (s) => (typeof window !== 'undefined' && window.__CAMPUS_I18N__ ? window.__CAMPUS_I18N__.tr(s) : s);
      ctx.fillText(_tr('陷 · 跳越!'), ox + Math.round(ob.w * 0.5), hy + Math.round(hh * 0.56));
    } else {
      ctx.fillStyle = '#3a2c22'; ctx.fillRect(ox - 1, hy - 1, ob.w + 2, hh + 2);
      ctx.fillStyle = '#14101a'; ctx.fillRect(ox + 1, hy + 2, ob.w - 2, hh - 3);
      ctx.fillStyle = '#5e4634'; ctx.fillRect(ox + 1, hy, ob.w - 2, 2);
    }
  }
}
