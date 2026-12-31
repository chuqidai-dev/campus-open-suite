// The two bears share the same ear construction. Their uniforms, collars,
// cuffs and headgear remain distinct at campus-camera distances.
const gold = '#ffc658';
const cream = '#fff1ce';
const sides = [-1, 1];

function bearSuit({ id, pad, joint, headGroup: head, upperBody: torso, limbs }) {
  const pilot = id === 'captain';
  const fur = pilot ? '#b57242' : '#b27b58';
  for (const s of sides) {
    const x = s * (pilot ? 0.397 : 0.367);
    const y = pilot ? 0.601 : 0.68;
    pad(head, fur, x, y, 0, 0.326, 0.324, 0.21, 2.16);
    pad(head, '#884936', x, y, 0.069, 0.218, 0.221, 0.114, 2.15);
    pad(head, pilot ? '#df9566' : '#e69e85', x, y - 0.013, 0.095, 0.163, 0.159, 0.078, 2.1);
  }
  pad(torso, fur, 0, -0.09, -0.218, 0.198, 0.18, 0.188, 2.25);

  if (pilot) {
    const navy = '#243758';
    const midnight = '#16243c';
    const cap = joint(head, 'captainHat', 0, 0.742, 0.034);
    cap.rotation.z = 0.068;
    pad(cap, midnight, 0, 0.01, 0, 0.682, 0.141, 0.642, 2.7);
    pad(cap, navy, 0, 0.116, 0, 0.796, 0.215, 0.701, 2.55, 0, -0.24);
    pad(cap, midnight, 0, -0.033, 0.293, 0.62, 0.06, 0.358, 2.44);
    pad(cap, gold, 0, 0.009, 0.013, 0.705, 0.034, 0.664, 2.65);
    pad(cap, gold, 0, 0.113, 0.352, 0.089, 0.094, 0.021, 3.6, Math.PI / 4);
    pad(cap, '#dd8330', 0, 0.113, 0.366, 0.043, 0.043, 0.013, 3.6, Math.PI / 4);
    pad(torso, '#fff9ec', 0, 0.346, 0.228, 0.211, 0.231, 0.119, 3, 0, -0.56);
    pad(torso, midnight, 0, 0.308, 0.289, 0.061, 0.147, 0.026, 3, 0, 0.28);
    pad(torso, midnight, 0, 0.378, 0.289, 0.075, 0.071, 0.032, 3, Math.PI / 4);
    for (const s of sides) {
      const side = s < 0 ? 'L' : 'R';
      pad(cap, gold, s * 0.098, 0.133, 0.343, 0.153, 0.033, 0.025, 3.2, s * 0.29);
      pad(cap, gold, s * 0.077, 0.095, 0.347, 0.089, 0.022, 0.021, 3.2, s * 0.23);
      pad(torso, '#37567d', s * 0.105, 0.312, 0.231, 0.095, 0.292, 0.105, 3.8, -s * 0.55, -0.15);
      pad(torso, '#45688d', s * 0.147, 0.361, 0.239, 0.119, 0.109, 0.096, 3.6, s * 0.51);
      for (const y of [0.081, 0.172]) pad(torso, gold, s * 0.067, y, 0.269, 0.038, 0.038, 0.026);
      pad(limbs['arm' + side], midnight, 0, 0.027, 0.062, 0.175, 0.072, 0.178, 3.2, -s * 0.13);
      pad(limbs['arm' + side], gold, s * 0.035, 0.03, 0.077, 0.036, 0.076, 0.171, 3, -s * 0.13);
      for (const y of [-0.011, -0.069]) {
        pad(limbs['forearm' + side], gold, 0, y, 0, 0.25, 0.028, 0.269, 3);
      }
    }
  } else {
    hoodie(pad, torso, '#60baaa', '#aee3ce', '#449581');
    pad(torso, '#7ccab1', 0, 0.046, 0.222, 0.365, 0.189, 0.137, 3.5, 0, 0.21);
    for (const s of sides) {
      pad(torso, '#4a9d8c', 0.127 * s, 0.067, 0.285, 0.021, 0.106, 0.017, 3, -s * 0.55);
      pad(limbs[s < 0 ? 'forearmL' : 'forearmR'], '#5eb6a1', 0, -0.063, 0, 0.249, 0.081, 0.268, 3.3);
    }
    pad(torso, cream, 0.11, 0.211, 0.269, 0.089, 0.088, 0.026, 3, -0.17);
    pad(torso, '#459e90', 0.11, 0.211, 0.287, 0.045, 0.045, 0.012, 3, Math.PI / 4);
  }
}

