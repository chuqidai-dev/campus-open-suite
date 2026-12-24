import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  createCampusPixelCanopyGeometry,
  CAMPUS_LAWN_MAT,
  CAMPUS_ASPHALT_MAT,
  CAMPUS_HEDGE_MAT,
  CAMPUS_BARK_MAT,
  CAMPUS_BARK_PALE_MAT,
  CAMPUS_PLAZA_STONE_MAT,
  CAMPUS_SIDEWALK_MAT,
  CAMPUS_RED_BRICK_MAT,
} from './campus-materials.js';
import { buildUnifiedCampusLawnCurbs } from './campus-lawn-curbs.js';
import { CAMPUS_3TO2_UNIFORMS } from '../../art-engine/src/campus-uniforms.js';
export { CAMPUS_3TO2_UNIFORMS };

/**
 * hibuaa · 统一草坪 / 绿篱 / 铺装 / 树皮着色与地面光栅系统（精简版）
 *
 * 职责：
 * 1. 注入全校草坪（低频三档色斑 + 路缘踩秃图 + 树影手绘草线）、绿篱、树皮与石板铺装着色器；
 * 2. 启动时构建 1536×1536 全校地面光栅图：烘焙路缘踩秃图 `uLawnWear`，并在安全纯草坪区生成补充乔木/灌木占位
 * （随后由 `campus-vegetation.js` 统一替换为 `cozy` 块面树），同时将地面栅格交接给植被增密器后立即释放。
*/

let CAMPUS_GROUND_RASTER = null;
export function takeCampusGroundRaster() {
  const r = CAMPUS_GROUND_RASTER;
  CAMPUS_GROUND_RASTER = null;
  return r;
}

/**
 * 全校精雕植被区单一真源（由 campus-foliage-3to2.js 与 campus-vegetation.js 共用，禁止两处重复手抄坐标）：
 * - 此外，任意片区 Group 只需设置 `group.userData.curatedFoliage = true`（或 `noAutoScatter = true` / `noAutoScatterBox = [x0,z0,x1,z1]`），
 *   地面光栅与全校自动撒点/增密器即在场景遍历时自动读取其世界包围盒并豁免，彻底根治老撒点脚本反向污染新精雕区。
 */
export const CAMPUS_CURATED_FOLIAGE_ZONES = [
  [-152, -478, 118, -340], // 绿园（卫星+360°全景精雕园区）
  [ 228, -482, 488, -278], // 老主楼群 / 晨读园 / 静园 / 1~4号楼
  [ 278, -112, 490,   94], // 新主楼广场与庭院
  [-152, -336, 116, -120], // 南侧学生公寓精雕庭院群
  [ 118, -395, 260, -255], // 图书馆求是广场
];

export function syncCampus3to2Uniforms({ styleMix, sunPos, sunColor, timePreset, time, focusDist, snowAmount, playgroundFlood }) {
  if (typeof styleMix === 'number') CAMPUS_3TO2_UNIFORMS.uStyleMix.value = styleMix;
  if (typeof time === 'number') CAMPUS_3TO2_UNIFORMS.uTime.value = time;
  if (typeof focusDist === 'number' && Number.isFinite(focusDist)) CAMPUS_3TO2_UNIFORMS.uCamFocusDist.value = focusDist;
  if (typeof snowAmount === 'number' && Number.isFinite(snowAmount)) CAMPUS_3TO2_UNIFORMS.uSnowAmount.value = THREE.MathUtils.clamp(snowAmount, 0, 1);
  if (typeof playgroundFlood === 'number' && Number.isFinite(playgroundFlood)) CAMPUS_3TO2_UNIFORMS.uPlaygroundFlood.value = THREE.MathUtils.clamp(playgroundFlood, 0, 1.5);
  if (Array.isArray(sunPos) && sunPos.length === 3) {
    CAMPUS_3TO2_UNIFORMS.uSunDir.value.set(sunPos[0], sunPos[1], sunPos[2]).normalize();
  }
  if (sunColor != null) {
    CAMPUS_3TO2_UNIFORMS.uSunTint.value.setHex(sunColor);
  }
  if (timePreset) {
    CAMPUS_3TO2_UNIFORMS.uDayFactor.value = timePreset === 'night' ? 0.0 : (timePreset === 'sunset' ? 0.82 : 1.0);
    CAMPUS_3TO2_UNIFORMS.uSunsetFactor.value = timePreset === 'sunset' ? 1.0 : 0.0;
  }
}

// ==================================================
// 1. 共享 GLSL 工具与地表/绿篱/树皮/铺装着色块
// ==================================================
const GLSL_VERTEX_COMMON_STATIC = /* glsl */ `
uniform float uStyleMix;
varying vec3 vWPos3to2;
varying vec3 vWNorm3to2;
varying vec3 vLPos3to2;
varying vec2 vUv3to2;
`;

const VERTEX_PASS_STATIC = /* glsl */ `
#include <worldpos_vertex>
vec4 c32Wp = vec4( transformed, 1.0 );
vec3 c32Wn = objectNormal;
#ifdef USE_INSTANCING
  c32Wp = instanceMatrix * c32Wp;
  c32Wn = mat3( instanceMatrix ) * c32Wn;
#endif
c32Wp = modelMatrix * c32Wp;
vWPos3to2 = c32Wp.xyz;
vWNorm3to2 = normalize( mat3( modelMatrix ) * c32Wn );
vLPos3to2 = position;
vUv3to2 = uv;
`;

const GLSL_FRAG_COMMON = /* glsl */ `
uniform float uStyleMix;
uniform vec3  uSunDir;
uniform vec3  uSunTint;
uniform float uDayFactor;
uniform float uSunsetFactor;
uniform float uCamFocusDist;
uniform float uSnowAmount;

varying vec3 vWPos3to2;
varying vec3 vWNorm3to2;
varying vec3 vLPos3to2;
varying vec2 vUv3to2;

float c32Hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float c32Noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(c32Hash3(i + vec3(0.0, 0.0, 0.0)), c32Hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(c32Hash3(i + vec3(0.0, 1.0, 0.0)), c32Hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(c32Hash3(i + vec3(0.0, 0.0, 1.0)), c32Hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(c32Hash3(i + vec3(0.0, 1.0, 1.0)), c32Hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float c32Hash2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float c32Noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = c32Hash2(i);
  float b = c32Hash2(i + vec2(1.0, 0.0));
  float c = c32Hash2(i + vec2(0.0, 1.0));
  float d = c32Hash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// 抗闪烁一维列相干手绘锯齿（带屏幕像素导数平滑插值 + 严格奈奎斯特提前归零淡出）
float c32SmoothCol1D(float u, float seedY, float dU) {
  float us = u - 0.5;
  float c0 = floor(us);
  float f = fract(us);
  float edge = clamp(dU * 0.95, 0.22, 0.50);
  float t = smoothstep(0.5 - edge, 0.5 + edge, f);
  float h0 = c32Hash2(vec2(c0, seedY));
  float h1 = c32Hash2(vec2(c0 + 1.0, seedY));
  float nyq = 1.0 - smoothstep(0.14, 0.34, dU);
  return (mix(h0, h1, t) - 0.5) * nyq;
}

// 抗混叠手绘竖向短笔触（单元格内零越界 + 屏幕导数抗锯齿 + 提前在 2.5px 下限平滑淡出零闪烁）
float c32StrokeAA(vec2 fracPos, float jx, float jy, float lenY, float halfW, float dCellX, float dCellY) {
  float ax = min(max(dCellX * 1.10, 0.065), 0.185);
  float ay = min(max(dCellY * 1.10, 0.065), 0.145);
  float mx = 1.0 - smoothstep(max(0.0, halfW - ax), halfW + ax, abs(fracPos.x - jx));
  float my = smoothstep(jy - ay, jy + ay, fracPos.y) * (1.0 - smoothstep(jy + lenY - ay, jy + lenY + ay, fracPos.y));
  float nyqX = 1.0 - smoothstep(0.09, 0.22, dCellX);
  float nyqY = 1.0 - smoothstep(0.18, 0.42, dCellY);
  return mx * my * nyqX * nyqY;
}

uniform sampler2D uLawnWear;
uniform vec4 uLawnWearBounds;
vec3 c32LawnLit(vec3 albedo, vec2 xz) {
  // 轻量化 2 次域扭曲水彩草坪光斑（与原版同级 2 次噪声开销，落点严控在 #56954f ~ #67ac59 ~ #77b760！）
  float pA = c32Noise2(xz * 0.085 + vec2(3.1, 11.7));
  float pB = c32Noise2(vec2(xz.x * 0.22 + pA * 0.85, xz.y * 0.22 - pA * 0.65) + vec2(17.0, 3.0));
  float pv = clamp(pA * 0.58 + pB * 0.42, 0.0, 1.0);
  // 精准补偿 ACESFilmic 曝光：让成图严格落点在 #56954f ~ #67ac59 ~ #77b760（同时保留明显呼吸感与浅嫩小草清晰层次！）
  vec3 texDelta = clamp(albedo / vec3(0.140, 0.415, 0.105), 0.90, 1.12);
  vec3 cool = vec3(0.068, 0.248, 0.074) * texDelta;
  vec3 mid  = vec3(0.106, 0.344, 0.096) * texDelta;
  vec3 warm = vec3(0.172, 0.442, 0.118) * texDelta;
  vec3 c = mix(cool, mid, smoothstep(0.16, 0.52, pv));
  c = mix(c, warm, smoothstep(0.46, 0.84, pv));
  vec2 wuv = (xz - uLawnWearBounds.xy) * uLawnWearBounds.zw;
  if (wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) {
    float wear = texture2D(uLawnWear, wuv).r;
    float n = c32Noise2(xz * 1.3 + vec2(5.0, 9.0));
    float wearAmt = smoothstep(0.98, 1.14, wear * 0.9 + n * 0.5);
    c = mix(c, vec3(0.215, 0.395, 0.135), wearAmt * 0.60);
  }
  return c;
}
`;

