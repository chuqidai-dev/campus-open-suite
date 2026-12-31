import * as THREE from '/vendor/three/build/three.module.js';
import { createSuit } from './suit.js';

// One temporary renderer per contact sheet, one live rig at a time.
// The thumbnails come from the actual suits, including hats and accessories.
export function renderCards(cards, { angle = 0, size = 352, portrait = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const height = portrait ? size : Math.round(size * 1.14);
  renderer.setSize(size, height, false);
  const scene = new THREE.Scene();
  const fill = new THREE.HemisphereLight(0xfffffc, 0xf4e7f2, 1.7);
  const key = new THREE.DirectionalLight(0xfff1df, 2.03);
  key.position.set(-3, 6, 5);
  const rim = new THREE.DirectionalLight(0xd0edff, 1.75);
  rim.position.set(3, 3, -4);
  scene.add(fill, key, rim);
  const h = portrait ? 0.835 : 1.295,
    w = (h * size) / height;
  const cam = new THREE.OrthographicCamera(-w, w, h, -h, 0.01, 25);
  const y = portrait ? 1.55 : 1.115;
  cam.position.set(0, y + 0.76, 8);
  cam.lookAt(0, y, 0);
  try {
    for (const { id, canvas } of cards) {
      const suit = createSuit(id);
      try {
        const l = suit.limbs;
        const n = canvas.dataset.index | 0;
        const lean = ((n % 3) - 1) * 0.027;
        l.armL.rotation.set(-0.12, 0, -0.175);
        l.armR.rotation.set(-0.12, 0, 0.175);
        l.headGroup.rotation.z = lean;
        l.legL.rotation.y = 0.105;
        l.legR.rotation.y = -0.105;
        suit.root.rotation.y = angle;
        suit.animate(0.8, 0, 0);
        scene.add(suit.root);
        renderer.render(scene, cam);
        canvas.width = size;
        canvas.height = height;
        canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
      } finally {
        suit.dispose();
      }
    }
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
