import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 北航校园 · 极致画质（HD-2D）动态氛围特效系统
 * 仅在「极致」画质开启并渲染（普通 / 优质零开销）：
 * 1. 柔和斜射丁达尔体积光柱（6 道轻柔渐变光束）：沿太阳方向斜洒校园上空，随昼夜自动变色；
 * 2. 夜间萤火虫（Points 1 DrawCall）：仅在「球场夜景」点亮，白天与黄昏完全隐藏、保持干净通透画面。
*/

export class CampusHD2DEffects {
  constructor(scene) {
    this.scene = scene;
    this.enabled = false;
    this.timePreset = 'day';

    this.group = new THREE.Group();
    this.group.name = 'Campus_HD2D_Atmosphere';
    this.group.visible = false;
    this.group.userData.noPixelShade = true;
    this.group.userData.noBuildingFade = true;
    scene.add(this.group);

    this._sunDir = new THREE.Vector3(0.55, 0.72, 0.42).normalize();

    this._initFireflies();
    this._initSunbeams();
  }

  _initFireflies() {
    this._moteCount = 160;
    this._moteSpan = 64.0;
    this._moteH = 14.0;
    const pos = new Float32Array(this._moteCount * 3);
    const seedAttr = new Float32Array(this._moteCount * 3);

    let s = 20261128;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < this._moteCount; i++) {
      pos[i * 3 + 0] = (rand() - 0.5) * this._moteSpan;
      pos[i * 3 + 1] = 0.8 + rand() * this._moteH;
      pos[i * 3 + 2] = (rand() - 0.5) * this._moteSpan;
      seedAttr[i * 3 + 0] = rand() * Math.PI * 2;
      seedAttr[i * 3 + 1] = 0.55 + rand() * 1.15;
      seedAttr[i * 3 + 2] = 0.7 + rand() * 1.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedAttr, 3));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uSpan: { value: this._moteSpan },
        uMaxH: { value: this._moteH },
        uColorA: { value: new THREE.Color(0xb8ff78) },
        uColorB: { value: new THREE.Color(0xffe67a) },
        uOpacity: { value: 0.92 },
        uPixelScale: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform vec3 uCenter;
        uniform float uSpan;
        uniform float uMaxH;
        uniform float uPixelScale;
        varying float vPulse;
        varying float vTint;
        void main() {
          float t = uTime * aSeed.y + aSeed.x;
          vec3 rel = position;
          rel.x += sin(t * 0.55) * 1.8 + uTime * 0.35;
          rel.z += cos(t * 0.48) * 1.8 + uTime * 0.20;
          rel.y += sin(t * 0.85) * 0.85;
          float halfS = uSpan * 0.5;
          vec3 wp;
          wp.x = uCenter.x + mod(rel.x - uCenter.x + halfS, uSpan) - halfS;
          wp.z = uCenter.z + mod(rel.z - uCenter.z + halfS, uSpan) - halfS;
          wp.y = 0.6 + mod(rel.y, uMaxH);
          vec4 mv = modelViewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = max(12.0, -mv.z);
          float isOrtho = projectionMatrix[3][3] > 0.5 ? 1.0 : 0.0;
          float sz = isOrtho > 0.5 ? (4.8 * aSeed.z) : (240.0 * aSeed.z / dist);
          gl_PointSize = clamp(sz * uPixelScale, 2.2, 12.0);
          vPulse = 0.35 + 0.65 * sin(t * 1.85);
          vTint = fract(aSeed.x * 1.37);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uOpacity;
        varying float vPulse;
        varying float vTint;
        void main() {
          vec2 d = gl_PointCoord - vec2(0.5);
          float r = length(d) * 2.0;
          if (r > 1.0) discard;
          float core = exp(-r * r * 3.8);
          float haloBase = max(0.0, 1.0 - r);
          float halo = (haloBase > 1e-4 ? pow(haloBase, 2.4) : 0.0) * 0.45;
          vec3 col = mix(uColorA, uColorB, vTint);
          gl_FragColor = vec4(col * (1.10 * core + halo), (core * 0.85 + halo) * vPulse * uOpacity);
        }
      `,
    });
    mat.userData.noPixelShade = true;
    this._moteMat = mat;

    const pts = new THREE.Points(geo, mat);
    pts.name = 'HD2D_NightFireflies';
    pts.visible = false;
    pts.frustumCulled = false;
    pts.userData.noPixelShade = true;
    pts.userData.noBuildingFade = true;
    this._motePts = pts;
    this.group.add(pts);
  }

  _initSunbeams() {
    this._beamGroup = new THREE.Group();
    this._beamGroup.name = 'HD2D_Sunbeams';
    this._beamGroup.userData.noPixelShade = true;
    this._beamGroup.userData.noBuildingFade = true;

    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xfff0c4) },
        uOpacity: { value: 0.08 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float xEdge = max(0.0, sin(vUv.x * 3.14159265));
          xEdge = xEdge > 1e-4 ? pow(xEdge, 1.85) : 0.0;
          float yFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.16, vUv.y);
          float shimmer = 0.84 + 0.16 * sin(vUv.x * 9.0 + uTime * 0.45);
          float a = xEdge * yFade * shimmer * uOpacity;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });
    beamMat.userData.noPixelShade = true;
    this._beamMat = beamMat;

    const offsets = [
      [-18, -12, 11.5, 44, 0.0],
      [ -4, -18, 13.0, 48, 0.5],
      [ 14, -10, 10.5, 42, 1.1],
      [-14,  12, 12.0, 46, 1.7],
      [  6,  14, 13.5, 48, 2.3],
      [ 22,   4, 10.0, 42, 2.9],
    ];
    this._beams = [];
    for (const [ox, oz, w, h, ph] of offsets) {
      const geo = new THREE.PlaneGeometry(w, h);
      const mesh = new THREE.Mesh(geo, beamMat);
      mesh.frustumCulled = false;
      mesh.userData.noPixelShade = true;
      mesh.userData.noBuildingFade = true;
      const cross = new THREE.Mesh(geo, beamMat);
      cross.rotation.y = Math.PI * 0.5;
      cross.frustumCulled = false;
      cross.userData.noPixelShade = true;
      cross.userData.noBuildingFade = true;
      const pivot = new THREE.Group();
      pivot.add(mesh, cross);
      pivot.userData._ox = ox;
      pivot.userData._oz = oz;
      pivot.userData._ph = ph;
      this._beamGroup.add(pivot);
      this._beams.push(pivot);
    }
    this.group.add(this._beamGroup);
  }

  setEnabled(on) {
    this.enabled = !!on;
    this.group.visible = this.enabled;
  }

  setTimePreset(preset) {
    this.timePreset = preset || 'day';
    const isNight = this.timePreset === 'night';
    if (this._motePts) this._motePts.visible = isNight;
    // 夜晚完全隐藏 12 张大屏叠加体积光束平面（省去极致夜景大量全屏透明混合过绘开销！）
    if (this._beamGroup) this._beamGroup.visible = !isNight;
    if (this.timePreset === 'sunset') {
      this._beamMat.uniforms.uColor.value.setHex(0xffb86c);
      this._beamMat.uniforms.uOpacity.value = 0.095;
    } else if (isNight) {
      this._moteMat.uniforms.uColorA.value.setHex(0xb8ff78);
      this._moteMat.uniforms.uColorB.value.setHex(0xffe67a);
      this._moteMat.uniforms.uOpacity.value = 0.92;
    } else {
      this._beamMat.uniforms.uColor.value.setHex(0xfff1c8);
      this._beamMat.uniforms.uOpacity.value = 0.072;
    }
  }

  update(dt, elapsed, targetPos, sunOffset, dpr = 1.0) {
    if (!this.enabled) return;

    const cx = targetPos.x;
    const cz = targetPos.z;

    if (this._motePts && this._motePts.visible) {
      this._moteMat.uniforms.uTime.value = elapsed;
      this._moteMat.uniforms.uCenter.value.set(cx, 0, cz);
      this._moteMat.uniforms.uPixelScale.value = Math.min(2.0, Math.max(0.85, dpr));
    }

    if (!this._beamGroup || !this._beamGroup.visible) return;
    this._beamMat.uniforms.uTime.value = elapsed;
    this._sunDir.copy(sunOffset).normalize();
    _beamQuat.setFromUnitVectors(_UP, this._sunDir);
    for (let i = 0; i < this._beams.length; i++) {
      const p = this._beams[i];
      const drift = Math.sin(elapsed * 0.22 + p.userData._ph) * 2.5;
      p.position.set(
        cx + p.userData._ox + drift,
        15.0,
        cz + p.userData._oz + drift * 0.5
      );
      p.quaternion.copy(_beamQuat);
    }
  }

  dispose() {
    this._motePts?.geometry?.dispose();
    this._moteMat?.dispose();
    this._beamMat?.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

const _UP = new THREE.Vector3(0, 1, 0);
const _beamQuat = new THREE.Quaternion();