// 1) 全校修剪绿篱/灌木统一水彩微像素手绘着色（campus_t3_hedge_v16 · 风格硬锁版）：
// - 顶面：清爽翡翠水彩柔底 + 大小不一利落 L∞ 方形小色块（0.34m 叶簇块 + 0.18m 暖青柠/深翠/暗青像素碎叶 + 稀疏微像素嫩芽花点），fwidth 奈奎斯特抗闪！
// - 侧壁：与 Campus_CozyTrees 同源的平头画笔竖向锯齿垂挂帘幕（c32SmoothCol1D）+ 侧面小色块 + 暗腹利落竖向叶笔触（c32StrokeAA），彻底告别糊状水波！
const UNIFIED_SHRUB_FRAGMENT_BLOCK = /* glsl */ `
vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
if ( uStyleMix > 0.01 ) {
  vec3 wn = normalize( vWNorm3to2 );
  vec3 albedo = max( diffuseColor.rgb, vec3( 0.012 ) );

  float rawNdl = dot( wn, uSunDir );
  float baseLuma = max( 0.015, dot( albedo, vec3( 0.299, 0.587, 0.114 ) ) );
  float directLuma = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
  float expectedDirect = max( 0.0, rawNdl ) * baseLuma * 0.58 * max( 0.25, uDayFactor );
  float castVis = rawNdl > 0.08 ? clamp( directLuma / max( 0.002, expectedDirect ), 0.0, 1.0 ) : 0.0;
  float inLit = smoothstep( 0.20, 0.58, castVis ) * smoothstep( -0.10, 0.30, rawNdl );

  // 吉卜力水彩微像素常青绿篱色阶（与 CAMPUS_LAWN_MAT 草坪像素点 & Campus_CozyTrees 树冠 100% 同语系）
  const vec3 H_SUN     = vec3( 0.355, 0.655, 0.188 ); // 向阳嫩梢亮青柠小色块
  const vec3 H_HI      = vec3( 0.215, 0.520, 0.172 ); // 清爽水彩翡翠主亮顶
  const vec3 H_EMERALD = vec3( 0.135, 0.425, 0.176 ); // 中翡翠叶团过渡块
  const vec3 H_LIT     = vec3( 0.092, 0.335, 0.168 ); // 利落深翠绿垂挂锯齿带 / 叶隙块 / 竖笔触
  const vec3 H_SHD     = vec3( 0.038, 0.185, 0.180 ); // 透气天青水彩暗体
  const vec3 H_DEEP    = vec3( 0.024, 0.128, 0.148 ); // 沉稳森青基脚影
  const vec3 H_BUD1    = vec3( 0.880, 0.865, 0.430 ); // 稀疏微像素淡黄嫩芽/小花点
  const vec3 H_BUD2    = vec3( 0.940, 0.935, 0.720 ); // 稀疏微像素奶白花点

  vec2 rotXZ = vec2( vWPos3to2.x * 0.866 - vWPos3to2.z * 0.5, vWPos3to2.x * 0.5 + vWPos3to2.z * 0.866 );
  float pv = c32Noise2( rotXZ * 0.42 ) * 0.65 + c32Noise2( rotXZ * 0.95 + vec2( 13.7, 5.3 ) ) * 0.35;
  float hWpp = max( length( dFdx( vWPos3to2 ) ), length( dFdy( vWPos3to2 ) ) );
  float hBrushFade = 1.0 - smoothstep( 0.095, 0.220, hWpp );

  vec3 toonCol;
  if ( wn.y > 0.55 ) {
    // 顶面：柔和翡翠水彩底 + 双尺度利落 L∞ 方形小色块（0.34m 叶簇色块 + 0.18m 精细像素叶块 + 稀疏微亮小花点，fwidth 抗闪！）
    vec3 topLit = mix( H_HI, H_EMERALD, ( pv - 0.5 ) * 0.26 );
    vec3 topShd = mix( H_DEEP, H_SHD, 0.50 + 0.42 * pv );

    // ① 中尺度 0.36m 稀疏方形/矩形叶簇小色块（保留 ~85% 清爽水彩翡翠留白，克制错落向阳亮青柠与深翠叶隙）
    vec2 g2 = vWPos3to2.xz / 0.36;
    float fw2 = max( fwidth( g2.x ), fwidth( g2.y ) );
    float fade2 = 1.0 - smoothstep( 0.24, 0.52, fw2 );
    if ( fade2 > 0.01 ) {
      vec2 c2 = floor( g2 );
      vec2 f2 = fract( g2 );
      float r2 = c32Hash2( c2 + vec2( 3.7, 11.3 ) );
      if ( r2 < 0.11 ) {
        float r2s = c32Hash2( c2 + vec2( 21.4, 7.9 ) );
        vec2 ctr2 = vec2( 0.36 + 0.28 * c32Hash2( c2 + vec2( 5.1, 17.3 ) ), 0.36 + 0.28 * c32Hash2( c2 + vec2( 14.9, 2.7 ) ) );
        vec2 half2 = r2s < 0.40 ? vec2( 0.35, 0.35 ) : ( r2s < 0.70 ? vec2( 0.42, 0.25 ) : vec2( 0.25, 0.42 ) );
        vec2 d2 = abs( f2 - ctr2 ) / half2;
        float e2 = clamp( fw2 * 0.90, 0.04, 0.18 );
        float m2 = ( 1.0 - smoothstep( 1.0 - e2, 1.0 + e2, max( d2.x, d2.y ) ) ) * fade2;
        if ( r2 < 0.055 ) {
          topLit = mix( topLit, H_EMERALD, m2 * 0.62 );
          topShd = mix( topShd, H_DEEP, m2 * 0.55 );
        } else {
          topLit = mix( topLit, H_SUN, m2 * 0.52 );
          topShd = mix( topShd, H_LIT, m2 * 0.45 );
        }
      }
    }

    // ② 精细 0.22m 克制稀疏像素小色块（与草坪 1:1 疏朗节奏：零星嫩梢/叶隙 + 约 1% 淡黄/奶白小花点，清爽不杂乱！）
    vec2 g1 = vWPos3to2.xz / 0.22;
    float fw1 = max( fwidth( g1.x ), fwidth( g1.y ) );
    float fade1 = 1.0 - smoothstep( 0.20, 0.44, fw1 );
    if ( fade1 > 0.01 ) {
      vec2 c1 = floor( g1 );
      vec2 f1 = fract( g1 );
      float r1 = c32Hash2( c1 + vec2( 19.1, 7.3 ) );
      if ( r1 < 0.090 ) {
        vec2 ctr1 = vec2( 0.38 + 0.24 * c32Hash2( c1 + vec2( 9.3, 27.1 ) ), 0.38 + 0.24 * c32Hash2( c1 + vec2( 31.7, 4.3 ) ) );
        float sz1 = r1 > 0.080 ? 0.22 : ( 0.28 + 0.08 * c32Hash2( c1 + vec2( 12.1, 16.5 ) ) );
        vec2 d1 = abs( f1 - ctr1 );
        float e1 = clamp( fw1 * 0.85, 0.035, 0.14 );
        float m1 = ( 1.0 - smoothstep( sz1 - e1, sz1 + e1, max( d1.x, d1.y ) ) ) * fade1;
        if ( r1 < 0.038 ) {
          topLit = mix( topLit, H_LIT, m1 * 0.72 );
          topShd = mix( topShd, H_DEEP, m1 * 0.62 );
        } else if ( r1 < 0.080 ) {
          topLit = mix( topLit, H_SUN, m1 * 0.74 );
          topShd = mix( topShd, H_LIT, m1 * 0.55 );
        } else {
          vec3 budLit = r1 < 0.086 ? H_BUD1 : H_BUD2;
          vec3 budShd = mix( H_SHD, budLit, 0.40 );
          topLit = mix( topLit, budLit, m1 * 0.86 );
          topShd = mix( topShd, budShd, m1 * 0.55 );
        }
      }
    }

    toonCol = mix( topShd, topLit, smoothstep( 0.26, 0.54, castVis ) );
    if ( uSnowAmount > 0.01 && vWPos3to2.x < 1050.0 ) {
      float hSnow = smoothstep( 0.10, 0.48, pv * 0.68 + 0.36 ) * uSnowAmount * 0.97;
      vec3 snCol = mix( vec3( 0.76, 0.78, 0.98 ), vec3( 1.00, 0.985, 0.935 ), smoothstep( 0.26, 0.54, castVis ) );
      toonCol = mix( toonCol, snCol, hSnow );
    }
  } else {
    // 竖直侧壁：与 Campus_CozyTrees 同源的平头画笔竖向锯齿帘幕（利落台阶落差）+ 侧面小色块 + 暗腹竖笔触（0 糊波、0 闪烁！）
    float hFrac = clamp( vUv3to2.y, 0.0, 1.0 );
    float sHoriz = ( abs( wn.x ) > abs( wn.z ) ) ? vWPos3to2.z : vWPos3to2.x;
    float sU1 = sHoriz / 0.24;
    float sDu1 = max( fwidth( sU1 ), 0.004 );
    float col1 = c32SmoothCol1D( sU1, 13.7, sDu1 );
    float col2 = c32SmoothCol1D( sHoriz / 0.48 + 3.1, 29.3, sDu1 * 0.5 );
    float sawDrape = ( col1 * 0.22 + col2 * 0.16 ) * hBrushFade;
    float hAA = clamp( 0.024 + hWpp * 0.52, 0.024, 0.14 );

    float litTopMask = smoothstep( 0.70 - hAA, 0.70 + hAA, hFrac + sawDrape );
    float litMidMask = smoothstep( 0.38 - hAA, 0.38 + hAA, hFrac + sawDrape * 0.92 );

    // 侧面稀疏利落小色块与暗腹竖向叶笔触（克制留白、旋转镜头零漂移、远景平滑归零零闪烁）
    vec2 svG = vec2( sHoriz / 0.24, vWPos3to2.y / 0.28 );
    float svDx = fwidth( svG.x );
    float svDy = fwidth( svG.y );
    float sideStroke = 0.0;
    float sideChipLit = 0.0;
    float sideChipDark = 0.0;
    if ( svDx < 0.36 && svDy < 0.48 ) {
      vec2 svC = floor( svG );
      vec2 svF = fract( svG );
      float svH = c32Hash2( svC + vec2( 17.3, 9.1 ) );
      float svJx = 0.32 + 0.36 * c32Hash2( svC + vec2( 4.1, 23.7 ) );
      float svJy = 0.12 + 0.22 * c32Hash2( svC + vec2( 11.7, 3.9 ) );
      if ( svH < 0.12 ) {
        // 暗腹与中带稀疏竖向平头叶笔触
        sideStroke = c32StrokeAA( svF, svJx, svJy, 0.50, 0.20, svDx, svDy ) * smoothstep( 0.05, 0.18, hFrac );
      } else if ( svH < 0.18 ) {
        // 上中带零星向阳亮青柠小色块
        float mC = c32StrokeAA( svF, svJx, svJy + 0.08, 0.34, 0.24, svDx, svDy );
        sideChipLit = mC * smoothstep( 0.40, 0.66, hFrac );
      } else if ( svH < 0.22 ) {
        // 上中带零星深翠叶隙小色块
        float mD = c32StrokeAA( svF, svJx, svJy + 0.06, 0.36, 0.23, svDx, svDy );
        sideChipDark = mD * smoothstep( 0.32, 0.58, hFrac );
      }
    }

    vec3 sideLitBase = mix( H_DEEP, mix( H_SHD, H_LIT, 0.26 ), smoothstep( 0.0, 0.36, hFrac ) );
    sideLitBase = mix( sideLitBase, H_LIT, sideStroke * 0.88 );
    vec3 sideLit = mix( sideLitBase, H_LIT, litMidMask );
    sideLit = mix( sideLit, H_HI, litTopMask );
    sideLit = mix( sideLit, H_SUN, sideChipLit * 0.82 );
    sideLit = mix( sideLit, H_SHD, sideChipDark * 0.52 * ( 1.0 - litTopMask * 0.45 ) );

    float shdTopMask = smoothstep( 0.70 - hAA, 0.70 + hAA, hFrac + sawDrape );
    vec3 sideShd = mix( H_DEEP, H_SHD, smoothstep( 0.0, 0.34, hFrac ) );
    sideShd = mix( sideShd, H_LIT, max( shdTopMask * 0.90, max( sideStroke * 0.82, sideChipLit * 0.58 ) ) );
    sideShd = mix( sideShd, H_DEEP, sideChipDark * 0.48 );

    toonCol = mix( sideShd, sideLit, inLit );
    if ( uSnowAmount > 0.01 && vWPos3to2.x < 1050.0 ) {
      float lipM = smoothstep( 0.62 - hAA, 0.76 + hAA, hFrac + sawDrape * 0.65 ) * uSnowAmount * 0.95;
      vec3 snLip = mix( vec3( 0.75, 0.77, 0.97 ), vec3( 1.00, 0.985, 0.935 ), inLit );
      toonCol = mix( toonCol, snLip, lipM );
    }
  }

  // 艺术补色光影与近淡远深规律：受光面承接暖阳，阴影面独立承接天蓝/靛紫补色（黄昏绝不被橙光染脏！）
  float shFar = smoothstep( -26.0, 48.0, vViewPosition.z - uCamFocusDist );
  float litWeight = wn.y > 0.55 ? smoothstep( 0.26, 0.54, castVis ) : inLit;
  vec3 dayLitMod = mix( vec3( 1.02, 1.01, 0.96 ), mix( vec3( 1.0 ), uSunTint * 1.15, 0.62 ), uSunsetFactor );
  vec3 dayShdNear = mix( vec3( 0.94, 1.04, 1.16 ), vec3( 0.80, 0.88, 1.24 ), uSunsetFactor );
  vec3 dayShdFar  = mix( vec3( 0.72, 0.82, 1.14 ), vec3( 0.56, 0.64, 1.16 ), uSunsetFactor );
  vec3 dayShdMod  = mix( dayShdNear, dayShdFar, shFar );
  vec3 envMod = mix( vec3( 0.175, 0.235, 0.395 ), mix( dayShdMod, dayLitMod, litWeight ), uDayFactor );
  vec3 outShrub = toonCol * envMod;
  // 明暗交界补色微晕（雪天绿篱顶檐额外带淡薰衣草紫与浅暖黄边缘光）
  float rimTerm = 4.0 * litWeight * ( 1.0 - litWeight );
  outShrub += mix( vec3( 0.012, 0.008, 0.016 ), vec3( 0.032, 0.014, 0.024 ), uSunsetFactor ) * rimTerm * uDayFactor;
  if ( uSnowAmount > 0.01 && vWPos3to2.x < 1050.0 ) {
    outShrub += ( vec3( 0.052, 0.022, 0.084 ) * rimTerm + vec3( 0.030, 0.024, 0.002 ) * litWeight * smoothstep( 0.4, 0.9, wn.y ) ) * uSnowAmount * uDayFactor;
  }
  vec3 shN = normalize( normal );
  #if NUM_POINT_LIGHTS > 0
    IncidentLight shPl;
    vec3 shPacc = vec3( 0.0 );
    float shPn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], -vViewPosition, shPl );
      shPn = max( 0.0, dot( shN, shPl.direction ) );
      shPacc += shPl.color * ( shPn > 1e-4 ? ( 0.72 * pow( shPn, 0.72 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    outShrub += H_HI * RECIPROCAL_PI * shPacc;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    IncidentLight shSl;
    vec3 shSacc = vec3( 0.0 );
    float shSn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], -vViewPosition, shSl );
      shSn = max( 0.0, dot( shN, shSl.direction ) );
      shSacc += shSl.color * ( shSn > 1e-4 ? ( 0.75 * pow( shSn, 0.72 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    outShrub += H_HI * RECIPROCAL_PI * shSacc;
  #endif
  outgoingLight = mix( outgoingLight, outShrub, uStyleMix );
}
`;