function hoodie(pad, torso, seam, high, low) {
  pad(torso, seam, 0, 0.311, -0.201, 0.601, 0.378, 0.263, 2.34, 0, -0.16);
  pad(torso, low, 0, 0.438, 0, 0.699, 0.169, 0.61, 2.36);
  for (const s of sides) {
    pad(torso, high, 0.14 * s, 0.419, 0.208, 0.36, 0.143, 0.188, 2.66, s * 0.332);
    pad(torso, low, s * 0.072, 0.36, 0.303, 0.046, 0.048, 0.023);
    pad(torso, cream, s * 0.074, 0.274, 0.304, 0.017, 0.186, 0.02, 3.3, s * 0.042);
    pad(torso, seam, s * 0.079, 0.188, 0.307, 0.026, 0.039, 0.021, 3.3);
  }
}

function foxSuit({ pad, bob, headGroup: head, upperBody: torso }) {
  const rust = '#a94d30';
  const orange = '#f38a37';
  const custard = '#ffdfad';
  for (const s of sides) {
    const ear = bob(head, s < 0 ? 'earL' : 'earR', s * 0.327, 0.641, -0.029, -s * 0.328, s * 0.062);
    pad(ear, rust, 0, 0.115, 0, 0.334, 0.518, 0.223, 2.43, 0, 0.76);
    pad(ear, orange, 0, 0.086, 0.029, 0.337, 0.463, 0.191, 2.37, 0, 0.7);
    pad(ear, custard, 0, 0.101, 0.085, 0.223, 0.332, 0.118, 2.45, 0, 0.78);
    pad(ear, '#f5ad73', 0, 0.091, 0.129, 0.111, 0.172, 0.043, 2.25, 0, 0.7);
    pad(head, orange, s * 0.439, 0.32, 0, 0.207, 0.26, 0.202, 2.31, -s * 1.69, 0.74);
    pad(head, custard, s * 0.411, 0.248, 0.014, 0.155, 0.233, 0.191, 2.3, -s * 1.96, 0.71);
  }
  const red = '#da3826';
  pad(torso, '#a7232a', 0, 0.401, 0, 0.683, 0.192, 0.602, 2.56, -0.082);
  pad(torso, red, 0, 0.441, 0.019, 0.708, 0.167, 0.602, 2.57, 0.094);
  pad(torso, '#f04a26', 0.17, 0.383, 0.258, 0.183, 0.17, 0.147, 2.93, 0.44);
  const scarf = bob(torso, 'scarf', 0.168, 0.371, 0.27, -0.142, 0.096);
  pad(scarf, '#aa2026', 0.046, -0.121, -0.005, 0.121, 0.287, 0.052, 3.6, 0.448);
  pad(scarf, red, -0.041, -0.172, 0.03, 0.136, 0.371, 0.063, 3.6, -0.19);
  pad(scarf, '#ff9254', -0.067, -0.299, 0.031, 0.141, 0.022, 0.068, 3.6, -0.19);
  const tail = bob(torso, 'tail', -0.09, -0.036, -0.182, -0.05, 0.12);
  pad(tail, '#ce642c', -0.131, -0.035, -0.134, 0.473, 0.206, 0.289, 2.44, 0.06);
  pad(tail, orange, -0.381, 0.047, -0.196, 0.319, 0.524, 0.32, 2.29, 0.935);
  pad(tail, custard, -0.547, 0.21, -0.201, 0.276, 0.343, 0.273, 2.35, 0.455, 0.59);
}

function lionSuit({ pad, bob, headGroup: head, upperBody: torso }) {
  // Recess the lower rosettes to leave room for the shoulders and the hood.
  for (let i = 0; i < 13; i++) {
    const theta = (2 * Math.PI * i) / 13;
    const c = Math.cos(theta);
    const x = 0.468 * Math.sin(theta);
    pad(
      head,
      i % 2 ? '#e24b25' : '#fb6822',
      x,
      0.399 + 0.384 * c,
      -0.087 + c * 0.131,
      0.331,
      0.388,
      0.395,
      2.54,
      -theta - 0.191,
      0.093,
    );
  }
  for (const s of sides) {
    pad(head, '#ffb448', 0.332 * s, 0.675, 0.149, 0.233, 0.243, 0.181, 2.18);
    pad(head, '#cf6028', 0.343 * s, 0.684, 0.199, 0.134, 0.144, 0.109, 2.15);
    pad(head, '#ff922c', s * 0.089, 0.727, 0.207, 0.174, 0.237, 0.18, 2.45, -s * 0.64, 0.42);
  }
  hoodie(pad, torso, '#195aab', '#2d80d9', '#193c82');
  pad(torso, '#194d90', 0, 0.093, 0.255, 0.026, 0.361, 0.059, 3.4);
  pad(torso, gold, 0, 0.253, 0.288, 0.039, 0.061, 0.02, 3.45);
  pad(torso, '#d5edf7', 0.159, 0.187, 0.232, 0.084, 0.083, 0.037, 3.2, Math.PI / 4);
  const tail = bob(torso, 'tail', 0.059, -0.055, -0.201, 0, 0.11);
  pad(tail, '#ffb448', 0.186, 0.008, -0.086, 0.451, 0.096, 0.135, 2.2, 0.14);
  pad(tail, '#ffb448', 0.402, 0.087, -0.091, 0.087, 0.23, 0.119, 2.4, -0.41);
  pad(tail, '#eb5527', 0.457, 0.199, -0.09, 0.179, 0.244, 0.191, 2.32, -0.22, 0.36);
}

