import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 北航学院路校区 · 全校通用不锈钢人脸识别摆闸组件（复刻新北食堂闸机标准款）
 *
 * 标准构件细节（全校共享材质与贴图缓存，零重复显存开销）：
 * 1. 浅灰混凝土防撞底座（1.56 × 0.14 × 0.28）
 * 2. 拉丝不锈钢主机箱（1.48 × 0.88 × 0.24）+ 两侧深炭黑内凹检修槽面（1.12 × 0.60 × 0.25）
 * 3. 进出双端面竖向蓝底白字提示条（「请刷脸刷卡通行」）+ 顶角翠绿通行状态指示灯条
 * 4. 机箱顶部前后双立杆人脸识别终端 + 黑色竖屏刷脸机头
 * 5. 相邻机箱间半透明亚克力对开摆臂门翼 + 双枚北航蓝圆形校徽贴片（零碰撞体，保障全校步行畅通）
*/

let _shared = null;
const _turnstileBanks = [];
let _pruneTick = 0;

const TURNSTILE_MAX_OPEN_ANGLE = 1.46; // ~83.6°：两扇透明门翼向通道两侧齐平摆开，紧贴不锈钢机箱不穿模
const TURNSTILE_TRIGGER_THROUGH = 2.15; // 沿通行方向前后 2.15m 提前感应开门
const TURNSTILE_TRIGGER_Y = 2.8;        // 垂直高差容差（高空起飞不误触地面闸机）
const TURNSTILE_OPEN_SPEED = 4.4;       // ~0.23s 轻快电动摆开
const TURNSTILE_CLOSE_SPEED = 2.4;      // ~0.42s 舒缓回弹关闭
const TURNSTILE_HOLD_SEC = 0.52;        // 人离开感应区后保持 0.52s 再关门，防夹人

function markSharedGeo(geo) {
  if (geo) geo.userData._sharedGeo = true;
  return geo;
}

function getHalfWingGeo(S, halfW) {
  const key = Math.round(halfW * 100);
  let geo = S.halfWingGeos.get(key);
  if (!geo) {
    geo = markSharedGeo(new THREE.BoxGeometry(0.03, 0.54, key / 100));
    S.halfWingGeos.set(key, geo);
  }
  return geo;
}

function isObjectInScene(obj) {
  let cur = obj;
  while (cur) {
    if (cur.isScene) return true;
    cur = cur.parent;
  }
  return false;
}

function bakeBankWorldSpace(bank) {
  if (!bank || !bank.grp || !isObjectInScene(bank.grp)) return false;
  bank.grp.updateWorldMatrix(true, true);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < bank.lanes.length; i++) {
    const lane = bank.lanes[i];
    lane.grp.updateWorldMatrix(true, false);
    const e = lane.grp.matrixWorld.elements;
    const cx = e[12], cy = e[13], cz = e[14];
    let tx = e[0], tz = e[2];
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen; tz /= tLen;
    let lx = e[8], lz = e[10];
    const lLen = Math.hypot(lx, lz) || 1;
    lx /= lLen; lz /= lLen;

    lane.cx = cx;
    lane.cy = cy;
    lane.cz = cz;
    lane.tx = tx;
    lane.tz = tz;
    lane.lx = lx;
    lane.lz = lz;

    const pad = TURNSTILE_TRIGGER_THROUGH + 0.8;
    if (cx - pad < minX) minX = cx - pad;
    if (cx + pad > maxX) maxX = cx + pad;
    if (cz - pad < minZ) minZ = cz - pad;
    if (cz + pad > maxZ) maxZ = cz + pad;
  }
  bank.minX = minX;
  bank.maxX = maxX;
  bank.minZ = minZ;
  bank.maxZ = maxZ;
  bank.worldReady = true;
  return true;
}

function applyLaneWingAngles(lane) {
  const t = lane.openAmt;
  if (t <= 1e-4) {
    if (lane.pivNeg.rotation.y !== 0 || lane.pivPos.rotation.y !== 0) {
      lane.pivNeg.rotation.y = 0;
      lane.pivPos.rotation.y = 0;
      lane.pivNeg.updateMatrixWorld(true);
      lane.pivPos.updateMatrixWorld(true);
    }
    return;
  }
  // 开门用 cubic ease-out（干脆利落到位），关门用 smoothstep（柔和贴合无抖动）
  const eased = lane.opening
    ? (1 - (1 - t) * (1 - t) * (1 - t))
    : (t * t * (3 - 2 * t));
  const ang = eased * TURNSTILE_MAX_OPEN_ANGLE * lane.openDir;
  lane.pivNeg.rotation.y = ang;
  lane.pivPos.rotation.y = -ang;
  lane.pivNeg.updateMatrixWorld(true);
  lane.pivPos.updateMatrixWorld(true);
}

