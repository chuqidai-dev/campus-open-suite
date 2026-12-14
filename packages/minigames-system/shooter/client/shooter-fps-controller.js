import * as THREE from '../../../../vendor/three/build/three.module.js';

/**
 * 《猫鼠北航 · BUAA CAT & MOUSE》双视角丝滑控制器（第一人称 FPS ↔ 越肩第三人称 TPS 自由切换）
 * - 双方玩家随时按 V 键（或手机触控按钮）在「沉浸第一人称」与「越肩第三人称」间 0ms 无缝切换
 * - 第三人称内置防穿墙射线回拉（world.raycastStatic），绝不穿进宿舍楼、汽车或灌木内部
 * - 动态支持：角色基础速度、闪电水加速、迷你奶茶缩身眼高、维C弹跳汁高跳上车顶、金光护盾击退与泡泡禁闭观望
 */

const EYE_STAND = 1.54;
const EYE_CROUCH = 0.88;
const PLAYER_RADIUS = 0.38;
const GRAVITY = 18.6;
const TPS_DESIRED_DIST = 3.15;
const TPS_SHOULDER_RIGHT = 0.36;
const TPS_UP_OFFSET = 0.30;

export class ShooterFPSController {
  constructor(domElement, world) {
    this.domElement = domElement;
    this.world = world;

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / Math.max(1, window.innerHeight), 0.14, 235);
    this.camera.rotation.order = 'YXZ';

    this.position = new THREE.Vector3(-22, 0.08, -179);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.eyeHeight = EYE_STAND;
    this.eyeScale = 1.0;
    this.grounded = true;
    this.crouching = false;
    this.walking = false;

    // 双视角切换状态：默认越肩第三人称（直接展示猫耳/鼠耳/变身与地形视野），按 V 自由切第一人称
    this.viewMode = 'tps'; // 'tps' | 'fps'
    this._tpsDist = TPS_DESIRED_DIST;
    this._tmpPivot = new THREE.Vector3();
    this._tmpDesired = new THREE.Vector3();
    this._tmpRayDir = new THREE.Vector3();

    // 技能/饮料动力学状态
    this.dashVel = new THREE.Vector3();
    this.dashTime = 0;
    this.knockVel = new THREE.Vector3();
    this.knockTime = 0;
    this.concussTime = 0;
    this.stimBoost = false;
    this.jumpPadCd = 0;
    this.onJumpPad = null;
    this.onJump = null;
    this.onViewModeChange = null;

    // 动态参数（由 match 每帧同步）
    this.baseRunSpeed = 6.05;
    this.baseWalkSpeed = 3.35;
    this.baseCrouchSpeed = 3.15;
    this.baseJumpSpeed = 6.85;
    this.speedMul = 1.0;
    this.jumpMul = 1.0;
    this.immuneSlow = false;
    this.actorTeam = 'mouse';
    this.bubbleLocked = false; // 被泡泡困住或淘汰观战时不可移动，但可 360° 自由转镜头看队友！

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
    this.frozen = false;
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
      const minPitch = this.viewMode === 'tps' ? -0.95 : -1.40;
      const maxPitch = this.viewMode === 'tps' ? 0.85 : 1.40;
      if (this.pointerLocked) {
        const fovMul = this.camera.fov / 75;
        this.yaw -= e.movementX * this.sensitivity * fovMul;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch - e.movementY * this.sensitivity * fovMul,
          minPitch,
          maxPitch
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

  toggleViewMode() {
    this.viewMode = this.viewMode === 'tps' ? 'fps' : 'tps';
    if (this.viewMode === 'tps') {
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.95, 0.85);
    }
    this.onViewModeChange?.(this.viewMode);
    return this.viewMode;
  }

  setViewMode(mode) {
    const next = mode === 'fps' ? 'fps' : 'tps';
    if (this.viewMode !== next) {
      this.viewMode = next;
      if (this.viewMode === 'tps') {
        this.pitch = THREE.MathUtils.clamp(this.pitch, -0.95, 0.85);
      }
      this.onViewModeChange?.(this.viewMode);
    }
    return this.viewMode;
  }

