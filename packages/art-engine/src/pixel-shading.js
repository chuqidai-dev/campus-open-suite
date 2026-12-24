import * as THREE from '../../../vendor/three/build/three.module.js';
import { CAMPUS_3TO2_UNIFORMS } from './campus-uniforms.js';

/**
 * 北航校园 · 全场统一像素光照（阶段 2，Claude 方案 §4.2）
 *
 * 目的：建筑、道路、石材、车、人物与植物用同一套"光的语言"：
 * - 漫反射 N·L → 3 个受光硬色阶 + 1 个阴影色阶（硬阴影直接并入阴影色阶）；
 * - 阴影端偏冷（天空蓝灰），受光端偏暖；材质固有色只决定色相，明暗由色阶决定；
 * - 去掉 PBR 高光（像素画面里高光会变成闪烁的孤立亮点）。
 * 做法：对场景里尚未被「三转二植被系统」接管的 MeshStandard / Lambert / Phong 材质，
 * 在 opaque_fragment 之前把 outgoingLight 换成色阶光照；直接读 three 内置的
 * 太阳光 / 半球光 / 点光源 uniform，所以白天/黄昏/夜景切换自动生效。
 * 同时在 alpha 通道写入「描边类别」，供 pixel-pass 的低分辨率后处理决定是否描亮边/暗边：
 * 1.0 = 结构物（建筑、台阶、路缘：暗边 + 朝光凸折角亮边）
 * 0.6 = 植物（树冠、草、灌木：只描暗边，不描亮边，避免花）
 * 透明材质不改 alpha（否则会破坏混合）。
 * 高清模式（hd / illustration）下 uPxMix = 0，完全回到原 PBR。
*/

function createDummyGlassEnvCube() {
  // 1×1×6 线性天蓝占位立方体贴图：确保 samplerCube 永不为 null（100% 兼容 WebGL1/2 与移动端），同时在烘焙期断开渲染目标自引用反馈环
  const makeFace = (r, g, b) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.needsUpdate = true;
    return t;
  };
  const cube = new THREE.CubeTexture([
    makeFace(168, 206, 236),
    makeFace(168, 206, 236),
    makeFace(118, 174, 232),
    makeFace(138, 154, 136),
    makeFace(168, 206, 236),
    makeFace(168, 206, 236),
  ]);
  cube.minFilter = THREE.LinearFilter;
  cube.magFilter = THREE.LinearFilter;
  cube.generateMipmaps = false;
  cube.colorSpace = THREE.NoColorSpace;
  cube.needsUpdate = true;
  return cube;
}

const _DUMMY_GLASS_ENV_TEX = createDummyGlassEnvCube();