// 1a) 红叶石楠 / 暗紫观叶灌木水彩三色手绘着色（与全校水彩灌木及 autumn_coral 梅紫暗腹同源，告别死板暗褐泥球）
const PHOTINIA_SHRUB_FRAGMENT_BLOCK = /* glsl */ `
vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
if ( uStyleMix > 0.01 ) {
  vec3 wn = normalize( vWNorm3to2 );
  vec3 albedo = max( diffuseColor.rgb, vec3( 0.012 ) );
  float rawNdl = dot( wn, uSunDir );
  float baseLuma = max( 0.015, dot( albedo, vec3( 0.299, 0.587, 0.114 ) ) );
  float directLuma = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
  float expectedDirect = max( 0.0, rawNdl ) * baseLuma * 0.58 * max( 0.25, uDayFactor );
  float castVis = rawNdl > 0.08 ? clamp( directLuma / max( 0.002, expectedDirect ), 0.0, 1.0 ) : 1.0;
  float smSoft = smoothstep( 0.18, 0.72, castVis );

  const vec3 P_SUN  = vec3( 0.565, 0.180, 0.165 ); // 吉卜力晴光暖莓红块面光斑
  const vec3 P_HI   = vec3( 0.395, 0.108, 0.132 ); // 晴光水彩红叶石楠莓红顶
  const vec3 P_LIT  = vec3( 0.245, 0.065, 0.112 ); // 温润酒红梅子垂挂锯齿过渡边 + 竖笔触
  const vec3 P_SHD  = vec3( 0.118, 0.048, 0.122 ); // 透气冷梅紫水彩暗腹（与元宝枫暗腹同源！）
  const vec3 P_DEEP = vec3( 0.080, 0.034, 0.095 );

  vec3 keySun = normalize( vec3( uSunDir.x * 0.34, max( 0.91, uSunDir.y ), uSunDir.z * 0.34 ) );
  float ndl = dot( wn, keySun );
  float pWpp = max( length( dFdx( vWPos3to2 ) ), length( dFdy( vWPos3to2 ) ) );
  float pBrushFade = 1.0 - smoothstep( 0.080, 0.190, pWpp );
  float pStrokeAA = clamp( 0.055 + pWpp * 0.90, 0.055, 0.22 );
  float wash = c32Noise3( vWPos3to2 * 0.85 ) - 0.5;
  float pRib = c32Noise3( vec3( vWPos3to2.x * 2.1, vWPos3to2.y * 0.48, vWPos3to2.z * 2.1 ) + vec3( 4.1, 1.7, 6.3 ) );
  float lit = ndl * 0.76 + wn.y * 0.24 + ( pRib - 0.5 ) * 0.26 * pBrushFade + wash * 0.07;
  float pLitAA = clamp( 0.048 + pWpp * 0.65, 0.048, 0.16 );

  vec3 shdCol = mix( P_DEEP, P_SHD, 0.45 + 0.55 * clamp( vUv3to2.y, 0.0, 1.0 ) );
  float pBelly = smoothstep( 0.62 - pStrokeAA, 0.62 + pStrokeAA, pRib ) * ( 1.0 - smoothstep( 0.55, 0.82, abs( wn.y ) ) ) * pBrushFade;
  shdCol = mix( shdCol, P_LIT, pBelly * 0.68 );
  float pSpot = smoothstep( 0.52 - pStrokeAA * 0.6, 0.52 + pStrokeAA * 0.6, pRib * 0.65 + ( wash + 0.5 ) * 0.35 );
  vec3 pTopCol = mix( P_HI, P_SUN, pSpot * 0.82 );
  vec3 toonCol = mix( shdCol, P_LIT, smoothstep( 0.45 - pLitAA, 0.45 + pLitAA, lit ) );
  toonCol = mix( toonCol, pTopCol * ( 1.0 + wash * 0.06 ), smoothstep( 0.58 - pLitAA, 0.58 + pLitAA, lit ) );
  if ( uSnowAmount > 0.01 && vWPos3to2.x < 1050.0 ) {
    float pSn = smoothstep( 0.24, 0.62, wn.y + wash * 0.16 ) * uSnowAmount * 0.94;
    toonCol = mix( toonCol, mix( vec3( 0.68, 0.79, 0.95 ), vec3( 0.97, 0.99, 1.00 ), smSoft ), pSn );
  }

  vec3 sunMod = mix( vec3( 0.175, 0.235, 0.395 ), mix( vec3( 1.0 ), uSunTint * 1.03, 0.38 ), uDayFactor );
  outgoingLight = mix( outgoingLight, toonCol * sunMod, uStyleMix );
}
`;

// 1b) 松柏占位与特例水彩松柏着色（与全校 evergreen_jade 青岚水彩松柏严格同源同色）
function makeSolidFoliageBlock(mode = 'cone') {
  if (mode === 'hedge' || mode === 'bush') return UNIFIED_SHRUB_FRAGMENT_BLOCK;
  return /* glsl */ `
vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
if ( uStyleMix > 0.01 ) {
  vec3 wn = normalize( vWNorm3to2 );
  vec3 albedo = max( diffuseColor.rgb, vec3( 0.012 ) );

  float rawNdl = dot( wn, uSunDir );
  float baseLuma = max( 0.015, dot( albedo, vec3( 0.299, 0.587, 0.114 ) ) );
  float directLuma = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
  float expectedDirect = max( 0.0, rawNdl ) * baseLuma * 0.58 * max( 0.25, uDayFactor );
  float castVis = rawNdl > 0.08 ? clamp( directLuma / max( 0.002, expectedDirect ), 0.0, 1.0 ) : 1.0;

  vec3 keyDir = normalize( vec3( uSunDir.x * 0.55, max( 0.82, uSunDir.y ), uSunDir.z * 0.55 ) );
  float ndl = dot( wn, keyDir );
  float wash = ( c32Noise3( vWPos3to2 * 0.52 ) * 0.65 + c32Noise3( vWPos3to2 * 1.15 + vec3( 7.1, 3.3, 11.5 ) ) * 0.35 ) - 0.5;
  float baseLit = clamp( ndl * 0.56 + wn.y * 0.24 + 0.24, 0.0, 1.0 );
  float t = clamp( mix( baseLit * 0.48 + 0.06, baseLit, smoothstep( 0.18, 0.72, castVis ) ) + wash * 0.14, 0.0, 1.0 );

  const vec3 cHi   = vec3( 0.128, 0.320, 0.112 );
  const vec3 cLit  = vec3( 0.052, 0.195, 0.105 );
  const vec3 cShd  = vec3( 0.018, 0.096, 0.092 );
  const vec3 cDeep = vec3( 0.009, 0.056, 0.064 );
  vec3 toonCol = mix( cDeep, cShd, smoothstep( 0.14, 0.26, t ) );
  toonCol = mix( toonCol, cLit, smoothstep( 0.42, 0.54, t ) );
  toonCol = mix( toonCol, cHi,  smoothstep( 0.70, 0.80, t ) );

  vec3 sunMod = mix( vec3( 0.175, 0.235, 0.395 ), mix( vec3( 1.0 ), uSunTint * 1.03, 0.38 ), uDayFactor );
  outgoingLight = mix( outgoingLight, toonCol * sunMod, uStyleMix );
}
`;
}