function qilinSuit({ pad, bob, headGroup: head, upperBody: torso, limbs }) {
  const sky = '#93e3e1';
  const teal = '#1bacbc';
  const deep = '#187ca7';
  // Swept nape, gold forked horns, ear fins, shoulder bow and tufted tail.
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.647;
    pad(
      head,
      i % 2 ? teal : '#2794be',
      0.432 * Math.sin(a),
      0.409 + 0.358 * Math.cos(a),
      -0.206,
      0.292,
      0.327,
      0.322,
      2.47,
      -a - 0.22,
      0.24,
    );
  }
  for (const s of sides) {
    pad(head, gold, s * 0.216, 0.875, 0.058, 0.113, 0.401, 0.124, 2.46, -s * 0.324, 0.18);
    pad(head, gold, s * 0.306, 0.881, 0.054, 0.093, 0.249, 0.105, 2.33, -s * 0.982, 0.24);
    pad(head, '#f09a37', s * 0.192, 0.789, 0.059, 0.129, 0.05, 0.133, 2.37, -s * 0.32);
    pad(head, sky, s * 0.459, 0.583, 0.036, 0.239, 0.373, 0.191, 2.33, -s * 0.939, 0.39);
    pad(head, '#339eb0', s * 0.473, 0.602, 0.099, 0.134, 0.254, 0.102, 2.33, -s * 0.944, 0.41);
    pad(head, sky, s * 0.434, 0.299, 0.091, 0.16, 0.248, 0.139, 2.35, -s * 1.32, 0.64);
    pad(head, '#cbf8eb', s * 0.421, 0.234, 0.089, 0.141, 0.241, 0.136, 2.45, -s * 1.91, 0.63);
    pad(torso, deep, s * 0.067, 0.263, 0.291, 0.086, 0.21, 0.053, 3.53, s * 0.359);
    pad(torso, teal, s * 0.106, 0.356, 0.293, 0.188, 0.164, 0.11, 3.17, -s * 0.154);
    const cuff = limbs[s < 0 ? 'forearmL' : 'forearmR'];
    pad(cuff, deep, 0, -0.05, 0, 0.25, 0.08, 0.271, 3.14);
    pad(cuff, gold, 0, -0.051, 0, 0.255, 0.027, 0.278, 3.2);
  }
  pad(torso, teal, 0, 0.427, 0, 0.638, 0.117, 0.54, 2.41);
  pad(torso, '#3cbbd5', 0, 0.36, 0.328, 0.119, 0.118, 0.094, 3);
  pad(torso, gold, 0, 0.36, 0.381, 0.048, 0.048, 0.015, 3.31, Math.PI / 4);
  const tail = bob(torso, 'tail', -0.105, -0.015, -0.219, 0, 0.155);
  pad(tail, sky, -0.135, -0.016, -0.083, 0.372, 0.136, 0.179, 2.38, -0.158);
  pad(tail, sky, -0.284, 0.06, -0.109, 0.121, 0.237, 0.132, 2.35, 0.56);
  pad(tail, deep, -0.4, 0.172, -0.115, 0.141, 0.279, 0.155, 2.57, 0.93, 0.57);
  pad(tail, teal, -0.352, 0.195, -0.069, 0.151, 0.298, 0.174, 2.42, 0.38, 0.48);
}

export function detail(parts) {
  switch (parts.id) {
    case 'captain':
    case 'bear':
      return bearSuit(parts);
    case 'fox':
      return foxSuit(parts);
    case 'lion':
      return lionSuit(parts);
    case 'qilin':
      return qilinSuit(parts);
  }
}