// 极致档专用 256×256 无缝建筑花岗岩微粒 + 干挂大板微起伏法线图（RG=切线法线梯度, B=矿物颗粒光泽微差；8×各向异性 Mipmap 零闪烁）
function createUltraStoneNormTex() {
  const S = 256;
  const hMap = new Float32Array(S * S);
  const h2 = (ix, iy, seed) => {
    let h = (Math.imul(ix & 255, 374761393) + Math.imul(iy & 255, 668265263) + Math.imul(seed, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const vN = (x, y, p, seed) => {
    const fx = (x / S) * p, fy = (y / S) * p;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const ix0 = ((x0 % p) + p) % p, ix1 = (ix0 + 1) % p;
    const iy0 = ((y0 % p) + p) % p, iy1 = (iy0 + 1) % p;
    const n00 = h2(ix0, iy0, seed), n10 = h2(ix1, iy0, seed);
    const n01 = h2(ix0, iy1, seed), n11 = h2(ix1, iy1, seed);
    return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
  };
  for (let y = 0; y < S; y++) {
    const row = y * S;
    for (let x = 0; x < S; x++) {
      const m1 = vN(x, y, 8, 31);
      const m2 = vN(x, y, 24, 67);
      const grain = vN(x, y, 64, 113) * 0.6 + h2(x, y, 179) * 0.4;
      hMap[row + x] = m1 * 0.30 + m2 * 0.32 + grain * 0.38;
    }
  }
  const data = new Uint8Array(S * S * 4);
  const mask = S - 1;
  for (let y = 0; y < S; y++) {
    const ym = ((y - 1) & mask) * S, y0 = y * S, yp = ((y + 1) & mask) * S;
    for (let x = 0; x < S; x++) {
      const xm = (x - 1) & mask, xp = (x + 1) & mask;
      const dx = (hMap[ym + xp] + 2 * hMap[y0 + xp] + hMap[yp + xp]) - (hMap[ym + xm] + 2 * hMap[y0 + xm] + hMap[yp + xm]);
      const dy = (hMap[yp + xm] + 2 * hMap[yp + x]  + hMap[yp + xp]) - (hMap[ym + xm] + 2 * hMap[ym + x]  + hMap[ym + xp]);
      let nx = -dx * 2.1, ny = -dy * 2.1;
      const inv = 1.0 / Math.hypot(nx, ny, 1.0);
      nx *= inv; ny *= inv;
      const o = (y0 + x) * 4;
      data[o + 0] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      data[o + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      data[o + 2] = Math.max(0, Math.min(255, Math.round(Math.min(1, Math.max(0, hMap[y0 + x])) * 255)));
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
const _ULTRA_STONE_NORM_TEX = createUltraStoneNormTex();

export const PIXEL_SHADING_UNIFORMS = {
  uPxMix: { value: 1.0 },
  uPxPass: { value: 1.0 }, // 1=走 pixelPass 后处理（写入 alpha=0.6 描边类别）；0=高清直出（严禁写 a<1 防浏览器白底混合发白）
  // 亮度档位（相对固有色）：受光 低/中/高，阴影 朝天/朝侧。与三转二植被的色阶同一量级，
  // 且不随灯光强度变化（昼夜差异由 uSunTint/uDayFactor 统一调制，和植被完全同步）。
  uPxBandVals: { value: new THREE.Vector3(0.68, 0.88, 1.02) },
  uPxShadowVals: { value: new THREE.Vector2(0.40, 0.30) },
  uPxBandCuts: { value: new THREE.Vector2(0.22, 0.62) },
  uPxShadowTint: { value: new THREE.Color(0.66, 0.78, 1.18) },
  uPxLitTint: { value: new THREE.Color(1.04, 1.01, 0.94) },
  uPxCalm: { value: 0.84 },       // 固有色饱和度保留比例（<1 降饱和）
  uSunDir: CAMPUS_3TO2_UNIFORMS.uSunDir,
  uSunTint: CAMPUS_3TO2_UNIFORMS.uSunTint,
  uDayFactor: CAMPUS_3TO2_UNIFORMS.uDayFactor,
  uSunsetFactor: CAMPUS_3TO2_UNIFORMS.uSunsetFactor,
  uCamFocusDist: CAMPUS_3TO2_UNIFORMS.uCamFocusDist,
  uSnowAmount: CAMPUS_3TO2_UNIFORMS.uSnowAmount,
  uPlaygroundFlood: CAMPUS_3TO2_UNIFORMS.uPlaygroundFlood,
  // 建筑窗户玻璃柔焦环境立方体贴图（启动/切校区/切昼夜雪景单帧烘焙，运行期 0 额外 DrawCall / 0 闪烁，夜晚自动归零切换为纯发光！）
  uGlassEnvMap: { value: _DUMMY_GLASS_ENV_TEX },
  uGlassEnvMix: { value: 0.0 },
  uGlassEnvCenter: { value: new THREE.Vector3(0, 22, 0) },
  uGlassEnvBoxHalf: { value: new THREE.Vector3(380, 140, 380) },
  // 极致动画电影 PBR 光影模式（1.0=释放真 PBR 高光+IBL+微表面反光，0.0=普通/优质保持原貌）
  uUltraPbr: { value: 0.0 },
  uUltraStoneNormTex: { value: _ULTRA_STONE_NORM_TEX },
};

const PX_VERT_SNOW_PARS = /* glsl */ `
#define PX_HAS_WORLD_SNOW
varying vec3 vPxWPos;
varying vec3 vPxWNorm;
#ifdef PX_ENABLE_GLASS
varying vec2 vPxPaneUv;
varying vec3 vPxPaneCell;
varying float vPxUseLocalPane;
#endif
`;

const PX_VERT_SNOW_PASS = /* glsl */ `
#include <worldpos_vertex>
{
  vec4 pxWp = vec4( transformed, 1.0 );
  vec3 pxWn = objectNormal;
  #ifdef PX_ENABLE_GLASS
    vec3 pxObjCenter = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
    vec3 pxLocalScaled = mat3( modelMatrix ) * transformed;
  #endif
  #ifdef USE_INSTANCING
    pxWp = instanceMatrix * pxWp;
    pxWn = mat3( instanceMatrix ) * pxWn;
    #ifdef PX_ENABLE_GLASS
      pxObjCenter = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
      pxLocalScaled = mat3( modelMatrix ) * ( mat3( instanceMatrix ) * transformed );
    #endif
  #endif
  pxWp = modelMatrix * pxWp;
  vPxWPos = pxWp.xyz;
  vPxWNorm = normalize( mat3( modelMatrix ) * pxWn );
  #ifdef PX_ENABLE_GLASS
    float pxTrueW = 2.0 * max( abs( pxLocalScaled.x ), abs( pxLocalScaled.z ) );
    float pxTrueH = 2.0 * abs( pxLocalScaled.y );
    vPxPaneUv = uv;
    vPxPaneCell = pxObjCenter;
    vPxUseLocalPane = ( pxTrueW > 0.45 && pxTrueW < 5.8 && pxTrueH > 0.55 && pxTrueH < 5.5 ) ? 1.0 : 0.0;
  #endif
}
`;

const PX_FRAG_PARS = /* glsl */ `
#include <shadowmask_pars_fragment>
uniform float uPxMix;
uniform float uPxPass;
uniform vec3 uPxBandVals;
uniform vec2 uPxShadowVals;
uniform vec2 uPxBandCuts;
uniform vec3 uPxShadowTint;
uniform vec3 uPxLitTint;
uniform float uPxCalm;
uniform vec3 uSunDir;
uniform vec3 uSunTint;
uniform float uDayFactor;
uniform float uSunsetFactor;
uniform float uCamFocusDist;
uniform float uSnowAmount;
uniform float uSnowAllow;
uniform float uPlaygroundFlood;
uniform float uUltraPbr;
uniform sampler2D uUltraStoneNormTex;
#ifdef PX_ENABLE_GLASS
uniform float uGlassMode;
uniform samplerCube uGlassEnvMap;
uniform float uGlassEnvMix;
uniform vec3 uGlassEnvCenter;
uniform vec3 uGlassEnvBoxHalf;
#endif
#ifdef PX_HAS_WORLD_SNOW
varying vec3 vPxWPos;
varying vec3 vPxWNorm;
#ifdef PX_ENABLE_GLASS
varying vec2 vPxPaneUv;
varying vec3 vPxPaneCell;
varying float vPxUseLocalPane;
#endif
#endif
float pxSnowHash2( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float pxSnowNoise2( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( pxSnowHash2( i ), pxSnowHash2( i + vec2( 1.0, 0.0 ) ), f.x ),
    mix( pxSnowHash2( i + vec2( 0.0, 1.0 ) ), pxSnowHash2( i + vec2( 1.0, 1.0 ) ), f.x ),
    f.y
  );
}
vec4 pxApplyWorldSnow( vec3 albedo ) {
  vec3 outAlb = albedo;
  float outCov = 0.0;
  #ifdef PX_HAS_WORLD_SNOW
  if ( uSnowAmount > 0.01 && uSnowAllow > 0.5 && vPxWPos.x < 1050.0 ) {
    vec3 wn = normalize( vPxWNorm );
    if ( wn.y > 0.42 ) {
      float nA = pxSnowNoise2( vPxWPos.xz * 0.058 + vec2( 5.3, 13.7 ) );
      float nB = pxSnowNoise2( vPxWPos.xz * 0.185 + vec2( 27.1, 8.9 ) );
      float drift = nA * 0.65 + nB * 0.35;
      float lum = dot( albedo, vec3( 0.299, 0.587, 0.114 ) );
      float isHigh = smoothstep( 1.55, 2.65, vPxWPos.y );
      // 屋顶/高台（y > 2.2m）：厚实蓬松大雪覆盖（含斜屋顶厚挂雪）
      float roofMask = smoothstep( 0.42, 0.68, wn.y ) * mix( 0.92, 0.99, smoothstep( 0.18, 0.70, drift ) );
      // 地面路面与广场铺装（y <= 2.2m）：一级沥青车行道因车流碾压积雪略浅（清晰可辨车行脉络），广场与步行铺装则厚雪全覆盖
      float gndUp = smoothstep( 0.74, 0.90, wn.y );
      float isRoad = 1.0 - smoothstep( 0.15, 0.30, lum );
      float roadCov = mix( 0.56, 0.78, smoothstep( 0.24, 0.74, drift ) );
      float paveCov = mix( 0.88, 0.98, smoothstep( 0.20, 0.68, drift ) );
      float gndMask = gndUp * mix( paveCov, roadCov, isRoad );
      // 矮墙/台阶/花坛压顶厚积雪
      float ledgeMask = smoothstep( 0.50, 0.78, wn.y ) * smoothstep( 0.24, 0.85, vPxWPos.y ) * ( 1.0 - isHigh ) * mix( 0.84, 0.97, drift );
      float cov = clamp( max( mix( gndMask, roofMask, isHigh ), ledgeMask ) * uSnowAmount, 0.0, 0.99 );
      // 雪脊带极淡暖奶黄、浅洼带微薰衣草冷白（莫奈式雪面微妙冷暖层次）
      vec3 snowAlb = mix( vec3( 0.945, 0.956, 1.00 ), vec3( 1.00, 0.992, 0.962 ), smoothstep( 0.26, 0.78, drift ) );
      outAlb = mix( albedo, snowAlb, cov );
      outCov = cov;
    }
  }
  #endif
  return vec4( outAlb, outCov );
}
vec3 pxEvalUltraIbl( vec3 wPos, vec3 wN, vec3 albedo, float rough, float metal, float smSoft ) {
  vec3 toCam = cameraPosition - wPos;
  float camD = length( toCam );
  vec3 wV = isOrthographic
    ? normalize( vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ) )
    : ( toCam / max( camD, 1e-4 ) );
  float ndv = clamp( dot( wN, wV ), 0.001, 1.0 );
  vec3 R = reflect( -wV, wN );
  vec3 sDir = normalize( uSunDir );
  float ndl = max( dot( wN, sDir ), 0.0 );

  // 真实天空 + 地平线晚霞 + 地面反射解析环境光（金属/清漆/玻璃/沥青共用的物理 IBL！）
  float up = clamp( R.y, 0.0, 1.0 );
  float azW = smoothstep( -0.35, 0.95, dot( normalize( R.xz + vec2( 1e-5, 0.0 ) ), normalize( sDir.xz + vec2( 1e-5, 0.0 ) ) ) );
  vec3 envDay = R.y >= 0.0 ? mix( vec3( 0.78, 0.91, 1.05 ), vec3( 0.16, 0.50, 0.98 ), smoothstep( 0.0, 0.42, up ) ) : vec3( 0.30, 0.37, 0.46 );
  vec3 setHor = mix( vec3( 0.48, 0.42, 0.72 ), vec3( 1.38, 0.72, 0.34 ), azW );
  vec3 envSet = R.y >= 0.0 ? mix( setHor, vec3( 0.14, 0.22, 0.58 ), smoothstep( 0.0, 0.40, up ) ) : vec3( 0.22, 0.22, 0.36 );
  vec3 envSky = mix( mix( vec3( 0.06, 0.09, 0.18 ), vec3( 0.02, 0.04, 0.12 ), up ), mix( envDay, envSet, uSunsetFactor ), uDayFactor );

  float om = 1.0 - ndv;
  float fresnel = om * om * om * om * om; // 精确 Schlick Fresnel (1 - N·V)^5
  float gloss = clamp( 1.0 - rough, 0.0, 1.0 );
  float distCool = 1.0 - smoothstep( 120.0, 360.0, camD ) * 0.35;
  vec3 H = normalize( sDir + wV );
  float ndh = max( dot( wN, H ), 0.0 );
  vec3 sunColMix = mix( vec3( 1.08, 1.00, 0.86 ), vec3( 1.48, 0.86, 0.42 ), uSunsetFactor );

  // 物理材质分类（零改色、纯光学 BRDF 分化！）：
  // ① 金属（灯杆/栏杆/窗框/雕塑） ② 清漆烤漆（汽车/漆面） ③ 丝绒棉布（草坪/植物/布料） ④ 粗面石材/沥青
  float isMetal = smoothstep( 0.28, 0.65, metal );
  float isClearcoat = ( 1.0 - isMetal ) * smoothstep( 0.48, 0.20, rough );
  float isGreenVelvet = ( 1.0 - isMetal ) * smoothstep( 0.04, 0.16, albedo.g - max( albedo.r, albedo.b ) );
  float isMatteCloth = ( 1.0 - isMetal ) * ( 1.0 - isClearcoat ) * smoothstep( 0.68, 0.90, rough );

  // 1) 基础 GGX 镜面反射 + 环境 IBL（金属受本体色染色且极强镜像，草坪/灌木严格关闭平面镜面反光杜绝“发亮塑料地板”！）
  float vegNoMirror = 1.0 - isGreenVelvet * 0.94;
  vec3 F0 = mix( vec3( 0.045 ), albedo, metal );
  vec3 kSpec = F0 + ( max( vec3( gloss * 0.95 ), F0 ) - F0 ) * fresnel;
  float metalEnvBoost = mix( 1.0, 1.85, isMetal );
  vec3 iblSpec = envSky * kSpec * ( smoothstep( 0.06, 0.60, gloss ) * ( 0.34 + 0.66 * gloss ) ) * metalEnvBoost * vegNoMirror * mix( 0.62, 0.86, uSunsetFactor ) * distCool;

  float a = max( 0.055, rough * rough );
  float a2 = a * a;
  float denom = ndh * ndh * ( a2 - 1.0 ) + 1.0;
  float D = a2 / max( 3.14159265 * denom * denom, 1e-4 );
  float specSun = min( D * 0.18, 1.85 ) * ( 1.0 + fresnel * mix( 1.35, 2.25, uSunsetFactor ) ) * smoothstep( 0.0, 0.12, ndl ) * smSoft * distCool;
  vec3 sunGlint = F0 * sunColMix * ( uDayFactor * specSun * ( 0.45 + 1.15 * gloss ) * mix( 1.0, 1.65, isMetal ) * vegNoMirror );

  // 2) 金属拉丝/镀铬双叶高光（灯杆/栏杆/窗框一眼认出冷硬金属质感！）
  if ( isMetal > 0.05 ) {
    float metalSharp = pow( max( ndh, 0.0001 ), 120.0 ) * smoothstep( 0.02, 0.18, ndl ) * smSoft;
    float metalSatin = pow( max( ndh, 0.0001 ), 18.0 ) * smoothstep( 0.0, 0.30, ndl ) * smSoft * 0.24;
    vec3 mTint = mix( vec3( 0.88, 0.92, 0.98 ), albedo * 1.15, 0.68 );
    sunGlint += sunColMix * mTint * ( metalSharp * 1.35 + metalSatin ) * isMetal * distCool * uDayFactor;
  }

  // 3) 汽车/烤漆双层透明清漆 BRDF（Clearcoat: F0=0.04, rough=0.05 刀锋级白亮天光反光带！）
  if ( isClearcoat > 0.05 ) {
    float coatFres = 0.04 + 0.96 * fresnel;
    float coatSpec = pow( max( ndh, 0.0001 ), 180.0 ) * smoothstep( 0.02, 0.16, ndl ) * smSoft;
    iblSpec += envSky * coatFres * 0.58 * isClearcoat * distCool;
    sunGlint += sunColMix * coatSpec * 1.45 * isClearcoat * distCool * uDayFactor;
  }

  // 4) 哑光植绒草地 & 棉布逆反射绒光（草地极克制 0.06 防发亮塑料感，全靠真实草叶微法线展现松软哑光草毯！）
  vec3 sheenAdd = vec3( 0.0 );
  if ( isGreenVelvet > 0.05 ) {
    float turfSoft = pow( om, 3.6 ) * smoothstep( 0.0, 0.65, ndl ) * smSoft;
    sheenAdd += ( albedo * 0.45 + vec3( 0.06, 0.08, 0.02 ) ) * turfSoft * 0.06 * isGreenVelvet * distCool * uDayFactor;
  } else if ( isMatteCloth > 0.15 ) {
    // 哑光棉布与粉质粗石的柔和边缘绒感（Oren-Nayar / Charlie 微逆反射，告别塑料光滑感！）
    float fuzzGraz = pow( om, 3.4 ) * smoothstep( -0.15, 0.55, ndl ) * ( 0.40 + 0.60 * smSoft );
    sheenAdd += ( albedo * 0.55 + envSky * 0.25 ) * fuzzGraz * 0.14 * isMatteCloth * distCool * uDayFactor;
  }

  float skyHem = 0.5 + 0.5 * wN.y;
  vec3 iblDiff = albedo * ( 1.0 - metal ) * mix( vec3( 0.004, 0.008, 0.020 ) * skyHem, mix( mix( vec3( 0.04, 0.06, 0.09 ), vec3( 0.07, 0.12, 0.21 ), skyHem ), mix( vec3( 0.05, 0.04, 0.10 ), vec3( 0.12, 0.08, 0.18 ), skyHem ), uSunsetFactor ), uDayFactor ) * 0.34;
  return iblDiff + iblSpec + sunGlint + sheenAdd;
}
vec3 pxToon( vec3 pbr, vec3 albedo, vec3 n, vec3 emissive, vec3 viewPos, float roughF, float metalF ) {
  if ( uPxMix < 0.01 && uUltraPbr < 0.5 ) return pbr;
  bool isGlassPx = false;
  vec3 floodAdd = vec3( 0.0 );
  vec4 snRes = pxApplyWorldSnow( albedo );
  albedo = snRes.rgb;
  float snowCov = snRes.a;
  n = normalize( n );
  vec3 sunDir = vec3( 0.0, 1.0, 0.0 );
  #if NUM_DIR_LIGHTS > 0
    sunDir = directionalLights[ 0 ].direction;
  #endif
  vec3 upV = vec3( 0.0, 1.0, 0.0 );
  #if NUM_HEMI_LIGHTS > 0
    upV = hemisphereLights[ 0 ].direction;
  #endif
  float ndl = dot( n, sunDir );
  float sm = getShadowMask();
  // 投影边界使用平滑半影抗锯齿，法线明暗交界与色阶使用 fwidth(ndl) 屏幕导数抗锯齿（平墙保持硬朗 3 色阶，曲面/圆柱/车体旋转零闪烁！）
  float smSoft = smoothstep( 0.16, 0.84, sm );
  float ndlAA = clamp( fwidth( ndl ) * 0.90, 0.008, 0.085 );
  float litMask = smoothstep( -ndlAA, ndlAA, ndl ) * smSoft;
  float softLit = smoothstep( 0.0, 0.14, ndl ) * smSoft;
  float upSky = smoothstep( 0.18, 0.62, dot( n, upV ) );
  float shBaseK = mix( uPxShadowVals.y, uPxShadowVals.x, upSky );
  // 符合绘画阴影规律：近处稍淡清透、远处更深沉稳（正交 2.5D 与透视 3D 均严格基于焦平面相对景深！）
  float farFrac = smoothstep( -26.0, 48.0, viewPos.z - uCamFocusDist );
  float shK = shBaseK * mix( 1.15, 0.76, farFrac );
  float litK = mix( uPxBandVals.x, uPxBandVals.y, smoothstep( uPxBandCuts.x - ndlAA, uPxBandCuts.x + ndlAA, ndl ) );
  litK = mix( litK, uPxBandVals.z, smoothstep( uPxBandCuts.y - ndlAA, uPxBandCuts.y + ndlAA, ndl ) );
  // 极致 HD-2D 混合模式（uPxMix < 0.85）下法线明暗交界也启用柔光过渡
  float useSoft = 1.0 - step( 0.85, uPxMix );
  float kMask = mix( litMask, softLit, useSoft );
  float finalK = mix( shK, litK, kMask );

  // 印象派 / 托哈德补色阴影语言：
  //  · 受光面承接暖阳金光，阴影面独立承接互补冷天蓝 ↔ 薰衣草紫/钴蓝靛紫（黄昏绝不被橙光冲脏！）；
  //  · 暖固有色物体阴影自然微偏淡薰衣草紫补色，冷/中性物体偏通透天青钴蓝；
  //  · 近景清透淡雅、远景饱和深邃，明暗交界带极克制暖桃紫光影散射晕！
  float objWarm = clamp( ( albedo.r - albedo.b ) * 1.4, 0.0, 1.0 );
  vec3 shDayNear = mix( vec3( 0.66, 0.79, 1.24 ), vec3( 0.74, 0.75, 1.28 ), objWarm * 0.65 );
  vec3 shDayFar  = mix( vec3( 0.52, 0.63, 1.30 ), vec3( 0.60, 0.59, 1.34 ), objWarm * 0.65 );
  vec3 shSunNear = mix( vec3( 0.56, 0.64, 1.32 ), vec3( 0.70, 0.60, 1.34 ), objWarm * 0.60 );
  vec3 shSunFar  = mix( vec3( 0.36, 0.42, 1.22 ), vec3( 0.46, 0.40, 1.26 ), objWarm * 0.60 );
  // 朝天阴影受天穹天青补光，侧立面阴影略偏靛紫增加体积区分；积雪阴影额外带一丝通透淡薰衣草紫反射
  vec3 shTint = mix( mix( shDayNear, shDayFar, farFrac ), mix( shSunNear, shSunFar, farFrac ), uSunsetFactor );
  shTint *= mix( vec3( 0.98, 0.94, 1.04 ), vec3( 0.96, 1.03, 1.02 ), upSky );
  shTint = mix( shTint, shTint * vec3( 1.07, 0.95, 1.08 ), snowCov * 0.75 );
  vec3 litTint = mix( uPxLitTint, vec3( 1.08, 0.99, 0.86 ), uSunsetFactor );
  litTint = mix( litTint, litTint * vec3( 1.03, 1.01, 0.94 ), snowCov * 0.70 );
  vec3 finalTint = mix( shTint, litTint, kMask );

  float l = dot( albedo, vec3( 0.299, 0.587, 0.114 ) );
  vec3 base = mix( vec3( l ), albedo, uPxCalm );
  vec3 col = base * finalK * finalTint;

  // 阴影内极克制通透天光紫蓝底韵（避免暗面死黑发灰，仅白昼/黄昏生效、夜晚归零！）
  vec3 skyFillDay = mix( vec3( 0.009, 0.017, 0.042 ), vec3( 0.007, 0.011, 0.038 ), farFrac );
  vec3 skyFillSun = mix( vec3( 0.022, 0.016, 0.054 ), vec3( 0.013, 0.009, 0.046 ), farFrac );
  vec3 skyFill = mix( skyFillDay, skyFillSun, uSunsetFactor ) * ( 1.0 - kMask ) * ( 0.45 + 0.55 * smoothstep( 0.02, 0.35, l ) );
  // 明暗交界补色微晕 + 积雪光照边缘极克制的淡淡暖黄（阳面边缘）与淡淡薰衣草紫（影边过渡）反射光感
  float edgeGlow = 4.0 * kMask * ( 1.0 - kMask );
  vec3 termScatter = mix( vec3( 0.014, 0.008, 0.018 ), vec3( 0.042, 0.016, 0.032 ), uSunsetFactor ) * edgeGlow;
  if ( snowCov > 0.01 ) {
    float snowGoldBand = smoothstep( 0.46, 0.86, kMask ) * ( 0.45 + 0.55 * smoothstep( 0.18, 0.85, ndl ) );
    float snowLilacEdge = edgeGlow * 0.92 + ( 1.0 - kMask ) * smoothstep( 0.02, 0.55, smSoft ) * 0.36;
    vec3 snowWarmGlow = mix( vec3( 0.046, 0.036, 0.003 ), vec3( 0.088, 0.052, 0.008 ), uSunsetFactor ) * snowGoldBand;
    vec3 snowPurpleGlow = mix( vec3( 0.060, 0.024, 0.094 ), vec3( 0.082, 0.028, 0.112 ), uSunsetFactor ) * snowLilacEdge;
    termScatter += ( snowWarmGlow + snowPurpleGlow ) * snowCov;
  }

  // 昼夜调制：受光面叠加暖阳色温 uSunTint，阴影面保留纯净互补天光冷色，夜晚采用清透星夜月蓝银调（绝不压成死黑块！）
  vec3 litSunEnv = mix( mix( vec3( 1.0 ), uSunTint * 1.04, 0.40 ), mix( vec3( 1.0 ), uSunTint * 1.15, 0.64 ), uSunsetFactor );
  vec3 dayEnv = mix( vec3( 1.0 ), litSunEnv, kMask );
  vec3 nightEnv = mix( vec3( 0.140, 0.192, 0.340 ), vec3( 0.220, 0.292, 0.470 ), kMask );
  vec3 nightBounce = vec3( 0.008, 0.015, 0.036 ) * ( 1.0 - uDayFactor );
  col = ( col + ( skyFill + termScatter ) * uDayFactor + nightBounce ) * mix( nightEnv, dayEnv, uDayFactor );

  // 学院路操场零卡顿解析聚光池（0 SpotLight / 0 PointLight / 0 着色器重编译，400m 体育场与小操场球场夜灯通透明亮！）
  #ifdef PX_HAS_WORLD_SNOW
  if ( uPlaygroundFlood > 0.005 && vPxWPos.x > -118.0 && vPxWPos.x < 120.0 && abs( vPxWPos.z ) < 104.0 && vPxWPos.y < 14.0 ) {
    // (1) 主田径足球场聚光区：x ∈ [-98, -14], z ∈ [-74, +74]
    vec2 sd1 = max( abs( vPxWPos.xz - vec2( -56.0, 0.0 ) ) - vec2( 40.0, 68.0 ), 0.0 );
    float poolMain = exp( -dot( sd1, sd1 ) * 0.0042 );
    // (2) 小操场网球/五人制/篮球场聚光区：x ∈ [6, 102], z ∈ [-84, +86]
    vec2 sd2 = max( abs( vPxWPos.xz - vec2( 54.0, 1.0 ) ) - vec2( 46.0, 80.0 ), 0.0 );
    float poolCourt = exp( -dot( sd2, sd2 ) * 0.0048 ) * 0.78;
    float floodW = clamp( max( poolMain, poolCourt ), 0.0, 1.0 ) * uPlaygroundFlood;
    float hFade = smoothstep( 14.0, 1.5, vPxWPos.y );
    float upCatch = 0.58 + 0.42 * max( 0.0, vPxWNorm.y );
    float snowDamp = mix( 1.0, 0.48, snowCov );
    floodAdd = base * vec3( 0.86, 0.78, 0.60 ) * floodW * hFade * upCatch * snowDamp;
    col += floodAdd;
  }
  // 四校区统一零闪烁「真实建筑玻璃光学：上方映天 × 下方映对面建筑与树影」着色器：
  // 1) 真实光线高度交汇（rayHitY = vPxWPos.y + effReflY * 42m）：
  //    · 建筑中高层/仰视反射越过对面屋顶天际线 → 上方清澈映出蓝天白云与晚霞（上方是天）；
  //    · 建筑中低层/平俯视反射击中对面楼体高度 → 出现利落阶梯屋顶天际线，下方映出对面建筑立面横带/窗格与单块玻璃微扭曲波纹（下方是对面建筑）；
  //    · 贴地底层映出柔和树冠剪影 + 亮广场地面反光；全部边缘带 fwidth() 屏幕导数抗锯齿，零摩尔纹零闪烁！
  // 2) 镀膜选色与背阴解耦：背阴面石材变暗但玻璃照样映亮天光；高饱和镀膜蓝玻自动做清透青钴蓝滤色，中性玻映原色蓝白，暗玻守深邃本体色；
  // 3) 三时段严格区分：白天上方晴空×下方建筑剪影、黄昏上方晚霞×下方暖影+初亮暖窗、夜晚严格零倒影转纯深蓝静窗+暖金发光！
  // uGlassMode: 1.0 = 建筑立面窗墙/幕墙；2.0 = 玻璃金字塔/天窗/入口雨棚（0 额外 DrawCall / 0 闪烁 / 全端稳锁 60 FPS）
  #ifdef PX_ENABLE_GLASS
  if ( uGlassMode > 0.5 && vPxWPos.x < 1050.0 && vPxWPos.y > 0.6 && vPxWPos.y < 140.0 ) {
    isGlassPx = true;
    vec3 wN = normalize( vPxWNorm );
    vec3 toCam = cameraPosition - vPxWPos;
    float camDist = length( toCam );
    vec3 wV = isOrthographic
      ? normalize( vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ) )
      : ( toCam / max( camDist, 1e-4 ) );
    float ndv = clamp( abs( dot( wN, wV ) ), 0.0, 1.0 );
    vec3 reflDir = reflect( -wV, wN );
    // 时段倒影门控：白天(1.0)与黄昏(0.82)满额开启玻璃反射；夜晚(0.0)严格归零（夜晚无倒影是发光！）
    float reflTimeGate = smoothstep( 0.08, 0.45, uDayFactor );

    // 自动识别玻璃固有属性（高饱和镀膜蓝玻 / 中性浅透玻 / 深暗凹窗）
    float maxC = max( max( albedo.r, albedo.g ), albedo.b );
    float minC = min( min( albedo.r, albedo.g ), albedo.b );
    float glassSat = ( maxC - minC ) / max( maxC, 1e-4 );
    float coatedBlue = smoothstep( 0.35, 0.72, glassSat ) * smoothstep( 0.04, 0.16, albedo.b - albedo.r );
    float deepFactor = ( 1.0 - smoothstep( 0.06, 0.24, l ) ) * ( 1.0 - coatedBlue * 0.72 );
    float clearFactor = smoothstep( 0.26, 0.58, l );
    vec3 glassTrueAlbedo = mix( vec3( l ), albedo, 1.0 );

    // 垂直窗格网格与单块幕墙微不平扭曲：
    // 若为独立单窗 BoxGeometry/InstancedMesh（0.45..5.8m × 0.55..5.5m），1:1 严格锁定每扇物理 3D 窗框 UV 与实例中心，
    // 彻底消除夜晚亮窗横跨窗棂或半格错位；连续长条幕墙则平滑回退世界网格。
    float hAxis = abs( wN.x ) > 0.5 ? vPxWPos.z : vPxWPos.x;
    vec2 wGrid = vec2( hAxis * 0.29, ( vPxWPos.y - 0.5 ) * 0.285 );
    vec2 wCell = floor( wGrid );
    vec2 wFrac = fract( wGrid );
    bool isExactPane = ( vPxUseLocalPane > 0.98 );
    vec2 fwGrid = isExactPane ? fwidth( vPxPaneUv ) : fwidth( wGrid );
    if ( isExactPane ) {
      float instH = abs( wN.x ) > 0.5 ? vPxPaneCell.z : vPxPaneCell.x;
      wCell = vec2( floor( instH * 2.0 + 0.5 ), floor( vPxPaneCell.y * 2.0 + 0.5 ) );
      wFrac = clamp( vPxPaneUv, 0.0, 1.0 );
    }
    // 屏幕导数奈奎斯特频带衰减：近/中景窗格 ≥10px 时 paneNyquist=1.00（100% 保持原貌），
    // 远景（>120m）或正交俯视窗格缩至 ≤4px 时平滑归零逐格随机跳变，彻底根治远景/正交窗墙高频闪烁！
    float gridPixelRate = max( fwGrid.x, fwGrid.y );
    float paneNyquist = smoothstep( 0.42, 0.10, gridPixelRate );
    float intFade = smoothstep( 210.0, 36.0, camDist ) * paneNyquist;
    float paneWarpX = ( pxSnowHash2( wCell + vec2( 11.3, 29.7 ) ) - 0.5 ) * 0.10 * intFade;
    float paneWarpY = ( pxSnowHash2( wCell + vec2( 47.9, 61.3 ) ) - 0.5 ) * 0.085 * intFade;
    float paneToneJitter = ( pxSnowHash2( wCell + vec2( 93.1, 7.4 ) ) - 0.5 ) * 0.14 * intFade;
    vec3 archReflDir = normalize( reflDir + vec3( paneWarpX, paneWarpY, -paneWarpX ) );

    // 1) 上方是天 × 下方是对面建筑与树影（仅白天/黄昏求值，夜晚零采样零倒影）
    vec3 skyRefl = vec3( 0.04, 0.08, 0.16 );
    float brightSkyBand = 0.0;
    if ( reflTimeGate > 0.005 ) {
      // (a) 真实光线对面落点高度 rayHitY：
      //     · 平视/仰视（archReflDir.y >= 0）严格按真实光线追踪 y + dy * 42m；
      //     · 2.5D 高空俯视时温和压缩过陡俯角，保证高楼上半部依然清晰映天、下半部清晰映对面建筑！
      float effReflY = archReflDir.y < 0.0
        ? ( archReflDir.y / ( 1.0 - archReflDir.y * 2.6 ) )
        : archReflDir.y;
      float rayHitY = vPxWPos.y + effReflY * 42.0 + paneWarpY * 14.0;

      // (b) 360° 反射方位角 + 世界沿墙坐标驱动的「对面建筑阶梯天际线」与「树冠轮廓」
      float az = atan( archReflDir.z, archReflDir.x + 1e-5 );
      float wallSlide = dot( vPxWPos.xz, vec2( -wN.z, wN.x ) ) * 0.36;
      float oppX = az * 48.0 + wallSlide + paneWarpX * 26.0;
      float bldgU = oppX * 0.045;
      float bldgBlock = floor( bldgU );
      float bldgFrac = fract( bldgU );
      float bldgNyquist = smoothstep( 0.45, 0.10, fwidth( bldgU ) );
      float bldgH0 = pxSnowHash2( vec2( bldgBlock, 3.7 ) );
      float bldgH1 = pxSnowHash2( vec2( bldgBlock + 1.0, 3.7 ) );
      // 相邻楼体屋顶高度在 9.5m ~ 20.5m 间呈真实阶梯起伏（偶留低矮庭院豁口让蓝天下探），边缘柔滑且远景奈奎斯特收敛防锯齿
      float hCur = bldgH0 < 0.18 ? 7.8 : mix( 11.2, 20.4, bldgH0 );
      float hNxt = bldgH1 < 0.18 ? 7.8 : mix( 11.2, 20.4, bldgH1 );
      float oppRoofY = mix( 15.2, mix( hCur, hNxt, smoothstep( 0.86, 1.0, bldgFrac ) ), bldgNyquist );
      // 低层树冠有机波浪剪影（高度 ~3.6m ~ 7.6m，带远景奈奎斯特衰减）
      float treeWaveAA = smoothstep( 0.45, 0.12, fwidth( oppX * 0.085 ) );
      float treeTopY = 4.6 + ( 1.6 * sin( oppX * 0.24 + 0.8 ) + 0.9 * cos( oppX * 0.53 - 0.5 ) ) * treeWaveAA;

      // fwidth 屏幕导数抗锯齿天际线切分（中高层 aboveSkyline=1 纯映天，中低层 aboveSkyline=0 映对面建筑！）
      float skyCutAA = clamp( fwidth( rayHitY - oppRoofY ) * 1.35 + 0.85, 0.85, 3.6 );
      float aboveSkyline = smoothstep( -skyCutAA, skyCutAA, rayHitY - oppRoofY );

      // (c) 上方：清澈晴空蓝天 + 蓬松白云 + 太阳半球宽幅亮带 / 黄昏晚霞
      vec3 wSun = normalize( uSunDir );
      vec3 hemiRefl = normalize( vec3( archReflDir.x, max( archReflDir.y, 0.0 ) * 0.45 + 0.22, archReflDir.z ) );
      float sunAlign = dot( hemiRefl, wSun );
      brightSkyBand = smoothstep( 0.18, 0.88, sunAlign ) * aboveSkyline;
      float antiSolarBand = smoothstep( 0.10, -0.70, sunAlign );

      float rUp = clamp( ( rayHitY - oppRoofY ) * 0.032 + max( archReflDir.y, 0.0 ) * 0.55, 0.0, 1.0 );
      vec3 skyDay = mix( vec3( 0.62, 0.88, 1.00 ), vec3( 0.16, 0.56, 0.96 ), pow( rUp, 0.78 ) );
      vec3 skyDusk = mix( vec3( 1.00, 0.58, 0.34 ), vec3( 0.30, 0.30, 0.66 ), pow( rUp, 0.74 ) );
      vec3 upperSky = mix( skyDay, skyDusk, uSunsetFactor );

      float cloudPhase = az * 1.32 + ( vPxWPos.x + vPxWPos.z ) * 0.0046;
      float cWave = sin( cloudPhase * 2.0 + hemiRefl.y * 4.0 ) * 0.48
                  + cos( cloudPhase * 3.5 - hemiRefl.y * 2.6 + 0.6 ) * 0.34
                  + sin( cloudPhase * 5.2 + hemiRefl.y * 4.8 + 1.3 ) * 0.18;
      float cloudMask = smoothstep( 0.12, 0.60, cWave ) * smoothstep( 0.04, 0.26, hemiRefl.y ) * smoothstep( 0.88, 0.30, hemiRefl.y );
      vec3 cloudTint = mix( vec3( 0.96, 0.99, 1.00 ), vec3( 1.00, 0.80, 0.52 ), uSunsetFactor );
      upperSky = mix( upperSky, cloudTint, cloudMask * mix( 0.42, 0.52, uSunsetFactor ) );

      vec3 bandBrightCol = mix( vec3( 0.86, 0.96, 1.00 ), vec3( 1.00, 0.82, 0.56 ), uSunsetFactor );
      vec3 antiSolarRich = mix( vec3( 0.14, 0.50, 0.92 ), vec3( 0.28, 0.28, 0.62 ), uSunsetFactor );
      upperSky = mix( upperSky, bandBrightCol, brightSkyBand * 0.46 );
      upperSky = mix( upperSky, antiSolarRich, antiSolarBand * 0.28 );

      // (d) 下方：对面建筑立面倒影（浅亮层间石材横带 × 深蓝窗格影带 × 屋顶暗檐 + 底层树冠剪影 + 广场亮底！）
      // 全部条纹自带 fwidth() 真奈奎斯特抗锯齿并在超频时收敛到解析均值，绝不产生摩尔纹或闪烁！
      float oppFloorPhase = rayHitY * 0.28;
      float oppBayPhase = oppX * 0.26;
      float fwFloor = fwidth( oppFloorPhase );
      float fwBay = fwidth( oppBayPhase );
      float floorAA = clamp( fwFloor * 1.5, 0.08, 0.48 );
      float bayAA = clamp( fwBay * 1.5, 0.08, 0.48 );
      float flrF = fract( oppFloorPhase );
      float bayF = fract( oppBayPhase );
      // 层间受光浅石材横带（约占每层 36%）与深凹窗洞带（约占 64%），超奈奎斯特频率平滑收敛至均值（0.36/0.28）
      float rawSpandrel = 1.0 - smoothstep( 0.18 - floorAA, 0.18 + floorAA, flrF ) * ( 1.0 - smoothstep( 0.82 - floorAA, 0.82 + floorAA, flrF ) );
      float rawMullion = 1.0 - smoothstep( 0.14 - bayAA, 0.14 + bayAA, bayF ) * ( 1.0 - smoothstep( 0.86 - bayAA, 0.86 + bayAA, bayF ) );
      float isSpandrel = mix( 0.36, rawSpandrel, smoothstep( 0.52, 0.14, fwFloor ) );
      float isMullion = mix( 0.28, rawMullion, smoothstep( 0.52, 0.14, fwBay ) );
      float oppStructMask = clamp( max( isSpandrel, isMullion * 0.72 ), 0.0, 1.0 ) * intFade;
      float lit0 = 0.76 + 0.38 * pxSnowHash2( vec2( bldgBlock, 11.1 ) );
      float lit1 = 0.76 + 0.38 * pxSnowHash2( vec2( bldgBlock + 1.0, 11.1 ) );
      float bldgSunLit = mix( 0.95, mix( lit0, lit1, smoothstep( 0.84, 1.0, bldgFrac ) ), bldgNyquist );
      // 对面楼浅石材反射（实拍里那种发亮的浅银米石带！）vs 对面深凹窗洞/阴影带（深钢蓝！）
      vec3 oppStoneDay = vec3( 0.64, 0.78, 0.90 ) * bldgSunLit;
      vec3 oppWinDay   = vec3( 0.14, 0.30, 0.48 ) * bldgSunLit;
      vec3 oppStoneDusk = vec3( 0.86, 0.62, 0.50 ) * bldgSunLit;
      vec3 oppWinDusk   = vec3( 0.16, 0.20, 0.38 ) * bldgSunLit;
      vec3 oppFacadeCol = mix(
        mix( oppWinDay, oppStoneDay, oppStructMask ),
        mix( oppWinDusk, oppStoneDusk, oppStructMask ),
        uSunsetFactor
      );
      // 靠近屋檐顶缘加一条极利落的暗檐压线，让「上方蓝天 / 下方对面建筑」分界像实拍一样干脆！
      float eaveBand = smoothstep( 2.4, 0.0, abs( rayHitY - oppRoofY + 0.9 ) ) * ( 1.0 - aboveSkyline );
      oppFacadeCol *= mix( 1.0, 0.68, eaveBand * 0.65 );

      // 最底层树冠深青绿剪影（rayHitY ∈ [1.6, treeTopY]）+ 地面广场亮反光（rayHitY < 1.6）
      float treeAA = clamp( fwidth( rayHitY - treeTopY ) * 1.4 + 0.6, 0.6, 2.6 );
      float isTreeBand = ( 1.0 - smoothstep( -treeAA, treeAA, rayHitY - treeTopY ) ) * smoothstep( 0.4, 2.2, rayHitY );
      float isGroundBounce = 1.0 - smoothstep( 0.2, 2.4, rayHitY );
      vec3 treeSilCol = mix( vec3( 0.08, 0.26, 0.34 ), vec3( 0.14, 0.18, 0.28 ), uSunsetFactor );
      vec3 gndBounceCol = mix( vec3( 0.46, 0.68, 0.84 ), vec3( 0.62, 0.46, 0.48 ), uSunsetFactor );
      vec3 lowerOppCol = mix( oppFacadeCol, treeSilCol, isTreeBand * 0.78 );
      lowerOppCol = mix( lowerOppCol, gndBounceCol, isGroundBounce * 0.62 );

      // (e) 融合单帧烘焙的真实校园立方体贴图（上方承接真实云天色温、下方承接真实周边楼群/雪景/红砖色温！）
      if ( uGlassEnvMix > 0.01 ) {
        vec3 safeR = vec3(
          abs( archReflDir.x ) < 1e-4 ? ( archReflDir.x < 0.0 ? -1e-4 : 1e-4 ) : archReflDir.x,
          abs( archReflDir.y ) < 1e-4 ? ( archReflDir.y < 0.0 ? -1e-4 : 1e-4 ) : archReflDir.y,
          abs( archReflDir.z ) < 1e-4 ? ( archReflDir.z < 0.0 ? -1e-4 : 1e-4 ) : archReflDir.z
        );
        vec3 tMaxB = ( uGlassEnvCenter + uGlassEnvBoxHalf - vPxWPos ) / safeR;
        vec3 tMinB = ( uGlassEnvCenter - uGlassEnvBoxHalf - vPxWPos ) / safeR;
        vec3 tFarB = max( tMaxB, tMinB );
        float tHit = max( 0.0, min( min( tFarB.x, tFarB.y ), tFarB.z ) );
        vec3 boxDir = normalize( ( vPxWPos + archReflDir * tHit ) - uGlassEnvCenter );
        vec3 relBox = abs( vPxWPos - uGlassEnvCenter ) / max( uGlassEnvBoxHalf, vec3( 1.0 ) );
        float insideW = 1.0 - smoothstep( 0.86, 1.15, max( max( relBox.x, relBox.y ), relBox.z ) );
        vec3 envDir = normalize( mix( archReflDir, boxDir, insideW ) );
        vec3 envSkySample = clamp( textureCube( uGlassEnvMap, normalize( vec3( envDir.x, max( envDir.y, 0.16 ), envDir.z ) ), 1.85 ).rgb * 1.08, vec3( 0.08 ), vec3( 1.12 ) );
        vec3 envLowSample = clamp( textureCube( uGlassEnvMap, envDir, 2.05 ).rgb * 1.05, vec3( 0.06 ), vec3( 1.06 ) );
        upperSky = mix( upperSky, envSkySample, uGlassEnvMix * 0.30 );
        lowerOppCol = mix( lowerOppCol, envLowSample, uGlassEnvMix * 0.28 );
      }

      // 合成「上方是天 × 下方是对面建筑与树影」（极致纯叠加：100% 保持原优质清新玻璃色相，绝不压黑！）
      skyRefl = mix( lowerOppCol, upperSky, aboveSkyline );

      // (f) 镀膜滤色：高饱和蓝玻（如新主楼）让上方天光呈清亮晴空天蓝、下方对面建筑呈干净银冰蓝石带×深青蓝窗影（绝不发灰脏乱！）
      if ( coatedBlue > 0.02 ) {
        float reflLum = clamp( dot( skyRefl, vec3( 0.299, 0.587, 0.114 ) ), 0.05, 1.10 );
        // 上方纯天：电光晴蓝→冰白云天；下方建筑：保留明暗反差（暗窗深青蓝、亮石柱清透银冰蓝！）
        vec3 skyTintDay = mix( vec3( 0.08, 0.42, 0.74 ), vec3( 0.22, 0.78, 1.06 ), smoothstep( 0.16, 0.80, reflLum ) );
        skyTintDay = mix( skyTintDay, vec3( 0.66, 0.92, 1.04 ), smoothstep( 0.68, 1.00, reflLum ) * 0.55 );
        vec3 bldgTintDay = mix( vec3( 0.05, 0.22, 0.38 ), vec3( 0.54, 0.80, 0.96 ), smoothstep( 0.12, 0.74, reflLum ) );
        vec3 coatedDay = mix( bldgTintDay, skyTintDay, aboveSkyline );
        vec3 coatedDusk = mix( vec3( 0.12, 0.20, 0.42 ), vec3( 0.96, 0.68, 0.54 ), smoothstep( 0.20, 0.84, reflLum ) );
        vec3 coatedRefl = mix( coatedDay, coatedDusk, uSunsetFactor );
        skyRefl = mix( skyRefl, coatedRefl, coatedBlue * mix( 0.74, 0.52, uSunsetFactor ) );
      }
    }

    // 2) 分支处理：A. 垂直建筑窗墙/幕墙
    if ( uGlassMode < 1.5 && abs( wN.y ) < 0.52 ) {
      vec3 hTan = abs( wN.x ) > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
      float vDotN = max( abs( dot( wV, wN ) ), 0.38 );
      vec2 paraOff = clamp( vec2( dot( -wV, hTan ), -wV.y ) / vDotN * 0.30, vec2( -0.26 ), vec2( 0.26 ) );
      vec2 roomUv = clamp( wFrac + paraOff * 0.45, 0.0, 1.0 );

      float rDepth = pxSnowHash2( wCell + vec2( 31.7, 53.1 ) );
      float rBlind = pxSnowHash2( wCell + vec2( 71.3, 13.9 ) );
      float spandrel = 1.0 - ( smoothstep( 0.0, 0.10, wFrac.y ) * smoothstep( 1.0, 0.90, wFrac.y ) );
      float ceilBounce = smoothstep( 0.18, 0.92, roomUv.y );
      float blindH = mix( 0.58, 0.78, rDepth );
      float hasBlind = step( 0.58, rBlind ) * smoothstep( blindH - 0.05, blindH + 0.05, roomUv.y );
      vec3 deepRoom = glassTrueAlbedo * mix( 0.66, 0.94, rDepth );
      vec3 litRoom = mix( glassTrueAlbedo * 1.18, vec3( 0.52, 0.80, 0.98 ), 0.18 + clearFactor * 0.22 );
      vec3 blindCol = mix( glassTrueAlbedo * 1.32 + vec3( 0.06 ), vec3( 0.90, 0.88, 0.82 ), 0.26 + clearFactor * 0.30 + uSunsetFactor * 0.22 );
      float interiorVis = mix( 0.66, 0.36, deepFactor );
      vec3 interiorCol = mix( deepRoom, litRoom, ceilBounce * interiorVis );
      interiorCol = mix( interiorCol, blindCol, hasBlind * mix( 0.26, 0.12, deepFactor ) );
      float spandrelMul = mix( 1.0, 0.68, spandrel * intFade * 0.76 );
      vec3 bodyBase = mix( glassTrueAlbedo * 0.92, interiorCol, intFade ) * spandrelMul;
      float shadeLift = mix( 0.90, 1.10, kMask ) * ( 1.0 + paneToneJitter );
      vec3 glassDayCol = bodyBase * shadeLift;

      // 黄昏/夜晚亮窗状态（夜晚彻底无倒影，仅深蓝静窗 + 暖金发光！）
      float nightGlowAmt = clamp( ( 1.0 - uDayFactor ) * 1.0 + uSunsetFactor * 0.44, 0.0, 1.0 );
      float paneMask = 0.0;
      float isLit = 0.0;
      vec3 winCol = vec3( 1.05, 0.78, 0.38 );
      if ( nightGlowAmt > 0.02 && vPxWPos.y > 0.8 && vPxWPos.y < 110.0 ) {
        paneMask = isExactPane
          ? ( smoothstep( 0.015, 0.065, wFrac.x ) * smoothstep( 0.985, 0.935, wFrac.x )
            * smoothstep( 0.02, 0.075, wFrac.y ) * smoothstep( 0.98, 0.925, wFrac.y ) )
          : ( smoothstep( 0.05, 0.14, wFrac.x ) * smoothstep( 0.95, 0.86, wFrac.x )
            * smoothstep( 0.08, 0.18, wFrac.y ) * smoothstep( 0.94, 0.84, wFrac.y ) );
        float rOn = pxSnowHash2( wCell + vec2( 17.3, 41.9 ) );
        float rCol = pxSnowHash2( wCell + vec2( 83.1, 19.7 ) );
        float thresh = mix( 0.66, 0.36, clamp( 1.0 - uDayFactor, 0.0, 1.0 ) );
        isLit = mix( ( 1.0 - thresh ) * 0.65, step( thresh, rOn ), smoothstep( 0.58, 0.18, gridPixelRate ) );
        winCol = rCol < 0.66
          ? vec3( 1.05, 0.78, 0.38 )   // 温馨琥珀暖黄
          : ( rCol < 0.88 ? vec3( 1.08, 0.92, 0.66 ) : vec3( 0.66, 0.84, 1.05 ) ); // 书桌暖白 / 偶见自习清白
      }

      // 物理玻璃反射融合：镀膜蓝玻清晰呈现「上方晴天×下方对面建筑」层次，深色凹窗克制保深沉，夜晚归零！
      float reflMin = mix( mix( 0.22, 0.14, deepFactor ), 0.42, coatedBlue );
      float reflMax = mix( mix( 0.54, 0.36, deepFactor ), 0.72, coatedBlue );
      float fresExp = 1.85;
      vec3 glassBodyUse = glassDayCol;
      if ( uUltraPbr > 0.5 ) {
        // 极致真镜面玻璃 BRDF（不改原玻璃色！以极低粗糙度 F0 + 精确 Schlick Fresnel + 针尖级太阳高光呈现硬质水晶玻璃感！）
        reflMin = mix( mix( 0.18, 0.14, deepFactor ), 0.38, coatedBlue );
        reflMax = mix( mix( 0.82, 0.66, deepFactor ), 0.94, coatedBlue );
        fresExp = 2.85;
      }
      float paneGlintVar = uUltraPbr > 0.5 ? ( 1.0 + paneToneJitter * 1.15 ) : 1.0;
      float glassFresnel = clamp( ( reflMin + ( reflMax - reflMin ) * pow( clamp( 1.0 - ndv, 0.0, 1.0 ), fresExp ) + brightSkyBand * 0.16 ) * paneGlintVar, 0.10, 0.95 );
      float skyWeight = glassFresnel * reflTimeGate;
      skyWeight *= mix( 1.0, 0.32, isLit * paneMask * nightGlowAmt );
      vec3 skyGlaze = mix( skyRefl, skyRefl * mix( vec3( 0.78, 0.90, 1.04 ), vec3( 1.00, 0.88, 0.80 ), uSunsetFactor ), deepFactor * 0.34 );
      if ( uUltraPbr > 0.5 ) {
        // 针尖级硬质镜面玻璃太阳反光高光（pow 190 锐利镜光 + 轻微宽散光晕）
        vec3 gSunDir = normalize( uSunDir );
        vec3 gHalf = normalize( gSunDir + wV );
        float gDot = max( dot( wN, gHalf ), 0.0001 );
        float gSpec = ( pow( gDot, 190.0 ) * 1.85 + pow( gDot, 36.0 ) * 0.22 ) * reflTimeGate * smSoft;
        skyGlaze += mix( vec3( 1.25, 1.22, 1.14 ), vec3( 1.75, 1.12, 0.64 ), uSunsetFactor ) * gSpec;
      }
      vec3 glassComp = mix( glassBodyUse, skyGlaze, skyWeight );
      float sillGlint = smoothstep( 0.18, 0.06, wFrac.y ) * smoothstep( 0.0, 0.05, wFrac.y ) * intFade * reflTimeGate * 0.06;
      glassComp += skyGlaze * sillGlint;

      vec3 glassEnv = mix( vec3( 0.20, 0.28, 0.46 ), mix( vec3( 1.0 ), litSunEnv, 0.32 ), uDayFactor );
      col = mix( col, glassComp * glassEnv, mix( 0.92, 0.97, reflTimeGate ) );

      if ( nightGlowAmt > 0.02 && isLit > 0.5 ) {
        float ceilGrad = 0.68 + 0.32 * roomUv.y;
        float glowPower = mix( 0.66, 0.92, clamp( 1.0 - uDayFactor, 0.0, 1.0 ) );
        col += winCol * paneMask * ceilGrad * nightGlowAmt * glowPower;
      }
    } else {
      // B. 玻璃金字塔 / 采光天窗 / 入口玻璃雨棚（白天/黄昏：冰蓝本体色 + 明亮天光云影；夜晚：零倒影暖金灯笼发光！）
      float skyFresnel = clamp( 0.22 + 0.38 * pow( 1.0 - ndv, 1.90 ) + brightSkyBand * 0.12, 0.20, 0.64 ) * reflTimeGate;
      vec3 dayCrystal = mix( glassTrueAlbedo * mix( 0.88, 1.08, kMask ), vec3( 0.46, 0.78, 0.96 ), 0.22 * uDayFactor );
      vec3 nightCrystal = mix( glassTrueAlbedo * 0.24, vec3( 0.12, 0.18, 0.32 ), 0.55 );
      vec3 crystalBody = mix( nightCrystal, dayCrystal, reflTimeGate );
      vec3 skylightComp = mix( crystalBody, skyRefl, skyFresnel );
      float lanternAmt = clamp( ( 1.0 - uDayFactor ) * 1.0 + uSunsetFactor * 0.38, 0.0, 1.0 );
      if ( lanternAmt > 0.02 ) {
        vec3 warmLantern = vec3( 1.02, 0.76, 0.40 ) * ( 0.48 + 0.34 * ( 1.0 - ndv ) );
        skylightComp += warmLantern * lanternAmt * mix( 0.52, 0.78, 1.0 - reflTimeGate );
      }
      col = mix( col, skylightComp, 0.92 );
    }
  }
  #endif
  #endif
  #if NUM_POINT_LIGHTS > 0
    // 夜景路灯/小操场补光：连续平滑受光避免地面生硬台阶圈（变量声明于 unroll 循环外防多光源重定义！）
    IncidentLight pl;
    vec3 pacc = vec3( 0.0 );
    float pn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      getPointLightInfo( pointLights[ i ], -viewPos, pl );
      pn = max( 0.0, dot( n, pl.direction ) );
      pacc += pl.color * ( pn > 1e-4 ? ( 0.82 * pow( pn, 0.72 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    col += base * RECIPROCAL_PI * pacc;
  #endif
  #if NUM_SPOT_LIGHTS > 0
    // 操场四座高杆大灯塔定向聚光灯：平滑聚光池过渡，标准像素与高清低模统一可见！
    IncidentLight sl;
    vec3 sacc = vec3( 0.0 );
    float sn = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      getSpotLightInfo( spotLights[ i ], -viewPos, sl );
      sn = max( 0.0, dot( n, sl.direction ) );
      sacc += sl.color * ( sn > 1e-4 ? ( 0.85 * pow( sn, 0.72 ) ) : 0.0 );
    }
    #pragma unroll_loop_end
    col += base * RECIPROCAL_PI * sacc;
  #endif
  col += emissive;
  if ( uPxMix >= 0.995 ) return col;
  if ( uUltraPbr > 0.5 ) {
    // 极致动画电影 PBR 光影：保留建筑光学玻璃倒影/亮窗、积雪覆盖与操场夜灯，
    // 主体全面释放真 PBR 太阳光照 + 零重编译解析式 HDR 天空 IBL 与低角度 GGX 掠射高光带！
    if ( isGlassPx ) {
      return mix( pbr, col, 0.90 );
    }
    vec3 ultraIbl = vec3( 0.0 );
    float bldgGroundAO = 1.0;
    #ifdef PX_HAS_WORLD_SNOW
    if ( vPxWPos.x < 1050.0 ) {
      // 使用经过 normal_fragment_maps 碎石/石材法线扰动后的真实世界法线，让柏油路与干挂花岗岩的高光全部具备微凹凸颗粒质感！
      vec3 pertWN = normalize( n * mat3( viewMatrix ) );
      ultraIbl = pxEvalUltraIbl( vPxWPos, pertWN, albedo, roughF, metalF, smSoft );
      // 建筑立面纯物理承托微影（移除所有涂抹颜色的暗纹，石材分缝全部交给 normal_fragment_maps 真法线反射呈现！）
      float isVertWall = 1.0 - smoothstep( 0.35, 0.72, abs( vPxWNorm.y ) );
      if ( isVertWall > 0.15 && roughF > 0.48 ) {
        float lowBaseAO = 1.0 - smoothstep( 0.0, 1.8, vPxWPos.y );
        bldgGroundAO = clamp( 1.0 - isVertWall * lowBaseAO * 0.065 * uDayFactor, 0.92, 1.0 );
      }
    }
    #endif
    vec3 filmPbr = ( pbr + ultraIbl ) * bldgGroundAO + floodAdd + skyFill * ( 0.30 * uDayFactor ) + termScatter * ( 0.30 * uDayFactor );
    // 电影级分层阴影叠加：清透冷蓝阴影润色 + 4096 斑驳树影/建筑影暖金半影散射边（保持画面通透明亮不发暗！）
    float castSh = ( 1.0 - smSoft ) * uDayFactor;
    float shRatio = max( castSh, ( 1.0 - kMask ) * 0.68 * uDayFactor );
    vec3 coolFilmShadow = mix( vec3( 0.88, 0.94, 1.10 ), vec3( 0.86, 0.84, 1.14 ), uSunsetFactor );
    filmPbr *= mix( vec3( 1.0 ), coolFilmShadow * mix( 0.92, 0.88, uSunsetFactor ), shRatio * 0.42 );
    float penumbra = 4.0 * smSoft * ( 1.0 - smSoft ) * uDayFactor;
    vec3 penumbraGlow = mix( vec3( 0.055, 0.052, 0.022 ), vec3( 0.185, 0.095, 0.026 ), uSunsetFactor );
    filmPbr += albedo * penumbraGlow * penumbra;
    // 夜景压低非发光草坪/大地面环境底亮，凸显建筑暖金亮窗与路灯
    float isNightGnd = ( 1.0 - uDayFactor ) * smoothstep( 0.03, 0.14, albedo.g - max( albedo.r, albedo.b ) );
    filmPbr *= mix( 1.0, 0.48, isNightGnd );
    float effMix = max( uPxMix, snowCov * 0.86 );
    return mix( filmPbr, col, clamp( effMix, 0.0, 1.0 ) );
  }
  return mix( pbr, col, uPxMix );
}
`;

function wrapCacheKey(mat, prevCompile, suffixOrFn) {
  const prevKey = mat.customProgramCacheKey;
  const hasCustom = typeof prevKey === 'function' && prevKey !== THREE.Material.prototype.customProgramCacheKey;
  // 没有自定义 key 时，three 默认用 onBeforeCompile.toString() 区分程序；这里保留原函数源码，避免不同片区的自定义着色器撞同一个程序
  const prevSrc = typeof prevCompile === 'function' ? prevCompile.toString() : '';
  const getSuffix = typeof suffixOrFn === 'function' ? suffixOrFn : () => suffixOrFn;
  mat.customProgramCacheKey = hasCustom
    ? () => prevKey.call(mat) + getSuffix(mat)
    : () => prevSrc + getSuffix(mat);
}

function patchToon(mat) {
  // 凡开启 transparent、alphaMap 或 alphaTest 的材质（围网/球网/玻璃/透底标牌等），
  // 绝不可强行覆盖 gl_FragColor.a = 1.0，否则贴图透明镂空洞会被刷成不透明纯黑墙
  const transparent = !!mat.transparent || !!mat.alphaMap || (mat.alphaTest ?? 0) > 0;
  // 0.25 = 小型载具（自行车/电瓶车：置于植物 0.60 下方，避免与结构混出误判）
  // 0.86 = 极细建筑线脚/窗梃/斜撑/高精度微构件/动森叶缘（置于植物 0.80 与结构 0.93 之间，MSAA 与 1.00 混合永落 [0.86, 1.00]，0% 撞入 isBike/isHedge/foliage！）
  const isBike = !transparent && mat.userData?._pxOutlineClass === 'bike';
  const isFine = !transparent && mat.userData?._pxOutlineClass === 'fine_detail';
  const alphaStmt = transparent
    ? ''
    : (isFine
      ? 'if ( uPxPass > 0.5 ) gl_FragColor.a = 0.86; else if ( uPxMix > 0.01 ) gl_FragColor.a = 1.0;'
      : (isBike
        ? 'if ( uPxPass > 0.5 ) gl_FragColor.a = 0.25; else if ( uPxMix > 0.01 ) gl_FragColor.a = 1.0;'
        : 'if ( uPxMix > 0.01 ) gl_FragColor.a = 1.0;'));
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prev === 'function') prev.call(mat, shader, renderer);
    Object.assign(shader.uniforms, PIXEL_SHADING_UNIFORMS);
    const allowSnow = !transparent && !(mat.userData && mat.userData.noSnow);
    shader.uniforms.uSnowAllow = { value: allowSnow ? 1.0 : 0.0 };
    const isSkylightGlass = !!(mat.userData && (mat.userData._isSkylightGlass || mat.userData._archGlassPreset === 'frost_white'));
    const isWindowGlass = !isSkylightGlass && !!(mat.userData && (mat.userData._archGlassPreset || mat.userData._isWindowGlass));
    const isGlass = isSkylightGlass || isWindowGlass;
    if (isGlass) {
      shader.uniforms.uGlassMode = { value: isSkylightGlass ? 2.0 : 1.0 };
    }
    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    if (!fs.includes('#include <opaque_fragment>') || !fs.includes('#include <shadowmap_pars_fragment>')) return;
    const definesPrefix = isGlass ? '#define PX_ENABLE_GLASS\n' : '';
    if (vs.includes('#include <common>') && vs.includes('#include <worldpos_vertex>') && !vs.includes('vPxWPos')) {
      vs = definesPrefix + vs
        .replace('#include <common>', '#include <common>\n' + PX_VERT_SNOW_PARS)
        .replace('#include <worldpos_vertex>', PX_VERT_SNOW_PASS);
      shader.vertexShader = vs;
      fs = '#define PX_HAS_WORLD_SNOW\n' + definesPrefix + fs;
    } else if (definesPrefix) {
      fs = definesPrefix + fs;
    }
    fs = fs.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + PX_FRAG_PARS);
    const isCustomAsphalt = fs.includes('uAsphGritTex');
    const isCustomHedge = fs.includes('uHedgeUltraPbr');
    const isCustomLawn = fs.includes('uLawnUltraPbr');
    // 极致动画电影 PBR 微表面粗糙度与建筑石材凹凸法线层次（零额外 DrawCall、零静态合批拆分、普通/优质 uUltraPbr=0 完全零开销）：
    // ① 垂直外墙（新主楼干挂花岗岩/砖石墙/柱廊）：干挂板块微光泽差 + 花岗岩矿物颗粒法线微凹凸；
    // ② 水平广场花岗岩/人行道：火烧面石粒凹凸法线 + 温润石光；③ 金属窗框/车漆：锐利清漆丝光！
    if (!isGlass && !isCustomAsphalt && !isCustomHedge && !isCustomLawn && fs.includes('#include <roughnessmap_fragment>') && fs.includes('PX_HAS_WORLD_SNOW')) {
      fs = fs.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if ( uUltraPbr > 0.5 && vPxWPos.x < 1050.0 ) {
          vec3 _upN = normalize( vPxWNorm );
          float _isUpSurf = smoothstep( 0.70, 0.92, _upN.y );
          float _isVertSurf = 1.0 - smoothstep( 0.35, 0.72, abs( _upN.y ) );
          float _isGreenVeg = smoothstep( 0.04, 0.16, diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) );
          vec2 _surfUv = _isUpSurf > 0.5 ? vPxWPos.xz : ( abs( _upN.x ) > abs( _upN.z ) ? vPxWPos.zy : vPxWPos.xy );
          float _fwSurf = max( length( fwidth( _surfUv ) ), 0.004 );
          float _nearSurf = 1.0 - smoothstep( 0.06, 0.34, _fwSurf );
          if ( _isUpSurf > 0.15 && _isGreenVeg < 0.35 && roughnessFactor > 0.60 ) {
            float _sPat = pxSnowNoise2( vPxWPos.xz * 0.24 + vec2( 3.7, -8.1 ) ) * 0.65
                        + pxSnowNoise2( vPxWPos.xz * 0.85 + vec2( -11.4, 5.2 ) ) * 0.35;
            float _stoneG = texture2D( uUltraStoneNormTex, vPxWPos.xz * 0.55 ).b;
            float _targetR = mix( 0.68, mix( 0.52, 0.82, clamp( _sPat * 0.62 + _stoneG * 0.38, 0.0, 1.0 ) ), _nearSurf );
            roughnessFactor = mix( roughnessFactor, min( roughnessFactor, _targetR ), _isUpSurf * ( 1.0 - _isGreenVeg ) * 0.85 );
          } else if ( _isVertSurf > 0.25 && _isGreenVeg < 0.35 && roughnessFactor > 0.58 ) {
            // 建筑干挂石材立面：每块 1.2m×0.9m 石板呈现自然抛光微差 + 细石粒粗糙度起伏
            vec2 _panelId = floor( vec2( _surfUv.x / 1.20, _surfUv.y / 0.90 ) );
            float _panelVar = pxSnowHash2( _panelId + vec2( 19.3, 47.1 ) );
            float _stoneG = texture2D( uUltraStoneNormTex, _surfUv * 0.46 ).b;
            float _wallR = mix( 0.56, 0.84, clamp( _panelVar * 0.55 + _stoneG * 0.45, 0.0, 1.0 ) );
            roughnessFactor = mix( roughnessFactor, _wallR, _isVertSurf * _nearSurf * 0.78 );
          } else if ( roughnessFactor < 0.55 ) {
            roughnessFactor = max( 0.14, roughnessFactor * 0.82 );
          }
        }`
      );
    }
    if (!isGlass && !isCustomAsphalt && !isCustomHedge && !isCustomLawn && fs.includes('#include <normal_fragment_maps>') && fs.includes('PX_HAS_WORLD_SNOW')) {
      fs = fs.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if ( uUltraPbr > 0.5 && vPxWPos.x < 1050.0 ) {
          vec3 _snBase = normalize( vPxWNorm );
          float _snGreen = smoothstep( 0.04, 0.16, diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) );
          if ( _snGreen < 0.35 && roughnessFactor > 0.50 ) {
            vec3 _snAbs = abs( _snBase );
            vec2 _snUv = _snAbs.y > 0.65 ? vPxWPos.xz : ( _snAbs.x > _snAbs.z ? vPxWPos.zy : vPxWPos.xy );
            float _snFw = max( length( fwidth( _snUv ) ), 0.004 );
            float _snFade = 1.0 - smoothstep( 0.04, 0.28, _snFw );
            if ( _snFade > 0.01 ) {
              vec2 _gN = ( texture2D( uUltraStoneNormTex, _snUv * 0.48 ).rg * 2.0 - 1.0 ) * 0.22;
              // 干挂石材微缝凹凸梯度（仅建筑立面生效，1.2m×0.9m 模数极轻缝边立体高光！）
              if ( _snAbs.y < 0.55 ) {
                vec2 _pf = fract( vec2( _snUv.x / 1.20, _snUv.y / 0.90 ) );
                float _sx = ( smoothstep( 0.04, 0.0, _pf.x ) - smoothstep( 0.96, 1.0, _pf.x ) ) * 0.26;
                float _sy = ( smoothstep( 0.05, 0.0, _pf.y ) - smoothstep( 0.95, 1.0, _pf.y ) ) * 0.26;
                _gN += vec2( _sx, _sy ) * ( 1.0 - smoothstep( 0.03, 0.16, _snFw ) );
              }
              vec3 _wTanU = _snAbs.y > 0.65 ? vec3( 1.0, 0.0, 0.0 ) : ( _snAbs.x > _snAbs.z ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 ) );
              vec3 _wTanV = _snAbs.y > 0.65 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
              vec3 _wPertS = normalize( _snBase + ( _wTanU * _gN.x + _wTanV * _gN.y ) * _snFade );
              vec3 _vPertS = normalize( ( viewMatrix * vec4( _wPertS, 0.0 ) ).xyz );
              normal = normalize( mix( normal, _vPertS, 0.72 * _snFade ) );
            }
          }
        }`
      );
    }
    const emissive = fs.includes('totalEmissiveRadiance') ? 'totalEmissiveRadiance' : 'vec3( 0.0 )';
    // 零画质损提速：默认 normal/high 档 uPxMix == 1.0，直接用 uniform 分支跳过 Three.js 原生 PBR/Lambert/Phong 光照块与重复的第一次 5-tap 阴影采样，
    // 仅在 ultra 混合模式（uPxMix = 0.36）或直出模式（uPxMix = 0）执行原生 PBR；画面 100% 逐像素等价！
    const hasPbrRM = fs.includes('#include <lights_physical_fragment>');
    const rmArgs = hasPbrRM ? 'roughnessFactor, metalnessFactor' : '0.85, 0.0';
    const lightTag = hasPbrRM
      ? '#include <lights_physical_fragment>'
      : (fs.includes('#include <lights_lambert_fragment>')
        ? '#include <lights_lambert_fragment>'
        : (fs.includes('#include <lights_phong_fragment>') ? '#include <lights_phong_fragment>' : ''));
    const lightIdx = lightTag ? fs.indexOf(lightTag) : -1;
    const opaqueIdx = fs.indexOf('#include <opaque_fragment>');
    const midSlice = (lightIdx >= 0 && opaqueIdx > lightIdx) ? fs.slice(lightIdx, opaqueIdx) : '';
    const afterOpaque = opaqueIdx >= 0 ? fs.slice(opaqueIdx + '#include <opaque_fragment>'.length) : '';
    const afterNeedsLightLocals = /\b(geometryPosition|geometryViewDir|geometryClearcoatNormal|reflectedLight|totalDiffuse|totalSpecular)\b|\bmaterial\./.test(afterOpaque);
    const outDeclMatches = midSlice.match(/\bvec3\s+outgoingLight\s*=/g);
    if (lightIdx >= 0 && opaqueIdx > lightIdx && !afterNeedsLightLocals && outDeclMatches && outDeclMatches.length === 1) {
      const patchedMid = midSlice.replace(/\bvec3\s+outgoingLight\s*=/, 'outgoingLight =');
      fs = fs.slice(0, lightIdx)
        + 'vec3 outgoingLight = vec3( 0.0 );\nif ( uPxMix < 0.995 ) {\n'
        + patchedMid
        + '}\nvec3 geometryNormal = normal;\n'
        + `outgoingLight = pxToon( outgoingLight, diffuseColor.rgb, normal, ${emissive}, vViewPosition, ${rmArgs} );\n`
        + '#include <opaque_fragment>\n'
        + alphaStmt
        + fs.slice(opaqueIdx + '#include <opaque_fragment>'.length);
    } else {
      fs = fs.replace(
        '#include <opaque_fragment>',
        `outgoingLight = pxToon( outgoingLight, diffuseColor.rgb, normal, ${emissive}, vViewPosition, ${rmArgs} );
#include <opaque_fragment>
${alphaStmt}`
      );
    }
    shader.fragmentShader = fs;
  };
  wrapCacheKey(mat, prev, (m) => {
    const ud = m?.userData;
    const hasGlass = !!(ud && (ud._isSkylightGlass || ud._archGlassPreset || ud._isWindowGlass));
    const base = transparent ? '|pxToonT10' : (isFine ? '|pxToonFine2' : (isBike ? '|pxToonBike7' : '|pxToon9'));
    return `${base}${hasGlass ? 'G' : ''}`;
  });
  mat.userData._pxShade = 'toon';
  mat.needsUpdate = true;
}

// 三转二植被材质：光照保持原样，只在 alpha 里写「植物/灌木绿篱」描边类别
// 0.72 = 灌木/方绿篱（需要清晰的 1px 外轮廓、顶棱修剪边与贴地接触描边）；0.60 = 乔木/草坪/铺装
function patchFoliageClass(mat) {
  if (mat.transparent) { mat.userData._pxShade = 'skip'; return; }
  const tag = String(mat.userData?._campus3to2Patched || '');
  const isHedge = tag.includes('hedge') || tag.includes('photinia') || tag.includes('bush');
  const alphaCode = isHedge ? '0.72' : '0.6';
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prev === 'function') prev.call(mat, shader, renderer);
    shader.uniforms.uPxPass = PIXEL_SHADING_UNIFORMS.uPxPass;
    if (!shader.fragmentShader.includes('#include <opaque_fragment>')) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPxPass;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\nif ( uPxPass > 0.5 ) gl_FragColor.a = ${alphaCode};`);
  };
  wrapCacheKey(mat, prev, isHedge ? '|pxHedge2' : '|pxFol2');
  mat.userData._pxShade = 'foliage';
  mat.needsUpdate = true;
}

const NO_SNOW_ANCESTOR_RE = /Online_Remote_Players|Player|Pedestrian|Drivable_Car|Rideable_Bike|Rideable_Scooter|Campus_Snow|Snowman|Playground_Players|Water/i;

function isNoSnowObject(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData && (cur.userData.noSnow || cur.userData.isCharacter || cur.userData.isRideableVehicle || cur.userData.isWater)) return true;
    if (cur.name && NO_SNOW_ANCESTOR_RE.test(cur.name)) return true;
    cur = cur.parent;
  }
  return false;
}

const WIN_NAME_RE = /window|glass|curtain|atrium|lobby_?glass|win_|窗|幕墙|玻璃/i;
const SKYLIGHT_NAME_RE = /skylight|pyramid|canopy|atrium_?roof|dome_?glass|采光顶|天窗|玻璃金字塔|雨棚/i;
const WIN_SKIP_RE = /rail|fence|table|car|bike|scooter|sign|water|pool|lake|skylight|roof|canopy/i;

/**
 * 扫描场景，接管尚未处理的材质。可重复调用（只处理新材质），用于联机玩家等后加入的物体。
 * 返回本次新处理的数量。
*/
export function applyCampusPixelShading(root) {
  const stats = { toon: 0, foliage: 0, skipped: 0 };
  const seen = new Set();
  root.traverse((obj) => {
    if (!obj.isMesh && !obj.isInstancedMesh && !obj.isSkinnedMesh) return;
    if (obj.userData && obj.userData.noPixelShade) return;
    const objNoSnow = isNoSnowObject(obj);
    const nameHint = `${obj.parent?.name || ''}/${obj.name || ''}`;
    const isWinObj = !objNoSnow && WIN_NAME_RE.test(nameHint) && !WIN_SKIP_RE.test(nameHint);
    const isSkyGlassObj = !objNoSnow && WIN_NAME_RE.test(nameHint) && SKYLIGHT_NAME_RE.test(nameHint) && !/water|pool|lake|sign/i.test(nameHint);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m || seen.has(m) || (m.userData && m.userData._pxShade)) continue;
      seen.add(m);
      if (objNoSnow && m.userData) m.userData.noSnow = true;
      if (isSkyGlassObj && m.userData) m.userData._isSkylightGlass = true;
      else if (isWinObj && !m.transparent && m.userData) m.userData._isWindowGlass = true;
      if (m.userData && m.userData.noPixelShade) { m.userData._pxShade = 'skip'; stats.skipped++; continue; }
      const lit = m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial;
      if (!lit) { m.userData._pxShade = 'skip'; stats.skipped++; continue; }
      if (m.userData && m.userData._campus3to2Patched) { patchFoliageClass(m); stats.foliage++; continue; }
      patchToon(m);
      stats.toon++;
    }
  });
  return stats;
}

export function setPixelShadingMix(on, usePass = on, ultraPbr = false) {
  PIXEL_SHADING_UNIFORMS.uPxMix.value = typeof on === 'number' ? on : (on ? 1.0 : 0.0);
  PIXEL_SHADING_UNIFORMS.uPxPass.value = usePass ? 1.0 : 0.0;
  PIXEL_SHADING_UNIFORMS.uUltraPbr.value = ultraPbr ? 1.0 : 0.0;
}

/**
 * 建筑窗户玻璃 · 单帧柔焦环境立方体贴图烘焙器（Baked EnvMap / CubeCamera）
 *
 * 特性：
 * - 仅在启动、切校区、切换白天/黄昏、切换积雪或季节时单帧烘焙 1 张 128×128 Mipmap 立方体贴图（~128 KB 显存，~3-8ms）；
 * - 夜晚（timePreset === 'night' 或 uDayFactor < 0.08）直接关闭环境倒影并跳过烘焙（0ms，严格遵守「夜晚无倒影是发光」）；
 * - 白天 ↔ 夜晚切回白天若场景状态未变则 0ms 秒级复用缓存贴图；
 * - 烘焙期强制切回占位立方体贴图，彻底杜绝 WebGL2 FBO 自引用反馈环告警。
 */
export function createCampusGlassEnvBaker(renderer, scene, options = {}) {
  const size = Math.max(64, Math.min(256, options.size || 128));
  const near = options.near || 1.5;
  const far = options.far || 920;

  let cubeRT = null;
  let cubeCam = null;
  let hasValidBake = false;
  let lastBakedKey = '';
  let bakeCount = 0;
  let lastBakeMs = 0;
  let pending = false;
  let pendingDueAt = 0;
  let pendingForce = false;
  let activeFaceIdx = -1;
  let activeBakeT0 = 0;
  let activeBakeKey = '';
  let compilePending = false;
  let compileReady = false;
  let compileStartedAt = 0;
  let compileGen = 0;

  function ensureTarget() {
    if (cubeRT && cubeCam) return true;
    if (!renderer || !scene) return false;
    cubeRT = new THREE.WebGLCubeRenderTarget(size, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.NoColorSpace,
    });
    cubeCam = new THREE.CubeCamera(near, far, cubeRT);
    cubeCam.name = 'Campus_Glass_Env_CubeCamera';
    return true;
  }

  function applyBoxUniforms(center, boxHalf) {
    if (Array.isArray(center) && center.length === 3) {
      PIXEL_SHADING_UNIFORMS.uGlassEnvCenter.value.set(center[0], center[1], center[2]);
    }
    if (Array.isArray(boxHalf) && boxHalf.length === 3) {
      PIXEL_SHADING_UNIFORMS.uGlassEnvBoxHalf.value.set(
        Math.max(10, boxHalf[0]),
        Math.max(10, boxHalf[1]),
        Math.max(10, boxHalf[2])
      );
    }
  }

  function renderCubeFaces(cfg, faceStart, faceEnd) {
    if (!ensureTarget()) return false;
    if (cubeCam.coordinateSystem !== renderer.coordinateSystem) {
      cubeCam.coordinateSystem = renderer.coordinateSystem;
      cubeCam.updateCoordinateSystem();
    }
    const prevRT = renderer.getRenderTarget();
    const prevCubeFace = renderer.getActiveCubeFace ? renderer.getActiveCubeFace() : 0;
    const prevMipLevel = renderer.getActiveMipmapLevel ? renderer.getActiveMipmapLevel() : 0;
    const prevXr = renderer.xr ? renderer.xr.enabled : false;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevPxPass = PIXEL_SHADING_UNIFORMS.uPxPass.value;
    const prevEnvMap = PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value;
    const prevEnvMix = PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value;
    const prevMipAuto = cubeRT.texture.mipmapsAutoUpdate;
    const hidden = [];

    try {
      // 烘焙期强制断开 samplerCube 自引用反馈环，关闭描边 alpha 类别写入，复用当前帧阴影贴图
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 0.0;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = _DUMMY_GLASS_ENV_TEX;
      PIXEL_SHADING_UNIFORMS.uPxPass.value = 0.0;
      if (renderer.xr) renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;

      if (Array.isArray(cfg.hideObjects)) {
        for (let i = 0; i < cfg.hideObjects.length; i++) {
          const obj = cfg.hideObjects[i];
          if (obj && obj.visible) {
            obj.visible = false;
            hidden.push(obj);
          }
        }
      }
      if (typeof cfg.onBeforeBake === 'function') cfg.onBeforeBake(cubeCam);

      const c = PIXEL_SHADING_UNIFORMS.uGlassEnvCenter.value;
      cubeCam.position.set(c.x, c.y, c.z);
      cubeCam.updateMatrixWorld(true);

      const cams = cubeCam.children;
      for (let f = faceStart; f <= faceEnd; f++) {
        // 仅在第 6 面（f === 5）自动生成整张立方体贴图 Mipmap，前 5 面零冗余 Mipmap 刷新！
        cubeRT.texture.mipmapsAutoUpdate = (f === 5) ? prevMipAuto : false;
        renderer.setRenderTarget(cubeRT, f, 0);
        renderer.render(scene, cams[f]);
      }
      if (faceEnd === 5) {
        cubeRT.texture.needsPMREMUpdate = true;
      }
      return true;
    } catch (err) {
      console.warn('[GlassEnvBaker] bake face skipped:', err);
      PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = _DUMMY_GLASS_ENV_TEX;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 0.0;
      return false;
    } finally {
      cubeRT.texture.mipmapsAutoUpdate = prevMipAuto;
      for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
      PIXEL_SHADING_UNIFORMS.uPxPass.value = prevPxPass;
      if (faceEnd < 5) {
        PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = prevEnvMap;
        PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = prevEnvMix;
      }
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      if (renderer.xr) renderer.xr.enabled = prevXr;
      renderer.setRenderTarget(prevRT, prevCubeFace, prevMipLevel);
      if (typeof cfg.onAfterBake === 'function') {
        try { cfg.onAfterBake(); } catch {}
      }
    }
  }

  function bake(cfg = {}) {
    if (!renderer || !scene) return false;
    const gl = renderer.getContext?.();
    if (!gl || gl.isContextLost?.()) return false;

    const timePreset = cfg.timePreset || '';
    const isNight = timePreset === 'night' || PIXEL_SHADING_UNIFORMS.uDayFactor.value < 0.08;
    if (isNight) {
      activeFaceIdx = -1;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 0.0;
      return true;
    }

    if (!ensureTarget()) return false;
    applyBoxUniforms(cfg.center, cfg.boxHalf);

    const cacheKey = cfg.cacheKey ? String(cfg.cacheKey) : '';
    if (!cfg.force && hasValidBake && cacheKey && cacheKey === lastBakedKey) {
      activeFaceIdx = -1;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = cubeRT.texture;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 1.0;
      return true;
    }

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    activeFaceIdx = -1;
    const ok = renderCubeFaces(cfg, 0, 5);
    if (!ok) return false;
    hasValidBake = true;
    lastBakedKey = cacheKey;
    bakeCount++;
    lastBakeMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;
    PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = cubeRT.texture;
    PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 1.0;
    return true;
  }

  function requestBake(delayMs = 0, force = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const due = now + Math.max(0, delayMs);
    if (!pending || due < pendingDueAt || force) {
      pendingDueAt = due;
    }
    if (force) pendingForce = true;
    pending = true;
  }

  function ensureCompiledAsync(now) {
    if (compileReady) return true;
    if (typeof renderer.compileAsync !== 'function') {
      compileReady = true;
      return true;
    }
    if (compilePending) {
      if ((now - compileStartedAt) < 4500) return false;
      compilePending = false;
      compileReady = true;
      return true;
    }
    if (!ensureTarget()) return false;
    const gen = ++compileGen;
    compilePending = true;
    compileStartedAt = now;
    const prevRT = renderer.getRenderTarget();
    const prevCubeFace = renderer.getActiveCubeFace ? renderer.getActiveCubeFace() : 0;
    const prevMipLevel = renderer.getActiveMipmapLevel ? renderer.getActiveMipmapLevel() : 0;
    const prevPxPass = PIXEL_SHADING_UNIFORMS.uPxPass.value;
    const prevEnvMap = PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value;
    const prevEnvMix = PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value;
    try {
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 0.0;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = _DUMMY_GLASS_ENV_TEX;
      PIXEL_SHADING_UNIFORMS.uPxPass.value = 0.0;
      const c = PIXEL_SHADING_UNIFORMS.uGlassEnvCenter.value;
      cubeCam.position.set(c.x, c.y, c.z);
      cubeCam.updateMatrixWorld(true);
      renderer.setRenderTarget(cubeRT, 0, 0);
      renderer.compileAsync(scene, cubeCam.children[0]).then(
        () => { if (gen === compileGen) { compilePending = false; compileReady = true; } },
        () => { if (gen === compileGen) { compilePending = false; compileReady = true; } }
      );
    } catch {
      if (gen === compileGen) { compilePending = false; compileReady = true; }
    } finally {
      PIXEL_SHADING_UNIFORMS.uPxPass.value = prevPxPass;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = prevEnvMap;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = prevEnvMix;
      renderer.setRenderTarget(prevRT, prevCubeFace, prevMipLevel);
    }
    return false;
  }

  // 分帧渐进烘焙（每帧仅渲染 1 个立方体面，且先并行异步 compileAsync 预编译新材质，彻底消除首帧/流式挂载后的 getProgramInfoLog 主线程卡死！）
  function consumePending(getCfgFn) {
    if (!pending && activeFaceIdx < 0) return false;
    const gl = renderer?.getContext?.();
    if (!gl || gl.isContextLost?.()) return false;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (activeFaceIdx < 0) {
      if (now < pendingDueAt) return false;
      const cfg = typeof getCfgFn === 'function' ? getCfgFn() : {};
      const timePreset = cfg.timePreset || '';
      const isNight = timePreset === 'night' || PIXEL_SHADING_UNIFORMS.uDayFactor.value < 0.08;
      if (isNight) {
        pending = false;
        pendingForce = false;
        PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 0.0;
        return true;
      }
      if (!ensureTarget()) return false;
      applyBoxUniforms(cfg.center, cfg.boxHalf);
      const cacheKey = cfg.cacheKey ? String(cfg.cacheKey) : '';
      if (!pendingForce && !cfg.force && hasValidBake && cacheKey && cacheKey === lastBakedKey) {
        pending = false;
        pendingForce = false;
        PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = cubeRT.texture;
        PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 1.0;
        return true;
      }
      if (!ensureCompiledAsync(now)) return false;
      pending = false;
      pendingForce = false;
      activeFaceIdx = 0;
      activeBakeT0 = now;
      activeBakeKey = cacheKey;
      const ok = renderCubeFaces(cfg, 0, 0);
      if (!ok) { activeFaceIdx = -1; return false; }
      activeFaceIdx = 1;
      return true;
    }

    const cfg = typeof getCfgFn === 'function' ? getCfgFn() : {};
    const isNight = (cfg.timePreset || '') === 'night' || PIXEL_SHADING_UNIFORMS.uDayFactor.value < 0.08;
    if (isNight) {
      activeFaceIdx = -1;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 0.0;
      return true;
    }
    // 若烘焙中途再次请求重烘，从第 0 面重新开始
    if (pending && now >= pendingDueAt) {
      activeFaceIdx = -1;
      return consumePending(getCfgFn);
    }
    if (!ensureCompiledAsync(now)) return false;
    const f = activeFaceIdx;
    const ok = renderCubeFaces(cfg, f, f);
    if (!ok) { activeFaceIdx = -1; return false; }
    if (f >= 5) {
      activeFaceIdx = -1;
      hasValidBake = true;
      lastBakedKey = activeBakeKey;
      bakeCount++;
      lastBakeMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - activeBakeT0) * 10) / 10;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = cubeRT.texture;
      PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 1.0;
    } else {
      activeFaceIdx = f + 1;
    }
    return true;
  }

  function markSceneDirty() {
    if (!pending && activeFaceIdx < 0 && hasValidBake) return;
    compileReady = false;
    compilePending = false;
    compileGen++;
  }

  function invalidate() {
    hasValidBake = false;
    lastBakedKey = '';
    activeFaceIdx = -1;
    markSceneDirty();
    PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value = 0.0;
    PIXEL_SHADING_UNIFORMS.uGlassEnvMap.value = _DUMMY_GLASS_ENV_TEX;
  }

  function getStats() {
    return {
      baked: hasValidBake,
      bakeCount,
      lastBakeMs,
      lastBakedKey,
      envMix: PIXEL_SHADING_UNIFORMS.uGlassEnvMix.value,
      size,
      center: PIXEL_SHADING_UNIFORMS.uGlassEnvCenter.value.toArray(),
      boxHalf: PIXEL_SHADING_UNIFORMS.uGlassEnvBoxHalf.value.toArray(),
    };
  }

  function dispose() {
    invalidate();
    if (cubeRT) {
      try { cubeRT.dispose(); } catch {}
      cubeRT = null;
    }
    cubeCam = null;
  }

  return { bake, requestBake, consumePending, markSceneDirty, invalidate, getStats, dispose };
}