// 2) 清雅暖木水彩树干着色（与 Campus_CozyTrees 严格同源：克制冷暖微晕 + 极细不规则竖向手绘木纹 + 柔和接地暖土压影）
const BARK_FRAGMENT_BLOCK = /* glsl */ `
vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
if ( uStyleMix > 0.01 ) {
  vec3 wn = normalize( vWNorm3to2 );
  vec3 albedo = max( diffuseColor.rgb, vec3( 0.015 ) );
  float bLum = dot( albedo, vec3( 0.299, 0.587, 0.114 ) );
  float isPale = smoothstep( 0.18, 0.30, bLum );

  // 克制冷暖微晕暖木水彩（仅 2 次 2D 噪声，无突兀湿边花斑与绿苔染）
  float treeSeed = c32Hash2( floor( vWPos3to2.xz * 0.42 + vec2( 0.5 ) ) );
  float diag = vWPos3to2.x * 0.72 + vWPos3to2.z * 0.69;
  float pool1 = c32Noise2( vec2( diag * 0.62 + treeSeed * 9.0, vWPos3to2.y * 0.48 ) );
  float pool2 = c32Noise2( vec2( diag * 1.35 + pool1 * 0.50, vWPos3to2.y * 0.92 - pool1 * 0.30 ) + vec2( 11.1, 4.7 ) );
  float wash = clamp( pool1 * 0.65 + pool2 * 0.35, 0.0, 1.0 );

  vec3 dLitWarm = vec3( 0.472, 0.294, 0.166 );
  vec3 dLitCool = vec3( 0.344, 0.216, 0.140 );
  vec3 dShdWarm = vec3( 0.190, 0.118, 0.086 );
  vec3 dShdCool = vec3( 0.134, 0.090, 0.082 );

  vec3 pLitWarm = vec3( 0.544, 0.464, 0.360 );
  vec3 pLitCool = vec3( 0.432, 0.386, 0.318 );
  vec3 pShdWarm = vec3( 0.254, 0.220, 0.190 );
  vec3 pShdCool = vec3( 0.190, 0.176, 0.172 );

  vec3 bLit = mix( mix( dLitCool, dLitWarm, smoothstep( 0.18, 0.82, wash ) ),
                   mix( pLitCool, pLitWarm, smoothstep( 0.18, 0.82, wash ) ), isPale );
  vec3 bShd = mix( mix( dShdCool, dShdWarm, smoothstep( 0.18, 0.82, pool2 ) ),
                   mix( pShdCool, pShdWarm, smoothstep( 0.18, 0.82, pool2 ) ), isPale );

  float ndl = dot( wn, uSunDir );
  float lit = smoothstep( -0.32, 0.54, ndl + ( pool1 - 0.5 ) * 0.18 );
  vec3 barkCol = mix( bShd, bLit, lit );

  // 极细不规则竖向手绘装饰木纹（沿圆柱法线方位角无缝 26 列，无 dFdx 导数块，随距平滑淡出零闪烁）
  float bCamD = length( cameraPosition - vWPos3to2 );
  float sideMask = 1.0 - smoothstep( 0.60, 0.86, abs( wn.y ) );
  float lineVis = ( 1.0 - smoothstep( 16.0, 44.0, bCamD ) ) * sideMask;
  if ( lineVis > 0.01 ) {
    float ang01 = atan( wn.z, wn.x ) * 0.15915494309 + 0.5;
    float uA = ang01 * 26.0;
    float cA = mod( floor( uA ), 26.0 );
    float fA = fract( uA );
    float cHA = c32Hash2( vec2( cA + treeSeed * 37.0, 3.17 ) );
    float yCA = vWPos3to2.y * ( 0.78 + cHA * 0.96 ) + cHA * 17.3;
    float sA = floor( yCA );
    float syA = fract( yCA );
    float sHA1 = c32Hash2( vec2( cA + treeSeed * 53.0, sA + 11.7 ) );
    float sHA2 = c32Hash2( vec2( cA * 1.7 + 7.3, sA * 2.3 + treeSeed * 19.0 ) );
    float ctrA = 0.20 + sHA2 * 0.60 + sin( vWPos3to2.y * 2.3 + sHA1 * 6.28 ) * 0.030;
    float hwA = 0.038 + fract( sHA1 * 7.3 ) * 0.022;
    float aaA = max( 0.030, bCamD * 0.0044 );
    float xMA = 1.0 - smoothstep( hwA, hwA + aaA, abs( fA - ctrA ) );
    float y0A = 0.06 + fract( sHA2 * 5.1 ) * 0.24;
    float y1A = min( 0.94, y0A + 0.24 + fract( sHA1 * 3.7 ) * 0.46 );
    float yMA = smoothstep( y0A, y0A + 0.09, syA ) * ( 1.0 - smoothstep( y1A - 0.09, y1A, syA ) );
    float darkLine = step( 0.48, sHA1 ) * xMA * yMA * lineVis;
    barkCol = mix( barkCol, barkCol * vec3( 0.74, 0.70, 0.68 ), darkLine * mix( 0.42, 0.58, lit ) );
  }

  float hBase = smoothstep( 0.0, 0.36, vWPos3to2.y );
  float hTop  = smoothstep( 2.4, 5.2, vWPos3to2.y );
  vec3 earthFoot = mix( vec3( 0.165, 0.118, 0.088 ), vec3( 0.245, 0.215, 0.185 ), isPale );
  barkCol = mix( mix( barkCol * 0.87, earthFoot, 0.10 ), barkCol, hBase );
  barkCol *= mix( 1.0, 0.90, hTop * 0.45 );
  barkCol *= mix( vec3( 0.96, 0.97, 1.01 ), vec3( 1.05, 1.01, 0.96 ), treeSeed );

  vec3 sunMod = mix( vec3( 0.175, 0.235, 0.395 ), mix( vec3( 1.0 ), uSunTint * 1.04, 0.40 ), uDayFactor );
  outgoingLight = mix( outgoingLight, barkCol * sunMod, uStyleMix );
}
`;

// 3) 地面石板 / 园路 / 红砖低频错缝铺装着色
const PAVING_FRAGMENT_BLOCK = /* glsl */ `
vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
if ( uStyleMix > 0.01 ) {
  vec3 albedo = max( diffuseColor.rgb, vec3( 0.015 ) );
  float baseLuma = max( 0.015, dot( albedo, vec3( 0.299, 0.587, 0.114 ) ) );
  float directLuma = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
  float expectedDirect = max( 0.15, uSunDir.y ) * baseLuma * 0.55 * max( 0.25, uDayFactor );
  float shadowVis = clamp( directLuma / max( 0.002, expectedDirect ), 0.0, 1.0 );

  vec2 pGrid = vWPos3to2.xz * 0.72;
  pGrid.x += mod( floor( pGrid.y ), 2.0 ) * 0.48;
  float tileTone = c32Hash2( floor( pGrid ) );
  float softWear = c32Noise2( vWPos3to2.xz * 0.26 );
  float pvPxW = max( length( dFdx( vWPos3to2 ) ), length( dFdy( vWPos3to2 ) ) );
  float tileFade = 1.0 - smoothstep( 0.16, 0.45, pvPxW );
  float slabMod = 0.975 + smoothstep( 0.42, 0.48, tileTone ) * 0.025 * tileFade + ( softWear - 0.5 ) * 0.036;

  // 3) 地面石板 / 园路 / 红砖低频错缝铺装着色（融合补色艺术阴影 + 近处清透稍淡/远处深邃蓝紫渐变 + 交界暖紫微晕！）
  vec3 litStone = albedo * slabMod * mix( vec3( 1.03, 1.01, 0.95 ), vec3( 1.06, 0.97, 0.84 ), uSunsetFactor );
  float pvSnCov = 0.0;
  if ( uSnowAmount > 0.01 && vWPos3to2.x < 1050.0 ) {
    float pvSnA = c32Noise2( vWPos3to2.xz * 0.062 + vec2( 3.7, 11.9 ) );
    float pvSnB = c32Noise2( vWPos3to2.xz * 0.195 + vec2( 21.3, 5.1 ) );
    float pvSnDrift = pvSnA * 0.66 + pvSnB * 0.34;
    pvSnCov = mix( 0.86, 0.98, smoothstep( 0.22, 0.68, pvSnDrift ) ) * uSnowAmount;
    vec3 pvSnowLit = mix( vec3( 0.945, 0.958, 1.00 ), vec3( 1.00, 0.988, 0.945 ), smoothstep( 0.28, 0.74, pvSnDrift ) );
    litStone = mix( litStone, pvSnowLit, pvSnCov );
  }
  float pvFar = smoothstep( -26.0, 48.0, vViewPosition.z - uCamFocusDist );
  // 宽幅阴影内手绘天蓝 ↔ 薰衣草紫柔和水彩游走（告别单调死灰平板影！）
  float pvHueDrift = c32Noise2( vWPos3to2.xz * 0.045 + vec2( 7.1, 13.3 ) );
  float pvWarmObj = clamp( ( albedo.r - albedo.b ) * 1.6, 0.0, 1.0 );
  // 白天：近处清透天青淡紫 → 远处深邃钴蓝靛紫；黄昏：近处梦幻淡薰衣草蓝 → 远处深邃暮光宝蓝靛紫！
  vec3 pvShdNearDay = mix( vec3( 0.62, 0.73, 0.95 ), vec3( 0.68, 0.69, 0.98 ), pvHueDrift * 0.55 + pvWarmObj * 0.35 );
  vec3 pvShdFarDay  = mix( vec3( 0.43, 0.53, 0.84 ), vec3( 0.49, 0.50, 0.88 ), pvHueDrift * 0.55 + pvWarmObj * 0.35 );
  vec3 pvShdNearSun = mix( vec3( 0.54, 0.60, 0.96 ), vec3( 0.66, 0.56, 0.98 ), pvHueDrift * 0.55 + pvWarmObj * 0.30 );
  vec3 pvShdFarSun  = mix( vec3( 0.33, 0.38, 0.80 ), vec3( 0.42, 0.36, 0.84 ), pvHueDrift * 0.55 + pvWarmObj * 0.30 );
  vec3 pvShdMul = mix( mix( pvShdNearDay, pvShdFarDay, pvFar ), mix( pvShdNearSun, pvShdFarSun, pvFar ), uSunsetFactor );
  vec3 pvShdAdd = mix(
    mix( vec3( 0.012, 0.022, 0.052 ), vec3( 0.010, 0.016, 0.048 ), pvFar ),
    mix( vec3( 0.024, 0.018, 0.058 ), vec3( 0.016, 0.012, 0.052 ), pvFar ),
    uSunsetFactor
  );
  vec3 shdStone = litStone * pvShdMul + pvShdAdd;
  float pvLitMask = smoothstep( 0.32, 0.58, shadowVis );
  vec3 stoneCol = mix( shdStone, litStone, pvLitMask );
  // 光影边缘印象派暖桃紫补色过渡晕 + 积雪光照边缘淡淡薰衣草紫与暖黄微光
  float pvEdge = 4.0 * pvLitMask * ( 1.0 - pvLitMask );
  stoneCol += mix( vec3( 0.016, 0.010, 0.022 ), vec3( 0.045, 0.018, 0.036 ), uSunsetFactor ) * pvEdge;
  if ( pvSnCov > 0.01 ) {
    stoneCol += ( vec3( 0.056, 0.022, 0.088 ) * pvEdge + vec3( 0.034, 0.026, 0.002 ) * pvLitMask ) * pvSnCov;
  }

  vec3 pvLitSun = mix( mix( vec3( 1.0 ), uSunTint * 1.04, 0.35 ), mix( vec3( 1.0 ), uSunTint * 1.18, 0.66 ), uSunsetFactor );
  vec3 pvDayEnv = mix( vec3( 1.0 ), pvLitSun, pvLitMask );
  vec3 sunMod = mix( vec3( 0.175, 0.235, 0.395 ), pvDayEnv, uDayFactor );
  vec3 outPave = stoneCol * sunMod;
  vec3 pvN = normalize( normal );
  #if NUM_POINT_LIGHTS > 0
    IncidentLight pvPl;
    vec3 pvPacc = vec3( 0.0 );
    float pvPn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], -vViewPosition, pvPl );
      pvPn = max( 0.0, dot( pvN, pvPl.direction ) );
      pvPacc += pvPl.color * ( pvPn > 1e-4 ? ( 0.82 * pow( pvPn, 0.72 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    outPave += albedo * RECIPROCAL_PI * pvPacc;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    IncidentLight pvSl;
    vec3 pvSacc = vec3( 0.0 );
    float pvSn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], -vViewPosition, pvSl );
      pvSn = max( 0.0, dot( pvN, pvSl.direction ) );
      pvSacc += pvSl.color * ( pvSn > 1e-4 ? ( 0.85 * pow( pvSn, 0.72 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    outPave += albedo * RECIPROCAL_PI * pvSacc;
  #endif
  outgoingLight = mix( outgoingLight, outPave, uStyleMix );
}
`;