/**
 * 每帧驱动全校所有注册摆闸的靠近自动开门 / 离开自动关门动画（极低开销，带银行级 AABB 预剔除与断链自动回收）
 */
export function updateCampusTurnstiles(dt, { playerPos = null, remoteGroup = null, walkers = null } = {}) {
  const nBanks = _turnstileBanks.length;
  if (!nBanks) return;
  const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);

  // 定期清理切换校区后已卸载的闸机引用，杜绝内存泄漏
  _pruneTick++;
  if (_pruneTick >= 90) {
    _pruneTick = 0;
    for (let i = _turnstileBanks.length - 1; i >= 0; i--) {
      if (!isObjectInScene(_turnstileBanks[i].grp)) {
        _turnstileBanks.splice(i, 1);
      }
    }
    if (!_turnstileBanks.length) return;
  }

  const remoteChildren = remoteGroup && remoteGroup.visible ? remoteGroup.children : null;
  const nRemotes = remoteChildren ? remoteChildren.length : 0;
  const nWalkers = walkers ? walkers.length : 0;

  for (let bi = 0; bi < _turnstileBanks.length; bi++) {
    const bank = _turnstileBanks[bi];
    if (!bank.grp.visible) continue;
    if (!bank.worldReady) {
      if (!bakeBankWorldSpace(bank)) continue;
    }

    // 银行级快速 AABB 预剔除：若附近无人且所有通道均已关闭，4 次浮点比较直接跳过
    let bankHasActor = false;
    if (playerPos) {
      const px = playerPos.x, pz = playerPos.z;
      if (px >= bank.minX && px <= bank.maxX && pz >= bank.minZ && pz <= bank.maxZ) {
        bankHasActor = true;
      }
    }
    if (!bankHasActor && nRemotes > 0) {
      for (let ri = 0; ri < nRemotes; ri++) {
        const ch = remoteChildren[ri];
        if (!ch || !ch.visible || !ch.userData?.limbs) continue;
        const rx = ch.position.x, rz = ch.position.z;
        if (rx >= bank.minX && rx <= bank.maxX && rz >= bank.minZ && rz <= bank.maxZ) {
          bankHasActor = true;
          break;
        }
      }
    }
    if (!bankHasActor && nWalkers > 0) {
      for (let wi = 0; wi < nWalkers; wi++) {
        const w = walkers[wi];
        const r = w && w.root;
        if (!r || !r.visible) continue;
        const wx = r.position.x, wz = r.position.z;
        if (wx >= bank.minX && wx <= bank.maxX && wz >= bank.minZ && wz <= bank.maxZ) {
          bankHasActor = true;
          break;
        }
      }
    }
    if (!bankHasActor && bank.activeCount === 0) continue;

    let activeCount = 0;
    const lanes = bank.lanes;
    for (let li = 0; li < lanes.length; li++) {
      const lane = lanes[li];
      let triggered = false;
      let triggerThroughSign = 0;

      if (bankHasActor) {
        // 1) 主角检测
        if (playerPos && Math.abs(playerPos.y - lane.cy) <= TURNSTILE_TRIGGER_Y) {
          const dx = playerPos.x - lane.cx;
          const dz = playerPos.z - lane.cz;
          const alongT = dx * lane.tx + dz * lane.tz;
          if (Math.abs(alongT) <= TURNSTILE_TRIGGER_THROUGH) {
            const alongL = dx * lane.lx + dz * lane.lz;
            if (Math.abs(alongL) <= lane.halfLat) {
              triggered = true;
              triggerThroughSign = alongT <= 0 ? 1 : -1;
            }
          }
        }
        // 2) 在线同屏同学检测
        if (!triggered && nRemotes > 0) {
          for (let ri = 0; ri < nRemotes; ri++) {
            const ch = remoteChildren[ri];
            if (!ch || !ch.visible || !ch.userData?.limbs) continue;
            if (Math.abs(ch.position.y - lane.cy) > TURNSTILE_TRIGGER_Y) continue;
            const dx = ch.position.x - lane.cx;
            const dz = ch.position.z - lane.cz;
            const alongT = dx * lane.tx + dz * lane.tz;
            if (Math.abs(alongT) <= TURNSTILE_TRIGGER_THROUGH) {
              const alongL = dx * lane.lx + dz * lane.lz;
              if (Math.abs(alongL) <= lane.halfLat) {
                triggered = true;
                triggerThroughSign = alongT <= 0 ? 1 : -1;
                break;
              }
            }
          }
        }
        // 3) 校园漫步行人 NPC 检测
        if (!triggered && nWalkers > 0) {
          for (let wi = 0; wi < nWalkers; wi++) {
            const w = walkers[wi];
            const r = w && w.root;
            if (!r || !r.visible) continue;
            if (Math.abs(r.position.y - lane.cy) > TURNSTILE_TRIGGER_Y) continue;
            const dx = r.position.x - lane.cx;
            const dz = r.position.z - lane.cz;
            const alongT = dx * lane.tx + dz * lane.tz;
            if (Math.abs(alongT) <= TURNSTILE_TRIGGER_THROUGH) {
              const alongL = dx * lane.lx + dz * lane.lz;
              if (Math.abs(alongL) <= lane.halfLat) {
                triggered = true;
                triggerThroughSign = alongT <= 0 ? 1 : -1;
                break;
              }
            }
          }
        }
      }

      const prevAmt = lane.openAmt;
      if (triggered) {
        // 仅在门基本关闭时锁定朝人前进方向的开门侧，穿过中途不反向拍回脸上
        if (lane.openAmt < 0.16 && triggerThroughSign !== 0) {
          lane.openDir = triggerThroughSign;
        }
        lane.holdTimer = TURNSTILE_HOLD_SEC;
        lane.opening = true;
        lane.openAmt = Math.min(1, lane.openAmt + safeDt * TURNSTILE_OPEN_SPEED);
      } else if (lane.holdTimer > 0) {
        lane.holdTimer = Math.max(0, lane.holdTimer - safeDt);
        lane.opening = true;
        lane.openAmt = Math.min(1, lane.openAmt + safeDt * TURNSTILE_OPEN_SPEED);
      } else if (lane.openAmt > 0) {
        lane.opening = false;
        lane.openAmt = Math.max(0, lane.openAmt - safeDt * TURNSTILE_CLOSE_SPEED);
      }

      if (lane.openAmt !== prevAmt) {
        applyLaneWingAngles(lane);
      }
      if (lane.openAmt > 0 || lane.holdTimer > 0) {
        activeCount++;
      }
    }
    bank.activeCount = activeCount;
  }
}

