/**
 * 全站通用高校 Stage 3A 基座共享材质谱系（maps/_shared/campus-base-materials.js）
 *
 * 100% 复用全站统一单例材质与水彩像素预设，严格遵守 AGENTS.md 与 verify_demo3d.js 硬红线：
 *   - 草坪与湖岛草坪统一复用 CAMPUS_LAWN_MAT（0.30m 像素点 + 黄白小花点）；
 *   - 绿篱统一复用 CAMPUS_HEDGE_MAT（receiveShadow=false）；
 *   - 主车行道沥青与路缘统一复用 CAMPUS_ASPHALT_MAT / CAMPUS_CURB_GRAY_MAT；
 *   - 校外周边底盘统一中性浅灰 0xc5cbc7，校外极简灰模统一为柔和「远景灰影」单一规范（CAMPUS_BACKDROP_GRAY_SPEC：color 0xbec8d2 / emissive 0xcdd8e3 / 0.17 日间提亮，夜晚归零、黄昏 0xd6c4ba，castShadow=false & receiveShadow=false），严禁深浅斑驳及校外铺绿地/种树；
 *   - 建筑纸模底材采用 createArchPalette 世界米制三平面水彩微像素块面（支持按学校注入 paletteOverrides）。
 */
import * as THREE from '../../../../vendor/three/build/three.module.js';
import { createWatercolorPixelMaterial } from '../../../world-kits/src/campus-material-presets.js';
import { createArchPalette } from '../../../world-kits/src/campus-arch-kit.js';
import {
  CAMPUS_LAWN_MAT,
  CAMPUS_HEDGE_MAT,
  CAMPUS_ASPHALT_MAT,
  CAMPUS_CURB_GRAY_MAT,
  CAMPUS_SIDEWALK_MAT,
  CAMPUS_DARK_BRICK_WALK_MAT,
  CAMPUS_PLAZA_STONE_MAT,
  CAMPUS_RED_BRICK_MAT,
  XYL_PLAZA_GRANITE_MAT,
  XYL_PLAZA_DARK_BAND_MAT,
  XYL_PLAZA_WARM_RED_BAND_MAT,
  XYL_SIDEWALK_PAVER_MAT,
  XYL_CROSSING_PAD_MAT,
  XYL_ROAD_MARKING_WHITE_MAT,
  XYL_ROAD_MARKING_YELLOW_MAT,
} from '../../../world-kits/src/campus-materials.js';

/**
 * 全站 81 校统一 · 校外远景极简灰模「远景灰影」单一真源规范（2026-12-20 定版）
 * - 统一单一冷浅灰（禁用 0x9ca7b2 / 0xb1bcc7 深浅混用造成远景斑驳前冲）
 * - 日间以浅雾蓝 emissive 0.17 柔和抬高阴面，夜晚由 update() 缩放至 0.00（绝不夜光），黄昏柔和过渡至 0xd6c4ba
 * - 一律 castShadow=false、receiveShadow=false、零窗贴图、零复杂构件
 */
export const CAMPUS_BACKDROP_GRAY_SPEC = Object.freeze({
  color: 0xbec8d2,
  emissive: 0xcdd8e3,
  emissiveIntensity: 0.17,
  sunsetEmissive: 0xd6c4ba,
  roughness: 0.94,
  metalness: 0.0,
});

function makeDisposableBackdropGrayMat() {
  const m = new THREE.MeshStandardMaterial({
    color: CAMPUS_BACKDROP_GRAY_SPEC.color,
    emissive: new THREE.Color(CAMPUS_BACKDROP_GRAY_SPEC.emissive),
    emissiveIntensity: CAMPUS_BACKDROP_GRAY_SPEC.emissiveIntensity,
    roughness: CAMPUS_BACKDROP_GRAY_SPEC.roughness,
    metalness: CAMPUS_BACKDROP_GRAY_SPEC.metalness,
    envMapIntensity: 0.0,
  });
  m.userData = {
    _disposableCampusMat: true,
    _noVColBake: true,
    _baseEmissiveInt: CAMPUS_BACKDROP_GRAY_SPEC.emissiveIntensity,
  };
  return m;
}

function makeDisposableMatte(hex, roughness = 0.92, extra = null) {
  const m = new THREE.MeshStandardMaterial({
    color: hex,
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.0,
    ...(extra || {}),
  });
  m.userData = { ...(m.userData || {}), _disposableCampusMat: true };
  return m;
}