  _applyDragDelta(dx, dy) {
    if (!this.enabled || !this.allowLook || this.pointerLocked) return;
    const minPitch = this.viewMode === 'tps' ? -0.95 : -1.40;
    const maxPitch = this.viewMode === 'tps' ? 0.85 : 1.40;
    const fovMul = this.camera.fov / 75;
    const sens = this.sensitivity * this.dragSensitivityMul * fovMul;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, minPitch, maxPitch);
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
      if (fromUserGesture) this._scheduleLockVerify();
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
    const minPitch = this.viewMode === 'tps' ? -0.95 : -1.40;
    const maxPitch = this.viewMode === 'tps' ? 0.85 : 1.40;
    const fovMul = this.camera.fov / 75;
    this.yaw -= dx * 0.0046 * fovMul;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042 * fovMul, minPitch, maxPitch);
  }

  triggerJump() {
    if (this.grounded && !this.frozen && !this.bubbleLocked) {
      this.keyToggleCrouch = false;
      this.crouching = false;
      this.velocity.y = this.baseJumpSpeed * this.jumpMul;
      this.grounded = false;
      this.onJump?.(this.jumpMul > 1.25);
    }
  }

  spawnAt(x, z, yaw = 0) {
    const gy = this.world ? this.world.getGroundHeight(x, z, 0.5) : 0.08;
    this.position.set(x, gy, z);
    this.velocity.set(0, 0, 0);
    this.dashVel.set(0, 0, 0);
    this.dashTime = 0;
    this.knockVel.set(0, 0, 0);
    this.knockTime = 0;
    this.concussTime = 0;
    this.yaw = yaw;
    this.pitch = this.viewMode === 'tps' ? -0.14 : 0;
    this.eyeHeight = EYE_STAND;
    this.eyeScale = 1.0;
    this.grounded = true;
    this.crouching = false;
    this.touchCrouch = false;
    this.keyToggleCrouch = false;
    this.bubbleLocked = false;
    this._tpsDist = TPS_DESIRED_DIST;
    this._syncCamera(0.016);
  }

  applyDash(speed = 16.0, duration = 0.28, forceForward = false) {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let inZ = 0, inX = 0;
    if (!forceForward) {
      if (this.keys.has('KeyW')) inZ += 1;
      if (this.keys.has('KeyS')) inZ -= 1;
      if (this.keys.has('KeyD')) inX += 1;
      if (this.keys.has('KeyA')) inX -= 1;
      if (Math.abs(this.touchMove.x) > 0.1 || Math.abs(this.touchMove.z) > 0.1) {
        inX = this.touchMove.x;
        inZ = -this.touchMove.z;
      }
    }
    const dir = new THREE.Vector3();
    if (forceForward || (Math.abs(inX) < 0.05 && Math.abs(inZ) < 0.05)) {
      dir.copy(forward);
    } else {
      dir.addScaledVector(forward, inZ).addScaledVector(right, inX).normalize();
    }
    this.dashVel.copy(dir).multiplyScalar(speed);
    this.dashTime = duration;
  }

  applyKnockback(vx, vy, vz, duration = 0.34) {
    this.knockVel.set(vx, 0, vz);
    this.knockTime = duration;
    if (vy > 0) {
      this.velocity.y = Math.max(this.velocity.y, vy);
      this.grounded = false;
    }
  }

  applyUpdraft(vy = 10.6) {
    this.velocity.y = vy;
    this.grounded = false;
  }

  setTargetFov(fov) {
    this.targetFov = fov;
  }

  resize(w, h) {
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  getEyePosition(out = new THREE.Vector3()) {
    return out.set(this.position.x, this.position.y + this.eyeHeight * this.eyeScale, this.position.z);
  }

  getForwardDirection(out = new THREE.Vector3()) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp).normalize();
  }

  getHorizontalSpeed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  update(dt) {
    // 1. FOV 平滑插值（闪电水疾跑 FOV 略微拉宽更有速度感！）
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * (1 - Math.exp(-12 * dt));
      this.camera.updateProjectionMatrix();
    }

    if (this.concussTime > 0) this.concussTime = Math.max(0, this.concussTime - dt);
    if (this.jumpPadCd > 0) this.jumpPadCd = Math.max(0, this.jumpPadCd - dt);

    const canMove = !this.frozen && !this.bubbleLocked && this.enabled;

    if (canMove) {
      this.crouching = this.touchCrouch || this.keyToggleCrouch || this.keys.has('ControlLeft') || this.keys.has('ControlRight');
      this.walking = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      const targetEye = this.crouching ? EYE_CROUCH : EYE_STAND;
      this.eyeHeight += (targetEye - this.eyeHeight) * (1 - Math.exp(-16 * dt));

      const inSlow = (!this.immuneSlow && this.world) ? this.world.isInsideSlowZone(this.position.x, this.position.z, this.actorTeam) : false;
      const slowMul = (inSlow ? 0.50 : 1.0) * (this.concussTime > 0 ? 0.58 : 1.0) * this.speedMul;

      let maxSpeed = this.baseRunSpeed;
      if (this.crouching) maxSpeed = this.baseCrouchSpeed;
      else if (this.walking && !this.catSprintHeld) maxSpeed = this.baseWalkSpeed;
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

      if (this.knockTime > 0) {
        this.knockTime = Math.max(0, this.knockTime - dt);
        this.velocity.x = this.knockVel.x;
        this.velocity.z = this.knockVel.z;
      } else if (this.dashTime > 0) {
        this.dashTime = Math.max(0, this.dashTime - dt);
        this.velocity.x = this.dashVel.x;
        this.velocity.z = this.dashVel.z;
      } else {
        const rate = this.grounded ? (wishLen > 0.05 ? 22.0 : 28.0) : 6.0;
        const alpha = 1 - Math.exp(-rate * dt);
        this.velocity.x += (wishX - this.velocity.x) * alpha;
        this.velocity.z += (wishZ - this.velocity.z) * alpha;
        if (wishLen < 0.05 && Math.hypot(this.velocity.x, this.velocity.z) < 0.14) {
          this.velocity.x = 0;
          this.velocity.z = 0;
        }
      }

      if (this.keys.has('Space') && this.grounded) {
        this.triggerJump();
      }
    } else {
      this.velocity.x *= Math.exp(-16 * dt);
      this.velocity.z *= Math.exp(-16 * dt);
      this.crouching = false;
    }

    // 水平分轴滑动碰撞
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

    // 垂直重力与地面/校巴车顶/灌木顶平滑贴合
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

    this._syncCamera(dt);
  }

  _syncCamera(dt = 0.016) {
    const effEye = Math.max(0.68, this.eyeHeight * this.eyeScale);
    const useTps = this.viewMode === 'tps' || this.bubbleLocked;

    if (!useTps) {
      this.camera.position.set(this.position.x, this.position.y + effEye, this.position.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.updateMatrixWorld();
      return;
    }

    // 越肩第三人称：带射线防穿墙平滑回拉（零穿模、零跳闪）
    const cp = Math.cos(this.pitch);
    const fwdX = -Math.sin(this.yaw) * cp;
    const fwdY = Math.sin(this.pitch);
    const fwdZ = -Math.cos(this.yaw) * cp;
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const shoulderOff = this.bubbleLocked ? 0.0 : TPS_SHOULDER_RIGHT;
    const desiredPull = this.bubbleLocked ? 4.3 : TPS_DESIRED_DIST;

    this._tmpPivot.set(
      this.position.x + rightX * shoulderOff,
      this.position.y + effEye * 0.94 + 0.14,
      this.position.z + rightZ * shoulderOff
    );
    this._tmpDesired.set(
      this._tmpPivot.x - fwdX * desiredPull,
      Math.max(this.position.y + 0.45, this._tmpPivot.y - fwdY * desiredPull + TPS_UP_OFFSET),
      this._tmpPivot.z - fwdZ * desiredPull
    );

    this._tmpRayDir.copy(this._tmpDesired).sub(this._tmpPivot);
    const fullDist = this._tmpRayDir.length();
    let clampedDist = fullDist;
    if (fullDist > 0.05 && this.world) {
      this._tmpRayDir.divideScalar(fullDist);
      const hit = this.world.raycastStatic(this._tmpPivot, this._tmpRayDir, fullDist + 0.2);
      if (hit && hit.dist < fullDist) {
        clampedDist = Math.max(0.55, hit.dist - 0.24);
      }
      // 二次碰撞步进防穿售货机/雨棚/窄门洞
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const d = (clampedDist * i) / steps;
        const cx = this._tmpPivot.x + this._tmpRayDir.x * d;
        const cy = this._tmpPivot.y + this._tmpRayDir.y * d;
        const cz = this._tmpPivot.z + this._tmpRayDir.z * d;
        if (this.world.isPositionBlocked(cx, cz, 0.30, Math.max(0.1, cy - 0.45), false)) {
          clampedDist = Math.max(0.55, d - 0.26);
          break;
        }
      }
    } else if (fullDist > 0.05) {
      this._tmpRayDir.divideScalar(fullDist);
    }

    const lerpRate = clampedDist < this._tpsDist ? 26.0 : 10.0;
    this._tpsDist += (clampedDist - this._tpsDist) * (1 - Math.exp(-lerpRate * Math.max(0.001, dt)));

    this.camera.position.copy(this._tmpPivot).addScaledVector(this._tmpRayDir, this._tpsDist);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.updateMatrixWorld();
  }

  // 兼容旧接口空方法
  triggerDeathFall() {}
  applyRecoilKick() {}
}