// 4) 治愈系双阶草坪（三档色斑 + 踩秃图 + 树影手绘竖线条草叶，零动态风摆开销）
const LAWN_FRAGMENT_BLOCK = /* glsl */ `
vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
if ( uStyleMix > 0.01 ) {
  vec3 albedo = max( diffuseColor.rgb, vec3( 0.012 ) );
  float baseLuma = max( 0.015, dot( albedo, vec3( 0.299, 0.587, 0.114 ) ) );
  float directLuma = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
  float expectedDirect = max( 0.15, uSunDir.y ) * baseLuma * 0.55 * max( 0.25, uDayFactor );
  float shadowVis = clamp( directLuma / max( 0.002, expectedDirect ), 0.0, 1.0 );

  vec3 litGrass = c32LawnLit(albedo, vWPos3to2.xz);
  // 吉卜力×皮克敏柔和林荫草色（实测对齐参考图 #57954f 温润深草绿，彻底消除刺眼青蓝硬影块！）
  float lwFar = smoothstep( -26.0, 48.0, vViewPosition.z - uCamFocusDist );
  float lwDrift = c32Noise2( vWPos3to2.xz * 0.055 + vec2( 11.3, 4.7 ) );
  vec3 shdGDayNear = litGrass * mix( vec3( 0.66, 0.71, 0.79 ), vec3( 0.62, 0.69, 0.83 ), lwDrift ) + vec3( 0.002, 0.008, 0.010 );
  vec3 shdGDayFar  = litGrass * mix( vec3( 0.55, 0.61, 0.73 ), vec3( 0.51, 0.59, 0.77 ), lwDrift ) + vec3( 0.002, 0.006, 0.010 );
  vec3 shdGSunNear = litGrass * mix( vec3( 0.54, 0.58, 0.84 ), vec3( 0.60, 0.54, 0.88 ), lwDrift ) + vec3( 0.012, 0.018, 0.042 );
  vec3 shdGSunFar  = litGrass * mix( vec3( 0.42, 0.46, 0.74 ), vec3( 0.46, 0.42, 0.78 ), lwDrift ) + vec3( 0.008, 0.014, 0.036 );
  vec3 shadowGrass = mix( mix( shdGDayNear, shdGDayFar, lwFar ), mix( shdGSunNear, shdGSunFar, lwFar ), uSunsetFactor );
  vec3 midGrass = mix( shadowGrass, litGrass, 0.50 );
  float edgeFeather = ( c32Noise2( vWPos3to2.xz * 0.45 + vec2( 3.1, 8.9 ) ) - 0.5 ) * 0.14;
  float inLit = smoothstep( 0.08, 0.84, shadowVis + edgeFeather );
  vec3 grassCol = mix( shadowGrass, litGrass, inLit );
  float lwEdge = 4.0 * inLit * ( 1.0 - inLit );
  grassCol += mix( vec3( 0.004, 0.008, 0.004 ), vec3( 0.026, 0.014, 0.020 ), uSunsetFactor ) * lwEdge;

  // 关闭草坪地表生硬 2D 方块假花点，完全交由立体 3D 皮克敏花丛呈现洁净吉卜力水彩草毯
  float flMask = 0.0;
  float gSub = 0.0;

  // 去掉树影内生硬的横排矩形条纹（保留丝绒通透水彩林荫）
  float shLineCov = 0.0;
  if ( flMask > 0.01 ) {
    vec3 litFlCol = gSub < 0.46 ? vec3( 0.95, 0.94, 0.84 )
                  : ( gSub < 0.88 ? vec3( 0.96, 0.76, 0.16 ) : vec3( 0.88, 0.44, 0.14 ) );
    vec3 shFlCol  = gSub < 0.50 ? vec3( 0.56, 0.72, 0.74 ) : vec3( 0.66, 0.54, 0.24 );
    vec3 flCol = mix( shFlCol, litFlCol, inLit );
    grassCol = mix( grassCol, flCol, flMask * ( 1.0 - uSnowAmount ) * mix( 0.55, 1.0, inLit ) * ( 1.0 - shLineCov ) );
  }
  if ( uSnowAmount > 0.01 && vWPos3to2.x < 1050.0 ) {
    float lwSnA = c32Noise2( vWPos3to2.xz * 0.052 + vec2( 9.2, 4.1 ) );
    float lwSnB = c32Noise2( vWPos3to2.xz * 0.165 + vec2( 17.5, 29.3 ) );
    float lwSnVal = lwSnA * 0.65 + lwSnB * 0.35;
    float lwSnCov = mix( 0.93, 0.995, smoothstep( 0.18, 0.68, lwSnVal ) ) * uSnowAmount;
    vec3 snLit = mix( vec3( 0.955, 0.962, 1.00 ), vec3( 1.00, 0.986, 0.935 ), smoothstep( 0.26, 0.74, lwSnVal ) );
    vec3 snShdDay = mix( vec3( 0.65, 0.70, 0.96 ), vec3( 0.50, 0.54, 0.88 ), lwFar );
    vec3 snShdSun = mix( vec3( 0.64, 0.60, 0.96 ), vec3( 0.46, 0.42, 0.86 ), lwFar );
    vec3 snShd = mix( snShdDay, snShdSun, uSunsetFactor ) * ( 0.95 + 0.08 * lwSnVal );
    vec3 snGrass = mix( snShd, snLit, inLit ) + vec3( 0.058, 0.024, 0.092 ) * lwEdge + vec3( 0.032, 0.026, 0.002 ) * inLit * smoothstep( 0.42, 0.85, lwSnVal );
    grassCol = mix( grassCol, snGrass, lwSnCov );
  }

  vec3 lwLitSun = mix( mix( vec3( 1.0 ), uSunTint * 1.04, 0.36 ), mix( vec3( 1.0 ), uSunTint * 1.18, 0.66 ), uSunsetFactor );
  vec3 sunMod = mix( vec3( 0.175, 0.235, 0.395 ), mix( vec3( 1.0 ), lwLitSun, inLit ), uDayFactor );
  outgoingLight = mix( outgoingLight, grassCol * sunMod, uStyleMix );
}
`;

function patchStandardMat(mat, cacheKey, fragBlock) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData._campus3to2Patched) return false;
  mat.userData._campus3to2Patched = cacheKey;
  const prevCompile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile(shader, renderer);
    Object.assign(shader.uniforms, CAMPUS_3TO2_UNIFORMS);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL_VERTEX_COMMON_STATIC)
      .replace('#include <worldpos_vertex>', VERTEX_PASS_STATIC);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_FRAG_COMMON)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', fragBlock);
  };
  mat.needsUpdate = true;
  return true;
}

