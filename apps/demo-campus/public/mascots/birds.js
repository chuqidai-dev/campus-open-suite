// Keep flight feathers on the arm bones so the wings fold with each pose.
function wings({ pad, limbs }, shades, width) {
  for (const side of [-1, 1]) {
    const arm = side < 0 ? limbs.armL : limbs.armR;
    const wrist = side < 0 ? limbs.forearmL : limbs.forearmR;
    for (let i = 0; i < 3; i++) {
      pad(
        wrist,
        shades[i],
        side * (0.073 + i * width),
        -0.16 + i * 0.052,
        0.045 - i * 0.043,
        0.107,
        0.265,
        0.132,
        2.1,
        side * (0.16 + i * 0.19),
        -0.22,
      );
    }
    pad(arm, shades[0], side * 0.092, -0.103, 0, 0.118, 0.285, 0.234, 2.1, side * 0.31);
  }
}

function goose(rig) {
  const { pad, bob, headGroup: head, upperBody: chest } = rig;
  const white = '#fffaf0';
  const orange = '#ff8b31';
  // The raised knob, broad flat bill and two nostrils distinguish the goose.
  pad(head, '#ec6920', 0, 0.205, 0.47, 0.226, 0.087, 0.21, 2.35);
  pad(head, '#9c4124', 0, 0.241, 0.482, 0.261, 0.046, 0.214, 2.65);
  pad(head, orange, 0, 0.276, 0.48, 0.294, 0.101, 0.235, 2.45);
  pad(head, '#ff7a23', 0, 0.324, 0.427, 0.148, 0.161, 0.151, 2.2);
  for (const s of [-1, 1]) {
    pad(head, '#a54822', s * 0.066, 0.314, 0.527, 0.021, 0.015, 0.033);
    pad(head, white, s * 0.058, 0.788, 0.033, 0.101, 0.155, 0.141, 2.13, 0.69);
    pad(chest, white, s * 0.058, 0.027, -0.254, 0.178, 0.184, 0.261, 2.22, -s * 0.26);
  }
  wings(rig, [white, '#e2e8ec', '#f7f4eb'], 0.038);
  pad(chest, '#ed5d25', 0, 0.364, 0, 0.634, 0.113, 0.546, 2.49, 0.077);
  pad(chest, orange, 0, 0.424, 0, 0.64, 0.126, 0.548, 2.46, -0.071);
  const scarf = bob(chest, 'scarf', 0.103, 0.368, 0.275, 0.235, 0.095);
  pad(scarf, '#f77723', 0, -0.174, 0, 0.125, 0.386, 0.066, 3.1);
  pad(scarf, orange, 0, -0.006, 0.021, 0.143, 0.137, 0.081, 2.45, 0.3);
  for (const y of [-0.246, -0.309]) pad(scarf, '#ffcf66', 0, y, 0, 0.13, 0.03, 0.071, 3.25);
  for (const x of [-0.043, 0, 0.043]) pad(scarf, orange, x, -0.371, 0, 0.032, 0.082, 0.042);
}

function penguin(rig) {
  const { pad, bob, headGroup: head, upperBody: chest } = rig;
  const cobalt = '#204fa8';
  pad(head, '#344761', 0, 0.245, 0.429, 0.119, 0.054, 0.107, 2.36);
  pad(head, '#697f99', 0, 0.268, 0.439, 0.148, 0.071, 0.123, 2.12);
  // Swept lock on the outside of the glasses.
  const lock = bob(head, 'forelock', -0.392, 0.581, 0.117, 0, 0.104);
  pad(lock, cobalt, -0.038, -0.019, 0, 0.267, 0.117, 0.154, 2.1, 0.13);
  pad(lock, cobalt, -0.155, 0.027, 0, 0.094, 0.174, 0.119, 2.1, 0.48, 0.25);
  pad(lock, '#3268bf', -0.161, 0.103, 0, 0.064, 0.117, 0.084, 2.2, -0.34, 0.51);
  for (const s of [-1, 1]) {
    pad(chest, '#ffbd3e', s * 0.117, 0.23, 0.258, 0.115, 0.035, 0.034, 2.25);
    pad(chest, '#ffd358', s * 0.117, 0.23, 0.262, 0.037, 0.143, 0.038, 2.3);
    pad(chest, '#ffcc50', s * 0.174, 0.151, 0.232, 0.042, 0.042, 0.043, 3.2, Math.PI / 4);
    pad(chest, '#1a3f82', s * 0.058, -0.022, -0.232, 0.155, 0.191, 0.171, 2.3, s * 0.18);
  }
  wings(rig, [cobalt, '#234a9a', '#173c80'], 0.023);
}

function eagle(rig) {
  const { pad, bob, headGroup: head, upperBody: chest } = rig;
  const gold = '#ffc54f';
  pad(head, '#a65622', 0, 0.199, 0.471, 0.213, 0.061, 0.183, 2.5);
  pad(head, gold, 0, 0.265, 0.476, 0.284, 0.166, 0.233, 2.48, 0, 0.16);
  pad(head, '#ffb237', 0, 0.219, 0.554, 0.188, 0.136, 0.113, 2.38, 0, -0.34);
  const plume = bob(head, 'plume', 0, 0.765, 0.013, -0.14, 0.13);
  for (const s of [-1, 1]) {
    pad(head, '#814621', s * 0.056, 0.301, 0.577, 0.023, 0.025, 0.018);
    pad(plume, gold, s * 0.061, 0.063, 0, 0.074, s < 0 ? 0.21 : 0.167, 0.071, 2.1, -s * 0.97);
    pad(chest, '#623e2f', s * 0.071, -0.017, -0.234, 0.154, 0.236, 0.163, 2.14, s * 0.31);
  }
  // The cream feather collar hangs over the brown chest in scallops.
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const y = 0.385 + (i % 2) * 0.033;
    pad(chest, '#fffaf1', 0.224 * Math.sin(a), y, 0.211 * Math.cos(a), 0.167, 0.233, 0.151, 2.15);
  }
  wings(rig, ['#986440', '#73442e', '#523123'], 0.051);
}