export function getCampusTurnstileDebugState() {
  return {
    bankCount: _turnstileBanks.length,
    banks: _turnstileBanks.map((b) => ({
      name: b.grp.name,
      worldReady: b.worldReady,
      activeCount: b.activeCount,
      lanes: b.lanes.map((l) => ({
        cx: +l.cx.toFixed(2),
        cz: +l.cz.toFixed(2),
        openAmt: +l.openAmt.toFixed(3),
        openDir: l.openDir,
        rotNeg: +l.pivNeg.rotation.y.toFixed(3),
        rotPos: +l.pivPos.rotation.y.toFixed(3),
      })),
    })),
  };
}

function createTurnstileStripTex() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#1d58a8';
  ctx.fillRect(0, 0, 64, 256);
  ctx.strokeStyle = '#cfe2ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 56, 248);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  const chars = ['请', '刷', '脸', '刷', '卡', '通', '行'];
  chars.forEach((ch, idx) => ctx.fillText(ch, 32, 30 + idx * 32));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuaaPodiumTex() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 192;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#b9b4a8';
  ctx.fillRect(0, 0, 192, 256);
  ctx.strokeStyle = '#8b877d';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 180, 244);
  ctx.strokeStyle = '#3f4752';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(96, 102, 42, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(96, 102, 31, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#3f4752';
  ctx.beginPath();
  ctx.moveTo(96, 76); ctx.lineTo(114, 114); ctx.lineTo(96, 105); ctx.lineTo(78, 114); ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('安全保卫处', 96, 178);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGreenPedSignTex() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 288;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#1d7a52';
  ctx.fillRect(0, 0, 128, 288);
  ctx.strokeStyle = '#f2f7f4';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 116, 276);
  // 顶部简洁白色行人图标
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(64, 42, 11, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(64, 58); ctx.lineTo(60, 96); ctx.stroke();
  ctx.lineWidth = 6.5;
  ctx.beginPath(); ctx.moveTo(42, 78); ctx.lineTo(62, 64); ctx.lineTo(84, 82); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(60, 96); ctx.lineTo(44, 128); ctx.moveTo(60, 96); ctx.lineTo(80, 128); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(18, 144); ctx.lineTo(110, 144); ctx.stroke();
  ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ['行', '人', '通', '道'].forEach((ch, i) => ctx.fillText(ch, 64, 168 + i * 28));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getSharedTurnstileAssets() {
  if (_shared) return _shared;
  const stripTex = createTurnstileStripTex();
  const podTex = createBuaaPodiumTex();
  const pedSignTex = createGreenPedSignTex();
  _shared = {
    matStainless: new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.30, metalness: 0.72 }),
    matGateDark:  new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.44, metalness: 0.42 }),
    matPlinth:    new THREE.MeshStandardMaterial({ color: 0xc2c5c9, roughness: 0.86 }),
    matAcrylic:   new THREE.MeshStandardMaterial({ color: 0x9ec4e2, roughness: 0.74, metalness: 0.0, envMapIntensity: 0, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
    matBlueDisc:  new THREE.MeshStandardMaterial({ color: 0x1d66c8, roughness: 0.42 }),
    matLedGreen:  new THREE.MeshStandardMaterial({ color: 0x3ae26e, emissive: 0x1ea84a, emissiveIntensity: 0.75, roughness: 0.30 }),
    matStrip:     stripTex ? new THREE.MeshBasicMaterial({ map: stripTex }) : new THREE.MeshStandardMaterial({ color: 0x1d58a8, roughness: 0.45 }),
    matPodiumBeig: new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.68 }),
    matPodiumFront: podTex ? new THREE.MeshBasicMaterial({ map: podTex }) : new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.68 }),
    matGuardDark: new THREE.MeshStandardMaterial({ color: 0x1c222c, roughness: 0.84 }),
    matSkin:      new THREE.MeshStandardMaterial({ color: 0xdcb492, roughness: 0.78 }),
    matUmbBlue:   new THREE.MeshStandardMaterial({ color: 0x3b6cb5, roughness: 0.78 }),
    matPedSign:   pedSignTex ? new THREE.MeshStandardMaterial({ map: pedSignTex, roughness: 0.46 }) : new THREE.MeshStandardMaterial({ color: 0x1d7a52, roughness: 0.5 }),
    stemGeo:      markSharedGeo(new THREE.CylinderGeometry(0.025, 0.030, 0.26, 6)),
    headGeo:      markSharedGeo(new THREE.BoxGeometry(0.09, 0.30, 0.14)),
    discGeo:      markSharedGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.036, 12)),
    stripGeo:     markSharedGeo(new THREE.PlaneGeometry(0.18, 0.68)),
    ledGeo:       markSharedGeo(new THREE.BoxGeometry(0.08, 0.07, 0.14)),
    hingeGeo:     markSharedGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 6)),
    halfWingGeos: new Map(),
  };
  return _shared;
}