// ==================================================
// 2. 768×768 全校地面光栅图：烘焙踩秃图 + 安全草坪补植占位（比 1536×1536 提速 4 倍）
// ==================================================
function buildCampusGroundRasterAndExtraFlora(root, options = {}) {
  const MIN_X = -164, MAX_X = 506, MIN_Z = -640, MAX_Z = 108;
  const GW = 768, GH = 768;
  const cellMap = new Uint8Array(GW * GH);
  const heightMap = new Float32Array(GW * GH);
  const roadMask = new Uint8Array(GW * GH);
  let _paintRoad = false;
  const scaleX = GW / (MAX_X - MIN_X);
  const scaleZ = GH / (MAX_Z - MIN_Z);

  const toGX = (x) => Math.floor((x - MIN_X) * scaleX);
  const toGZ = (z) => Math.floor((z - MIN_Z) * scaleZ);

  const rasterTri = (ax, az, bx, bz, cx, cz, code, yVal) => {
    const x0 = Math.max(0, Math.min(GW - 1, Math.floor(Math.min(ax, bx, cx))));
    const x1 = Math.max(0, Math.min(GW - 1, Math.ceil(Math.max(ax, bx, cx))));
    const z0 = Math.max(0, Math.min(GH - 1, Math.floor(Math.min(az, bz, cz))));
    const z1 = Math.max(0, Math.min(GH - 1, Math.ceil(Math.max(az, bz, cz))));
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(area) < 1e-5) return;
    const invA = 1.0 / area;
    const eps = code === 1 ? -0.02 : -0.04;
    let painted = false;
    for (let gz = z0; gz <= z1; gz++) {
      const pz = gz + 0.5;
      for (let gx = x0; gx <= x1; gx++) {
        const px = gx + 0.5;
        const w0 = ((bx - px) * (cz - pz) - (bz - pz) * (cx - px)) * invA;
        const w1 = ((cx - px) * (az - pz) - (cz - pz) * (ax - px)) * invA;
        const w2 = 1.0 - w0 - w1;
        if (w0 >= eps && w1 >= eps && w2 >= eps) {
          const idx = gz * GW + gx;
          if (code === 1) {
            if (cellMap[idx] === 0) {
              cellMap[idx] = 1;
              heightMap[idx] = yVal;
            }
          } else {
            cellMap[idx] = code;
            if (_paintRoad) roadMask[idx] = 1;
          }
          painted = true;
        }
      }
    }
    if (!painted && code !== 1) {
      const cgx = Math.max(0, Math.min(GW - 1, Math.floor((ax + bx + cx) / 3)));
      const cgz = Math.max(0, Math.min(GH - 1, Math.floor((az + bz + cz) / 3)));
      cellMap[cgz * GW + cgx] = code;
    }
  };

  root.updateMatrixWorld(true);
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), triN = new THREE.Vector3();

  const rasterMeshTop = (obj, code, yMin = -0.25, yMax = 0.72) => {
    const geo = obj.geometry;
    if (!geo || !geo.attributes?.position) return;
    const pos = geo.attributes.position;
    const idx = geo.index;
    const matW = obj.matrixWorld;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    if (triCount > 80000) return;

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(matW);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matW);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matW);
      const yAvg = (vA.y + vB.y + vC.y) / 3;
      if (yAvg < yMin || yAvg > yMax) continue;
      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      triN.crossVectors(e1, e2);
      if (Math.abs(triN.y) < triN.length() * 0.62) continue;
      rasterTri(
        (vA.x - MIN_X) * scaleX, (vA.z - MIN_Z) * scaleZ,
        (vB.x - MIN_X) * scaleX, (vB.z - MIN_Z) * scaleZ,
        (vC.x - MIN_X) * scaleX, (vC.z - MIN_Z) * scaleZ,
        code, yAvg
      );
    }
  };

  const ALL_PAVING_HEX = new Set([
    'e7e1d2', 'c9c2b0', 'd8d1c2', 'd2cdc2', 'd6d0c0', 'cbc6b8', 'dad4c6',
    'b47f72', '8d6359', '8e9298', 'c8d0d6', 'd4dade', 'd9d4c7', 'b8b6ae', 'b56b5a',
  ]);
  const isPavingMat = (m) => {
    if (!m) return false;
    return m === CAMPUS_PLAZA_STONE_MAT
      || m === CAMPUS_SIDEWALK_MAT
      || m === CAMPUS_RED_BRICK_MAT
      || m.userData?._campus3to2Patched === 'campus_t3_paving_v5'
      || (m.color && ALL_PAVING_HEX.has(m.color.getHexString()));
  };

  // Pass 1：标记草地 + 收集已有乔木位置
  const canopyGeo = createCampusPixelCanopyGeometry();
  const treeZoneMask = new Uint8Array(GW * GH);
  const existingTreePts = [];
  const stampTreeCircle = (wx, wz, radiusM = 6.2) => {
    existingTreePts.push([wx, wz]);
    const cgx = toGX(wx), cgz = toGZ(wz);
    const rx = Math.ceil(radiusM * scaleX);
    const rz = Math.ceil(radiusM * scaleZ);
    const r2 = rx * rx;
    for (let dz = -rz; dz <= rz; dz++) {
      const gz = cgz + dz;
      if (gz < 1 || gz >= GH - 1) continue;
      for (let dx = -rx; dx <= rx; dx++) {
        const gx = cgx + dx;
        if (gx < 1 || gx >= GW - 1) continue;
        if (dx * dx + dz * dz <= r2) treeZoneMask[gz * GW + gx] = 1;
      }
    }
  };

  const nonLawnMeshes = [];
  const autoCuratedBoxes = [];
  const box = new THREE.Box3();
  const curatedTmpBox = new THREE.Box3();
  const instMat = new THREE.Matrix4();
  const instWorld = new THREE.Matrix4();
  const instBox = new THREE.Box3();
  const tmpPos = new THREE.Vector3();

  root.traverse((obj) => {
    if (obj.userData && (obj.userData.curatedFoliage === true || obj.userData.noAutoScatter === true || Array.isArray(obj.userData.noAutoScatterBox))) {
      const explicit = obj.userData.noAutoScatterBox;
      if (Array.isArray(explicit) && explicit.length === 4 && explicit.every(Number.isFinite)) {
        autoCuratedBoxes.push([
          Math.min(explicit[0], explicit[2]),
          Math.min(explicit[1], explicit[3]),
          Math.max(explicit[0], explicit[2]),
          Math.max(explicit[1], explicit[3]),
        ]);
      } else {
        curatedTmpBox.setFromObject(obj);
        if (!curatedTmpBox.isEmpty()) {
          autoCuratedBoxes.push([curatedTmpBox.min.x, curatedTmpBox.min.z, curatedTmpBox.max.x, curatedTmpBox.max.z]);
        }
      }
    }
    if (!obj.isMesh || !obj.geometry || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];

    if (obj.geometry === canopyGeo || obj.geometry.type === 'ConeGeometry') {
      if (obj.isInstancedMesh) {
        const cnt = Math.min(obj.count || 0, 2000);
        for (let i = 0; i < cnt; i++) {
          obj.getMatrixAt(i, instMat);
          instWorld.multiplyMatrices(obj.matrixWorld, instMat);
          tmpPos.setFromMatrixPosition(instWorld);
          stampTreeCircle(tmpPos.x, tmpPos.z, 6.8);
        }
      } else {
        tmpPos.setFromMatrixPosition(obj.matrixWorld);
        stampTreeCircle(tmpPos.x, tmpPos.z, 6.8);
      }
    }

    if (!obj.isInstancedMesh && mats.includes(CAMPUS_LAWN_MAT)) {
      rasterMeshTop(obj, 1, -0.25, 0.72);
    } else if (obj.isInstancedMesh) {
      if (mats.some(isPavingMat)) nonLawnMeshes.push(obj);
    } else {
      nonLawnMeshes.push(obj);
    }
  });

  // Pass 2：覆盖铺装(2)、道路/建筑(3)与水体(4)
  const isWaterObj = (obj, mats) => {
    const nm = (obj.name || '').toLowerCase();
    if (nm.includes('pond') || nm.includes('water') || nm.includes('lake') || nm.includes('pool')) return true;
    return mats.some((m) => {
      if (!m) return false;
      if (m.isShaderMaterial && m.uniforms && (m.uniforms.uPondBounds || m.uniforms.uTime)) return true;
      if (m.color) {
        const c = m.color;
        if (c.b > c.r * 1.18 && c.b > c.g * 0.96 && c.b > 0.35) return true;
      }
      return false;
    });
  };

  for (const obj of nonLawnMeshes) {
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    if (mats.some(isPavingMat)) {
      if (obj.isInstancedMesh) {
        const geo = obj.geometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        if (!geo.boundingBox) continue;
        const cnt = Math.min(obj.count || 0, 8000);
        for (let i = 0; i < cnt; i++) {
          obj.getMatrixAt(i, instMat);
          instWorld.multiplyMatrices(obj.matrixWorld, instMat);
          instBox.copy(geo.boundingBox).applyMatrix4(instWorld);
          if (instBox.max.y < -0.25 || instBox.min.y > 0.65) continue;
          const gx0 = Math.max(0, toGX(instBox.min.x)), gx1 = Math.min(GW - 1, toGX(instBox.max.x));
          const gz0 = Math.max(0, toGZ(instBox.min.z)), gz1 = Math.min(GH - 1, toGZ(instBox.max.z));
          for (let gz = gz0; gz <= gz1; gz++) {
            for (let gx = gx0; gx <= gx1; gx++) cellMap[gz * GW + gx] = 2;
          }
        }
      } else {
        rasterMeshTop(obj, 2, -0.25, 0.75);
      }
      continue;
    }

    const code = isWaterObj(obj, mats) ? 4 : 3;
    box.setFromObject(obj);
    if (box.max.y < -0.65 || box.min.y > 0.70) continue;
    const spanX = box.max.x - box.min.x;
    const spanZ = box.max.z - box.min.z;
    const spanY = box.max.y - box.min.y;
    if (spanX > 260 && spanZ > 260) continue;
    if (spanX < 0.28 && spanZ < 0.28) continue;

    const gType = obj.geometry?.type || '';
    if (
      code === 4
      || mats.includes(CAMPUS_ASPHALT_MAT)
      || spanY <= 1.5
      || gType === 'ExtrudeGeometry'
      || gType === 'ShapeGeometry'
      || gType === 'PlaneGeometry'
    ) {
      _paintRoad = mats.includes(CAMPUS_ASPHALT_MAT);
      rasterMeshTop(obj, code, -0.65, 0.75);
      _paintRoad = false;
      continue;
    }

    const gx0 = Math.max(0, toGX(box.min.x)), gx1 = Math.min(GW - 1, toGX(box.max.x));
    const gz0 = Math.max(0, toGZ(box.min.z)), gz1 = Math.min(GH - 1, toGZ(box.max.z));
    for (let gz = gz0; gz <= gz1; gz++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        if (cellMap[gz * GW + gx] === 1) cellMap[gz * GW + gx] = code;
      }
    }
  }

  // 烘焙路缘/墙脚「踩秃」邻接图（供草坪着色器读取）并暂存地面栅格给植被增密器
  {
    const wear = new Uint8Array(GW * GH * 4);
    for (let gz = 2; gz < GH - 2; gz++) {
      for (let gx = 2; gx < GW - 2; gx++) {
        const idx = gz * GW + gx;
        if (cellMap[idx] !== 1) continue;
        let lv = 0;
        for (let dz = -2; dz <= 2 && lv < 255; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            const v = cellMap[idx + dz * GW + dx];
            if (v === 2 || v === 3) lv = Math.max(lv, (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) ? 255 : 128);
          }
        }
        wear[idx * 4] = lv;
        wear[idx * 4 + 3] = 255;
      }
    }
    const wt = new THREE.DataTexture(wear, GW, GH);
    wt.minFilter = THREE.NearestFilter;
    wt.magFilter = THREE.NearestFilter;
    wt.generateMipmaps = false;
    wt.needsUpdate = true;
    CAMPUS_3TO2_UNIFORMS.uLawnWear.value = wt;
    CAMPUS_3TO2_UNIFORMS.uLawnWearBounds.value.set(MIN_X, MIN_Z, 1 / (MAX_X - MIN_X), 1 / (MAX_Z - MIN_Z));
    const mergedCuratedBoxes = [
      ...CAMPUS_CURATED_FOLIAGE_ZONES,
      ...autoCuratedBoxes,
      ...(Array.isArray(options.excludeBoxes) ? options.excludeBoxes : []),
    ];
    CAMPUS_GROUND_RASTER = { cellMap, roadMask, heightMap, GW, GH, MIN_X, MAX_X, MIN_Z, MAX_Z, curatedBoxes: mergedCuratedBoxes };
  }

  if (options.disableExtraScatter === true) {
    return { extraTrees: 0, lushShrubs: 0, curatedBoxes: CAMPUS_GROUND_RASTER.curatedBoxes.length };
  }

  // 在开阔纯草坪安全区生成补充乔木与灌木占位（由 replaceCampusTrees 统一实例化为 cozy 树）
  const h2 = (x, z) => {
    const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const isPureLawnDisk = (cgx, cgz, rCells) => {
    if (cgx - rCells < 2 || cgx + rCells >= GW - 2 || cgz - rCells < 2 || cgz + rCells >= GH - 2) return false;
    const r2 = rCells * rCells;
    for (let dz = -rCells; dz <= rCells; dz++) {
      const rowOff = (cgz + dz) * GW;
      for (let dx = -rCells; dx <= rCells; dx++) {
        if (dx * dx + dz * dz <= r2 && cellMap[rowOff + cgx + dx] !== 1) return false;
      }
    }
    return true;
  };
  const inSportsFieldExclusion = (wx, wz) => (wx > -145 && wx < 28 && wz > -78 && wz < 102);
  // 统一读取全部精雕植被区（静态单源 + 场景图内任意标记 userData.curatedFoliage/noAutoScatter 的片区），彻底避免随机撒点反向污染
  const allCuratedBoxes = CAMPUS_GROUND_RASTER.curatedBoxes;
  const inCuratedExclusion = (wx, wz) => {
    for (let i = 0; i < allCuratedBoxes.length; i++) {
      const b = allCuratedBoxes[i];
      if (wx > b[0] && wx < b[2] && wz > b[1] && wz < b[3]) return true;
    }
    return false;
  };

  const extraTreePool = [];
  const placedTreePts = existingTreePts.slice();
  const isFarFromTrees = (wx, wz, minDist) => {
    const d2 = minDist * minDist;
    for (let i = 0; i < placedTreePts.length; i++) {
      const dx = wx - placedTreePts[i][0];
      const dz = wz - placedTreePts[i][1];
      if (dx * dx + dz * dz < d2) return false;
    }
    return true;
  };

  for (let gz = 6; gz < GH - 6; gz += 4) {
    for (let gx = 6; gx < GW - 6; gx += 4) {
      const jx = gx + Math.floor((h2(gx, gz) - 0.5) * 3);
      const jz = gz + Math.floor((h2(gx + 13, gz + 7) - 0.5) * 3);
      if (!isPureLawnDisk(jx, jz, 3)) continue;
      const wx = MIN_X + (jx + 0.5) / scaleX;
      const wz = MIN_Z + (jz + 0.5) / scaleZ;
      if (inSportsFieldExclusion(wx, wz) || inCuratedExclusion(wx, wz)) continue;
      if (h2(jx + 31, jz + 19) > 0.56) continue;
      if (!isFarFromTrees(wx, wz, 6.0)) continue;
      const wy = heightMap[jz * GW + jx];
      const sc = 1.65 + h2(jx + 5, jz + 29) * 1.15;
      const trH = 2.4 + h2(jx + 41, jz) * 1.6;
      const tint = h2(jx + 71, jz + 3) > 0.80 ? 1 : 0;
      extraTreePool.push([wx, wy, wz, sc, trH, tint]);
      placedTreePts.push([wx, wz]);
    }
  }
  const capBalanced = (pool, cap, out) => {
    if (pool.length <= cap) {
      for (let i = 0; i < pool.length; i++) out.push(pool[i]);
    } else {
      const step = pool.length / cap;
      for (let i = 0; i < cap; i++) out.push(pool[Math.floor(i * step)]);
    }
  };
  const extraTrees = [];
  capBalanced(extraTreePool, 280, extraTrees);
  for (let i = 0; i < extraTrees.length; i++) stampTreeCircle(extraTrees[i][0], extraTrees[i][2], 6.8);

  const lushShrubPool = [];
  for (let gz = 4; gz < GH - 4; gz += 3) {
    for (let gx = 4; gx < GW - 4; gx += 3) {
      const jx = gx + Math.floor((h2(gx + 3, gz + 17) - 0.5) * 2);
      const jz = gz + Math.floor((h2(gx + 23, gz + 5) - 0.5) * 2);
      if (!isPureLawnDisk(jx, jz, 2)) continue;
      const wx = MIN_X + (jx + 0.5) / scaleX;
      const wz = MIN_Z + (jz + 0.5) / scaleZ;
      if (inSportsFieldExclusion(wx, wz) || inCuratedExclusion(wx, wz)) continue;
      const prob = treeZoneMask[jz * GW + jx] === 1 ? 0.26 : 0.08;
      if (h2(jx + 59, jz + 11) > prob) continue;
      const wy = heightMap[jz * GW + jx];
      const rad = 0.68 + h2(jx + 7, jz + 43) * 0.62;
      const sy = rad * (0.58 + h2(jx + 19, jz + 37) * 0.26);
      lushShrubPool.push([wx, wy, wz, rad, sy, rad * (0.90 + h2(jx, jz + 61) * 0.20), h2(jx + 83, jz) > 0.86 ? 1 : 0]);
    }
  }
  const lushShrubs = [];
  capBalanced(lushShrubPool, 760, lushShrubs);

  const dummy = new THREE.Object3D();
  if (extraTrees.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.26, 1.0, 6);
    trunkGeo.translate(0, 0.5, 0);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, CAMPUS_BARK_MAT, extraTrees.length);
    trunkInst.name = 'Campus_T3ssel8r_ExtraTreeTrunks';
    trunkInst.frustumCulled = false;
    for (let i = 0; i < extraTrees.length; i++) {
      const [wx, wy, wz, sc, trH] = extraTrees[i];
      dummy.position.set(wx, wy - 0.04, wz);
      dummy.rotation.set(0, h2(wx, wz) * Math.PI * 2, 0);
      dummy.scale.set(0.85 + sc * 0.14, trH, 0.85 + sc * 0.14);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    root.add(trunkInst);

    const mountCanopyBatch = (list, hex, name) => {
      if (!list.length) return;
      const instC = new THREE.InstancedMesh(canopyGeo, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.90 }), list.length);
      instC.name = name;
      instC.frustumCulled = false;
      for (let i = 0; i < list.length; i++) {
        const [wx, wy, wz, sc, trH] = list[i];
        dummy.position.set(wx, wy + trH + sc * 0.42, wz);
        dummy.rotation.set(0, h2(wx + 9, wz) * Math.PI * 2, 0);
        dummy.scale.set(sc, sc * (0.90 + h2(wx, wz + 17) * 0.22), sc);
        dummy.updateMatrix();
        instC.setMatrixAt(i, dummy.matrix);
      }
      instC.instanceMatrix.needsUpdate = true;
      root.add(instC);
    };
    mountCanopyBatch(extraTrees.filter((t) => t[5] === 0), 0x5ea642, 'Campus_T3ssel8r_ExtraTreesGreen');
    mountCanopyBatch(extraTrees.filter((t) => t[5] === 1), 0xdfb245, 'Campus_T3ssel8r_ExtraTreesAutumn');
  }

  if (lushShrubs.length > 0) {
    const shrubInst = new THREE.InstancedMesh(canopyGeo, new THREE.MeshStandardMaterial({ color: 0x529a3c, roughness: 0.92 }), lushShrubs.length);
    shrubInst.name = 'Campus_T3ssel8r_LushShrubs';
    shrubInst.frustumCulled = false;
    for (let i = 0; i < lushShrubs.length; i++) {
      const [wx, wy, wz, sx, sy, sz] = lushShrubs[i];
      dummy.position.set(wx, wy + sy * 0.48, wz);
      dummy.rotation.set(0, h2(wx + 3, wz + 11) * Math.PI * 2, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      shrubInst.setMatrixAt(i, dummy.matrix);
    }
    shrubInst.instanceMatrix.needsUpdate = true;
    root.add(shrubInst);
  }

  return { extraTrees: extraTrees.length, lushShrubs: lushShrubs.length };
}