export function createCampusBaseMaterials({ paletteOverrides = null, wallColor = 0x7c8086 } = {}) {
  const whiteboxPal = createArchPalette({
    disposable: true,
    surfaceProfile: 'watercolor_pixel',
    overrides: {
      terracotta:     0xd6a68d, // 历史/礼仪/标志性建筑暖红砖赭石调
      stoneWarm:      0xebe5da, // 教学科研大楼温润米白石材调
      stoneLightGray: 0xd8e4de, // 学生宿舍公寓清浅灰青调
      ochre:          0xe8dbc3, // 住宅/教工生活区暖米黄
      stoneWhite:     0xdce5ec, // 体育馆与游泳馆浅晴灰蓝
      stoneMidGray:   0xe0dcd4, // 食堂/后勤/医院/办公暖浅灰
      roofSlate:      0xd5d0c6, // 现代平屋顶暖浅石板灰
      brickRed:       0xc48268, // 历史/重点建筑屋顶体量标记盖
      ...(paletteOverrides || {}),
    },
  });

  const markDisp = (m) => {
    if (m && !m.userData?._sharedSingleton) {
      m.userData = { ...(m.userData || {}), _disposableCampusMat: true };
    }
    return m;
  };

  return {
    // 1) 校外中性浅灰底盘 + 全站统一「远景灰影」校外灰模 + 校内水彩碎石/石材地坪 + 围墙（严守 AGENTS.md 规范）
    outsideGround: makeDisposableMatte(0xc5cbc7, 0.96),
    outsideWallNear: makeDisposableBackdropGrayMat(),
    outsideRoofNear: makeDisposableBackdropGrayMat(),
    outsideWallFar: makeDisposableBackdropGrayMat(),
    outsideRoofFar: makeDisposableBackdropGrayMat(),
    outsideRoad: makeDisposableMatte(0x90979f, 0.94),
    outsideWater: makeDisposableMatte(0x7cb0c7, 0.90),

    campusGround: markDisp(createWatercolorPixelMaterial({
      preset: 'gravel_path',
      baseColor: 0xded9ce,
      repeatX: 1,
      repeatY: 1,
    })),
    enclaveGround: markDisp(createWatercolorPixelMaterial({
      preset: 'gravel_path',
      baseColor: 0xdad5c9,
      repeatX: 1,
      repeatY: 1,
    })),
    apronConcrete: makeDisposableMatte(0xd5d0c5, 0.93),

    // 全站共享单例硬锁
    lawn: CAMPUS_LAWN_MAT,
    islandLawn: CAMPUS_LAWN_MAT,
    hedge: CAMPUS_HEDGE_MAT,

    campusWall: markDisp(createWatercolorPixelMaterial({
      preset: 'granite_ashlar',
      baseColor: wallColor,
      repeatX: 24,
      repeatY: 1,
    })),

    // 2) 水系与 3D 阶梯石砌驳岸
    water: markDisp(createWatercolorPixelMaterial({
      preset: 'water_watercolor',
      baseColor: 0x5ca8c6,
      repeatX: 20,
      repeatY: 20,
      noSnow: true,
    })),
    waterBankVertex: makeDisposableMatte(0xffffff, 0.92, { vertexColors: true }),

    // 3) 路网、步径、路缘、标线与跨水石桥（全站共享单例硬锁）
    asphalt: CAMPUS_ASPHALT_MAT,
    roadCurb: CAMPUS_CURB_GRAY_MAT,
    roadMarkingsVertex: makeDisposableMatte(0xffffff, 0.90, { vertexColors: true }),
    roadMarkWhite: XYL_ROAD_MARKING_WHITE_MAT,
    roadMarkYellow: XYL_ROAD_MARKING_YELLOW_MAT,
    footway: markDisp(createWatercolorPixelMaterial({
      preset: 'plaza_paver',
      baseColor: 0xe6dfd2,
      repeatX: 1,
      repeatY: 1,
    })),
    sidewalkPaver: XYL_SIDEWALK_PAVER_MAT,
    sidewalkDarkWalk: CAMPUS_DARK_BRICK_WALK_MAT,
    sidewalkWarm: CAMPUS_SIDEWALK_MAT,
    plazaStone: XYL_PLAZA_GRANITE_MAT,
    plazaDarkBand: XYL_PLAZA_DARK_BAND_MAT,
    plazaWarmRedBand: XYL_PLAZA_WARM_RED_BAND_MAT,
    crossingPad: XYL_CROSSING_PAD_MAT,
    redBrickPaver: CAMPUS_RED_BRICK_MAT,
    plazaBase: CAMPUS_PLAZA_STONE_MAT,
    bridgeStone: markDisp(createWatercolorPixelMaterial({
      preset: 'ashlar_stone',
      baseColor: 0xdcd7cb,
      repeatX: 8,
      repeatY: 2,
    })),
    bridgeParapet: makeDisposableMatte(0xf2eee6, 0.88),

    // 4) 副运动场地（除 campus-sports-kit 精细 3D 体育场/球场外的非重叠兜底色）
    trackRed: makeDisposableMatte(0xc46450, 0.90),
    pitchGreen: makeDisposableMatte(0x74ad58, 0.93),
    courtBlue: makeDisposableMatte(0x4b7ca6, 0.90),
    courtGreen: makeDisposableMatte(0x4a8e72, 0.90),

    // 5) Stage 3A 水彩纸模建筑体量色（世界米制三平面微像素块面）
    bldgHistoric:    whiteboxPal.terracotta,
    bldgAcademic:    whiteboxPal.stoneWarm,
    bldgDorm:        whiteboxPal.stoneLightGray,
    bldgResidential: whiteboxPal.ochre,
    bldgSports:      whiteboxPal.stoneWhite,
    bldgService:     whiteboxPal.stoneMidGray,
    bldgCapHistoric: whiteboxPal.brickRed,
    bldgCapModern:   whiteboxPal.roofSlate,
  };
}