/**
 * 向场景添加一排北航通用不锈钢人脸识别摆闸（默认 axis='ew'：行人东西向穿过，机箱沿 Z 轴排布；axis='ns'：行人南北向穿过，机箱沿 X 轴排布）
*/
export function addCampusTurnstileBank(parent, {
  axis = 'ew',
  x = 0,
  z = 0,
  positions = [],
  baseY = 0.02,
  cabLen = 1.48,
  wingsOpen = false,
  name = 'Campus_UniversalTurnstileBank',
} = {}) {
  const S = getSharedTurnstileAssets();
  const grp = new THREE.Group();
  grp.name = name;
  if (!positions || positions.length === 0) {
    parent.add(grp);
    return grp;
  }

  const sorted = [...positions].sort((a, b) => a - b);
  const plinthGeo = new THREE.BoxGeometry(cabLen + 0.08, 0.14, 0.28);
  const bodyGeo   = new THREE.BoxGeometry(cabLen, 0.88, 0.24);
  const darkGeo   = new THREE.BoxGeometry(cabLen * 0.76, 0.60, 0.252);
  const stemOff   = Math.min(0.38, cabLen * 0.26);
  const bankLanes = [];

  // 单座标准摆闸机箱（局部坐标沿 X 轴长 cabLen，若 axis==='ns' 则整体旋转 90°）
  sorted.forEach((posVal, idx) => {
    const unit = new THREE.Group();

    const plinth = new THREE.Mesh(plinthGeo, S.matPlinth);
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(bodyGeo, S.matStainless);
    body.position.y = 0.58;
    body.castShadow = true;
    body.receiveShadow = true;

    const sideDark = new THREE.Mesh(darkGeo, S.matGateDark);
    sideDark.position.y = 0.56;

    // 前后双端竖向蓝底提示条 + 顶角翠绿通行状态灯条
    const endX = cabLen * 0.5 + 0.005;
    const stW = new THREE.Mesh(S.stripGeo, S.matStrip);
    stW.position.set(-endX, 0.56, 0);
    stW.rotation.y = -Math.PI * 0.5;
    const stE = new THREE.Mesh(S.stripGeo, S.matStrip);
    stE.position.set(endX, 0.56, 0);
    stE.rotation.y = Math.PI * 0.5;

    const ledW = new THREE.Mesh(S.ledGeo, S.matLedGreen);
    ledW.position.set(-(cabLen * 0.5 - 0.02), 0.96, 0);
    const ledE = new THREE.Mesh(S.ledGeo, S.matLedGreen);
    ledE.position.set(cabLen * 0.5 - 0.02, 0.96, 0);

    unit.add(plinth, body, sideDark, stW, stE, ledW, ledE);

    // 顶部双立柱人脸识别终端 + 黑色刷脸屏机头
    for (const ox of [-stemOff, stemOff]) {
      const stem = new THREE.Mesh(S.stemGeo, S.matStainless);
      stem.position.set(ox, 1.15, 0);
      const head = new THREE.Mesh(S.headGeo, S.matGateDark);
      head.position.set(ox, 1.40, 0);
      head.castShadow = true;
      unit.add(stem, head);
    }

    if (axis === 'ew') {
      unit.position.set(x, baseY, posVal);
    } else {
      unit.position.set(posVal, baseY, z);
      unit.rotation.y = Math.PI * 0.5;
    }
    grp.add(unit);

    // 相邻两座机箱之间的双扇对开透明亚克力摆臂门翼 + 各自北航蓝圆形校徽贴片（靠近自动打开、离开自动合拢）
    if (idx < sorted.length - 1) {
      const nextVal = sorted[idx + 1];
      const laneSpacing = Math.max(0.68, nextVal - posVal);
      const clearGap = Math.max(0.42, laneSpacing - 0.28);
      const midVal = (posVal + nextVal) * 0.5;
      const laneGrp = new THREE.Group();
      laneGrp.name = `${name}_Lane${idx}`;
      laneGrp.userData.dynamic = true;

      const halfW = Math.max(0.18, (clearGap - 0.025) * 0.5);
      const halfGeo = getHalfWingGeo(S, halfW);
      const hingeZ = clearGap * 0.50;
      const discOff = Math.min(halfW * 0.56, Math.max(0.11, halfW * 0.50));

      const buildLeafPivot = (sideSign) => {
        const piv = new THREE.Group();
        piv.userData.dynamic = true;
        piv.position.set(0, 0.66, sideSign * hingeZ);

        const hingePin = new THREE.Mesh(S.hingeGeo, S.matStainless);
        hingePin.position.set(0, 0, 0);

        const leaf = new THREE.Mesh(halfGeo, S.matAcrylic);
        leaf.position.set(0, 0, -sideSign * (halfW * 0.5));

        const disc = new THREE.Mesh(S.discGeo, S.matBlueDisc);
        disc.rotation.z = Math.PI * 0.5;
        disc.position.set(0, 0.02, -sideSign * discOff);

        piv.add(hingePin, leaf, disc);
        return piv;
      };

      const pivNeg = buildLeafPivot(-1);
      const pivPos = buildLeafPivot(1);
      laneGrp.add(pivNeg, pivPos);

      if (axis === 'ew') {
        laneGrp.position.set(x, baseY, midVal);
      } else {
        laneGrp.position.set(midVal, baseY, z);
        laneGrp.rotation.y = Math.PI * 0.5;
      }
      grp.add(laneGrp);

      const laneRec = {
        grp: laneGrp,
        pivNeg,
        pivPos,
        cx: 0,
        cy: baseY,
        cz: 0,
        tx: 1,
        tz: 0,
        lx: 0,
        lz: 1,
        halfLat: Math.max(0.44, laneSpacing * 0.48),
        openAmt: wingsOpen ? 1 : 0,
        openDir: 1,
        opening: !!wingsOpen,
        holdTimer: 0,
      };
      if (wingsOpen) applyLaneWingAngles(laneRec);
      bankLanes.push(laneRec);
    }
  });

  if (bankLanes.length > 0) {
    _turnstileBanks.push({
      grp,
      lanes: bankLanes,
      worldReady: false,
      activeCount: wingsOpen ? bankLanes.length : 0,
      minX: 0, maxX: 0, minZ: 0, maxZ: 0,
    });
  }

  parent.add(grp);
  return grp;
}