/**
 * 轻量化共享水彩材质注入（供大运村/沙河/杭州/白马湖等独立直链加载的校区调用，不跑学院路全图光栅与自动补树）：
 * 确保直链 `?campus=dayuncun` 时全站单例 `CAMPUS_LAWN_MAT`、`CAMPUS_HEDGE_MAT`（含 `_bakeHeightUV`）、
 * `CAMPUS_BARK_MAT`、`CAMPUS_PLAZA_STONE_MAT` 及 `userData.campusPhotinia` 灌木均获得与学院路 100% 一致的水彩着色！
 */
export function ensureCampus3to2SharedMaterials(root = null) {
  const fragHedge = makeSolidFoliageBlock('hedge');
  const stats = { lawnMats: 0, hedgeMats: 0, bushMats: 0, barkMats: 0, pavingMats: 0 };
  if (patchStandardMat(CAMPUS_LAWN_MAT, 'campus_t3_lawn_v8', LAWN_FRAGMENT_BLOCK)) stats.lawnMats++;
  CAMPUS_HEDGE_MAT.shadowSide = THREE.DoubleSide;
  CAMPUS_HEDGE_MAT.userData._bakeHeightUV = true;
  if (patchStandardMat(CAMPUS_HEDGE_MAT, 'campus_t3_hedge_v17', fragHedge)) stats.hedgeMats++;
  if (patchStandardMat(CAMPUS_BARK_MAT, 'campus_t3_bark_v7', BARK_FRAGMENT_BLOCK)) stats.barkMats++;
  if (patchStandardMat(CAMPUS_BARK_PALE_MAT, 'campus_t3_bark_v7', BARK_FRAGMENT_BLOCK)) stats.barkMats++;
  if (patchStandardMat(CAMPUS_PLAZA_STONE_MAT, 'campus_t3_paving_v6', PAVING_FRAGMENT_BLOCK)) stats.pavingMats++;
  if (patchStandardMat(CAMPUS_SIDEWALK_MAT, 'campus_t3_paving_v6', PAVING_FRAGMENT_BLOCK)) stats.pavingMats++;
  if (patchStandardMat(CAMPUS_RED_BRICK_MAT, 'campus_t3_paving_v6', PAVING_FRAGMENT_BLOCK)) stats.pavingMats++;
  if (root && typeof root.traverse === 'function') {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || !m.isMeshStandardMaterial || m.userData._campus3to2Patched) continue;
        if (m.userData?.campusPhotinia) {
          m.shadowSide = THREE.DoubleSide;
          m.userData._bakeHeightUV = true;
          if (patchStandardMat(m, 'campus_t3_photinia_v8', PHOTINIA_SHRUB_FRAGMENT_BLOCK)) stats.bushMats++;
        }
      }
    });
  }
  return stats;
}

