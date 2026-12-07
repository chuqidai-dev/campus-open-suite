import * as THREE from '../../../../vendor/three/build/three.module.js';

/**
 * 《航迹协议 · BUAA VALOR》纯第一人称 FPS 控制器
 * - PC：PointerLock 鼠键直控 + 瓦罗兰特急停移动模型（高起停阻尼、Shift 静步、Ctrl 下蹲降眼高、Space 跳跃攀箱）
 * - 移动端：兼容虚拟摇杆 + 右半屏划屏瞄准 + 触控动作接口
 * - 复用校园 getGroundHeight + 战区静态/掩体/屏障碰撞体系
 */

const EYE_STAND = 1.54;
const EYE_CROUCH = 0.88;
const PLAYER_RADIUS = 0.38;
const BASE_RUN_SPEED = 5.75;
const WALK_SPEED = 3.15;
const CROUCH_SPEED = 2.65;
const JUMP_SPEED = 6.55;
const GRAVITY = 18.6;

export class ShooterFPSController {
  constructor(domElement, world) {
    this.domElement = domElement;
    this.world = world;

    // 第一人称武器使用独立前景清深场景渲染，世界相机 near=0.14 既倍增深度精度防远景闪烁，far=225 精准覆盖公寓战区全长(211m)及周边天际线
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / Math.max(1, window.innerHeight), 0.14, 225);
    this.camera.rotation.order = 'YXZ';

    this.position = new THREE.Vector3(-22, 0.08, -179); // 脚底世界坐标
    this.velocity = new THREE.Vector3();
    this.yaw = 0;       // 0 表示面朝 -Z（正北）
    this.pitch = 0;     // 俯仰角 [-1.42, +1.42]
    this.eyeHeight = EYE_STAND;
    this.grounded = true;
    this.crouching = false;
    this.walking = false;

    // 技能动力学状态
    this.dashVel = new THREE.Vector3();
    this.dashTime = 0;
    this.concussTime = 0;
    this.slowFactor = 1.0;
    this.stimBoost = false;
    this.jumpPadCd = 0;
    this.onJumpPad = null;

    // 视角冲击/后坐力叠加（与手动鼠标解耦，停火可平滑回正）
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
    this.deathFallActive = false;
    this.deathFallElapsed = 0;
    this.deathRollSign = 1;
    this.deathCamRoll = 0;
    this.deathPitchBoost = 0;
    this.targetFov = 75;
    this.sensitivity = 0.0021;