function bird(rig) {
  const { pad, bob, headGroup: head, upperBody: chest } = rig;
  const blue = '#598ada';
  pad(head, '#8e4142', 0, 0.241, 0.427, 0.134, 0.139, 0.069, 2.35, 0, -0.21);
  pad(head, '#fb8066', 0, 0.223, 0.456, 0.099, 0.079, 0.057, 2.12);
  pad(head, '#fb9f41', 0, 0.294, 0.444, 0.157, 0.051, 0.086, 2.23);
  const tuft = bob(head, 'tuft', 0, 0.758, 0.071, 0.03, 0.11);
  pad(tuft, '#ffc954', -0.074, 0.095, 0, 0.067, 0.204, 0.076, 2.3, 0.94);
  pad(tuft, '#ffb138', -0.185, 0.127, 0, 0.062, 0.136, 0.072, 2.2, -0.88, -0.3);
  pad(tuft, '#ffd46a', 0.012, 0.072, 0, 0.067, 0.142, 0.076, 2.3, -0.15);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    pad(
      chest,
      i % 2 ? '#94cbee' : '#aedefa',
      Math.sin(a) * 0.252,
      0.388,
      Math.cos(a) * 0.235,
      0.16,
      0.159,
      0.157,
      2.07,
    );
  }
  pad(chest, '#ffda75', 0, 0.104, 0.244, 0.295, 0.291, 0.091, 2.21);
  for (let i = -1; i <= 1; i++)
    pad(chest, i ? blue : '#a3caf5', i * 0.093, 0.053, -0.273, 0.143, 0.139, 0.289, 2.17, -i * 0.39);
  wings(rig, ['#b4dafa', '#719ee7', '#406abf'], 0.065);
}

function monkey({ pad, joint, headGroup: head, upperBody: chest }) {
  const blue = '#24428d',
    navy = '#162c55',
    sky = '#5bdeef';
  pad(head, blue, -0.026, 0.792, 0.015, 0.13, 0.219, 0.16, 2.23, -0.28, 0.39);
  pad(head, blue, 0.066, 0.784, 0.02, 0.097, 0.185, 0.132, 2.2, -0.76, 0.31);
  pad(head, navy, 0, 0.562, 0, 0.972, 0.109, 0.813, 2.35);
  const goggles = joint(head, 'goggles', 0, 0.665, 0.312);
  goggles.rotation.x = -0.55;
  pad(goggles, '#7085ad', 0, -0.014, 0, 0.64, 0.15, 0.113, 2.6);
  for (const s of [-1, 1]) {
    pad(head, blue, s * 0.479, 0.417, 0.002, 0.244, 0.251, 0.187, 2.08);
    pad(head, '#85b6e0', s * 0.497, 0.42, 0.072, 0.126, 0.146, 0.07, 2.11);
    pad(head, '#f58254', s * 0.426, 0.655, 0.012, 0.106, 0.283, 0.116, 2.25, -s * 0.67, 0.51);
    pad(head, '#ffcb66', s * 0.484, 0.572, 0.01, 0.081, 0.252, 0.108, 2.27, -s * 0.91, 0.52);
    const x = s * 0.157;
    pad(goggles, navy, x, 0, 0.018, 0.31, 0.278, 0.158, 2.31);
    pad(goggles, '#7e96b6', x, 0, 0.074, 0.271, 0.236, 0.084, 2.21);
    pad(goggles, '#b9dbf5', x, 0, 0.106, 0.222, 0.192, 0.048, 2.16);
    pad(goggles, '#fff6e5', x - 0.025, 0.003, 0.13, 0.023, 0.152, 0.012, 2.5, -0.49);
    pad(goggles, '#effcff', x + 0.014, 0.011, 0.13, 0.011, 0.127, 0.012, 2.5, -0.49);
  }
  pad(chest, '#2160ba', 0, 0.374, 0, 0.66, 0.147, 0.585, 2.39);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.082,
      z = 0.294 - 0.012 * i * i;
    pad(chest, sky, x, 0.369, z, 0.046, 0.092, 0.026, 3.34);
    if (i % 2) pad(chest, navy, x, 0.369, z + 0.011, 0.016, 0.056, 0.016, 3.34);
  }
  // Loop the tail beside the hip, leaving the arms free during the run cycle.
  const tail = joint(chest, 'tail', 0, 0.01, -0.267);
  const path = [
    [0, 0],
    [0.15, -0.132],
    [0.366, -0.159],
    [0.523, -0.083],
    [0.603, 0.072],
    [0.601, 0.222],
    [0.528, 0.316],
    [0.425, 0.309],
    [0.381, 0.227],
    [0.418, 0.168],
  ];
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      [u, v] = path[i];
    const size = 0.116 - i * 0.003;
    pad(
      tail,
      i >= path.length - 2 ? '#fff9ef' : blue,
      (x + u) / 2,
      (y + v) / 2,
      -0.058,
      size,
      Math.hypot(u - x, v - y) + size * 0.79,
      size,
      2.36,
      Math.atan2(x - u, v - y),
    );
  }
}

const details = { goose, penguin, eagle, bird, monkey };

export function detail(rig) {
  details[rig.id]?.(rig);
}
