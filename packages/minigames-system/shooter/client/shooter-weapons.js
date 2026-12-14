import * as THREE from '../../../../vendor/three/build/three.module.js';
import { DRINK_CATALOG } from './shooter-config.js';

/**
 * 《猫鼠北航》第一人称前景道具展示器（彻底无枪化，猫鼠空手追逐，仅在持有/饮用属性饮料时显示对应易拉罐）
 * - 切到第三人称时自动隐藏第一人称前景。
 */

export class ShooterWeaponSystem {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / Math.max(1, window.innerHeight), 0.04, 10);
    this.scene.add(new THREE.AmbientLight(0xd8eeff, 0.95));
    const dir = new THREE.DirectionalLight(0xfff4df, 1.05);
    dir.position.set(1.5, 2.4, 1.8);
    this.scene.add(dir);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.role = 'mouse';
    this.pocketDrinkId = null;
    this.swingTime = 0;
    this.drinkAnimTime = 0;
    this._bobPhase = 0;
    this.visible = true;

    this._buildModels();
  }

  _buildModels() {
    // 随身手持属性易拉罐（揣饮料或按 E 畅饮时显示对应颜色罐身；猫鼠平时均空手）
    this.drinkProp = new THREE.Group();
    this._canMat = new THREE.MeshStandardMaterial({ color: 0x3696e4, emissive: 0x104372, emissiveIntensity: 0.4, roughness: 0.32, metalness: 0.16 });
    const matSilver = new THREE.MeshStandardMaterial({ color: 0xeef5fb, roughness: 0.25, metalness: 0.55 });
    const matStripe = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.18, 14), this._canMat);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.056, 0.018, 14), matSilver);
    top.position.y = 0.098;
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.014, 14), matSilver);
    bot.position.y = -0.096;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.032, 14), matStripe);
    band.position.y = 0.015;

    this.drinkProp.add(body, top, bot, band);
    this.drinkProp.position.set(0.28, -0.24, -0.44);
    this.drinkProp.rotation.set(0.14, -0.35, 0.12);
    this.root.add(this.drinkProp);
  }

  setRoleAndDrink(role, pocketDrinkId) {
    this.role = role === 'cat' ? 'cat' : 'mouse';
    this.pocketDrinkId = pocketDrinkId || null;
    if (this.pocketDrinkId && DRINK_CATALOG[this.pocketDrinkId]) {
      const dk = DRINK_CATALOG[this.pocketDrinkId];
      this._canMat.color.setHex(dk.meshHex);
      this._canMat.emissive.setHex(dk.emissiveHex);
    }
  }

  triggerPounceSwing() {
    this.swingTime = 0.34;
  }

  triggerDrinkSip(drinkId) {
    if (drinkId && DRINK_CATALOG[drinkId]) {
      const dk = DRINK_CATALOG[drinkId];
      this._canMat.color.setHex(dk.meshHex);
      this._canMat.emissive.setHex(dk.emissiveHex);
    }
    this.drinkAnimTime = 0.48;
  }

  resize(w, h) {
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  update(dt, fpsCtrl) {
    if (this.swingTime > 0) this.swingTime = Math.max(0, this.swingTime - dt);
    if (this.drinkAnimTime > 0) this.drinkAnimTime = Math.max(0, this.drinkAnimTime - dt);

    const spd = fpsCtrl ? fpsCtrl.getHorizontalSpeed() : 0;
    if (spd > 0.3 && fpsCtrl?.grounded) {
      this._bobPhase += dt * (6.2 + spd * 0.72);
    } else {
      this._bobPhase += dt * 1.8;
    }
    const bobX = Math.cos(this._bobPhase) * (spd > 0.3 ? 0.015 : 0.004);
    const bobY = Math.abs(Math.sin(this._bobPhase)) * (spd > 0.3 ? 0.018 : 0.004);

    const isDrinking = this.drinkAnimTime > 0;
    this.drinkProp.visible = isDrinking || !!this.pocketDrinkId;

    if (this.drinkProp.visible) {
      if (isDrinking) {
        const p = Math.sin((this.drinkAnimTime / 0.48) * Math.PI);
        this.drinkProp.position.set(0.24 - p * 0.18, -0.22 + p * 0.18, -0.44 + p * 0.12);
        this.drinkProp.rotation.set(0.14 + p * 0.85, -0.35 + p * 0.3, 0.12 + p * 0.55);
      } else {
        this.drinkProp.position.set(0.28 + bobX, -0.24 - bobY, -0.44);
        this.drinkProp.rotation.set(0.14, -0.35 + Math.sin(this._bobPhase * 0.5) * 0.08, 0.12);
      }
    }
  }

  renderViewModel(renderer) {
    if (!this.visible) return;
    if (!this.drinkProp.visible) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = prevAutoClear;
  }

  // 兼容旧接口空方法
  resetLoadout() {}
  setAds() {}
  getActiveWeapon() { return { id: 'net', moveSpeedMul: 1.0, recoilRecover: 8.0 }; }
  getActiveWeaponId() { return 'net'; }
}

// 兼容导出（保留防旧引用报错）
export function raycastActors() { return null; }