/**
 * 构建与通用闸机配套的执勤保安、北航校徽岗台、不锈钢竖条勤务侧门及行人通道绿牌
*/
export function addCampusTurnstileStationExtras(parent, {
  guardPos = null,       // [x, y, z, yaw]
  podiumPos = null,      // [x, y, z, yaw]
  sideGate = null,       // { x, z0, z1, baseY, height } 沿 Z 轴不锈钢竖条勤务侧门
  pedSignPos = null,     // [x, baseY, z, yaw] 竖向绿底「行人通道」立牌
} = {}) {
  const S = getSharedTurnstileAssets();
  const grp = new THREE.Group();
  grp.name = 'Campus_TurnstileStationExtras';

  if (sideGate) {
    const { x, z0, z1, baseY = 0.02, height = 1.12 } = sideGate;
    const len = Math.abs(z1 - z0);
    const mz = (z0 + z1) * 0.5;
    const topR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, len), S.matStainless);
    topR.position.set(x, baseY + height, mz);
    const botR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, len), S.matStainless);
    botR.position.set(x, baseY + 0.18, mz);
    grp.add(topR, botR);
    const nBars = Math.max(3, Math.round(len / 0.16));
    const barGeo = new THREE.CylinderGeometry(0.014, 0.014, height - 0.18, 6);
    const postGeo = new THREE.BoxGeometry(0.075, height + 0.08, 0.075);
    for (let i = 0; i <= nBars; i++) {
      const bz = Math.min(z0, z1) + (i / nBars) * len;
      if (i === 0 || i === nBars) {
        const p = new THREE.Mesh(postGeo, S.matStainless);
        p.position.set(x, baseY + (height + 0.08) * 0.5, bz);
        p.castShadow = true;
        grp.add(p);
      } else {
        const b = new THREE.Mesh(barGeo, S.matStainless);
        b.position.set(x, baseY + 0.18 + (height - 0.18) * 0.5, bz);
        grp.add(b);
      }
    }
  }

  if (podiumPos) {
    const [px, py, pz, pyaw = 0] = podiumPos;
    const pg = new THREE.Group();
    const podMats = [S.matPodiumBeig, S.matPodiumFront, S.matPodiumBeig, S.matPodiumBeig, S.matPodiumBeig, S.matPodiumBeig];
    const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.16, 0.86), podMats);
    podBody.position.y = 0.58; podBody.castShadow = true; podBody.receiveShadow = true;
    const podTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 1.02), S.matStainless);
    podTop.position.y = 1.20;
    const podBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 1.00), S.matPlinth);
    podBase.position.y = 0.04;
    pg.add(podBody, podTop, podBase);
    pg.position.set(px, py, pz);
    pg.rotation.y = pyaw;
    grp.add(pg);
  }

  if (guardPos) {
    const [gx, gy, gz, gyaw = 0] = guardPos;
    const gg = new THREE.Group();
    const gLegs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.78, 0.24), S.matGuardDark);
    gLegs.position.y = 0.39; gLegs.castShadow = true;
    const gTorso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.26), S.matGuardDark);
    gTorso.position.y = 1.09; gTorso.castShadow = true;
    const gHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), S.matSkin);
    gHead.position.y = 1.52;
    const gCap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.25), S.matGuardDark);
    gCap.position.y = 1.66;
    gg.add(gLegs, gTorso, gHead, gCap);
    gg.position.set(gx, gy, gz);
    gg.rotation.y = gyaw;
    grp.add(gg);
  }

  if (pedSignPos) {
    const [sx, sy, sz, syaw = 0] = pedSignPos;
    const sg = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.040, 2.75, 8), S.matStainless);
    pole.position.y = 1.375;
    pole.castShadow = true;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.16, 0.52),
      [S.matPedSign, S.matPedSign, S.matStainless, S.matStainless, S.matStainless, S.matStainless]
    );
    board.position.y = 2.42;
    board.castShadow = true;
    sg.add(pole, board);
    sg.position.set(sx, sy, sz);
    sg.rotation.y = syaw;
    grp.add(sg);
  }

  parent.add(grp);
  return grp;
}
