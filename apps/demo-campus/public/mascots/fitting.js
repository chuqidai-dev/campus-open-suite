import {
  applyActionPose,
  applyStridePose,
  getCharacterActionMeta,
  resetNeutralPose,
} from '/packages/avatar-studio/src/character.js';
import { applyAliveIdlePose, smoothRigPoseTransition } from '/packages/avatar-studio/src/pixel-rig-motion.js';
import { createSuit } from './suit.js';
import { suits } from './collection.js';
import { renderCards } from './studio.js';

const PLUSH_POSES = new Set(['wave', 'dance', 'clap', 'bow', 'cheer', 'sit', 'laugh', 'shrug', 'sleep']);

export function mountFittingRoom({ player, controls, fpCtrl, leaveFirstPerson, initial }) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('fitting.css', import.meta.url).href;
  document.head.append(css);
  document.title = '北航人偶服 · Campus Open Suite';
  const desk = document.createElement('aside');
  desk.id = 'mascot-desk';
  desk.setAttribute('aria-label', '人偶服试穿');
  desk.innerHTML = `
    <button class="m-reopen">人偶服</button>
    <div class="m-closet">
      <div class="m-title"><strong>人偶试衣间</strong><button class="m-close" aria-label="收起试衣间" title="收起试衣间">−</button></div>
      <div class="m-summary"><button class="m-prev" aria-label="上一套" title="上一套">‹</button><div aria-live="polite"><strong></strong><small></small></div><button class="m-next" aria-label="下一套" title="下一套">›</button></div>
      <div class="m-choices" aria-label="可选人偶服"></div>
      <div class="m-tools"><button data-pose="wave">招手</button><button data-pose="dance">跳舞</button><button class="m-front">正面</button></div>
      <div class="m-footer"><button class="m-reset">脱下</button><a href="/mascots.html">图鉴</a><button class="m-roam">逛校园</button></div>
    </div>
    <div class="m-tips"><span>拖动旋转 · 滚轮缩放</span><span>WASD 移动 · Shift 跑步</span></div>`;
  document.body.append(desk);
  const find = (s) => desk.querySelector(s);
  const buttons = new Map();
  const cards = [];
  let suit,
    worn = '',
    elapsed = 0,
    speed = 0;
  let original;
  const poses = desk.querySelectorAll('[data-pose]');
  function syncProjection() {
    const cam = controls.object;
    if (cam.isOrthographicCamera) {
      const distance = cam.position.distanceTo(controls.target);
      cam.zoom = (cam.top - cam.bottom) / Math.max(1, distance * 0.65);
      cam.updateProjectionMatrix();
    }
  }
  function frameFront() {
    if (fpCtrl.isActive()) leaveFirstPerson(true);
    const p = player.position;
    const cam = controls.object;
    // Position the viewer slightly above the toy, facing the west garden.
    const yaw = 0.98;
    player.facingYaw = yaw;
    player.human.rotation.y = player.silhouette.rotation.y = yaw;
    const portrait = matchMedia('(max-width:680px) and (orientation:portrait)').matches;
    const range = portrait
      ? Math.max(6.55, 4.7 / (1 - 230 / Math.max(440, innerHeight)))
      : Math.max(4.85, (3.6 * innerHeight) / (innerWidth - 210));
    controls.target.set(p.x, p.y + (portrait ? 1.1 - (range * 0.65 * 116) / innerHeight : 1.07), p.z);
    cam.position.set(p.x + range * Math.sin(yaw), controls.target.y + 0.68, p.z + range * Math.cos(yaw));
    syncProjection();
    controls.update();
  }
  function showRoom(open) {
    document.body.classList.toggle('mascot-fitting', open);
    if (open) {
      frameFront();
      reveal();
    } else if (!fpCtrl.isActive()) {
      const p = player.position;
      controls.target.set(p.x, p.y + 1, p.z);
      const cam = controls.object;
      cam.position.set(p.x + 5.4, p.y + 4.4, p.z + 6.7);
      syncProjection();
      controls.update();
    }
  }
  function putOn(next) {
    if (fpCtrl.isActive()) leaveFirstPerson(true);
    if (next !== worn) {
      const replacement = next ? createSuit(next) : null;
      if (!suit) original = { human: player.human.visible, outline: player.silhouette.visible };
      suit?.dispose();
      suit = replacement;
      worn = next;
      if (suit) player.root.add(suit.root);
      player.human.visible = suit ? false : original.human;
      player.silhouette.visible = suit ? false : original.outline;
      player.clearAction({ silentNet: true });
      resetNeutralPose(player.human.userData.limbs);
      for (const [key, btn] of buttons) btn.setAttribute('aria-pressed', String(worn === key));
      find('.m-reset').disabled = !worn;
      const current = suits.find((item) => item.id === worn);
      find('.m-summary strong').textContent = current?.name ?? '原角色';
      find('.m-summary small').textContent = current?.school ?? '选择人偶服试穿';
      if (current) {
        const b = buttons.get(worn);
        const list = find('.m-choices');
        const top = b.offsetTop,
          bottom = top + b.offsetHeight;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
        const url = new URL(location.href);
        url.searchParams.set('mascot', worn);
        history.replaceState(null, '', url);
      }
    }
    frameFront();
  }
  for (const { id, name, school, index } of suits) {
    const button = document.createElement('button');
    const canvas = document.createElement('canvas');
    canvas.dataset.index = index;
    const caption = document.createElement('span');
    caption.textContent = name;
    button.title = name + ' · ' + school;
    button.append(canvas, caption);
    button.dataset.suit = id;
    button.onclick = () => putOn(id);
    find('.m-choices').append(button);
    cards.push({ id, canvas });
    buttons.set(id, button);
  }
  const step = (delta) => {
    const index = suits.findIndex((item) => item.id === worn);
    putOn(suits[index < 0 ? (delta < 0 ? suits.length - 1 : 0) : (index + delta + suits.length) % suits.length].id);
  };
  find('.m-prev').onclick = () => step(-1);
  find('.m-next').onclick = () => step(1);
  function reveal() {
    const selected = buttons.get(worn);
    if (selected) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  css.addEventListener('load', reveal, { once: true });
  requestAnimationFrame(() => {
    reveal();
    renderCards(cards, { size: 112, portrait: true });
  });
  for (const btn of poses) btn.onclick = () => player.setAction(btn.dataset.pose, { toggle: true, silentNet: true });
  find('.m-reset').onclick = () => putOn('');
  find('.m-front').onclick = frameFront;
  find('.m-reopen').onclick = () => showRoom(true);
  find('.m-close').onclick = find('.m-roam').onclick = () => showRoom(false);
  document.body.classList.add('mascot-fitting');
  putOn(buttons.has(initial) ? initial : 'goose');
  matchMedia('(max-width:680px) and (orientation:portrait)').addEventListener('change', () => {
    if (!fpCtrl.isActive() && document.body.classList.contains('mascot-fitting')) frameFront();
  });

  // The public demo advances position itself, without PlayerController.update().
  // Drive one pose per frame here, reusing the built-in step and gesture solvers.
  let prevAction = null,
    wasFP = false;
  function update(dt, moving, running, blocked) {
    elapsed += dt;
    const fp = fpCtrl.isActive();
    if (wasFP && !fp && document.body.classList.contains('mascot-fitting')) frameFront();
    wasFP = fp;
    const hidden = !!blocked || fp;
    if (desk.hidden !== hidden) desk.hidden = hidden;
    if (suit) {
      player.human.visible = player.silhouette.visible = false;
      suit.root.visible = !fp;
      suit.root.rotation.y = player.facingYaw;
    } else {
      player.silhouette.rotation.y = player.human.rotation.y;
    }
    if (moving && player.activeAction) player.clearAction({ silentNet: true });
    const code = player.activeAction;
    if (code !== prevAction) {
      if (!code && !suit) resetNeutralPose(player.human.userData.limbs);
      for (const b of poses) b.setAttribute('aria-pressed', String(b.dataset.pose === code));
      prevAction = code;
    }
    const limbs = suit ? suit.limbs : player.human.userData.limbs;
    if (moving) applyStridePose(limbs, player.walkPhase, running ? 0.85 : 0.58, running);
    else if (code) {
      player.actionTime += dt;
      // Prop-heavy actions depend on the normal avatar's hand slots.
      if (!suit || PLUSH_POSES.has(code)) {
        applyActionPose(limbs, code, player.actionTime, { seatMode: player.actionSeatMode, isSilhouette: !!suit });
      } else applyAliveIdlePose(limbs, elapsed);
      const meta = getCharacterActionMeta(code);
      if (meta && !meta.loop && player.actionTime >= meta.duration) player.clearAction({ silentNet: true });
    } else applyAliveIdlePose(limbs, elapsed);
    if (suit) {
      if (code === 'wave') {
        // The wider plush head needs more lateral clearance than a human face.
        limbs.armR.rotation.set(-0.45, 0, 1.81 + Math.sin(player.actionTime * 9) * 0.15);
        limbs.forearmR.rotation.set(-0.13, 0, 0.31 + Math.cos(player.actionTime * 9) * 0.22);
      }
      speed += ((moving ? (running ? 1 : 0.58) : 0) - speed) * (1 - Math.exp(-9 * dt));
      suit.animate(elapsed, player.walkPhase || 0, speed);
    }
    smoothRigPoseTransition(limbs, dt, { rate: 25 });
  }
  return { update, syncProjection };
}
