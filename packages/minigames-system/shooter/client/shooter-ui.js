import {
  AI_DIFFICULTIES,
  ALL_DRINK_IDS,
  CATMOUSE_MODES,
  DRINK_CATALOG,
  MATCH_SIZES,
  MODE_LIST,
} from './shooter-config.js';
import { isMobileTouchUI } from '../../../art-engine/src/campus-keybinds.js';

/**
 * 《猫鼠校园》前端 UI 层
 * 严格遵循 CampusSuite 全站 FF 现代日系 JRPG 扁平深蓝青主题：
 * - 去渐变 / 锐利细线（2-4px 圆角）/ 水晶青 #52c8f2 与暖金 #e6c268 指示条
 * - 零 Emoji 图标堆砌 / 极简信息密度 / 无大段说明文
 */

const STYLE_ID = 'buaa-catmouse-styles';

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(Number(sec || 0)));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
#buaa-catmouse-root {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  right: var(--vc-blade-reserve, 0px);
  z-index: 42;
  pointer-events: none;
  font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif;
  color: var(--ui-ink, #ebf4fa);
  user-select: none;
  -webkit-user-select: none;
}
#buaa-catmouse-root.in-match {
  right: 0;
  z-index: 120;
}
#buaa-catmouse-root * { box-sizing: border-box; }
#buaa-catmouse-root[hidden] { display: none !important; }

/* ====== 大厅 & 等待室（3D 南区舞台 + 右侧扁平深蓝青面板） ====== */
.cm-shell {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: stretch;
  pointer-events: none;
}
.cm-shell[hidden] { display: none !important; }