/**
 * 扫描全校草坪、绿篱、树干、松柏/灌木占位与地面铺装材质，注入统一着色并生成地面光栅
*/
export function applyCampus3to2FoliagePass(root, options = {}) {
  const fragBush = makeSolidFoliageBlock('bush');
  const fragCone = makeSolidFoliageBlock('cone');
  const fragHedge = makeSolidFoliageBlock('hedge');

  const stats = { coneMats: 0, hedgeMats: 0, bushMats: 0, barkMats: 0, lawnMats: 0, pavingMats: 0 };

  if (patchStandardMat(CAMPUS_LAWN_MAT, 'campus_t3_lawn_v8', LAWN_FRAGMENT_BLOCK)) stats.lawnMats++;
  CAMPUS_HEDGE_MAT.shadowSide = THREE.DoubleSide;
  CAMPUS_HEDGE_MAT.userData._bakeHeightUV = true;
  if (patchStandardMat(CAMPUS_HEDGE_MAT, 'campus_t3_hedge_v17', fragHedge)) stats.hedgeMats++;
  if (patchStandardMat(CAMPUS_BARK_MAT, 'campus_t3_bark_v7', BARK_FRAGMENT_BLOCK)) stats.barkMats++;
  if (patchStandardMat(CAMPUS_BARK_PALE_MAT, 'campus_t3_bark_v7', BARK_FRAGMENT_BLOCK)) stats.barkMats++;
  if (patchStandardMat(CAMPUS_PLAZA_STONE_MAT, 'campus_t3_paving_v6', PAVING_FRAGMENT_BLOCK)) stats.pavingMats++;
  if (patchStandardMat(CAMPUS_SIDEWALK_MAT, 'campus_t3_paving_v6', PAVING_FRAGMENT_BLOCK)) stats.pavingMats++;
  if (patchStandardMat(CAMPUS_RED_BRICK_MAT, 'campus_t3_paving_v6', PAVING_FRAGMENT_BLOCK)) stats.pavingMats++;

  const hsl = {};
  const tmpBox = new THREE.Box3();
  const PARK_PAVING_HEX = new Set(['e7e1d2', 'c9c2b0', 'd8d1c2', 'd2cdc2', 'd6d0c0', 'cbc6b8', 'dad4c6']);
  // 排除任何被非圆柱建筑构件（墙体/台阶/石球/路缘等）共用的材质，严禁误判为树皮而关闭结构描边
  const nonCylinderMats = new Set();
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material) return;
    if ((obj.geometry.type || '') === 'CylinderGeometry') return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) if (m) nonCylinderMats.add(m);
  });

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material) return;
    const g = obj.geometry;
    const gType = g.type || '';
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];

    for (const m of mats) {
      if (!m || !m.isMeshStandardMaterial || m.userData._campus3to2Patched) continue;

      if (gType === 'CylinderGeometry' && !nonCylinderMats.has(m) && m.map && m.roughness >= 0.82 && m.metalness <= 0.08) {
        if (patchStandardMat(m, 'campus_t3_bark_tex_v5', BARK_FRAGMENT_BLOCK)) stats.barkMats++;
        continue;
      }

      if (m.userData?.campusPhotinia) {
        m.shadowSide = THREE.DoubleSide;
        m.userData._bakeHeightUV = true;
        if (patchStandardMat(m, 'campus_t3_photinia_v8', PHOTINIA_SHRUB_FRAGMENT_BLOCK)) stats.bushMats++;
        continue;
      }

      if (m.map || !m.color || m.roughness < 0.72 || m.metalness > 0.08) continue;
      m.color.getHSL(hsl);

      if (
        gType === 'CylinderGeometry' &&
        !nonCylinderMats.has(m) &&
        m.roughness >= 0.82 &&
        hsl.h >= 0.03 && hsl.h <= 0.14 &&
        hsl.s >= 0.18 && hsl.s <= 0.58 &&
        hsl.l >= 0.10 && hsl.l <= 0.30
      ) {
        if (!g.boundingBox) g.computeBoundingBox();
        if (g.boundingBox) {
          tmpBox.copy(g.boundingBox);
          const spanX = tmpBox.max.x - tmpBox.min.x;
          const spanY = tmpBox.max.y - tmpBox.min.y;
          const spanZ = tmpBox.max.z - tmpBox.min.z;
          if (spanY >= 1.4 && spanY >= Math.max(spanX, spanZ) * 2.2) {
            if (patchStandardMat(m, 'campus_t3_bark_v5', BARK_FRAGMENT_BLOCK)) stats.barkMats++;
            continue;
          }
        }
      }

      if (gType === 'ConeGeometry' && hsl.h >= 0.16 && hsl.h <= 0.45 && hsl.s >= 0.18 && hsl.l <= 0.62) {
        m.shadowSide = THREE.DoubleSide;
        if (patchStandardMat(m, 'campus_t3_cone_v7', fragCone)) stats.coneMats++;
        continue;
      }

      if (
        (gType === 'IcosahedronGeometry' || gType === 'DodecahedronGeometry' || gType === 'SphereGeometry') &&
        hsl.h >= 0.20 && hsl.h <= 0.44 && hsl.s >= 0.28 && hsl.l >= 0.04 && hsl.l <= 0.58
      ) {
        m.shadowSide = THREE.DoubleSide;
        m.color.copy(CAMPUS_HEDGE_MAT.color);
        m.userData._bakeHeightUV = true;
        if (patchStandardMat(m, 'campus_t3_hedge_v17', fragBush)) stats.bushMats++;
        continue;
      }

      // 全图任意分区的局部绿色长方体绿篱（排除草坪与过扁薄片），统一并入唯一共享水彩绿篱材质 CAMPUS_HEDGE_MAT
      if (
        gType === 'BoxGeometry' &&
        m !== CAMPUS_LAWN_MAT &&
        m.roughness >= 0.80 &&
        hsl.h >= 0.19 && hsl.h <= 0.44 &&
        hsl.s >= 0.22 && hsl.l >= 0.04 && hsl.l <= 0.54
      ) {
        if (!g.boundingBox) g.computeBoundingBox();
        if (g.boundingBox) {
          tmpBox.copy(g.boundingBox);
          const spanY = tmpBox.max.y - tmpBox.min.y;
          const spanXZ = Math.max(tmpBox.max.x - tmpBox.min.x, tmpBox.max.z - tmpBox.min.z);
          if (spanY >= 0.22 && spanY <= 2.4 && spanXZ >= 0.5) {
            if (!Array.isArray(obj.material) && !m.transparent && !m.userData._pxShade && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) {
              obj.material = CAMPUS_HEDGE_MAT;
              stats.hedgeMats++;
            } else {
              m.shadowSide = THREE.DoubleSide;
              m.color.copy(CAMPUS_HEDGE_MAT.color);
              m.userData._bakeHeightUV = true;
              if (patchStandardMat(m, 'campus_t3_hedge_v17', fragHedge)) stats.hedgeMats++;
            }
            continue;
          }
        }
      }

      // 少量片区特例锁定的灌木 BufferGeometry（如图书馆东柱前修剪冬青球），同步并入唯一共享水彩灌木材质消除色差
      if (
        obj.userData?.campusGeneratedTree &&
        !m.userData?._pxShade &&
        gType === 'BufferGeometry' &&
        m.roughness >= 0.80 &&
        hsl.h >= 0.19 && hsl.h <= 0.45 &&
        hsl.s >= 0.22 && hsl.l >= 0.08 && hsl.l <= 0.56
      ) {
        if (!g.boundingBox) g.computeBoundingBox();
        if (g.boundingBox) {
          tmpBox.copy(g.boundingBox);
          const spanY = tmpBox.max.y - tmpBox.min.y;
          const spanXZ = Math.max(tmpBox.max.x - tmpBox.min.x, tmpBox.max.z - tmpBox.min.z);
          if (spanY >= 0.22 && spanY <= 2.6 && spanXZ <= 4.0) {
            if (!Array.isArray(obj.material) && !m.transparent && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) {
              obj.material = CAMPUS_HEDGE_MAT;
              stats.bushMats++;
            } else {
              m.shadowSide = THREE.DoubleSide;
              m.color.copy(CAMPUS_HEDGE_MAT.color);
              m.userData._bakeHeightUV = true;
              if (patchStandardMat(m, 'campus_t3_hedge_v17', fragHedge)) stats.bushMats++;
            }
            continue;
          }
        }
      }

      if (
        (gType === 'ExtrudeGeometry' || gType === 'ShapeGeometry' || gType === 'PlaneGeometry' || gType === 'BoxGeometry') &&
        PARK_PAVING_HEX.has(m.color.getHexString()) &&
        m.roughness >= 0.78
      ) {
        if (!g.boundingBox) g.computeBoundingBox();
        if (g.boundingBox) {
          tmpBox.copy(g.boundingBox);
          const spanX = tmpBox.max.x - tmpBox.min.x;
          const spanY = tmpBox.max.y - tmpBox.min.y;
          const spanZ = tmpBox.max.z - tmpBox.min.z;
          if (Math.min(spanX, spanY, spanZ) <= 0.30 && Math.max(spanX, spanY, spanZ) >= 2.0) {
            if (patchStandardMat(m, 'campus_t3_paving_v6', PAVING_FRAGMENT_BLOCK)) stats.pavingMats++;
          }
        }
      }
    }
  });

  // 全校草坪统一连续花岗岩收边 + 修复既有路缘石转角断口（在静态合批之前精准提取所有草坪与铺装矢量边）
  if (!options.skipLawnCurbs) {
    const curbRes = buildUnifiedCampusLawnCurbs(root, { attachTarget: options.curbAttachTarget || root });
    stats.lawnCurbs = curbRes.stats;
  }

  if (!options.skipGroundRaster) {
    const vegStats = buildCampusGroundRasterAndExtraFlora(root, options);
    stats.extraTrees = vegStats.extraTrees;
    stats.lushShrubs = vegStats.lushShrubs;
  }
  return stats;
}
