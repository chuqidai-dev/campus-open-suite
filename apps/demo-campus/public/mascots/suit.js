import * as THREE from '/vendor/three/build/three.module.js';
import { mergeGeometries } from '/vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { faceAtlas } from './faces.js';
import { patterns } from './collection.js';
import { detail as birds } from './birds.js';
import { detail as woodland } from './woodland.js';
import { detail as sky } from './sky.js';

const decorate = { birds, woodland, sky };

// All dimensions in metres. Local +Z faces forward. Keep the stock leg lengths
// and shoe bottom so the stride solver can ground both feet without a new IK rig.
const ivory = '#fff8ec',
  blue = '#2c67b4',
  navy = '#193768',
  pink = '#f59bab';
const grape = '#562569',
  lilac = '#9c5397',
  silver = '#a2a2af',
  cyan = '#65e3ea';

function joint(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// A low-poly padded box. Power 2 gives round stuffing, larger values give
// flatter cut faces. Project the face UVs along Z to keep the eyes aligned.
function paddedBox(power, detail, face) {
  const geo = new THREE.BoxGeometry(2, 2, 2, detail, detail, detail);
  const { position: p, normal: n, uv } = geo.attributes;
  const v = new THREE.Vector3();
  const grad = (x) => Math.sign(x) * Math.pow(Math.abs(x), power - 1);
  for (let i = 0; i < p.count; i++) {
    let { x, y, z } = v.fromBufferAttribute(p, i);
    const back = n.getZ(i) < 0;
    const len = (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (1 / power);
    x /= len;
    y /= len;
    z /= len;
    p.setXYZ(i, x, y, z);
    v.set(grad(x), grad(y), grad(z)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    if (face) {
      // Continue the rim colour on the sides. The back has its own vertices,
      // preventing a thin second copy of the face across the helmet seam.
      const radius = z < 0 ? (Math.abs(x) ** power + Math.abs(y) ** power) ** (1 / power) : 1;
      if (back) uv.setXY(i, 0.002, 0.998);
      else uv.setXY(i, 0.25 + (x * 0.249) / radius, 0.75 + (y * 0.249) / radius);
    }
  }
  return geo;
}

export function createSuit(id) {
  const root = new THREE.Group();
  root.name = 'Mascot-' + id;
  const bodyRoot = joint(root, 'bodyRoot');
  const upperBody = joint(bodyRoot, 'upperBody', 0, 0.638);
  const headGroup = joint(upperBody, 'headGroup', 0, 0.478);
  const limbs = { bodyRoot, upperBody, headGroup };
  const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
  const atlas = faceAtlas(id);
  const mask = new THREE.MeshStandardMaterial({
    map: atlas,
    roughness: 0.94,
    emissive: 0xffffff,
    emissiveMap: atlas,
    emissiveIntensity: 0.085,
  });
  const pieces = new Map();
  const soft = [];
  function mesh(parent, geometry, material) {
    const item = new THREE.Mesh(geometry, material);
    item.name = parent.name + '-plush';
    item.castShadow = true;
    item.receiveShadow = false;
    parent.add(item);
  }
  function pad(parent, color, x, y, z, w, h, d, power = 2.65, tilt = 0, taper = 0) {
    const g = paddedBox(power, color === mask ? 16 : 6, color === mask);
    const p = g.attributes.position;
    const rgb = new THREE.Color(color === mask ? ivory : color);
    const colors = [];
    for (let i = 0; i < p.count; i++) {
      const dy = p.getY(i);
      p.setX(i, p.getX(i) * (1 - taper * dy));
      const k = dy < -0.58 ? 0.82 : dy > 0.64 ? 1.07 : 1;
      colors.push(rgb.r * k, rgb.g * k, rgb.b * (0.35 + 0.65 * k));
    }
    g.scale(w / 2, h / 2, d / 2);
    g.rotateZ(tilt);
    g.translate(x, y, z);
    if (color === mask) {
      mesh(parent, g, mask);
      return;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    if (!pieces.has(parent)) pieces.set(parent, []);
    pieces.get(parent).push(g);
  }
  function bob(parent, name, x, y, z, angle, amp) {
    const node = joint(parent, name, x, y, z);
    node.rotation.z = angle;
    soft.push({ node, angle, amp });
    return node;
  }

  const rabbit = id === 'rabbit',
    deer = id === 'deer',
    cat = id === 'cat';
  const pattern = patterns[id];
  const base = pattern?.coat ?? (deer ? lilac : ivory);
  const paw = pattern?.hand ?? (deer ? grape : cat ? silver : ivory);
  const seam = pattern?.pants ?? (deer ? '#ab5c98' : cat ? '#74778e' : blue);
  pad(upperBody, base, 0, 0.17, 0, 0.585, 0.72, 0.49, 2.5, 0, 0.08);
  pad(upperBody, pattern?.bib ?? (deer ? '#ffdfd3' : ivory), 0, 0.155, 0.156, 0.425, 0.56, 0.24, 2.3);
  pad(headGroup, mask, 0, 0.372, 0, rabbit ? 1.05 : 0.99, rabbit ? 0.895 : 0.839, 0.84, rabbit ? 2.55 : 2.4);

  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    const leg = (limbs['leg' + side] = joint(bodyRoot, 'leg' + side, s * 0.141, 0.638));
    const calf = (limbs['shin' + side] = joint(leg, 'shin' + side, 0, -0.319));
    const arm = (limbs['arm' + side] = joint(upperBody, 'arm' + side, s * 0.311, 0.382));
    const cuff = (limbs['forearm' + side] = joint(arm, 'forearm' + side, 0, -0.217));
    pad(leg, pattern?.pants ?? base, 0, -0.15, 0, 0.273, 0.421, 0.334, 2.85);
    pad(calf, pattern?.pants ?? (deer ? grape : base), 0, -0.084, 0, 0.262, 0.31, 0.306, 3);
    pad(calf, pattern?.boot ?? paw, 0, -0.206, 0.047, 0.302, 0.213, 0.408, 3.3);
    pad(
      calf,
      pattern?.sole ?? (deer ? '#3e234e' : cat ? '#565e76' : '#4974ac'),
      0,
      -0.289,
      0.047,
      0.301,
      0.06,
      0.406,
      4.1,
    );
    pad(calf, seam, 0, -0.095, 0, 0.268, 0.041, 0.31, 3);
    pad(arm, pattern?.sleeve ?? (cat ? navy : base), 0, -0.079, 0, 0.228, 0.351, 0.298, 2.55);
    pad(cuff, pattern?.sleeve ?? (cat ? blue : base), 0, -0.05, 0, 0.221, 0.243, 0.246, 2.6);
    pad(cuff, paw, 0, -0.177, 0.01, 0.243, 0.256, 0.258, 2.4);
    pad(cuff, paw, -s * 0.09, -0.155, 0.086, 0.122, 0.146, 0.128);
    pad(cuff, pattern?.trim ?? (cat ? navy : deer ? grape : blue), 0, -0.067, 0, 0.241, 0.063, 0.259, 3);
    if (rabbit) {
      pad(cuff, cyan, 0, -0.02, 0, 0.233, 0.025, 0.253, 3);
      pad(arm, blue, s * 0.102, -0.062, 0.001, 0.036, 0.119, 0.125, 2.5);
      pad(arm, ivory, s * 0.12, -0.062, 0.001, 0.019, 0.065, 0.067, 2.5);
      pad(headGroup, navy, s * 0.465, 0.342, -0.01, 0.172, 0.366, 0.377, 2.65);
      pad(headGroup, ivory, s * 0.505, 0.345, -0.01, 0.198, 0.346, 0.357, 2.5);
      pad(headGroup, blue, s * 0.566, 0.347, -0.01, 0.115, 0.284, 0.302, 2.6);
      const ear = bob(headGroup, 'ear' + side, s * 0.235, 0.715, 0, s < 0 ? 1.12 : 0.29, s < 0 ? 0.13 : -0.07);
      pad(ear, ivory, 0, 0.192, 0, 0.217, 0.563, 0.177, 2.25);
      pad(ear, pink, 0, 0.22, 0.058, 0.127, 0.396, 0.09, 2.25);
      pad(ear, '#ffcec3', -0.015, 0.24, 0.096, 0.045, 0.284, 0.02, 2.15);
    }
    if (deer) {
      const ear = bob(headGroup, 'ear' + side, s * 0.413, 0.556, 0.008, -s * 1.04, 0.075 * s);
      pad(ear, lilac, 0, 0.106, 0, 0.314, 0.494, 0.143, 2.2, 0, 0.36);
      pad(ear, '#ffa7c2', 0, 0.106, 0.043, 0.227, 0.397, 0.096, 2.15, 0, 0.42);
      pad(ear, '#df7fab', 0, 0.049, 0.078, 0.101, 0.2, 0.045, 2.3, 0, 0.43);
      const antler = joint(headGroup, 'antler' + side, s * 0.174, 0.746, 0.022);
      antler.rotation.z = -s * 0.135;
      pad(antler, '#b33d6e', 0, 0.129, 0, 0.119, 0.434, 0.125, 2.6);
      pad(antler, '#c54a78', s * 0.083, 0.137, 0, 0.102, 0.237, 0.113, 2.5, -s * 0.78);
      for (const h of [0.066, 0.109]) pad(antler, '#fa9fb8', 0, h, 0, 0.123, 0.026, 0.133);
      for (const h of [0.045, 0.15]) pad(upperBody, '#ffc5ca', s * 0.225, h, -0.151, 0.083, 0.081, 0.07);
    }
    if (cat) {
      const ear = bob(headGroup, 'ear' + side, s * 0.356, 0.64, 0, -s * 0.47, s * 0.045);
      pad(ear, silver, 0, 0.093, 0, 0.318, 0.438, 0.185, 2.45, 0, 0.69);
      pad(ear, '#f7b0a4', 0, 0.125, 0.063, 0.192, 0.293, 0.089, 2.3, 0, 0.68);
      pad(ear, ivory, 0, 0.093, 0.098, 0.108, 0.115, 0.042, 2.2, s * 0.3, 0.42);
      pad(upperBody, navy, s * 0.203, 0.329, 0.199, 0.202, 0.386, 0.145, 3, -s * 0.31, 0.06);
      pad(upperBody, blue, s * 0.127, 0.318, 0.266, 0.045, 0.333, 0.028, 3, -s * 0.37);
    }
  }

  if (rabbit) {
    pad(upperBody, blue, 0, 0.15, -0.303, 0.512, 0.561, 0.277, 3.65);
    pad(upperBody, ivory, 0, 0.153, -0.386, 0.431, 0.477, 0.154, 3.6);
    pad(upperBody, '#618bc6', 0, 0.212, -0.462, 0.23, 0.147, 0.028, 3);
    for (const y of [0.029, 0.081]) pad(upperBody, navy, 0, y, -0.463, 0.237, 0.019, 0.026);
    pad(upperBody, blue, 0, 0.44, 0, 0.625, 0.13, 0.544, 2.3);
    pad(upperBody, navy, 0, 0.238, 0.248, 0.286, 0.199, 0.083, 3.7);
    pad(upperBody, '#86dbe4', 0, 0.271, 0.291, 0.216, 0.058, 0.019, 4);
    for (let k = -1; k <= 1; k++)
      pad(upperBody, [pink, '#ffcb6d', ivory][k + 1], k * 0.066, 0.202, 0.292, 0.043, 0.042, 0.021, 3.2);
    const aerial = joint(headGroup, 'antenna', -0.073, 0.729, -0.196);
    aerial.rotation.z = 0.488;
    pad(aerial, '#648fbd', 0, 0.115, 0, 0.077, 0.33, 0.079);
    pad(aerial, cyan, 0, 0.253, 0, 0.097, 0.113, 0.097);
    pad(upperBody, '#b8cbe0', 0, -0.014, 0, 0.601, 0.067, 0.516, 2.45);
    pad(upperBody, blue, 0, -0.014, 0.255, 0.127, 0.088, 0.042, 3.4);
  } else if (deer) {
    pad(upperBody, grape, 0, 0.436, 0, 0.596, 0.117, 0.497, 2.24);
    pad(upperBody, '#f1a6bd', 0, 0.372, 0.255, 0.097, 0.099, 0.055, 3, Math.PI / 4);
    // Small open book clasp, echoing the reading illustration.
    for (const s of [-1, 1]) {
      pad(upperBody, grape, s * 0.055, 0.295, 0.274, 0.123, 0.119, 0.044, 4, s * 0.156);
      pad(upperBody, '#ffdfb0', s * 0.055, 0.313, 0.297, 0.1, 0.097, 0.014, 4, s * 0.156);
    }
    pad(upperBody, '#ffd8dc', 0, -0.03, -0.254, 0.213, 0.2, 0.202, 2.2);
  } else if (pattern) {
    decorate[pattern.group]({ id, pad, bob, joint, headGroup, upperBody, limbs });
  } else if (cat) {
    const cap = joint(headGroup, 'beret', -0.124, 0.773, 0.105);
    cap.rotation.z = 0.172;
    pad(cap, navy, 0, 0, 0, 0.523, 0.124, 0.45, 2.75);
    pad(cap, '#2c5595', -0.014, 0.072, 0.008, 0.617, 0.156, 0.484, 2.55);
    pad(cap, navy, 0, -0.001, 0.21, 0.372, 0.06, 0.235, 2.4);
    pad(cap, '#89dfed', -0.034, 0.077, 0.249, 0.08, 0.081, 0.025, 3.5, Math.PI / 4);
    pad(cap, navy, 0, 0.153, 0, 0.071, 0.045, 0.065, 2.5);
    pad(upperBody, blue, 0, 0.434, 0, 0.68, 0.138, 0.594, 2.35);
    pad(upperBody, navy, 0, 0.378, 0.282, 0.16, 0.154, 0.047, 3.7, Math.PI / 4);
    pad(upperBody, cyan, 0, 0.38, 0.307, 0.102, 0.1, 0.037, 3.7, Math.PI / 4);
    pad(upperBody, '#429cac', 0, 0.109, 0, 0.603, 0.069, 0.533, 2.5);
    pad(upperBody, navy, 0, 0.109, 0.267, 0.154, 0.121, 0.041, 3.35);
    for (let i = -1; i <= 1; i++)
      pad(upperBody, cyan, i * 0.039, 0.109, 0.294, 0.02, i === 0 ? 0.075 : 0.047, 0.014, 4);
    const cape = joint(upperBody, 'mantle', 0, 0.418, -0.184);
    pad(cape, navy, 0, -0.355, -0.106, 0.778, 0.903, 0.14, 3.1, 0, 0.33);
    pad(cape, '#2c568f', 0, -0.343, -0.158, 0.768, 0.84, 0.093, 3.2, 0, 0.32);
    for (const s of [-1, 1]) {
      pad(cape, cyan, s * 0.081, -0.335, -0.209, 0.151, 0.028, 0.019, 3, s * 0.65);
      pad(cape, cyan, s * 0.081, -0.424, -0.209, 0.151, 0.028, 0.019, 3, -s * 0.65);
    }
    const tail = joint(cape, 'tail', 0.012, -0.678, -0.087);
    pad(tail, silver, 0.114, -0.086, -0.137, 0.343, 0.126, 0.137, 2.5, -0.38);
    pad(tail, silver, 0.314, -0.103, -0.165, 0.273, 0.128, 0.136, 2.45, 0.438);
    pad(tail, ivory, 0.464, -0.009, -0.161, 0.218, 0.133, 0.144, 2.5, 0.698);
  }

  // Batch by bone rather than per colour. No material or geometry allocation on tick.
  for (const [bone, geometries] of pieces) {
    mesh(bone, mergeGeometries(geometries), fabric);
    for (const g of geometries) g.dispose();
  }
  const cape = root.getObjectByName('mantle'),
    tail = root.getObjectByName('tail');
  function animate(t, phase, speed) {
    const bounce = Math.sin(phase * 2) * speed;
    for (const { node, angle, amp } of soft) node.rotation.z = angle + amp * (Math.sin(3 * t) * 0.34 + bounce);
    if (cape) cape.rotation.x = 0.2 + 0.035 * Math.cos(2.6 * t) + 0.36 * speed + 0.065 * bounce;
    if (tail) tail.rotation.y = 0.26 * Math.sin(t * 2.4) + 0.11 * bounce;
    atlas.offset.x = id !== 'deer' && t % 4.2 > 4.04 ? 0.5 : 0;
  }
  function dispose() {
    root.removeFromParent();
    root.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
    atlas.dispose();
    fabric.dispose();
    mask.dispose();
  }
  return { root, limbs, animate, dispose };
}
