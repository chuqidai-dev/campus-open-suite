import * as THREE from '../../../../vendor/three/build/three.module.js';
import {
  AGENTS,
  AGENT_LIST,
  AI_DIFFICULTIES,
  ARMOR_ITEMS,
  SHOOTER_MODES,
  WEAPONS,
  WEAPON_LIST,
} from './shooter-config.js';
import { SHOOTER_MAPS, SHOOTER_MAP_LIST } from './shooter-maps.js';

/**
 * 《航迹协议 · BUAA VALOR》全套 UI 层（FF 现代扁平青石暖金 × 战术竞技风格）
 * 包含：3D 校园高空俯瞰大厅、局内动态准星、2.5× 光学狙击镜、实时旋转战术小地图雷达、
 *       击杀播报、血甲与技能槽、B 键军械库买枪面板、Tab 战绩板、ESC 暂停菜单与移动端触控层
 */

const SHOOTER_STYLE_ID = 'buaa-shooter-styles';

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(SHOOTER_STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = SHOOTER_STYLE_ID;
  st.textContent = `
#buaa-shooter-root {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  right: var(--vc-blade-reserve, 0px);
  z-index: 42;
  pointer-events: none;
  font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
  color: #eaf6fc;
  user-select: none;
  -webkit-user-select: none;
}
#buaa-shooter-root.in-match {
  right: 0;
  z-index: 120;
}
#buaa-shooter-root * { box-sizing: border-box; }
#buaa-shooter-root[hidden] { display: none !important; }

/* ====== 3D 高空鸟瞰 + 右侧「无畏北航社团」社区论坛模板 UI（与社区 .vc-rail / .vc-sidebar / .vc-main 100% 同源） ====== */
.sh-lobby {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: stretch;
  pointer-events: none;
}
.sh-lobby[hidden] { display: none !important; }

.sh-stage-pane {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: flex-start;
  padding: 14px 16px;
  pointer-events: none;
  overflow: hidden;
}
.sh-stage-topbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  pointer-events: auto;
}
.sh-stage-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  background: rgba(10, 22, 33, 0.86);
  border: 1px solid rgba(148, 198, 224, 0.34);
  border-left: 2px solid #e6c268;
  border-radius: 3px;
  font-size: 12px;
  font-weight: 700;
  color: #eaf6fc;
}
.sh-stage-pill small {
  color: #9dc2d6;
  font-weight: 500;
}
.sh-stage-foot {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  max-width: 100%;
  padding: 6px 12px;
  background: rgba(10, 21, 31, 0.80);
  border: 1px solid rgba(154, 214, 238, 0.24);
  border-radius: 3px;
  font-size: 11px;
  color: #a9cadc;
  pointer-events: auto;
}
.sh-stage-foot strong { color: #e6c268; font-weight: 700; }

/* 与虚拟社区同款的极简收起拉耳（零内边距 + 矢量 SVG 严格水平垂直居中） */
.sh-edge-toggle {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 58px;
  padding: 0;
  margin: 0;
  background: rgba(11, 26, 39, 0.90);
  border: 1px solid rgba(154, 214, 238, 0.34);
  border-right: none;
  border-radius: 5px 0 0 5px;
  color: #bfe6f8;
  cursor: pointer;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
.sh-edge-toggle svg {
  display: block;
  width: 9px;
  height: 14px;
  transition: transform 0.18s ease;
}
.sh-edge-toggle.collapsed svg {
  transform: rotate(180deg);
}
.sh-edge-toggle:hover {
  background: rgba(24, 62, 86, 0.95);
  color: #ffffff;
}

/* 右侧 Discord/论坛官方频道三栏壳体（精确复用社区同色板 #081520 / #0e2232 / #122839） */
.sh-forum-shell {
  position: relative;
  flex: none;
  width: min(690px, max(460px, 52%));
  max-width: 100%;
  height: 100%;
  display: flex;
  background: #0d1f2d;
  border-left: 1px solid rgba(154, 214, 238, 0.24);
  box-shadow: -10px 0 32px rgba(4, 12, 20, 0.45);
  pointer-events: auto;
  overflow: hidden;
  transition: width 0.2s ease;
}
.sh-forum-shell.main-closed {
  width: 244px;
}
.sh-forum-shell.main-closed .sh-vc-main {
  display: none;
}
.sh-lobby.panel-collapsed .sh-forum-shell {
  width: 0;
  border-left: none;
}

/* 栏 1：社区徽章轨 (.vc-rail 同款) */
.sh-vc-rail {
  flex: none;
  width: 60px;
  background: #081520;
  border-right: 1px solid rgba(154, 214, 238, 0.16);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 4px;
  gap: 8px;
}
.sh-rail-btn {
  position: relative;
  width: 46px;
  height: 44px;
  border-radius: 8px;
  border: 1px solid rgba(154, 214, 238, 0.24);
  background: #102536;
  color: #cfe8f6;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
}
.sh-rail-btn:hover {
  background: #173850;
  border-color: #52c8f2;
  color: #ffffff;
}
.sh-rail-btn.active {
  background: linear-gradient(145deg, #1b6d96, #134a6b);
  border-color: #e6c268;
  color: #ffffff;
}
.sh-rail-btn.active::before {
  content: '';
  position: absolute;
  left: -6px;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 2px;
  background: #e6c268;
}
.sh-rail-btn.game {
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 8px;
  padding: 0;
  background: transparent;
  overflow: hidden;
  transition: transform 0.14s ease, filter 0.14s ease;
}
.sh-rail-btn.game:hover {
  background: transparent;
  filter: brightness(1.12);
  transform: translateY(-1px);
}
.sh-rail-btn.game.active {
  background: transparent;
  box-shadow: 0 0 0 1.5px #e6c268;
}
.sh-rail-btn.game svg {
  width: 100%;
  height: 100%;
  display: block;
}
.sh-rail-lbl {
  font-size: 10px;
  color: #8cb5ca;
  text-align: center;
  margin-top: -4px;
  font-weight: 700;
}
.sh-rail-div {
  width: 28px;
  height: 1px;
  background: rgba(154, 214, 238, 0.18);
  margin: 2px 0;
}
.sh-stage-topleft {
  position: absolute;
  top: calc(var(--sa-t, 0px) + 12px);
  left: calc(var(--sa-l, 0px) + 12px);
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
}
.sh-rail-clubs {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  width: 100%;
  max-height: 240px;
  overflow-y: auto;
  scrollbar-width: none;
}
.sh-rail-clubs::-webkit-scrollbar { display: none; }
.sh-rail-club-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.sh-rail-btn.add {
  border: 1px dashed rgba(88, 201, 138, 0.52);
  color: #7ee8ab;
  background: rgba(16, 42, 46, 0.72);
  font-size: 18px;
}
.sh-rail-btn.add:hover {
  border-color: #5ce69a;
  background: rgba(24, 66, 66, 0.9);
  color: #ffffff;
}
.sh-rail-spacer { flex: 1; }
.sh-rail-tool {
  position: relative;
  width: 44px;
  height: 36px;
  border-radius: 8px;
  border: 1px solid rgba(154, 214, 238, 0.24);
  background: #102536;
  color: #cfe8f6;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
  display: grid;
  place-items: center;
}
.sh-rail-tool.friends:hover { border-color: #5ce69a; color: #9dffca; background: #133936; }
.sh-rail-tool.profile:hover { border-color: #e6c268; color: #fae09a; background: #2c2d23; }
.sh-rail-tool.vh:hover { border-color: #52c8f2; color: #ffffff; background: #143a54; }
.sh-rail-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 15px;
  height: 15px;
  padding: 0 3px;
  border-radius: 99px;
  background: #e05263;
  color: #ffffff;
  font-size: 9px;
  font-weight: 800;
  display: grid;
  place-items: center;
}
.sh-rail-dot {
  position: absolute;
  bottom: 3px;
  right: 3px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #52f29c;
  border: 1px solid #081520;
}
.sh-vd-members {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 92px;
  overflow-y: auto;
  padding: 2px 0;
}
.sh-bm-btn.voice-on {
  background: rgba(22, 92, 66, 0.92);
  border-color: #52f29c;
  color: #d6ffea;
}

/* 栏 2：无畏北航社团频道 + 语音频道侧栏 (.vc-sidebar 同款) */
.sh-vc-sidebar {
  flex: none;
  width: 184px;
  background: #0e2232;
  border-right: 1px solid rgba(154, 214, 238, 0.16);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.sh-vc-sb-head {
  padding: 10px 10px 9px;
  border-bottom: 1px solid rgba(154, 214, 238, 0.16);
  background: rgba(8, 22, 33, 0.62);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.sh-vc-club-row {
  display: flex;
  align-items: center;
  gap: 7px;
}
.sh-vc-club-mono {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}
.sh-vc-club-mono svg {
  width: 100%;
  height: 100%;
  display: block;
}
.sh-vc-club-name {
  font-size: 13.5px;
  font-weight: 800;
  color: #eef9ff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-official-pill {
  flex-shrink: 0;
  font-size: 9.5px;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(230, 194, 104, 0.18);
  border: 1px solid rgba(230, 194, 104, 0.56);
  color: #f3d789;
  letter-spacing: 0.3px;
}
.sh-vc-official-note {
  font-size: 10px;
  color: #82adc4;
  line-height: 1.3;
  letter-spacing: 0.2px;
}
.sh-net-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  font-size: 10.5px;
  font-weight: 700;
  border-radius: 3px;
  background: rgba(154, 178, 194, 0.14);
  border: 1px solid rgba(154, 178, 194, 0.34);
  color: #a8c7d8;
  width: fit-content;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sh-net-pill.online {
  background: rgba(82, 242, 156, 0.14);
  border-color: rgba(82, 242, 156, 0.50);
  color: #8fffc5;
}
.sh-vc-sb-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 7px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  scrollbar-width: thin;
  scrollbar-color: rgba(82, 200, 242, 0.28) transparent;
}
.sh-vc-sb-sec {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sh-vc-sb-label {
  font-size: 10.5px;
  font-weight: 700;
  color: #7ca8be;
  letter-spacing: 0.4px;
  padding: 2px 6px 3px;
}
.sh-vc-ch-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #b4d4e6;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.sh-vc-ch-item:hover {
  background: rgba(34, 82, 114, 0.46);
  color: #eef9ff;
}
.sh-vc-ch-item.active {
  background: rgba(32, 102, 138, 0.62);
  color: #ffffff;
  font-weight: 800;
}
.sh-vc-ch-badge {
  flex: none;
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 99px;
  background: rgba(82, 200, 242, 0.22);
  color: #8ee4ff;
}
.sh-vc-ch-badge.gold {
  background: rgba(230, 194, 104, 0.26);
  color: #ffe294;
}
.sh-vc-create-room-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 7px 9px;
  margin: 2px 0 6px;
  background: rgba(230, 194, 104, 0.16);
  border: 1px solid rgba(230, 194, 104, 0.62);
  border-left: 3px solid #e6c268;
  border-radius: 4px;
  color: #ffe7a3;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.3px;
  cursor: pointer;
}
.sh-vc-create-room-btn:hover,
.sh-vc-create-room-btn.active {
  background: #e6c268;
  border-color: #f7dc92;
  color: #0b1824;
}
.sh-vc-create-room-btn[hidden] {
  display: none !important;
}
.sh-vc-sb-sec-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 2px 4px 4px;
}
.sh-vc-sb-icon-btn {
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid rgba(154, 214, 238, 0.24);
  border-radius: 3px;
  background: rgba(16, 37, 54, 0.8);
  color: #9ecae0;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  display: grid;
  place-items: center;
}
.sh-vc-sb-icon-btn:hover {
  border-color: #52c8f2;
  color: #ffffff;
  background: #173a52;
}
.sh-sb-room-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sh-sb-rooms-empty {
  padding: 8px 6px;
  font-size: 11px;
  color: #7ca4ba;
  text-align: center;
  border: 1px dashed rgba(148, 198, 224, 0.20);
  border-radius: 4px;
  background: rgba(9, 21, 32, 0.45);
}
.sh-sb-room-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 7px;
  border: 1px solid rgba(148, 198, 224, 0.16);
  border-left: 2px solid #52c8f2;
  border-radius: 4px;
  background: rgba(16, 36, 52, 0.72);
  color: #d6edf8;
  cursor: pointer;
  text-align: left;
}
.sh-sb-room-item:hover {
  background: rgba(26, 66, 94, 0.78);
  border-color: rgba(82, 200, 242, 0.55);
  color: #ffffff;
}
.sh-sb-room-item.playing {
  border-left-color: #e6c268;
}
.sh-sb-room-item.active {
  background: rgba(32, 102, 138, 0.68);
  border-color: rgba(230, 194, 104, 0.72);
  border-left: 3px solid #e6c268;
  color: #ffffff;
}
.sh-sb-room-item:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}
.sh-sb-room-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #52f29c;
  flex-shrink: 0;
}
.sh-sb-room-item.playing .sh-sb-room-dot {
  background: #e6c268;
}
.sh-sb-room-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sh-sb-room-name {
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-sb-room-meta {
  font-size: 10px;
  color: #8bb6cc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-sb-room-cnt {
  flex: none;
  font-size: 10px;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 99px;
  background: rgba(82, 200, 242, 0.20);
  color: #96e6ff;
}
.sh-sb-room-item.active .sh-sb-room-cnt {
  background: rgba(230, 194, 104, 0.28);
  color: #ffe399;
}

/* 社团语音频道项 + 实时在线成员列表（Discord 风格） */
.sh-vc-voice-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: #a9cee2;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.sh-vc-voice-item:hover {
  background: rgba(34, 82, 114, 0.46);
  color: #ffffff;
}
.sh-vc-voice-item.joined {
  background: rgba(32, 110, 88, 0.34);
  border-color: rgba(82, 242, 156, 0.45);
  color: #b4ffd8;
  font-weight: 800;
}
.sh-vc-voice-item.room-ch {
  color: #ffe294;
}
.sh-vc-voice-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #5b859c;
  flex-shrink: 0;
}
.sh-vc-voice-item.joined .sh-vc-voice-dot {
  background: #52f29c;
  box-shadow: 0 0 6px rgba(82, 242, 156, 0.8);
}
.sh-vc-voice-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-vc-voice-cnt {
  font-size: 10px;
  color: #7ca8be;
  font-weight: 700;
}
.sh-vc-voice-members {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 2px 4px 4px 18px;
}
.sh-vc-vm-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #b9d8e8;
  padding: 2px 5px;
  border-radius: 4px;
}
.sh-vc-vm-row.speaking {
  background: rgba(82, 242, 156, 0.14);
  color: #eafff4;
  font-weight: 700;
}
.sh-vc-vm-ring {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4e7a90;
  flex-shrink: 0;
}
.sh-vc-vm-row.speaking .sh-vc-vm-ring {
  background: #52f29c;
  box-shadow: 0 0 0 2px rgba(82, 242, 156, 0.35);
}
.sh-vc-vm-row.muted .sh-vc-vm-ring {
  background: #e06c75;
}
.sh-vc-vm-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-vc-vm-tag {
  font-size: 9.5px;
  color: #ff9aa4;
  font-weight: 700;
}

/* 底部语音连接控制条（Discord 同款） */
.sh-voice-dock {
  flex: none;
  padding: 8px 8px 9px;
  background: #091824;
  border-top: 1px solid rgba(154, 214, 238, 0.18);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sh-vd-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
}
.sh-vd-state {
  font-weight: 800;
  color: #8bb5ca;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-vd-state.on { color: #78f5b2; }
.sh-vd-meter {
  width: 100%;
  height: 4px;
  border-radius: 99px;
  background: rgba(25, 56, 78, 0.9);
  overflow: hidden;
}
.sh-vd-meter-fill {
  height: 100%;
  width: 0%;
  background: #52f29c;
  transition: width 0.08s linear;
}
.sh-vd-btns {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
}
.sh-vd-btn {
  padding: 5px 4px;
  border-radius: 4px;
  border: 1px solid rgba(148, 198, 224, 0.30);
  background: #122a3c;
  color: #d8eef8;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.sh-vd-btn:hover { background: #1a3d56; border-color: #52c8f2; }
.sh-vd-btn.active { background: #1d6d4e; border-color: #52f29c; color: #ffffff; }
.sh-vd-btn.muted { background: #5a242c; border-color: #e06c75; color: #ffd4d8; }
.sh-vd-btn.danger { background: #6b242c; border-color: #ff6b82; color: #ffffff; }
.sh-vd-btn.join-full {
  grid-column: 1 / -1;
  background: #164f6c;
  border-color: rgba(82, 200, 242, 0.65);
  color: #eef9ff;
  padding: 6px 8px;
}
.sh-vd-btn.join-full:hover { background: #1d688d; }

/* 栏 3：无畏北航社团主内容区 (.vc-main 同款) */
.sh-vc-main {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #122839;
  overflow: hidden;
}
.sh-vc-main-head {
  flex: none;
  padding: 10px 14px;
  border-bottom: 1px solid rgba(154, 214, 238, 0.18);
  background: rgba(11, 27, 40, 0.78);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.sh-vc-head-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sh-vc-head-title {
  font-size: 14.5px;
  font-weight: 800;
  color: #f4fbff;
}
.sh-vc-head-sub {
  font-size: 11px;
  color: #8cb6cc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-vc-main[data-club-ch="create"] [data-ch-view]:not([data-ch-view="create"]),
.sh-vc-main[data-club-ch="room"] [data-ch-view]:not([data-ch-view="room"]) {
  display: none !important;
}
.sh-ch-view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.sh-ch-view[hidden],
.sh-room-view[hidden],
.sh-hud-voice[hidden] {
  display: none !important;
}

.sh-brand-sub {
  font-size: 11.5px;
  color: #b7d2e2;
  line-height: 1.45;
}
.sh-parallel-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  width: fit-content;
  padding: 2px 8px;
  font-size: 10.5px;
  color: #e6c268;
  background: rgba(230, 194, 104, 0.12);
  border: 1px solid rgba(230, 194, 104, 0.42);
  border-radius: 2px;
}

/* 联机房间列表（内置于「联机开黑房」频道顶部） */
.sh-rooms-panel {
  display: flex;
  flex-direction: column;
  background: rgba(11, 24, 36, 0.88);
  border: 1px solid rgba(82, 200, 242, 0.30);
  border-radius: 4px;
  padding: 9px 10px;
}
.sh-rooms-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  margin-bottom: 6px;
  border-bottom: 1px solid rgba(82, 200, 242, 0.18);
}
.sh-rooms-title {
  font-size: 12.5px;
  font-weight: 800;
  color: #f4fbff;
  display: flex;
  align-items: center;
  gap: 6px;
}
.sh-rooms-badge {
  font-size: 10px;
  font-weight: 800;
  color: #0b1824;
  background: #52c8f2;
  border-radius: 2px;
  padding: 1px 6px;
}
.sh-rooms-create-btn {
  flex: none;
  padding: 4px 10px;
  background: #e6c268;
  border: 1px solid #f7dc92;
  border-radius: 3px;
  color: #0b1824;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
}
.sh-rooms-create-btn:hover {
  background: #f2cf78;
}
.sh-create-sec {
  padding: 9px 10px;
  background: rgba(11, 24, 36, 0.88);
  border: 1px solid rgba(230, 194, 104, 0.30);
  border-radius: 4px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.sh-create-sec.flash {
  border-color: #e6c268;
  box-shadow: 0 0 0 1px rgba(230, 194, 104, 0.55);
}
.sh-rooms-list {
  max-height: 172px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 2px;
}
.sh-rooms-empty {
  padding: 10px;
  text-align: left;
  font-size: 11.5px;
  color: #9ec0d4;
  line-height: 1.5;
  background: rgba(10, 21, 31, 0.65);
  border: 1px dashed rgba(82, 200, 242, 0.26);
  border-radius: 3px;
}
.sh-room-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  background: rgba(16, 35, 50, 0.90);
  border: 1px solid rgba(82, 200, 242, 0.34);
  border-left: 3px solid #52c8f2;
  border-radius: 3px;
}
.sh-room-card.playing { border-left-color: #e6c268; }
.sh-room-meta { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
.sh-room-row1 { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.sh-room-code {
  font-size: 11px;
  font-weight: 900;
  color: #e6c268;
  background: rgba(230, 194, 104, 0.16);
  border: 1px solid rgba(230, 194, 104, 0.42);
  padding: 0 5px;
  border-radius: 2px;
}
.sh-room-name {
  font-size: 13px;
  font-weight: 800;
  color: #f4fbff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-room-st {
  font-size: 10px;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 2px;
  background: rgba(82, 242, 156, 0.18);
  color: #8fffc5;
}
.sh-room-st.playing {
  background: rgba(255, 200, 87, 0.22);
  color: #ffe291;
}
.sh-room-vis {
  font-size: 10px;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 2px;
  white-space: nowrap;
}
.sh-room-vis.pub {
  background: rgba(82, 200, 242, 0.14);
  border: 1px solid rgba(82, 200, 242, 0.34);
  color: #9be5ff;
}
.sh-room-vis.lock {
  background: rgba(230, 194, 104, 0.18);
  border: 1px solid rgba(230, 194, 104, 0.58);
  color: #f5d88a;
}
.sh-room-card.locked { border-left-color: #e6c268; }
.sh-btn-join.locked {
  background: #22445a;
  border-color: rgba(230, 194, 104, 0.72);
  color: #fae19c;
}
.sh-btn-join.locked:hover {
  background: #2b5672;
  border-color: #f4d684;
  color: #ffffff;
}
.sh-input-row {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 6px;
  margin-bottom: 7px;
}

/* 密码房解锁弹窗（内嵌于无畏北航官方频道面板内） */
.sh-pw-modal {
  position: absolute;
  inset: 0;
  z-index: 24;
  background: rgba(5, 13, 21, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
}
.sh-pw-modal[hidden] { display: none !important; }
.sh-pw-card {
  width: min(350px, 100%);
  background: #0e2232;
  border: 1px solid rgba(230, 194, 104, 0.62);
  border-top: 2px solid #e6c268;
  border-radius: 4px;
  padding: 14px 15px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  box-shadow: 0 12px 32px rgba(2, 8, 14, 0.62);
}
.sh-pw-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sh-pw-title {
  font-size: 14px;
  font-weight: 800;
  color: #f4fbff;
}
.sh-pw-sub {
  font-size: 11.5px;
  color: #9dc2d6;
  line-height: 1.45;
}
.sh-pw-field {
  display: flex;
  gap: 6px;
}
.sh-pw-field .sh-bm-btn {
  flex-shrink: 0;
  white-space: nowrap;
}
.sh-pw-err {
  font-size: 11.5px;
  font-weight: 700;
  color: #ff9ba6;
  background: rgba(180, 48, 62, 0.22);
  border: 1px solid rgba(255, 120, 138, 0.48);
  border-radius: 3px;
  padding: 5px 8px;
}
.sh-pw-err[hidden] { display: none !important; }
.sh-pw-actions {
  display: flex;
  justify-content: flex-end;
  gap: 7px;
  margin-top: 2px;
}
.sh-room-row2 { font-size: 11px; color: #a7c9dd; display: flex; gap: 8px; flex-wrap: wrap; }
.sh-room-players { font-size: 10.5px; color: #7ecae8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sh-btn-join {
  flex-shrink: 0;
  padding: 7px 12px;
  background: #1a7ba4;
  border: 1px solid #52c8f2;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  border-radius: 3px;
  cursor: pointer;
}
.sh-btn-join:hover { background: #2292c2; }
.sh-btn-join.hot { background: #e6c268; border-color: #f7dc92; color: #0b1824; }
.sh-btn-join:disabled { opacity: 0.45; cursor: not-allowed; }

.sh-input {
  width: 100%;
  padding: 7px 10px;
  background: rgba(14, 30, 44, 0.92);
  border: 1px solid rgba(82, 200, 242, 0.38);
  border-radius: 3px;
  color: #f4fbff;
  font-size: 12.5px;
  outline: none;
  user-select: text;
  -webkit-user-select: text;
}
.sh-input:focus { border-color: #e6c268; }
.sh-input::placeholder { color: #779eb4; }

/* ====== 等待房间界面（无缝内嵌于「无畏北航社团」主栏，保留左侧 3D 鸟瞰与社团语音频道！） ====== */
.sh-room-view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: auto;
}
.sh-room-view[hidden] { display: none !important; }
.sh-room-shell {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.sh-rv-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 13px;
  border-bottom: 1px solid rgba(82, 200, 242, 0.22);
  background: rgba(10, 23, 34, 0.85);
  flex-wrap: wrap;
}
.sh-rv-title-grp { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.sh-rv-title { font-size: 14.5px; font-weight: 800; color: #f4fbff; }
.sh-rv-sub { font-size: 11px; color: #9ec0d4; width: 100%; }
.sh-rv-actions { display: flex; align-items: center; gap: 6px; }
.sh-rv-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 13px;
  overflow-y: auto;
}
.sh-rv-left {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.sh-teams-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.sh-team-box {
  background: rgba(11, 24, 36, 0.86);
  border: 1px solid rgba(82, 200, 242, 0.24);
  border-radius: 3px;
  padding: 7px 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.sh-team-box.atk { border-top: 2px solid #ff6b82; }
.sh-team-box.def { border-top: 2px solid #52d6ff; }
.sh-team-hd {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 800;
}
.sh-team-hd.atk { color: #ff8598; }
.sh-team-hd.def { color: #6be0ff; }
.sh-slot-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  background: rgba(19, 39, 56, 0.78);
  border: 1px solid rgba(98, 152, 182, 0.22);
  border-radius: 3px;
  font-size: 12px;
}
.sh-slot-row.human { border-color: rgba(82, 200, 242, 0.55); background: rgba(22, 54, 78, 0.72); }
.sh-slot-row.me { border-color: #e6c268; box-shadow: inset 2px 0 0 #e6c268; }
.sh-slot-row.ai { opacity: 0.72; }
.sh-slot-info { min-width: 0; display: flex; align-items: center; gap: 5px; flex: 1; }
.sh-slot-tag {
  flex-shrink: 0;
  font-size: 9.5px;
  font-weight: 800;
  padding: 1px 4px;
  border-radius: 2px;
  background: rgba(154, 178, 194, 0.24);
  color: #bdd6e5;
}
.sh-slot-tag.human { background: rgba(82, 242, 156, 0.22); color: #9dffca; }
.sh-slot-tag.host { background: rgba(230, 194, 104, 0.28); color: #ffe599; }
.sh-slot-name { font-weight: 700; color: #f2faff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sh-slot-ag { font-size: 10.5px; color: #8cb8d0; flex-shrink: 0; }
.sh-btn-friend {
  flex-shrink: 0;
  padding: 2px 7px;
  font-size: 10.5px;
  font-weight: 800;
  border-radius: 2px;
  border: 1px solid rgba(230, 194, 104, 0.72);
  background: rgba(230, 194, 104, 0.16);
  color: #ffe294;
  cursor: pointer;
}
.sh-btn-friend:hover { background: rgba(230, 194, 104, 0.34); }
.sh-btn-friend.done {
  border-color: rgba(82, 242, 156, 0.5);
  background: rgba(82, 242, 156, 0.14);
  color: #9dffca;
  cursor: default;
}

.sh-rv-agent-strip {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

/* 房间右侧文字聊天区 */
.sh-rv-chat {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: rgba(13, 27, 40, 0.88);
  border: 1px solid rgba(82, 200, 242, 0.28);
  border-radius: 3px;
  padding: 8px 10px;
  gap: 8px;
}
.sh-chat-msgs {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  line-height: 1.45;
  padding-right: 3px;
}
.sh-chat-line { word-break: break-word; }
.sh-chat-line.sys { color: #ffe291; font-weight: 700; font-size: 11.5px; }
.sh-chat-ch { font-size: 10px; padding: 0 4px; border-radius: 2px; margin-right: 4px; font-weight: 800; }
.sh-chat-ch.all { background: rgba(82, 200, 242, 0.20); color: #8be2ff; }
.sh-chat-ch.team { background: rgba(82, 242, 156, 0.20); color: #9dffca; }
.sh-chat-sender.atk { color: #ff8598; font-weight: 800; }
.sh-chat-sender.def { color: #68dcff; font-weight: 800; }
.sh-chat-form {
  display: flex;
  gap: 6px;
  align-items: center;
}
.sh-rv-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid rgba(82, 200, 242, 0.24);
  background: rgba(8, 17, 25, 0.94);
}
.sh-rv-wait-tip { font-size: 12.5px; color: #b7d7e8; }

.sh-btn-secondary {
  width: 100%;
  padding: 9px 14px;
  background: rgba(25, 102, 138, 0.45);
  border: 1px solid rgba(82, 200, 242, 0.65);
  color: #eef9ff;
  font-size: 13px;
  font-weight: 700;
  border-radius: 3px;
  cursor: pointer;
}
.sh-btn-secondary:hover { background: rgba(32, 128, 172, 0.65); }

.sh-lobby-bottom-left {
  display: flex;
  align-items: center;
  gap: 10px;
  pointer-events: auto;
}
.sh-btn-ghost {
  padding: 6px 12px;
  background: rgba(16, 36, 52, 0.88);
  border: 1px solid rgba(130, 186, 214, 0.42);
  color: #dfeff8;
  font-size: 12.5px;
  font-weight: 700;
  border-radius: 3px;
  cursor: pointer;
  white-space: nowrap;
}
.sh-btn-ghost:hover {
  background: rgba(25, 62, 88, 0.94);
  border-color: #52c8f2;
}

/* 右侧一体化 FF 扁平深青暖金战术指挥面板（房间列表 + 对局配置 + 特工选择 + 开战操作零距离整合） */
.sh-lobby-panel {
  width: min(456px, 94vw);
  height: 100%;
  background: rgba(10, 21, 31, 0.93);
  border: 1px solid rgba(82, 200, 242, 0.42);
  border-top: 2px solid #e6c268;
  border-radius: 4px;
  box-shadow: 0 12px 32px rgba(4, 12, 20, 0.48);
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
  pointer-events: auto;
  overflow: hidden;
}
.sh-lobby-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: rgba(7, 15, 23, 0.92);
  border-bottom: 1px solid rgba(82, 200, 242, 0.28);
  flex-shrink: 0;
}
.sh-lobby-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 11px 10px;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: #93b7cc;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.4px;
  cursor: pointer;
}
.sh-lobby-tab:hover {
  color: #e4f5ff;
  background: rgba(24, 62, 86, 0.25);
}
.sh-lobby-tab.active {
  color: #ffffff;
  background: rgba(25, 102, 138, 0.34);
  border-bottom-color: #e6c268;
}
.sh-tab-pill {
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 99px;
  background: rgba(82, 200, 242, 0.22);
  color: #8ee4ff;
}
.sh-lobby-tab.active .sh-tab-pill {
  background: #e6c268;
  color: #0b1824;
}
.sh-lobby-panel[data-tab="multi"] [data-tab-only="solo"] { display: none !important; }
.sh-lobby-panel[data-tab="solo"] [data-tab-only="multi"] { display: none !important; }

.sh-panel-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 15px 10px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  scrollbar-width: thin;
  scrollbar-color: rgba(82, 200, 242, 0.35) transparent;
}
.sh-panel-scroll::-webkit-scrollbar,
.sh-rooms-list::-webkit-scrollbar {
  width: 5px;
}
.sh-panel-scroll::-webkit-scrollbar-thumb,
.sh-rooms-list::-webkit-scrollbar-thumb {
  background: rgba(82, 200, 242, 0.35);
  border-radius: 3px;
}
.sh-panel-scroll::-webkit-scrollbar-track,
.sh-rooms-list::-webkit-scrollbar-track {
  background: transparent;
}
.sh-map-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: rgba(20, 68, 94, 0.34);
  border: 1px solid rgba(82, 200, 242, 0.34);
  border-left: 3px solid #e6c268;
  border-radius: 3px;
  font-size: 11.5px;
  color: #dff3fc;
}
.sh-map-chip strong { font-weight: 800; color: #f6fbff; }
.sh-map-chip span { color: #f4d27a; font-size: 10.5px; font-weight: 700; white-space: nowrap; }
.sh-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.8px;
  color: #e6c268;
  border-bottom: 1px solid rgba(82, 200, 242, 0.20);
  padding-bottom: 4px;
  margin-bottom: 7px;
}
.sh-sec-head small {
  color: #88adc2;
  font-weight: 400;
  letter-spacing: 0;
}

.sh-map-single {
  padding: 10px 12px;
  background: rgba(25, 102, 138, 0.34);
  border: 1px solid #52c8f2;
  border-left: 3px solid #e6c268;
  border-radius: 3px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sh-map-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.sh-map-title { font-size: 14px; font-weight: 800; color: #f4fbff; }
.sh-map-sub { font-size: 11.5px; color: #b7d7e8; line-height: 1.35; }
.sh-map-tag {
  flex-shrink: 0;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 2px;
  background: rgba(230, 194, 104, 0.2);
  color: #f4d27a;
  font-weight: 700;
}

.sh-seg-row {
  display: flex;
  gap: 6px;
}
.sh-seg-btn {
  flex: 1;
  padding: 8px 6px;
  background: rgba(17, 35, 50, 0.85);
  border: 1px solid rgba(98, 152, 182, 0.30);
  border-radius: 3px;
  color: #cbe3f0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: center;
}
.sh-seg-btn.active {
  background: #196e94;
  border-color: #52c8f2;
  color: #ffffff;
  box-shadow: inset 0 -2px 0 #e6c268;
}

.sh-mode-desc {
  margin-top: 6px;
  font-size: 11.5px;
  color: #9ec0d4;
  line-height: 1.45;
  padding: 6px 8px;
  background: rgba(14, 29, 42, 0.72);
  border-left: 2px solid #52c8f2;
}

.sh-agent-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}
.sh-agent-card {
  padding: 8px 5px;
  background: rgba(17, 35, 50, 0.85);
  border: 1px solid rgba(98, 152, 182, 0.28);
  border-radius: 3px;
  color: #d8ecf6;
  cursor: pointer;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.sh-agent-card.active {
  background: rgba(25, 102, 138, 0.45);
  border-color: #52c8f2;
  box-shadow: inset 0 -2px 0 #e6c268;
}
.sh-agent-dot {
  width: 24px;
  height: 24px;
  border-radius: 2px;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 800;
  color: #0b1722;
}
.sh-agent-name { font-size: 12.5px; font-weight: 700; }
.sh-agent-role { font-size: 10px; color: #96b8cb; }

.sh-agent-skills {
  margin-top: 7px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 9px;
  background: rgba(14, 29, 42, 0.82);
  border: 1px solid rgba(82, 200, 242, 0.22);
  border-radius: 3px;
}
.sh-sk-row {
  display: flex;
  gap: 7px;
  align-items: baseline;
  font-size: 11.5px;
  line-height: 1.4;
}
.sh-sk-key {
  min-width: 20px;
  text-align: center;
  font-weight: 800;
  font-size: 11px;
  color: #0d1924;
  background: #e6c268;
  border-radius: 2px;
  padding: 1px 4px;
}
.sh-sk-name { font-weight: 700; color: #eff8fd; white-space: nowrap; }
.sh-sk-desc { color: #9ebfd2; }

/* 社团综合频道聊天 + 简报卡片 + 局内语音悬浮状态条 */
.sh-club-chat-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 10px 13px;
  gap: 8px;
}
.sh-club-chat-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  background: rgba(10, 22, 33, 0.72);
  border: 1px solid rgba(154, 214, 238, 0.18);
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.5;
}
.sh-brief-card {
  padding: 10px 12px;
  background: rgba(11, 24, 36, 0.84);
  border: 1px solid rgba(154, 214, 238, 0.22);
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: #b8d6e6;
  line-height: 1.55;
}
.sh-brief-card strong { color: #f4fbff; }
.sh-hud-voice {
  margin-top: 6px;
  width: 180px;
  padding: 6px 8px;
  background: rgba(9, 22, 34, 0.84);
  border: 1px solid rgba(82, 242, 156, 0.46);
  border-left: 3px solid #52f29c;
  border-radius: 3px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  pointer-events: auto;
}
.sh-hud-voice[hidden] { display: none !important; }
.sh-hv-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 800;
  color: #88f7bd;
}
.sh-hv-peers {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 10.5px;
  color: #d6eef9;
}
.sh-hv-peer {
  display: flex;
  align-items: center;
  gap: 5px;
}
.sh-hv-peer.speaking { color: #ffffff; font-weight: 800; }
.sh-hv-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #5b859c;
  flex-shrink: 0;
}
.sh-hv-peer.speaking .sh-hv-dot { background: #52f29c; box-shadow: 0 0 5px #52f29c; }
.sh-hv-peer.muted .sh-hv-dot { background: #e06c75; }
.sh-hv-actions {
  display: flex;
  gap: 4px;
  margin-top: 2px;
}
.sh-hv-mini {
  flex: 1;
  padding: 2px 4px;
  font-size: 9.5px;
  font-weight: 700;
  border-radius: 2px;
  border: 1px solid rgba(148, 198, 224, 0.34);
  background: #132c40;
  color: #d8eef8;
  cursor: pointer;
}
.sh-hv-mini.muted { background: #5a242c; border-color: #e06c75; color: #ffd4d8; }
.sh-hv-mini.danger { background: #6b242c; border-color: #ff6b82; color: #ffffff; }

.sh-lobby-foot {
  padding: 9px 13px 11px;
  border-top: 1px solid rgba(154, 214, 238, 0.20);
  background: rgba(9, 21, 32, 0.96);
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}
.sh-btn-launch {
  width: 100%;
  padding: 10px 14px;
  background: #e6c268;
  border: 1px solid #f7dc92;
  color: #0b1824;
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: 0.6px;
  border-radius: 3px;
  cursor: pointer;
}
.sh-btn-launch:hover { background: #f2cf78; }
.sh-btn-launch:disabled {
  background: #384c5c;
  border-color: #4f6678;
  color: #9bb1c0;
  cursor: not-allowed;
}
.sh-btn-launch.muted-net {
  background: rgba(30, 52, 68, 0.85);
  border-color: rgba(130, 172, 198, 0.38);
  color: #a8c7d8;
  font-size: 12.5px;
  padding: 8px 14px;
}
.sh-btn-launch.muted-net:hover {
  background: rgba(42, 70, 92, 0.92);
  border-color: #52c8f2;
  color: #eef9ff;
}
.sh-vc-main.is-offline #sh-btn-launch {
  background: #e6c268;
  border-color: #f7dc92;
  color: #0b1824;
  font-size: 13.5px;
  font-weight: 800;
  padding: 10px 14px;
}
.sh-vc-main.is-offline #sh-btn-launch:hover { background: #f2cf78; }
.sh-vc-main.is-offline #sh-rooms-foot { flex-direction: column-reverse; }
.sh-key-hint {
  font-size: 10.5px;
  color: #8ab0c5;
  text-align: center;
  line-height: 1.35;
}

/* ====== 局内头顶 ID 标签（与大地图 .oh-tag / .oh-name 100% 同款格式） ====== */
.sh-overhead-layer {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  overflow: hidden;
}
.sh-oh-tag {
  position: absolute;
  left: 0;
  top: 0;
  transform: translate(-50%, -100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  pointer-events: none;
  will-change: transform;
}
.sh-oh-name {
  font: 700 12px/1.2 "Microsoft YaHei", "PingFang SC", sans-serif;
  color: #eef9ff;
  letter-spacing: 0.3px;
  text-shadow:
    1px 0 0 rgba(8, 22, 32, 0.92),
    -1px 0 0 rgba(8, 22, 32, 0.92),
    0 1px 0 rgba(8, 22, 32, 0.92),
    0 -1px 0 rgba(8, 22, 32, 0.92),
    0 2px 4px rgba(0, 0, 0, 0.55);
  white-space: nowrap;
}
.sh-oh-name.ally { color: #9beeff; }
.sh-oh-name.enemy { color: #ff8c9e; }
.sh-oh-hpbar {
  width: 34px;
  height: 3px;
  background: rgba(8, 20, 30, 0.78);
  border: 1px solid rgba(8, 20, 30, 0.9);
  border-radius: 1px;
  overflow: hidden;
}
.sh-oh-hpfill {
  height: 100%;
  width: 100%;
  background: #52d6ff;
}
.sh-oh-hpfill.enemy { background: #ff5d73; }

/* ====== 局内战术 HUD ====== */
.sh-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.sh-hud[hidden] { display: none !important; }

.sh-dmg-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-shadow: inset 0 0 90px rgba(255, 62, 85, 0);
  transition: opacity 0.06s linear;
}
.sh-flash-curtain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: #fff9dc;
  opacity: 0;
}

/* 2.5x 光学狙击镜 */
.sh-sniper-scope {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: none;
}
.sh-sniper-scope.show { display: block; }
.sh-scope-mask {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at center, transparent 0%, transparent 34%, rgba(6, 13, 20, 0.96) 35.5%);
}
.sh-scope-h {
  position: absolute;
  left: 0; right: 0; top: 50%;
  height: 1px;
  background: rgba(255, 110, 138, 0.8);
}
.sh-scope-v {
  position: absolute;
  top: 0; bottom: 0; left: 50%;
  width: 1px;
  background: rgba(255, 110, 138, 0.8);
}
.sh-scope-dot {
  position: absolute;
  left: 50%; top: 50%;
  width: 6px; height: 6px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: #ff6e8a;
}

/* 动态急停十字准星 */
.sh-crosshair {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  pointer-events: none;
}
.sh-ch-line {
  position: absolute;
  background: #62f2ff;
  box-shadow: 0 0 2px rgba(0, 0, 0, 0.9);
}
.sh-ch-dot {
  position: absolute;
  left: -1.5px; top: -1.5px;
  width: 3px; height: 3px;
  background: #ffffff;
}
.sh-hitmark {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 24px;
  height: 24px;
  transform: translate(-50%, -50%) rotate(45deg);
  pointer-events: none;
  opacity: 0;
}
.sh-hitmark::before, .sh-hitmark::after {
  content: "";
  position: absolute;
  background: #ffffff;
}
.sh-hitmark::before { left: 11px; top: 0; width: 2px; height: 24px; }
.sh-hitmark::after  { top: 11px; left: 0; height: 2px; width: 24px; }
.sh-hitmark.head::before, .sh-hitmark.head::after { background: #ffd25a; }

/* 左上角战术小地图雷达 */
.sh-radar-wrap {
  position: absolute;
  top: 14px;
  left: 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  pointer-events: auto;
  cursor: pointer;
}
.sh-radar-box {
  position: relative;
  width: 176px;
  height: 176px;
  background: rgba(9, 20, 30, 0.84);
  border: 1px solid rgba(82, 200, 242, 0.55);
  border-radius: 3px;
  overflow: hidden;
  transition: border-color 0.14s ease;
}
.sh-radar-wrap:hover .sh-radar-box {
  border-color: #e6c268;
}
.sh-radar-box canvas {
  width: 100%;
  height: 100%;
  display: block;
}
.sh-radar-expand-badge {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 1px 5px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.3px;
  color: #f4d88a;
  background: rgba(8, 19, 29, 0.84);
  border: 1px solid rgba(230, 194, 104, 0.58);
  border-radius: 2px;
  pointer-events: none;
}
.sh-radar-callout {
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 700;
  color: #e6c268;
  background: rgba(9, 20, 30, 0.84);
  border: 1px solid rgba(82, 200, 242, 0.35);
  border-radius: 2px;
  text-align: center;
}

/* 顶部中央战况条 */
.sh-topbar {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(9, 20, 30, 0.88);
  border: 1px solid rgba(82, 200, 242, 0.42);
  border-radius: 3px;
  padding: 5px 12px;
}
.sh-score-side {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 108px;
}
.sh-score-side.right { justify-content: flex-end; }
.sh-score-num {
  font-size: 22px;
  font-weight: 900;
  line-height: 1;
}
.sh-score-num.atk { color: #ff6b82; }
.sh-score-num.def { color: #52d6ff; }
.sh-alive-dots {
  display: flex;
  gap: 3px;
}
.sh-alive-dot {
  width: 8px;
  height: 12px;
  border-radius: 1px;
  background: rgba(160, 190, 210, 0.25);
}
.sh-alive-dot.atk.on { background: #ff6b82; }
.sh-alive-dot.def.on { background: #52d6ff; }
.sh-timer-box {
  min-width: 78px;
  text-align: center;
  border-left: 1px solid rgba(82, 200, 242, 0.24);
  border-right: 1px solid rgba(82, 200, 242, 0.24);
  padding: 0 10px;
}
.sh-timer-val {
  font-size: 18px;
  font-weight: 800;
  color: #f4fbff;
  font-variant-numeric: tabular-nums;
}
.sh-timer-val.urgent { color: #ff5d73; }
.sh-timer-sub {
  font-size: 10px;
  color: #e6c268;
  letter-spacing: 0.6px;
}

/* 右上角击杀播报（无黑框：清爽高可读描边文字，不遮挡右上角画面） */
.sh-killfeed {
  position: absolute;
  top: 14px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-end;
}
.sh-kf-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 1px 0;
  background: none;
  border: none;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.2px;
  text-shadow:
    -1px -1px 0 rgba(5, 12, 20, 0.96),
     1px -1px 0 rgba(5, 12, 20, 0.96),
    -1px  1px 0 rgba(5, 12, 20, 0.96),
     1px  1px 0 rgba(5, 12, 20, 0.96),
     0    2px 5px rgba(0, 0, 0, 0.90);
}
.sh-kf-atk { color: #ff889a; }
.sh-kf-def { color: #74e0ff; }
.sh-kf-wpn { font-size: 11.5px; color: #e2eff8; padding: 0 2px; background: none; font-weight: 700; opacity: 0.92; }
.sh-kf-hs { color: #ffd666; font-weight: 900; }

/* 顶部下方：唯一统一战斗提示条（集中承载空投预告/补给状态/战术提示，杜绝多框堆叠） */
.sh-airdrop-pill {
  position: absolute;
  top: 64px;
  left: 50%;
  transform: translateX(-50%);
  display: none;
  align-items: center;
  gap: 8px;
  padding: 5px 14px;
  background: rgba(10, 22, 34, 0.88);
  border: 1px solid rgba(255, 200, 87, 0.78);
  border-radius: 3px;
  font-size: 12px;
  font-weight: 800;
  color: #ffe39b;
  letter-spacing: 0.3px;
  white-space: nowrap;
  max-width: min(520px, 84vw);
  overflow: hidden;
  text-overflow: ellipsis;
}
.sh-airdrop-pill.show { display: inline-flex; }
.sh-airdrop-pill.active {
  border-color: rgba(82, 242, 156, 0.82);
  color: #9dffca;
}
.sh-airdrop-pill.toast-mode {
  border-color: rgba(82, 200, 242, 0.78);
  color: #dcf6ff;
}
.sh-airdrop-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ffc857;
  flex: 0 0 auto;
}
.sh-airdrop-pill.active .sh-airdrop-dot { background: #52f29c; }
.sh-airdrop-pill.toast-mode .sh-airdrop-dot { background: #52c8f2; }
.sh-airdrop-sec {
  padding: 1px 6px;
  border-radius: 2px;
  background: rgba(255, 200, 87, 0.22);
  color: #fff2c6;
  font-variant-numeric: tabular-nums;
  flex: 0 0 auto;
}
.sh-airdrop-sec:empty { display: none; }
.sh-airdrop-pill.active .sh-airdrop-sec {
  background: rgba(82, 242, 156, 0.20);
  color: #d6ffe9;
}

/* 3D 空间投影贩卖机坐标点（无框：圆点 + 描边字，干净利落不遮视野） */
.sh-airdrop-marker {
  position: absolute;
  left: 0;
  top: 0;
  transform: translate(-50%, -100%);
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  pointer-events: none;
  will-change: transform;
}
.sh-airdrop-mk-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ffc857;
  border: 2px solid rgba(6, 14, 22, 0.94);
  box-shadow: 0 0 8px rgba(255, 200, 87, 0.85), 0 1px 4px rgba(0, 0, 0, 0.9);
  flex: 0 0 auto;
}
.sh-airdrop-marker.active .sh-airdrop-mk-dot {
  background: #52f29c;
  box-shadow: 0 0 9px rgba(82, 242, 156, 0.9), 0 1px 4px rgba(0, 0, 0, 0.9);
}
.sh-airdrop-mk-label {
  padding: 0;
  background: none;
  border: none;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.3px;
  color: #fff1b8;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow:
    -1px -1px 0 rgba(5, 12, 20, 0.96),
     1px -1px 0 rgba(5, 12, 20, 0.96),
    -1px  1px 0 rgba(5, 12, 20, 0.96),
     1px  1px 0 rgba(5, 12, 20, 0.96),
     0    2px 5px rgba(0, 0, 0, 0.92);
}
.sh-airdrop-marker.active .sh-airdrop-mk-label {
  color: #baffdc;
}

/* 中央横幅 / 大厅浮条 / 进度条（局内禁用独立悬浮 .sh-toast，全部收敛进顶部唯一提示条） */
.sh-banner {
  position: absolute;
  top: 72px;
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
  padding: 9px 22px;
  background: rgba(10, 22, 33, 0.90);
  border: 1px solid rgba(230, 194, 104, 0.65);
  border-radius: 3px;
  min-width: 260px;
  display: none;
}
.sh-banner.show { display: block; }
.sh-banner-title { font-size: 18px; font-weight: 800; color: #f6fbff; letter-spacing: 1px; }
.sh-banner-sub { font-size: 12px; color: #e6c268; margin-top: 2px; }

.sh-toast {
  position: absolute;
  top: 72px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  background: rgba(12, 28, 42, 0.94);
  border: 1px solid rgba(82, 200, 242, 0.65);
  border-radius: 3px;
  font-size: 12px;
  line-height: 1.45;
  color: #dcf6ff;
  max-width: min(88vw, 420px);
  text-align: center;
  box-shadow: 0 6px 18px rgba(4, 12, 20, 0.55);
  pointer-events: none;
  display: none;
  z-index: 110;
}
.sh-toast.show { display: block; }
#buaa-shooter-root.in-match .sh-toast { display: none !important; }

.sh-spike-prompt {
  position: absolute;
  bottom: 132px;
  left: 50%;
  transform: translateX(-50%);
  padding: 7px 16px;
  background: rgba(11, 23, 34, 0.9);
  border: 1px solid #e6c268;
  border-radius: 3px;
  text-align: center;
  min-width: 230px;
  display: none;
}
.sh-spike-prompt.show { display: block; }
.sh-spike-bar {
  margin-top: 5px;
  height: 6px;
  background: rgba(255,255,255,0.14);
  border-radius: 2px;
  overflow: hidden;
}
.sh-spike-fill {
  height: 100%;
  width: 0%;
  background: #e6c268;
}

/* 底部三区状态栏（左血甲、中技能、右弹药严格上下等高齐平，稳落底部聊天/语音手柄正上方） */
.sh-bottom {
  position: absolute;
  left: 18px;
  right: 18px;
  bottom: 36px;
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 12px;
}
.sh-vitals {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 60px;
  box-sizing: border-box;
  padding: 6px 14px;
  background: rgba(9, 20, 30, 0.88);
  border: 1px solid rgba(82, 200, 242, 0.40);
  border-left: 3px solid #52c8f2;
  border-radius: 3px;
  min-width: 186px;
}
.sh-vital-col { display: flex; flex-direction: column; justify-content: center; }
.sh-vital-lbl { font-size: 10px; color: #8cb2c8; letter-spacing: 0.8px; line-height: 1.2; }
.sh-vital-val { font-size: 24px; font-weight: 900; line-height: 1.05; font-variant-numeric: tabular-nums; }
.sh-vital-val.hp { color: #f4fbff; }
.sh-vital-val.hp.low { color: #ff5d73; }
.sh-vital-val.sh { color: #52d6ff; font-size: 20px; }

.sh-skills-bar {
  display: flex;
  align-items: stretch;
  gap: 8px;
  height: 60px;
}
.sh-skill-slot {
  width: 84px;
  height: 60px;
  box-sizing: border-box;
  padding: 6px 8px;
  background: rgba(9, 20, 30, 0.88);
  border: 1px solid rgba(82, 200, 242, 0.36);
  border-radius: 3px;
  text-align: center;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
}
.sh-skill-slot.ready { border-color: #e6c268; }
.sh-skill-slot.empty { opacity: 0.55; }
.sh-skill-top { display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; }
.sh-skill-k { background: #e6c268; color: #0c1824; font-weight: 800; padding: 0 5px; border-radius: 2px; }
.sh-skill-ch { color: #7ee4ff; font-weight: 700; }
.sh-skill-nm { font-size: 11.5px; font-weight: 700; color: #eef8fd; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.sh-ammo-box {
  height: 60px;
  box-sizing: border-box;
  padding: 5px 14px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: rgba(9, 20, 30, 0.88);
  border: 1px solid rgba(82, 200, 242, 0.40);
  border-right: 3px solid #e6c268;
  border-radius: 3px;
  text-align: right;
  min-width: 196px;
}
.sh-ammo-wpn { font-size: 11px; line-height: 1.15; color: #e6c268; font-weight: 700; }
.sh-ammo-nums {
  font-size: 22px;
  font-weight: 900;
  color: #f4fbff;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}
.sh-ammo-nums small { font-size: 13px; color: #8cb2c8; font-weight: 600; }
.sh-ammo-sub { font-size: 10px; line-height: 1.15; color: #8cb2c8; margin-top: 1px; }

/* 未锁定鼠标时的引导条 */
.sh-lock-prompt {
  position: absolute;
  bottom: 186px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 16px;
  background: rgba(10, 22, 34, 0.92);
  border: 1px solid #52c8f2;
  border-radius: 3px;
  font-size: 13px;
  font-weight: 700;
  color: #eff9ff;
  pointer-events: auto;
  cursor: pointer;
  display: none;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  max-width: min(92vw, 760px);
  z-index: 10;
}
.sh-lock-prompt.show { display: inline-flex; }
.sh-lock-prompt.fallback {
  cursor: default;
  border-color: #e6c268;
}
.sh-lock-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.sh-lock-actions[hidden] { display: none !important; }
.sh-lock-act-btn {
  height: 24px;
  padding: 0 9px;
  border-radius: 3px;
  border: 1px solid rgba(82, 200, 242, 0.65);
  background: rgba(18, 42, 64, 0.92);
  color: #e8f7ff;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
}
.sh-lock-act-btn.gold {
  border-color: rgba(230, 194, 104, 0.85);
  background: rgba(230, 194, 104, 0.18);
  color: #ffe59e;
}
.sh-lock-act-btn.dim {
  padding: 0 7px;
  border-color: rgba(148, 186, 208, 0.4);
  color: #9ec0d4;
}

/* ====== B 键军械库 / 暂停 / 战绩 / 结算 / 放大地图弹层 ====== */
.sh-modal {
  position: absolute;
  inset: 0;
  z-index: 30;
  background: rgba(6, 14, 22, 0.72);
  display: none;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  padding: 16px;
}
.sh-modal.show { display: flex; }

.sh-modal-card {
  width: min(720px, 95vw);
  max-height: 88vh;
  overflow-y: auto;
  background: rgba(11, 23, 34, 0.96);
  border: 1px solid rgba(82, 200, 242, 0.5);
  border-top: 3px solid #e6c268;
  border-radius: 4px;
  padding: 18px 20px;
}
.sh-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  border-bottom: 1px solid rgba(82, 200, 242, 0.22);
  padding-bottom: 8px;
}
.sh-modal-title { font-size: 18px; font-weight: 800; color: #f4fbff; }
.sh-creds-pill {
  padding: 4px 10px;
  background: rgba(230, 194, 104, 0.16);
  border: 1px solid #e6c268;
  border-radius: 2px;
  color: #f4d27a;
  font-weight: 800;
  font-size: 13px;
}

.sh-buy-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 9px;
}
.sh-buy-item {
  text-align: left;
  padding: 10px 11px;
  background: rgba(18, 36, 52, 0.88);
  border: 1px solid rgba(98, 152, 182, 0.34);
  border-radius: 3px;
  color: #e6f4fc;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sh-buy-item:hover { border-color: #52c8f2; background: rgba(24, 58, 82, 0.9); }
.sh-buy-item.owned { border-color: #e6c268; box-shadow: inset 0 -2px 0 #e6c268; }
.sh-buy-item.cant { opacity: 0.48; cursor: not-allowed; }
.sh-buy-top { display: flex; justify-content: space-between; align-items: center; }
.sh-buy-name { font-size: 13.5px; font-weight: 800; }
.sh-buy-cost { font-size: 12px; font-weight: 800; color: #e6c268; }
.sh-buy-stats { font-size: 11px; color: #8ad8f8; }
.sh-buy-desc { font-size: 11px; color: #9ebfd2; line-height: 1.35; }

.sh-sb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.sh-sb-table th, .sh-sb-table td {
  padding: 7px 9px;
  border-bottom: 1px solid rgba(82, 200, 242, 0.16);
  text-align: left;
}
.sh-sb-table th { color: #9ec0d4; font-size: 11px; }
.sh-sb-me { background: rgba(82, 200, 242, 0.15); font-weight: 700; }

.sh-pause-actions {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin-top: 12px;
}
.sh-sens-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px;
  background: rgba(16, 33, 48, 0.85);
  border-radius: 3px;
  font-size: 13px;
}

/* ====== M / CapsLock 放大战术全景地图 ====== */
.sh-bigmap-modal {
  background: rgba(6, 14, 22, 0.62);
}
.sh-bigmap-card {
  width: min(676px, 95vw);
  max-height: 94vh;
  background: rgba(10, 22, 33, 0.96);
  border: 1px solid rgba(82, 200, 242, 0.55);
  border-top: 3px solid #e6c268;
  border-radius: 4px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.sh-bigmap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  border-bottom: 1px solid rgba(82, 200, 242, 0.22);
  padding-bottom: 8px;
}
.sh-bigmap-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.sh-bigmap-title {
  font-size: 15.5px;
  font-weight: 800;
  color: #f4fbff;
  letter-spacing: 0.4px;
}
.sh-bigmap-sub {
  font-size: 11.5px;
  color: #93d6ea;
}
.sh-bigmap-tools {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.sh-bm-btn {
  padding: 4px 8px;
  min-width: 28px;
  background: rgba(18, 38, 55, 0.92);
  border: 1px solid rgba(82, 200, 242, 0.42);
  border-radius: 2px;
  color: #e6f4fc;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.sh-bm-btn:hover {
  border-color: #e6c268;
  color: #ffe399;
}
.sh-bm-btn.active {
  background: rgba(230, 194, 104, 0.22);
  border-color: #e6c268;
  color: #ffe291;
}
.sh-bm-btn.close {
  border-color: rgba(255, 107, 130, 0.55);
  color: #ffa5b3;
}
.sh-bm-zoom-val {
  min-width: 40px;
  text-align: center;
  font-size: 12px;
  font-weight: 800;
  color: #e6c268;
  font-variant-numeric: tabular-nums;
}
.sh-bigmap-stage {
  width: min(584px, calc(95vw - 30px), calc(92vh - 142px));
  height: min(584px, calc(95vw - 30px), calc(92vh - 142px));
  margin: 0 auto;
  position: relative;
  border: 1px solid rgba(82, 200, 242, 0.5);
  border-radius: 3px;
  overflow: hidden;
  background: #0a1824;
  cursor: grab;
  touch-action: none;
}
.sh-bigmap-stage.dragging { cursor: grabbing; }
.sh-bigmap-stage canvas {
  width: 100%;
  height: 100%;
  display: block;
}
.sh-bigmap-legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  flex-wrap: wrap;
  font-size: 11px;
  color: #a9cadc;
  padding-top: 2px;
}
.sh-bm-leg-items {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.sh-bm-leg {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.sh-bm-swatch {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 2px;
}
.sh-bm-swatch.dot { border-radius: 50%; }
.sh-bm-tip {
  color: #7ea8c0;
  font-size: 10.5px;
}

/* ====== 局内底部居中「聊天 + 语音」无缝组合坞（与校园主界面 #chat-dock 1:1 同源交互；原动作键变为语音喇叭/麦克风开关） ====== */
.sh-comm-dock {
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  z-index: 22;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(376px, 44vw);
  pointer-events: none;
}
.sh-comm-peek {
  width: 100%;
  margin-bottom: 6px;
  padding: 4px 9px;
  background: rgba(8, 18, 28, 0.72);
  border-left: 2px solid rgba(82, 200, 242, 0.65);
  border-radius: 2px;
  display: none;
  flex-direction: column;
  gap: 2px;
  font-size: 11.5px;
  line-height: 1.38;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
  pointer-events: none;
}
.sh-comm-peek.show { display: flex; }
.sh-comm-dock.chat-open .sh-comm-peek,
.sh-comm-dock.voice-open .sh-comm-peek { display: none; }

/* 上拉语音开关托盘（替代校园动作托盘，支持独立开关喇叭与麦克风） */
.sh-voice-tray {
  pointer-events: auto;
  width: min(306px, 100%);
  margin-bottom: 6px;
  padding: 9px 10px;
  background: rgba(11, 22, 33, 0.95);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(82, 200, 242, 0.44);
  border-top: 2px solid #e6c268;
  border-radius: 3px;
  box-shadow: 0 -6px 20px rgba(0, 0, 0, 0.46);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.sh-voice-tray[hidden] { display: none !important; }
.sh-vt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  font-weight: 800;
  color: #e6c268;
}
.sh-vt-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sh-vt-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #6f94ab;
  flex: none;
}
.sh-vt-dot.on {
  background: #52f29c;
  box-shadow: 0 0 6px rgba(82, 242, 156, 0.8);
}
.sh-vt-close {
  border: none;
  background: transparent;
  color: #8ab4ca;
  font-size: 15px;
  line-height: 1;
  padding: 0 3px;
  cursor: pointer;
}
.sh-vt-close:hover { color: #ffffff; }
.sh-vt-switches {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}
.sh-vt-sw {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 8px;
  border-radius: 3px;
  border: 1px solid rgba(138, 198, 224, 0.34);
  background: rgba(16, 33, 48, 0.92);
  color: #d6eefb;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.sh-vt-sw:hover { border-color: #52c8f2; background: rgba(23, 50, 72, 0.96); }
.sh-vt-sw.on {
  background: rgba(24, 96, 84, 0.62);
  border-color: rgba(82, 242, 156, 0.82);
  color: #d8ffea;
}
.sh-vt-sw.off {
  background: rgba(74, 24, 34, 0.52);
  border-color: rgba(255, 108, 130, 0.62);
  color: #ffb8c3;
}
.sh-vt-ico {
  width: 15px;
  height: 15px;
  display: block;
  flex: none;
}
.sh-vt-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10.5px;
  color: #8ab2c8;
}
.sh-vt-mini-btn {
  padding: 2px 7px;
  border-radius: 2px;
  border: 1px solid rgba(138, 198, 224, 0.32);
  background: rgba(18, 36, 52, 0.9);
  color: #cde8f7;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
}
.sh-vt-mini-btn:hover { border-color: #52c8f2; color: #fff; }
.sh-vt-mini-btn.active { border-color: #e6c268; color: #ffe49b; }
.sh-vt-mini-btn.danger { border-color: rgba(255, 93, 115, 0.55); color: #ff9eab; }

/* 底部零空隙拼接手柄行（左：像素聊天气泡 + 箭头；右：语音开关 + 喇叭/麦状态图标） */
.sh-comm-handle-row {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: stretch;
  justify-content: center;
  gap: 0;
  margin-bottom: -1px;
  pointer-events: none;
}
.sh-chat-handle {
  pointer-events: auto;
  position: relative;
  z-index: 1;
  margin: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  min-width: 64px;
  padding: 0 12px;
  background: rgba(13, 25, 36, 0.90);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(138, 198, 224, 0.36);
  border-top: 2px solid #52c8f2;
  border-bottom: 0;
  border-radius: 3px 0 0 0;
  box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.30);
  color: #edf8ff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  outline: none;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.sh-chat-handle:hover,
.sh-comm-dock.chat-open .sh-chat-handle {
  z-index: 3;
  border-color: #52c8f2;
  border-top-color: #e6c268;
  background: #173044;
}
.sh-chat-bubble-ico {
  width: 15px;
  height: 15px;
  display: block;
  image-rendering: pixelated;
  flex: none;
}
.sh-chat-handle-chev {
  width: 0;
  height: 0;
  border-left: 4px solid transparent;
  border-right: 4px solid transparent;
  border-bottom: 4.5px solid #9be8ff;
  opacity: 0.88;
  transition: transform 0.2s ease;
}
.sh-comm-dock.chat-open .sh-chat-handle-chev { transform: rotate(180deg); }
.sh-chat-unread-badge {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: #1c96c8;
  border: 1px solid #9beeff;
  color: #ffffff;
  font-size: 10px;
  line-height: 14px;
  text-align: center;
}
.sh-chat-unread-badge[hidden] { display: none !important; }

.sh-voice-handle {
  pointer-events: auto;
  position: relative;
  z-index: 1;
  margin: 0 0 0 -1px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 11px;
  background: rgba(13, 25, 36, 0.90);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(138, 198, 224, 0.36);
  border-top: 2px solid #e6c268;
  border-bottom: 0;
  border-radius: 0 3px 0 0;
  box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.30);
  color: #edf8ff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.sh-voice-handle:hover,
.sh-comm-dock.voice-open .sh-voice-handle {
  z-index: 3;
  background: #17354c;
  border-color: #52c8f2;
  border-top-color: #e6c268;
  color: #ffffff;
}
.sh-voice-handle.live {
  background: rgba(19, 86, 84, 0.90);
  border-top-color: #52f29c;
}
.sh-rv-comm-bar {
  position: relative;
  display: flex;
  flex-direction: column;
}
.sh-rv-voice-handle {
  margin: 0;
  height: auto;
  min-height: 30px;
  padding: 0 9px;
  border: 1px solid rgba(138, 198, 224, 0.36);
  border-radius: 3px;
  box-shadow: none;
  flex: none;
}
.sh-rv-voice-handle.open {
  border-color: #e6c268;
  background: rgba(24, 52, 74, 0.96);
}
.sh-rv-voice-tray {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6px);
  width: min(290px, 100%);
  margin-bottom: 0;
  z-index: 12;
}
.sh-vh-ico {
  width: 13px;
  height: 13px;
  display: block;
  flex: none;
}
.sh-vh-ico.on { color: #6af6b0; }
.sh-vh-ico.off { color: #ff8093; opacity: 0.92; }

/* 底部滑出聊天面板（与校园主界面 #chat-panel 1:1 统一） */
.sh-chat-panel {
  pointer-events: none;
  width: 100%;
  height: 0;
  opacity: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: rgba(12, 23, 34, 0.94);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(138, 198, 224, 0.38);
  border-bottom: 0;
  border-top-width: 0;
  border-left-width: 0;
  border-right-width: 0;
  border-radius: 3px 3px 0 0;
  box-shadow: 0 -6px 20px rgba(0, 0, 0, 0.40);
  transition: height 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease;
}
.sh-comm-dock.chat-open .sh-chat-panel {
  pointer-events: auto;
  height: min(198px, 30dvh);
  opacity: 1;
  border-top-width: 1px;
  border-left-width: 1px;
  border-right-width: 1px;
}
.sh-hud-chat-log {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px 6px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  line-height: 1.42;
}
.sh-hud-chat-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 7px;
  background: rgba(9, 23, 33, 0.92);
  border-top: 1px solid rgba(162, 216, 236, 0.24);
  pointer-events: auto;
}
.sh-chat-ch-btn {
  flex-shrink: 0;
  height: 30px;
  padding: 0 8px;
  background: rgba(25, 102, 138, 0.55);
  border: 1px solid rgba(82, 200, 242, 0.65);
  color: #eaf8ff;
  font-size: 11.5px;
  font-weight: 800;
  border-radius: 3px;
  cursor: pointer;
}
.sh-chat-ch-btn.team {
  background: rgba(34, 132, 92, 0.55);
  border-color: #52f29c;
  color: #c7ffe0;
}
.sh-hud-chat-bar .sh-input {
  height: 30px;
  padding: 0 9px;
  font-size: 12.5px;
  border-radius: 3px;
}
.sh-hud-chat-send {
  flex: none;
  height: 30px;
  padding: 0 12px;
  border: 1px solid rgba(114, 216, 255, 0.62);
  border-radius: 2px;
  background: #196e94;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.sh-hud-chat-send:hover {
  background: #2085b2;
  border-color: #e6c268;
}

/* 暂停面板内置双方玩家快速加好友区 */
.sh-pause-roster {
  margin-top: 10px;
  padding: 8px 10px;
  background: rgba(14, 29, 42, 0.86);
  border: 1px solid rgba(82, 200, 242, 0.28);
  border-radius: 3px;
  max-height: 156px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.sh-pause-roster-hd {
  font-size: 11.5px;
  font-weight: 800;
  color: #e6c268;
  margin-bottom: 2px;
}

/* ====== 手机竖屏拦截横屏提示遮罩（手机端只支持横屏） ====== */
.sh-rotate-gate {
  position: absolute;
  inset: 0;
  z-index: 95;
  background: radial-gradient(circle at 50% 35%, rgba(18, 44, 64, 0.97), rgba(7, 16, 25, 0.99));
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 28px 24px;
  gap: 14px;
  pointer-events: auto;
}
.sh-rotate-gate.show { display: flex; }
.sh-rotate-phone-icon {
  width: 68px;
  height: 44px;
  border: 3px solid #e6c268;
  border-radius: 7px;
  position: relative;
  display: grid;
  place-items: center;
  color: #52d6ff;
  font-size: 20px;
  font-weight: 900;
  box-shadow: 0 0 24px rgba(82, 200, 242, 0.35);
}
.sh-rotate-phone-icon::after {
  content: "";
  position: absolute;
  right: 5px;
  top: 50%;
  transform: translateY(-50%);
  width: 4px;
  height: 14px;
  border-radius: 2px;
  background: #e6c268;
}
.sh-rotate-title { font-size: 20px; font-weight: 800; color: #f4fbff; }
.sh-rotate-desc { font-size: 13px; color: #a9cadc; line-height: 1.6; max-width: 310px; }
.sh-rotate-status {
  font-size: 12px;
  line-height: 1.5;
  color: #ffd77a;
  background: rgba(230, 194, 104, 0.12);
  border: 1px solid rgba(230, 194, 104, 0.45);
  border-radius: 3px;
  padding: 7px 12px;
  max-width: min(320px, 86vw);
}
.sh-rotate-status[hidden] { display: none !important; }
.sh-rotate-actions { display: flex; flex-direction: column; gap: 10px; width: min(260px, 82vw); margin-top: 6px; }

/* ====== 移动端横屏专属 FPS 触控层（双拇指弧形人体工学布局） ====== */
.sh-touch-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: none;
  z-index: 9;
}
.sh-touch-layer.show { display: block; }
.sh-touch-look {
  position: absolute;
  top: 42px;
  bottom: 0;
  left: 36%;
  right: 0;
  pointer-events: auto;
  touch-action: none;
  z-index: 1;
}
.sh-touch-util-bar {
  position: absolute;
  top: 8px;
  right: max(10px, env(safe-area-inset-right));
  display: flex;
  gap: 5px;
  pointer-events: auto;
  z-index: 6;
}
.sh-tutil-btn {
  height: 29px;
  padding: 0 9px;
  border-radius: 3px;
  border: 1px solid rgba(82, 200, 242, 0.52);
  background: rgba(10, 22, 34, 0.86);
  color: #eaf7ff;
  font-size: 11px;
  font-weight: 800;
  touch-action: manipulation;
  cursor: pointer;
}
.sh-tutil-btn.gold { border-color: rgba(230, 194, 104, 0.72); color: #ffe49c; }
.sh-tutil-btn[hidden] { display: none !important; }
.sh-touch-joy {
  position: absolute;
  left: max(20px, env(safe-area-inset-left));
  bottom: 18px;
  width: 102px;
  height: 102px;
  border-radius: 50%;
  background: rgba(11, 24, 36, 0.50);
  border: 1.5px solid rgba(82, 200, 242, 0.58);
  pointer-events: auto;
  touch-action: none;
  z-index: 4;
}
.sh-touch-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 40px;
  height: 40px;
  margin: -20px 0 0 -20px;
  border-radius: 50%;
  background: rgba(82, 200, 242, 0.80);
  box-shadow: 0 0 10px rgba(82, 200, 242, 0.45);
}
.sh-tbtn {
  position: absolute;
  border-radius: 50%;
  border: 1.5px solid rgba(82, 200, 242, 0.62);
  background: rgba(10, 22, 34, 0.78);
  color: #f0f9ff;
  font-size: 11px;
  font-weight: 800;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  text-align: center;
  line-height: 1.1;
  pointer-events: auto;
  touch-action: none;
  z-index: 4;
  padding: 0;
}
.sh-tbtn.active {
  background: rgba(25, 118, 158, 0.92);
  border-color: #e6c268;
  color: #fff4cc;
}
/* 左手辅助开火（三指/狙击稳射） */
.sh-tbtn-fire-l {
  left: max(24px, env(safe-area-inset-left));
  bottom: 132px;
  width: 48px;
  height: 48px;
  background: rgba(230, 194, 104, 0.82);
  border-color: #ffe399;
  color: #0b1824;
  font-size: 11px;
}
/* 右手主开火大圆钮（支持按住开火同时拖动瞄准跟枪！） */
.sh-tbtn-fire-r {
  right: max(24px, env(safe-area-inset-right));
  bottom: 52px;
  width: 68px;
  height: 68px;
  background: rgba(230, 194, 104, 0.92);
  border: 2px solid #fff0b8;
  color: #0b1824;
  font-size: 13px;
  font-weight: 900;
  box-shadow: 0 0 16px rgba(230, 194, 104, 0.42);
}
/* 右手拇指人体工学扇形弧：开镜 / 跳跃 / 下蹲 / 换弹 / 切枪 */
.sh-tbtn-ads    { right: max(24px, env(safe-area-inset-right));  bottom: 132px; width: 46px; height: 46px; }
.sh-tbtn-jump   { right: max(84px, env(safe-area-inset-right));  bottom: 120px; width: 44px; height: 44px; }
.sh-tbtn-crouch { right: max(106px, env(safe-area-inset-right)); bottom: 64px;  width: 44px; height: 44px; }
.sh-tbtn-reload { right: max(94px, env(safe-area-inset-right));  bottom: 12px;  width: 44px; height: 44px; }
.sh-tbtn-wpn {
  right: max(22px, env(safe-area-inset-right));
  bottom: 10px;
  width: 60px;
  height: 32px;
  border-radius: 16px;
  font-size: 10.5px;
}
.sh-tbtn-spike {
  right: max(144px, env(safe-area-inset-right));
  bottom: 118px;
  width: 88px;
  height: 38px;
  border-radius: 19px;
  background: rgba(230, 194, 104, 0.92);
  border-color: #fff0b8;
  color: #0b1824;
  font-size: 11.5px;
  font-weight: 900;
  display: none;
}
.sh-tbtn-spike.show { display: flex; }

/* ====== 手机横屏专属紧凑适配（例如 844×390 / 667×375，左侧 3D 鸟瞰 + 右侧紧凑无畏北航社团面板） ====== */
#buaa-shooter-root.sh-mobile-landscape .sh-stage-pane { padding: 8px 10px; }
#buaa-shooter-root.sh-mobile-landscape .sh-stage-foot,
#buaa-shooter-root.sh-mobile-landscape .sh-vc-rail { display: none; }
#buaa-shooter-root.sh-mobile-landscape .sh-forum-shell { width: min(460px, 60vw); }
#buaa-shooter-root.sh-mobile-landscape .sh-vc-sidebar { width: 140px; }
#buaa-shooter-root.sh-mobile-landscape .sh-panel-scroll { padding: 8px 10px; gap: 8px; }
#buaa-shooter-root.sh-mobile-landscape .sh-rooms-panel { padding: 6px 8px; }
#buaa-shooter-root.sh-mobile-landscape .sh-rooms-list { max-height: 98px; }
#buaa-shooter-root.sh-mobile-landscape .sh-lobby-foot { padding: 6px 10px; gap: 5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-btn-launch { padding: 7px 10px; font-size: 12px; }
#buaa-shooter-root.sh-mobile-landscape .sh-btn-secondary { padding: 6px 10px; font-size: 11.5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-key-hint { display: none; }
#buaa-shooter-root.sh-mobile-landscape .sh-hud-voice { width: 124px; padding: 4px 5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-room-view { padding: 6px 10px; }
#buaa-shooter-root.sh-mobile-landscape .sh-room-shell { max-height: 96vh; }
#buaa-shooter-root.sh-mobile-landscape .sh-rv-head { padding: 6px 10px; }
#buaa-shooter-root.sh-mobile-landscape .sh-rv-title { font-size: 14px; }
#buaa-shooter-root.sh-mobile-landscape .sh-rv-body { padding: 6px 10px; gap: 8px; }
#buaa-shooter-root.sh-mobile-landscape .sh-rv-foot { padding: 6px 10px; }

/* 手机横屏局内 HUD：极紧凑顶部 + 底部居中生命/技能/弹药 Dock，与左右拇指区零重叠 */
#buaa-shooter-root.sh-mobile-landscape .sh-radar-wrap { top: 8px; left: max(10px, env(safe-area-inset-left)); gap: 2px; }
#buaa-shooter-root.sh-mobile-landscape .sh-radar-box { width: 84px; height: 84px; }
#buaa-shooter-root.sh-mobile-landscape .sh-radar-expand-badge { font-size: 8.5px; padding: 1px 3px; }
#buaa-shooter-root.sh-mobile-landscape .sh-radar-callout { font-size: 9.5px; padding: 1px 4px; width: 84px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#buaa-shooter-root.sh-mobile-landscape .sh-topbar { top: 6px; padding: 3px 8px; gap: 5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-score-side { min-width: 62px; gap: 4px; }
#buaa-shooter-root.sh-mobile-landscape .sh-score-num { font-size: 16px; }
#buaa-shooter-root.sh-mobile-landscape .sh-alive-dot { width: 5px; height: 9px; }
#buaa-shooter-root.sh-mobile-landscape .sh-timer-box { min-width: 58px; padding: 0 6px; }
#buaa-shooter-root.sh-mobile-landscape .sh-timer-val { font-size: 13px; }
#buaa-shooter-root.sh-mobile-landscape .sh-timer-sub { font-size: 8.5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-airdrop-pill { top: 44px; font-size: 10px; padding: 3px 8px; gap: 5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-killfeed { top: 42px; right: max(10px, env(safe-area-inset-right)); gap: 3px; }
#buaa-shooter-root.sh-mobile-landscape .sh-kf-item { font-size: 10.5px; padding: 0; }
#buaa-shooter-root.sh-mobile-landscape .sh-banner { top: 72px; padding: 5px 14px; min-width: 190px; }
#buaa-shooter-root.sh-mobile-landscape .sh-banner-title { font-size: 14px; }
#buaa-shooter-root.sh-mobile-landscape .sh-toast { top: 118px; font-size: 11px; padding: 4px 10px; }
#buaa-shooter-root.sh-mobile-landscape .sh-spike-prompt { bottom: 62px; padding: 4px 10px; min-width: 180px; font-size: 11px; }
#buaa-shooter-root.sh-mobile-landscape .sh-comm-dock {
  top: 40px;
  bottom: auto;
  width: min(320px, 52vw);
}
#buaa-shooter-root.sh-mobile-landscape .sh-comm-handle-row { display: none; }
#buaa-shooter-root.sh-mobile-landscape .sh-comm-dock.chat-open .sh-chat-panel {
  height: min(148px, 40dvh);
  border-bottom: 1px solid rgba(138, 198, 224, 0.38);
  border-radius: 3px;
}
#buaa-shooter-root.sh-mobile-landscape .sh-skills-bar { margin-bottom: 0; height: auto; }
#buaa-shooter-root.sh-mobile-landscape .sh-bottom {
  left: 50%;
  right: auto;
  bottom: 8px;
  transform: translateX(-50%);
  gap: 6px;
  align-items: stretch;
  z-index: 5;
}
#buaa-shooter-root.sh-mobile-landscape .sh-vitals {
  min-width: 0;
  height: auto;
  padding: 4px 8px;
  gap: 8px;
}
#buaa-shooter-root.sh-mobile-landscape .sh-vital-lbl { font-size: 8px; }
#buaa-shooter-root.sh-mobile-landscape .sh-vital-val { font-size: 16px; }
#buaa-shooter-root.sh-mobile-landscape .sh-vital-val.sh { font-size: 13px; }
#buaa-shooter-root.sh-mobile-landscape .sh-skills-bar {
  display: flex;
  gap: 4px;
  pointer-events: auto;
}
#buaa-shooter-root.sh-mobile-landscape .sh-skill-slot {
  width: 54px;
  height: auto;
  padding: 3px 4px;
  cursor: pointer;
  pointer-events: auto;
  touch-action: manipulation;
}
#buaa-shooter-root.sh-mobile-landscape .sh-skill-top { font-size: 9px; }
#buaa-shooter-root.sh-mobile-landscape .sh-skill-nm { font-size: 9.5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-ammo-box {
  min-width: 0;
  height: auto;
  padding: 4px 8px;
}
#buaa-shooter-root.sh-mobile-landscape .sh-ammo-wpn { font-size: 9.5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-ammo-nums { font-size: 16px; }
#buaa-shooter-root.sh-mobile-landscape .sh-ammo-nums small { font-size: 10.5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-skill-k { display: none; }
#buaa-shooter-root.sh-mobile-landscape .sh-ammo-sub { display: none; }
#buaa-shooter-root.sh-mobile-landscape .sh-bigmap-card { padding: 6px 8px; gap: 5px; }
#buaa-shooter-root.sh-mobile-landscape .sh-bigmap-title { font-size: 13px; }
#buaa-shooter-root.sh-mobile-landscape .sh-bigmap-stage {
  width: min(290px, calc(96vh - 96px));
  height: min(290px, calc(96vh - 96px));
}
#buaa-shooter-root.sh-mobile-landscape .sh-bm-tip { display: none; }
#buaa-shooter-root.sh-mobile-landscape .sh-modal { padding: 8px; }
#buaa-shooter-root.sh-mobile-landscape .sh-modal-card { max-height: 94vh; padding: 10px 12px; }

@media (max-width: 820px) and (orientation: portrait) {
  .sh-lobby { flex-direction: column; }
  .sh-stage-pane { flex: none; min-height: 50px; padding: 8px 10px; }
  .sh-stage-foot, .sh-edge-toggle, .sh-vc-rail { display: none; }
  .sh-forum-shell,
  .sh-forum-shell.main-closed { width: 100%; height: auto; min-height: 0; flex: 1; border-left: none; border-top: 1px solid rgba(154, 214, 238, 0.24); }
  .sh-forum-shell.main-closed .sh-vc-sidebar { width: 100%; border-right: none; }
  .sh-vc-sidebar { width: 136px; }
  .sh-teams-grid { grid-template-columns: 1fr; }
}

/* ====== 手机竖屏兼容兜底布局（WebView 锁定竖屏时点击「我已横屏 / 兼容模式进入」启用） ====== */
#buaa-shooter-root.sh-mobile-portrait-compat .sh-lobby { flex-direction: column; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-stage-pane { flex: none; min-height: 50px; padding: 8px 10px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-stage-foot,
#buaa-shooter-root.sh-mobile-portrait-compat .sh-edge-toggle,
#buaa-shooter-root.sh-mobile-portrait-compat .sh-vc-rail { display: none; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-forum-shell,
#buaa-shooter-root.sh-mobile-portrait-compat .sh-forum-shell.main-closed {
  width: 100%;
  height: auto;
  min-height: 0;
  flex: 1;
  border-left: none;
  border-top: 1px solid rgba(154, 214, 238, 0.24);
}
#buaa-shooter-root.sh-mobile-portrait-compat .sh-forum-shell.main-closed .sh-vc-sidebar {
  width: 100%;
  border-right: none;
}
#buaa-shooter-root.sh-mobile-portrait-compat .sh-vc-sidebar { width: 126px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-teams-grid { grid-template-columns: 1fr; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-radar-wrap { top: max(8px, env(safe-area-inset-top)); left: 8px; gap: 2px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-radar-box { width: 68px; height: 68px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-radar-expand-badge { font-size: 8px; padding: 1px 3px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-radar-callout { font-size: 9px; padding: 1px 4px; width: 68px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-topbar {
  top: max(6px, env(safe-area-inset-top));
  left: auto;
  right: 8px;
  transform: none;
  padding: 3px 6px;
  gap: 4px;
}
#buaa-shooter-root.sh-mobile-portrait-compat .sh-score-side { min-width: 34px; gap: 3px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-score-num { font-size: 15px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-alive-dot { width: 4px; height: 8px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-timer-box { min-width: 48px; padding: 0 5px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-timer-val { font-size: 13px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-timer-sub { font-size: 8px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-touch-util-bar {
  top: calc(max(6px, env(safe-area-inset-top)) + 36px);
  right: 8px;
  gap: 4px;
  max-width: calc(100vw - 88px);
  flex-wrap: wrap;
  justify-content: flex-end;
}
#buaa-shooter-root.sh-mobile-portrait-compat .sh-tutil-btn { height: 26px; padding: 0 7px; font-size: 10.5px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-touch-look { top: 76px; left: 32%; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-tbtn-spike { left: 50%; right: auto; transform: translateX(-50%); bottom: 144px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-killfeed { top: calc(max(6px, env(safe-area-inset-top)) + 70px); right: 8px; gap: 2px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-kf-item { font-size: 10.5px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-airdrop-pill {
  top: calc(max(6px, env(safe-area-inset-top)) + 92px);
  font-size: 10.5px;
  padding: 3px 9px;
  max-width: 90vw;
}
#buaa-shooter-root.sh-mobile-portrait-compat .sh-comm-dock { top: calc(max(6px, env(safe-area-inset-top)) + 72px); bottom: auto; width: min(300px, 84vw); }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-comm-handle-row { display: none; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-comm-dock.chat-open .sh-chat-panel {
  height: min(148px, 34dvh);
  border-bottom: 1px solid rgba(138, 198, 224, 0.38);
  border-radius: 3px;
}
#buaa-shooter-root.sh-mobile-portrait-compat .sh-bottom {
  left: 8px;
  right: 8px;
  bottom: 192px;
  gap: 4px;
  align-items: stretch;
  justify-content: space-between;
  z-index: 5;
}
#buaa-shooter-root.sh-mobile-portrait-compat .sh-vitals { min-width: 0; height: auto; padding: 3px 6px; gap: 6px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-vital-lbl { font-size: 8px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-vital-val { font-size: 15px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-vital-val.sh { font-size: 12px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-skills-bar { margin-bottom: 0; height: auto; display: flex; gap: 3px; pointer-events: auto; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-skill-slot { width: 44px; height: auto; padding: 3px; cursor: pointer; pointer-events: auto; touch-action: manipulation; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-skill-top { font-size: 8.5px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-skill-nm { font-size: 9px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-ammo-box { min-width: 0; height: auto; padding: 3px 6px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-ammo-wpn { font-size: 9px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-ammo-nums { font-size: 15px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-ammo-nums small { font-size: 10px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-skill-k { display: none; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-ammo-sub { display: none; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-bm-tip { display: none; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-spike-prompt { bottom: 244px; padding: 4px 10px; min-width: 180px; font-size: 11px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-bigmap-stage { width: min(300px, 86vw); height: min(300px, 86vw); }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-modal { padding: 8px; }
#buaa-shooter-root.sh-mobile-portrait-compat .sh-modal-card { max-height: 90vh; padding: 10px 12px; }
`;
  document.head.appendChild(st);
}