    // 输入状态
    this.keys = new Set();
    this.touchMove = { x: 0, z: 0 };
    this.touchCrouch = false;
    this.keyToggleCrouch = false;
    this.pointerLocked = false;
    this.pointerLockFailed = false;
    this.pointerLockErrorReason = '';
    this.onPointerLockChange = null;
    this.onPointerLockError = null;
    this.enabled = false;
    this.allowLook = true;
    this.frozen = false; // 回合结束或死亡冻结
    this._attached = false;
    this._lockVerifyTimer = 0;
    this._draggingFallback = false;
    this._dragPointerId = null;
    this._lastDragX = 0;
    this._lastDragY = 0;
    this.dragSensitivityMul = 2.0;

    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyZ' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
        this.keyToggleCrouch = !this.keyToggleCrouch;
      }
      if ((e.code === 'ControlLeft' || e.code === 'ControlRight') && this.pointerLocked) {
        e.preventDefault();
      }
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    this._onBlur = () => {
      this.keys.clear();
      this.stopDragLook();
    };
    this._onPointerLockChange = () => {
      this._clearLockVerifyTimer();
      this.pointerLocked = document.pointerLockElement === this.domElement;
      if (this.pointerLocked) {
        this.pointerLockFailed = false;
        this.pointerLockErrorReason = '';
        this.stopDragLook();
      }
      if (this.onPointerLockChange) this.onPointerLockChange(this.pointerLocked);
    };
    this._onPointerLockError = () => {
      this._markPointerLockFailed('pointerlockerror');
    };
    this._onPointerMove = (e) => {
      if (!this.enabled || !this.allowLook || this.pointerLocked || !this._draggingFallback) return;
      if (this._dragPointerId != null && e.pointerId !== this._dragPointerId) return;
      if (e.pointerType === 'mouse' && typeof e.buttons === 'number' && e.buttons === 0) {
        this.stopDragLook(e.pointerId);
        return;
      }
      const dx = e.clientX - this._lastDragX;
      const dy = e.clientY - this._lastDragY;
      this._lastDragX = e.clientX;
      this._lastDragY = e.clientY;
      if (dx || dy) this._applyDragDelta(dx, dy);
    };
    this._onPointerUpOrCancel = (e) => {
      this.stopDragLook(e.pointerId);
    };
    this._onMouseMove = (e) => {
      if (!this.enabled || !this.allowLook) return;
      if (this.pointerLocked) {
        const fovMul = this.camera.fov / 75;
        this.yaw -= e.movementX * this.sensitivity * fovMul;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch - e.movementY * this.sensitivity * fovMul,
          -1.42,
          1.42
        );
      } else if (this._draggingFallback && this._dragPointerId == null) {
        if (typeof e.buttons === 'number' && e.buttons === 0) {
          this.stopDragLook();
          return;
        }
        const dx = e.clientX - this._lastDragX;
        const dy = e.clientY - this._lastDragY;
        this._lastDragX = e.clientX;
        this._lastDragY = e.clientY;
        if (dx || dy) this._applyDragDelta(dx, dy);
      }
    };
  }

  _applyDragDelta(dx, dy) {
    if (!this.enabled || !this.allowLook || this.pointerLocked) return;
    const fovMul = this.camera.fov / 75;
    const sens = this.sensitivity * this.dragSensitivityMul * fovMul;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.42, 1.42);
  }

  startDragLook(clientX, clientY, pointerId = null) {
    if (!this.enabled || !this.allowLook || this.pointerLocked) return false;
    this._draggingFallback = true;
    this._dragPointerId = pointerId ?? null;
    this._lastDragX = clientX;
    this._lastDragY = clientY;
    return true;
  }

  stopDragLook(pointerId = null) {
    if (pointerId != null && this._dragPointerId != null && pointerId !== this._dragPointerId) return false;
    this._draggingFallback = false;
    this._dragPointerId = null;
    return true;
  }

  _clearLockVerifyTimer() {
    if (this._lockVerifyTimer) {
      clearTimeout(this._lockVerifyTimer);
      this._lockVerifyTimer = 0;
    }
  }

  _markPointerLockFailed(reason = 'failed') {
    this._clearLockVerifyTimer();
    this.pointerLocked = document.pointerLockElement === this.domElement;
    if (!this.pointerLocked) {
      this.pointerLockFailed = true;
      this.pointerLockErrorReason = String(reason || 'failed');
      this.onPointerLockError?.(this.pointerLockErrorReason);
    }
  }

  _scheduleLockVerify() {
    this._clearLockVerifyTimer();
    this._lockVerifyTimer = setTimeout(() => {
      this._lockVerifyTimer = 0;
      if (!this.enabled || !this.allowLook) return;
      if (document.pointerLockElement !== this.domElement) {
        this._markPointerLockFailed('silent');
      }
    }, 220);
  }

  attach() {
    if (this._attached) return;
    this._attached = true;
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', this._onPointerLockError);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUpOrCancel);
    window.addEventListener('pointercancel', this._onPointerUpOrCancel);
    window.addEventListener('mousemove', this._onMouseMove);
  }

  detach() {
    this._attached = false;
    this.enabled = false;
    this.touchCrouch = false;
    this.keyToggleCrouch = false;
    this.keys.clear();
    this._clearLockVerifyTimer();
    this.stopDragLook();
    this.pointerLockFailed = false;
    this.pointerLockErrorReason = '';
    this.exitPointerLock();
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    document.removeEventListener('pointerlockerror', this._onPointerLockError);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUpOrCancel);
    window.removeEventListener('pointercancel', this._onPointerUpOrCancel);
    window.removeEventListener('mousemove', this._onMouseMove);
  }

  requestPointerLock(opts = {}) {
    const fromUserGesture = Boolean(typeof opts === 'boolean' ? opts : opts?.fromUserGesture);
    if (!this.domElement || typeof this.domElement.requestPointerLock !== 'function') {
      this._markPointerLockFailed('unsupported');
      return false;
    }
    if (document.pointerLockElement === this.domElement) {
      this._clearLockVerifyTimer();
      this.pointerLocked = true;
      this.pointerLockFailed = false;
      this.pointerLockErrorReason = '';
      return true;
    }
    try {
      const ret = this.domElement.requestPointerLock();
      if (fromUserGesture) {
        this._scheduleLockVerify();
      }
      if (ret && typeof ret.then === 'function') {
        Promise.resolve(ret).then(() => {
          if (!this.enabled) return;
          const wasLocked = this.pointerLocked;
          this.pointerLocked = document.pointerLockElement === this.domElement;
          if (this.pointerLocked) {
            this._clearLockVerifyTimer();
            this.pointerLockFailed = false;
            this.pointerLockErrorReason = '';
            this.stopDragLook();
            if (!wasLocked) this.onPointerLockChange?.(true);
          } else if (fromUserGesture && !this._lockVerifyTimer && !this.pointerLockFailed) {
            this._scheduleLockVerify();
          }
        }).catch((err) => {
          if (!this.enabled) return;
          const name = err?.name || 'rejected';
          if (fromUserGesture || name === 'SecurityError' || name === 'NotSupportedError') {
            this._markPointerLockFailed(name);
          }
        });
      }
      return true;
    } catch (err) {
      this._markPointerLockFailed(err?.name || 'exception');
      return false;
    }
  }

  exitPointerLock() {
    this._clearLockVerifyTimer();
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {}
  }

  setTouchMove(nx, nz) {
    this.touchMove.x = THREE.MathUtils.clamp(nx, -1, 1);
    this.touchMove.z = THREE.MathUtils.clamp(nz, -1, 1);
  }

  toggleTouchCrouch() {
    this.touchCrouch = !this.touchCrouch;
    return this.touchCrouch;
  }

  setTouchCrouch(v) {
    this.touchCrouch = !!v;
  }

  clearInputState() {
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.z = 0;
    this.stopDragLook();
  }

  addTouchLook(dx, dy) {
    if (!this.enabled || !this.allowLook) return;
    const fovMul = this.camera.fov / 75;
    this.yaw -= dx * 0.0046 * fovMul;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042 * fovMul, -1.42, 1.42);
  }

  triggerJump() {
    if (this.grounded && !this.frozen) {
      this.velocity.y = JUMP_SPEED;
      this.grounded = false;
    }
  }

  spawnAt(x, z, yaw = 0) {
    const gy = this.world ? this.world.getGroundHeight(x, z, 0.5) : 0.08;
    this.position.set(x, gy, z);
    this.velocity.set(0, 0, 0);
    this.dashVel.set(0, 0, 0);
    this.dashTime = 0;
    this.concussTime = 0;
    this.yaw = yaw;
    this.pitch = 0;
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
    this.deathFallActive = false;
    this.deathFallElapsed = 0;
    this.deathCamRoll = 0;
    this.deathPitchBoost = 0;
    this.eyeHeight = EYE_STAND;
    this.grounded = true;
    this.crouching = false;
    this.touchCrouch = false;
    this.keyToggleCrouch = false;
    this._syncCamera();
  }

  /**
   * 玩家被击杀时触发第一人称倒地跌落镜头（眼高降至地面 0.28m + 侧倾滚转 + 仰望天空）
   */
  triggerDeathFall(attackerPos = null) {
    this.deathFallActive = true;
    this.deathFallElapsed = 0;
    let sign = Math.random() < 0.5 ? -1 : 1;
    if (attackerPos) {
      const dx = attackerPos.x - this.position.x;
      const dz = attackerPos.z - this.position.z;
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      sign = (dx * rightX + dz * rightZ) >= 0 ? -1 : 1;
    }
    this.deathRollSign = sign;
  }

  applyDash(speed = 19.5, duration = 0.24) {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let inZ = 0, inX = 0;
    if (this.keys.has('KeyW')) inZ += 1;
    if (this.keys.has('KeyS')) inZ -= 1;
    if (this.keys.has('KeyD')) inX += 1;
    if (this.keys.has('KeyA')) inX -= 1;
    if (Math.abs(this.touchMove.x) > 0.1 || Math.abs(this.touchMove.z) > 0.1) {
      inX = this.touchMove.x;
      inZ = -this.touchMove.z;
    }
    const dir = new THREE.Vector3();
    if (Math.abs(inX) < 0.05 && Math.abs(inZ) < 0.05) {
      dir.copy(forward);
    } else {
      dir.addScaledVector(forward, inZ).addScaledVector(right, inX).normalize();
    }
    this.dashVel.copy(dir).multiplyScalar(speed);
    this.dashTime = duration;
  }

  applyUpdraft(vy = 10.6) {
    this.velocity.y = vy;
    this.grounded = false;
  }

  applyRecoilKick(pitchRad, yawRad) {
    this.recoilPitchOffset = Math.min(0.28, this.recoilPitchOffset + pitchRad);
    this.recoilYawOffset = THREE.MathUtils.clamp(this.recoilYawOffset + yawRad, -0.16, 0.16);
  }

  setTargetFov(fov) {
    this.targetFov = fov;
  }

  resize(w, h) {
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  getEyePosition(out = new THREE.Vector3()) {
    return out.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);
  }

  getForwardDirection(out = new THREE.Vector3()) {
    this.camera.getWorldDirection(out);
    return out;
  }

  getHorizontalSpeed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  update(dt, weaponSpeedMul = 1.0, recoilRecoverRate = 6.5) {
    // 1. FOV 平滑插值（开镜/狙击镜丝滑缩放）
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * (1 - Math.exp(-16 * dt));
      this.camera.updateProjectionMatrix();
    }

    // 2. 后坐力视角偏移快速回正
    const recDecay = Math.exp(-recoilRecoverRate * dt);
    this.recoilPitchOffset *= recDecay;
    this.recoilYawOffset *= recDecay;
    if (Math.abs(this.recoilPitchOffset) < 0.0002) this.recoilPitchOffset = 0;
    if (Math.abs(this.recoilYawOffset) < 0.0002) this.recoilYawOffset = 0;

    if (this.concussTime > 0) this.concussTime = Math.max(0, this.concussTime - dt);
    if (this.jumpPadCd > 0) this.jumpPadCd = Math.max(0, this.jumpPadCd - dt);

    // 检测光子跃迁跳板：脚踩即弹射上高台
    if (!this.frozen && this.enabled && this.world && this.jumpPadCd <= 0) {
      const jp = this.world.checkJumpPad(this.position.x, this.position.y, this.position.z);
      if (jp) {
        this.jumpPadCd = 0.85;
        this.velocity.set(jp.vx, jp.vy, jp.vz);
        this.grounded = false;
        if (this.onJumpPad) this.onJumpPad(jp);
      }
    }

    // 3. 移动与急停解算（支持按住 Ctrl 下蹲、按 Z 一键切换蹲/站避免浏览器 Ctrl+W 误关页、移动端触控蹲）
    if (!this.frozen && this.enabled) {
      this.crouching = this.touchCrouch || this.keyToggleCrouch || this.keys.has('ControlLeft') || this.keys.has('ControlRight');
      this.walking = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      const targetEye = this.crouching ? EYE_CROUCH : EYE_STAND;
      this.eyeHeight += (targetEye - this.eyeHeight) * (1 - Math.exp(-16 * dt));

      const inSlow = this.world ? this.world.isInsideSlowZone(this.position.x, this.position.z) : false;
      const slowMul = (inSlow ? 0.52 : 1.0) * (this.concussTime > 0 ? 0.65 : 1.0) * (this.stimBoost ? 1.14 : 1.0);

      let maxSpeed = BASE_RUN_SPEED * weaponSpeedMul;
      if (this.crouching) maxSpeed = CROUCH_SPEED * weaponSpeedMul;
      else if (this.walking) maxSpeed = WALK_SPEED * weaponSpeedMul;
      maxSpeed *= slowMul;

      let inZ = 0, inX = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
      if (Math.abs(this.touchMove.x) > 0.08 || Math.abs(this.touchMove.z) > 0.08) {
        inX = this.touchMove.x;
        inZ = -this.touchMove.z;
      }

      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      let wishX = fwdX * inZ + rightX * inX;
      let wishZ = fwdZ * inZ + rightZ * inX;
      const wishLen = Math.hypot(wishX, wishZ);
      if (wishLen > 1e-4) {
        const clamped = Math.min(1, wishLen);
        wishX = (wishX / wishLen) * maxSpeed * clamped;
        wishZ = (wishZ / wishLen) * maxSpeed * clamped;
      } else {
        wishX = 0;
        wishZ = 0;
      }

      if (this.dashTime > 0) {
        this.dashTime = Math.max(0, this.dashTime - dt);
        this.velocity.x = this.dashVel.x;
        this.velocity.z = this.dashVel.z;
      } else {
        // 瓦罗兰特极利落急停：起停响应快，反方向急停 80ms 内精准停步
        const rate = this.grounded ? (wishLen > 0.05 ? 26.0 : 34.0) : 5.5;
        const alpha = 1 - Math.exp(-rate * dt);
        this.velocity.x += (wishX - this.velocity.x) * alpha;
        this.velocity.z += (wishZ - this.velocity.z) * alpha;
        if (wishLen < 0.05 && Math.hypot(this.velocity.x, this.velocity.z) < 0.14) {
          this.velocity.x = 0;
          this.velocity.z = 0;
        }
      }

      // 跳跃（起跳自动解除 Z 切换蹲伏）
      if (this.keys.has('Space') && this.grounded) {
        this.keyToggleCrouch = false;
        this.crouching = false;
        this.velocity.y = JUMP_SPEED;
        this.grounded = false;
      }
    } else {
      this.velocity.x *= Math.exp(-18 * dt);
      this.velocity.z *= Math.exp(-18 * dt);
      if (this.deathFallActive) {
        this.deathFallElapsed += dt;
        const p = Math.min(1, this.deathFallElapsed / 0.42);
        const ease = 1 - Math.pow(1 - p, 2);
        const thudP = Math.max(0, Math.min(1, (this.deathFallElapsed - 0.36) / 0.16));
        const bounce = Math.sin(thudP * Math.PI) * 0.05;
        const targetEye = 0.28 + bounce;
        this.eyeHeight += (targetEye - this.eyeHeight) * (1 - Math.exp(-14 * dt));
        this.deathCamRoll = this.deathRollSign * 0.52 * ease;
        this.deathPitchBoost = 0.26 * ease;
      }
    }

    // 4. 水平分轴滑动碰撞
    const nx = this.position.x + this.velocity.x * dt;
    if (!this.world || !this.world.isPositionBlocked(nx, this.position.z, PLAYER_RADIUS, this.position.y, this.crouching)) {
      this.position.x = nx;
    } else {
      this.velocity.x = 0;
    }
    const nz = this.position.z + this.velocity.z * dt;
    if (!this.world || !this.world.isPositionBlocked(this.position.x, nz, PLAYER_RADIUS, this.position.y, this.crouching)) {
      this.position.z = nz;
    } else {
      this.velocity.z = 0;
    }

    // 5. 垂直重力与地面/斜坡/二层平台平滑贴合（下坡防弹跳吸附）
    const wasGrounded = this.grounded;
    this.velocity.y -= GRAVITY * dt;
    this.position.y += this.velocity.y * dt;
    const groundY = this.world ? this.world.getGroundHeight(this.position.x, this.position.z, this.position.y + 0.35) : 0.08;
    if (this.position.y <= groundY || (wasGrounded && this.velocity.y <= 0 && this.position.y - groundY <= 0.42)) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (this.position.y > groundY + 0.14) {
      this.grounded = false;
    }

    this._syncCamera();
  }

  _syncCamera() {
    this.camera.position.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);
    const totalPitch = THREE.MathUtils.clamp(this.pitch + this.recoilPitchOffset + (this.deathPitchBoost || 0), -1.46, 1.46);
    const totalYaw = this.yaw + this.recoilYawOffset;
    this.camera.rotation.set(totalPitch, totalYaw, this.deathCamRoll || 0, 'YXZ');
    this.camera.updateMatrixWorld();
  }
}