.cm-stage {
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
.cm-stage-topleft {
  position: absolute;
  top: calc(var(--sa-t, 0px) + 12px);
  left: calc(var(--sa-l, 0px) + 12px);
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
}
.cm-stage-foot {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  max-width: 100%;
  padding: 5px 11px;
  background: rgba(10, 21, 31, 0.72);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border: 1px solid rgba(148, 198, 224, 0.24);
  border-radius: 3px;
  font-size: 11px;
  color: var(--ui-muted, #8bb2c6);
  pointer-events: auto;
}
.cm-stage-foot strong {
  color: var(--ui-gold, #e6c268);
  font-weight: 700;
}

/* 与全站社区同款收起拉耳 */
.cm-edge-toggle {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 56px;
  padding: 0;
  margin: 0;
  background: rgba(11, 26, 39, 0.88);
  border: 1px solid rgba(148, 198, 224, 0.32);
  border-right: none;
  border-radius: 4px 0 0 4px;
  color: #bfe6f8;
  cursor: pointer;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
.cm-edge-toggle svg {
  display: block;
  width: 9px;
  height: 14px;
  transition: transform 0.16s ease;
}
.cm-edge-toggle.collapsed svg { transform: rotate(180deg); }
.cm-edge-toggle:hover { background: rgba(24, 62, 86, 0.94); color: #ffffff; }

.cm-panel {
  flex: none;
  width: 364px;
  max-width: 92vw;
  height: 100%;
  background: rgba(11, 23, 34, 0.90);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-left: 1px solid var(--ui-line, rgba(148, 198, 224, 0.30));
  border-top: 2px solid var(--ui-gold, #e6c268);
  box-shadow: -8px 0 28px rgba(4, 12, 20, 0.42);
  display: flex;
  flex-direction: column;
  pointer-events: auto;
  overflow: hidden;
  transition: width 0.18s ease, border-left-width 0.18s ease;
}
.cm-shell.panel-collapsed .cm-panel {
  width: 0;
  border-left-width: 0;
}
.cm-panel.room-panel { width: 416px; }

.cm-panel-head {
  flex: none;
  padding: 11px 14px;
  background: rgba(8, 19, 29, 0.74);
  border-bottom: 1px solid var(--ui-line-sub, rgba(148, 198, 224, 0.18));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cm-title-block {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cm-brand-title {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.4px;
  color: #f4fbff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cm-brand-sub {
  font-size: 11px;
  color: var(--ui-muted, #8bb2c6);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cm-net-tag {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 2px;
  background: rgba(148, 184, 204, 0.12);
  border: 1px solid rgba(148, 184, 204, 0.28);
  color: var(--ui-muted, #8bb2c6);
  font-size: 11px;
  font-weight: 700;
}
.cm-net-tag.online {
  background: rgba(82, 214, 154, 0.12);
  border-color: rgba(82, 214, 154, 0.42);
  color: #8fffc5;
}
.cm-net-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #7f9fb3;
}
.cm-net-tag.online .cm-net-dot { background: #52d69a; }

/* 统一扁平按钮体系（无渐变，锐利细线） */
.cm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 7px 12px;
  border-radius: 3px;
  border: 1px solid var(--ui-line, rgba(148, 198, 224, 0.34));
  background: rgba(17, 37, 53, 0.86);
  color: var(--ui-ink, #ebf4fa);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.cm-btn:hover {
  background: rgba(26, 58, 82, 0.94);
  border-color: var(--ui-accent, #52c8f2);
  color: #ffffff;
}
.cm-btn:active { background: var(--ui-on, rgba(25, 110, 148, 0.78)); }
.cm-btn.primary {
  background: var(--ui-gold, #e6c268);
  border-color: #f4d88c;
  color: #0b1824;
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: 0.4px;
  padding: 10px 14px;
}
.cm-btn.primary:hover {
  background: #f0cf78;
  border-color: #fae5a8;
  color: #08131d;
}
.cm-btn.accent {
  background: var(--ui-on, rgba(25, 110, 148, 0.78));
  border-color: var(--ui-on-line, #6fd6fa);
  box-shadow: inset 0 -2px 0 var(--ui-gold, #e6c268);
  color: #ffffff;
}
.cm-btn.accent:hover {
  background: var(--ui-on-hover, rgba(33, 132, 173, 0.88));
  border-color: var(--ui-gold, #e6c268);
}
.cm-btn.ghost {
  background: rgba(13, 27, 40, 0.72);
  border-color: rgba(148, 198, 224, 0.28);
  color: #b7d4e6;
}
.cm-btn.ghost:hover { border-color: var(--ui-accent, #52c8f2); color: #ffffff; }
.cm-btn.danger {
  background: rgba(110, 34, 42, 0.56);
  border-color: rgba(224, 108, 117, 0.52);
  color: #ffd8dc;
}
.cm-btn.danger:hover { background: rgba(148, 44, 54, 0.72); border-color: #ff8e98; }
.cm-btn.sm { padding: 4px 9px; font-size: 11.5px; }

/* 顶部扁平标签页 */
.cm-tabs {
  flex: none;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: rgba(8, 18, 27, 0.84);
  border-bottom: 1px solid var(--ui-line-sub, rgba(148, 198, 224, 0.20));
}
.cm-tab {
  padding: 9px 4px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--ui-muted, #8bb2c6);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: color 0.12s ease, background 0.12s ease;
}
.cm-tab:hover { color: #e2f4ff; background: rgba(24, 58, 82, 0.24); }
.cm-tab.active {
  color: #ffffff;
  background: rgba(25, 110, 148, 0.26);
  border-bottom-color: var(--ui-gold, #e6c268);
}

.cm-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 13px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  scrollbar-width: thin;
  scrollbar-color: rgba(82, 200, 242, 0.30) transparent;
}
.cm-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: var(--ui-gold, #e6c268);
  padding-bottom: 4px;
  margin-bottom: 6px;
  border-bottom: 1px solid rgba(148, 198, 224, 0.16);
}

/* 扁平分段按钮（与全站 .sh-seg-btn / .vc-clone-pill 同源） */
.cm-seg-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.cm-seg-row {
  display: flex;
  gap: 6px;
}
.cm-seg-btn {
  flex: 1;
  padding: 7px 6px;
  border-radius: 3px;
  border: 1px solid rgba(148, 198, 224, 0.24);
  background: rgba(16, 33, 48, 0.80);
  color: #b7d4e6;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  text-align: center;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.cm-seg-btn:hover {
  border-color: rgba(82, 200, 242, 0.55);
  color: #ffffff;
}
.cm-seg-btn.active {
  background: var(--ui-on, rgba(25, 110, 148, 0.78));
  border-color: var(--ui-accent, #52c8f2);
  box-shadow: inset 0 -2px 0 var(--ui-gold, #e6c268);
  color: #ffffff;
}
.cm-seg-btn small {
  display: block;
  margin-top: 2px;
  font-size: 10.5px;
  font-weight: 500;
  color: #96bcd0;
}
.cm-seg-btn.active small { color: #d6effc; }

.cm-mode-card {
  padding: 8px 10px;
  border-radius: 3px;
  border: 1px solid rgba(148, 198, 224, 0.24);
  background: rgba(16, 33, 48, 0.80);
  color: #d6ebf7;
  cursor: pointer;
  text-align: left;
  transition: background 0.12s ease, border-color 0.12s ease;
}
.cm-mode-card:hover { border-color: rgba(82, 200, 242, 0.55); }
.cm-mode-card.active {
  background: rgba(25, 110, 148, 0.42);
  border-color: var(--ui-accent, #52c8f2);
  box-shadow: inset 0 -2px 0 var(--ui-gold, #e6c268);
  color: #ffffff;
}
.cm-mode-name { font-size: 13px; font-weight: 800; color: #f4fbff; }
.cm-mode-sub { font-size: 10.5px; color: #96bcd0; margin-top: 3px; }
.cm-mode-card.active .cm-mode-sub { color: #d4effc; }

.cm-input {
  width: 100%;
  height: 32px;
  padding: 0 9px;
  border-radius: 3px;
  border: 1px solid rgba(148, 198, 224, 0.30);
  background: rgba(8, 18, 27, 0.86);
  color: #f0f9ff;
  font-size: 12px;
  outline: none;
  user-select: text;
  -webkit-user-select: text;
}
.cm-input:focus { border-color: var(--ui-accent, #52c8f2); }
.cm-input::placeholder { color: #7097ad; }

.cm-divider {
  border-top: 1px solid rgba(148, 198, 224, 0.16);
  padding-top: 11px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

/* 房间列表项 */
.cm-room-card {
  padding: 8px 10px;
  border-radius: 3px;
  background: rgba(15, 32, 46, 0.86);
  border: 1px solid rgba(148, 198, 224, 0.24);
  border-left: 2.5px solid var(--ui-accent, #52c8f2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cm-room-card.playing { border-left-color: var(--ui-gold, #e6c268); }
.cm-tag {
  display: inline-block;
  padding: 0 5px;
  border-radius: 2px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(82, 200, 242, 0.14);
  border: 1px solid rgba(82, 200, 242, 0.34);
  color: #9be5ff;
  vertical-align: middle;
}
.cm-tag.gold {
  background: rgba(230, 194, 104, 0.16);
  border-color: rgba(230, 194, 104, 0.48);
  color: #f5d88a;
}

/* 饮料列表 */
.cm-rule-line {
  padding: 6px 9px;
  border-radius: 2px;
  background: rgba(14, 29, 42, 0.72);
  border-left: 2px solid var(--ui-gold, #e6c268);
  font-size: 11.5px;
  color: #b7d4e6;
}
.cm-drink-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cm-drink-row {
  padding: 7px 10px;
  border-radius: 3px;
  background: rgba(15, 32, 46, 0.80);
  border: 1px solid rgba(148, 198, 224, 0.18);
  border-left: 3px solid var(--ui-accent, #52c8f2);
}
.cm-drink-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 800;
  color: #f2faff;
}
.cm-drink-row-meta {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--ui-muted, #8bb2c6);
}
.cm-drink-row-meta.airdrop { color: var(--ui-gold, #e6c268); }
.cm-drink-row-desc {
  font-size: 11px;
  color: #9ec0d4;
  margin-top: 2px;
}

/* 聊天 */
.cm-chat-box {
  flex: 1;
  min-height: 150px;
  max-height: 360px;
  overflow-y: auto;
  padding: 8px 10px;
  border-radius: 3px;
  background: rgba(8, 18, 27, 0.74);
  border: 1px solid rgba(148, 198, 224, 0.18);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.cm-chat-row { line-height: 1.42; word-break: break-word; color: #e2f2fb; }
.cm-chat-row.sys { color: var(--ui-gold, #e6c268); font-size: 11.5px; }
.cm-chat-form { display: flex; gap: 6px; }

/* 等待房双列席位（与全站 .sh-teams-grid 同源） */
.cm-teams-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.cm-team-box {
  padding: 7px 8px;
  border-radius: 3px;
  background: rgba(11, 24, 36, 0.84);
  border: 1px solid rgba(148, 198, 224, 0.22);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.cm-team-box.cat { border-top: 2px solid #e6a856; }
.cm-team-box.mouse { border-top: 2px solid #52c8f2; }
.cm-team-hd {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 800;
}
.cm-team-hd.cat { color: #f0b86c; }
.cm-team-hd.mouse { color: #7ee0ff; }
.cm-slot-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 5px 7px;
  border-radius: 2px;
  background: rgba(18, 36, 52, 0.78);
  border: 1px solid rgba(148, 198, 224, 0.16);
  font-size: 11.5px;
}
.cm-slot-item.me {
  border-color: rgba(230, 194, 104, 0.75);
  box-shadow: inset 2px 0 0 var(--ui-gold, #e6c268);
}
.cm-slot-item.ai { opacity: 0.72; }
.cm-slot-name {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ====== 局内扁平 HUD（锐利细线 / 零大黑框） ====== */
.cm-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.cm-hud[hidden] { display: none !important; }

.cm-heartbeat {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  box-shadow: inset 0 0 88px rgba(210, 66, 76, 0.68);
  transition: opacity 0.12s linear;
}

/* 左上小地图 */
.cm-radar-wrap {
  position: absolute;
  top: 12px;
  left: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  pointer-events: auto;
  cursor: pointer;
}
.cm-radar-box {
  position: relative;
  width: 148px;
  height: 148px;
  border-radius: 3px;
  overflow: hidden;
  border: 1px solid rgba(82, 200, 242, 0.50);
  background: rgba(9, 20, 30, 0.82);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.34);
}
.cm-radar-wrap:hover .cm-radar-box { border-color: var(--ui-gold, #e6c268); }
.cm-radar-box canvas { width: 100%; height: 100%; display: block; }
.cm-radar-badge {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 1px 4px;
  border-radius: 2px;
  background: rgba(8, 19, 29, 0.84);
  border: 1px solid rgba(230, 194, 104, 0.50);
  color: var(--ui-gold, #e6c268);
  font-size: 9.5px;
  font-weight: 800;
}
.cm-callout {
  padding: 2px 7px;
  border-radius: 2px;
  background: rgba(9, 20, 30, 0.80);
  border: 1px solid rgba(148, 198, 224, 0.28);
  font-size: 11px;
  font-weight: 700;
  color: var(--ui-gold, #e6c268);
  text-align: center;
}

/* 顶部中央状态条（扁平 3px 框，同源 .sh-topbar） */
.cm-top-center {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.cm-scoreboard-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 14px;
  border-radius: 3px;
  background: rgba(9, 20, 30, 0.84);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(82, 200, 242, 0.38);
  border-top: 2px solid var(--ui-gold, #e6c268);
}
.cm-team-cnt {
  font-size: 13px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.cm-team-cnt.cat { color: #f0b25c; }
.cm-team-cnt.mouse { color: #6be0ff; }
.cm-team-cnt.bub { color: #9beeff; font-size: 12px; }
.cm-clock-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 11px;
  border-left: 1px solid rgba(148, 198, 224, 0.20);
  border-right: 1px solid rgba(148, 198, 224, 0.20);
  min-width: 72px;
}
.cm-timer-big {
  font-size: 18px;
  font-weight: 900;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
  color: #f4fbff;
}
.cm-timer-big.finale { color: var(--ui-gold, #e6c268); }
.cm-phase-sub {
  font-size: 10px;
  font-weight: 700;
  color: var(--ui-muted, #8bb2c6);
  margin-top: 1px;
  white-space: nowrap;
}
.cm-phase-sub.finale { color: var(--ui-gold, #e6c268); }
.cm-phase-sub.hide { color: #f0b25c; }

/* 顶部统一轻提示条（空投预告 / 临时消息合一，不重叠） */
.cm-notice-strip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 12px;
  border-radius: 3px;
  background: rgba(10, 22, 33, 0.84);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border: 1px solid rgba(148, 198, 224, 0.34);
  border-left: 2.5px solid var(--ui-gold, #e6c268);
  color: #eef9ff;
  font-size: 12px;
  font-weight: 700;
  max-width: min(440px, 84vw);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cm-notice-strip[hidden] { display: none !important; }
.cm-notice-strip.is-toast { border-left-color: var(--ui-accent, #52c8f2); }
.cm-notice-strip.is-drop { border-left-color: #52d69a; color: #c7ffe6; }

/* 右上角：紧凑功能键 + 无框描边播报流（同源 .sh-killfeed） */
.cm-top-right {
  position: absolute;
  top: 12px;
  right: 12px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}
.cm-tr-row {
  display: flex;
  align-items: center;
  gap: 5px;
  pointer-events: auto;
}
.cm-tr-btn {
  height: 28px;
  padding: 0 9px;
  border-radius: 3px;
  border: 1px solid rgba(148, 198, 224, 0.36);
  background: rgba(10, 22, 33, 0.74);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: #dff3fc;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.cm-tr-btn:hover { border-color: var(--ui-accent, #52c8f2); color: #ffffff; }
.cm-tr-btn.view { border-left: 2px solid var(--ui-accent, #52c8f2); }
.cm-vending-mini {
  font-size: 11px;
  font-weight: 700;
  color: #c8e3f2;
  text-shadow:
    -1px -1px 0 rgba(5, 12, 20, 0.92),
     1px -1px 0 rgba(5, 12, 20, 0.92),
    -1px  1px 0 rgba(5, 12, 20, 0.92),
     1px  1px 0 rgba(5, 12, 20, 0.92);
}
.cm-feed {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  max-width: 340px;
}
.cm-feed-item {
  font-size: 12.5px;
  font-weight: 800;
  text-shadow:
    -1px -1px 0 rgba(5, 12, 20, 0.96),
     1px -1px 0 rgba(5, 12, 20, 0.96),
    -1px  1px 0 rgba(5, 12, 20, 0.96),
     1px  1px 0 rgba(5, 12, 20, 0.96),
     0    2px 4px rgba(0, 0, 0, 0.85);
}

.cm-center-dot {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 4px;
  height: 4px;
  margin: -2px 0 0 -2px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  box-shadow: 0 0 3px rgba(0, 0, 0, 0.85);
}

.cm-banner {
  position: absolute;
  top: 106px;
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
  padding: 8px 20px;
  border-radius: 3px;
  background: rgba(10, 22, 33, 0.90);
  border: 1px solid rgba(230, 194, 104, 0.56);
  border-top: 2px solid var(--ui-gold, #e6c268);
  max-width: 84vw;
  pointer-events: none;
}
.cm-banner[hidden] { display: none !important; }
.cm-banner-t { font-size: 17px; font-weight: 800; color: #f6fbff; letter-spacing: 0.6px; }
.cm-banner-s { font-size: 11.5px; color: var(--ui-gold, #e6c268); margin-top: 2px; }
.cm-banner-s:empty { display: none; }

.cm-sonar-ind {
  position: absolute;
  top: 158px;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 12px;
  border-radius: 3px;
  background: rgba(11, 23, 34, 0.86);
  border: 1px solid rgba(230, 168, 86, 0.65);
  border-left: 2.5px solid #e6a856;
  color: #ffe3b3;
  font-size: 12px;
  font-weight: 800;
}
.cm-sonar-ind[hidden] { display: none !important; }

.cm-interact-box {
  position: absolute;
  bottom: 112px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 3px;
  background: rgba(10, 22, 33, 0.88);
  border: 1px solid rgba(82, 200, 242, 0.55);
  border-left: 2.5px solid var(--ui-accent, #52c8f2);
  color: #eef9ff;
  font-size: 12.5px;
  font-weight: 700;
  text-align: center;
  min-width: 180px;
}
.cm-interact-box[hidden] { display: none !important; }
.cm-prog-track {
  margin-top: 5px;
  height: 4px;
  border-radius: 1px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}
.cm-prog-fill {
  height: 100%;
  width: 0%;
  background: var(--ui-gold, #e6c268);
}

/* ====== 底部对齐状态栏（扁平 52px 等高块） ====== */
.cm-bottom-dock {
  position: absolute;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  max-width: 96vw;
}
.cm-buff-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 11px;
  border-radius: 3px;
  background: rgba(9, 20, 30, 0.86);
  border: 1px solid rgba(82, 200, 242, 0.45);
  border-left: 2.5px solid var(--ui-accent, #52c8f2);
  font-size: 11.5px;
  font-weight: 700;
}
.cm-buff-bar[hidden] { display: none !important; }
.cm-buff-track {
  width: 84px;
  height: 4px;
  border-radius: 1px;
  background: rgba(255, 255, 255, 0.16);
  overflow: hidden;
}
.cm-buff-fill { height: 100%; width: 100%; background: var(--ui-accent, #52c8f2); }

.cm-dock-row {
  display: flex;
  align-items: stretch;
  gap: 6px;
}
.cm-role-card {
  height: 52px;
  padding: 6px 12px;
  border-radius: 3px;
  background: rgba(9, 20, 30, 0.84);
  border: 1px solid rgba(148, 198, 224, 0.34);
  border-left: 3px solid #e6a856;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 94px;
}
.cm-role-card.mouse { border-left-color: var(--ui-accent, #52c8f2); }
.cm-role-main { font-size: 13px; font-weight: 800; color: #f4fbff; }
.cm-role-sub { font-size: 10.5px; color: var(--ui-muted, #8bb2c6); margin-top: 2px; font-variant-numeric: tabular-nums; }

.cm-drink-slot {
  height: 52px;
  padding: 6px 12px;
  border-radius: 3px;
  background: rgba(9, 20, 30, 0.84);
  border: 1px solid rgba(148, 198, 224, 0.34);
  border-left: 3px solid rgba(148, 198, 224, 0.36);
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 168px;
  max-width: 224px;
  pointer-events: auto;
  cursor: pointer;
}
.cm-drink-slot.has-drink {
  border-color: rgba(230, 194, 104, 0.65);
  background: rgba(15, 32, 46, 0.90);
}
.cm-drink-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cm-drink-name {
  font-size: 12.5px;
  font-weight: 800;
  color: #f4fbff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cm-drink-sub {
  font-size: 10.5px;
  color: var(--ui-muted, #8bb2c6);
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cm-kbd {
  flex: none;
  padding: 0 5px;
  border-radius: 2px;
  background: var(--ui-gold, #e6c268);
  color: #0b1824;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.5;
}

.cm-skill-bar {
  display: flex;
  gap: 5px;
}
.cm-skill-chip {
  height: 52px;
  min-width: 60px;
  padding: 6px 7px;
  border-radius: 3px;
  background: rgba(9, 20, 30, 0.84);
  border: 1px solid rgba(148, 198, 224, 0.30);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.cm-skill-chip.ready { border-color: rgba(230, 194, 104, 0.56); }
.cm-skill-chip.cd { opacity: 0.54; }
.cm-skill-k {
  padding: 0 5px;
  border-radius: 2px;
  background: rgba(230, 194, 104, 0.20);
  border: 1px solid rgba(230, 194, 104, 0.48);
  color: var(--ui-gold, #e6c268);
  font-size: 9.5px;
  font-weight: 800;
  line-height: 1.4;
}
.cm-skill-n {
  font-size: 11px;
  font-weight: 700;
  color: #eef7fd;
  font-variant-numeric: tabular-nums;
}

/* 大厅独立轻提示（局内由顶部唯一提示条承载） */
.cm-toast {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 3px;
  background: rgba(10, 22, 33, 0.92);
  border: 1px solid rgba(82, 200, 242, 0.54);
  border-left: 2.5px solid var(--ui-gold, #e6c268);
  color: #eff9ff;
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
  z-index: 60;
}
.cm-toast[hidden] { display: none !important; }
#buaa-catmouse-root.in-match .cm-toast { display: none !important; }

/* ====== 模态框（大地图 / 暂停与结算 / 密码房） ====== */
.cm-modal-mask {
  position: absolute;
  inset: 0;
  background: rgba(5, 13, 21, 0.72);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  z-index: 50;
  padding: 16px;
}
.cm-modal-mask[hidden] { display: none !important; }
.cm-modal {
  width: 540px;
  max-width: 95vw;
  max-height: 88vh;
  overflow-y: auto;
  border-radius: 4px;
  background: rgba(11, 23, 34, 0.96);
  border: 1px solid rgba(82, 200, 242, 0.45);
  border-top: 2px solid var(--ui-gold, #e6c268);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.52);
}
.cm-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(148, 198, 224, 0.18);
}
.cm-modal-title { font-size: 16px; font-weight: 800; color: #f4fbff; }
.cm-modal-sub { font-size: 11.5px; color: var(--ui-muted, #8bb2c6); margin-top: 2px; }
.cm-mvp-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 7px;
}
.cm-mvp-card {
  padding: 8px 10px;
  border-radius: 3px;
  background: rgba(16, 33, 48, 0.85);
  border: 1px solid rgba(148, 198, 224, 0.18);
  border-left: 3px solid var(--ui-gold, #e6c268);
}
.cm-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.cm-table th, .cm-table td {
  padding: 6px 8px;
  border-bottom: 1px solid rgba(148, 198, 224, 0.14);
  text-align: left;
}
.cm-table th { color: var(--ui-muted, #8bb2c6); font-size: 11px; font-weight: 700; }
.cm-table tr.me { background: rgba(82, 200, 242, 0.12); }

.cm-legend-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  font-size: 11px;
  color: var(--ui-muted, #8bb2c6);
}
.cm-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.cm-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

.cm-inmatch-chat {
  position: absolute;
  left: 12px;
  bottom: 92px;
  width: 300px;
  max-width: 72vw;
  pointer-events: auto;
}
.cm-inmatch-chat[hidden] { display: none !important; }

/* Tab 非阻塞战绩速览条 */
.cm-tab-overlay {
  position: absolute;
  top: 96px;
  left: 50%;
  transform: translateX(-50%);
  width: 480px;
  max-width: 92vw;
  padding: 12px 14px;
  border-radius: 4px;
  background: rgba(10, 22, 33, 0.92);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(82, 200, 242, 0.42);
  border-top: 2px solid var(--ui-gold, #e6c268);
  pointer-events: none;
  z-index: 35;
}
.cm-tab-overlay[hidden] { display: none !important; }

/* ====== 移动端横屏触控层 ====== */
.cm-touch-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.cm-touch-layer[hidden] { display: none !important; }
.cm-joy-zone {
  position: absolute;
  left: 18px;
  bottom: 18px;
  width: 118px;
  height: 118px;
  border-radius: 50%;
  background: rgba(11, 24, 36, 0.48);
  border: 1.5px solid rgba(82, 200, 242, 0.52);
  pointer-events: auto;
  touch-action: none;
}
.cm-joy-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border-radius: 50%;
  background: rgba(226, 244, 255, 0.78);
}
.cm-look-zone {
  position: absolute;
  right: 0;
  top: 64px;
  bottom: 0;
  width: 54%;
  pointer-events: auto;
  touch-action: none;
}
.cm-touch-btns {
  position: absolute;
  right: 14px;
  bottom: 16px;
  display: grid;
  grid-template-columns: repeat(3, 56px);
  gap: 7px;
  pointer-events: auto;
}
.cm-tbtn {
  width: 56px;
  height: 56px;
  border-radius: 4px;
  border: 1px solid rgba(148, 198, 224, 0.42);
  background: rgba(11, 24, 36, 0.78);
  color: #eef7fd;
  font-size: 11px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  line-height: 1.15;
  touch-action: none;
}
.cm-tbtn.main { background: var(--ui-gold, #e6c268); color: #0b1824; border-color: #f4d88c; }
.cm-tbtn.drink { background: var(--ui-on, rgba(25, 110, 148, 0.86)); color: #ffffff; border-color: var(--ui-accent, #52c8f2); }

@media (max-width: 780px) {
  .cm-panel { width: 320px; }
  .cm-panel.room-panel { width: 340px; }
  .cm-radar-box { width: 112px; height: 112px; }
  .cm-bottom-dock { bottom: 8px; transform: translateX(-50%) scale(0.86); transform-origin: bottom center; }
}
`;
  document.head.appendChild(st);
}

export class ShooterUI {
  constructor(handlers = {}) {
    ensureStyles();
    this.h = handlers;

    this.selectedMode = 'classic';
    this.selectedSize = 6;
    this.selectedDiff = 'veteran';
    this.selectedPreferTeam = 'random';
    this.activeLobbyTab = 'play'; // 'play' | 'rooms' | 'drinks' | 'chat'
    this.panelCollapsed = false;

    this.connected = false;
    this.playerName = '北航同学';
    this.mySid = 0;
    this.myUid = 0;
    this.rooms = [];
    this.currentRoom = null;
    this.lobbyChat = [];
    this.roomChat = [];

    this.pauseOpen = false;
    this.bigMapOpen = false;
    this.scoreboardOpen = false;
    this.scoreboardInteractive = false;
    this.chatInputOpen = false;
    this.lockPromptDismissed = false;
    this._endModalShown = false;
    this._toastTimer = 0;
    this._toastText = '';
    this._toastUntil = 0;
    this._lastMatchRef = null;
    this._lastWorldRef = null;
    this._pendingJoinRoomId = '';
    this._lastFeedHtml = '';
    this._lastSkillsHtml = '';

    this._buildDOM();
  }

  isMobileTouchActive() {
    return isMobileTouchUI();
  }

  _buildDOM() {
    const old = document.getElementById('buaa-catmouse-root');
    if (old) old.remove();

    const root = document.createElement('div');
    root.id = 'buaa-catmouse-root';
    root.hidden = true;
    root.innerHTML = `
      <!-- 1. 3D 鸟瞰大厅 -->
      <div class="cm-shell" id="cm-lobby" hidden>
        <div class="cm-stage">
          <div class="cm-stage-topleft">
            <button class="map-back-btn" type="button" id="cm-exit-campus">‹ 返回</button>
          </div>
          <button class="cm-edge-toggle" type="button" id="cm-edge-toggle" title="收起 / 展开面板" aria-label="收起 / 展开面板">
            <svg viewBox="0 0 9 14" fill="none" aria-hidden="true">
              <path d="M2 2L7 7L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
          <div class="cm-stage-foot">
            <strong>猫鼠校园</strong>
            <span>WASD 移动 · V 切视角 · F 刷卡/营救 · E 饮用 · Q 技能 · M 地图</span>
          </div>
        </div>
        <aside class="cm-panel" id="cm-lobby-panel">
          <div class="cm-panel-head">
            <div class="cm-title-block">
              <div class="cm-brand-title">猫鼠校园</div>
            </div>
            <span class="cm-net-tag" id="cm-conn-pill"><span class="cm-net-dot"></span><span id="cm-conn-txt">连接中</span></span>
          </div>
          <div class="cm-tabs">
            <button class="cm-tab active" data-tab="play" type="button">开始</button>
            <button class="cm-tab" data-tab="rooms" type="button" id="cm-tab-rooms">房间 (0)</button>
            <button class="cm-tab" data-tab="drinks" type="button">饮料</button>
            <button class="cm-tab" data-tab="chat" type="button">聊天</button>
          </div>
          <div class="cm-body" id="cm-lobby-body"></div>
        </aside>
      </div>

      <!-- 2. 联机等待室 -->
      <div class="cm-shell" id="cm-room" hidden>
        <div class="cm-stage">
          <div class="cm-stage-topleft">
            <button class="map-back-btn" type="button" id="cm-room-back">‹ 离开房间</button>
          </div>
        </div>
        <aside class="cm-panel room-panel">
          <div class="cm-panel-head">
            <div class="cm-title-block">
              <div class="cm-brand-title" id="cm-room-title">房间</div>
              <div class="cm-brand-sub" id="cm-room-sub">泡泡营救 · 6 人</div>
            </div>
            <button class="cm-btn danger sm" type="button" id="cm-room-leave">离开</button>
          </div>
          <div class="cm-body" id="cm-room-body"></div>
        </aside>
      </div>

      <!-- 3. 局内扁平 HUD -->
      <div class="cm-hud" id="cm-hud" hidden>
        <div class="cm-heartbeat" id="cm-heartbeat"></div>

        <div class="cm-radar-wrap" id="cm-radar-wrap" title="地图 [M]">
          <div class="cm-radar-box">
            <canvas id="cm-radar-cv" width="148" height="148"></canvas>
            <span class="cm-radar-badge">M</span>
          </div>
          <div class="cm-callout" id="cm-callout">南区</div>
        </div>

        <div class="cm-top-center">
          <div class="cm-scoreboard-bar">
            <span class="cm-team-cnt cat" id="cm-cnt-cat">猫 2</span>
            <div class="cm-clock-box">
              <span class="cm-timer-big" id="cm-timer">3:00</span>
              <span class="cm-phase-sub" id="cm-phase-tag">躲藏</span>
            </div>
            <span class="cm-team-cnt mouse" id="cm-cnt-mouse">鼠 4</span>
            <span class="cm-team-cnt bub" id="cm-cnt-bub" hidden>泡 0</span>
          </div>
          <div class="cm-notice-strip" id="cm-notice-strip" hidden></div>
        </div>

        <div class="cm-top-right">
          <div class="cm-tr-row">
            <button class="cm-tr-btn view" type="button" id="cm-view-btn">第三人称 [V]</button>
            <button class="cm-tr-btn" type="button" id="cm-btn-map">地图 [M]</button>
            <button class="cm-tr-btn" type="button" id="cm-btn-pause">菜单 [ESC]</button>
          </div>
          <div class="cm-vending-mini" id="cm-vending-mini"></div>
          <div class="cm-feed" id="cm-feed"></div>
        </div>

        <div class="cm-center-dot"></div>

        <div class="cm-banner" id="cm-banner" hidden>
          <div class="cm-banner-t" id="cm-banner-t"></div>
          <div class="cm-banner-s" id="cm-banner-s"></div>
        </div>

        <div class="cm-sonar-ind" id="cm-sonar-ind" hidden></div>

        <div class="cm-interact-box" id="cm-interact-box" hidden>
          <div id="cm-interact-text"></div>
          <div class="cm-prog-track" id="cm-interact-prog-wrap" hidden><div class="cm-prog-fill" id="cm-interact-prog"></div></div>
        </div>

        <div class="cm-bottom-dock">
          <div class="cm-buff-bar" id="cm-buff-bar" hidden>
            <span id="cm-buff-text"></span>
            <div class="cm-buff-track"><div class="cm-buff-fill" id="cm-buff-fill"></div></div>
          </div>
          <div class="cm-dock-row">
            <div class="cm-role-card" id="cm-role-card">
              <div class="cm-role-main" id="cm-role-main">鼠方</div>
              <div class="cm-role-sub" id="cm-role-sub">刷卡就绪</div>
            </div>
            <div class="cm-drink-slot" id="cm-drink-slot" title="按 E 或右键饮用">
              <div class="cm-drink-top">
                <div class="cm-drink-name" id="cm-drink-name">无饮料</div>
                <span class="cm-kbd" id="cm-drink-kbd" hidden>E</span>
              </div>
              <div class="cm-drink-sub" id="cm-drink-sub">靠近饮料机按 F</div>
            </div>
            <div class="cm-skill-bar" id="cm-skill-bar"></div>
          </div>
        </div>

        <!-- 局内聊天框 -->
        <div class="cm-inmatch-chat" id="cm-inmatch-chat" hidden>
          <div class="cm-chat-box" id="cm-inmatch-chat-log" style="max-height:140px;margin-bottom:5px;"></div>
          <form class="cm-chat-form" id="cm-inmatch-chat-form">
            <input class="cm-input" id="cm-inmatch-chat-inp" maxlength="80" placeholder="回车发送..." />
          </form>
        </div>

        <!-- 移动端横屏触控层 -->
        <div class="cm-touch-layer" id="cm-touch-layer" hidden>
          <div class="cm-joy-zone" id="cm-joy-zone"><div class="cm-joy-knob" id="cm-joy-knob"></div></div>
          <div class="cm-look-zone" id="cm-look-zone"></div>
          <div class="cm-touch-btns">
            <button class="cm-tbtn" type="button" data-tact="toggleView">视角</button>
            <button class="cm-tbtn" type="button" data-tact="skillQ" id="cm-tbtn-q">技能</button>
            <button class="cm-tbtn" type="button" data-tact="jump">跳</button>
            <button class="cm-tbtn" type="button" data-tact="crouch" id="cm-tbtn-crouch">蹲</button>
            <button class="cm-tbtn drink" type="button" data-tact="drink">饮用</button>
            <button class="cm-tbtn main" type="button" data-tact="primary" id="cm-tbtn-main">交互</button>
          </div>
        </div>
      </div>

      <!-- 大厅轻提示 -->
      <div class="cm-toast" id="cm-toast" hidden></div>

      <!-- Tab 非阻塞战绩条 -->
      <div class="cm-tab-overlay" id="cm-tab-overlay" hidden></div>

      <!-- 大地图模态框 -->
      <div class="cm-modal-mask" id="cm-bigmap-modal" hidden>
        <div class="cm-modal" style="width:580px;align-items:center;">
          <div class="cm-modal-head" style="width:100%;">
            <span class="cm-modal-title">南区地图</span>
            <button class="cm-btn ghost sm" type="button" id="cm-bigmap-close">关闭 [M]</button>
          </div>
          <canvas id="cm-bigmap-cv" width="540" height="540" style="width:100%;max-width:500px;aspect-ratio:1/1;border-radius:3px;border:1px solid rgba(82,200,242,0.42);background:#0a1622;"></canvas>
          <div class="cm-legend-row">
            <span class="cm-legend-item"><span class="cm-dot" style="background:#52d69a;"></span>可刷卡</span>
            <span class="cm-legend-item"><span class="cm-dot" style="background:#7d92a5;"></span>补货中</span>
            <span class="cm-legend-item"><span class="cm-dot" style="background:#e6c268;"></span>空投</span>
          </div>
        </div>
      </div>

      <!-- 暂停 / 结算模态框 -->
      <div class="cm-modal-mask" id="cm-pause-modal" hidden>
        <div class="cm-modal" id="cm-pause-content"></div>
      </div>

      <!-- 密码房弹窗 -->
      <div class="cm-modal-mask" id="cm-pwd-modal" hidden>
        <div class="cm-modal" style="width:340px;">
          <div class="cm-modal-head">
            <span class="cm-modal-title">输入房间密码</span>
          </div>
          <input class="cm-input" id="cm-pwd-inp" type="password" maxlength="16" placeholder="房间密码" />
          <div id="cm-pwd-err" style="font-size:11.5px;color:#ff8a9b;min-height:14px;"></div>
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button class="cm-btn ghost" type="button" id="cm-pwd-cancel">取消</button>
            <button class="cm-btn primary" type="button" id="cm-pwd-ok" style="padding:6px 14px;font-size:12px;">加入</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(root);
    this.root = root;
    this._bindStaticUI();
    this._renderLobbyBody();
  }

  _bindStaticUI() {
    const q = (id) => this.root.querySelector(id);
    q('#cm-exit-campus').onclick = () => this.h.onExitCampus?.();
    q('#cm-room-leave').onclick = () => this.h.onLeaveRoom?.();
    q('#cm-room-back').onclick = () => this.h.onLeaveRoom?.();
    q('#cm-view-btn').onclick = () => this.h.onToggleView?.();
    q('#cm-drink-slot').onclick = () => this.h.onTouchAction?.('drink');
    q('#cm-radar-wrap').onclick = () => this.setBigMapOpen(!this.bigMapOpen);
    q('#cm-btn-map').onclick = () => this.setBigMapOpen(!this.bigMapOpen);
    q('#cm-btn-pause').onclick = () => this.setPauseOpen(!this.pauseOpen, this._lastMatchRef?.state?.phase === 'ended', this._lastMatchRef);
    q('#cm-edge-toggle').onclick = () => {
      this.panelCollapsed = !this.panelCollapsed;
      q('#cm-lobby').classList.toggle('panel-collapsed', this.panelCollapsed);
      q('#cm-edge-toggle').classList.toggle('collapsed', this.panelCollapsed);
    };
    q('#cm-bigmap-close').onclick = () => {
      this.setBigMapOpen(false);
      this.h.onResume?.();
    };
    q('#cm-pwd-cancel').onclick = () => this.closePasswordModal();
    q('#cm-pwd-ok').onclick = () => {
      const pwd = q('#cm-pwd-inp').value.trim();
      if (this._pendingJoinRoomId) this.h.onJoinRoom?.(this._pendingJoinRoomId, pwd);
    };
    q('#cm-pwd-inp').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        q('#cm-pwd-ok').click();
      }
    });

    this.root.querySelectorAll('.cm-tab').forEach((btn) => {
      btn.onclick = () => {
        this.activeLobbyTab = btn.dataset.tab || 'play';
        this.root.querySelectorAll('.cm-tab').forEach((b) => b.classList.toggle('active', b === btn));
        if (this.activeLobbyTab === 'rooms') this.h.onRefreshRooms?.();
        this._renderLobbyBody();
      };
    });

    q('#cm-inmatch-chat-form').onsubmit = (e) => {
      e.preventDefault();
      const inp = q('#cm-inmatch-chat-inp');
      const txt = inp.value.trim();
      inp.value = '';
      if (txt) this.h.onSendChat?.(txt, 'all');
      this.setChatInputOpen(false);
      this.h.onResume?.();
    };

    this._bindTouchControls();
  }

  _bindTouchControls() {
    const joy = this.root.querySelector('#cm-joy-zone');
    const knob = this.root.querySelector('#cm-joy-knob');
    const look = this.root.querySelector('#cm-look-zone');
    let joyPid = null;
    const updateJoy = (cx, cy) => {
      const r = joy.getBoundingClientRect();
      const dx = cx - (r.left + r.width * 0.5);
      const dy = cy - (r.top + r.height * 0.5);
      const maxR = r.width * 0.42;
      const d = Math.hypot(dx, dy);
      const scale = d > maxR ? maxR / d : 1;
      const nx = (dx * scale) / maxR;
      const ny = (dy * scale) / maxR;
      knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
      this.h.onTouchMove?.(nx, ny);
    };
    joy.addEventListener('pointerdown', (e) => {
      joyPid = e.pointerId;
      joy.setPointerCapture?.(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyPid) updateJoy(e.clientX, e.clientY); });
    const resetJoy = (e) => {
      if (e.pointerId !== joyPid) return;
      joyPid = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.h.onTouchMove?.(0, 0);
    };
    joy.addEventListener('pointerup', resetJoy);
    joy.addEventListener('pointercancel', resetJoy);

    let lookPid = null, lx = 0, ly = 0;
    look.addEventListener('pointerdown', (e) => {
      lookPid = e.pointerId;
      lx = e.clientX;
      ly = e.clientY;
      look.setPointerCapture?.(e.pointerId);
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookPid) return;
      this.h.onTouchLook?.(e.clientX - lx, e.clientY - ly);
      lx = e.clientX;
      ly = e.clientY;
    });
    const endLook = (e) => { if (e.pointerId === lookPid) lookPid = null; };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);

    this.root.querySelectorAll('.cm-tbtn').forEach((btn) => {
      const act = btn.dataset.tact;
      if (act === 'primary') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.h.onTouchPrimary?.(true);
          this.h.onTouchInteract?.(true);
        });
        const up = () => {
          this.h.onTouchPrimary?.(false);
          this.h.onTouchInteract?.(false);
        };
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
      } else {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.h.onTouchAction?.(act);
        });
      }
    });
  }

  _renderLobbyBody() {
    const body = this.root.querySelector('#cm-lobby-body');
    if (!body) return;

    if (this.activeLobbyTab === 'play') {
      const modeCards = MODE_LIST.map((mid) => {
        const m = CATMOUSE_MODES[mid];
        return `<button class="cm-mode-card ${this.selectedMode === mid ? 'active' : ''}" data-mode="${mid}" type="button">
          <div class="cm-mode-name">${escHtml(m.shortName)}</div>
          <div class="cm-mode-sub">${escHtml(m.desc)}</div>
        </button>`;
      }).join('');

      const sizeBtns = MATCH_SIZES.map((s) => {
        const sub = this.selectedMode === 'classic' ? s.classicTag : s.infectionTag;
        return `<button class="cm-seg-btn ${this.selectedSize === s.id ? 'active' : ''}" data-size="${s.id}" type="button">${escHtml(s.label)}<small>${escHtml(sub)}</small></button>`;
      }).join('');

      const teamOpts = [
        { id: 'random', label: '随机' },
        { id: 'cat', label: '猫方' },
        { id: 'mouse', label: '鼠方' },
      ].map((o) => `<button class="cm-seg-btn ${this.selectedPreferTeam === o.id ? 'active' : ''}" data-team="${o.id}" type="button">${o.label}</button>`).join('');

      const diffBtns = ['recruit', 'veteran', 'radiant'].map((did) => {
        const d = AI_DIFFICULTIES[did];
        return `<button class="cm-seg-btn ${this.selectedDiff === did ? 'active' : ''}" data-diff="${did}" type="button">${escHtml(d.label)}</button>`;
      }).join('');

      const joinablePublic = (this.rooms || []).filter((r) => {
        if (r.hasPassword || r.humanCount >= r.maxHumans || r.humanCount <= 0) return false;
        if (r.status === 'playing' && (r.phase === 'ended' || (r.phase === 'finale' && Number(r.phaseTimer || 0) <= 25))) return false;
        return true;
      });
      const sameModeHumans = joinablePublic
        .filter((r) => r.mode === this.selectedMode)
        .reduce((s, r) => s + (r.humanCount || 0), 0);
      const otherModeHumans = joinablePublic
        .filter((r) => r.mode !== this.selectedMode)
        .reduce((s, r) => s + (r.humanCount || 0), 0);

      const quickBtnLabel = sameModeHumans > 0
        ? `加入对局 · ${sameModeHumans} 人在线`
        : (otherModeHumans > 0 ? `开始游戏 · 另模式 ${otherModeHumans} 人` : '开始游戏');

      body.innerHTML = `
        <div>
          <div class="cm-sec-head"><span>模式</span></div>
          <div class="cm-seg-grid">${modeCards}</div>
        </div>
        <div>
          <div class="cm-sec-head"><span>人数</span></div>
          <div class="cm-seg-row">${sizeBtns}</div>
        </div>
        <div>
          <div class="cm-sec-head"><span>阵营</span></div>
          <div class="cm-seg-row">${teamOpts}</div>
        </div>
        <div>
          <div class="cm-sec-head"><span>AI 难度</span></div>
          <div class="cm-seg-row">${diffBtns}</div>
        </div>
        <button class="cm-btn primary" id="cm-quick-start" style="width:100%;" type="button">${escHtml(quickBtnLabel)}</button>
        <div class="cm-divider">
          <div class="cm-sec-head" style="margin-bottom:0;"><span>好友房</span></div>
          <div style="display:flex;gap:6px;">
            <input class="cm-input" id="cm-create-title" maxlength="20" placeholder="房间名" />
            <input class="cm-input" id="cm-create-pwd" maxlength="12" placeholder="密码（可选）" style="width:106px;" />
          </div>
          <button class="cm-btn accent" id="cm-create-room" type="button">创建房间</button>
        </div>
      `;

      body.querySelectorAll('[data-mode]').forEach((b) => {
        b.onclick = () => { this.selectedMode = b.dataset.mode; this._renderLobbyBody(); };
      });
      body.querySelectorAll('[data-size]').forEach((b) => {
        b.onclick = () => { this.selectedSize = Number(b.dataset.size) >= 10 ? 10 : 6; this._renderLobbyBody(); };
      });
      body.querySelectorAll('[data-team]').forEach((b) => {
        b.onclick = () => { this.selectedPreferTeam = b.dataset.team; this._renderLobbyBody(); };
      });
      body.querySelectorAll('[data-diff]').forEach((b) => {
        b.onclick = () => { this.selectedDiff = b.dataset.diff; this._renderLobbyBody(); };
      });
      body.querySelector('#cm-quick-start').onclick = () => {
        this.h.onStartMatch?.({
          mapId: 'dorms_core',
          mode: this.selectedMode,
          matchSize: this.selectedSize,
          difficulty: this.selectedDiff,
          preferTeam: this.selectedPreferTeam,
        });
      };
      body.querySelector('#cm-create-room').onclick = () => {
        const title = body.querySelector('#cm-create-title')?.value?.trim() || '';
        const password = body.querySelector('#cm-create-pwd')?.value?.trim() || '';
        this.h.onCreateRoom?.({
          title,
          password,
          mode: this.selectedMode,
          matchSize: this.selectedSize,
          difficulty: this.selectedDiff,
          preferTeam: this.selectedPreferTeam === 'random' ? 'mouse' : this.selectedPreferTeam,
        });
      };
      return;
    }

    if (this.activeLobbyTab === 'rooms') {
      const listHtml = this.rooms.length
        ? this.rooms.map((r) => `
          <div class="cm-room-card ${r.status === 'playing' ? 'playing' : ''}">
            <div style="min-width:0;">
              <div style="font-size:12.5px;font-weight:800;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <span>${escHtml(r.title)}</span>
                <span class="cm-tag">#${escHtml(r.id)}</span>
                ${r.hasPassword ? '<span class="cm-tag gold">密码</span>' : ''}
              </div>
              <div style="font-size:11px;color:#8bb2c6;margin-top:3px;">
                ${r.mode === 'infection' ? '变猫狂欢' : '泡泡营救'} · ${r.humanCount}/${r.maxHumans} · ${r.status === 'playing' ? '进行中' : '等待中'}
              </div>
            </div>
            <button class="cm-btn accent sm" data-join="${escHtml(r.id)}" data-pwd="${r.hasPassword ? '1' : '0'}" type="button">加入</button>
          </div>
        `).join('')
        : `<div style="text-align:center;padding:28px 12px;color:#7ca4ba;font-size:12px;">暂无房间</div>`;

      body.innerHTML = `
        <div class="cm-sec-head" style="margin-bottom:0;">
          <span>在线房间</span>
          <button class="cm-btn ghost sm" id="cm-refresh-rooms" type="button">刷新</button>
        </div>
        ${listHtml}
      `;
      body.querySelector('#cm-refresh-rooms').onclick = () => this.h.onRefreshRooms?.();
      body.querySelectorAll('[data-join]').forEach((b) => {
        b.onclick = () => {
          const rid = b.dataset.join;
          if (b.dataset.pwd === '1') this._openPasswordModal(rid);
          else this.h.onJoinRoom?.(rid, '');
        };
      });
      return;
    }

    if (this.activeLobbyTab === 'drinks') {
      const rows = ALL_DRINK_IDS.map((id) => {
        const d = DRINK_CATALOG[id];
        const isDrop = d.tier === 'airdrop';
        return `
          <div class="cm-drink-row" style="border-left-color:${d.colorHex};">
            <div class="cm-drink-row-top">
              <span>${escHtml(d.shortName)}</span>
              <span class="cm-drink-row-meta ${isDrop ? 'airdrop' : ''}">${isDrop ? `空投 · ${d.durationSec}s` : `${d.durationSec}s`}</span>
            </div>
            <div class="cm-drink-row-desc">${escHtml(d.summary || d.mouseDesc)}</div>
          </div>
        `;
      }).join('');
      body.innerHTML = `
        <div class="cm-rule-line">F 刷饮料机 · E 饮用 · 每 35s 空投</div>
        <div class="cm-drink-list">${rows}</div>
      `;
      return;
    }

    // 聊天
    const rows = this.lobbyChat.map((m) => `
      <div class="cm-chat-row"><strong style="color:#e6c268;">${escHtml(m.fromName)}：</strong>${escHtml(m.text)}</div>
    `).join('') || `<div style="color:#7097ad;">暂无消息</div>`;
    body.innerHTML = `
      <div class="cm-chat-box" id="cm-lobby-chat-box">${rows}</div>
      <form class="cm-chat-form" id="cm-lobby-chat-form">
        <input class="cm-input" id="cm-lobby-chat-inp" maxlength="100" placeholder="说点什么..." />
        <button class="cm-btn accent sm" type="submit">发送</button>
      </form>
    `;
    const box = body.querySelector('#cm-lobby-chat-box');
    if (box) box.scrollTop = box.scrollHeight;
    body.querySelector('#cm-lobby-chat-form').onsubmit = (e) => {
      e.preventDefault();
      const inp = body.querySelector('#cm-lobby-chat-inp');
      const txt = inp.value.trim();
      inp.value = '';
      if (txt) this.h.onSendLobbyChat?.(txt);
    };
  }

  // ==================== 联机等待室 ====================

  renderRoomView() {
    const r = this.currentRoom;
    if (!r) return;
    const isHost = r.hostSid === this.mySid;
    this.root.querySelector('#cm-room-title').textContent = `${r.title} #${r.id}`;
    this.root.querySelector('#cm-room-sub').textContent =
      `${r.mode === 'infection' ? '变猫狂欢' : '泡泡营救'} · ${r.humanCount}/${r.maxHumans}${isHost && r.password ? ` · 密码 ${r.password}` : ''}`;

    const cats = (r.slots || []).filter((s) => s.team === 'cat');
    const mice = (r.slots || []).filter((s) => s.team === 'mouse');

    const renderSlot = (s) => {
      const isMe = s.isHuman && s.sid === this.mySid;
      const canAdd = s.isHuman && !isMe && s.uid > 0 && !this.h.getFriendStatus?.(s.uid);
      const roleTag = s.sid === r.hostSid
        ? '<span class="cm-tag gold">房主</span>'
        : (s.isHuman ? (isMe ? '<span class="cm-tag">我</span>' : '') : '<span style="font-size:10px;color:#7ca4ba;">AI</span>');
      return `<div class="cm-slot-item ${isMe ? 'me' : ''} ${s.isHuman ? '' : 'ai'}">
        <span class="cm-slot-name">${escHtml(s.name)}</span>
        <span style="flex:none;display:inline-flex;align-items:center;gap:4px;">${roleTag}${canAdd ? `<button class="cm-btn ghost sm" style="padding:1px 6px;font-size:10px;" data-addf="${s.uid}" data-addn="${escHtml(s.name)}" type="button">加好友</button>` : ''}</span>
      </div>`;
    };

    const chatRows = this.roomChat.map((m) => (
      m.kind === 'sys'
        ? `<div class="cm-chat-row sys">${escHtml(m.text)}</div>`
        : `<div class="cm-chat-row"><strong>${escHtml(m.fromName)}：</strong>${escHtml(m.text)}</div>`
    )).join('');

    const body = this.root.querySelector('#cm-room-body');
    body.innerHTML = `
      <div class="cm-teams-grid">
        <div class="cm-team-box cat">
          <div class="cm-team-hd cat"><span>猫方</span><span>${cats.length}</span></div>
          ${cats.map(renderSlot).join('')}
        </div>
        <div class="cm-team-box mouse">
          <div class="cm-team-hd mouse"><span>鼠方</span><span>${mice.length}</span></div>
          ${mice.map(renderSlot).join('')}
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="cm-btn ghost" id="cm-room-swap" style="flex:1;" type="button">换边</button>
        ${isHost
          ? `<button class="cm-btn primary" id="cm-room-start" style="flex:1.5;padding:7px 12px;font-size:12.5px;" type="button">开始对局</button>`
          : `<div class="cm-btn ghost" style="flex:1.5;cursor:default;opacity:0.7;">等待房主开始</div>`}
      </div>
      <div class="cm-chat-box" id="cm-room-chat-box" style="min-height:110px;max-height:180px;">${chatRows}</div>
      <form class="cm-chat-form" id="cm-room-chat-form">
        <input class="cm-input" id="cm-room-chat-inp" maxlength="80" placeholder="房间聊天..." />
        <button class="cm-btn accent sm" type="submit">发送</button>
      </form>
    `;

    body.querySelector('#cm-room-swap').onclick = () => this.h.onSwitchTeam?.();
    const startBtn = body.querySelector('#cm-room-start');
    if (startBtn) startBtn.onclick = () => this.h.onRoomStartMatch?.();
    body.querySelectorAll('[data-addf]').forEach((b) => {
      b.onclick = () => this.h.onAddFriend?.(Number(b.dataset.addf), b.dataset.addn);
    });
    const box = body.querySelector('#cm-room-chat-box');
    if (box) box.scrollTop = box.scrollHeight;
    body.querySelector('#cm-room-chat-form').onsubmit = (e) => {
      e.preventDefault();
      const inp = body.querySelector('#cm-room-chat-inp');
      const txt = inp.value.trim();
      inp.value = '';
      if (txt) this.h.onSendChat?.(txt, 'all');
    };
  }

  // ==================== 视图切换与状态更新 ====================

  showLobby() {
    this.root.hidden = false;
    this.root.classList.remove('in-match');
    this.pauseOpen = false;
    this.bigMapOpen = false;
    this.scoreboardOpen = false;
    this.chatInputOpen = false;
    this._endModalShown = false;
    this.root.querySelector('#cm-lobby').hidden = false;
    this.root.querySelector('#cm-room').hidden = true;
    this.root.querySelector('#cm-hud').hidden = true;
    this.root.querySelector('#cm-pause-modal').hidden = true;
    this.root.querySelector('#cm-bigmap-modal').hidden = true;
    this.root.querySelector('#cm-tab-overlay').hidden = true;
    this._renderLobbyBody();
  }

  showRoomView(room, mySid, myUid) {
    this.root.hidden = false;
    this.root.classList.remove('in-match');
    this.currentRoom = room;
    this.mySid = mySid || this.mySid;
    this.myUid = myUid || this.myUid;
    this.root.querySelector('#cm-lobby').hidden = true;
    this.root.querySelector('#cm-room').hidden = false;
    this.root.querySelector('#cm-hud').hidden = true;
    this.root.querySelector('#cm-pause-modal').hidden = true;
    this.renderRoomView();
  }

  showMatchHUD(match, fpsCtrl) {
    this.root.hidden = false;
    this.root.classList.add('in-match');
    this._lastMatchRef = match;
    this._endModalShown = false;
    this.pauseOpen = false;
    this.bigMapOpen = false;
    this.scoreboardOpen = false;
    this.chatInputOpen = false;
    this.root.querySelector('#cm-lobby').hidden = true;
    this.root.querySelector('#cm-room').hidden = true;
    this.root.querySelector('#cm-hud').hidden = false;
    this.root.querySelector('#cm-pause-modal').hidden = true;
    this.root.querySelector('#cm-bigmap-modal').hidden = true;
    this.root.querySelector('#cm-tab-overlay').hidden = true;
    this.root.querySelector('#cm-touch-layer').hidden = !this.isMobileTouchActive();
    if (fpsCtrl) this.updateHUD(0.016, match, fpsCtrl, match.world);
  }

  hideAll() {
    this.root.hidden = true;
    this.root.classList.remove('in-match');
    this.pauseOpen = false;
    this.bigMapOpen = false;
    this.scoreboardOpen = false;
    this.chatInputOpen = false;
  }

  setNetConnection(connected, name, uid) {
    this.connected = !!connected;
    if (name) this.playerName = name;
    if (uid) this.myUid = uid;
    const pill = this.root.querySelector('#cm-conn-pill');
    const txt = this.root.querySelector('#cm-conn-txt');
    if (pill) pill.classList.toggle('online', this.connected);
    if (txt) txt.textContent = this.connected ? this.playerName : '离线';
  }

  setRoomsList(list) {
    this.rooms = Array.isArray(list) ? list : [];
    const tab = this.root.querySelector('#cm-tab-rooms');
    if (tab) tab.textContent = `房间 (${this.rooms.length})`;
    if ((this.activeLobbyTab === 'rooms' || this.activeLobbyTab === 'play') && !this.root.querySelector('#cm-lobby').hidden) {
      const ae = document.activeElement;
      const typingInPlay = this.activeLobbyTab === 'play' && ae && (ae.id === 'cm-create-title' || ae.id === 'cm-create-pwd');
      if (!typingInPlay) this._renderLobbyBody();
    }
  }

  setCurrentRoom(room, sid, uid) {
    this.currentRoom = room;
    if (sid) this.mySid = sid;
    if (uid) this.myUid = uid;
  }

  setLobbyChatHistory(list) {
    this.lobbyChat = Array.isArray(list) ? list.slice(-30) : [];
    if (this.activeLobbyTab === 'chat') this._renderLobbyBody();
  }

  appendLobbyChatMessage(msg) {
    this.lobbyChat.push(msg);
    if (this.lobbyChat.length > 40) this.lobbyChat.shift();
    if (this.activeLobbyTab === 'chat' && !this.root.querySelector('#cm-lobby').hidden) this._renderLobbyBody();
  }

  setChatHistory(list) {
    this.roomChat = Array.isArray(list) ? list.slice(-30) : [];
    this._renderInmatchChat();
  }

  appendChatMessage(msg) {
    this.roomChat.push(msg);
    if (this.roomChat.length > 40) this.roomChat.shift();
    if (!this.root.querySelector('#cm-room').hidden) this.renderRoomView();
    this._renderInmatchChat();
  }

  _renderInmatchChat() {
    const log = this.root.querySelector('#cm-inmatch-chat-log');
    if (!log) return;
    log.innerHTML = this.roomChat.slice(-16).map((m) => (
      m.kind === 'sys'
        ? `<div class="cm-chat-row sys">${escHtml(m.text)}</div>`
        : `<div class="cm-chat-row"><strong>${escHtml(m.fromName)}：</strong>${escHtml(m.text)}</div>`
    )).join('');
    log.scrollTop = log.scrollHeight;
  }

  showToast(msg, durMs = 2400) {
    const text = String(msg || '');
    this._toastText = text;
    this._toastUntil = performance.now() + durMs;
    const el = this.root.querySelector('#cm-toast');
    if (el) {
      el.textContent = text;
      el.hidden = !text;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { el.hidden = true; }, durMs);
    }
  }

  _openPasswordModal(roomId) {
    this._pendingJoinRoomId = roomId;
    this.root.querySelector('#cm-pwd-inp').value = '';
    this.root.querySelector('#cm-pwd-err').textContent = '';
    this.root.querySelector('#cm-pwd-modal').hidden = false;
    this.root.querySelector('#cm-pwd-inp').focus();
  }

  showRoomPasswordError(roomId, msg) {
    if (roomId) this._pendingJoinRoomId = roomId;
    this.root.querySelector('#cm-pwd-err').textContent = msg || '密码错误';
    this.root.querySelector('#cm-pwd-modal').hidden = false;
  }

  closePasswordModal() {
    this._pendingJoinRoomId = '';
    this.root.querySelector('#cm-pwd-modal').hidden = true;
  }

  setChatInputOpen(open) {
    this.chatInputOpen = !!open;
    const box = this.root.querySelector('#cm-inmatch-chat');
    if (box) box.hidden = !this.chatInputOpen;
    this.h.onModalToggle?.(this.pauseOpen || this.bigMapOpen || this.chatInputOpen || this.scoreboardInteractive);
    if (this.chatInputOpen) {
      this._renderInmatchChat();
      this.root.querySelector('#cm-inmatch-chat-inp')?.focus();
    }
  }

  setBigMapOpen(open) {
    this.bigMapOpen = !!open;
    this.root.querySelector('#cm-bigmap-modal').hidden = !this.bigMapOpen;
    this.h.onModalToggle?.(this.pauseOpen || this.bigMapOpen || this.chatInputOpen || this.scoreboardInteractive);
    if (this.bigMapOpen && this._lastMatchRef) {
      this._drawBigMap(this._lastMatchRef, this._lastWorldRef);
    }
  }

  setScoreboardOpen(open, match, interactive = false) {
    this.scoreboardOpen = !!open;
    this.scoreboardInteractive = !!open && !!interactive;
    const ov = this.root.querySelector('#cm-tab-overlay');
    if (!ov) return;
    if (!open) {
      ov.hidden = true;
      return;
    }
    const m = match || this._lastMatchRef;
    const actors = m ? m.getAllActors() : [];
    const rowsHtml = actors.map((a) => `
      <tr class="${a.isPlayer ? 'me' : ''}">
        <td><span style="color:${a.team === 'cat' ? '#f0b25c' : '#6be0ff'};font-weight:800;margin-right:5px;">${a.team === 'cat' ? '猫' : '鼠'}</span>${escHtml(a.name)}</td>
        <td>${a.state === 'free' ? '正常' : (a.state === 'bubbled' ? '泡泡中' : '出局')}</td>
        <td>${a.stats.captures}</td>
        <td>${a.stats.rescues}</td>
        <td>${a.stats.drinks}</td>
      </tr>
    `).join('');
    ov.innerHTML = `
      <div class="cm-modal-head" style="margin-bottom:6px;padding-bottom:6px;">
        <span style="font-size:13px;font-weight:800;">战况</span>
        <span style="font-size:11px;color:#8bb2c6;">Tab</span>
      </div>
      <table class="cm-table">
        <thead><tr><th>成员</th><th>状态</th><th>捕获</th><th>营救</th><th>饮用</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    ov.hidden = false;
  }

  setTouchCrouchState(on) {
    const b = this.root.querySelector('#cm-tbtn-crouch');
    if (b) b.style.borderColor = on ? '#e6c268' : 'rgba(148,198,224,0.42)';
  }

  setPauseOpen(open, isEnded = false, match = null) {
    this.pauseOpen = !!open;
    const mask = this.root.querySelector('#cm-pause-modal');
    const content = this.root.querySelector('#cm-pause-content');
    mask.hidden = !this.pauseOpen;
    this.h.onModalToggle?.(this.pauseOpen || this.bigMapOpen || this.chatInputOpen || this.scoreboardInteractive);
    if (!this.pauseOpen) return;

    const m = match || this._lastMatchRef;
    const actors = m ? m.getAllActors() : [];
    const awards = (isEnded && m?.state?.mvpAwards) ? m.state.mvpAwards : [];

    const title = isEnded
      ? (m?.state?.winnerTeam === 'cat' ? '猫方获胜' : '鼠方获胜')
      : '菜单';
    const sub = isEnded ? (m?.state?.winReason || '') : '';

    const awardsHtml = awards.length ? `
      <div>
        <div class="cm-sec-head"><span>本局最佳</span></div>
        <div class="cm-mvp-grid">
          ${awards.map((aw) => `
            <div class="cm-mvp-card" style="border-left-color:${aw.accent};">
              <div style="font-size:12px;font-weight:800;color:#e6c268;">${escHtml(aw.title)}</div>
              <div style="font-size:12.5px;font-weight:700;color:#f4fbff;margin-top:2px;">${escHtml(aw.name)}</div>
              <div style="font-size:11px;color:#8bb2c6;margin-top:1px;">${escHtml(aw.detail)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    const rowsHtml = actors.map((a) => `
      <tr class="${a.isPlayer ? 'me' : ''}">
        <td><span style="color:${a.team === 'cat' ? '#f0b25c' : '#6be0ff'};font-weight:800;margin-right:5px;">${a.team === 'cat' ? '猫' : '鼠'}</span>${escHtml(a.name)}</td>
        <td>${a.state === 'free' ? '正常' : (a.state === 'bubbled' ? '泡泡中' : '出局')}</td>
        <td>${a.stats.captures}</td>
        <td>${a.stats.rescues}</td>
        <td>${a.stats.drinks}</td>
      </tr>
    `).join('');

    content.innerHTML = `
      <div class="cm-modal-head">
        <div>
          <div class="cm-modal-title">${escHtml(title)}</div>
          ${sub ? `<div class="cm-modal-sub">${escHtml(sub)}</div>` : ''}
        </div>
      </div>
      ${awardsHtml}
      <div style="max-height:210px;overflow-y:auto;border:1px solid rgba(148,198,224,0.18);border-radius:3px;">
        <table class="cm-table">
          <thead><tr><th>成员</th><th>状态</th><th>捕获</th><th>营救</th><th>饮用</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
        ${!isEnded ? `<button class="cm-btn primary" id="cm-m-resume" type="button" style="padding:7px 16px;font-size:12.5px;">继续</button>` : ''}
        <button class="cm-btn ${isEnded ? 'primary' : 'accent'}" id="cm-m-replay" type="button" style="padding:7px 14px;font-size:12.5px;">再来一局</button>
        <button class="cm-btn ghost" id="cm-m-lobby" type="button">返回大厅</button>
        <button class="cm-btn ghost" id="cm-m-exit" type="button">返回校园</button>
      </div>
    `;

    const bRes = content.querySelector('#cm-m-resume');
    if (bRes) bRes.onclick = () => { this.setPauseOpen(false); this.h.onResume?.(); };
    content.querySelector('#cm-m-replay').onclick = () => {
      this.setPauseOpen(false);
      if (this.h.onReplayRoom) {
        this.h.onReplayRoom();
      } else {
        this.h.onStartMatch?.({
          mapId: 'dorms_core',
          mode: m?.mode || this.selectedMode,
          matchSize: m?.matchSize || this.selectedSize,
          difficulty: m?.difficulty || this.selectedDiff,
          preferTeam: m?.preferTeam || this.selectedPreferTeam,
        });
      }
    };
    content.querySelector('#cm-m-lobby').onclick = () => { this.setPauseOpen(false); this.h.onBackToLobby?.(); };
    content.querySelector('#cm-m-exit').onclick = () => { this.setPauseOpen(false); this.h.onExitCampus?.(); };
  }

  // ==================== 每帧 HUD 刷新 ====================

  updateHUD(dt, match, fpsCtrl, world) {
    this._lastMatchRef = match;
    this._lastWorldRef = world;
    if (!match || !match.running) return;

    const p = match.player;
    const st = match.state;
    const counts = match.getTeamCounts();

    if (st.phase === 'ended' && !this._endModalShown) {
      this._endModalShown = true;
      this.setPauseOpen(true, true, match);
    }

    // 1. 心跳边缘光晕
    const hb = this.root.querySelector('#cm-heartbeat');
    if (hb) {
      const pulse = match.heartbeatIntensity > 0.05
        ? match.heartbeatIntensity * (0.65 + 0.35 * Math.sin(performance.now() * 0.012))
        : 0;
      hb.style.opacity = pulse.toFixed(3);
    }

    // 2. 顶部阶段、倒计时与猫鼠人数
    this.root.querySelector('#cm-cnt-cat').textContent = `猫 ${counts.cats}`;
    this.root.querySelector('#cm-cnt-mouse').textContent = `鼠 ${counts.freeMice}`;
    const bubEl = this.root.querySelector('#cm-cnt-bub');
    bubEl.hidden = counts.bubbledMice <= 0;
    bubEl.textContent = `泡 ${counts.bubbledMice}`;

    const timerEl = this.root.querySelector('#cm-timer');
    timerEl.textContent = fmtClock(st.phaseTimer);
    timerEl.classList.toggle('finale', st.phase === 'finale');

    const phaseEl = this.root.querySelector('#cm-phase-tag');
    if (st.phase === 'hide') {
      phaseEl.textContent = '躲藏';
      phaseEl.className = 'cm-phase-sub hide';
    } else if (st.phase === 'finale') {
      phaseEl.textContent = '最后决胜';
      phaseEl.className = 'cm-phase-sub finale';
    } else if (st.phase === 'ended') {
      phaseEl.textContent = '已结束';
      phaseEl.className = 'cm-phase-sub';
    } else {
      phaseEl.textContent = st.mode === 'infection'
        ? (st.mouseKingActive ? '鼠王时刻' : '变猫狂欢')
        : '泡泡营救';
      phaseEl.className = 'cm-phase-sub';
    }

    // 3. 视角按钮 & 地名
    const vBtn = this.root.querySelector('#cm-view-btn');
    if (vBtn) {
      vBtn.textContent = fpsCtrl.viewMode === 'fps' ? '第一人称 [V]' : '第三人称 [V]';
    }
    this.root.querySelector('#cm-callout').textContent = match.getPlayerCalloutName();

    // 4. 顶部唯一提示条（Toast 优先，其次金光空投预告/待拾取；平时右上角极简倒计时）
    const noticeEl = this.root.querySelector('#cm-notice-strip');
    const vMini = this.root.querySelector('#cm-vending-mini');
    const nowMs = performance.now();
    if (this._toastText && nowMs < this._toastUntil) {
      noticeEl.hidden = false;
      noticeEl.className = 'cm-notice-strip is-toast';
      noticeEl.textContent = this._toastText;
    } else if (st.vendingPhase === 'countdown' && st.vendingTargetPos) {
      const dist = Math.round(Math.hypot(st.vendingTargetPos.x - p.position.x, st.vendingTargetPos.z - p.position.z));
      noticeEl.hidden = false;
      noticeEl.className = 'cm-notice-strip';
      noticeEl.textContent = `${st.vendingTargetName} ${Math.ceil(st.vendingDropTimer)}s 空投 · ${dist}m`;
    } else if (st.vendingLastStationId && world.getStationDrinkCount(st.vendingLastStationId) > 0 && st.vendingLastStationPos) {
      const dist = Math.round(Math.hypot(st.vendingLastStationPos.x - p.position.x, st.vendingLastStationPos.z - p.position.z));
      noticeEl.hidden = false;
      noticeEl.className = 'cm-notice-strip is-drop';
      noticeEl.textContent = `${st.vendingLastStationName} 空投特饮 · ${dist}m`;
    } else {
      noticeEl.hidden = true;
    }
    if (vMini) {
      vMini.textContent = (st.phase === 'live' || st.phase === 'finale') && st.vendingPhase === 'idle'
        ? `空投 ${Math.ceil(st.vendingDropTimer)}s`
        : '';
    }

    // 5. 无框描边播报流
    const feedHtml = match.eventFeed.map((f) => `<div class="cm-feed-item" style="color:${f.color};">${escHtml(f.text)}</div>`).join('');
    if (feedHtml !== this._lastFeedHtml) {
      this._lastFeedHtml = feedHtml;
      this.root.querySelector('#cm-feed').innerHTML = feedHtml;
    }

    // 6. 中央横幅
    const banEl = this.root.querySelector('#cm-banner');
    if (st.bannerTimer > 0 && st.roundBanner && st.phase !== 'ended') {
      banEl.hidden = false;
      this.root.querySelector('#cm-banner-t').textContent = st.roundBanner;
      this.root.querySelector('#cm-banner-s').textContent = st.roundBannerSub || '';
    } else {
      banEl.hidden = true;
    }

    // 7. 猫嗅探方向提示
    const sonarEl = this.root.querySelector('#cm-sonar-ind');
    if (p.team === 'cat' && p.sonarTimer > 0 && p.sonarTargetPos) {
      const dx = p.sonarTargetPos.x - p.position.x;
      const dz = p.sonarTargetPos.z - p.position.z;
      const dist = Math.round(Math.hypot(dx, dz));
      const targetYaw = Math.atan2(-dx, -dz);
      let rel = targetYaw - fpsCtrl.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const dirTxt = Math.abs(rel) < 0.45 ? '正前方' : (Math.abs(rel) > 2.6 ? '正后方' : (rel > 0 ? '左前方' : '右前方'));
      sonarEl.hidden = false;
      sonarEl.textContent = `嗅探 · ${dirTxt} ${dist}m`;
    } else {
      sonarEl.hidden = true;
    }

    // 8. 脚边交互提示
    const intBox = this.root.querySelector('#cm-interact-box');
    if (match.nearbyHint) {
      intBox.hidden = false;
      this.root.querySelector('#cm-interact-text').textContent = match.nearbyHint.label;
      const pWrap = this.root.querySelector('#cm-interact-prog-wrap');
      if (match.nearbyHint.kind === 'rescue') {
        pWrap.hidden = false;
        this.root.querySelector('#cm-interact-prog').style.width = `${Math.round((match.nearbyHint.progress || 0) * 100)}%`;
      } else {
        pWrap.hidden = true;
      }
    } else {
      intBox.hidden = true;
    }

    // 9. 当前生效属性 Buff 进度条
    const buffBar = this.root.querySelector('#cm-buff-bar');
    if (p.activeDrinkId && p.activeDrinkTimer > 0 && DRINK_CATALOG[p.activeDrinkId]) {
      const dk = DRINK_CATALOG[p.activeDrinkId];
      buffBar.hidden = false;
      buffBar.style.borderLeftColor = dk.colorHex;
      const extra = p.shieldActive ? ' · 护盾' : (p.disguiseProp ? ' · 伪装中' : '');
      this.root.querySelector('#cm-buff-text').textContent = `${dk.shortName}${extra} ${p.activeDrinkTimer.toFixed(1)}s`;
      const fill = this.root.querySelector('#cm-buff-fill');
      fill.style.background = dk.colorHex;
      fill.style.width = `${Math.max(0, Math.min(100, (p.activeDrinkTimer / Math.max(0.1, p.activeDrinkMax)) * 100))}%`;
    } else {
      buffBar.hidden = true;
    }

    // 10. 底部阵营卡 + 饮料槽 + 技能栏
    const roleCard = this.root.querySelector('#cm-role-card');
    roleCard.className = `cm-role-card ${p.team}`;
    this.root.querySelector('#cm-role-main').textContent = p.team === 'cat'
      ? (p.isAlphaCat ? '猫皇' : '猫方')
      : (st.mouseKingActive ? '鼠王' : '鼠方');
    this.root.querySelector('#cm-role-sub').textContent = p.personalVendingCd > 0.1
      ? `刷卡 ${Math.ceil(p.personalVendingCd)}s`
      : '刷卡就绪';

    const dSlot = this.root.querySelector('#cm-drink-slot');
    const dKbd = this.root.querySelector('#cm-drink-kbd');
    const pocketSpec = p.pocketDrink ? DRINK_CATALOG[p.pocketDrink] : null;
    dSlot.classList.toggle('has-drink', !!pocketSpec);
    if (pocketSpec) {
      dSlot.style.borderLeftColor = pocketSpec.colorHex;
      dKbd.hidden = false;
      this.root.querySelector('#cm-drink-name').textContent = pocketSpec.shortName;
      this.root.querySelector('#cm-drink-sub').textContent = p.team === 'cat' ? pocketSpec.catDesc : pocketSpec.mouseDesc;
    } else {
      dSlot.style.borderLeftColor = 'rgba(148,198,224,0.36)';
      dKbd.hidden = true;
      this.root.querySelector('#cm-drink-name').textContent = '无饮料';
      this.root.querySelector('#cm-drink-sub').textContent = '靠近饮料机按 F';
    }

    const skills = p.team === 'cat'
      ? [
          { k: '左键', n: p.missStunTimer > 0 ? '硬直' : '扑抓', cd: p.pounceCd },
          { k: 'Q', n: '嗅探', cd: p.skillQCd },
          { k: 'Shift', n: '冲刺', cd: p.skillShiftCd },
          { k: 'C', n: '挑衅', cd: p.tauntCd },
        ]
      : [
          { k: 'F', n: '交互', cd: 0 },
          { k: 'Q', n: '滑步', cd: p.skillQCd },
          { k: 'C', n: '口哨', cd: p.tauntCd },
          { k: 'Ctrl', n: p.crouching ? '蹲伏' : '下蹲', cd: 0 },
        ];
    const skillsHtml = skills.map((sk) => `
      <div class="cm-skill-chip ${sk.cd > 0.1 ? 'cd' : 'ready'}">
        <div class="cm-skill-k">${sk.k}</div>
        <div class="cm-skill-n">${sk.cd > 0.1 ? `${sk.cd.toFixed(1)}s` : sk.n}</div>
      </div>
    `).join('');
    if (skillsHtml !== this._lastSkillsHtml) {
      this._lastSkillsHtml = skillsHtml;
      this.root.querySelector('#cm-skill-bar').innerHTML = skillsHtml;
    }

    const tMain = this.root.querySelector('#cm-tbtn-main');
    if (tMain) tMain.textContent = p.team === 'cat' ? '扑抓' : '交互';
    const tQ = this.root.querySelector('#cm-tbtn-q');
    if (tQ) tQ.textContent = p.team === 'cat' ? '嗅探' : '滑步';

    // 11. 绘制小地图与大地图
    this._drawMiniRadar(match, fpsCtrl, world);
    if (this.bigMapOpen) this._drawBigMap(match, world);
  }

  _drawMiniRadar(match, fpsCtrl, world) {
    const cv = this.root.querySelector('#cm-radar-cv');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height, cx = W * 0.5, cy = H * 0.5;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a1824';
    ctx.fillRect(0, 0, W, H);

    const p = match.player;
    const scale = 1.2;
    const cosY = Math.cos(fpsCtrl.yaw);
    const sinY = Math.sin(fpsCtrl.yaw);
    const toRadar = (wx, wz) => {
      const dx = wx - p.position.x;
      const dz = wz - p.position.z;
      const rx = dx * cosY - dz * sinY;
      const ry = dx * sinY + dz * cosY;
      return [cx + rx * scale, cy + ry * scale];
    };

    ctx.fillStyle = 'rgba(130, 170, 200, 0.24)';
    ctx.strokeStyle = 'rgba(155, 200, 232, 0.42)';
    ctx.lineWidth = 1;
    for (const b of (match.mapDef?.radarBuildings || [])) {
      const p1 = toRadar(b.minX, b.minZ);
      const p2 = toRadar(b.maxX, b.minZ);
      const p3 = toRadar(b.maxX, b.maxZ);
      const p4 = toRadar(b.minX, b.maxZ);
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p3[0], p3[1]); ctx.lineTo(p4[0], p4[1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    for (const st of (world?.vendingStations || [])) {
      const [rx, ry] = toRadar(st.x, st.z);
      const isTarget = match.state.vendingTargetId === st.id || world.getStationDrinkCount(st.id) > 0;
      const cooling = (match.stationCooldowns[st.id] || 0) > 0.1;
      ctx.fillStyle = isTarget ? '#e6c268' : (cooling ? '#6b7e8f' : '#52d69a');
      ctx.beginPath();
      ctx.arc(rx, ry, isTarget ? 4.2 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const a of match.bots.bots) {
      if (a.state === 'eliminated') continue;
      const sameTeam = a.team === p.team;
      const show = sameTeam || a.revealedTimer > 0 || a.state === 'bubbled';
      if (!show) continue;
      const [rx, ry] = toRadar(a.position.x, a.position.z);
      ctx.fillStyle = a.state === 'bubbled' ? '#9beeff' : (a.team === 'cat' ? '#f0b25c' : '#52c8f2');
      ctx.beginPath();
      ctx.arc(rx, ry, a.state === 'bubbled' ? 4.4 : 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 22, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawBigMap(match, world) {
    const cv = this.root.querySelector('#cm-bigmap-cv');
    if (!cv || !match?.mapDef) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a1824';
    ctx.fillRect(0, 0, W, H);

    const b = match.mapDef.bounds;
    const pad = 26;
    const sx = (W - pad * 2) / Math.max(1, b.maxX - b.minX);
    const sz = (H - pad * 2) / Math.max(1, b.maxZ - b.minZ);
    const sc = Math.min(sx, sz);
    const ox = (W - (b.maxX - b.minX) * sc) * 0.5;
    const oz = (H - (b.maxZ - b.minZ) * sc) * 0.5;
    const mx = (x) => ox + (x - b.minX) * sc;
    const mz = (z) => oz + (z - b.minZ) * sc;

    for (const bd of (match.mapDef.radarBuildings || [])) {
      const x0 = mx(bd.minX), z0 = mz(bd.minZ);
      const bw = (bd.maxX - bd.minX) * sc, bh = (bd.maxZ - bd.minZ) * sc;
      ctx.fillStyle = 'rgba(130, 175, 210, 0.24)';
      ctx.strokeStyle = 'rgba(160, 210, 240, 0.48)';
      ctx.fillRect(x0, z0, bw, bh);
      ctx.strokeRect(x0, z0, bw, bh);
      ctx.fillStyle = '#d7ecf8';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bd.label, x0 + bw * 0.5, z0 + bh * 0.5);
    }

    for (const st of (world?.vendingStations || [])) {
      const px = mx(st.x), pz = mz(st.z);
      const isTarget = match.state.vendingTargetId === st.id || world.getStationDrinkCount(st.id) > 0;
      const cooling = (match.stationCooldowns[st.id] || 0) > 0.1;
      ctx.fillStyle = isTarget ? '#e6c268' : (cooling ? '#7d92a5' : '#52d69a');
      ctx.beginPath();
      ctx.arc(px, pz, isTarget ? 7.2 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      const shortLbl = st.name.replace('售货机', '饮料').replace('24H售货亭', '售货亭');
      const dyOff = (st.id === 'vm_d8' || (st.dirZ || 0) > 0) ? 14 : -13;
      ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(shortLbl).width + 8;
      ctx.fillStyle = 'rgba(8, 18, 29, 0.88)';
      ctx.fillRect(px - tw * 0.5, pz + dyOff - 7, tw, 14);
      ctx.fillStyle = isTarget ? '#f4d88c' : '#d8f2ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortLbl, px, pz + dyOff);
    }

    const p = match.player;
    for (const a of match.getAllActors()) {
      if (a.state === 'eliminated') continue;
      if (!a.isPlayer && a.team !== p.team && a.revealedTimer <= 0 && a.state !== 'bubbled') continue;
      const px = mx(a.position.x), pz = mz(a.position.z);
      ctx.fillStyle = a.isPlayer ? '#ffffff' : (a.state === 'bubbled' ? '#9beeff' : (a.team === 'cat' ? '#f0b25c' : '#52c8f2'));
      ctx.beginPath();
      ctx.arc(px, pz, a.isPlayer ? 6.8 : 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  syncOrientationGate() {}
}