export class ShooterUI {
  constructor(handlers = {}) {
    ensureStyles();
    this.handlers = handlers;
    this.selectedMapId = 'dorms_core';
    this.selectedMode = 'tdm';
    this.selectedTeamSize = 3;
    this.selectedAgentId = 'aero';
    this.selectedDiff = 'veteran';
    this.clubChannel = 'create'; // 'create' | 'room'
    this.mainOpen = false;      // 默认不展开右侧第 3 栏频道详情/聊天，点击侧栏后再展开
    this.panelCollapsed = false;
    this.lobbyChatMessages = [];
    this.voiceSnap = null;

    this.buyOpen = false;
    this.pauseOpen = false;
    this.scoreboardOpen = false;
    this.scoreboardInteractive = false;
    this.bigMapOpen = false;
    this.chatInputOpen = false;
    this.voiceTrayOpen = false;
    this.unreadChatCount = 0;
    this.chatChannel = 'all';
    this.bigMapZoom = 1.0;
    this.bigMapPanX = 0;
    this.bigMapPanZ = 0;
    this._lastMapBounds = null;
    this._lastPlayerPos = null;
    this._toastTimer = 0;
    this._toastMsg = '';
    this._toastTimeout = 0;
    this._chatPeekTimer = 0;
    this._bypassRotateGate = false;
    this.touchModeOverride = null; // null | 'touch' | 'desktop'
    this.lockPromptDismissed = false;
    this._lockPromptFallbackMode = false;
    this._screenLandscapeSignaled = false;
    this._physicalLandscapeHint = false;
    this._rotateCheckTimers = [];
    this._rotateCheckRaf = 0;
    this._lastScreenOrientationType = typeof screen !== 'undefined' ? String(screen?.orientation?.type || '') : '';

    // 多人联机状态缓存
    this.netConnected = false;
    this.netName = '北航特工';
    this.netUid = 0;
    this.mySid = 0;
    this.roomsList = [];
    this.currentRoom = null;
    this.chatMessages = [];
    this._lastSkillMarkup = '';

    this._buildDOM();
  }

