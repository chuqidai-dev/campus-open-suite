/**
 * Shared 3D Watercolor-Pixel Shader Uniforms (campus-uniforms.js)
 *
 * Lives strictly inside `@campus-suite/art-engine` (Layer 1A) with ZERO cross-package
 * dependencies so `packages/art-engine/` can be copied and reused completely standalone.
 */
import * as THREE from '../../../vendor/three/build/three.module.js';

export const CAMPUS_3TO2_UNIFORMS = {
  uStyleMix:        { value: 1.0 },
  uTime:            { value: 0.0 },
  uSunDir:          { value: new THREE.Vector3(110, 148, 82).normalize() },
  uSunTint:         { value: new THREE.Color(0xfff8e2) },
  uDayFactor:       { value: 1.0 },
  uSunsetFactor:    { value: 0.0 },
  uCamFocusDist:    { value: 340.0 },
  uSnowAmount:      { value: 0.0 },
  uPlaygroundFlood: { value: 0.0 },
  uLawnWear:        {
    value: (() => {
      const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
      t.needsUpdate = true;
      return t;
    })(),
  },
  uLawnWearBounds:  { value: new THREE.Vector4(0, 0, 0, 0) },
};

export function syncCampus3to2Uniforms({
  styleMix,
  sunPos,
  sunColor,
  timePreset,
  time,
  focusDist,
  snowAmount,
  playgroundFlood,
} = {}) {
  if (typeof styleMix === 'number') CAMPUS_3TO2_UNIFORMS.uStyleMix.value = styleMix;
  if (typeof time === 'number') CAMPUS_3TO2_UNIFORMS.uTime.value = time;
  if (typeof focusDist === 'number' && Number.isFinite(focusDist)) {
    CAMPUS_3TO2_UNIFORMS.uCamFocusDist.value = focusDist;
  }
  if (typeof snowAmount === 'number' && Number.isFinite(snowAmount)) {
    CAMPUS_3TO2_UNIFORMS.uSnowAmount.value = THREE.MathUtils.clamp(snowAmount, 0, 1);
  }
  if (typeof playgroundFlood === 'number' && Number.isFinite(playgroundFlood)) {
    CAMPUS_3TO2_UNIFORMS.uPlaygroundFlood.value = THREE.MathUtils.clamp(playgroundFlood, 0, 1.5);
  }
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
