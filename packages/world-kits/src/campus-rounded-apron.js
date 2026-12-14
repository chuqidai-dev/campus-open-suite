import * as THREE from '../../../vendor/three/build/three.module.js';
import {
  CAMPUS_ASPHALT_MAT,
  CAMPUS_CURB_GRAY_MAT,
  CAMPUS_SIDEWALK_MAT,
} from './campus-materials.js';

/**
 * 通用圆角人行道/单车停放带 + 连续圆角花岗岩路缘包边 + 路口沥青圆角补兜（零重叠、零缝隙）
 *
 * 设计铁律（全校统一）：
 * 1. 凡人行道、单车停放带或路缘绿地临支路/入户通道转角，外缘铺装与石质路缘包边均须做小圆角（通常 R = 0.75–1.05m）；
 * 2. 路缘包边连续包裹直边与圆弧转角（外半径 R、内半径 R - curbW），内侧铺装板精确收口至包边内壁，零水平/竖直共面闪烁；
 * 3. 圆角外侧切出的转角三角由同标高沥青补兜无缝承接主路与支路；
 * 4. 灌木/绿篱一般让在圆角及包边之后，绝不越界压盖或重叠圆角包边。
 */

function applyWorldTopUV(geo, tileSize = 2.4) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return geo;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm ? Math.abs(norm.getY(i)) : 1;
    if (ny > 0.5) {
      uv.setXY(i, x / tileSize, z / tileSize);
    } else {
      uv.setXY(i, (x + z) / tileSize, y / tileSize);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function buildRoundedRectShape(x0, x1, z0, z1, radii = {}) {
  const rNW = Math.max(0, radii.nw || 0);
  const rNE = Math.max(0, radii.ne || 0);
  const rSW = Math.max(0, radii.sw || 0);
  const rSE = Math.max(0, radii.se || 0);
  // Shape 坐标 (sx, sy) = (x, -z)，经 rotateX(-PI/2) 后精确映射回 (x, y, z)
  const sh = new THREE.Shape();
  sh.moveTo(x0 + rSW, -z1);
  sh.lineTo(x1 - rSE, -z1);
  if (rSE > 1e-4) sh.absarc(x1 - rSE, -z1 + rSE, rSE, Math.PI * 1.5, Math.PI * 2, false);
  sh.lineTo(x1, -z0 - rNE);
  if (rNE > 1e-4) sh.absarc(x1 - rNE, -z0 - rNE, rNE, 0, Math.PI * 0.5, false);
  sh.lineTo(x0 + rNW, -z0);
  if (rNW > 1e-4) sh.absarc(x0 + rNW, -z0 - rNW, rNW, Math.PI * 0.5, Math.PI, false);
  sh.lineTo(x0, -z1 + rSW);
  if (rSW > 1e-4) sh.absarc(x0 + rSW, -z1 + rSW, rSW, Math.PI, Math.PI * 1.5, false);
  sh.closePath();
  return sh;
}

function buildOpenCurbRibbonShape(x0, x1, z0, z1, radii, curbSides, cw) {
  const hasN = curbSides.includes('N');
  const hasS = curbSides.includes('S');
  const hasW = curbSides.includes('W');
  const hasE = curbSides.includes('E');
  const rNW = (hasN && hasW) ? Math.max(0, radii.nw || 0) : 0;
  const rNE = (hasN && hasE) ? Math.max(0, radii.ne || 0) : 0;
  const rSW = (hasS && hasW) ? Math.max(0, radii.sw || 0) : 0;
  const rSE = (hasS && hasE) ? Math.max(0, radii.se || 0) : 0;

  // 闭合四边回字环
  if (hasN && hasS && hasW && hasE) {
    const outer = buildRoundedRectShape(x0, x1, z0, z1, { nw: rNW, ne: rNE, sw: rSW, se: rSE });
    const inner = buildRoundedRectShape(x0 + cw, x1 - cw, z0 + cw, z1 - cw, {
      nw: Math.max(0, rNW - cw),
      ne: Math.max(0, rNE - cw),
      sw: Math.max(0, rSW - cw),
      se: Math.max(0, rSE - cw),
    });
    outer.holes.push(inner);
    return outer;
  }

  // 按 CCW 顺序将连续包边拆为有序边链（E -> N -> W -> S 循环）
  const ccwOrder = ['S', 'E', 'N', 'W'];
  const present = ccwOrder.map((s) => curbSides.includes(s));
  // 找到第一个「前一条边不存在、当前边存在」的起始边，保证边链连续
  let startIdx = -1;
  for (let i = 0; i < 4; i++) {
    if (present[i] && !present[(i + 3) % 4]) {
      startIdx = i;
      break;
    }
  }
  if (startIdx < 0) return null;

  const chain = [];
  for (let k = 0; k < 4; k++) {
    const idx = (startIdx + k) % 4;
    if (!present[idx]) break;
    chain.push(ccwOrder[idx]);
  }
  if (!chain.length) return null;

  const sh = new THREE.Shape();
  const key = chain.join('');

  // 精确支持全校所有常见连续包边组合（单边 / L 形双边 / U 形三边），内外弧同心等宽 cw，严格 CCW 正向绕序
  if (key === 'WSE') {
    sh.moveTo(x0, -z0);
    sh.lineTo(x0, -z1 + rSW);
    if (rSW > 1e-4) sh.absarc(x0 + rSW, -z1 + rSW, rSW, Math.PI, Math.PI * 1.5, false);
    sh.lineTo(x1 - rSE, -z1);
    if (rSE > 1e-4) sh.absarc(x1 - rSE, -z1 + rSE, rSE, Math.PI * 1.5, Math.PI * 2, false);
    sh.lineTo(x1, -z0);
    sh.lineTo(x1 - cw, -z0);
    sh.lineTo(x1 - cw, -z1 + rSE);
    if (rSE > cw + 1e-4) sh.absarc(x1 - rSE, -z1 + rSE, rSE - cw, Math.PI * 2, Math.PI * 1.5, true);
    else sh.lineTo(x1 - cw, -z1 + cw);
    sh.lineTo(x0 + Math.max(rSW, cw), -z1 + cw);
    if (rSW > cw + 1e-4) sh.absarc(x0 + rSW, -z1 + rSW, rSW - cw, Math.PI * 1.5, Math.PI, true);
    else sh.lineTo(x0 + cw, -z1 + cw);
    sh.lineTo(x0 + cw, -z0);
    sh.closePath();
    return sh;
  }
  if (key === 'ENW') {
    sh.moveTo(x1, -z1);
    sh.lineTo(x1, -z0 - rNE);
    if (rNE > 1e-4) sh.absarc(x1 - rNE, -z0 - rNE, rNE, 0, Math.PI * 0.5, false);
    sh.lineTo(x0 + rNW, -z0);
    if (rNW > 1e-4) sh.absarc(x0 + rNW, -z0 - rNW, rNW, Math.PI * 0.5, Math.PI, false);
    sh.lineTo(x0, -z1);
    sh.lineTo(x0 + cw, -z1);
    sh.lineTo(x0 + cw, -z0 - rNW);
    if (rNW > cw + 1e-4) sh.absarc(x0 + rNW, -z0 - rNW, rNW - cw, Math.PI, Math.PI * 0.5, true);
    else sh.lineTo(x0 + cw, -z0 - cw);
    sh.lineTo(x1 - Math.max(rNE, cw), -z0 - cw);
    if (rNE > cw + 1e-4) sh.absarc(x1 - rNE, -z0 - rNE, rNE - cw, Math.PI * 0.5, 0, true);
    else sh.lineTo(x1 - cw, -z0 - cw);
    sh.lineTo(x1 - cw, -z1);
    sh.closePath();
    return sh;
  }
  if (key === 'SE') {
    sh.moveTo(x0, -z1);
    sh.lineTo(x1 - rSE, -z1);
    if (rSE > 1e-4) sh.absarc(x1 - rSE, -z1 + rSE, rSE, Math.PI * 1.5, Math.PI * 2, false);
    sh.lineTo(x1, -z0);
    sh.lineTo(x1 - cw, -z0);
    sh.lineTo(x1 - cw, -z1 + rSE);
    if (rSE > cw + 1e-4) sh.absarc(x1 - rSE, -z1 + rSE, rSE - cw, Math.PI * 2, Math.PI * 1.5, true);
    else sh.lineTo(x1 - cw, -z1 + cw);
    sh.lineTo(x0, -z1 + cw);
    sh.closePath();
    return sh;
  }
  if (key === 'WS') {
    sh.moveTo(x0, -z0);
    sh.lineTo(x0, -z1 + rSW);
    if (rSW > 1e-4) sh.absarc(x0 + rSW, -z1 + rSW, rSW, Math.PI, Math.PI * 1.5, false);
    sh.lineTo(x1, -z1);
    sh.lineTo(x1, -z1 + cw);
    sh.lineTo(x0 + Math.max(rSW, cw), -z1 + cw);
    if (rSW > cw + 1e-4) sh.absarc(x0 + rSW, -z1 + rSW, rSW - cw, Math.PI * 1.5, Math.PI, true);
    else sh.lineTo(x0 + cw, -z1 + cw);
    sh.lineTo(x0 + cw, -z0);
    sh.closePath();
    return sh;
  }
  if (key === 'EN') {
    sh.moveTo(x1, -z1);
    sh.lineTo(x1, -z0 - rNE);
    if (rNE > 1e-4) sh.absarc(x1 - rNE, -z0 - rNE, rNE, 0, Math.PI * 0.5, false);
    sh.lineTo(x0, -z0);
    sh.lineTo(x0, -z0 - cw);
    sh.lineTo(x1 - Math.max(rNE, cw), -z0 - cw);
    if (rNE > cw + 1e-4) sh.absarc(x1 - rNE, -z0 - rNE, rNE - cw, Math.PI * 0.5, 0, true);
    else sh.lineTo(x1 - cw, -z0 - cw);
    sh.lineTo(x1 - cw, -z1);
    sh.closePath();
    return sh;
  }
  if (key === 'NW') {
    sh.moveTo(x1, -z0);
    sh.lineTo(x0 + rNW, -z0);
    if (rNW > 1e-4) sh.absarc(x0 + rNW, -z0 - rNW, rNW, Math.PI * 0.5, Math.PI, false);
    sh.lineTo(x0, -z1);
    sh.lineTo(x0 + cw, -z1);
    sh.lineTo(x0 + cw, -z0 - rNW);
    if (rNW > cw + 1e-4) sh.absarc(x0 + rNW, -z0 - rNW, rNW - cw, Math.PI, Math.PI * 0.5, true);
    else sh.lineTo(x0 + cw, -z0 - cw);
    sh.lineTo(x1, -z0 - cw);
    sh.closePath();
    return sh;
  }
  return null;
}

function buildCornerSpandrelShape(corner, x0, x1, z0, z1, r) {
  const sh = new THREE.Shape();
  if (corner === 'sw') {
    sh.moveTo(x0, -z1 + r);
    sh.lineTo(x0, -z1);
    sh.lineTo(x0 + r, -z1);
    sh.absarc(x0 + r, -z1 + r, r, Math.PI * 1.5, Math.PI, true);
  } else if (corner === 'se') {
    sh.moveTo(x1 - r, -z1);
    sh.lineTo(x1, -z1);
    sh.lineTo(x1, -z1 + r);
    sh.absarc(x1 - r, -z1 + r, r, Math.PI * 2, Math.PI * 1.5, true);
  } else if (corner === 'ne') {
    sh.moveTo(x1, -z0 - r);
    sh.lineTo(x1, -z0);
    sh.lineTo(x1 - r, -z0);
    sh.absarc(x1 - r, -z0 - r, r, Math.PI * 0.5, 0, true);
  } else if (corner === 'nw') {
    sh.moveTo(x0 + r, -z0);
    sh.lineTo(x0, -z0);
    sh.lineTo(x0, -z0 - r);
    sh.absarc(x0 + r, -z0 - r, r, Math.PI, Math.PI * 0.5, true);
  }
  sh.closePath();
  return sh;
}

export function addRoundedCurbedApron(parent, {
  x0, x1, z0, z1,
  radii = {},
  curbSides = '',
  curbW = 0.16,
  yTop = 0.088,
  slabH = 0.048,
  curbTopY = null,
  curbBotY = 0.024,
  asphaltYTop = 0.036,
  pavingMat = CAMPUS_SIDEWALK_MAT,
  curbMat = CAMPUS_CURB_GRAY_MAT,
  asphaltMat = CAMPUS_ASPHALT_MAT,
  fillCornerPocket = true,
  curveSegments = 14,
  name = 'RoundedApron',
} = {}) {
  const grp = new THREE.Group();
  grp.name = name;

  const hasN = curbSides.includes('N');
  const hasS = curbSides.includes('S');
  const hasW = curbSides.includes('W');
  const hasE = curbSides.includes('E');
  const cw = curbSides.length ? curbW : 0;

  const rNW = Math.max(0, radii.nw || 0);
  const rNE = Math.max(0, radii.ne || 0);
  const rSW = Math.max(0, radii.sw || 0);
  const rSE = Math.max(0, radii.se || 0);

  // 1) 内收铺装板（精确止于圆角路缘包边内壁，零水平/竖直共面重叠）
  const ix0 = x0 + (hasW ? cw : 0);
  const ix1 = x1 - (hasE ? cw : 0);
  const iz0 = z0 + (hasN ? cw : 0);
  const iz1 = z1 - (hasS ? cw : 0);
  const innerRadii = {
    nw: (hasN && hasW && rNW > 0) ? Math.max(0, rNW - cw) : rNW,
    ne: (hasN && hasE && rNE > 0) ? Math.max(0, rNE - cw) : rNE,
    sw: (hasS && hasW && rSW > 0) ? Math.max(0, rSW - cw) : rSW,
    se: (hasS && hasE && rSE > 0) ? Math.max(0, rSE - cw) : rSE,
  };
  const slabShape = buildRoundedRectShape(ix0, ix1, iz0, iz1, innerRadii);
  const slabGeo = new THREE.ExtrudeGeometry(slabShape, { depth: slabH, bevelEnabled: false, curveSegments });
  slabGeo.rotateX(-Math.PI * 0.5);
  applyWorldTopUV(slabGeo, 2.4);
  const slabMesh = new THREE.Mesh(slabGeo, pavingMat);
  slabMesh.name = `${name}_Slab`;
  slabMesh.position.y = yTop - slabH;
  slabMesh.receiveShadow = true;
  grp.add(slabMesh);

  // 2) 连续圆角花岗岩路缘包边（高出铺装顶面约 1.6cm，同心圆弧包角零缝隙）
  if (curbSides.length) {
    const cTop = curbTopY !== null ? curbTopY : (yTop + 0.016);
    const curbShape = buildOpenCurbRibbonShape(x0, x1, z0, z1, radii, curbSides, cw);
    if (curbShape) {
      const curbH = Math.max(0.02, cTop - curbBotY);
      const curbGeo = new THREE.ExtrudeGeometry(curbShape, { depth: curbH, bevelEnabled: false, curveSegments });
      curbGeo.rotateX(-Math.PI * 0.5);
      const curbMesh = new THREE.Mesh(curbGeo, curbMat);
      curbMesh.name = `${name}_Curb`;
      curbMesh.position.y = curbBotY;
      curbMesh.receiveShadow = true;
      grp.add(curbMesh);
    }
  }

  // 3) 路口外圆角沥青补兜（无缝承接主路与垂直支路，零裸地露缝）
  if (fillCornerPocket && asphaltMat) {
    for (const [corner, r] of [['sw', rSW], ['se', rSE], ['ne', rNE], ['nw', rNW]]) {
      if (r <= 1e-4) continue;
      const spShape = buildCornerSpandrelShape(corner, x0, x1, z0, z1, r);
      const spGeo = new THREE.ShapeGeometry(spShape, curveSegments);
      spGeo.rotateX(-Math.PI * 0.5);
      const spMesh = new THREE.Mesh(spGeo, asphaltMat);
      spMesh.name = `${name}_AsphaltPocket_${corner.toUpperCase()}`;
      spMesh.position.y = asphaltYTop;
      spMesh.receiveShadow = true;
      grp.add(spMesh);
    }
  }

  if (parent) parent.add(grp);
  return grp;
}