  _buildDOM() {
    let root = document.getElementById('buaa-shooter-root');
    if (root) root.remove();

    root = document.createElement('div');
    root.id = 'buaa-shooter-root';
    root.hidden = true;

    root.innerHTML = `
      <!-- 0. 手机竖屏强制横屏拦截遮罩（手机端仅支持横屏） -->
      <div class="sh-rotate-gate" id="sh-rotate-gate">
        <div class="sh-rotate-phone-icon">↻</div>
        <div class="sh-rotate-title">请将手机横置游玩 · 无畏北航</div>
        <div class="sh-rotate-desc">战术射击模式仅支持手机横屏操作，横屏后将自动展开双拇指摇杆、滑动开火跟枪与全技能键位。</div>
        <div class="sh-rotate-status" id="sh-rotate-status" hidden></div>
        <div class="sh-rotate-actions">
          <button type="button" class="sh-btn-launch" id="sh-btn-try-landscape">↻ 尝试自动全屏横屏</button>
          <button type="button" class="sh-btn-secondary" id="sh-btn-rotate-bypass">我已横屏 / 兼容模式进入</button>
          <button type="button" class="sh-btn-ghost" id="sh-btn-rotate-exit">‹ 退出并返回社团大厅</button>
        </div>
      </div>

      <!-- 顶层轻量提示条（局外/大厅/横屏引导遮罩之上均可见；局内自动隐藏并由顶部统一提示条承载） -->
      <div class="sh-toast" id="sh-toast"></div>

      <!-- 1. 3D 高空鸟瞰 + 右侧「无畏北航社团」社区论坛模板（与虚拟社区 100% 统一：社团轨 + 频道/语音频道 + 主内容区） -->
      <div class="sh-lobby" id="sh-lobby">
        <div class="sh-stage-pane">
          <div class="sh-stage-topleft">
            <button type="button" class="map-back-btn" id="sh-stage-back-campus" title="返回校园（ESC）" aria-label="返回校园">‹ 返回</button>
          </div>
          <button type="button" class="sh-edge-toggle" id="sh-btn-edge-toggle" title="收起 / 展开右侧面板" aria-label="收起 / 展开右侧面板">
            <svg width="9" height="14" viewBox="0 0 9 14" fill="none" aria-hidden="true">
              <path d="M2 2L7 7L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>

          <div class="sh-stage-foot">
            <strong>无畏北航 · BUAA VALOR</strong>
            <span>WASD 移动 · 左键射击 · 右键开镜 · Ctrl/Z 蹲 · Space 跳 · B 买枪 · V 语音 · M 地图 · Enter 聊天</span>
          </div>
        </div>

        <div class="sh-forum-shell main-closed" id="sh-forum-shell">
          <!-- 栏 1：社区导航轨（与其他社团页 100% 一致：广场 / 社团与官方频道 / 加建社 / 好友 / 主页 / 分身） -->
          <div class="sh-vc-rail">
            <button type="button" class="sh-rail-btn" id="sh-rail-plaza" title="北航虚拟社区广场">广场</button>
            <div class="sh-rail-div"></div>
            <button type="button" class="sh-rail-btn game active" id="sh-rail-valor" title="无畏北航 · 官方频道" aria-label="无畏北航"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="0.75" y="0.75" width="22.5" height="22.5" rx="4.8" fill="#10253a" stroke="#e6c268" stroke-width="1.4"/><path d="M1.8 18.4L12 14.1L22.2 18.4V19.2C22.2 21 21 22.2 19.2 22.2H4.8C3 22.2 1.8 21 1.8 19.2Z" fill="#091624"/><path d="M4.3 6.1L9.2 6.1L13.1 17.9L9.5 17.9Z" fill="#ff4d63"/><path d="M19.7 6.1L15.1 6.1L12.7 13.7L15.9 13.7Z" fill="#52d6ff"/><path d="M12 4.5L13.7 6.8L12 9.1L10.3 6.8Z" fill="#f5cf6b"/></svg></button>
            <span class="sh-rail-lbl">无畏北航</span>
            <button type="button" class="sh-rail-btn game" id="sh-rail-beijing1" title="北京一号 · 校园试飞模拟器" aria-label="北京一号"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="0.75" y="0.75" width="22.5" height="22.5" rx="4.8" fill="#16528e" stroke="#6cc8f5" stroke-width="1.4"/><path d="M1.5 16.4L22.5 11.4V19.2C22.5 21 21 22.5 19.2 22.5H4.8C3 22.5 1.5 21 1.5 19.2Z" fill="#0c345c"/><path d="M2.2 19.3L10.8 13.8L9.2 13.3L15.6 9.1L12.9 13.4L14.4 13.8L5.3 20.5Z" fill="#f25c3b"/><path d="M14.5 9.4L7.1 6.7L5.7 7.9L11.7 11.5L13.8 17.7L15.1 16.3Z" fill="#cfe4f7"/><path d="M19.6 4.7L16.3 6.0L7.7 13.6L5.5 13.4L4.3 14.5L7.0 15.6L8.1 18.3L9.3 17.1L9.1 14.9L17.6 7.8Z" fill="#f4faff"/><path d="M5.2 3.5L5.7 4.6L6.8 5.1L5.7 5.6L5.2 6.7L4.7 5.6L3.6 5.1L4.7 4.6Z" fill="#f6d269"/></svg></button>
            <span class="sh-rail-lbl">北京一号</span>
            <div class="sh-rail-div"></div>
            <div class="sh-rail-clubs" id="sh-rail-clubs"></div>
            <button type="button" class="sh-rail-btn add" id="sh-rail-clubhub" title="搜索加入社团 / 新建社团">＋</button>
            <span class="sh-rail-lbl">加/建社</span>
            <div class="sh-rail-spacer"></div>
            <button type="button" class="sh-rail-tool friends" id="sh-rail-friends" title="好友在线列表（实时看好友位置与个性签名）">好友</button>
            <button type="button" class="sh-rail-tool profile" id="sh-rail-profile" title="个人主页与学生卡（档案 / 穿搭 / 社团 / 好友）">主页</button>
            <button type="button" class="sh-rail-tool vh" id="sh-rail-vh" title="我的唯一 AI 分身（人设 · 托管 · 记忆）">分身</button>
          </div>

          <!-- 栏 2：无畏北航具体房间频道侧栏 + 底部随场景联动的语音控制条 -->
          <div class="sh-vc-sidebar">
            <div class="sh-vc-sb-head">
              <div class="sh-vc-club-row">
                <span class="sh-vc-club-mono" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="0.75" y="0.75" width="22.5" height="22.5" rx="4.8" fill="#10253a" stroke="#e6c268" stroke-width="1.4"/><path d="M1.8 18.4L12 14.1L22.2 18.4V19.2C22.2 21 21 22.2 19.2 22.2H4.8C3 22.2 1.8 21 1.8 19.2Z" fill="#091624"/><path d="M4.3 6.1L9.2 6.1L13.1 17.9L9.5 17.9Z" fill="#ff4d63"/><path d="M19.7 6.1L15.1 6.1L12.7 13.7L15.9 13.7Z" fill="#52d6ff"/><path d="M12 4.5L13.7 6.8L12 9.1L10.3 6.8Z" fill="#f5cf6b"/></svg></span>
                <span class="sh-vc-club-name">无畏北航</span>
                <span class="sh-official-pill">官方</span>
              </div>
              <div class="sh-net-pill" id="sh-net-pill">○ 正在连接联机服...</div>
            </div>

            <div class="sh-vc-sb-scroll">
              <div class="sh-vc-sb-sec">
                <button type="button" class="sh-vc-create-room-btn" id="sh-btn-sb-create-room">＋ 创建新房间</button>
                <div class="sh-vc-sb-sec-hd">
                  <span class="sh-vc-sb-label" style="padding:0;">在线房间 · <span id="sh-tab-rooms-count">0</span></span>
                  <button type="button" class="sh-vc-sb-icon-btn" id="sh-btn-refresh-rooms" title="刷新在线房间">↻</button>
                </div>
                <div class="sh-sb-room-list" id="sh-room-list">
                  <div class="sh-sb-rooms-empty">暂无在线房间</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 栏 3：无畏北航主内容区（点左上角「＋ 创建新房间」展开建房配置，点已开房间直接加入并进入等待室） -->
          <div class="sh-vc-main is-offline" id="sh-lobby-panel" data-club-ch="create">
            <div class="sh-vc-main-head">
              <div class="sh-vc-head-meta">
                <div class="sh-vc-head-title" id="sh-main-title">创建新房间</div>
                <div class="sh-vc-head-sub" id="sh-main-sub" hidden></div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="sh-bm-btn" id="sh-btn-close-main" title="收起面板">×</button>
              </div>
            </div>

            <!-- 视图 1：创建新房间 -->
            <div class="sh-ch-view" data-ch-view="create" id="sh-rooms-browser">
              <div class="sh-panel-scroll">
                <div class="sh-create-sec" id="sh-create-room-section">
                  <div class="sh-input-row">
                    <input type="text" class="sh-input" id="sh-room-title-input" maxlength="22" placeholder="新房间名称（留空自动生成）">
                    <input type="text" class="sh-input" id="sh-room-pass-input" maxlength="16" placeholder="房间密码（留空公开）" autocomplete="off">
                  </div>
                  <div class="sh-seg-row" id="sh-mode-row"></div>
                  <div class="sh-mode-desc" id="sh-mode-desc"></div>
                  <div class="sh-seg-row" style="margin-top:7px;" id="sh-size-row">
                    <button type="button" class="sh-seg-btn active" data-size="3">3v3 紧凑快打</button>
                    <button type="button" class="sh-seg-btn" data-size="5">5v5 标准满编</button>
                  </div>
                  <div class="sh-seg-row" style="margin-top:6px;" id="sh-diff-row"></div>
                </div>

                <div>
                  <div class="sh-sec-head"><span>出战特工</span></div>
                  <div class="sh-agent-grid" id="sh-agent-grid"></div>
                  <div class="sh-agent-skills" id="sh-agent-skills"></div>
                </div>
              </div>

              <div class="sh-lobby-foot" id="sh-rooms-foot">
                <button type="button" class="sh-btn-launch" id="sh-btn-create-room">▶ 加入</button>
              </div>
            </div>

            <!-- 视图 2：已加入的具体房间等待室 -->
            <div class="sh-ch-view" data-ch-view="room">
              <div class="sh-room-view" id="sh-room-view" hidden>
                <div class="sh-room-shell">
                  <div class="sh-rv-head">
                    <div class="sh-rv-title-grp">
                      <span class="sh-room-code" id="sh-rv-code">----</span>
                      <span class="sh-room-vis pub" id="sh-rv-vis">公开房</span>
                      <span class="sh-rv-title" id="sh-rv-title">战术房间</span>
                      <span class="sh-rv-sub" id="sh-rv-sub">3v3 团队死斗</span>
                    </div>
                    <div class="sh-rv-actions">
                      <button type="button" class="sh-bm-btn" id="sh-btn-switch-team">⇄ 换阵营</button>
                      <button type="button" class="sh-bm-btn close" id="sh-btn-leave-room">‹ 离房</button>
                    </div>
                  </div>

                  <div class="sh-rv-body">
                    <div class="sh-rv-left">
                      <div class="sh-teams-grid">
                        <div class="sh-team-box atk">
                          <div class="sh-team-hd atk"><span>攻方 · ATK</span><span id="sh-rv-atk-cnt">0/3 真人</span></div>
                          <div id="sh-rv-atk-list" style="display:flex;flex-direction:column;gap:5px;"></div>
                        </div>
                        <div class="sh-team-box def">
                          <div class="sh-team-hd def"><span>守方 · DEF</span><span id="sh-rv-def-cnt">0/3 真人</span></div>
                          <div id="sh-rv-def-list" style="display:flex;flex-direction:column;gap:5px;"></div>
                        </div>
                      </div>
                      <div>
                        <div class="sh-sec-head" style="margin-bottom:5px;"><span>当前出战特工</span></div>
                        <div class="sh-rv-agent-strip" id="sh-rv-agent-strip"></div>
                      </div>
                    </div>

                    <div class="sh-rv-chat" style="min-height:150px;flex:1;">
                      <div class="sh-sec-head" style="margin-bottom:2px;"><span>房间聊天</span></div>
                      <div class="sh-chat-msgs" id="sh-rv-chat-msgs"></div>
                      <div class="sh-rv-comm-bar">
                        <div class="sh-voice-tray sh-rv-voice-tray" id="sh-rv-voice-tray" hidden></div>
                        <form class="sh-chat-form" id="sh-rv-chat-form">
                          <input type="text" class="sh-input" id="sh-rv-chat-input" maxlength="80" placeholder="打字聊天，回车发送...">
                          <button type="submit" class="sh-btn-join" style="padding:6px 11px;">发送</button>
                          <button type="button" id="sh-rv-voice-handle" class="sh-voice-handle sh-rv-voice-handle" aria-expanded="false" aria-controls="sh-rv-voice-tray" title="语音开关：控制喇叭与麦克风（快捷键 V）"></button>
                        </form>
                      </div>
                    </div>
                  </div>

                  <div class="sh-rv-foot">
                    <div class="sh-rv-wait-tip" id="sh-rv-wait-tip"></div>
                    <button type="button" class="sh-btn-launch" id="sh-btn-rv-start" style="width:auto;min-width:150px;">▶ 开始对战</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 密码房输入校验弹窗 -->
          <div class="sh-pw-modal" id="sh-pw-modal" hidden>
            <form class="sh-pw-card" id="sh-pw-form">
              <div class="sh-pw-head">
                <div class="sh-pw-title" id="sh-pw-title">输入房间密码</div>
                <span class="sh-room-vis lock">密码房</span>
              </div>
              <div class="sh-pw-sub" id="sh-pw-sub">该房间已由房主设置密码，输入正确密码后即可进入。</div>
              <div class="sh-pw-field">
                <input type="password" class="sh-input" id="sh-pw-input" maxlength="16" placeholder="请输入房间密码..." autocomplete="off">
                <button type="button" class="sh-bm-btn" id="sh-pw-toggle">显示</button>
              </div>
              <div class="sh-pw-err" id="sh-pw-err" hidden></div>
              <div class="sh-pw-actions">
                <button type="button" class="sh-bm-btn close" id="sh-pw-cancel">取消</button>
                <button type="submit" class="sh-btn-join" id="sh-pw-submit">确认进入</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <!-- 2. 局内战术 HUD -->
      <div class="sh-hud" id="sh-hud" hidden>
        <div class="sh-overhead-layer" id="sh-overhead-layer"></div>
        <div class="sh-dmg-vignette" id="sh-dmg-vig"></div>
        <div class="sh-flash-curtain" id="sh-flash-curtain"></div>

        <div class="sh-sniper-scope" id="sh-sniper-scope">
          <div class="sh-scope-mask"></div>
          <div class="sh-scope-h"></div>
          <div class="sh-scope-v"></div>
          <div class="sh-scope-dot"></div>
        </div>

        <div class="sh-crosshair" id="sh-crosshair">
          <div class="sh-ch-line" id="sh-ch-t"></div>
          <div class="sh-ch-line" id="sh-ch-b"></div>
          <div class="sh-ch-line" id="sh-ch-l"></div>
          <div class="sh-ch-line" id="sh-ch-r"></div>
          <div class="sh-ch-dot"></div>
        </div>
        <div class="sh-hitmark" id="sh-hitmark"></div>

        <div class="sh-radar-wrap" id="sh-radar-wrap" title="点击或按 M / CapsLock 放大战术地图">
          <div class="sh-radar-box">
            <canvas id="sh-radar-cv" width="352" height="352"></canvas>
            <span class="sh-radar-expand-badge">[M] 放大</span>
          </div>
          <div class="sh-radar-callout" id="sh-callout">中心环岛</div>
          <div class="sh-hud-voice" id="sh-hud-voice" hidden></div>
        </div>

        <div class="sh-topbar">
          <div class="sh-score-side">
            <span class="sh-score-num atk" id="sh-score-atk">0</span>
            <div class="sh-alive-dots" id="sh-dots-atk"></div>
          </div>
          <div class="sh-timer-box">
            <div class="sh-timer-val" id="sh-timer-val">00:00</div>
            <div class="sh-timer-sub" id="sh-timer-sub">团队死斗</div>
          </div>
          <div class="sh-score-side right">
            <div class="sh-alive-dots" id="sh-dots-def"></div>
            <span class="sh-score-num def" id="sh-score-def">0</span>
          </div>
        </div>

        <div class="sh-killfeed" id="sh-killfeed"></div>

        <div class="sh-airdrop-pill" id="sh-airdrop-pill">
          <span class="sh-airdrop-dot"></span>
          <span id="sh-airdrop-text">空投争夺点</span>
          <span class="sh-airdrop-sec" id="sh-airdrop-sec">10s</span>
        </div>

        <!-- 局内底部居中「聊天 + 语音」无缝组合坞（与校园主界面 #chat-dock 同源交互；原动作键变为语音开关） -->
        <section class="sh-comm-dock" id="sh-comm-dock" aria-label="局内文字聊天与语音开关">
          <div class="sh-comm-peek" id="sh-hud-chat-peek" aria-live="polite"></div>
          <div class="sh-voice-tray" id="sh-hud-voice-tray" hidden></div>
          <div class="sh-comm-handle-row" id="sh-comm-handle-row">
            <button type="button" id="sh-hud-chat-handle" class="sh-chat-handle" aria-expanded="false" aria-controls="sh-hud-chat-panel" title="打开局内聊天（快捷键 Enter / T）">
              <svg class="sh-chat-bubble-ico" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
                <rect x="2" y="2" width="12" height="9" fill="#091824"/>
                <rect x="1" y="3" width="14" height="7" fill="#091824"/>
                <rect x="3" y="11" width="4" height="2" fill="#091824"/>
                <rect x="2" y="13" width="2" height="2" fill="#091824"/>
                <rect x="2" y="3" width="12" height="7" fill="#d8f2fc"/>
                <rect x="3" y="10" width="3" height="2" fill="#d8f2fc"/>
                <rect x="3" y="3" width="10" height="1" fill="#ffffff"/>
                <rect x="4" y="6" width="2" height="2" fill="#1d8db8"/>
                <rect x="7" y="6" width="2" height="2" fill="#1d8db8"/>
                <rect x="10" y="6" width="2" height="2" fill="#1d8db8"/>
              </svg>
              <span class="sh-chat-handle-chev" aria-hidden="true"></span>
              <span id="sh-hud-chat-unread" class="sh-chat-unread-badge" hidden>0</span>
            </button>
            <button type="button" id="sh-hud-voice-handle" class="sh-voice-handle" aria-expanded="false" aria-controls="sh-hud-voice-tray" title="语音开关：独立控制喇叭与麦克风（V 键快捷切麦）"></button>
          </div>
          <div class="sh-chat-panel" id="sh-hud-chat-panel" aria-hidden="true">
            <div class="sh-hud-chat-log" id="sh-hud-chat-log"></div>
            <form class="sh-hud-chat-bar" id="sh-hud-chat-form" autocomplete="off">
              <button type="button" class="sh-chat-ch-btn" id="sh-hud-chat-ch" title="点击切换全部/队友频道">全部</button>
              <input type="text" class="sh-input" id="sh-hud-chat-input" maxlength="80" placeholder="输入消息，回车发送 · ESC 关闭">
              <button type="submit" class="sh-hud-chat-send">发送</button>
            </form>
          </div>
        </section>

        <div class="sh-banner" id="sh-banner">
          <div class="sh-banner-title" id="sh-banner-title"></div>
          <div class="sh-banner-sub" id="sh-banner-sub"></div>
        </div>

        <div class="sh-spike-prompt" id="sh-spike-prompt">
          <div id="sh-spike-text">长按 [4] 安放能源核芯</div>
          <div class="sh-spike-bar"><div class="sh-spike-fill" id="sh-spike-fill"></div></div>
        </div>

        <div class="sh-lock-prompt" id="sh-lock-prompt">
          <span id="sh-lock-prompt-text">点击画面锁定准星继续战斗 · Enter 聊天 · V 语音 · Ctrl/Z 蹲下 · M 放大地图</span>
          <span class="sh-lock-actions" id="sh-lock-actions" hidden>
            <button type="button" class="sh-lock-act-btn" id="sh-btn-retry-lock">重试锁鼠</button>
            <button type="button" class="sh-lock-act-btn gold" id="sh-btn-use-touch">切触控瞄准</button>
            <button type="button" class="sh-lock-act-btn dim" id="sh-btn-dismiss-lock" title="收起提示">×</button>
          </span>
        </div>

        <div class="sh-bottom">
          <div class="sh-vitals">
            <div class="sh-vital-col">
              <span class="sh-vital-lbl">护甲 SHIELD</span>
              <span class="sh-vital-val sh" id="sh-val-sh">25</span>
            </div>
            <div class="sh-vital-col">
              <span class="sh-vital-lbl">生命 HP</span>
              <span class="sh-vital-val hp" id="sh-val-hp">100</span>
            </div>
            <div class="sh-vital-col" id="sh-posture-col" style="padding-left:6px;border-left:1px solid rgba(82,200,242,0.18);">
              <span class="sh-vital-lbl" id="sh-posture-lbl">姿态 CTRL/Z</span>
              <span class="sh-vital-val" id="sh-val-posture" style="font-size:13px;line-height:24px;color:#9cc2d8;">站立</span>
            </div>
          </div>

          <div class="sh-skills-bar" id="sh-skills-bar"></div>

          <div class="sh-ammo-box">
            <div class="sh-ammo-wpn" id="sh-wpn-name">航刃 · Vandal</div>
            <div class="sh-ammo-nums"><span id="sh-ammo-mag">25</span> <small>/ <span id="sh-ammo-res">75</span></small></div>
            <div class="sh-ammo-sub" id="sh-ammo-sub">战术点 800 · [B] 军械库 · [Enter] 聊天</div>
          </div>
        </div>

        <!-- 移动端横屏专属人体工学 FPS 触控层 -->
        <div class="sh-touch-layer" id="sh-touch-layer">
          <div class="sh-touch-look" id="sh-touch-look"></div>
          <div class="sh-touch-util-bar">
            <button type="button" class="sh-tutil-btn" id="sh-tutil-mode" data-ta="toggleDesktop" hidden>键鼠模式</button>
            <button type="button" class="sh-tutil-btn" data-ta="scoreboard">战绩/好友</button>
            <button type="button" class="sh-tutil-btn" data-ta="chat">聊天</button>
            <button type="button" class="sh-tutil-btn" data-ta="voice">语音</button>
            <button type="button" class="sh-tutil-btn gold" data-ta="buy">军械库</button>
            <button type="button" class="sh-tutil-btn" data-ta="pause">菜单</button>
          </div>
          <button type="button" class="sh-tbtn sh-tbtn-fire-l" id="sh-tbtn-fire-l" data-ta="fireL">开火</button>
          <div class="sh-touch-joy" id="sh-touch-joy"><div class="sh-touch-knob" id="sh-touch-knob"></div></div>

          <button type="button" class="sh-tbtn sh-tbtn-fire-r" id="sh-tbtn-fire-r" data-ta="fireR">开火<br><span style="font-size:8.5px;font-weight:700;">滑动瞄</span></button>
          <button type="button" class="sh-tbtn sh-tbtn-ads" id="sh-tbtn-ads" data-ta="ads">开镜</button>
          <button type="button" class="sh-tbtn sh-tbtn-jump" data-ta="jump">跳</button>
          <button type="button" class="sh-tbtn sh-tbtn-crouch" id="sh-tbtn-crouch" data-ta="crouch">蹲</button>
          <button type="button" class="sh-tbtn sh-tbtn-reload" data-ta="reload">换弹</button>
          <button type="button" class="sh-tbtn sh-tbtn-wpn" data-ta="switchWpn">切枪</button>
          <button type="button" class="sh-tbtn sh-tbtn-spike" id="sh-tbtn-spike" data-ta="spike">长按装/拆包</button>
        </div>
      </div>

      <!-- 3. B 键军械库买枪面板 -->
      <div class="sh-modal" id="sh-buy-modal">
        <div class="sh-modal-card">
          <div class="sh-modal-head">
            <div class="sh-modal-title" id="sh-buy-title">北航战术军械库（按 B 关闭）</div>
            <div class="sh-creds-pill" id="sh-buy-creds">战术点：800</div>
          </div>
          <div class="sh-buy-grid" id="sh-buy-weapons"></div>
          <div class="sh-sec-head" style="margin-top:14px;"><span>战术光子护甲</span><small>吸收 66% 伤害</small></div>
          <div class="sh-seg-row" id="sh-buy-armors"></div>
          <div style="margin-top:14px;text-align:right;">
            <button type="button" class="sh-btn-ghost" id="sh-btn-close-buy">完成整备并回到战场 [B]</button>
          </div>
        </div>
      </div>

      <!-- 4. Tab / F2 / 手机「战绩/好友」战绩板（展示双方名单 + 真人一键加好友） -->
      <div class="sh-modal" id="sh-sb-modal" style="pointer-events:none;background:rgba(6,14,22,0.58);">
        <div class="sh-modal-card" style="width:min(700px,95vw);">
          <div class="sh-modal-head">
            <div class="sh-modal-title">双方战绩与玩家名单 · 学生公寓核心区</div>
            <div style="display:flex;align-items:center;gap:8px;">
              <div class="sh-creds-pill" id="sh-sb-score">0 : 0</div>
              <button type="button" class="sh-bm-btn close" id="sh-btn-close-sb" style="display:none;">× 关闭</button>
            </div>
          </div>
          <table class="sh-sb-table">
            <thead><tr><th>玩家 / 身份</th><th>阵营</th><th>特工</th><th>击杀</th><th>阵亡</th><th>状态</th><th>好友</th></tr></thead>
            <tbody id="sh-sb-body"></tbody>
          </table>
          <div style="margin-top:8px;font-size:11px;color:#8cb2c8;text-align:right;" id="sh-sb-tip">PC 按 [F2] 或 [ESC] 可解锁鼠标直接点击「+ 加好友」</div>
        </div>
      </div>

      <!-- 5. ESC 暂停 / 结算菜单（含本局双方玩家名单与快捷加好友） -->
      <div class="sh-modal" id="sh-pause-modal">
        <div class="sh-modal-card" style="width:min(460px,94vw);">
          <div class="sh-modal-head">
            <div class="sh-modal-title" id="sh-pause-title">战术演习暂停</div>
            <span style="font-size:12px;color:#8cb2c8;" id="sh-pause-sub">平行世界隔离中</span>
          </div>
          <div class="sh-sens-row">
            <span>鼠标灵敏度</span>
            <input type="range" id="sh-sens-slider" min="0.8" max="4.0" step="0.1" value="2.1" style="flex:1;">
            <span id="sh-sens-val" style="min-width:34px;text-align:right;color:#e6c268;">2.1</span>
          </div>
          <div class="sh-pause-roster" id="sh-pause-roster">
            <div class="sh-pause-roster-hd">本局双方玩家（真人可一键加好友）</div>
            <div id="sh-pause-roster-list"></div>
          </div>
          <div class="sh-pause-actions">
            <button type="button" class="sh-btn-launch" id="sh-btn-resume">▶ 返回战局继续战斗</button>
            <button type="button" class="sh-btn-ghost" id="sh-btn-restart">↻ 重新开始本局对战</button>
            <button type="button" class="sh-btn-ghost" id="sh-btn-back-lobby">◆ 返回联机大厅 / 切换房间</button>
            <button type="button" class="sh-btn-ghost" id="sh-btn-pause-exit" style="border-color:rgba(255,107,130,0.5);color:#ff9ba9;">‹ 退出平行世界 · 回到北航日常校园</button>
          </div>
        </div>
      </div>

      <!-- 6. M / CapsLock 战术全景放大地图 -->
      <div class="sh-modal sh-bigmap-modal" id="sh-bigmap-modal">
        <div class="sh-bigmap-card">
          <div class="sh-bigmap-head">
            <div class="sh-bigmap-title-wrap">
              <div class="sh-bigmap-title">战术全景地图 · 南区公寓—知行核心区</div>
              <div class="sh-bigmap-sub" id="sh-bigmap-sub">全区 13 栋楼 · 实时补给与点位监控</div>
            </div>
            <div class="sh-bigmap-tools">
              <button type="button" class="sh-bm-btn" id="sh-bm-zoom-out" title="缩小 [-]">−</button>
              <span class="sh-bm-zoom-val" id="sh-bm-zoom-val">1.0×</span>
              <button type="button" class="sh-bm-btn" id="sh-bm-zoom-in" title="放大 [+]">+</button>
              <button type="button" class="sh-bm-btn active" id="sh-bm-full" title="全景 1× [0]">全景</button>
              <button type="button" class="sh-bm-btn" id="sh-bm-focus" title="局部放大 1.7×">局部</button>
              <button type="button" class="sh-bm-btn" id="sh-bm-center" title="居中定位到当前位置">定位我</button>
              <button type="button" class="sh-bm-btn close" id="sh-bm-close" title="关闭地图 [M / ESC]">× 关闭</button>
            </div>
          </div>
          <div class="sh-bigmap-stage" id="sh-bigmap-stage">
            <canvas id="sh-bigmap-cv" width="900" height="900"></canvas>
          </div>
          <div class="sh-bigmap-legend">
            <div class="sh-bm-leg-items">
              <span class="sh-bm-leg"><i class="sh-bm-swatch dot" style="background:#ffd56b;"></i>空投预告</span>
              <span class="sh-bm-leg"><i class="sh-bm-swatch dot" style="background:#52f29c;"></i>贩卖机饮料</span>
              <span class="sh-bm-leg"><i class="sh-bm-swatch" style="background:#e6c268;"></i>A/B 包点</span>
              <span class="sh-bm-leg"><i class="sh-bm-swatch dot" style="background:#4fd2ff;"></i>队友</span>
              <span class="sh-bm-leg"><i class="sh-bm-swatch dot" style="background:#ff4e66;"></i>敌方</span>
            </div>
            <span class="sh-bm-tip">滚轮 / +/- 缩放 · 放大后拖拽平移 · M / ESC 关闭</span>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(root);
    this.root = root;
    this._cacheElements();
    this._renderLobbyOptions();
    this._bindEvents();
  }

  _cacheElements() {
    const q = (id) => this.root.querySelector('#' + id);
    this.elRotateGate = q('sh-rotate-gate');
    this.elRotateStatus = q('sh-rotate-status');
    this.elBtnRotateBypass = q('sh-btn-rotate-bypass');
    this.elLobby = q('sh-lobby');
    this.elForumShell = q('sh-forum-shell');
    this.elLobbyPanel = q('sh-lobby-panel');
    this.elRoomsBrowser = q('sh-rooms-browser');
    this.elTabRoomsCount = q('sh-tab-rooms-count');
    this.elSbAgentBadge = q('sh-sb-agent-badge');
    this.elSbChatBadge = q('sh-sb-chat-badge');
    this.elMainTitle = q('sh-main-title');
    this.elMainSub = q('sh-main-sub');
    this.elBtnRefreshRooms = q('sh-btn-refresh-rooms');
    this.elBtnEdgeToggle = q('sh-btn-edge-toggle');
    this.elCfgHeadTitle = q('sh-cfg-head-title');
    this.elStageMapLabel = q('sh-stage-map-label');
    this.elStageMapSize = q('sh-stage-map-size');
    this.elRailClubs = q('sh-rail-clubs');
    this.elRailFriends = q('sh-rail-friends');
    this.elBtnLobbyVoice = q('sh-btn-lobby-voice');
    this.elBtnRvVoice = q('sh-btn-rv-voice');
    this.elRvVoiceHandle = q('sh-rv-voice-handle');
    this.elRvVoiceTray = q('sh-rv-voice-tray');
    this.rvVoiceTrayOpen = false;
    this.elVoiceDock = q('sh-voice-dock');
    this.elHudVoice = q('sh-hud-voice');
    this.elClubChatList = q('sh-club-chat-list');
    this.elClubChatForm = q('sh-club-chat-form');
    this.elClubChatInput = q('sh-club-chat-input');
    this.elAgentQuickRow = q('sh-agent-quick-row');
    this.elSoloSummary = q('sh-solo-summary');
    this.elSoloModeRow = q('sh-solo-mode-row');
    this.elSoloSizeRow = q('sh-solo-size-row');
    this.elSoloDiffRow = q('sh-solo-diff-row');
    this.elBtnSoloLaunch = q('sh-btn-solo-launch');
    this.elRoomView = q('sh-room-view');
    this.elHud = q('sh-hud');
    this.elNetPill = q('sh-net-pill');
    this.elRoomsCount = q('sh-rooms-count');
    this.elRoomList = q('sh-room-list');
    this.elRoomTitleInput = q('sh-room-title-input');
    this.elRoomPassInput = q('sh-room-pass-input');
    this.elBtnCreateRoom = q('sh-btn-create-room');
    this.elBtnSbCreateRoom = q('sh-btn-sb-create-room');
    this.elBtnQuickCreate = q('sh-btn-quick-create');
    this.elCreateRoomSection = q('sh-create-room-section');

    this.elPwModal = q('sh-pw-modal');
    this.elPwForm = q('sh-pw-form');
    this.elPwTitle = q('sh-pw-title');
    this.elPwSub = q('sh-pw-sub');
    this.elPwInput = q('sh-pw-input');
    this.elPwToggle = q('sh-pw-toggle');
    this.elPwErr = q('sh-pw-err');
    this.elPwCancel = q('sh-pw-cancel');
    this._pwTargetRoomId = '';

    this.elRvCode = q('sh-rv-code');
    this.elRvVis = q('sh-rv-vis');
    this.elRvTitle = q('sh-rv-title');
    this.elRvSub = q('sh-rv-sub');
    this.elRvAtkCnt = q('sh-rv-atk-cnt');
    this.elRvDefCnt = q('sh-rv-def-cnt');
    this.elRvAtkList = q('sh-rv-atk-list');
    this.elRvDefList = q('sh-rv-def-list');
    this.elRvAgentStrip = q('sh-rv-agent-strip');
    this.elRvChatMsgs = q('sh-rv-chat-msgs');
    this.elRvChatForm = q('sh-rv-chat-form');
    this.elRvChatInput = q('sh-rv-chat-input');
    this.elRvWaitTip = q('sh-rv-wait-tip');
    this.elBtnRvStart = q('sh-btn-rv-start');

    this.elMapGrid = q('sh-map-grid');
    this.elMapDesc = q('sh-lobby-map-desc');
    this.elModeRow = q('sh-mode-row');
    this.elModeDesc = q('sh-mode-desc');
    this.elSizeRow = q('sh-size-row');
    this.elDiffRow = q('sh-diff-row');
    this.elAgentGrid = q('sh-agent-grid');
    this.elAgentSkills = q('sh-agent-skills');
    this.elBtnLaunch = q('sh-btn-launch');

    this.elOverheadLayer = q('sh-overhead-layer');
    this._overheadNodes = new Map();
    this._projV3 = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._toActor = new THREE.Vector3();
    this.elDmgVig = q('sh-dmg-vig');
    this.elFlashCurtain = q('sh-flash-curtain');
    this.elSniperScope = q('sh-sniper-scope');
    this.elCrosshair = q('sh-crosshair');
    this.elChT = q('sh-ch-t');
    this.elChB = q('sh-ch-b');
    this.elChL = q('sh-ch-l');
    this.elChR = q('sh-ch-r');
    this.elHitmark = q('sh-hitmark');

    this.elRadarWrap = q('sh-radar-wrap');
    this.radarCanvas = q('sh-radar-cv');
    this.radarCtx = this.radarCanvas ? this.radarCanvas.getContext('2d') : null;
    this.elCallout = q('sh-callout');
    this.elBigMapModal = q('sh-bigmap-modal');
    this.elBigMapStage = q('sh-bigmap-stage');
    this.bigMapCanvas = q('sh-bigmap-cv');
    this.bigMapCtx = this.bigMapCanvas ? this.bigMapCanvas.getContext('2d') : null;
    this.elBigMapSub = q('sh-bigmap-sub');
    this.elBmZoomVal = q('sh-bm-zoom-val');
    this.elBmBtnFull = q('sh-bm-full');
    this.elBmBtnFocus = q('sh-bm-focus');
    this.elScoreAtk = q('sh-score-atk');
    this.elScoreDef = q('sh-score-def');
    this.elDotsAtk = q('sh-dots-atk');
    this.elDotsDef = q('sh-dots-def');
    this.elTimerVal = q('sh-timer-val');
    this.elTimerSub = q('sh-timer-sub');
    this.elKillFeed = q('sh-killfeed');
    this.elAirdropPill = q('sh-airdrop-pill');
    this.elAirdropText = q('sh-airdrop-text');
    this.elAirdropSec = q('sh-airdrop-sec');
    this.elCommDock = q('sh-comm-dock');
    this.elHudChat = q('sh-comm-dock');
    this.elHudChatHandle = q('sh-hud-chat-handle');
    this.elHudChatUnread = q('sh-hud-chat-unread');
    this.elHudChatPanel = q('sh-hud-chat-panel');
    this.elHudChatPeek = q('sh-hud-chat-peek');
    this.elHudVoiceHandle = q('sh-hud-voice-handle');
    this.elHudVoiceTray = q('sh-hud-voice-tray');
    this.elHudChatLog = q('sh-hud-chat-log');
    this.elHudChatForm = q('sh-hud-chat-form');
    this.elHudChatCh = q('sh-hud-chat-ch');
    this.elHudChatInput = q('sh-hud-chat-input');
    this.elBanner = q('sh-banner');
    this.elBannerTitle = q('sh-banner-title');
    this.elBannerSub = q('sh-banner-sub');
    this.elToast = q('sh-toast');
    this.elSpikePrompt = q('sh-spike-prompt');
    this.elSpikeText = q('sh-spike-text');
    this.elSpikeFill = q('sh-spike-fill');
    this.elLockPrompt = q('sh-lock-prompt');
    this.elLockPromptText = q('sh-lock-prompt-text');
    this.elLockActions = q('sh-lock-actions');
    this.elBtnRetryLock = q('sh-btn-retry-lock');
    this.elBtnUseTouch = q('sh-btn-use-touch');
    this.elBtnDismissLock = q('sh-btn-dismiss-lock');

    this.elValHp = q('sh-val-hp');
    this.elValSh = q('sh-val-sh');
    this.elValPosture = q('sh-val-posture');
    this.elSkillsBar = q('sh-skills-bar');
    this.elWpnName = q('sh-wpn-name');
    this.elAmmoMag = q('sh-ammo-mag');
    this.elAmmoRes = q('sh-ammo-res');
    this.elAmmoSub = q('sh-ammo-sub');

    this.elBuyModal = q('sh-buy-modal');
    this.elBuyCreds = q('sh-buy-creds');
    this.elBuyWeapons = q('sh-buy-weapons');
    this.elBuyArmors = q('sh-buy-armors');

    this.elSbModal = q('sh-sb-modal');
    this.elSbScore = q('sh-sb-score');
    this.elSbBody = q('sh-sb-body');
    this.elBtnCloseSb = q('sh-btn-close-sb');

    this.elPauseModal = q('sh-pause-modal');
    this.elPauseTitle = q('sh-pause-title');
    this.elPauseSub = q('sh-pause-sub');
    this.elPauseRosterList = q('sh-pause-roster-list');
    this.elSensSlider = q('sh-sens-slider');
    this.elSensVal = q('sh-sens-val');

    this.elTouchLayer = q('sh-touch-layer');
    this.elTouchLook = q('sh-touch-look');
    this.elTutilMode = q('sh-tutil-mode');
    this.elTouchJoy = q('sh-touch-joy');
    this.elTouchKnob = q('sh-touch-knob');
    this.elTbtnFireL = q('sh-tbtn-fire-l');
    this.elTbtnFireR = q('sh-tbtn-fire-r');
    this.elTbtnAds = q('sh-tbtn-ads');
    this.elTbtnCrouch = q('sh-tbtn-crouch');
    this.elTbtnSpike = q('sh-tbtn-spike');
  }

  _renderLobbyOptions() {
    // 唯一实战地图：学生公寓核心区
    const curMap = SHOOTER_MAPS[this.selectedMapId] || SHOOTER_MAPS[SHOOTER_MAP_LIST[0]];
    this.selectedMapId = curMap.id;
    if (this.elMapGrid) {
      this.elMapGrid.innerHTML = `
        <div class="sh-map-single">
          <div class="sh-map-head">
            <span class="sh-map-title">${curMap.name}</span>
            <span class="sh-map-tag">${curMap.sizeLabel}</span>
          </div>
          <span class="sh-map-sub">${curMap.subtitle}</span>
        </div>`;
    }
    if (this.elMapDesc) {
      this.elMapDesc.textContent = `${curMap.name}（${curMap.subtitle}）— ${curMap.desc}`;
    }
    if (this.elStageMapLabel) this.elStageMapLabel.textContent = curMap.name;
    if (this.elStageMapSize) this.elStageMapSize.textContent = curMap.sizeLabel;
    this._syncClubChannelUI();
    if (this.elBtnLaunch) {
      this.elBtnLaunch.disabled = false;
      this.elBtnLaunch.textContent = `▶ 单人快速开战（纯 AI 演习）`;
    }
    if (this.elBtnCreateRoom) {
      this.elBtnCreateRoom.classList.remove('muted-net');
      this.elBtnCreateRoom.textContent = '▶ 加入';
    }

    // 2. 玩法模式
    const modeHtml = ['tdm', 'plant'].map((id) => {
      const md = SHOOTER_MODES[id];
      return `<button type="button" class="sh-seg-btn ${id === this.selectedMode ? 'active' : ''}" data-mode="${id}">${md.name}</button>`;
    }).join('');
    if (this.elModeRow) this.elModeRow.innerHTML = modeHtml;
    if (this.elSoloModeRow) this.elSoloModeRow.innerHTML = modeHtml;
    if (this.elModeDesc) this.elModeDesc.textContent = SHOOTER_MODES[this.selectedMode].desc;

    // 阵营人数同步
    for (const row of [this.elSizeRow, this.elSoloSizeRow]) {
      row?.querySelectorAll('.sh-seg-btn').forEach((b) =>
        b.classList.toggle('active', Number(b.dataset.size) === this.selectedTeamSize)
      );
    }

    // AI 难度同步
    const diffHtml = Object.values(AI_DIFFICULTIES).map((d) =>
      `<button type="button" class="sh-seg-btn ${d.id === this.selectedDiff ? 'active' : ''}" data-diff="${d.id}">AI · ${d.label}</button>`
    ).join('');
    if (this.elDiffRow) this.elDiffRow.innerHTML = diffHtml;
    if (this.elSoloDiffRow) this.elSoloDiffRow.innerHTML = diffHtml;

    // 3. 四位北航特工 + 三技能预览
    const agentHtml = AGENT_LIST.map((id) => {
      const a = AGENTS[id];
      return `
        <button type="button" class="sh-agent-card ${id === this.selectedAgentId ? 'active' : ''}" data-agent="${id}">
          <span class="sh-agent-dot" style="background:${a.accent};">${a.name[0]}</span>
          <span class="sh-agent-name">${a.name}</span>
          <span class="sh-agent-role">${a.role.split('·')[0].trim()}</span>
        </button>`;
    }).join('');
    if (this.elAgentGrid) this.elAgentGrid.innerHTML = agentHtml;
    if (this.elAgentQuickRow) this.elAgentQuickRow.innerHTML = agentHtml;

    const curAg = AGENTS[this.selectedAgentId];
    if (this.elSbAgentBadge) this.elSbAgentBadge.textContent = curAg.name;
    if (this.elAgentSkills) {
      this.elAgentSkills.innerHTML = ['E', 'Q', 'C'].map((k) => {
        const sk = curAg.skills[k];
        return `<div class="sh-sk-row"><span class="sh-sk-key">${k}</span><span class="sh-sk-name">${sk.name}</span><span class="sh-sk-desc">${sk.desc}</span></div>`;
      }).join('');
    }
    this._renderVoiceUI();
  }

  _bindEvents() {
    // 手机竖屏横置引导按钮
    this.root.querySelector('#sh-btn-try-landscape')?.addEventListener('click', async () => {
      let lockFailed = false;
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        lockFailed = true;
      }
      try {
        if (screen.orientation?.lock) {
          await screen.orientation.lock('landscape');
          this.handleOrientationSignal('screen.orientation');
        } else {
          lockFailed = true;
        }
      } catch {
        lockFailed = true;
      }
      if (lockFailed) {
        this._setRotateStatus('当前浏览器/应用内窗口禁止自动锁横屏，请关闭系统竖屏锁定后手动横置手机；若已横屏，可点击下方「我已横屏 / 兼容模式进入」。');
        this.showToast('请关闭系统竖屏锁定，并手动将手机横置');
      }
      this.syncOrientationGate();
      this.handlers.onViewportSync?.();
      this._scheduleOrientationRechecks(() => {
        if (this.elRotateGate?.classList.contains('show') && this.elRotateStatus?.hidden) {
          this._setRotateStatus('暂未检测到横屏尺寸切换，请手动横置手机或点击下方「我已横屏 / 兼容模式进入」。');
          this.showToast('请关闭系统竖屏锁定，并手动将手机横置');
        }
      });
    });
    this.elBtnRotateBypass?.addEventListener('click', () => {
      this._bypassRotateGate = true;
      this.syncOrientationGate();
      this.handlers.onViewportSync?.();
      this.showToast('已进入兼容模式，可正常游玩');
    });
    this.root.querySelector('#sh-btn-rotate-exit')?.addEventListener('click', () => {
      if (this.handlers.onBackToPlaza) this.handlers.onBackToPlaza({ mode: 'plaza' });
      else this.handlers.onExitCampus?.();
    });
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      this._onDeviceOrientation = (ev) => {
        if (!this.root || this.root.hidden || !this.elRotateGate?.classList.contains('show')) return;
        const g = ev?.gamma;
        const b = ev?.beta;
        if (typeof g !== 'number' || typeof b !== 'number' || !Number.isFinite(g) || !Number.isFinite(b)) return;
        if (Math.abs(g) >= 50 && Math.abs(b) <= 55) {
          this._physicalLandscapeHint = true;
          this._setRotateStatus('检测到手机已物理横置，若页面仍未自动旋转，可关闭系统方向锁定或点击下方「我已横屏 / 兼容模式进入」。');
        }
      };
      window.addEventListener('deviceorientation', this._onDeviceOrientation, { passive: true });
    }

    this.elMapGrid?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-map]');
      if (!btn) return;
      this.selectedMapId = btn.dataset.map;
      this._renderLobbyOptions();
      this.handlers.onPreviewMap?.(this.selectedMapId);
    });
    const onModeClick = (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      this.selectedMode = btn.dataset.mode;
      this._renderLobbyOptions();
    };
    this.elModeRow?.addEventListener('click', onModeClick);
    this.elSoloModeRow?.addEventListener('click', onModeClick);

    const onSizeClick = (e) => {
      const btn = e.target.closest('[data-size]');
      if (!btn) return;
      this.selectedTeamSize = Number(btn.dataset.size) || 3;
      this._renderLobbyOptions();
    };
    this.elSizeRow?.addEventListener('click', onSizeClick);
    this.elSoloSizeRow?.addEventListener('click', onSizeClick);

    const onDiffClick = (e) => {
      const btn = e.target.closest('[data-diff]');
      if (!btn) return;
      this.selectedDiff = btn.dataset.diff;
      this._renderLobbyOptions();
    };
    this.elDiffRow?.addEventListener('click', onDiffClick);
    this.elSoloDiffRow?.addEventListener('click', onDiffClick);

    const onAgentClick = (e) => {
      const btn = e.target.closest('[data-agent]');
      if (!btn) return;
      this.selectedAgentId = btn.dataset.agent;
      this._renderLobbyOptions();
    };
    this.elAgentGrid?.addEventListener('click', onAgentClick);
    this.elAgentQuickRow?.addEventListener('click', onAgentClick);

    // 频道侧栏点击（默认未展开第 3 栏，点击任意项展开，再次点击当前已展开项可收起）
    this.root.querySelectorAll('button[data-club-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = btn.dataset.clubCh;
        const inWaitRoom = Boolean(this.currentRoom && this.currentRoom.status === 'waiting');
        if (this.mainOpen && this.clubChannel === ch && !(inWaitRoom && ch === 'rooms')) {
          this.setMainOpen(false);
        } else {
          this.setClubChannel(ch, true);
        }
      });
    });
    this.root.querySelector('#sh-btn-close-main')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setMainOpen(false);
    });
    this.root.querySelector('#sh-btn-switch-multi')?.addEventListener('click', () => {
      this.setClubChannel('rooms', true);
      this.handlers.onRefreshRooms?.();
    });
    this.root.querySelector('#sh-btn-agent-go-rooms')?.addEventListener('click', () => this.setClubChannel('rooms', true));
    this.root.querySelector('#sh-stage-back-campus')?.addEventListener('click', () => this.handlers.onExitCampus?.());
    this.root.querySelector('#sh-rail-plaza')?.addEventListener('click', () => this.handlers.onBackToPlaza?.({ mode: 'plaza' }));
    this.root.querySelector('#sh-rail-beijing1')?.addEventListener('click', () => this.handlers.onBackToPlaza?.({ mode: 'beijing1' }));
    this.root.querySelector('#sh-rail-clubhub')?.addEventListener('click', () => this.handlers.onBackToPlaza?.({ mode: 'club_hub' }));
    this.root.querySelector('#sh-rail-vh')?.addEventListener('click', () => this.handlers.onBackToPlaza?.({ mode: 'vh_studio' }));
    this.elRailFriends?.addEventListener('click', () => this.handlers.onRailFriends?.());
    this.root.querySelector('#sh-rail-profile')?.addEventListener('click', () => this.handlers.onRailProfile?.());
    this.elRailClubs?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rail-club]');
      if (!btn) return;
      this.handlers.onBackToPlaza?.({ clubId: Number(btn.dataset.railClub) });
    });
    this.elBtnEdgeToggle?.addEventListener('click', () => {
      this.panelCollapsed = !this.panelCollapsed;
      this.elLobby?.classList.toggle('panel-collapsed', this.panelCollapsed);
      this.elBtnEdgeToggle?.classList.toggle('collapsed', this.panelCollapsed);
    });
    this.elBtnSoloLaunch?.addEventListener('click', () => {
      const mapDef = SHOOTER_MAPS[this.selectedMapId];
      if (!mapDef || !mapDef.available) return;
      this.handlers.onStartMatch?.({
        mapId: this.selectedMapId,
        mode: this.selectedMode,
        teamSize: this.selectedTeamSize,
        agentId: this.selectedAgentId,
        difficulty: this.selectedDiff,
      });
    });

    // 房间内/综合频道语音一键开关 + 底部与局内语音控件委托
    const toggleTargetVoice = (chId, chName) => {
      if (this.voiceSnap?.connected && this.voiceSnap.channelId === chId) {
        this.handlers.onVoiceLeave?.();
      } else {
        this.handlers.onVoiceJoin?.(chId, chName);
      }
    };
    this.elBtnRvVoice?.addEventListener('click', () => {
      if (!this.currentRoom) return;
      toggleTargetVoice(`room:${this.currentRoom.id}`, `房间 ${this.currentRoom.id} 语音`);
    });
    this.elBtnLobbyVoice?.addEventListener('click', () => {
      toggleTargetVoice('lobby_all', '大厅语音');
    });
    const handleVoiceAction = (e) => {
      const btn = e.target.closest('[data-voice-act]');
      if (!btn) return;
      e.stopPropagation();
      const act = btn.dataset.voiceAct;
      if (act === 'join_default') {
        const chId = this.currentRoom ? `room:${this.currentRoom.id}` : 'lobby_all';
        const chName = this.currentRoom ? `房间 ${this.currentRoom.id} 语音` : '大厅语音';
        this.handlers.onVoiceJoin?.(chId, chName);
      } else if (act === 'switch_room_voice' && this.currentRoom) {
        this.handlers.onVoiceJoin?.(`room:${this.currentRoom.id}`, `房间 ${this.currentRoom.id} 语音`);
      } else if (act === 'toggle_speaker') this.handlers.onVoiceToggleSpeaker?.();
      else if (act === 'toggle_mic') this.handlers.onVoiceToggleMic?.();
      else if (act === 'mute') this.handlers.onVoiceToggleMute?.();
      else if (act === 'deafen') this.handlers.onVoiceToggleDeafen?.();
      else if (act === 'ptt') this.handlers.onVoiceTogglePtt?.();
      else if (act === 'leave') this.handlers.onVoiceLeave?.();
      else if (act === 'close_tray') {
        this.setVoiceTrayOpen(false);
        this.setRvVoiceTrayOpen(false);
        this.handlers.onResume?.();
      }
    };
    this.elVoiceDock?.addEventListener('click', handleVoiceAction);
    this.elHudVoice?.addEventListener('click', handleVoiceAction);
    this.elHudVoiceTray?.addEventListener('click', handleVoiceAction);
    this.elRvVoiceTray?.addEventListener('click', handleVoiceAction);
    this.elRvVoiceHandle?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setRvVoiceTrayOpen(!this.rvVoiceTrayOpen);
    });

    // 底部「聊天 + 语音」组合坞手柄点击（与主界面外 #chat-dock / #btn-action-dock 完全一致）
    this.elHudChatHandle?.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !this.chatInputOpen;
      this.setChatInputOpen(next);
      if (!next) this.handlers.onResume?.();
    });
    this.elHudVoiceHandle?.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !this.voiceTrayOpen;
      this.setVoiceTrayOpen(next);
      if (!next) this.handlers.onResume?.();
    });

    // 社团综合频道打字聊天
    this.elClubChatForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = (this.elClubChatInput?.value || '').trim();
      if (!txt) return;
      this.elClubChatInput.value = '';
      this.handlers.onSendLobbyChat?.(txt);
    });

    // 联机大厅：刷新房间 / 创建新房间 / 点已开房间直接加入
    this.root.querySelector('#sh-btn-refresh-rooms')?.addEventListener('click', () => {
      this.handlers.onRefreshRooms?.();
    });
    this.elBtnSbCreateRoom?.addEventListener('click', () => this.openCreateRoomPanel());
    const onCreateInputKeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.elBtnCreateRoom?.click();
      }
    };
    this.elRoomTitleInput?.addEventListener('keydown', onCreateInputKeydown);
    this.elRoomPassInput?.addEventListener('keydown', onCreateInputKeydown);
    this.elBtnCreateRoom?.addEventListener('click', () => {
      if (!this.netConnected) {
        const mapDef = SHOOTER_MAPS[this.selectedMapId];
        if (!mapDef || !mapDef.available) return;
        this.handlers.onStartMatch?.({
          mapId: this.selectedMapId,
          mode: this.selectedMode,
          teamSize: this.selectedTeamSize,
          agentId: this.selectedAgentId,
          difficulty: this.selectedDiff,
        });
        return;
      }
      const password = (this.elRoomPassInput?.value || '').trim();
      this.handlers.onCreateRoom?.({
        title: (this.elRoomTitleInput?.value || '').trim(),
        password,
        mode: this.selectedMode,
        teamSize: this.selectedTeamSize,
        difficulty: this.selectedDiff,
        agentId: this.selectedAgentId,
      });
      if (this.elRoomPassInput) this.elRoomPassInput.value = '';
    });
    this.elRoomList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-join-room]');
      if (!btn || btn.disabled) return;
      const roomId = btn.dataset.joinRoom;
      if (this.currentRoom && this.currentRoom.id === roomId) {
        if (this.mainOpen && this.clubChannel === 'room') {
          this.setMainOpen(false);
        } else {
          this.setClubChannel('room', true);
        }
        return;
      }
      if (btn.dataset.roomLocked === '1') {
        this.openPasswordModal(roomId, btn.dataset.roomTitle || '');
        return;
      }
      this.handlers.onJoinRoom?.(roomId, this.selectedAgentId, '');
    });
    this.elPwForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const pw = (this.elPwInput?.value || '').trim();
      if (!pw) {
        this.showRoomPasswordError(this._pwTargetRoomId, '请输入房间密码');
        return;
      }
      if (this.elPwErr) this.elPwErr.hidden = true;
      this.handlers.onJoinRoom?.(this._pwTargetRoomId, this.selectedAgentId, pw);
    });
    this.elPwToggle?.addEventListener('click', () => {
      if (!this.elPwInput) return;
      const show = this.elPwInput.type === 'password';
      this.elPwInput.type = show ? 'text' : 'password';
      if (this.elPwToggle) this.elPwToggle.textContent = show ? '隐藏' : '显示';
      this.elPwInput.focus();
    });
    this.elPwCancel?.addEventListener('click', () => this.closePasswordModal());
    this.elPwModal?.addEventListener('click', (e) => {
      if (e.target === this.elPwModal) this.closePasswordModal();
    });
    this.elPwInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.closePasswordModal();
      }
    });

    // 等待房间按钮与聊天
    this.root.querySelector('#sh-btn-switch-team')?.addEventListener('click', () => this.handlers.onSwitchTeam?.());
    this.root.querySelector('#sh-btn-leave-room')?.addEventListener('click', () => this.handlers.onLeaveRoom?.());
    this.elBtnRvStart?.addEventListener('click', () => this.handlers.onRoomStartMatch?.());
    this.elRvAgentStrip?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rv-agent]');
      if (!btn) return;
      this.selectedAgentId = btn.dataset.rvAgent;
      this.handlers.onSelectRoomAgent?.(this.selectedAgentId);
    });
    this.elRvChatForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = (this.elRvChatInput?.value || '').trim();
      if (!txt) return;
      this.elRvChatInput.value = '';
      this.handlers.onSendChat?.(txt, 'all');
    });

    // 统一委托：等待房 / 战绩板 / 暂停菜单「+ 加好友」点击
    const handleFriendClick = (e) => {
      const btn = e.target.closest('[data-add-friend]');
      if (!btn || btn.classList.contains('done')) return;
      e.stopPropagation();
      this.handlers.onAddFriend?.(Number(btn.dataset.addFriend || 0), btn.dataset.friendName || '');
    };
    this.elRoomView?.addEventListener('click', handleFriendClick);
    this.elSbModal?.addEventListener('click', (e) => {
      handleFriendClick(e);
      if (this.scoreboardInteractive && e.target === this.elSbModal) {
        this.setScoreboardOpen(false);
        this.handlers.onResume?.();
      }
    });
    this.elPauseModal?.addEventListener('click', handleFriendClick);
    this.elBtnCloseSb?.addEventListener('click', () => {
      this.setScoreboardOpen(false);
      this.handlers.onResume?.();
    });

    // 局内文字聊天提交与频道切换（点击顶部手柄或按 Enter 展开，按 ESC 收起）
    this.elHudChatCh?.addEventListener('click', () => {
      this.chatChannel = this.chatChannel === 'all' ? 'team' : 'all';
      this.elHudChatCh.textContent = this.chatChannel === 'team' ? '队友' : '全部';
      this.elHudChatCh.classList.toggle('team', this.chatChannel === 'team');
      this.elHudChatInput?.focus();
    });
    this.elHudChatForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = (this.elHudChatInput?.value || '').trim();
      if (txt) {
        this.elHudChatInput.value = '';
        this.handlers.onSendChat?.(txt, this.chatChannel);
      }
      this.setChatInputOpen(false);
      this.handlers.onResume?.();
    });

    // 底部技能栏点击（方便手机横屏直接点 Q / E / C 放技能）
    this.elSkillsBar?.addEventListener('pointerdown', (e) => {
      const slot = e.target.closest('[data-skill-key]');
      if (!slot) return;
      e.preventDefault();
      e.stopPropagation();
      const k = slot.dataset.skillKey;
      if (k === 'Q') this.handlers.onTouchAction?.('skillQ');
      else if (k === 'E') this.handlers.onTouchAction?.('skillE');
      else if (k === 'C') this.handlers.onTouchAction?.('skillC');
    });

    this.elBtnLaunch?.addEventListener('click', () => {
      const mapDef = SHOOTER_MAPS[this.selectedMapId];
      if (!mapDef || !mapDef.available) return;
      this.handlers.onStartMatch?.({
        mapId: this.selectedMapId,
        mode: this.selectedMode,
        teamSize: this.selectedTeamSize,
        agentId: this.selectedAgentId,
        difficulty: this.selectedDiff,
      });
    });

    this.root.querySelector('#sh-btn-close-buy').addEventListener('click', () => this.setBuyOpen(false));
    this.root.querySelector('#sh-btn-resume').addEventListener('click', () => {
      this.setPauseOpen(false);
      this.handlers.onResume?.();
    });
    this.root.querySelector('#sh-btn-restart').addEventListener('click', () => {
      this.setPauseOpen(false);
      this.handlers.onStartMatch?.({
        mapId: this.selectedMapId,
        mode: this.selectedMode,
        teamSize: this.selectedTeamSize,
        agentId: this.selectedAgentId,
        difficulty: this.selectedDiff,
      });
    });
    this.root.querySelector('#sh-btn-back-lobby').addEventListener('click', () => {
      this.setPauseOpen(false);
      this.setBuyOpen(false);
      this.handlers.onBackToLobby?.();
    });
    this.root.querySelector('#sh-btn-pause-exit').addEventListener('click', () => {
      this.setPauseOpen(false);
      this.handlers.onExitCampus?.();
    });

    this.elLockPrompt.addEventListener('click', () => {
      if (!this._lockPromptFallbackMode) {
        this.handlers.onRequestLock?.();
      }
    });
    this.elBtnRetryLock?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.lockPromptDismissed = false;
      this.handlers.onRequestLock?.();
    });
    this.elBtnUseTouch?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setTouchModeOverride('touch');
    });
    this.elBtnDismissLock?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.lockPromptDismissed = true;
      if (this._hudCache) this._hudCache.lockShow = false;
      this.elLockPrompt?.classList.remove('show');
    });

    // 点击/轻触左上角小地图打开战术放大地图（忽略下方语音频道浮条点击）
    this.elRadarWrap?.addEventListener('click', (e) => {
      if (e.target.closest('#sh-hud-voice')) return;
      e.stopPropagation();
      if (this.buyOpen || this.pauseOpen) return;
      this.setBigMapOpen(!this.bigMapOpen);
    });

    // 放大地图工具栏、滚轮缩放与拖拽平移
    this.root.querySelector('#sh-bm-zoom-in')?.addEventListener('click', () => this.adjustBigMapZoom(0.35));
    this.root.querySelector('#sh-bm-zoom-out')?.addEventListener('click', () => this.adjustBigMapZoom(-0.35));
    this.elBmBtnFull?.addEventListener('click', () => this.adjustBigMapZoom(1.0, true));
    this.elBmBtnFocus?.addEventListener('click', () => this.adjustBigMapZoom(1.7, true, true));
    this.root.querySelector('#sh-bm-center')?.addEventListener('click', () => this.centerBigMapOnPlayer());
    const closeBigMap = () => {
      if (!this.bigMapOpen) return;
      this.setBigMapOpen(false);
      this.handlers.onResume?.();
    };
    this.root.querySelector('#sh-bm-close')?.addEventListener('click', closeBigMap);
    this.elBigMapModal?.addEventListener('click', (e) => {
      if (e.target === this.elBigMapModal) closeBigMap();
    });
    this.elBigMapStage?.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.adjustBigMapZoom(e.deltaY < 0 ? 0.25 : -0.25);
    }, { passive: false });

    let bmDragPid = null;
    let bmLastX = 0;
    let bmLastY = 0;
    this.elBigMapStage?.addEventListener('pointerdown', (e) => {
      if (this.bigMapZoom <= 1.01) return;
      bmDragPid = e.pointerId;
      bmLastX = e.clientX;
      bmLastY = e.clientY;
      this.elBigMapStage.classList.add('dragging');
      this.elBigMapStage.setPointerCapture(bmDragPid);
    });
    this.elBigMapStage?.addEventListener('pointermove', (e) => {
      if (e.pointerId !== bmDragPid || !this._lastMapBounds) return;
      const dx = e.clientX - bmLastX;
      const dy = e.clientY - bmLastY;
      bmLastX = e.clientX;
      bmLastY = e.clientY;
      const rect = this.elBigMapStage.getBoundingClientRect();
      const b = this._lastMapBounds;
      const spanX = b.maxX - b.minX;
      const spanZ = b.maxZ - b.minZ;
      const W = this.bigMapCanvas.width;
      const H = this.bigMapCanvas.height;
      const pad = 34;
      const baseScale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
      const cssScale = baseScale * this.bigMapZoom * (Math.max(1, rect.width) / W);
      this.bigMapPanX -= dx / cssScale;
      this.bigMapPanZ -= dy / cssScale;
      this._clampBigMapPan();
    });
    const endBmDrag = (e) => {
      if (e.pointerId !== bmDragPid) return;
      bmDragPid = null;
      this.elBigMapStage?.classList.remove('dragging');
    };
    this.elBigMapStage?.addEventListener('pointerup', endBmDrag);
    this.elBigMapStage?.addEventListener('pointercancel', endBmDrag);

    this.elSensSlider.addEventListener('input', () => {
      const val = parseFloat(this.elSensSlider.value) || 2.1;
      this.elSensVal.textContent = val.toFixed(1);
      this.handlers.onSensitivityChange?.(val * 0.001);
    });

    // 军械库购买点击
    this.elBuyWeapons.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wpn]');
      if (!btn || btn.classList.contains('cant')) return;
      this.handlers.onBuyWeapon?.(btn.dataset.wpn);
    });
    this.elBuyArmors.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-armor]');
      if (!btn) return;
      this.handlers.onBuyArmor?.(btn.dataset.armor);
    });

    this._bindTouchControls();
  }

  _bindTouchControls() {
    // 1. 左侧虚拟摇杆（360° 模拟走/跑）
    let joyPid = null;
    const updateJoy = (clientX, clientY) => {
      const rect = this.elTouchJoy.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.42;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > maxR) { dx = (dx / len) * maxR; dy = (dy / len) * maxR; }
      this.elTouchKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.handlers.onTouchMove?.(dx / maxR, dy / maxR);
    };
    this.elTouchJoy.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      joyPid = e.pointerId;
      this.elTouchJoy.setPointerCapture(joyPid);
      updateJoy(e.clientX, e.clientY);
    });
    this.elTouchJoy.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPid) return;
      updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== joyPid) return;
      joyPid = null;
      this.elTouchKnob.style.transform = 'translate(0px, 0px)';
      this.handlers.onTouchMove?.(0, 0);
    };
    this.elTouchJoy.addEventListener('pointerup', endJoy);
    this.elTouchJoy.addEventListener('pointercancel', endJoy);

    // 2. 右半屏空白区域划屏瞄准
    let lookPid = null;
    let lastLx = 0, lastLy = 0;
    this.elTouchLook.addEventListener('pointerdown', (e) => {
      lookPid = e.pointerId;
      lastLx = e.clientX; lastLy = e.clientY;
      try { this.elTouchLook.setPointerCapture(lookPid); } catch {}
    });
    this.elTouchLook.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookPid) return;
      if (e.pointerType === 'mouse' && typeof e.buttons === 'number' && e.buttons === 0) {
        lookPid = null;
        return;
      }
      const dx = e.clientX - lastLx;
      const dy = e.clientY - lastLy;
      lastLx = e.clientX; lastLy = e.clientY;
      this.handlers.onTouchLook?.(dx, dy);
    });
    const endLook = (e) => { if (e.pointerId === lookPid) lookPid = null; };
    this.elTouchLook.addEventListener('pointerup', endLook);
    this.elTouchLook.addEventListener('pointercancel', endLook);

    // 3. 右手主开火大圆钮：按住开火 + 滑动跟枪瞄准二合一！
    let fireRPid = null;
    let fireRx = 0, fireRy = 0;
    if (this.elTbtnFireR) {
      this.elTbtnFireR.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fireRPid = e.pointerId;
        fireRx = e.clientX;
        fireRy = e.clientY;
        this.elTbtnFireR.setPointerCapture(fireRPid);
        this.elTbtnFireR.classList.add('active');
        this.handlers.onTouchFire?.(true);
      });
      this.elTbtnFireR.addEventListener('pointermove', (e) => {
        if (e.pointerId !== fireRPid) return;
        const dx = e.clientX - fireRx;
        const dy = e.clientY - fireRy;
        fireRx = e.clientX;
        fireRy = e.clientY;
        this.handlers.onTouchLook?.(dx, dy);
      });
      const endFireR = (e) => {
        if (e.pointerId !== fireRPid) return;
        fireRPid = null;
        this.elTbtnFireR.classList.remove('active');
        this.handlers.onTouchFire?.(false);
      };
      this.elTbtnFireR.addEventListener('pointerup', endFireR);
      this.elTbtnFireR.addEventListener('pointercancel', endFireR);
    }

    // 4. 左手辅助静态开火按钮
    if (this.elTbtnFireL) {
      this.elTbtnFireL.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.elTbtnFireL.classList.add('active');
        this.handlers.onTouchFire?.(true);
      });
      const endFireL = () => {
        this.elTbtnFireL.classList.remove('active');
        this.handlers.onTouchFire?.(false);
      };
      this.elTbtnFireL.addEventListener('pointerup', endFireL);
      this.elTbtnFireL.addEventListener('pointercancel', endFireL);
    }

    // 5. 情境长按装/拆包按钮
    if (this.elTbtnSpike) {
      this.elTbtnSpike.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.handlers.onTouchSpike?.(true);
      });
      const endSp = () => this.handlers.onTouchSpike?.(false);
      this.elTbtnSpike.addEventListener('pointerup', endSp);
      this.elTbtnSpike.addEventListener('pointercancel', endSp);
    }

    // 6. 其余动作键与顶部工具栏
    this.root.querySelectorAll('.sh-tbtn, .sh-tutil-btn').forEach((btn) => {
      const act = btn.dataset.ta;
      if (!act || act === 'fireR' || act === 'fireL' || act === 'spike') return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (act === 'toggleDesktop') {
          this.setTouchModeOverride('desktop');
          return;
        }
        this.handlers.onTouchAction?.(act);
      });
    });
  }

  _syncLockPromptMode(lockFailed) {
    this._lockPromptFallbackMode = Boolean(lockFailed);
    this.elLockPrompt?.classList.toggle('fallback', this._lockPromptFallbackMode);
    if (this.elLockActions) this.elLockActions.hidden = !this._lockPromptFallbackMode;
    if (this.elLockPromptText) {
      const isWeChat = /MicroMessenger/i.test(navigator?.userAgent || '');
      this.elLockPromptText.textContent = this._lockPromptFallbackMode
        ? (isWeChat
          ? '微信内置浏览器不支持锁鼠 · 按住左/右键拖拽转视角（左键点射/右键开镜），可用 Chrome/Edge 打开获原生锁鼠'
          : '当前浏览器不支持锁鼠 · 按住左/右键拖拽转视角（左键点射/右键开镜），可用 Chrome/Edge 打开获原生锁鼠')
        : '点击画面锁定准星继续战斗 · Enter 聊天 · V 语音 · Ctrl/Z 蹲下 · M 放大地图';
    }
  }

  setTouchModeOverride(mode = null) {
    const mob = this.isMobileDevice();
    if (mode === 'touch') {
      this.touchModeOverride = 'touch';
    } else if (mode === 'desktop') {
      this.touchModeOverride = mob ? 'desktop' : null;
    } else {
      this.touchModeOverride = null;
    }
    this.lockPromptDismissed = false;
    this.syncOrientationGate();
    this.handlers.onTouchModeChange?.(this.touchModeOverride);
  }

  // ===== 手机端检测与仅支持横屏强制拦截 =====
  _getViewportSize() {
    const docEl = typeof document !== 'undefined' ? document.documentElement : null;
    const iw = window.innerWidth || 0;
    const ih = window.innerHeight || 0;
    const cw = docEl?.clientWidth || 0;
    const ch = docEl?.clientHeight || 0;
    const vv = window.visualViewport;
    const vw = vv?.width || 0;
    const vh = vv?.height || 0;
    const w = Math.max(1, iw || cw || vw || 1);
    const h = Math.max(1, ih || ch || vh || 1);
    return { w, h, iw, ih, cw, ch, vw, vh };
  }

  _isDimensionsLandscape() {
    const { iw, ih, cw, ch, vw, vh } = this._getViewportSize();
    if (iw > 0 && ih > 0 && iw >= ih) return true;
    if (cw > 0 && ch > 0 && cw >= ch) return true;
    if (window.matchMedia?.('(orientation: landscape)')?.matches) return true;
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const tag = activeEl?.tagName;
    const editingText = tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(activeEl?.isContentEditable);
    if (!editingText && vw > 0 && vh > 0 && vw >= vh) return true;
    return false;
  }

  _isViewportLandscape() {
    return this._isDimensionsLandscape() || Boolean(this._screenLandscapeSignaled);
  }

  handleOrientationSignal(source = '') {
    const soType = typeof screen !== 'undefined' ? String(screen?.orientation?.type || '') : '';
    const winOri = typeof window.orientation === 'number' ? window.orientation : null;
    const soLandscape = soType.startsWith('landscape');
    const soPortrait = soType.startsWith('portrait');
    const winLandscape = winOri !== null && Math.abs(winOri) === 90;
    const winPortrait = winOri === 0;
    if (
      winLandscape ||
      (soLandscape && (source === 'screen.orientation' || this._lastScreenOrientationType.startsWith('portrait')))
    ) {
      this._screenLandscapeSignaled = true;
    } else if ((soPortrait || winPortrait) && !soLandscape && !winLandscape) {
      this._screenLandscapeSignaled = false;
    } else if (source === 'matchMedia' && !window.matchMedia?.('(orientation: landscape)')?.matches && !this._isDimensionsLandscape()) {
      this._screenLandscapeSignaled = false;
    }
    this._lastScreenOrientationType = soType;
  }

  _setRotateStatus(msg = '') {
    if (!this.elRotateStatus) return;
    const clean = String(msg || '').trim();
    this.elRotateStatus.textContent = clean;
    this.elRotateStatus.hidden = !clean;
  }

  _clearOrientationRechecks() {
    if (this._rotateCheckRaf) {
      cancelAnimationFrame(this._rotateCheckRaf);
      this._rotateCheckRaf = 0;
    }
    while (this._rotateCheckTimers.length) {
      clearTimeout(this._rotateCheckTimers.pop());
    }
  }

  _scheduleOrientationRechecks(onFinalCheck = null) {
    this._clearOrientationRechecks();
    this._rotateCheckRaf = requestAnimationFrame(() => {
      this._rotateCheckRaf = 0;
      this.syncOrientationGate();
      this.handlers.onViewportSync?.();
    });
    this._rotateCheckTimers.push(setTimeout(() => {
      this.syncOrientationGate();
      this.handlers.onViewportSync?.();
    }, 120));
    this._rotateCheckTimers.push(setTimeout(() => {
      this.syncOrientationGate();
      this.handlers.onViewportSync?.();
      if (typeof onFinalCheck === 'function') onFinalCheck();
    }, 350));
  }

  isMobileDevice() {
    const coarse = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    const uaMob = /Android|webOS|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent || '');
    const vp = this._getViewportSize();
    const shortSide = Math.min(vp.w, vp.h);
    return coarse || uaMob || shortSide <= 560;
  }

  isMobileTouchActive() {
    if (this.touchModeOverride === 'touch') return true;
    if (this.touchModeOverride === 'desktop') return false;
    if (!this.isMobileDevice()) return false;
    return this._isViewportLandscape() || Boolean(this._bypassRotateGate);
  }

  syncOrientationGate() {
    if (!this.root || this.root.hidden) {
      this.elRotateGate?.classList.remove('show');
      this.root?.classList.remove('sh-mobile-landscape', 'sh-mobile-portrait-compat');
      return;
    }
    const mob = this.isMobileDevice();
    const dimsLandscape = this._isDimensionsLandscape();
    const isLandscape = this._isViewportLandscape();
    const bypass = Boolean(this._bypassRotateGate);
    const forceDesktop = this.touchModeOverride === 'desktop';
    const forceTouch = this.touchModeOverride === 'touch';
    const showGate = !forceDesktop && mob && !isLandscape && !bypass;
    const isMobTouch = forceTouch ? true : (forceDesktop ? false : (mob && (isLandscape || bypass)));
    const isMobLandscape = !forceDesktop && mob && dimsLandscape;
    const isPortraitCompat = !forceDesktop && mob && !dimsLandscape && (bypass || isLandscape);

    this.elRotateGate?.classList.toggle('show', showGate);
    this.root.classList.toggle('sh-mobile-landscape', isMobLandscape);
    this.root.classList.toggle('sh-mobile-portrait-compat', isPortraitCompat);
    const hideKeyHints = Boolean(isMobTouch || (mob && !forceDesktop));
    const elPostureLbl = this.root.querySelector('#sh-posture-lbl');
    if (elPostureLbl) elPostureLbl.textContent = hideKeyHints ? '姿态' : '姿态 CTRL/Z';
    const elBuyTitle = this.root.querySelector('#sh-buy-title');
    if (elBuyTitle) elBuyTitle.textContent = hideKeyHints ? '北航战术军械库' : '北航战术军械库（按 B 关闭）';
    const elCloseBuy = this.root.querySelector('#sh-btn-close-buy');
    if (elCloseBuy) elCloseBuy.textContent = hideKeyHints ? '完成整备并回到战场' : '完成整备并回到战场 [B]';
    const elSbTip = this.root.querySelector('#sh-sb-tip');
    if (elSbTip) elSbTip.textContent = hideKeyHints ? '点击右侧「+ 加好友」即可发送好友申请' : 'PC 按 [F2] 或 [ESC] 可解锁鼠标直接点击「+ 加好友」';
    if (this.elRvChatInput) this.elRvChatInput.placeholder = hideKeyHints ? '打字聊天...' : '打字聊天，回车发送...';
    if (this.elHudChatInput) this.elHudChatInput.placeholder = hideKeyHints ? '输入消息...' : '输入消息，回车发送 · ESC 关闭';
    if (this.elTutilMode) {
      const hasFinePointer = Boolean(window.matchMedia?.('(any-pointer: fine)')?.matches);
      this.elTutilMode.hidden = !(forceTouch || (mob && hasFinePointer));
    }
    if (!showGate && !this._physicalLandscapeHint) {
      this._setRotateStatus('');
    }
    if (!this.elHud.hidden) {
      this.elTouchLayer?.classList.toggle('show', isMobTouch);
      const vp = this._getViewportSize();
      this._overheadW = (this.elOverheadLayer && this.elOverheadLayer.clientWidth) || vp.w;
      this._overheadH = (this.elOverheadLayer && this.elOverheadLayer.clientHeight) || vp.h;
    }
  }

  setTouchCrouchState(on) {
    this.elTbtnCrouch?.classList.toggle('active', !!on);
  }

  setMainOpen(open) {
    this.mainOpen = !!open;
    if (this.mainOpen && this.panelCollapsed) {
      this.panelCollapsed = false;
      this.elLobby?.classList.remove('panel-collapsed');
      this.elBtnEdgeToggle?.classList.remove('collapsed');
    }
    this._syncClubChannelUI();
  }

  setClubChannel(ch, openMain = true) {
    const allowed = ['create', 'room'];
    this.clubChannel = allowed.includes(ch) ? ch : 'create';
    if (openMain) {
      this.mainOpen = true;
      if (this.panelCollapsed) {
        this.panelCollapsed = false;
        this.elLobby?.classList.remove('panel-collapsed');
        this.elBtnEdgeToggle?.classList.remove('collapsed');
      }
    }
    this._syncClubChannelUI();
  }

  openCreateRoomPanel() {
    if (this.mainOpen && this.clubChannel === 'create') {
      this.setMainOpen(false);
      return;
    }
    this.setClubChannel('create', true);
    if (this.elCreateRoomSection) {
      this.elCreateRoomSection.classList.remove('flash');
      void this.elCreateRoomSection.offsetWidth;
      this.elCreateRoomSection.classList.add('flash');
      clearTimeout(this._createFlashTimer);
      this._createFlashTimer = setTimeout(() => this.elCreateRoomSection?.classList.remove('flash'), 900);
    }
    setTimeout(() => this.elRoomTitleInput?.focus(), 50);
  }

  _syncClubChannelUI() {
    this.elForumShell?.classList.toggle('main-closed', !this.mainOpen);
    if (this.elLobbyPanel) {
      this.elLobbyPanel.dataset.clubCh = this.clubChannel;
      this.elLobbyPanel.classList.toggle('is-offline', !this.netConnected);
    }
    if (this.elBtnSbCreateRoom) {
      this.elBtnSbCreateRoom.classList.toggle('active', this.mainOpen && this.clubChannel === 'create');
    }
    const inWaitRoom = Boolean(this.currentRoom && this.currentRoom.status === 'waiting');
    const title = this.clubChannel === 'room' && inWaitRoom
      ? `${this.currentRoom.title || `房间 ${this.currentRoom.id}`}`
      : '创建新房间';
    if (this.elMainTitle) this.elMainTitle.textContent = title;
    if (this.elMainSub) {
      this.elMainSub.textContent = '';
      this.elMainSub.hidden = true;
    }
    if (this.elRoomList) {
      const curId = this.currentRoom?.id || '';
      this.elRoomList.querySelectorAll('.sh-sb-room-item').forEach((item) => {
        item.classList.toggle('active', Boolean(curId && item.dataset.joinRoom === curId && this.mainOpen && this.clubChannel === 'room'));
      });
    }
  }

  refreshRailMeta() {
    const act = typeof window !== 'undefined' ? window.__campusRailActions : null;
    if (this.elRailClubs) {
      const clubs = act?.getMyClubs?.() || [];
      this.elRailClubs.innerHTML = clubs.slice(0, 6).map((c) => {
        const shortTxt = String(c.name || '社团').replace(/\s+/g, '').slice(0, 2);
        const accent = /^#[0-9a-fA-F]{3,8}$/.test(c.accent || '') ? c.accent : '#52c8f2';
        return `<div class="sh-rail-club-wrap">
          <button type="button" class="sh-rail-btn" data-rail-club="${Number(c.id)}" title="${escHtml(c.name || '社团')}" style="border-color:${accent};background:${accent}26;color:#f4fbff;">${escHtml(shortTxt)}</button>
        </div>`;
      }).join('');
    }
    if (this.elRailFriends) {
      const fb = act?.getFriendBadgeState?.() || { pending: 0, online: 0 };
      const badgeHtml = fb.pending > 0
        ? `<span class="sh-rail-badge">${fb.pending > 9 ? '9+' : fb.pending}</span>`
        : (fb.online > 0 ? '<span class="sh-rail-dot"></span>' : '');
      this.elRailFriends.innerHTML = `好友${badgeHtml}`;
    }
  }

  setVoiceSnapshot(snap) {
    this.voiceSnap = snap;
    this._renderVoiceUI();
  }

  _renderVoiceUI() {
    // 语音频道已关闭：隐藏全部语音按钮、底栏开关与悬浮状态条，仅保留受阿里云审核的文字聊天
    for (const el of [
      this.elBtnRvVoice,
      this.elBtnLobbyVoice,
      this.elVoiceDock,
      this.elHudVoice,
      this.elHudVoiceHandle,
      this.elRvVoiceHandle,
      this.elHudVoiceTray,
      this.elRvVoiceTray,
    ]) {
      if (el) {
        el.hidden = true;
        el.style.display = 'none';
      }
    }
    this.voiceTrayOpen = false;
    this.rvVoiceTrayOpen = false;
    this.elCommDock?.classList.remove('voice-open');
    return;
  }

  setRvVoiceTrayOpen(open) {
    this.rvVoiceTrayOpen = false;
    if (this.elRvVoiceTray) { this.elRvVoiceTray.hidden = true; this.elRvVoiceTray.style.display = 'none'; }
    if (this.elRvVoiceHandle) {
      this.elRvVoiceHandle.hidden = true;
      this.elRvVoiceHandle.style.display = 'none';
    }
  }

  setLobbyChatHistory(list) {
    this.lobbyChatMessages = Array.isArray(list) ? list.slice(-40) : [];
    this._renderClubChatLog();
  }

  appendLobbyChatMessage(msg) {
    if (!msg) return;
    this.lobbyChatMessages.push(msg);
    if (this.lobbyChatMessages.length > 40) this.lobbyChatMessages.shift();
    if ((!this.mainOpen || this.clubChannel !== 'chat') && this.elSbChatBadge) {
      this.elSbChatBadge.style.display = '';
    }
    this._renderClubChatLog();
  }

  _renderClubChatLog() {
    if (!this.elClubChatList) return;
    if (!this.lobbyChatMessages.length) {
      this.elClubChatList.innerHTML = `<div class="sh-chat-line sys">欢迎来到「无畏北航 · 官方综合频道」！可在此约人开黑、发房间号，或点击右上角/左下角开启大厅实时语音。</div>`;
      return;
    }
    this.elClubChatList.innerHTML = this.lobbyChatMessages.map((m) => {
      if (m.kind === 'sys') {
        return `<div class="sh-chat-line sys">${escHtml(m.text)}</div>`;
      }
      const d = m.ts ? new Date(Number(m.ts)) : null;
      const tm = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
      return `<div class="sh-chat-line"><span style="color:#6d97ad;font-size:10.5px;margin-right:5px;">${tm}</span><strong style="color:#7ce0ff;">${escHtml(m.fromName || '特工')}</strong>：${escHtml(m.text)}</div>`;
    }).join('');
    this.elClubChatList.scrollTop = this.elClubChatList.scrollHeight;
  }

  // ===== 多人联机大厅 / 房间 / 聊天 / 好友渲染 =====
  setNetConnection(connected, name = '', uid = 0) {
    this.netConnected = !!connected;
    if (name) this.netName = name;
    if (uid) this.netUid = Number(uid) || 0;
    if (this.elNetPill) {
      this.elNetPill.classList.toggle('online', this.netConnected);
      this.elNetPill.textContent = this.netConnected
        ? `● 联机在线 · ${this.netName}`
        : `○ 单机模式（未连联机服）`;
    }
    if (this.elBtnCreateRoom) {
      this.elBtnCreateRoom.classList.remove('muted-net');
      this.elBtnCreateRoom.textContent = '▶ 加入';
    }
    this._syncClubChannelUI();
  }

  openPasswordModal(roomId, roomTitle = '') {
    this._pwTargetRoomId = String(roomId || '').toUpperCase();
    if (!this.elPwModal) return;
    if (this.elPwTitle) this.elPwTitle.textContent = `进入密码房间 · ${this._pwTargetRoomId}`;
    if (this.elPwSub) {
      this.elPwSub.textContent = roomTitle
        ? `「${roomTitle}」已由房主加密，输入正确密码后即可进入（可实时替补 AI）。`
        : '该房间已由房主设置密码，输入正确密码后即可进入。';
    }
    if (this.elPwInput) {
      this.elPwInput.value = '';
      this.elPwInput.type = 'password';
    }
    if (this.elPwToggle) this.elPwToggle.textContent = '显示';
    if (this.elPwErr) {
      this.elPwErr.textContent = '';
      this.elPwErr.hidden = true;
    }
    this.elPwModal.hidden = false;
    setTimeout(() => this.elPwInput?.focus(), 20);
  }

  closePasswordModal() {
    if (this.elPwModal) this.elPwModal.hidden = true;
    if (this.elPwInput) this.elPwInput.value = '';
    if (this.elPwErr) this.elPwErr.hidden = true;
  }

  showRoomPasswordError(roomId, msg = '房间密码错误，请重新输入') {
    const code = String(roomId || this._pwTargetRoomId || '').toUpperCase();
    if (code && this.elPwModal?.hidden) {
      const found = (this.roomsList || []).find((r) => r.id === code);
      this.openPasswordModal(code, found?.title || '');
    }
    if (this.elPwErr) {
      this.elPwErr.textContent = msg;
      this.elPwErr.hidden = false;
    }
    if (this.elPwInput) {
      this.elPwInput.focus();
      this.elPwInput.select();
    }
  }

  setRoomsList(list) {
    this.roomsList = Array.isArray(list) ? list : [];
    const curId = this.currentRoom?.id || '';
    const displayList = [...this.roomsList];
    if (this.currentRoom && !displayList.some((r) => r.id === curId)) {
      const r = this.currentRoom;
      const humans = (r.slots || []).filter((s) => s.isHuman).length;
      displayList.unshift({
        id: r.id,
        title: r.title,
        mode: r.mode,
        teamSize: r.teamSize,
        status: r.status,
        hasPassword: Boolean(r.hasPassword || r.password),
        humanCount: humans || 1,
        maxHumans: (r.teamSize || 3) * 2,
      });
    }
    if (this.elTabRoomsCount) {
      this.elTabRoomsCount.textContent = String(displayList.length);
    }
    if (!this.elRoomList) return;
    if (!displayList.length) {
      this.elRoomList.innerHTML = `<div class="sh-sb-rooms-empty">暂无在线房间</div>`;
      return;
    }
    this.elRoomList.innerHTML = displayList.map((r) => {
      const modeShort = r.mode === 'plant' ? '爆破' : '死斗';
      const isLive = r.status === 'playing';
      const isLocked = !!r.hasPassword;
      const isMine = Boolean(curId && r.id === curId);
      const isActive = Boolean(isMine && this.mainOpen && this.clubChannel === 'room');
      const full = !isMine && r.humanCount >= r.maxHumans;
      const lockPrefix = isLocked ? '🔒 ' : '';
      const statusHint = isMine
        ? (isLive ? '交火中' : '等待中')
        : (full ? '已满' : (isLive ? '交火中·可加入' : '等待中·可加入'));
      const metaTxt = `${modeShort} ${r.teamSize}v${r.teamSize} · ${statusHint}`;
      const cntTxt = isMine ? '房内' : (full ? '已满' : `${r.humanCount}/${r.maxHumans}`);
      const playerNames = Array.isArray(r.players) && r.players.length
        ? r.players.map((p) => p.name).filter(Boolean).join('、')
        : (r.hostName || '');
      const tipAttr = playerNames ? `在线玩家：${playerNames}（点击直接加入）` : '点击直接加入房间';
      return `
        <button type="button" class="sh-sb-room-item ${isLive ? 'playing' : ''} ${isActive ? 'active' : ''}" data-join-room="${escHtml(r.id)}" data-room-locked="${isLocked ? '1' : '0'}" data-room-title="${escHtml(r.title)}" title="${escHtml(tipAttr)}" ${full ? 'disabled' : ''}>
          <span class="sh-sb-room-dot"></span>
          <span class="sh-sb-room-body">
            <span class="sh-sb-room-name">${lockPrefix}${escHtml(r.title || `房间 ${r.id}`)}</span>
            <span class="sh-sb-room-meta">${metaTxt}</span>
          </span>
          <span class="sh-sb-room-cnt">${cntTxt}</span>
        </button>`;
    }).join('');
  }

  setCurrentRoom(room, mySid = 0, myUid = 0) {
    this.currentRoom = room;
    if (mySid) this.mySid = mySid;
    if (myUid) this.netUid = myUid;
    this.setRoomsList(this.roomsList);
  }

  showRoomView(room, mySid = 0, myUid = 0) {
    this.setCurrentRoom(room, mySid, myUid);
    this.root.hidden = false;
    this.root.classList.remove('in-match');
    this.elLobby.hidden = false;
    this.elRoomView.hidden = false;
    this.elHud.hidden = true;
    this.setClubChannel('room', true);
    this.setRoomsList(this.roomsList);
    this.setBuyOpen(false);
    this.setPauseOpen(false);
    this.setBigMapOpen(false);
    this.setScoreboardOpen(false);
    this.setChatInputOpen(false);
    this.setVoiceTrayOpen(false);
    this.setRvVoiceTrayOpen(false);
    this.refreshRailMeta();
    this.renderRoomView();
    this._renderAllChatLogs();
    this._renderVoiceUI();
    this.syncOrientationGate();
  }

  _friendBtnHtml(uid, name, isMe, isHuman) {
    if (!isHuman || isMe) return '';
    const numUid = Number(uid || 0);
    if (!numUid) {
      return `<button type="button" class="sh-btn-friend" data-add-friend="0" data-friend-name="${escHtml(name)}" title="访客账号">访客</button>`;
    }
    const st = this.handlers.getFriendStatus?.(numUid) || '';
    if (st === 'accepted') {
      return `<button type="button" class="sh-btn-friend done" disabled>已是好友</button>`;
    }
    if (st === 'pending') {
      return `<button type="button" class="sh-btn-friend done" disabled>已申请</button>`;
    }
    return `<button type="button" class="sh-btn-friend" data-add-friend="${numUid}" data-friend-name="${escHtml(name)}">+ 加好友</button>`;
  }

  renderRoomView() {
    const r = this.currentRoom;
    if (!r || !this.elRoomView) return;
    const modeName = r.mode === 'plant' ? '爆破攻防' : '团队死斗';
    const diffLabel = AI_DIFFICULTIES[r.difficulty]?.label || '老兵';
    if (this.elRvCode) this.elRvCode.textContent = `${r.id}`;
    if (this.elRvVis) {
      const locked = !!r.hasPassword;
      this.elRvVis.className = `sh-room-vis ${locked ? 'lock' : 'pub'}`;
      this.elRvVis.textContent = locked ? (r.password ? `密码 ${r.password}` : '密码房') : '公开房';
    }
    if (this.elRvTitle) this.elRvTitle.textContent = r.title;
    if (this.elRvSub) this.elRvSub.textContent = `${modeName} · ${r.teamSize}v${r.teamSize} · AI ${diffLabel} · 真人 ${r.humanCount}/${r.maxHumans}`;

    const atkSlots = (r.slots || []).filter((s) => s.team === 'atk');
    const defSlots = (r.slots || []).filter((s) => s.team === 'def');
    const atkHum = atkSlots.filter((s) => s.isHuman).length;
    const defHum = defSlots.filter((s) => s.isHuman).length;
    if (this.elRvAtkCnt) this.elRvAtkCnt.textContent = `${atkHum}/${atkSlots.length} 真人`;
    if (this.elRvDefCnt) this.elRvDefCnt.textContent = `${defHum}/${defSlots.length} 真人`;

    const renderSlots = (list) => list.map((s) => {
      const isMe = s.isHuman && s.sid === this.mySid;
      const isHost = s.isHuman && s.sid === r.hostSid;
      const ag = AGENTS[s.agentId] || AGENTS.aero;
      const cls = `sh-slot-row ${s.isHuman ? 'human' : 'ai'} ${isMe ? 'me' : ''}`;
      const tag = isHost
        ? '<span class="sh-slot-tag host">房主</span>'
        : (s.isHuman ? '<span class="sh-slot-tag human">真人</span>' : '<span class="sh-slot-tag">AI 补位</span>');
      return `
        <div class="${cls}">
          <div class="sh-slot-info">
            ${tag}
            <span class="sh-slot-name">${escHtml(s.name)}${isMe ? ' (你)' : ''}</span>
          </div>
          <span class="sh-slot-ag">${escHtml(ag.name)}</span>
          ${this._friendBtnHtml(s.uid, s.name, isMe, s.isHuman)}
        </div>`;
    }).join('');

    if (this.elRvAtkList) this.elRvAtkList.innerHTML = renderSlots(atkSlots);
    if (this.elRvDefList) this.elRvDefList.innerHTML = renderSlots(defSlots);

    const mySlot = (r.slots || []).find((s) => s.isHuman && s.sid === this.mySid);
    const myAgId = mySlot?.agentId || this.selectedAgentId;
    if (this.elRvAgentStrip) {
      this.elRvAgentStrip.innerHTML = AGENT_LIST.map((id) => {
        const a = AGENTS[id];
        return `<button type="button" class="sh-seg-btn ${id === myAgId ? 'active' : ''}" data-rv-agent="${id}" style="padding:6px 4px;font-size:11.5px;">${a.name}</button>`;
      }).join('');
    }

    const amHost = r.hostSid === this.mySid;
    if (this.elBtnRvStart) {
      this.elBtnRvStart.style.display = amHost ? 'block' : 'none';
    }
    if (this.elRvWaitTip) {
      this.elRvWaitTip.textContent = amHost ? '你是房主' : '等待房主开始对战';
    }
  }

  setChatHistory(list) {
    this.chatMessages = Array.isArray(list) ? list.slice(-30) : [];
    this._renderAllChatLogs();
  }

  appendChatMessage(msg) {
    if (!msg) return;
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 40) this.chatMessages.shift();
    if (this.root?.classList.contains('in-match') && !this.chatInputOpen) {
      if (msg.kind !== 'sys') {
        this.unreadChatCount = Math.min(99, this.unreadChatCount + 1);
        this._syncChatUnreadBadge();
      }
      this._chatPeekTimer = 6.0;
    }
    this._renderAllChatLogs();
  }

  _syncChatUnreadBadge() {
    if (!this.elHudChatUnread) return;
    if (this.unreadChatCount > 0 && !this.chatInputOpen) {
      this.elHudChatUnread.hidden = false;
      this.elHudChatUnread.textContent = this.unreadChatCount > 99 ? '99+' : String(this.unreadChatCount);
    } else {
      this.elHudChatUnread.hidden = true;
      this.elHudChatUnread.textContent = '0';
    }
  }

  _formatChatHtml(m) {
    if (m.kind === 'sys') {
      return `<div class="sh-chat-line sys">${escHtml(m.text)}</div>`;
    }
    const chTag = m.channel === 'team'
      ? '<span class="sh-chat-ch team">队友</span>'
      : '<span class="sh-chat-ch all">全部</span>';
    const teamCls = m.fromTeam === 'def' ? 'def' : 'atk';
    return `<div class="sh-chat-line">${chTag}<span class="sh-chat-sender ${teamCls}">${escHtml(m.fromName)}</span>：${escHtml(m.text)}</div>`;
  }

  _renderAllChatLogs() {
    const html = this.chatMessages.map((m) => this._formatChatHtml(m)).join('');
    if (this.elRvChatMsgs) {
      this.elRvChatMsgs.innerHTML = html || '<div class="sh-chat-line" style="color:#7da4ba;">欢迎来到战术房间，发送消息和大家打个招呼吧！</div>';
      this.elRvChatMsgs.scrollTop = this.elRvChatMsgs.scrollHeight;
    }
    if (this.elHudChatLog) {
      const recent = this.chatMessages.slice(-24);
      const isMobHint = this.isMobileTouchActive() || (this.isMobileDevice() && this.touchModeOverride !== 'desktop');
      this.elHudChatLog.innerHTML = recent.length
        ? recent.map((m) => this._formatChatHtml(m)).join('')
        : (isMobHint
          ? '<div class="sh-chat-line" style="color:#7da4ba;text-align:center;margin:auto 0;">输入消息与队友交流 · 点击左侧切换「全部 / 队友」</div>'
          : '<div class="sh-chat-line" style="color:#7da4ba;text-align:center;margin:auto 0;">输入消息与队友交流 · 按 Enter 快捷打开，点击左侧切换「全部 / 队友」</div>');
      this.elHudChatLog.scrollTop = this.elHudChatLog.scrollHeight;
    }
    if (this.elHudChatPeek) {
      const tail = this.chatMessages.slice(-2);
      if (tail.length && this._chatPeekTimer > 0 && !this.chatInputOpen && !this.voiceTrayOpen) {
        this.elHudChatPeek.innerHTML = tail.map((m) => this._formatChatHtml(m)).join('');
        this.elHudChatPeek.classList.add('show');
      } else {
        this.elHudChatPeek.classList.remove('show');
      }
    }
  }

  setChatInputOpen(open) {
    const next = !!open;
    this.chatInputOpen = next;
    if (next && this.voiceTrayOpen) {
      this.voiceTrayOpen = false;
      this.elCommDock?.classList.remove('voice-open');
      if (this.elHudVoiceTray) this.elHudVoiceTray.hidden = true;
      this.elHudVoiceHandle?.setAttribute('aria-expanded', 'false');
    }
    this.elCommDock?.classList.toggle('chat-open', next);
    this.elHudChatHandle?.setAttribute('aria-expanded', String(next));
    this.elHudChatPanel?.setAttribute('aria-hidden', String(!next));
    if (next) {
      this.unreadChatCount = 0;
      this._chatPeekTimer = 0;
      this._syncChatUnreadBadge();
      this.elHudChatPeek?.classList.remove('show');
      this.elLockPrompt?.classList.remove('show');
      this._renderAllChatLogs();
      setTimeout(() => this.elHudChatInput?.focus(), 0);
    } else {
      this.elHudChatInput?.blur();
    }
    this._notifyAnyModal();
  }

  setVoiceTrayOpen(open) {
    this.voiceTrayOpen = false;
    this.elCommDock?.classList.remove('voice-open');
    if (this.elHudVoiceTray) { this.elHudVoiceTray.hidden = true; this.elHudVoiceTray.style.display = 'none'; }
    if (this.elHudVoiceHandle) { this.elHudVoiceHandle.hidden = true; this.elHudVoiceHandle.style.display = 'none'; }
    this._notifyAnyModal();
  }

  _notifyAnyModal() {
    this.handlers.onModalToggle?.(
      this.buyOpen || this.pauseOpen || this.bigMapOpen || this.chatInputOpen || this.voiceTrayOpen || this.scoreboardInteractive
    );
  }

  showLobby() {
    this.currentRoom = null;
    this.clubChannel = 'create';
    this.mainOpen = false;
    this.lockPromptDismissed = false;
    this._syncLockPromptMode(false);
    this.root.hidden = false;
    this.root.classList.remove('in-match');
    this.elLobby.hidden = false;
    if (this.elRoomsBrowser) this.elRoomsBrowser.hidden = false;
    this.elRoomView.hidden = true;
    this.elHud.hidden = true;
    this.closePasswordModal();
    this.setBuyOpen(false);
    this.setPauseOpen(false);
    this.setBigMapOpen(false);
    this.setScoreboardOpen(false);
    this.setChatInputOpen(false);
    this.setVoiceTrayOpen(false);
    this.setRvVoiceTrayOpen(false);
    this.refreshRailMeta();
    this._renderLobbyOptions();
    this._syncClubChannelUI();
    this.setRoomsList(this.roomsList);
    this._renderVoiceUI();
    this.syncOrientationGate();
  }

  showMatchHUD(match = null) {
    this.root.hidden = false;
    this.root.classList.add('in-match');
    if (this._toastTimeout) {
      clearTimeout(this._toastTimeout);
      this._toastTimeout = 0;
    }
    this.elToast?.classList.remove('show');
    this.elLobby.hidden = true;
    this.elRoomView.hidden = true;
    this.elHud.hidden = false;
    this.closePasswordModal();
    this.setBuyOpen(false);
    this.setPauseOpen(false);
    this.setBigMapOpen(false);
    this.setScoreboardOpen(false);
    this.setChatInputOpen(false);
    this.setVoiceTrayOpen(false);
    this.setRvVoiceTrayOpen(false);
    this.unreadChatCount = 0;
    this._chatPeekTimer = 0;
    this._syncChatUnreadBadge();
    this.setTouchCrouchState(false);
    this.lockPromptDismissed = false;
    this._syncLockPromptMode(false);
    this._lastSkillMarkup = '';
    this._renderAllChatLogs();
    this._renderVoiceUI();
    if (match) this.refreshPauseRoster(match);
    this._hudCache = null;
    this._radarAcc = 1.0;
    this.syncOrientationGate();
  }

  hideAll() {
    this.root.hidden = true;
    this.root.classList.remove('in-match');
    this.elRoomView.hidden = true;
    this.closePasswordModal();
    this._clearOrientationRechecks();
    if (this._toastTimeout) {
      clearTimeout(this._toastTimeout);
      this._toastTimeout = 0;
    }
    this._toastTimer = 0;
    this._toastMsg = '';
    this.elToast?.classList.remove('show');
    this._bypassRotateGate = false;
    this.touchModeOverride = null; // null | 'touch' | 'desktop'
    this.lockPromptDismissed = false;
    this._syncLockPromptMode(false);
    this._physicalLandscapeHint = false;
    this._setRotateStatus('');
    this.elRotateGate?.classList.remove('show');
    this.root.classList.remove('sh-mobile-landscape', 'sh-mobile-portrait-compat');
    this.setBuyOpen(false);
    this.setPauseOpen(false);
    this.setBigMapOpen(false);
    this.setScoreboardOpen(false);
    this.setChatInputOpen(false);
    this.setVoiceTrayOpen(false);
    this.setRvVoiceTrayOpen(false);
  }

  showToast(msg) {
    this._toastMsg = String(msg || '');
    this._toastTimer = 2.8;
    if (this._toastTimeout) {
      clearTimeout(this._toastTimeout);
      this._toastTimeout = 0;
    }
    if (this.elToast) {
      this.elToast.textContent = this._toastMsg;
      if (!this.root?.classList.contains('in-match')) {
        this.elToast.classList.add('show');
        this._toastTimeout = setTimeout(() => {
          this._toastTimeout = 0;
          if (!this.root?.classList.contains('in-match')) {
            this._toastMsg = '';
            this._toastTimer = 0;
            this.elToast?.classList.remove('show');
          }
        }, 2900);
      } else {
        this.elToast.classList.remove('show');
      }
    }
  }

  setBuyOpen(open, match = null) {
    this.buyOpen = !!open;
    if (this.buyOpen && this.bigMapOpen) {
      this.bigMapOpen = false;
      this.elBigMapModal?.classList.remove('show');
    }
    this.elBuyModal.classList.toggle('show', this.buyOpen);
    if (this.buyOpen) {
      this.elLockPrompt?.classList.remove('show');
      if (match) this.refreshBuyPanel(match);
    }
    this._notifyAnyModal();
  }

  refreshBuyPanel(match) {
    const isFree = match.mode === 'tdm';
    const creds = match.player.creds;
    const curWpn = match.weapons.getActiveWeaponId();
    this.elBuyCreds.textContent = isFree ? '死斗模式 · 免费自由切枪' : `战术点：${creds}`;

    this.elBuyWeapons.innerHTML = WEAPON_LIST.map((id) => {
      const w = WEAPONS[id];
      const owned = curWpn === id || match.weapons.primaryId === id;
      const canBuy = isFree || creds >= w.cost;
      const cls = `sh-buy-item ${owned ? 'owned' : ''} ${!canBuy ? 'cant' : ''}`;
      return `
        <button type="button" class="${cls}" data-wpn="${id}">
          <div class="sh-buy-top">
            <span class="sh-buy-name">${w.name}</span>
            <span class="sh-buy-cost">${isFree ? '免费' : (w.cost === 0 ? '标配' : w.cost)}</span>
          </div>
          <div class="sh-buy-stats">${w.category} · 头 ${w.dmgHead} / 身 ${w.dmgBody} / 弹匣 ${w.magSize}</div>
          <div class="sh-buy-desc">${w.desc}</div>
        </button>`;
    }).join('');

    this.elBuyArmors.innerHTML = ['light', 'heavy'].map((id) => {
      const a = ARMOR_ITEMS[id];
      const active = match.player.shield >= a.shield;
      return `<button type="button" class="sh-seg-btn ${active ? 'active' : ''}" data-armor="${id}">${a.name} (+${a.shield}) · ${isFree ? '免费' : a.cost}</button>`;
    }).join('');
  }

  refreshPauseRoster(match) {
    if (!this.elPauseRosterList || !match) return;
    const rows = [...match.getAllActors()].sort((a, b) => {
      if (a.team !== b.team) return a.team === 'atk' ? -1 : 1;
      const ah = a.isPlayer || a.isRemoteHuman ? 0 : 1;
      const bh = b.isPlayer || b.isRemoteHuman ? 0 : 1;
      return ah - bh;
    });
    this.elPauseRosterList.innerHTML = rows.map((a) => {
      const isHuman = !!(a.isPlayer || a.isRemoteHuman);
      const teamClr = a.team === 'atk' ? '#ff8598' : '#68dcff';
      const teamTxt = a.team === 'atk' ? '攻方' : '守方';
      const tag = isHuman ? '<span class="sh-slot-tag human">真人</span>' : '<span class="sh-slot-tag">AI</span>';
      return `
        <div class="sh-slot-row ${isHuman ? 'human' : 'ai'} ${a.isPlayer ? 'me' : ''}" style="padding:4px 7px;font-size:11.5px;">
          <div class="sh-slot-info">
            ${tag}
            <span style="color:${teamClr};font-weight:800;font-size:10.5px;">${teamTxt}</span>
            <span class="sh-slot-name">${escHtml(a.name)}${a.isPlayer ? ' (你)' : ''}</span>
          </div>
          <span style="font-size:10.5px;color:#9ec0d4;">${a.kills}/${a.deaths}</span>
          ${this._friendBtnHtml(a.uid, a.name, a.isPlayer, isHuman)}
        </div>`;
    }).join('');
  }

  setPauseOpen(open, isMatchEnded = false, titleText = '', match = null) {
    this.pauseOpen = !!open;
    if (this.pauseOpen && this.bigMapOpen) {
      this.bigMapOpen = false;
      this.elBigMapModal?.classList.remove('show');
    }
    this.elPauseModal.classList.toggle('show', this.pauseOpen);
    if (this.pauseOpen) {
      this.elLockPrompt?.classList.remove('show');
      this.elPauseTitle.textContent = titleText || (isMatchEnded ? '战局结算' : '战术演习暂停');
      this.elPauseSub.textContent = isMatchEnded ? '点击下方再战一局或返回大厅' : '平行世界隔离中 · 主校园进度安全保留';
      const resumeBtn = this.root.querySelector('#sh-btn-resume');
      if (resumeBtn) resumeBtn.style.display = isMatchEnded ? 'none' : 'block';
      if (match) this.refreshPauseRoster(match);
    }
    this._notifyAnyModal();
  }

  setBigMapOpen(open) {
    const next = !!open;
    if (next && (this.buyOpen || this.pauseOpen)) return;
    this.bigMapOpen = next;
    if (next) {
      this.elLockPrompt?.classList.remove('show');
      this.bigMapZoom = 1.0;
      this.bigMapPanX = 0;
      this.bigMapPanZ = 0;
      this._syncBigMapToolbar();
    }
    this.elBigMapModal?.classList.toggle('show', this.bigMapOpen);
    this._notifyAnyModal();
  }

  adjustBigMapZoom(deltaOrTarget, isAbsolute = false, focusPlayer = false) {
    const prev = this.bigMapZoom;
    const raw = isAbsolute ? deltaOrTarget : (this.bigMapZoom + deltaOrTarget);
    this.bigMapZoom = Math.max(1.0, Math.min(2.8, Math.round(raw * 20) / 20));
    if (this.bigMapZoom <= 1.01) {
      this.bigMapZoom = 1.0;
      this.bigMapPanX = 0;
      this.bigMapPanZ = 0;
    } else if ((focusPlayer || prev <= 1.01) && this._lastPlayerPos && this._lastMapBounds) {
      const b = this._lastMapBounds;
      this.bigMapPanX = this._lastPlayerPos.x - (b.minX + b.maxX) * 0.5;
      this.bigMapPanZ = this._lastPlayerPos.z - (b.minZ + b.maxZ) * 0.5;
      this._clampBigMapPan();
    } else {
      this._clampBigMapPan();
    }
    this._syncBigMapToolbar();
  }

  centerBigMapOnPlayer() {
    if (!this._lastPlayerPos || !this._lastMapBounds) return;
    if (this.bigMapZoom < 1.5) this.bigMapZoom = 1.7;
    const b = this._lastMapBounds;
    this.bigMapPanX = this._lastPlayerPos.x - (b.minX + b.maxX) * 0.5;
    this.bigMapPanZ = this._lastPlayerPos.z - (b.minZ + b.maxZ) * 0.5;
    this._clampBigMapPan();
    this._syncBigMapToolbar();
  }

  _clampBigMapPan() {
    const b = this._lastMapBounds;
    if (!b || this.bigMapZoom <= 1.01) {
      this.bigMapPanX = 0;
      this.bigMapPanZ = 0;
      return;
    }
    const spanX = b.maxX - b.minX;
    const spanZ = b.maxZ - b.minZ;
    const W = this.bigMapCanvas ? this.bigMapCanvas.width : 900;
    const H = this.bigMapCanvas ? this.bigMapCanvas.height : 900;
    const pad = 34;
    const baseScale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
    const scale = baseScale * this.bigMapZoom;
    const maxPanX = Math.max(0, spanX * 0.5 - (W * 0.5 - pad) / scale);
    const maxPanZ = Math.max(0, spanZ * 0.5 - (H * 0.5 - pad) / scale);
    this.bigMapPanX = Math.max(-maxPanX, Math.min(maxPanX, this.bigMapPanX));
    this.bigMapPanZ = Math.max(-maxPanZ, Math.min(maxPanZ, this.bigMapPanZ));
  }

  _syncBigMapToolbar() {
    if (this.elBmZoomVal) {
      this.elBmZoomVal.textContent = `${this.bigMapZoom.toFixed(1)}×`;
    }
    this.elBmBtnFull?.classList.toggle('active', this.bigMapZoom <= 1.05);
    this.elBmBtnFocus?.classList.toggle('active', this.bigMapZoom > 1.05);
  }

  setScoreboardOpen(open, match = null, interactive = false) {
    this.scoreboardOpen = !!open;
    this.scoreboardInteractive = this.scoreboardOpen && !!interactive;
    this.elSbModal.classList.toggle('show', this.scoreboardOpen);
    this.elSbModal.style.pointerEvents = this.scoreboardInteractive ? 'auto' : 'none';
    if (this.elBtnCloseSb) {
      this.elBtnCloseSb.style.display = this.scoreboardInteractive ? 'inline-block' : 'none';
    }
    if (this.scoreboardOpen && match) {
      this.elSbScore.textContent = `${match.state.scoreAtk} : ${match.state.scoreDef}`;
      const rows = [...match.getAllActors()].sort((a, b) => {
        if (a.team !== b.team) return a.team === 'atk' ? -1 : 1;
        const ah = a.isPlayer || a.isRemoteHuman ? 0 : 1;
        const bh = b.isPlayer || b.isRemoteHuman ? 0 : 1;
        if (ah !== bh) return ah - bh;
        return b.kills - a.kills;
      });
      this.elSbBody.innerHTML = rows.map((a) => {
        const ag = AGENTS[a.agentId] || AGENTS.aero;
        const isHuman = !!(a.isPlayer || a.isRemoteHuman);
        const tag = isHuman
          ? '<span class="sh-slot-tag human" style="margin-right:4px;">真人</span>'
          : '<span class="sh-slot-tag" style="margin-right:4px;">AI</span>';
        const friendCell = isHuman
          ? (a.isPlayer ? '<span style="color:#8cb2c8;font-size:11px;">本人</span>' : this._friendBtnHtml(a.uid, a.name, false, true))
          : '<span style="color:#6c8b9e;font-size:11px;">—</span>';
        return `<tr class="${a.isPlayer ? 'sh-sb-me' : ''}">
          <td>${tag}${escHtml(a.name)}${a.isPlayer ? ' (你)' : ''}</td>
          <td style="color:${a.team === 'atk' ? '#ff7e92' : '#68dcff'}">${a.team === 'atk' ? '攻方' : '守方'}</td>
          <td>${escHtml(ag.name)}</td>
          <td>${a.kills}</td>
          <td>${a.deaths}</td>
          <td>${a.alive ? '存活' : '阵亡'}</td>
          <td>${friendCell}</td>
        </tr>`;
      }).join('');
    }
    if (this.scoreboardInteractive) {
      this.elLockPrompt?.classList.remove('show');
    }
    this._notifyAnyModal();
  }

  updateHUD(dt, match, fpsCtrl, weapons, agents, world) {
    if (this._toastTimer > 0) {
      this._toastTimer -= dt;
      if (this._toastTimer <= 0) {
        this._toastMsg = '';
        this.elToast?.classList.remove('show');
      }
    }
    if (this._chatPeekTimer > 0) {
      this._chatPeekTimer -= dt;
      if (this._chatPeekTimer <= 0) {
        this.elHudChatPeek?.classList.remove('show');
      }
    }

    if (!this._hudCache) {
      this._hudCache = {
        dmgShadow: '', flashOp: '', scoped: null, chGap: -1, hitOp: '', hitHead: null,
        scoreAtk: '', scoreDef: '', dotsSig: '', timerTxt: '', timerUrgent: null, timerSub: '',
        bannerShow: null, bannerTitle: '', bannerSub: '',
        hpTxt: '', hpLow: null, shTxt: '', posture: null,
        wpnName: '', magTxt: '', resTxt: '', ammoSub: '',
        kfSig: '', callout: '', lockShow: null, lockFailed: null,
      };
    }
    const hc = this._hudCache;

    // 1. 受击红晕 & 致盲白金幕（脏检查，避免每帧触发样式重算）
    const nextDmgShadow = match.damageFlash > 0.01
      ? `inset 0 0 96px rgba(255, 58, 82, ${(match.damageFlash * 0.72).toFixed(2)})`
      : 'none';
    if (hc.dmgShadow !== nextDmgShadow) {
      hc.dmgShadow = nextDmgShadow;
      this.elDmgVig.style.boxShadow = nextDmgShadow;
    }
    const nextFlashOp = agents.flashBlindness > 0.01 ? agents.flashBlindness.toFixed(2) : '0';
    if (hc.flashOp !== nextFlashOp) {
      hc.flashOp = nextFlashOp;
      this.elFlashCurtain.style.opacity = nextFlashOp;
    }

    // 2. 狙击镜 & 动态急停准星（仅散布整数像素变动时更新 4 根准星）
    const scoped = weapons.isSniperScoped();
    if (hc.scoped !== scoped) {
      hc.scoped = scoped;
      this.elSniperScope.classList.toggle('show', scoped);
      this.elCrosshair.style.display = scoped ? 'none' : 'block';
    }
    if (!scoped) {
      const gap = Math.round(4 + Math.min(34, weapons.currentSpreadRad * 340));
      if (hc.chGap !== gap) {
        hc.chGap = gap;
        const len = 7;
        const thick = 2;
        this.elChT.style.cssText = `left:${-thick / 2}px;top:${-(gap + len)}px;width:${thick}px;height:${len}px;`;
        this.elChB.style.cssText = `left:${-thick / 2}px;top:${gap}px;width:${thick}px;height:${len}px;`;
        this.elChL.style.cssText = `left:${-(gap + len)}px;top:${-thick / 2}px;width:${len}px;height:${thick}px;`;
        this.elChR.style.cssText = `left:${gap}px;top:${-thick / 2}px;width:${len}px;height:${thick}px;`;
      }
    }
    const nextHitOp = match.hitMarker.timer > 0 ? Math.min(1, match.hitMarker.timer * 5).toFixed(2) : '0';
    if (hc.hitOp !== nextHitOp) {
      hc.hitOp = nextHitOp;
      this.elHitmark.style.opacity = nextHitOp;
    }
    const nextHitHead = match.hitMarker.timer > 0 ? !!match.hitMarker.headshot : false;
    if (hc.hitHead !== nextHitHead) {
      hc.hitHead = nextHitHead;
      this.elHitmark.classList.toggle('head', nextHitHead);
    }

    // 3. 顶部比分/存活/倒计时（仅数据变化时改写 DOM，消灭每帧 60 次 innerHTML 重建）
    const st = match.state;
    const scoreAtkStr = String(st.scoreAtk);
    if (hc.scoreAtk !== scoreAtkStr) { hc.scoreAtk = scoreAtkStr; this.elScoreAtk.textContent = scoreAtkStr; }
    const scoreDefStr = String(st.scoreDef);
    if (hc.scoreDef !== scoreDefStr) { hc.scoreDef = scoreDefStr; this.elScoreDef.textContent = scoreDefStr; }

    const actors = match.getAllActors();
    let atkSig = '';
    let defSig = '';
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.team === 'atk') atkSig += a.alive ? '1' : '0';
      else defSig += a.alive ? '1' : '0';
    }
    const dotsSig = `${atkSig}|${defSig}`;
    if (hc.dotsSig !== dotsSig) {
      hc.dotsSig = dotsSig;
      let atkHtml = '';
      let defHtml = '';
      for (let i = 0; i < atkSig.length; i++) atkHtml += `<span class="sh-alive-dot atk ${atkSig[i] === '1' ? 'on' : ''}"></span>`;
      for (let i = 0; i < defSig.length; i++) defHtml += `<span class="sh-alive-dot def ${defSig[i] === '1' ? 'on' : ''}"></span>`;
      this.elDotsAtk.innerHTML = atkHtml;
      this.elDotsDef.innerHTML = defHtml;
    }

    const tSec = st.spikePlanted ? st.spikeTimer : st.phaseTimer;
    const sec = Math.max(0, Math.ceil(tSec));
    const timerTxt = st.spikePlanted
      ? `${tSec.toFixed(1)}s`
      : `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    if (hc.timerTxt !== timerTxt) { hc.timerTxt = timerTxt; this.elTimerVal.textContent = timerTxt; }
    const timerUrgent = st.spikePlanted || (st.phase === 'live' && sec <= 10);
    if (hc.timerUrgent !== timerUrgent) { hc.timerUrgent = timerUrgent; this.elTimerVal.classList.toggle('urgent', timerUrgent); }
    const timerSub = match.mode === 'tdm'
      ? `团队死斗 · 抢 ${SHOOTER_MODES.tdm.targetKills}`
      : (st.spikePlanted ? `核芯已安放 (${st.spikeSiteId}点)` : (st.phase === 'buy' ? `第${st.roundNum}回合·买枪` : `第${st.roundNum}回合`));
    if (hc.timerSub !== timerSub) { hc.timerSub = timerSub; this.elTimerSub.textContent = timerSub; }

    // 4. 中央横幅 / 提示
    const bannerShow = st.bannerTimer > 0 && Boolean(st.roundBanner);
    if (hc.bannerShow !== bannerShow) {
      hc.bannerShow = bannerShow;
      this.elBanner.classList.toggle('show', bannerShow);
    }
    if (bannerShow) {
      if (hc.bannerTitle !== st.roundBanner) { hc.bannerTitle = st.roundBanner; this.elBannerTitle.textContent = st.roundBanner; }
      if (hc.bannerSub !== st.roundBannerSub) { hc.bannerSub = st.roundBannerSub; this.elBannerSub.textContent = st.roundBannerSub; }
    }

    // 5. 下包/拆包提示与进度条 + 手机横屏情境长按装/拆包按钮
    const siteCtx = match.getPlayerSiteContext();
    if (this.elTbtnSpike) {
      this.elTbtnSpike.classList.toggle('show', !!siteCtx);
      if (siteCtx) {
        const sTxt = siteCtx.kind === 'plant' ? '长按装包' : '长按拆包';
        if (this.elTbtnSpike.textContent !== sTxt) this.elTbtnSpike.textContent = sTxt;
      }
    }
    if (this.elTbtnAds) {
      this.elTbtnAds.classList.toggle('active', !!weapons.ads);
    }
    const isTouchHud = Boolean(this.elTouchLayer?.classList.contains('show') || (this.isMobileDevice() && this.touchModeOverride !== 'desktop'));
    if (siteCtx) {
      this.elSpikePrompt.classList.add('show');
      if (siteCtx.kind === 'plant') {
        const pct = Math.min(100, (st.playerPlantProgress / SHOOTER_MODES.plant.spikePlantSec) * 100);
        this.elSpikeText.textContent = pct > 1
          ? `正在 ${siteCtx.site.id} 点安放能源核芯...`
          : (isTouchHud ? `已进入 ${siteCtx.site.id} 点 · 长按「装包」安放能源核芯` : `已进入 ${siteCtx.site.id} 点 · 长按 [4] 安放能源核芯`);
        this.elSpikeFill.style.width = `${pct.toFixed(1)}%`;
      } else {
        const pct = Math.min(100, (st.playerDefuseProgress / SHOOTER_MODES.plant.spikeDefuseSec) * 100);
        this.elSpikeText.textContent = pct > 1
          ? `正在拆除能源核芯${st.defuseHalfReached ? '（已保半程）' : ''}...`
          : (isTouchHud ? '靠近核芯 · 长按「拆包」拆除能源核芯' : '靠近核芯 · 长按 [4] 拆除能源核芯');
        this.elSpikeFill.style.width = `${pct.toFixed(1)}%`;
      }
    } else if (!match.player.alive && match.mode === 'tdm') {
      this.elSpikePrompt.classList.add('show');
      this.elSpikeText.textContent = `战术重整中 · ${Math.max(0.1, match.player.respawnTimer).toFixed(1)}s 后复活`;
      this.elSpikeFill.style.width = `${Math.max(0, 100 - (match.player.respawnTimer / SHOOTER_MODES.tdm.respawnSec) * 100).toFixed(1)}%`;
    } else {
      this.elSpikePrompt.classList.remove('show');
    }

    // 6. 鼠标锁定引导条（仅桌面非弹窗态；锁鼠失败时切换拖拽转向与触控切出引导）
    const isTouch = this.elTouchLayer.classList.contains('show');
    const lockFailed = Boolean(fpsCtrl.pointerLockFailed);
    const needLock = !isTouch && !fpsCtrl.pointerLocked && !(lockFailed && this.lockPromptDismissed) && !this.buyOpen && !this.pauseOpen && !this.bigMapOpen && !this.chatInputOpen && !this.voiceTrayOpen && !this.scoreboardInteractive && st.phase !== 'ended';
    if (hc.lockFailed !== lockFailed) {
      hc.lockFailed = lockFailed;
      this._syncLockPromptMode(lockFailed);
    }
    if (hc.lockShow !== needLock) {
      hc.lockShow = needLock;
      this.elLockPrompt.classList.toggle('show', needLock);
    }

    // 7. 血甲、技能（缓存 HTML 仅变化时更新，保证手机点击零丢失）、弹药
    const hp = Math.ceil(match.player.hp);
    const hpTxt = String(hp);
    if (hc.hpTxt !== hpTxt) { hc.hpTxt = hpTxt; this.elValHp.textContent = hpTxt; }
    const hpLow = hp <= 30;
    if (hc.hpLow !== hpLow) { hc.hpLow = hpLow; this.elValHp.classList.toggle('low', hpLow); }
    const shTxt = String(Math.ceil(match.player.shield));
    if (hc.shTxt !== shTxt) { hc.shTxt = shTxt; this.elValSh.textContent = shTxt; }
    if (this.elValPosture) {
      const cr = !!fpsCtrl.crouching;
      if (hc.posture !== cr) {
        hc.posture = cr;
        this.elValPosture.textContent = cr ? '蹲伏' : '站立';
        this.elValPosture.style.color = cr ? '#52e8ff' : '#9cc2d8';
      }
    }

    const slots = agents.getSlotStates();
    const skillMarkup = slots.map((s) => {
      const ready = s.charges > 0 && s.cdLeft <= 0;
      const rightTxt = s.charges > 0 ? `×${s.charges}` : `${Math.ceil(s.cdLeft)}s`;
      return `<div class="sh-skill-slot ${ready ? 'ready' : 'empty'}" data-skill-key="${s.key}">
        <div class="sh-skill-top"><span class="sh-skill-k">${s.key}</span><span class="sh-skill-ch">${rightTxt}</span></div>
        <div class="sh-skill-nm">${s.name}</div>
      </div>`;
    }).join('');
    if (skillMarkup !== this._lastSkillMarkup) {
      this._lastSkillMarkup = skillMarkup;
      this.elSkillsBar.innerHTML = skillMarkup;
    }

    const wCfg = weapons.getActiveWeapon();
    const ammo = weapons.getActiveAmmo();
    const wpnName = weapons.reloadTimer > 0 ? `${wCfg.name} · 换弹中` : wCfg.name;
    if (hc.wpnName !== wpnName) { hc.wpnName = wpnName; this.elWpnName.textContent = wpnName; }
    const magTxt = String(ammo.mag);
    if (hc.magTxt !== magTxt) { hc.magTxt = magTxt; this.elAmmoMag.textContent = magTxt; }
    const resTxt = String(ammo.reserve);
    if (hc.resTxt !== resTxt) { hc.resTxt = resTxt; this.elAmmoRes.textContent = resTxt; }
    const ammoSub = match.mode === 'tdm'
      ? '[Ctrl/Z] 蹲下 · [B] 换枪 · [Enter] 聊天 · [V] 语音'
      : `战术点 ${match.player.creds} · [B] 买枪 · [Enter] 聊天 · [V] 语音`;
    if (hc.ammoSub !== ammoSub) { hc.ammoSub = ammoSub; this.elAmmoSub.textContent = ammoSub; }

    // 8. 击杀播报（仅播报列表变动时重建 DOM）
    let kfSig = '';
    for (let i = 0; i < match.killFeed.length; i++) {
      const k = match.killFeed[i];
      kfSig += `${k.attacker}|${k.weapon}|${k.victim}|${k.headshot ? 1 : 0};`;
    }
    if (hc.kfSig !== kfSig) {
      hc.kfSig = kfSig;
      this.elKillFeed.innerHTML = match.killFeed.map((k) => `
      <div class="sh-kf-item">
        <span class="${k.attackerTeam === 'atk' ? 'sh-kf-atk' : 'sh-kf-def'}">${escHtml(k.attacker)}</span>
        <span class="sh-kf-wpn">${escHtml(k.weapon)}</span>
        ${k.headshot ? '<span class="sh-kf-hs">◎爆头</span>' : ''}
        <span class="${k.victimTeam === 'atk' ? 'sh-kf-atk' : 'sh-kf-def'}">${escHtml(k.victim)}</span>
      </div>`).join('');
    }

    // 8-B. 顶部唯一统一提示条（集中显示战术提示 / 空投预告 / 补给剩余，严防多条横幅重叠）
    if (this.elAirdropPill) {
      const bannerVisible = st.bannerTimer > 0 && Boolean(st.roundBanner);
      if (bannerVisible) {
        this.elAirdropPill.classList.remove('show', 'active', 'toast-mode');
      } else if (this._toastTimer > 0 && this._toastMsg) {
        this.elAirdropPill.classList.add('show', 'toast-mode');
        this.elAirdropPill.classList.remove('active');
        if (this.elAirdropText.textContent !== this._toastMsg) this.elAirdropText.textContent = this._toastMsg;
        if (this.elAirdropSec.textContent !== '') this.elAirdropSec.textContent = '';
      } else if (st.phase === 'live' && st.vendingPhase === 'countdown' && st.vendingTargetPos) {
        const secLeft = Math.max(1, Math.ceil(st.vendingDropTimer || 0));
        this.elAirdropPill.classList.add('show');
        this.elAirdropPill.classList.remove('active', 'toast-mode');
        const t1 = `补给预告：${st.vendingTargetName}`;
        const t2 = `${secLeft}s`;
        if (this.elAirdropText.textContent !== t1) this.elAirdropText.textContent = t1;
        if (this.elAirdropSec.textContent !== t2) this.elAirdropSec.textContent = t2;
      } else if (st.phase === 'live' && st.vendingLastStationId && st.vendingLastStationPos) {
        const remain = world.getStationDrinkCount(st.vendingLastStationId);
        if (remain > 0) {
          this.elAirdropPill.classList.add('show', 'active');
          this.elAirdropPill.classList.remove('toast-mode');
          const t1 = `补给已投放：${st.vendingLastStationName}`;
          const t2 = `剩 ${remain} 瓶`;
          if (this.elAirdropText.textContent !== t1) this.elAirdropText.textContent = t1;
          if (this.elAirdropSec.textContent !== t2) this.elAirdropSec.textContent = t2;
        } else {
          this.elAirdropPill.classList.remove('show', 'active', 'toast-mode');
        }
      } else {
        this.elAirdropPill.classList.remove('show', 'active', 'toast-mode');
      }
    }

    // 9. 地标呼号 + 实时战术小地图雷达（离屏底图缓存 + 20Hz 节流） + 放大战术全景地图 + 3D 人物头顶大地图同款 ID
    const callout = match.getPlayerCalloutName();
    if (hc.callout !== callout) { hc.callout = callout; this.elCallout.textContent = callout; }
    this._lastMapBounds = match.mapDef?.bounds || null;
    this._lastPlayerPos = match.player?.position ? { x: match.player.position.x, z: match.player.position.z } : null;
    this._radarAcc = (this._radarAcc || 0) + dt;
    if (this._radarAcc >= 0.05) {
      this._radarAcc = 0;
      this._drawRadar(match, fpsCtrl, world);
    }
    if (this.bigMapOpen && this.bigMapCtx && this.bigMapCanvas) {
      if (this.elBigMapSub) {
        let drinkTotal = 0;
        if (world.vendingStations && world.vendingStations.length) {
          for (const vs of world.vendingStations) drinkTotal += world.getStationDrinkCount(vs.id);
        }
        const tLeft = Math.max(0, Math.ceil(st.vendingDropTimer || 0));
        if (st.vendingPhase === 'countdown' && st.vendingTargetName) {
          this.elBigMapSub.textContent = `当前位置：${callout} · 空投预告：${st.vendingTargetName}（${tLeft}s 后刷 3 瓶）`;
        } else if (drinkTotal > 0 && st.vendingLastStationName) {
          this.elBigMapSub.textContent = `当前位置：${callout} · 场上饮料 ${drinkTotal} 瓶（${st.vendingLastStationName} · 下波预告 ${tLeft}s）`;
        } else {
          this.elBigMapSub.textContent = `当前位置：${callout} · 下波随机空投预告 ${tLeft}s`;
        }
      }
      this._renderTacticalMap(this.bigMapCtx, this.bigMapCanvas.width, this.bigMapCanvas.height, match, fpsCtrl, world, {
        detailed: true,
        zoom: this.bigMapZoom,
        panX: this.bigMapPanX,
        panZ: this.bigMapPanZ,
      });
    }
    this._updateOverheadTags(match, fpsCtrl, world);

    // 10. 若战局刚结束则打开结算菜单
    if (st.phase === 'ended' && !this.pauseOpen) {
      this.setPauseOpen(true, true, st.roundBanner || '对局结算', match);
    }
  }

