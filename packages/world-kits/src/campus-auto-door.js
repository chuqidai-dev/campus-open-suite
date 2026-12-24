import * as THREE from '../../../vendor/three/build/three.module.js';

/**
 * 全站统一「可进入空间 · 接近自动平滑开门」共享组件（zones/campus-auto-door.js）
 *
 * 严格遵循全站交互与美术红线：
 * 1. 脚下零黑方块、零深灰地垫块、零发光传送条与文字传送垫；
 * 2. 所有带门的可进入室外入口与室内出口统一做平滑靠近自动推开（swing）或双开侧滑（slide），
 *    室外门可选配 0.45–0.75m 暖光过渡门厅凹腔，玩家靠近即自动开门迎客；
 * 3. 动态门扇均标 `userData.dynamic = true` 并显式调用 `updateMatrixWorld(true)`，
 *    绝不被主循环静态矩阵冻结吞并；玻璃门扇自动标 `_isWindowGlass = true`（零闪烁）。
 */

const _tmpPos = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();

export function createProximityAutoDoor({
  parent,
  x = 0,
  y = 0,
  z = 0,
  yaw = 0,
  width = 3.0,
  height = 2.60,
  mode = 'slide',       // 'slide'（双开侧滑）| 'swing'（双开平开）
  openAngle = 1.24,     // swing 模式开合角度（rad，正值向 +Z 门前外开，负值向 -Z 门内开）
  openShift = null,     // slide 模式单扇滑动距离（默认 leafW * 0.84）
  leafStyle = 'glass',  // 'glass'（玻璃框架门）| 'solid'（实心漆面门，如生活服务配套深蓝双门）
  frameColor = 0x2d343e,
  glassColor = 0x5c8eb8,
  glassOpacity = 0.50,
  leafColor = 0x1e4b86,
  handleColor = 0xd2d8df,
  stripeColor = null,
  frameMat = null,
  glassMat = null,
  leafMat = null,
  handleMat = null,
  disposable = false,
  withVestibule = false,
  vestibuleDepth = 0.62,
  vestibuleWallColor = 0xf0e8da,
  vestibuleFloorColor = 0xe2dcd0,
  vestibuleGlowColor = 0xf6ebd4,
  openFront = 3.6,
  closeFront = 4.4,
  backTol = -1.6,
  openAlong = null,
  closeAlong = null,
  yTolerance = 2.6,
  openSpeed = 6.6,
  closeSpeed = 4.0,
  name = 'Campus_AutoDoor',
} = {}) {
  const root = new THREE.Group();
  root.name = name;
  root.position.set(x, y, z);
  root.rotation.y = yaw;
  root.userData.dynamic = true;

  const ownedGeos = [];
  const ownedMats = [];
  const trackGeo = (g) => { ownedGeos.push(g); return g; };
  const makeMat = (opts, extraUD = {}) => {
    const m = new THREE.MeshStandardMaterial({
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.0,
      ...opts,
    });
    if (disposable) m.userData._disposableCampusMat = true;
    Object.assign(m.userData, extraUD);
    ownedMats.push(m);
    return m;
  };

  const mFrame = frameMat || makeMat({ color: frameColor, roughness: 0.72, metalness: 0.10 });
  const mHandle = handleMat || makeMat({ color: handleColor, roughness: 0.44, metalness: 0.25 });
  const mGlass = glassMat || makeMat({
    color: glassColor,
    transparent: true,
    opacity: glassOpacity,
    depthWrite: false,
    roughness: 0.85,
  }, { _isWindowGlass: true, _noVColBake: true });
  const mLeafSolid = leafMat || makeMat({ color: leafColor, roughness: 0.76 });
  const mStripe = stripeColor != null ? makeMat({ color: stripeColor, roughness: 0.55 }) : null;

  // 1) 可选暖光过渡门厅凹腔（紧贴门后 -Z，开门瞬间透出明亮温暖室内感，无地面黑方块）
  if (withVestibule && vestibuleDepth > 0.12) {
    const vestGrp = new THREE.Group();
    vestGrp.name = `${name}_WarmVestibule`;
    const mVWall = makeMat({
      color: vestibuleWallColor,
      emissive: 0x4c4234,
      emissiveIntensity: 0.45,
      roughness: 0.86,
    });
    const mVFloor = makeMat({
      color: vestibuleFloorColor,
      emissive: 0x3a342a,
      emissiveIntensity: 0.34,
      roughness: 0.82,
    });
    const mVBack = new THREE.MeshBasicMaterial({ color: vestibuleGlowColor, toneMapped: false });
    if (disposable) mVBack.userData._disposableCampusMat = true;
    ownedMats.push(mVBack);

    const vw = width - 0.04;
    const vh = height - 0.02;
    const vd = vestibuleDepth;
    const zBack = -0.06 - vd;
    const zMid = -0.06 - vd * 0.5;

    const backMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(vw, vh)), mVBack);
    backMesh.userData.noPixelShade = true;
    backMesh.position.set(0, vh * 0.5 + 0.01, zBack + 0.015);
    vestGrp.add(backMesh);

    const sideGeo = trackGeo(new THREE.BoxGeometry(0.03, vh, vd));
    for (const sgn of [-1, 1]) {
      const sw = new THREE.Mesh(sideGeo, mVWall);
      sw.position.set(sgn * (vw * 0.5 - 0.015), vh * 0.5 + 0.01, zMid);
      vestGrp.add(sw);
    }
    const ceilMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(vw, 0.03, vd)), mVWall);
    ceilMesh.position.set(0, vh - 0.015, zMid);
    const flMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(vw, 0.024, vd)), mVFloor);
    flMesh.position.set(0, 0.012, zMid);
    vestGrp.add(ceilMesh, flMesh);
    root.add(vestGrp);
  }

  // 2) 左右双扇门构建（每扇标 userData.dynamic = true）
  const leafW = Math.max(0.42, (width - 0.06) * 0.5);
  const leafH = Math.max(1.5, height - 0.06);
  const stileW = Math.min(0.065, leafW * 0.09);
  const topH = 0.068;
  const botH = 0.092;
  const innerW = Math.max(0.16, leafW - stileW * 2);
  const innerH = Math.max(0.6, leafH - topH - botH);

  const geoStile = trackGeo(new THREE.BoxGeometry(stileW, leafH, 0.056));
  const geoTopRail = trackGeo(new THREE.BoxGeometry(innerW, topH, 0.056));
  const geoBotRail = trackGeo(new THREE.BoxGeometry(innerW, botH, 0.056));
  const geoPane = trackGeo(new THREE.BoxGeometry(innerW, innerH, 0.026));
  const geoSolid = trackGeo(new THREE.BoxGeometry(leafW - 0.01, leafH, 0.056));
  const geoSolidWin = trackGeo(new THREE.BoxGeometry(Math.min(0.42, leafW * 0.42), 0.52, 0.066));
  const geoKick = trackGeo(new THREE.BoxGeometry(leafW - 0.04, 0.16, 0.064));
  const geoHandle = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8));
  const geoStripe = mStripe ? trackGeo(new THREE.BoxGeometry(innerW, 0.09, 0.042)) : null;

  const populateLeafVisual = (grp, centerX, handleX) => {
    const baseY = 0.03;
    if (leafStyle === 'solid') {
      const body = new THREE.Mesh(geoSolid, mLeafSolid);
      body.position.set(centerX, baseY + leafH * 0.5, 0);
      const win = new THREE.Mesh(geoSolidWin, mGlass);
      win.position.set(centerX, baseY + leafH * 0.66, 0);
      const kick = new THREE.Mesh(geoKick, mHandle);
      kick.position.set(centerX, baseY + 0.09, 0);
      grp.add(body, win, kick);
    } else {
      const lSt = new THREE.Mesh(geoStile, mFrame);
      lSt.position.set(centerX - leafW * 0.5 + stileW * 0.5, baseY + leafH * 0.5, 0);
      const rSt = new THREE.Mesh(geoStile, mFrame);
      rSt.position.set(centerX + leafW * 0.5 - stileW * 0.5, baseY + leafH * 0.5, 0);
      const tRl = new THREE.Mesh(geoTopRail, mFrame);
      tRl.position.set(centerX, baseY + leafH - topH * 0.5, 0);
      const bRl = new THREE.Mesh(geoBotRail, mFrame);
      bRl.position.set(centerX, baseY + botH * 0.5, 0);
      const pn = new THREE.Mesh(geoPane, mGlass);
      pn.position.set(centerX, baseY + botH + innerH * 0.5, 0);
      grp.add(lSt, rSt, tRl, bRl, pn);
      if (mStripe && geoStripe) {
        const st = new THREE.Mesh(geoStripe, mStripe);
        st.position.set(centerX, baseY + 1.05, 0);
        grp.add(st);
      }
    }
    for (const sideZ of [-1, 1]) {
      const hdl = new THREE.Mesh(geoHandle, mHandle);
      hdl.position.set(handleX, baseY + 1.06, sideZ * 0.052);
      grp.add(hdl);
    }
  };

  const leafL = new THREE.Group();
  const leafR = new THREE.Group();
  leafL.name = `${name}_L`;
  leafR.name = `${name}_R`;
  leafL.userData.dynamic = true;
  leafR.userData.dynamic = true;

  const closedHalf = leafW * 0.5 + 0.015;
  const shiftDist = Number.isFinite(openShift) ? openShift : leafW * 0.84;

  if (mode === 'swing') {
    // 枢轴位于门洞左右两侧边缘（±width * 0.5），门扇朝向中心延伸
    leafL.position.set(-width * 0.5 + 0.01, 0, 0);
    leafR.position.set( width * 0.5 - 0.01, 0, 0);
    populateLeafVisual(leafL,  leafW * 0.5,  leafW - 0.14);
    populateLeafVisual(leafR, -leafW * 0.5, -leafW + 0.14);
  } else {
    // 滑门中心位于 ±closedHalf，开门时分别向 -X / +X 侧滑
    leafL.position.set(-closedHalf, 0, 0);
    leafR.position.set( closedHalf, 0, 0);
    populateLeafVisual(leafL, 0,  leafW * 0.5 - 0.14);
    populateLeafVisual(leafR, 0, -leafW * 0.5 + 0.14);
  }

  root.add(leafL, leafR);
  if (parent) parent.add(root);

  // 3) 首次帧自动从世界矩阵解算真实门心与朝向（自动适配任意 placeZone 平移与旋转父级！）
  let basisReady = false;
  let wx = 0, wy = 0, wz = 0;
  let nx = 0, nz = 1, tx = 1, tz = 0;
  let frac = 0;
  let wantOpen = false;
  const aOpen = Number.isFinite(openAlong) ? openAlong : (width * 0.5 + 1.05);
  const aClose = Number.isFinite(closeAlong) ? closeAlong : (aOpen + 0.65);

  const ensureBasis = () => {
    if (basisReady) return true;
    if (!root.parent) return false;
    // 沿父链确保世界矩阵已含最终 placeZone 位移
    let top = root;
    while (top.parent) top = top.parent;
    top.updateMatrixWorld(true);
    root.getWorldPosition(_tmpPos);
    root.getWorldDirection(_tmpDir);
    wx = _tmpPos.x;
    wy = _tmpPos.y;
    wz = _tmpPos.z;
    const len = Math.hypot(_tmpDir.x, _tmpDir.z) || 1;
    nx = _tmpDir.x / len;
    nz = _tmpDir.z / len;
    tx = nz;
    tz = -nx;
    basisReady = true;
    return true;
  };

  const update = (dt, _elapsed, envState) => {
    const p = envState?.playerPos;
    if (!p || !ensureBasis()) return;

    const dy = Math.abs(p.y - wy);
    if (dy <= yTolerance) {
      const dx = p.x - wx;
      const dz = p.z - wz;
      const along = Math.abs(dx * tx + dz * tz);
      const front = dx * nx + dz * nz;
      if (along < aOpen && front > backTol && front < openFront) {
        wantOpen = true;
      } else if (along > aClose || front < backTol - 0.45 || front > closeFront) {
        wantOpen = false;
      }
    } else {
      wantOpen = false;
    }

    const target = wantOpen ? 1 : 0;
    if (Math.abs(target - frac) > 0.0015) {
      const spd = wantOpen ? openSpeed : closeSpeed;
      frac += (target - frac) * Math.min(1, (dt || 0.016) * spd);
      if (Math.abs(target - frac) <= 0.0015) frac = target;
      const eased = frac * frac * (3 - 2 * frac);
      if (mode === 'swing') {
        // +openAngle = 向 +Z 门前外开：左扇沿 +X 伸出需绕 Y 负旋，右扇沿 -X 伸出需绕 Y 正旋
        leafL.rotation.y = -eased * openAngle;
        leafR.rotation.y =  eased * openAngle;
      } else {
        leafL.position.x = -closedHalf - eased * shiftDist;
        leafR.position.x =  closedHalf + eased * shiftDist;
      }
      leafL.updateMatrixWorld(true);
      leafR.updateMatrixWorld(true);
    }
  };

  const dispose = () => {
    for (const g of ownedGeos) { try { g.dispose(); } catch {} }
    for (const m of ownedMats) { try { m.dispose(); } catch {} }
  };

  return { group: root, leafL, leafR, update, dispose, getFrac: () => frac };
}

export function createAutoDoorController() {
  const doors = [];
  return {
    add(opts) {
      const d = createProximityAutoDoor(opts);
      doors.push(d);
      return d;
    },
    push(d) {
      if (d) doors.push(d);
      return d;
    },
    update(dt, elapsed, envState) {
      for (let i = 0; i < doors.length; i++) doors[i].update(dt, elapsed, envState);
    },
    dispose() {
      for (let i = 0; i < doors.length; i++) doors[i].dispose();
      doors.length = 0;
    },
    doors,
  };
}