  _drawRadar(match, fpsCtrl, world) {
    if (!this.radarCtx || !this.radarCanvas) return;
    this._renderTacticalMap(this.radarCtx, this.radarCanvas.width, this.radarCanvas.height, match, fpsCtrl, world, {
      detailed: false,
      zoom: 1.0,
      panX: 0,
      panZ: 0,
    });
  }

  _renderTacticalMap(ctx, W, H, match, fpsCtrl, world, opts = {}) {
    const map = match.mapDef;
    if (!ctx || !map) return;

    const detailed = !!opts.detailed;
    const zoom = Math.max(1.0, opts.zoom || 1.0);
    const panX = opts.panX || 0;
    const panZ = opts.panZ || 0;
    const dpr = detailed ? (W / 580) : (W / 176);

    const b = map.bounds;
    const spanX = b.maxX - b.minX;
    const spanZ = b.maxZ - b.minZ;
    const midX = (b.minX + b.maxX) * 0.5;
    const midZ = (b.minZ + b.maxZ) * 0.5;
    const pad = detailed ? (22 * dpr) : (10 * dpr);
    const baseScale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
    const scale = baseScale * zoom;
    const viewCx = midX + panX;
    const viewCz = midZ + panZ;
    const toPx = (wx, wz) => [W * 0.5 + (wx - viewCx) * scale, H * 0.5 + (wz - viewCz) * scale];

    // 小地图静态底图（轮廓/建筑/高台/跳板/环岛/A-B包点）离屏预烘焙，每帧仅 1 次 drawImage！
    let usedStaticCache = false;
    if (!detailed && zoom === 1.0 && panX === 0 && panZ === 0) {
      const bgKey = `${map.id || 'm'}|${W}x${H}`;
      if (!this._radarBgCanvas || this._radarBgKey !== bgKey) {
        if (!this._radarBgCanvas) this._radarBgCanvas = document.createElement('canvas');
        this._radarBgCanvas.width = W;
        this._radarBgCanvas.height = H;
        this._radarBgKey = bgKey;
        const bctx = this._radarBgCanvas.getContext('2d');
        if (bctx) {
          bctx.clearRect(0, 0, W, H);
          bctx.fillStyle = '#091622';
          bctx.fillRect(0, 0, W, H);
          bctx.strokeStyle = 'rgba(82, 200, 242, 0.72)';
          bctx.fillStyle = 'rgba(20, 44, 62, 0.42)';
          bctx.lineWidth = 1.4 * dpr;
          if (map.perimeterPolygon && map.perimeterPolygon.length >= 3) {
            bctx.beginPath();
            map.perimeterPolygon.forEach((pt, idx) => {
              const [px, py] = toPx(pt.x, pt.z);
              if (idx === 0) bctx.moveTo(px, py);
              else bctx.lineTo(px, py);
            });
            bctx.closePath();
            bctx.fill();
            bctx.stroke();
          } else {
            const [ox, oz] = toPx(b.minX, b.minZ);
            bctx.strokeRect(ox, oz, spanX * scale, spanZ * scale);
          }
          if (map.radarBuildings) {
            bctx.fillStyle = 'rgba(130, 175, 205, 0.30)';
            bctx.strokeStyle = 'rgba(165, 215, 240, 0.48)';
            bctx.lineWidth = 0.8 * dpr;
            for (const bd of map.radarBuildings) {
              const [x0, y0] = toPx(bd.minX, bd.minZ);
              const [x1, y1] = toPx(bd.maxX, bd.maxZ);
              bctx.fillRect(x0, y0, x1 - x0, y1 - y0);
              bctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
            }
          }
          if (map.tacticalPlatforms) {
            bctx.fillStyle = 'rgba(230, 194, 104, 0.34)';
            bctx.strokeStyle = 'rgba(248, 220, 136, 0.92)';
            bctx.lineWidth = 0.9 * dpr;
            for (const pl of map.tacticalPlatforms) {
              const [x0, y0] = toPx(pl.x - pl.w * 0.5, pl.z - pl.d * 0.5);
              const [x1, y1] = toPx(pl.x + pl.w * 0.5, pl.z + pl.d * 0.5);
              bctx.fillRect(x0, y0, x1 - x0, y1 - y0);
              bctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
            }
          }
          if (map.jumpPads) {
            bctx.fillStyle = '#5ce8ff';
            for (const jp of map.jumpPads) {
              const [jx, jy] = toPx(jp.x, jp.z);
              bctx.beginPath();
              bctx.arc(jx, jy, 2.3 * dpr, 0, Math.PI * 2);
              bctx.fill();
            }
          }
          const [rcx, rcy] = toPx(-22, -239);
          bctx.beginPath();
          bctx.arc(rcx, rcy, 8 * scale, 0, Math.PI * 2);
          bctx.strokeStyle = 'rgba(230, 194, 104, 0.55)';
          bctx.lineWidth = 1.0 * dpr;
          bctx.stroke();
          if (map.sites) {
            bctx.font = `900 ${Math.round(11 * dpr)}px sans-serif`;
            bctx.textAlign = 'center';
            bctx.textBaseline = 'middle';
            for (const s of map.sites) {
              const [sx, sy] = toPx(s.x, s.z);
              bctx.fillStyle = s.id === 'A' ? 'rgba(255, 184, 77, 0.24)' : 'rgba(82, 214, 255, 0.24)';
              bctx.beginPath();
              bctx.arc(sx, sy, s.radius * scale, 0, Math.PI * 2);
              bctx.fill();
              bctx.fillStyle = s.id === 'A' ? '#ffd07a' : '#7ae4ff';
              bctx.fillText(s.id, sx, sy);
            }
          }
        }
      }
      if (this._radarBgCanvas) {
        ctx.drawImage(this._radarBgCanvas, 0, 0);
        usedStaticCache = true;
      }
    }

    if (!usedStaticCache) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#091622';
    ctx.fillRect(0, 0, W, H);

    // 大图战术参考网格（25m 间距）
    if (detailed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(82, 200, 242, 0.08)';
      ctx.lineWidth = 1 * dpr;
      const gx0 = Math.floor(b.minX / 25) * 25;
      for (let gx = gx0; gx <= b.maxX + 25; gx += 25) {
        const [x] = toPx(gx, b.minZ);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      const gz0 = Math.floor(b.minZ / 25) * 25;
      for (let gz = gz0; gz <= b.maxZ + 25; gz += 25) {
        const [, y] = toPx(b.minX, gz);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 战区多边形精准蓝圈轮廓
    ctx.strokeStyle = detailed ? 'rgba(82, 206, 248, 0.85)' : 'rgba(82, 200, 242, 0.72)';
    ctx.fillStyle = detailed ? 'rgba(18, 42, 60, 0.56)' : 'rgba(20, 44, 62, 0.42)';
    ctx.lineWidth = (detailed ? 2.0 : 1.4) * dpr;
    if (map.perimeterPolygon && map.perimeterPolygon.length >= 3) {
      ctx.beginPath();
      map.perimeterPolygon.forEach((pt, idx) => {
        const [px, py] = toPx(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const [ox, oz] = toPx(b.minX, b.minZ);
      ctx.strokeRect(ox, oz, spanX * scale, spanZ * scale);
    }

    // 13 栋真实建筑轮廓（大图带高对比建筑名牌）
    if (map.radarBuildings) {
      ctx.fillStyle = detailed ? 'rgba(122, 170, 202, 0.34)' : 'rgba(130, 175, 205, 0.30)';
      ctx.strokeStyle = detailed ? 'rgba(176, 224, 248, 0.62)' : 'rgba(165, 215, 240, 0.48)';
      ctx.lineWidth = (detailed ? 1.15 : 0.8) * dpr;
      for (const bd of map.radarBuildings) {
        const [x0, y0] = toPx(bd.minX, bd.minZ);
        const [x1, y1] = toPx(bd.maxX, bd.maxZ);
        const bw = x1 - x0;
        const bh = y1 - y0;
        ctx.fillRect(x0, y0, bw, bh);
        ctx.strokeRect(x0, y0, bw, bh);
        if (detailed && bd.label) {
          const fs = Math.round(Math.max(10.5, Math.min(14.5, Math.min(bw / dpr * 0.24, bh / dpr * 0.42) * 1.15)) * dpr);
          ctx.font = `700 ${fs}px "Microsoft YaHei", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(235, 248, 255, 0.92)';
          ctx.fillText(bd.label, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
          ctx.fillStyle = 'rgba(122, 170, 202, 0.34)';
        }
      }
    }

    // 9 条可步行斜坡（大图可见：引导登高路径）
    if (detailed && map.tacticalRamps) {
      ctx.fillStyle = 'rgba(230, 194, 104, 0.24)';
      ctx.strokeStyle = 'rgba(244, 214, 130, 0.55)';
      ctx.lineWidth = 0.8 * dpr;
      for (const rp of map.tacticalRamps) {
        const [rx0, ry0] = toPx(rp.x0, rp.z0);
        const [rx1, ry1] = toPx(rp.x1, rp.z1);
        ctx.fillRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
        ctx.strokeRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
      }
    }

    // 二层架空战术平台（暖金半透明高台标示 + 大图标牌）
    const PLATFORM_SHORT_NAMES = {
      mid_north_deck: '中北台',
      mid_south_deck: '中南台',
      a_heaven: 'A高台',
      b_tower: 'B指挥塔',
      canteen_bridge: '学二桥',
      north_ave_deck: '北街台',
    };
    if (map.tacticalPlatforms) {
      for (const pl of map.tacticalPlatforms) {
        const [x0, y0] = toPx(pl.x - pl.w * 0.5, pl.z - pl.d * 0.5);
        const [x1, y1] = toPx(pl.x + pl.w * 0.5, pl.z + pl.d * 0.5);
        ctx.fillStyle = detailed ? 'rgba(230, 194, 104, 0.40)' : 'rgba(230, 194, 104, 0.34)';
        ctx.strokeStyle = 'rgba(248, 220, 136, 0.92)';
        ctx.lineWidth = (detailed ? 1.3 : 0.9) * dpr;
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        if (detailed) {
          const nm = PLATFORM_SHORT_NAMES[pl.id];
          if (nm) {
            const cx = (x0 + x1) * 0.5;
            const cy = y0 - 7 * dpr;
            ctx.font = `700 ${Math.round(9.5 * dpr)}px "Microsoft YaHei", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const tw = ctx.measureText(nm).width + 6 * dpr;
            ctx.fillStyle = 'rgba(10, 22, 33, 0.82)';
            ctx.fillRect(cx - tw * 0.5, cy - 6 * dpr, tw, 12 * dpr);
            ctx.fillStyle = '#ffe291';
            ctx.fillText(nm, cx, cy);
          }
        }
      }
    }

    // 光子跃迁跳板青点
    if (map.jumpPads) {
      for (const jp of map.jumpPads) {
        const [jx, jy] = toPx(jp.x, jp.z);
        if (detailed) {
          ctx.fillStyle = 'rgba(92, 232, 255, 0.24)';
          ctx.beginPath();
          ctx.arc(jx, jy, 7.5 * dpr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#5ce8ff';
          ctx.beginPath();
          ctx.arc(jx, jy, 4.2 * dpr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#081824';
          ctx.font = `900 ${Math.round(8.5 * dpr)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('↑', jx, jy + 0.5 * dpr);
        } else {
          ctx.fillStyle = '#5ce8ff';
          ctx.beginPath();
          ctx.arc(jx, jy, 2.3 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 中心环岛标记
    const [rcx, rcy] = toPx(-22, -239);
    ctx.beginPath();
    ctx.arc(rcx, rcy, 8 * scale, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230, 194, 104, 0.55)';
    ctx.lineWidth = (detailed ? 1.4 : 1.0) * dpr;
    ctx.stroke();
    if (detailed) {
      ctx.font = `700 ${Math.round(9.5 * dpr)}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(230, 194, 104, 0.85)';
      ctx.fillText('环岛', rcx, rcy);
    }

    // A / B 包点
    if (map.sites) {
      ctx.font = `900 ${Math.round((detailed ? 16 : 11) * dpr)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const s of map.sites) {
        const [sx, sy] = toPx(s.x, s.z);
        ctx.fillStyle = s.id === 'A' ? 'rgba(255, 184, 77, 0.24)' : 'rgba(82, 214, 255, 0.24)';
        ctx.beginPath();
        ctx.arc(sx, sy, s.radius * scale, 0, Math.PI * 2);
        ctx.fill();
        if (detailed) {
          ctx.save();
          ctx.setLineDash([4 * dpr, 3 * dpr]);
          ctx.strokeStyle = s.id === 'A' ? 'rgba(255, 208, 122, 0.78)' : 'rgba(122, 228, 255, 0.78)';
          ctx.lineWidth = 1.4 * dpr;
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = s.id === 'A' ? '#ffd07a' : '#7ae4ff';
        ctx.fillText(s.id, sx, sy);
      }
    }
    } // end if (!usedStaticCache)

    // 宿舍门前自动贩卖机饮料补给站（倒计时争夺点：暖金脉冲目标圈+秒数；有饮料：翡翠绿十字+瓶数；其余：淡灰点）
    if (world.vendingStations && world.vendingStations.length) {
      const incomingId = (match.state.vendingPhase === 'countdown') ? match.state.vendingTargetId : null;
      const incomingSec = Math.max(1, Math.ceil(match.state.vendingDropTimer || 0));
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.01);
      for (const vs of world.vendingStations) {
        const cnt = world.getStationDrinkCount(vs.id);
        const [vx, vy] = toPx(vs.x, vs.z);
        if (incomingId && vs.id === incomingId) {
          // 即将空投的随机争夺点：醒目暖金双脉冲圈 + 倒计时秒数
          const rOuter = ((detailed ? 11 : 6.2) + pulse * (detailed ? 7 : 3.6)) * dpr;
          ctx.strokeStyle = `rgba(255, 200, 87, ${(0.95 - pulse * 0.45).toFixed(2)})`;
          ctx.lineWidth = (detailed ? 2.2 : 1.5) * dpr;
          ctx.beginPath();
          ctx.arc(vx, vy, rOuter, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 200, 87, 0.30)';
          ctx.beginPath();
          ctx.arc(vx, vy, (detailed ? 8.5 : 4.8) * dpr, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffd56b';
          ctx.beginPath();
          ctx.arc(vx, vy, (detailed ? 4.2 : 2.6) * dpr, 0, Math.PI * 2);
          ctx.fill();

          ctx.font = `900 ${Math.round((detailed ? 10.5 : 8.5) * dpr)}px sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffe9a6';
          ctx.fillText(`${incomingSec}s`, vx + (detailed ? 9.5 : 5.8) * dpr, vy);
        } else if (cnt > 0) {
          const r = (detailed ? 7.5 : 4.5) * dpr;
          ctx.fillStyle = 'rgba(82, 242, 156, 0.28)';
          ctx.beginPath();
          ctx.arc(vx, vy, r, 0, Math.PI * 2);
          ctx.fill();
          const arm = (detailed ? 4.4 : 3.0) * dpr;
          const thk = (detailed ? 2.4 : 2.0) * dpr;
          ctx.fillStyle = '#52f29c';
          ctx.fillRect(vx - arm, vy - thk * 0.5, arm * 2, thk);
          ctx.fillRect(vx - thk * 0.5, vy - arm, thk, arm * 2);
          if (detailed) {
            ctx.font = `800 ${Math.round(9 * dpr)}px sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#9dffca';
            ctx.fillText(`×${cnt}`, vx + 6.5 * dpr, vy);
          }
        } else {
          const sz = (detailed ? 3.8 : 2.4) * dpr;
          ctx.fillStyle = 'rgba(130, 175, 160, 0.28)';
          ctx.fillRect(vx - sz * 0.5, vy - sz * 0.5, sz, sz);
        }
      }
    }

    // 烟雾穹顶
    for (const sm of world.smokes) {
      const [sx, sy] = toPx(sm.x, sm.z);
      ctx.fillStyle = 'rgba(155, 135, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(sx, sy, sm.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // 已安放能源核芯
    if (match.state.spikePlanted && match.state.spikePos) {
      const [kx, ky] = toPx(match.state.spikePos.x, match.state.spikePos.z);
      ctx.fillStyle = '#ff4c65';
      ctx.beginPath();
      ctx.arc(kx, ky, (detailed ? 7.2 : 5) * dpr, 0, Math.PI * 2);
      ctx.fill();
      if (detailed) {
        ctx.strokeStyle = 'rgba(255, 76, 101, 0.72)';
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.arc(kx, ky, (11 + Math.sin(performance.now() * 0.01) * 3) * dpr, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 友方 & 可见/扫描到的敌方特工
    const myEye = fpsCtrl.getEyePosition();
    for (const a of match.getAllActors()) {
      if (!a.alive || a.isPlayer) continue;
      const [ax, ay] = toPx(a.position.x, a.position.z);
      if (a.team === match.player.team) {
        const r = (detailed ? 5.6 : 3.6) * dpr;
        ctx.fillStyle = '#4fd2ff';
        ctx.beginPath();
        ctx.arc(ax, ay, r, 0, Math.PI * 2);
        ctx.fill();
        if (detailed) {
          ctx.strokeStyle = '#07141f';
          ctx.lineWidth = 1.4 * dpr;
          ctx.stroke();
          ctx.font = `700 ${Math.round(9.5 * dpr)}px "Microsoft YaHei", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = '#9beeff';
          ctx.fillText(a.name, ax, ay + r + 2 * dpr);
        }
      } else {
        const enemyEye = { x: a.position.x, y: a.position.y + 1.4, z: a.position.z };
        const visible = a.revealedTimer > 0 || world.hasLineOfSight(myEye, enemyEye, true);
        if (visible) {
          const r = (detailed ? (a.revealedTimer > 0 ? 6.6 : 5.6) : (a.revealedTimer > 0 ? 4.4 : 3.6)) * dpr;
          ctx.fillStyle = a.revealedTimer > 0 ? '#ffd25a' : '#ff4e66';
          ctx.beginPath();
          ctx.arc(ax, ay, r, 0, Math.PI * 2);
          ctx.fill();
          if (detailed) {
            ctx.strokeStyle = '#180810';
            ctx.lineWidth = 1.4 * dpr;
            ctx.stroke();
            ctx.font = `700 ${Math.round(9.5 * dpr)}px "Microsoft YaHei", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = a.revealedTimer > 0 ? '#ffe58f' : '#ff9bab';
            ctx.fillText(a.name, ax, ay + r + 2 * dpr);
          }
        }
      }
    }

    // 玩家自身位置与朝向视野锥
    const [px, py] = toPx(match.player.position.x, match.player.position.z);
    const fwdX = -Math.sin(fpsCtrl.yaw);
    const fwdZ = -Math.cos(fpsCtrl.yaw);
    const ang = Math.atan2(fwdZ, fwdX);
    ctx.fillStyle = detailed ? 'rgba(230, 194, 104, 0.28)' : 'rgba(230, 194, 104, 0.25)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, (detailed ? 38 : 20) * dpr, ang - 0.55, ang + 0.55);
    ctx.closePath();
    ctx.fill();

    const pr = (detailed ? 6.4 : 4.2) * dpr;
    ctx.fillStyle = '#e6c268';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    if (detailed) {
      ctx.strokeStyle = '#07141f';
      ctx.lineWidth = 1.8 * dpr;
      ctx.stroke();
      ctx.font = `800 ${Math.round(10 * dpr)}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#fff1b8';
      ctx.fillText('你', px, py - pr - 2 * dpr);

      // 右上角指北针 + 左下角比例尺
      const nx = W - 24 * dpr;
      const ny = 24 * dpr;
      ctx.fillStyle = 'rgba(9, 22, 34, 0.85)';
      ctx.strokeStyle = 'rgba(82, 200, 242, 0.55)';
      ctx.lineWidth = 1.2 * dpr;
      ctx.beginPath();
      ctx.arc(nx, ny, 14 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e6c268';
      ctx.font = `900 ${Math.round(11 * dpr)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', nx, ny + 0.5 * dpr);

      const barMeters = zoom >= 1.8 ? 20 : 50;
      const barPx = barMeters * scale;
      const bx = 16 * dpr;
      const by = H - 18 * dpr;
      ctx.fillStyle = 'rgba(9, 22, 34, 0.82)';
      ctx.fillRect(bx - 6 * dpr, by - 16 * dpr, barPx + 14 * dpr, 24 * dpr);
      ctx.strokeStyle = '#cfeaf8';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.moveTo(bx, by - 3 * dpr);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + barPx, by);
      ctx.lineTo(bx + barPx, by - 3 * dpr);
      ctx.stroke();
      ctx.fillStyle = '#cfeaf8';
      ctx.font = `700 ${Math.round(9.5 * dpr)}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${barMeters} m`, bx + 2 * dpr, by - 3 * dpr);
    }
  }

  /**
   * 3D→2D 实时投影玩家与 AI 头顶 ID（100% 沿用大地图 .oh-tag / .oh-name 格式）
   * - 友方常显青白 ID + 细血条（一眼识别队友）
   * - 敌方仅在无墙/无烟视线可见或被雷达透视时显示绯红 ID + 细血条（防隔墙白嫖透视）
   */
  _updateOverheadTags(match, fpsCtrl, world) {
    if (!this.elOverheadLayer) return;
    const cam = fpsCtrl.camera;
    // 严守 Three.js r182 铁律（#428）：投影前确保 camera matrixWorldInverse 同步
    cam.updateMatrixWorld();
    cam.getWorldDirection(this._camFwd);

    // 复用 resize/showMatchHUD 缓存尺寸，彻底杜绝每帧 updateHUD 修改 DOM 后再读 clientWidth 引发的强制同步回流！
    const viewW = this._overheadW || window.innerWidth;
    const viewH = this._overheadH || window.innerHeight;
    const eye = fpsCtrl.getEyePosition();
    const nowMs = performance.now();
    const activeIds = new Set();

    const setWrapHidden = (entry) => {
      if (entry._disp !== 'none') {
        entry._disp = 'none';
        entry.wrap.style.display = 'none';
      }
    };

    for (const a of match.getAllActors()) {
      if (a.isPlayer) continue;
      activeIds.add(a.id);

      let entry = this._overheadNodes.get(a.id);
      if (!entry) {
        const wrap = document.createElement('div');
        wrap.className = 'sh-oh-tag';
        wrap.style.display = 'none';
        const nm = document.createElement('div');
        nm.className = 'sh-oh-name';
        const bar = document.createElement('div');
        bar.className = 'sh-oh-hpbar';
        const fill = document.createElement('div');
        fill.className = 'sh-oh-hpfill';
        bar.appendChild(fill);
        wrap.append(nm, bar);
        this.elOverheadLayer.appendChild(wrap);
        entry = {
          wrap, nm, bar, fill,
          _disp: 'none', _op: '', _tx: '', _nmCls: '', _barDisp: '', _fillCls: '', _hpW: '',
          _losAt: -999, _losVal: false, _losCrouch: false,
        };
        this._overheadNodes.set(a.id, entry);
      }

      if (!a.alive) {
        setWrapHidden(entry);
        continue;
      }

      const isAlly = a.team === match.player.team;
      const headY = a.position.y + (a.crouching ? 1.56 : 1.98);
      this._projV3.set(a.position.x, headY, a.position.z);

      // 剔除相机背后与超远距离目标
      this._toActor.copy(this._projV3).sub(cam.position);
      const dist = this._toActor.length();
      if (dist > 90 || dist < 0.35 || this._toActor.dot(this._camFwd) <= 0.05) {
        setWrapHidden(entry);
        continue;
      }

      // 严防穿墙浮字造成「墙前看不见人却飘着好几个名字」的错觉：敌我均校验真实 3D 视线（85ms 缓存避免每帧双射线重复扫描）
      if ((nowMs - entry._losAt) >= 85 || entry._losCrouch !== !!a.crouching) {
        const checkChest = { x: a.position.x, y: a.position.y + (a.crouching ? 0.88 : 1.24), z: a.position.z };
        const checkHead = { x: a.position.x, y: a.position.y + (a.crouching ? 1.18 : 1.62), z: a.position.z };
        entry._losVal = world.hasLineOfSight(eye, checkChest, !isAlly) || world.hasLineOfSight(eye, checkHead, !isAlly);
        entry._losAt = nowMs;
        entry._losCrouch = !!a.crouching;
      }
      const hasLOS = entry._losVal;
      const isWallReveal = !hasLOS && !isAlly && a.revealedTimer > 0;
      if (!hasLOS && !isWallReveal) {
        setWrapHidden(entry);
        continue;
      }

      this._projV3.project(cam);
      if (this._projV3.z < -1 || this._projV3.z > 1) {
        setWrapHidden(entry);
        continue;
      }

      const sx = Math.round((this._projV3.x * 0.5 + 0.5) * viewW * 2) * 0.5;
      const sy = Math.round((-this._projV3.y * 0.5 + 0.5) * viewH * 2) * 0.5;
      if (sx < -60 || sx > viewW + 60 || sy < -30 || sy > viewH + 30) {
        setWrapHidden(entry);
        continue;
      }

      if (entry._disp !== 'flex') { entry._disp = 'flex'; entry.wrap.style.display = 'flex'; }
      const nextOp = isWallReveal ? '0.78' : '1';
      if (entry._op !== nextOp) { entry._op = nextOp; entry.wrap.style.opacity = nextOp; }
      const nextTx = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
      if (entry._tx !== nextTx) { entry._tx = nextTx; entry.wrap.style.transform = nextTx; }

      const label = isWallReveal
        ? `◎ 侦察 ${Math.round(dist)}m`
        : (a.name || (isAlly ? '友方特工' : '敌方特工'));
      if (entry.nm.textContent !== label) entry.nm.textContent = label;
      const nextNmCls = isAlly ? 'sh-oh-name ally' : 'sh-oh-name enemy';
      if (entry._nmCls !== nextNmCls) { entry._nmCls = nextNmCls; entry.nm.className = nextNmCls; }
      const nextBarDisp = isWallReveal ? 'none' : '';
      if (entry._barDisp !== nextBarDisp) { entry._barDisp = nextBarDisp; entry.bar.style.display = nextBarDisp; }
      const nextFillCls = isAlly ? 'sh-oh-hpfill' : 'sh-oh-hpfill enemy';
      if (entry._fillCls !== nextFillCls) { entry._fillCls = nextFillCls; entry.fill.className = nextFillCls; }
      const nextHpW = `${Math.max(0, Math.min(100, Math.round(a.hp)))}%`;
      if (entry._hpW !== nextHpW) { entry._hpW = nextHpW; entry.fill.style.width = nextHpW; }
    }

    // 清理已移除的旧节点
    for (const [id, entry] of this._overheadNodes.entries()) {
      if (!activeIds.has(id)) {
        entry.wrap.remove();
        this._overheadNodes.delete(id);
      }
    }

    // 3D→2D 空间投影贩卖机圆点路标（无框：圆点坐标 + 清晰描边字距离，不遮挡瞄准视野）
    if (!this._airdropMarker) {
      const mk = document.createElement('div');
      mk.className = 'sh-airdrop-marker';
      mk.id = 'sh-airdrop-marker';
      mk.style.display = 'none';
      const lbl = document.createElement('span');
      lbl.className = 'sh-airdrop-mk-label';
      const dot = document.createElement('span');
      dot.className = 'sh-airdrop-mk-dot';
      mk.append(lbl, dot);
      this.elOverheadLayer.appendChild(mk);
      this._airdropMarker = { mk, lbl, _disp: 'none', _active: null, _tx: '' };
    }
    const st = match.state;
    let wpPos = null;
    let wpText = '';
    let wpActive = false;
    if (st.phase === 'live' && st.vendingPhase === 'countdown' && st.vendingTargetPos) {
      wpPos = st.vendingTargetPos;
      const dist = Math.round(Math.hypot(wpPos.x - match.player.position.x, wpPos.z - match.player.position.z));
      const sec = Math.max(1, Math.ceil(st.vendingDropTimer || 0));
      wpText = `贩卖机 ${dist}m · ${sec}s`;
      wpActive = false;
    } else if (st.phase === 'live' && st.vendingLastStationId && st.vendingLastStationPos) {
      const rem = world.getStationDrinkCount(st.vendingLastStationId);
      if (rem > 0) {
        wpPos = st.vendingLastStationPos;
        const dist = Math.round(Math.hypot(wpPos.x - match.player.position.x, wpPos.z - match.player.position.z));
        wpText = `贩卖机 ${dist}m`;
        wpActive = true;
      }
    }

    const am = this._airdropMarker;
    let showWp = false;
    if (wpPos) {
      const anchorY = Number.isFinite(wpPos.topY) ? (wpPos.topY + 0.34) : ((wpPos.y || 0.1) + 2.30);
      this._projV3.set(wpPos.x, anchorY, wpPos.z);
      this._toActor.copy(this._projV3).sub(cam.position);
      const dist3d = this._toActor.length();
      if (dist3d > 2.0 && this._toActor.dot(this._camFwd) > 0.05) {
        this._projV3.project(cam);
        if (this._projV3.z >= -1 && this._projV3.z <= 1) {
          const sx = Math.round((this._projV3.x * 0.5 + 0.5) * viewW * 2) * 0.5;
          const sy = Math.round((-this._projV3.y * 0.5 + 0.5) * viewH * 2) * 0.5;
          if (sx >= 24 && sx <= viewW - 24 && sy >= 56 && sy <= viewH - 64) {
            showWp = true;
            if (am._disp !== 'flex') { am._disp = 'flex'; am.mk.style.display = 'flex'; }
            if (am._active !== wpActive) { am._active = wpActive; am.mk.classList.toggle('active', wpActive); }
            const tx = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
            if (am._tx !== tx) { am._tx = tx; am.mk.style.transform = tx; }
            if (am.lbl.textContent !== wpText) am.lbl.textContent = wpText;
          }
        }
      }
    }
    if (!showWp && am._disp !== 'none') {
      am._disp = 'none';
      am.mk.style.display = 'none';
    }
  }

  dispose() {
    if (this.root) this.root.remove();
  }
}
