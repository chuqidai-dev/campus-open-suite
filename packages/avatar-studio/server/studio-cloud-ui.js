// hibuaa · 一体化校园共创工作台（地图建筑 2D⇄3D 秒切点选修改 + 原参考图对照与素材缺口诊断 + 玩法功能可视化调参提案）
function renderCloudStudioPage() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>hibuaa · 校园共创工作台</title>
<style>
:root{
  --bg:#09101c;--panel:#0f192a;--panel2:#15233a;--line:rgba(130,188,240,.18);
  --txt:#edf5ff;--muted:#88a4c2;--acc:#3db4f2;--ok:#3ad292;--warn:#f5b841;--bad:#ff6b72;--vio:#b589ff;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;height:100%;background:var(--bg);color:var(--txt);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;font-size:13.5px;overflow:hidden}
a{color:var(--acc);text-decoration:none}
button,input,select,textarea{font:inherit;color:inherit}
.app{display:flex;flex-direction:column;height:100%}

.topbar{display:flex;align-items:center;gap:10px;padding:9px 14px;background:#0c1525;border-bottom:1px solid var(--line);z-index:25;flex-shrink:0;flex-wrap:wrap}
.brand{font-weight:800;font-size:15px;display:flex;align-items:center;gap:6px;white-space:nowrap}
.seg{display:inline-flex;background:#070f1b;border:1px solid var(--line);border-radius:10px;padding:3px;gap:2px}
.seg button{border:0;background:transparent;color:var(--muted);padding:6px 11px;border-radius:7px;cursor:pointer;font-weight:700;font-size:12.5px;white-space:nowrap;transition:background .15s,color .15s}
.seg button.on{background:linear-gradient(135deg,#1972a6,#259cd8);color:#fff}
.seg.mode-seg button.on{background:linear-gradient(135deg,#1b6ea2,#279dd9)}
.search{background:#070f1b;border:1px solid var(--line);border-radius:10px;padding:6px 11px;min-width:120px;flex:0 1 180px;outline:none;font-size:12.5px}
.search:focus{border-color:var(--acc)}
.spacer{flex:1}
.btn{border:1px solid var(--line);background:var(--panel2);color:var(--txt);padding:6px 11px;border-radius:9px;cursor:pointer;font-size:12.5px;font-weight:600;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:5px;transition:background .14s,border-color .14s}
.btn:hover{border-color:var(--acc);background:#1b2e4c}
.btn.primary{background:linear-gradient(135deg,#1a78b0,#249ed8);border-color:transparent;color:#fff}
.btn.primary:hover{filter:brightness(1.08)}
.btn.ok{background:#15583f;border-color:rgba(58,210,146,.45);color:#dffef0}
.btn.bad{background:#521c24;border-color:rgba(255,107,114,.45);color:#ffe0e2}
.btn.vio{background:#3b2266;border-color:rgba(181,137,255,.5);color:#efe4ff}
.btn.warn{background:#5a4114;border-color:rgba(245,184,65,.48);color:#ffebb3}
.btn.sm{padding:4px 8px;font-size:11.5px;border-radius:7px}
.btn.gap-pill.on{background:rgba(255,107,114,.22);border-color:rgba(255,107,114,.7);color:#ffd2d5}
.tab-badge{display:inline-flex;align-items:center;justify-content:center;min-width:17px;height:17px;padding:0 5px;margin-left:4px;border-radius:999px;background:#f5b841;color:#111;font-size:10.5px;font-weight:800}
.role-chip{padding:4px 9px;border-radius:999px;font-size:11.5px;font-weight:700;background:rgba(61,180,242,.15);border:1px solid rgba(130,194,248,.3);color:#bfe6ff;white-space:nowrap}
.role-chip.adm{background:rgba(58,210,146,.16);border-color:rgba(58,210,146,.42);color:#9bf7cf}
.role-chip.rev{background:rgba(181,137,255,.18);border-color:rgba(181,137,255,.45);color:#e4d0ff}

.admin-menu-wrap{position:relative;display:none}
.admin-menu{position:absolute;right:0;top:calc(100% + 6px);min-width:170px;background:#122036;border:1px solid rgba(130,192,244,.32);border-radius:11px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,.55);display:none;flex-direction:column;gap:4px;z-index:60}
.admin-menu.open{display:flex}
.admin-menu .btn{justify-content:flex-start;border:0;background:transparent;width:100%;padding:8px 10px}
.admin-menu .btn:hover{background:rgba(61,180,242,.16)}

.main{display:flex;flex:1;min-height:0;overflow:hidden}
.stage-pane{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;background:#070d18;overflow:hidden}

/* 左侧浮动切换条（2D地图 ⇄ 3D模型 / 玩法总览 ⇄ 现场试玩） */
.stage-float-bar{position:absolute;left:12px;top:12px;z-index:19;display:flex;align-items:center;gap:8px;flex-wrap:wrap;pointer-events:none}
.stage-float-bar > *{pointer-events:auto}
.stage-seg{background:rgba(10,19,34,.92);backdrop-filter:blur(8px);box-shadow:0 6px 20px rgba(0,0,0,.45)}
.stage-chip{background:rgba(10,19,34,.92);border:1px solid rgba(130,194,248,.34);color:#d7eeff;border-radius:999px;padding:5px 11px;font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px;box-shadow:0 4px 16px rgba(0,0,0,.4)}

/* 2D 地图舞台 */
.map-viewport{position:relative;flex:1;overflow:hidden;touch-action:none;cursor:grab;user-select:none}
.map-viewport.pinning{cursor:crosshair}
.map-viewport.dragging{cursor:grabbing}
.map-stage{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.map-stage img{display:block;pointer-events:none;border-radius:6px}
.map-svg{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}

.pin{position:absolute;transform:translate(-50%,-50%);background:rgba(12,22,38,.92);border:1px solid rgba(130,194,248,.4);color:#eef6ff;border-radius:999px;padding:4px 9px;font-size:11.5px;font-weight:600;white-space:nowrap;cursor:pointer;display:flex;align-items:center;gap:5px;box-shadow:0 3px 10px rgba(0,0,0,.45);z-index:2;transition:transform .12s,border-color .12s}
.pin:hover{border-color:#fff;z-index:8;transform:translate(-50%,-50%) scale(1.06)}
.pin.sel{border-color:#56c8ff;background:#164a78;box-shadow:0 0 0 3px rgba(61,180,242,.35);z-index:10}
.pin.hl-missing{border-color:rgba(255,107,114,.62)}
.pin.hl-low{border-color:rgba(245,184,65,.55)}
.pin .dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
.dot.h-missing{background:var(--bad);box-shadow:0 0 6px rgba(255,107,114,.75)}
.dot.h-low{background:var(--warn)}
.dot.h-good{background:var(--ok)}
.pin .cnt{color:#8ad4ff;font-size:10.5px;font-weight:700}
.pin .cnt.zero{color:#ff9ba0}

.cam-dot{position:absolute;transform:translate(-50%,-50%);width:20px;height:20px;border-radius:50%;background:#1878cc;border:2px solid #fff;color:#fff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:11;box-shadow:0 2px 8px rgba(0,0,0,.5)}
.cam-dot.active{background:#f5b841;color:#111;transform:translate(-50%,-50%) scale(1.18)}
.map-legend{position:absolute;left:12px;bottom:12px;z-index:15;background:rgba(10,19,34,.88);border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:11.5px;color:#b8d3eb;display:flex;align-items:center;gap:10px}
.map-legend span{display:inline-flex;align-items:center;gap:4px}
.map-hud{position:absolute;right:12px;bottom:12px;display:flex;gap:6px;align-items:center;z-index:15}
.pin-banner{position:absolute;left:50%;top:58px;transform:translateX(-50%);background:rgba(245,184,65,.96);color:#111;padding:7px 14px;border-radius:999px;font-weight:700;font-size:12.5px;z-index:20;box-shadow:0 6px 20px rgba(0,0,0,.45);display:none;align-items:center;gap:8px;white-space:nowrap}
.pin-banner.show{display:flex}

/* 3D 实时校园舞台（iframe） */
.view3d-wrap{position:relative;flex:1;display:none;background:#070d18}
.view3d-wrap.show{display:flex;flex-direction:column}
.view3d-frame{flex:1;width:100%;height:100%;border:0;background:#070d18}
.view3d-tip{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);background:rgba(9,18,32,.88);border:1px solid rgba(130,194,248,.3);color:#cde8ff;padding:5px 13px;border-radius:999px;font-size:11.5px;pointer-events:none;white-space:nowrap;z-index:16}
.preview-banner{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:20;background:rgba(28,17,52,.94);border:1px solid rgba(181,137,255,.72);color:#f3eaff;padding:6px 12px;border-radius:12px;font-size:12px;font-weight:600;display:none;align-items:center;gap:8px;flex-wrap:wrap;max-width:92%;box-shadow:0 8px 26px rgba(0,0,0,.55);backdrop-filter:blur(8px)}
.preview-banner.show{display:flex}
.preview-sw{display:inline-flex;gap:4px;flex-wrap:wrap}
.preview-sw button{border:1px solid rgba(181,137,255,.4);background:rgba(12,20,38,.85);color:#d7c7ff;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer}
.preview-sw button.on{background:#8b5cf6;border-color:#d8c4ff;color:#fff}

/* 审批与备选方案库面板 */
.review-board{flex:1;overflow-y:auto;padding:18px 18px 24px;display:none;flex-direction:column;gap:12px}
.review-board.show{display:flex}
.review-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.review-head h2{margin:0;font-size:16px;color:#fff}
.review-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:11px}
.prop-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:11px 12px;display:flex;flex-direction:column;gap:7px;transition:border-color .14s}
.prop-card.active{border-color:#b589ff;box-shadow:0 0 0 2px rgba(181,137,255,.28);background:#161d36}
.prop-card.adopted{border-color:rgba(58,210,146,.5)}
.prop-card.recommended{border-color:rgba(245,184,65,.55)}
.prop-hd{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.prop-title{font-weight:800;font-size:13.5px;color:#fff;flex:1;min-width:120px}
.p-st{padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap}
.p-st.draft{background:rgba(143,167,196,.2);color:#c3d4e8}
.p-st.pending_review{background:rgba(61,180,242,.22);color:#9ad7ff}
.p-st.recommended{background:rgba(245,184,65,.24);color:#ffe08a}
.p-st.adopted{background:rgba(58,210,146,.24);color:#8bf7c7}
.p-st.archived{background:rgba(181,137,255,.22);color:#dec9ff}
.p-st.changes_requested{background:rgba(255,107,114,.22);color:#ffb0b4}
.prop-meta{font-size:11.5px;color:var(--muted);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.prop-sum{font-size:12px;color:#dceafa;line-height:1.45;white-space:pre-wrap}
.prop-chips{display:flex;gap:5px;flex-wrap:wrap}
.prop-chip{font-size:11px;padding:2px 7px;border-radius:7px;background:rgba(15,31,52,.9);border:1px solid rgba(130,188,240,.22);color:#b7daf7}
.prop-chip.vio{background:rgba(82,42,140,.35);border-color:rgba(181,137,255,.42);color:#e4d3ff}
.prop-rev-note{font-size:11.5px;color:#ffd98a;background:rgba(245,184,65,.1);border:1px solid rgba(245,184,65,.28);border-radius:8px;padding:5px 8px}

/* 右侧多方案对比与创建盒 */
.prop-box{background:rgba(12,20,38,.85);border:1px solid rgba(181,137,255,.32);border-radius:11px;padding:10px 11px;display:flex;flex-direction:column;gap:8px}
.prop-sw-bar{display:flex;gap:5px;flex-wrap:wrap}
.prop-sw-btn{border:1px solid var(--line);background:var(--panel2);color:#c2d7ec;padding:4px 9px;border-radius:999px;font-size:11.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.prop-sw-btn:hover{border-color:#b589ff;color:#fff}
.prop-sw-btn.on{background:linear-gradient(135deg,#6438b8,#8b5cf6);border-color:transparent;color:#fff}
.prop-sw-btn.live-on{background:linear-gradient(135deg,#176e4e,#249c70);border-color:transparent;color:#fff}
.prop-form{background:rgba(7,14,26,.85);border:1px solid rgba(130,192,244,.22);border-radius:10px;padding:9px 10px;display:flex;flex-direction:column;gap:7px}
.swatch-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.swatch{width:20px;height:20px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0}
.swatch.on{border-color:#fff;transform:scale(1.14)}
.cmp-table-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:9px;background:#081120}
.cmp-table{width:100%;border-collapse:collapse;font-size:11.5px}
.cmp-table th,.cmp-table td{padding:5px 7px;border-bottom:1px solid rgba(130,188,240,.12);text-align:left;white-space:nowrap}
.cmp-table th{background:#0f1d32;color:#9fc6e4;font-weight:700}
.cmp-table td.chg{color:#e2caff;font-weight:700;background:rgba(139,92,246,.16)}
.cmp-table td.sel-col,.cmp-table th.sel-col{background:rgba(139,92,246,.22)}

/* 玩法与功能模块板 */
.sys-board{flex:1;overflow-y:auto;padding:56px 16px 20px;display:none;flex-direction:column;gap:14px}
.sys-board.show{display:flex}
.sys-filter-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pill{border:1px solid var(--line);background:var(--panel);color:var(--muted);padding:5px 11px;border-radius:999px;font-size:12px;font-weight:600;cursor:pointer;transition:background .14s,color .14s,border-color .14s}
.pill:hover{color:#fff;border-color:var(--acc)}
.pill.on{background:rgba(61,180,242,.2);border-color:var(--acc);color:#fff}
.sys-sec-note{font-size:11.5px;color:#8cb2d2;background:rgba(16,32,54,.7);border:1px solid var(--line);border-radius:9px;padding:7px 11px;display:flex;align-items:center;gap:6px}
.sys-sections{display:flex;flex-direction:column;gap:20px}
.sys-section{display:flex;flex-direction:column;gap:10px}
.sys-section + .sys-section{padding-top:18px;border-top:1px solid rgba(130,188,240,.24)}
.sys-sec-hd{display:flex;align-items:center;gap:8px}
.sys-sec-title{font-size:13.5px;font-weight:800;color:#eaf4ff;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.sys-sec-cnt{font-size:11px;font-weight:700;color:#8ec5ea;background:rgba(61,180,242,.14);border:1px solid rgba(61,180,242,.26);padding:1px 7px;border-radius:999px;white-space:nowrap}
.sys-sec-line{flex:1;height:1px;background:linear-gradient(90deg,rgba(130,192,248,.32),rgba(130,192,248,.05))}
.sys-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.sys-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 13px;cursor:pointer;display:flex;flex-direction:column;gap:6px;transition:border-color .14s,background .14s,transform .12s;text-align:left}
.sys-card:hover{border-color:rgba(86,192,246,.6);background:#132138;transform:translateY(-1px)}
.sys-card.sel{border-color:#56c8ff;background:#153152;box-shadow:0 0 0 2px rgba(61,180,242,.25)}
.sys-card-hd{display:flex;align-items:center;gap:7px}
.sys-card-ico{font-size:18px;line-height:1}
.sys-card-name{font-weight:700;font-size:13.5px;color:#fff;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sys-card-desc{font-size:12px;color:var(--muted);line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sys-card-need{font-size:11.5px;color:#ffd885;background:rgba(245,184,65,.1);border:1px solid rgba(245,184,65,.24);border-radius:7px;padding:4px 7px;line-height:1.35}
.sys-card-ft{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;font-size:11px;color:#8ec5ea}
.mini-tag{padding:2px 6px;border-radius:999px;background:rgba(61,180,242,.14);color:#9ad7ff;font-weight:600}
.mini-tag.vio{background:rgba(181,137,255,.16);color:#dec9ff}
.mini-tag.warn{background:rgba(245,184,65,.16);color:#ffd982}

/* 右侧修改工作区 */
.side{width:410px;max-width:46vw;background:var(--panel);border-left:1px solid var(--line);display:flex;flex-direction:column;min-height:0;overflow:hidden}
.side-scroll{flex:1;overflow-y:auto;padding:15px;display:flex;flex-direction:column;gap:12px}

.empty-guide{margin:auto;text-align:center;padding:20px 14px;display:flex;flex-direction:column;align-items:center;gap:10px;color:var(--muted);max-width:300px}
.empty-guide .ico{font-size:36px}
.empty-guide h2{margin:0;font-size:16px;color:#fff}
.stat-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;width:100%}
.stat-box{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:8px 6px;display:flex;flex-direction:column;gap:2px}
.stat-box b{font-size:16px;color:#fff}
.stat-box span{font-size:11px;color:var(--muted)}
.stat-box.bad b{color:#ff8990}
.stat-box.warn b{color:#ffd678}
.stat-box.ok b{color:#6cf0b7}

.b-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.b-title-wrap{min-width:0;flex:1}
.b-title{font-size:17px;font-weight:800;color:#fff;margin:0;line-height:1.25}
.b-sub{font-size:12px;color:var(--muted);margin-top:3px;line-height:1.4}
.b-st{padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(61,180,242,.15);color:#90d6ff;white-space:nowrap}

.health-box{border-radius:10px;padding:9px 11px;border:1px solid var(--line);display:flex;flex-direction:column;gap:3px;font-size:12px;line-height:1.45}
.health-box.missing{background:rgba(255,107,114,.12);border-color:rgba(255,107,114,.42);color:#ffd5d8}
.health-box.low{background:rgba(245,184,65,.11);border-color:rgba(245,184,65,.38);color:#ffe4a8}
.health-box.good{background:rgba(58,210,146,.1);border-color:rgba(58,210,146,.34);color:#c2f8df}
.health-hd{font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:6px}

.tag-row{display:flex;gap:5px;flex-wrap:wrap}
.qtag{border:1px solid var(--line);background:rgba(8,16,28,.8);color:#a4c2dd;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:600;cursor:pointer}
.qtag.on{background:rgba(61,180,242,.22);border-color:var(--acc);color:#fff}

.suggest-row{display:flex;gap:7px;align-items:center}
.fld{width:100%;background:#081120;border:1px solid var(--line);border-radius:9px;padding:8px 10px;color:var(--txt);outline:none;font-size:12.5px}
.fld:focus{border-color:var(--acc)}

/* 可视化玩法参数调优盒 */
.param-box{background:rgba(8,17,30,.75);border:1px solid rgba(130,192,244,.22);border-radius:11px;padding:10px 11px;display:flex;flex-direction:column;gap:8px}
.param-hd{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:700;color:#b8dfff}
.param-row{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-items:center;padding:6px 8px;border-radius:8px;background:rgba(17,31,52,.72);border:1px solid transparent}
.param-row.dirty{border-color:rgba(181,137,255,.65);background:rgba(54,32,92,.42)}
.param-lbl{font-size:12px;color:#e5f2ff;font-weight:600}
.param-cur{font-size:11px;color:var(--muted)}
.param-ctrl{display:flex;align-items:center;gap:6px}
.param-range{width:92px;accent-color:#3db4f2}
.param-num{width:64px;background:#07101d;border:1px solid var(--line);border-radius:6px;padding:3px 6px;font-size:12px;text-align:right;outline:none}
.param-num:focus{border-color:var(--acc)}
.param-unit{font-size:11px;color:var(--muted);min-width:24px}

.upload-hero{display:flex;align-items:center;justify-content:center;gap:8px;padding:11px 12px;border:1.5px dashed rgba(86,192,246,.42);border-radius:11px;background:rgba(16,42,68,.38);cursor:pointer;transition:background .15s,border-color .15s;text-align:center}
.upload-hero:hover,.upload-hero.dragover{background:rgba(24,68,104,.58);border-color:#68d4ff}
.upload-hero .u-main{font-weight:700;font-size:13px;color:#fff}
.upload-hero .u-sub{font-size:11.5px;color:var(--muted)}

.sec-tit{font-size:12px;font-weight:700;color:#9fc6e4;display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0}
.ph-tabs{display:inline-flex;gap:4px}
.ph-tab{border:1px solid var(--line);background:transparent;color:var(--muted);padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer}
.ph-tab.on{background:rgba(61,180,242,.2);border-color:var(--acc);color:#fff}

.photo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.ph-tile{background:var(--panel2);border:1px solid var(--line);border-radius:10px;overflow:hidden;display:flex;flex-direction:column;transition:border-color .14s}
.ph-tile.active{border-color:var(--warn);box-shadow:0 0 0 1px rgba(245,184,65,.35)}
.ph-img-wrap{position:relative;aspect-ratio:4/3;background:#060c16;overflow:hidden}
.ph-img-wrap img{width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in}
.ph-idx{position:absolute;left:5px;top:5px;background:rgba(6,12,22,.82);color:#ffe494;font-size:10px;font-weight:700;padding:2px 5px;border-radius:5px;display:inline-flex;align-items:center;gap:4px}
.ph-src{padding:1px 4px;border-radius:4px;font-size:9.5px}
.ph-src.base{background:rgba(61,180,242,.28);color:#b8ebff}
.ph-src.new{background:rgba(58,210,146,.28);color:#b5fde0}
.ph-del{position:absolute;right:5px;top:5px;width:21px;height:21px;border-radius:999px;border:0;background:rgba(170,32,54,.88);color:#fff;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center}
.ph-del:hover{background:#dc3552}
.ph-meta{padding:6px 7px;display:flex;flex-direction:column;gap:5px}
.ph-bar{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.ph-pin-btn{border:1px solid rgba(130,192,240,.25);background:rgba(12,26,44,.85);color:#9ad4ff;border-radius:6px;padding:2px 6px;font-size:10.5px;font-weight:600;cursor:pointer}
.ph-pin-btn.done{border-color:rgba(58,210,146,.45);color:#7cf0be;background:rgba(20,76,56,.45)}
.ph-pin-btn.cam3d{border-color:rgba(181,137,255,.5);color:#e2ceff;background:rgba(74,40,128,.45)}
.ph-pin-btn.cam3d:hover{background:rgba(104,58,176,.7);color:#fff}
.ph-cap{width:100%;border:0;background:rgba(7,15,26,.65);border-radius:6px;padding:4px 6px;font-size:11.5px;color:#e6f3ff;outline:none}
.ph-cap:focus{box-shadow:inset 0 0 0 1px var(--acc)}
.ph-cap-ro{font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

.task-list{display:flex;flex-direction:column;gap:7px}
.task-item{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:4px}
.task-top{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--muted)}
.t-st{padding:2px 6px;border-radius:999px;font-size:10px;font-weight:700}
.t-st.open{background:rgba(245,184,65,.2);color:#ffd578}
.t-st.in_progress{background:rgba(61,180,242,.2);color:#9ad4ff}
.t-st.done{background:rgba(58,210,146,.2);color:#7bf0ba}
.t-st.dismissed{background:rgba(143,167,196,.18);color:#a7bdd6}

.adm-fold{border:1px solid var(--line);border-radius:10px;background:rgba(9,18,32,.7);padding:8px 10px}
.adm-fold summary{cursor:pointer;font-size:12px;font-weight:700;color:var(--muted);user-select:none}
.adm-fold-body{margin-top:8px;display:flex;flex-direction:column;gap:7px}

.modal-bg{position:fixed;inset:0;background:rgba(4,9,18,.78);display:none;align-items:center;justify-content:center;z-index:100;padding:16px}
.modal-bg.open{display:flex}
.modal{background:var(--panel);border:1px solid var(--line);border-radius:14px;max-width:520px;width:100%;max-height:84vh;display:flex;flex-direction:column;overflow:hidden}
.modal-hd{padding:12px 16px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;font-weight:700}
.modal-bd{padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px}
.lightbox-img{max-width:92vw;max-height:86vh;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.65)}
.toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#132844;border:1px solid var(--acc);color:#fff;padding:8px 16px;border-radius:999px;font-size:12.5px;font-weight:600;z-index:200;display:none;box-shadow:0 6px 24px rgba(0,0,0,.5)}
.toast.show{display:block}
.member-row{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--panel2);border:1px solid var(--line);border-radius:9px;padding:8px 11px}
.row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.hidden{display:none !important}
.pin .cnt.plan{color:#ffd578;font-weight:800}
.mini-tag.plan{background:rgba(245,184,65,.22);border-color:rgba(245,184,65,.55);color:#ffe08a;font-weight:700}
.plan-banner{border-radius:11px;padding:9px 11px;border:1px solid rgba(245,184,65,.48);background:rgba(66,46,12,.38);display:flex;flex-direction:column;gap:6px}
.plan-banner-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;color:#ffe08a}
.plan-banner-item{font-size:12px;color:#fff2cc;line-height:1.45;background:rgba(12,20,34,.55);border:1px solid rgba(245,184,65,.24);border-radius:8px;padding:6px 8px;white-space:pre-wrap}
.content-board{position:absolute;inset:0;display:none;flex-direction:column;overflow-y:auto;padding:16px 20px 26px;gap:12px;background:radial-gradient(circle at top left,#122238,#091220)}
.content-board.show{display:flex}
.content-sec-hd{display:flex;align-items:center;gap:10px;margin:4px 0 2px}
.content-sec-title{font-size:13px;font-weight:800;color:#d6ecff;white-space:nowrap}
.content-sec-line{flex:1;height:1px;background:linear-gradient(90deg,rgba(130,192,244,.38),rgba(130,192,244,.06))}
.content-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px}
.content-card{background:var(--panel2);border:1px solid var(--line);border-radius:11px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
.content-card.live-item{background:rgba(12,24,42,.68);border-color:rgba(114,180,235,.2)}
.content-quote{font-size:12.5px;color:#e6f3ff;line-height:1.5;white-space:pre-wrap;background:rgba(7,15,26,.65);border-radius:8px;padding:7px 9px;border:1px solid rgba(130,192,244,.14)}

.mod-link-row{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;padding:5px 7px;border-radius:7px;background:rgba(12,26,44,.78)}

@media (max-width: 920px){
  .topbar{gap:6px;padding:8px 10px}
  .brand{display:none}
  .search{flex:1 1 100px;min-width:84px;padding:5px 8px}
  .main{flex-direction:column}
  .stage-pane{height:44vh;flex:none}
  .side{width:100%;max-width:none;flex:1;border-left:0;border-top:1px solid var(--line)}
  .side-scroll{padding:12px}
  .map-legend{display:none}
  .view3d-tip{font-size:10.5px;padding:4px 9px}
  .sys-grid{grid-template-columns:1fr}
}
</style>
</head>
<body>
<div class="app">
  <div class="topbar">
    <div class="brand">🏗️ 共创</div>
    <div class="seg mode-seg" id="main-tab-seg">
      <button type="button" data-tab="buildings" class="on">🏛️ 地图与建筑</button>
      <button type="button" data-tab="systems">🧩 界面、社区与玩法</button>
      <button type="button" data-tab="content" id="tab-content-btn">💬 内容共创 <span class="tab-badge hidden" id="content-pending-cnt">0</span></button>
      <button type="button" data-tab="reviews" id="tab-reviews-btn">📋 审批与备选库 <span class="tab-badge hidden" id="prop-pending-cnt">0</span></button>
    </div>
    <div class="seg" id="campus-seg">
      <button type="button" data-campus="xueyuanlu" class="on">学院路</button>
      <button type="button" data-campus="shahe">沙河</button>
      <button type="button" data-campus="hangzhou">国际</button>
      <button type="button" data-campus="baimahu">高研院</button>
    </div>
    <button type="button" id="btn-only-gaps" class="btn gap-pill" title="只显示缺图或素材偏少的建筑">🔴 缺素材 <span id="gap-cnt">0</span></button>
    <input id="search-input" class="search" placeholder="搜建筑名…">
    <div class="spacer"></div>
    <span class="role-chip hidden" id="viewer-role-chip"></span>
    <div class="admin-menu-wrap" id="admin-menu-wrap">
      <button type="button" id="btn-admin-more" class="btn">⚙️ 管理</button>
      <div class="admin-menu" id="admin-menu">
        <button type="button" id="btn-members" class="btn">👥 管理成员与审批者</button>
        <button type="button" id="btn-refresh-oss" class="btn">🔄 刷新图库</button>
        <a class="btn ok" href="/api/feishu/workbench?tab=releases" target="_blank" rel="noopener">📦 待发版检查台</a>
        <a class="btn" href="/api/feishu/workbench?tab=users" target="_blank" rel="noopener">📊 运营后台</a>
      </div>
    </div>
    <a class="btn" href="/">🎮 返回校园</a>
  </div>

  <div class="main">
    <div class="stage-pane">
      <!-- 浮动视图切换条 -->
      <div class="stage-float-bar" id="stage-float-bar">
        <div class="seg stage-seg" id="bldg-view-seg">
          <button type="button" data-v="2d" class="on">🗺️ 2D 地图</button>
          <button type="button" data-v="3d">🏛️ 3D 模型</button>
        </div>
        <div class="seg stage-seg hidden" id="sys-view-seg">
          <button type="button" data-sv="cards" class="on">🧩 玩法总览</button>
          <button type="button" data-sv="play">🎮 现场试玩</button>
        </div>
        <button type="button" id="btn-focus-3d" class="stage-chip hidden">🎯 聚焦选中建筑</button>
      </div>

      <div class="pin-banner" id="pin-banner">
        <span>在 2D 地图按住拍摄站位，拖向建筑方向松手</span>
        <button type="button" class="btn sm" id="btn-cancel-pin">取消</button>
      </div>

      <!-- 视图 1：2D 校园地图 -->
      <div class="map-viewport" id="map-viewport">
        <div class="map-stage" id="map-stage">
          <img id="map-img" alt="校园地图">
          <svg class="map-svg" id="map-svg"></svg>
          <div id="map-pins"></div>
          <div id="map-cam-dots"></div>
        </div>
        <div class="map-legend">
          <span><i class="dot h-missing" style="display:inline-block;width:7px;height:7px;border-radius:50%"></i> 缺图</span>
          <span><i class="dot h-low" style="display:inline-block;width:7px;height:7px;border-radius:50%"></i> 偏少</span>
          <span><i class="dot h-good" style="display:inline-block;width:7px;height:7px;border-radius:50%"></i> 素材齐</span>
        </div>
        <div class="map-hud">
          <button type="button" class="btn sm" id="btn-zout">－</button>
          <button type="button" class="btn sm" id="btn-zfit">重置</button>
          <button type="button" class="btn sm" id="btn-zin">＋</button>
        </div>
      </div>

      <!-- 视图 2：实时 3D 模型 / 现场试玩（懒加载一次后常驻，秒切不重载） -->
      <div class="view3d-wrap" id="view3d-wrap">
        <div class="preview-banner" id="preview-banner">
          <span id="preview-banner-txt">🔍 方案预览中（不修改正式版）</span>
          <div class="preview-sw" id="preview-banner-sw"></div>
        </div>
        <iframe id="campus-3d-frame" class="view3d-frame" title="3D 校园模型预览"></iframe>
        <div class="view3d-tip" id="view3d-tip">左键点击任意建筑即可选中修改 · 拖拽旋转 · 右键平移 · 滚轮缩放</div>
      </div>

      <!-- 视图 3：玩法与功能模块板 -->
      <div class="sys-board" id="sys-board">
        <div class="sys-filter-row" id="sys-group-pills"></div>
        <div class="sys-sec-note">🛡️ 为保障账号与防作弊安全，此处仅开放玩家可见玩法与可视化参数提案（不暴露安全风控与后端代码）；所有并行方案均不篡改正式版，经审批采纳后才上线，未采纳方案自动留存备选库。</div>
        <div class="sys-sections" id="sys-grid"></div>
      </div>

      <!-- 视图 4：多方案审批与备选方案库 -->
      <div class="review-board" id="review-board">
        <div class="review-head">
          <h2 id="review-board-title">📋 多方案审批与备选方案库</h2>
          <div style="font-size:12px;color:var(--muted)">同一建筑/玩法支持多名共创者并行提交多套方案，零篡改正式版 · 未采纳方案自动存备选库随时可启用</div>
        </div>
        <div class="sys-filter-row" id="review-filter-pills"></div>
        <div class="review-grid" id="review-grid"></div>
      </div>

      <!-- 视图 5：内容共创（NPC对话 / 肖肖知识库 / 校园活动草稿） -->
      <div class="content-board" id="content-board">
        <div class="review-head">
          <h2>💬 校园内容共创（NPC 对话 · 肖肖知识库 · 校园活动）</h2>
          <div style="font-size:12px;color:var(--muted)">共创者可在右侧编写新台词、知识词条或活动草稿提交审批，绝不暴露任何用户隐私；总管理员一键「采纳并发布」即刻同步线上。</div>
        </div>
        <div class="sys-filter-row" id="content-sub-pills"></div>
        <div id="content-stage-body" style="display:flex;flex-direction:column;gap:12px"></div>
      </div>
    </div>

    <div class="side">
      <div class="side-scroll" id="side-body">
        <div class="empty-guide"><div class="ico">🗺️</div><div>正在加载校园共创数据…</div></div>
      </div>
    </div>
  </div>
</div>

<!-- 管理员：共创成员与高级审批者白名单弹窗 -->
<div class="modal-bg" id="members-modal">
  <div class="modal">
    <div class="modal-hd">
      <span>👥 管理共创成员与高级审批者</span>
      <button type="button" class="btn sm" id="btn-close-members">关闭</button>
    </div>
    <div class="modal-bd">
      <div style="font-size:11.5px;color:#9fc6e4;background:rgba(16,32,54,.75);border:1px solid var(--line);border-radius:8px;padding:7px 9px;line-height:1.45">
        ✨ <b>共创者</b>：可传参考图、创建并行方案草稿并提交审批（不改正式版）。<br>
        🛡️ <b>高级审批者</b>：可同屏对比审阅所有方案，标记「推荐采纳 / 暂存备选 / 退回修改」；最终「采纳上线」仅由总管理员拍板。
      </div>
      <div class="row">
        <input id="member-q" class="fld" style="flex:1" placeholder="输入昵称 / GID 搜索同学…">
        <button type="button" class="btn primary" id="btn-search-member">搜索</button>
      </div>
      <div id="member-search-res" style="display:flex;flex-direction:column;gap:6px"></div>
      <div style="font-weight:700;margin-top:4px;font-size:12.5px;color:#9fc6e4">已授权成员（管理员 / 审批者 / 共创者）</div>
      <div id="member-list" style="display:flex;flex-direction:column;gap:6px"></div>
    </div>
  </div>
</div>

<!-- 大图灯箱 -->
<div class="modal-bg" id="lightbox-modal">
  <img id="lightbox-img" class="lightbox-img" alt="预览">
</div>

<div class="toast" id="toast"></div>

<script>
(function(){
  const S = {
    data: null,
    mainTab: 'buildings',   // 'buildings' | 'systems' | 'content' | 'reviews'
    bldgView: '2d',         // '2d' | '3d'
    sysView: 'cards',       // 'cards' | 'play'
    contentSub: 'npc',      // 'npc' | 'kb' | 'event'
    contentData: null,
    contentLoading: false,
    reviewFilter: 'pending_review',
    campus: 'xueyuanlu',
    onlyGaps: false,
    sysGroup: 'all',
    search: '',
    selectedId: '',
    previewPropId: 0,
    pendingPreviewProp: null,
    propComposerOpen: false,
    propDraft: { title: '', summary: '', tintHex: '#a78bfa', heightScale: 1.0, ambiance: 'default', signText: '' },
    photoTab: 'all',        // 'all' | 'base' | 'new'
    selectedTag: '',
    paramDrafts: {},        // modId -> { key: val }
    activePhotoId: '',
    pinningPhotoId: '',
    pinDraft: null,
    frameMounted: false,
    frameReady: false,
    pendingFocus: null,
    scale: 0.65,
    tx: 24,
    ty: 24,
    pan: null,
  };

  const PROP_ST = {
    draft: { label: '📝 草稿', short: '草稿' },
    pending_review: { label: '⏳ 待审批', short: '待审' },
    recommended: { label: '⭐ 推荐采纳', short: '推荐' },
    adopted: { label: '✅ 已采纳上线', short: '已采纳' },
    archived: { label: '📦 备选方案库', short: '备选' },
    changes_requested: { label: '✏️ 需修改', short: '需改' },
  };
  const SWATCHES = ['#a78bfa', '#f59e0b', '#38bdf8', '#34d399', '#fb7185', '#e2e8f0'];
  const AMB_LABELS = { default: '默认光照', warm: '暖光氛围', cool: '冷光通透', night_glow: '夜景辉光' };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  async function api(url, opts = {}) {
    const r = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-campus': '1', ...(opts.headers || {}) },
      ...opts,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || ('请求失败 (' + r.status + ')'));
    return j;
  }

  function allModules() {
    if (!S.data) return [];
    return (S.data.buildings || []).concat(S.data.systems || []);
  }
  function getSelected() {
    return allModules().find((x) => x.id === S.selectedId) || null;
  }
  function curMap() { return S.data.maps[S.campus] || S.data.maps.xueyuanlu; }
  function curMapSize() {
    const m = curMap();
    const img = $('map-img');
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) return [img.naturalWidth, img.naturalHeight];
    const bw = Math.max(1, m.bounds.maxX - m.bounds.minX);
    const bh = Math.max(1, m.bounds.maxZ - m.bounds.minZ);
    return [1000, Math.round((1000 * bh) / bw)];
  }
  function worldToPx(wx, wz) {
    const m = curMap(), [w, h] = curMapSize();
    return [((wx - m.bounds.minX) / (m.bounds.maxX - m.bounds.minX)) * w, ((wz - m.bounds.minZ) / (m.bounds.maxZ - m.bounds.minZ)) * h];
  }
  function pxToWorld(px, py) {
    const m = curMap(), [w, h] = curMapSize();
    return [m.bounds.minX + (px / w) * (m.bounds.maxX - m.bounds.minX), m.bounds.minZ + (py / h) * (m.bounds.maxZ - m.bounds.minZ)];
  }
  function clientToStagePx(cx, cy) {
    const r = $('map-viewport').getBoundingClientRect();
    return [(cx - r.left - S.tx) / S.scale, (cy - r.top - S.ty) / S.scale];
  }
  function applyTransform() {
    $('map-stage').style.transform = 'translate(' + S.tx + 'px,' + S.ty + 'px) scale(' + S.scale + ')';
  }
  function fitMap() {
    const vp = $('map-viewport').getBoundingClientRect();
    if (!vp.width || !vp.height) return;
    const [w, h] = curMapSize();
    const pad = 16;
    S.scale = Math.max(0.18, Math.min(2.2, Math.min((vp.width - pad * 2) / w, (vp.height - pad * 2) / h)));
    S.tx = (vp.width - w * S.scale) / 2;
    S.ty = (vp.height - h * S.scale) / 2;
    applyTransform();
  }

  // ---------- 3D iframe 双向通信桥 ----------
  function postTo3D(msg) {
    const f = $('campus-3d-frame');
    if (!f || !f.contentWindow) return;
    try { f.contentWindow.postMessage(msg, window.location.origin); } catch {}
  }

  function syncBuildingsTo3D() {
    if (!S.frameReady || !S.data) return;
    const list = (S.data.buildings || []).map((b) => ({
      id: b.id, name: b.name, campus: b.campus, x: b.x, z: b.z, tpKey: b.tpKey || '',
    }));
    postTo3D({ type: 'studio_set_buildings', buildings: list });
  }

  function ensure3DFrame(playMode = false, focusSpec = null) {
    const f = $('campus-3d-frame');
    if (!f) return;
    S.pendingFocus = focusSpec ? { ...focusSpec, play: playMode } : { play: playMode, campus: S.campus };
    if (!S.frameMounted) {
      S.frameMounted = true;
      const camp = (focusSpec && focusSpec.campus) || S.campus || 'xueyuanlu';
      f.src = '/demo3d/?campus=' + encodeURIComponent(camp) + '&studio_embed=1';
      return;
    }
    if (S.frameReady) flush3DFocus();
  }

  function flush3DFocus() {
    if (!S.frameReady) return;
    syncBuildingsTo3D();
    const pf = S.pendingFocus;
    S.pendingFocus = null;
    if (pf) {
      postTo3D({ type: 'studio_set_play_mode', play: !!pf.play, campus: pf.campus || S.campus, tpKey: pf.tpKey || '' });
      if (!pf.play && Number.isFinite(pf.x) && Number.isFinite(pf.z)) {
        postTo3D({
          type: 'studio_focus_building',
          id: pf.id || '',
          campus: pf.campus || S.campus,
          x: pf.x,
          z: pf.z,
          tpKey: pf.tpKey || '',
          camX: pf.camX,
          camZ: pf.camZ,
          pitchHint: pf.pitchHint || 'eye',
        });
      }
    }
    if (S.pendingPreviewProp !== undefined && S.pendingPreviewProp !== null) {
      const pp = S.pendingPreviewProp;
      S.pendingPreviewProp = null;
      postTo3D(pp);
    }
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin) return;
    const msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'studio_3d_ready') {
      S.frameReady = true;
      flush3DFocus();
    } else if (msg.type === 'studio_picked_building' && msg.id) {
      const hit = (S.data?.buildings || []).find((b) => b.id === msg.id);
      if (hit) {
        if (hit.campus !== S.campus) S.campus = hit.campus;
        selectModule(hit.id, { skipFocus3D: true });
        toast('🏛️ 已选中「' + hit.name + '」，右侧可直接修改');
      }
    }
  });

  // ---------- 多方案并行与同屏对比预览 ----------
  function allProposals() {
    return (S.data && Array.isArray(S.data.proposals)) ? S.data.proposals : [];
  }
  function findModuleById(modId) {
    return allModules().find((m) => m.id === modId) || null;
  }
  function updatePendingProposalBadge() {
    const cnt = allProposals().filter((p) => p.status === 'pending_review' || p.status === 'recommended').length;
    const el = $('prop-pending-cnt');
    if (!el) return;
    el.textContent = String(cnt);
    el.classList.toggle('hidden', cnt === 0);
  }
  function syncProposalInLocalState(prop, archiveOthersModId = '') {
    if (!S.data || !prop) return;
    const list = S.data.proposals || (S.data.proposals = []);
    const idx = list.findIndex((x) => x.id === prop.id);
    if (idx >= 0) list[idx] = prop; else list.unshift(prop);
    if (archiveOthersModId) {
      for (const p of list) {
        if (p.moduleId === archiveOthersModId && p.id !== prop.id && (p.status === 'pending_review' || p.status === 'recommended')) {
          p.status = 'archived';
        }
      }
    }
    const mod = findModuleById(prop.moduleId);
    if (mod) {
      const mp = mod.proposals || (mod.proposals = []);
      const mi = mp.findIndex((x) => x.id === prop.id);
      if (mi >= 0) mp[mi] = prop; else mp.unshift(prop);
      if (archiveOthersModId) {
        for (const p of mp) {
          if (p.id !== prop.id && (p.status === 'pending_review' || p.status === 'recommended')) p.status = 'archived';
        }
      }
      mod.pendingProposalCount = mp.filter((p) => p.status === 'pending_review' || p.status === 'recommended').length;
    }
    updatePendingProposalBadge();
  }
  function removeProposalLocal(pid, modId) {
    if (!S.data) return;
    S.data.proposals = (S.data.proposals || []).filter((x) => x.id !== pid);
    const mod = findModuleById(modId);
    if (mod) {
      mod.proposals = (mod.proposals || []).filter((x) => x.id !== pid);
      mod.pendingProposalCount = mod.proposals.filter((p) => p.status === 'pending_review' || p.status === 'recommended').length;
    }
    if (S.previewPropId === pid) {
      S.previewPropId = 0;
      if (S.frameReady) postTo3D({ type: 'studio_preview_proposal', proposal: null });
    }
    updatePendingProposalBadge();
  }

  function render3DPreviewBanner() {
    const bar = $('preview-banner');
    const mod = getSelected();
    if (!bar) return;
    if (!mod || mod.kind !== 'building' || S.mainTab !== 'buildings' || S.bldgView !== '3d' || !S.previewPropId) {
      bar.classList.remove('show');
      return;
    }
    const props = mod.proposals || [];
    const cur = S.previewPropId === -1
      ? { id: -1, title: S.propDraft.title || '新建草稿方案', authorName: S.data.viewer?.name || '' }
      : props.find((p) => p.id === S.previewPropId);
    if (!cur) { bar.classList.remove('show'); return; }
    const isDraftLive = cur.id === -1;
    $('preview-banner-txt').textContent = isDraftLive
      ? '🔍 草稿试看：「' + (cur.title || '新建方案') + '」（仅预览不修改正式版）'
      : '🔍 方案预览 #' + cur.id + '「' + cur.title + '」· ' + cur.authorName + '（不改正式版）';
    const sw = $('preview-banner-sw');
    sw.innerHTML = '';
    const liveBtn = document.createElement('button');
    liveBtn.type = 'button';
    liveBtn.textContent = '🏛️ 切回正式版';
    liveBtn.onclick = () => applyProposalPreview(mod, null);
    sw.appendChild(liveBtn);
    props.slice(0, 5).forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = p.id === S.previewPropId ? 'on' : '';
      b.textContent = '#' + p.id + ' ' + p.title.slice(0, 8);
      b.onclick = () => applyProposalPreview(mod, p);
      sw.appendChild(b);
    });
    bar.classList.add('show');
  }

  function applyProposalPreview(mod, prop, opts = {}) {
    if (!mod) return;
    if (!prop) {
      S.previewPropId = 0;
      S.pendingPreviewProp = null;
      if (S.frameReady) postTo3D({ type: 'studio_preview_proposal', proposal: null });
      render3DPreviewBanner();
      renderSide();
      return;
    }
    S.previewPropId = prop.id;
    if (mod.kind === 'building') {
      S.mainTab = 'buildings';
      S.bldgView = '3d';
      if (mod.campus && mod.campus !== S.campus) S.campus = mod.campus;
      const msg = {
        type: 'studio_preview_proposal',
        forceFocus: !!opts.forceFocus,
        proposal: {
          id: prop.id,
          title: prop.title,
          authorName: prop.authorName || '',
          status: prop.status || 'pending_review',
          tag: prop.tag || '',
          campus: mod.campus,
          x: mod.x,
          z: mod.z,
          tpKey: mod.tpKey || '',
          visualOverrides: (prop.payload && prop.payload.visualOverrides) || {},
        },
      };
      syncStageViews();
      if (!S.frameMounted || !S.frameReady) {
        S.pendingPreviewProp = msg;
        ensure3DFrame(false, { id: mod.id, campus: mod.campus, x: mod.x, z: mod.z, tpKey: mod.tpKey || '' });
      } else {
        postTo3D({ type: 'studio_set_play_mode', play: false, campus: mod.campus, tpKey: mod.tpKey || '' });
        postTo3D(msg);
      }
      render3DPreviewBanner();
    }
    renderSide();
  }

  function jumpToProposalPreview(prop) {
    const mod = findModuleById(prop.moduleId);
    if (!mod) return toast('未找到该方案对应的模块');
    S.selectedId = mod.id;
    S.activePhotoId = '';
    S.photoTab = 'all';
    S.selectedTag = '';
    cancelPinning();
    if (mod.kind === 'building') {
      S.mainTab = 'buildings';
      S.bldgView = '3d';
      if (mod.campus !== S.campus) {
        S.campus = mod.campus;
        $('campus-seg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.campus === S.campus));
      }
      applyProposalPreview(mod, prop, { forceFocus: true });
      toast('👁️ 已进入 3D 同屏对比预览（不改正式版）');
    } else {
      S.mainTab = 'systems';
      S.sysView = 'cards';
      S.previewPropId = prop.id;
      syncStageViews();
      renderSystemsBoard();
      renderSide();
      toast('👁️ 已定位至「' + mod.name + '」多方案参数对比表');
    }
  }

  async function doReviewProposal(prop, nextStatus, reviewNote) {
    if (nextStatus === 'adopted') {
      if (!confirm('确认正式采纳上线方案 #' + prop.id + '「' + prop.title + '」？\\n同模块其余待审并行方案将自动保留到「备选方案库」不丢失。')) return;
    }
    try {
      const r = await api('/api/studio-cloud/proposals/' + prop.id, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'review', status: nextStatus, reviewNote: reviewNote || '', archiveOthers: true }),
      });
      syncProposalInLocalState(r.proposal, (nextStatus === 'adopted' && r.archivedOthers > 0) ? prop.moduleId : '');
      if (S.mainTab === 'reviews') renderReviewBoard();
      else if (S.mainTab === 'buildings') renderMapPins();
      else renderSystemsBoard();
      renderSide();
      const lbl = (PROP_ST[nextStatus] && PROP_ST[nextStatus].short) || nextStatus;
      toast(nextStatus === 'adopted'
        ? ('✅ 已正式采纳并送入「📦 待发版检查台」' + (r.archivedOthers ? ('（其余 ' + r.archivedOthers + ' 套并行方案已存备选库）') : ''))
        : ('✅ 已标记为「' + lbl + '」'));
    } catch (e) { toast('❌ ' + e.message); }
  }

  function formatProposalChipsHtml(prop) {
    const chips = [];
    const pl = prop.payload || {};
    if (pl.visualOverrides) {
      const vo = pl.visualOverrides;
      if (vo.tintHex) chips.push('<span class="prop-chip vio"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + esc(vo.tintHex) + ';vertical-align:middle;margin-right:4px"></i>色调 ' + esc(vo.tintHex) + '</span>');
      if (vo.heightScale && Number(vo.heightScale) !== 1) chips.push('<span class="prop-chip vio">高度 ' + Math.round(Number(vo.heightScale) * 100) + '%</span>');
      if (vo.ambiance && vo.ambiance !== 'default') chips.push('<span class="prop-chip vio">' + esc(AMB_LABELS[vo.ambiance] || vo.ambiance) + '</span>');
      if (vo.signText) chips.push('<span class="prop-chip vio">招牌「' + esc(vo.signText) + '」</span>');
    }
    if (Array.isArray(pl.paramChanges) && pl.paramChanges.length) {
      for (const ch of pl.paramChanges) {
        chips.push('<span class="prop-chip vio">🎛️ ' + esc(ch.label || ch.key) + '：' + esc(ch.from) + esc(ch.unit || '') + ' → ' + esc(ch.to) + esc(ch.unit || '') + '</span>');
      }
    }
    if (prop.previewUrl) chips.push('<span class="prop-chip">🔗 独立预览</span>');
    return chips.length ? ('<div class="prop-chips">' + chips.join('') + '</div>') : '';
  }

  function renderReviewBoard() {
    if (!S.data) return;
    const v = S.data.viewer || {};
    const props = allProposals();
    $('review-board-title').textContent = v.isReviewer ? '📋 多方案审批与备选方案库' : '📋 我的共创方案与备选库';
    const filters = [
      { id: 'pending_review', label: '⏳ 待审批' },
      { id: 'recommended', label: '⭐ 推荐采纳' },
      { id: 'archived', label: '📦 备选方案库' },
      { id: 'adopted', label: '✅ 已采纳' },
      { id: 'changes_requested', label: '✏️ 需修改' },
      { id: 'draft', label: '📝 草稿' },
      { id: 'all', label: '全部' },
    ];
    const pillsBox = $('review-filter-pills');
    pillsBox.innerHTML = '';
    for (const f of filters) {
      const cnt = f.id === 'all' ? props.length : props.filter((p) => p.status === f.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill' + (S.reviewFilter === f.id ? ' on' : '');
      b.textContent = f.label + ' (' + cnt + ')';
      b.onclick = () => { S.reviewFilter = f.id; renderReviewBoard(); };
      pillsBox.appendChild(b);
    }

    const q = S.search.trim().toLowerCase();
    const list = props.filter((p) => {
      if (S.reviewFilter !== 'all' && p.status !== S.reviewFilter) return false;
      if (q) {
        const mod = findModuleById(p.moduleId);
        const hay = ((p.title || '') + ' ' + (p.summary || '') + ' ' + (p.authorName || '') + ' ' + (mod ? mod.name : '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const grid = $('review-grid');
    grid.innerHTML = '';
    if (!list.length) {
      grid.innerHTML = '<div style="color:var(--muted);padding:24px;grid-column:1/-1">当前筛选条件下暂无方案。你可以在任意建筑或玩法右侧点击「➕ 新建并行方案」开始共创（不改正式版）。</div>';
      return;
    }

    for (const p of list) {
      const mod = findModuleById(p.moduleId);
      const stMeta = PROP_ST[p.status] || { label: p.status };
      const campNames = { xueyuanlu: '学院路', shahe: '沙河', hangzhou: '国际', baimahu: '高研院' };
      const modLabel = mod
        ? (mod.kind === 'building' ? ('🏛️ ' + (campNames[mod.campus] || mod.campus) + ' · ' + mod.name) : ((mod.icon || '🎮') + ' 玩法 · ' + mod.name))
        : p.moduleId;
      const isOwner = Number(p.authorId) === Number(v.id);

      const card = document.createElement('div');
      card.className = 'prop-card ' + esc(p.status);
      card.innerHTML =
        '<div class="prop-hd">' +
          '<span class="p-st ' + esc(p.status) + '">' + esc(stMeta.label) + '</span>' +
          '<span class="prop-title">#' + p.id + ' ' + esc(p.title) + '</span>' +
        '</div>' +
        '<div class="prop-meta">' +
          '<span>' + esc(modLabel) + '</span>' +
          '<span>👤 ' + esc(p.authorName) + '</span>' +
          (p.tag ? '<span class="mini-tag">' + esc(p.tag) + '</span>' : '') +
        '</div>' +
        (p.summary ? '<div class="prop-sum">' + esc(p.summary) + '</div>' : '') +
        formatProposalChipsHtml(p) +
        (p.reviewNote ? '<div class="prop-rev-note">💬 ' + esc(p.reviewerName || '审批者') + '：' + esc(p.reviewNote) + '</div>' : '') +
        '<div class="row" style="margin-top:2px">' +
          '<button type="button" class="btn sm vio" data-rb-preview="' + p.id + '">👁️ 同屏对比预览</button>' +
          (isOwner && (p.status === 'draft' || p.status === 'changes_requested')
            ? '<button type="button" class="btn sm primary" data-rb-submit="' + p.id + '">🚀 提交审批</button>' : '') +
          (v.isReviewer && p.status !== 'draft' && p.status !== 'adopted'
            ? (p.status === 'archived'
                ? '<button type="button" class="btn sm primary" data-rb-act="pending_review" data-rb-id="' + p.id + '">🔄 从备选启用</button>'
                : '<button type="button" class="btn sm warn" data-rb-act="recommended" data-rb-id="' + p.id + '">⭐ 推荐</button>' +
                  '<button type="button" class="btn sm" data-rb-act="archived" data-rb-id="' + p.id + '">📦 存备选</button>' +
                  '<button type="button" class="btn sm bad" data-rb-act="changes_requested" data-rb-id="' + p.id + '">✏️ 退回</button>')
            : '') +
          (v.isAdmin && p.status !== 'draft' && p.status !== 'adopted'
            ? '<button type="button" class="btn sm ok" data-rb-act="adopted" data-rb-id="' + p.id + '">✅ 正式采纳</button>' : '') +
        '</div>';
      grid.appendChild(card);
    }

    grid.querySelectorAll('[data-rb-preview]').forEach((b) => {
      b.onclick = () => {
        const hit = props.find((x) => x.id === Number(b.dataset.rbPreview));
        if (hit) jumpToProposalPreview(hit);
      };
    });
    grid.querySelectorAll('[data-rb-submit]').forEach((b) => {
      b.onclick = async () => {
        const hit = props.find((x) => x.id === Number(b.dataset.rbSubmit));
        if (!hit) return;
        try {
          const r = await api('/api/studio-cloud/proposals/' + hit.id, { method: 'PATCH', body: JSON.stringify({ status: 'pending_review' }) });
          syncProposalInLocalState(r.proposal);
          renderReviewBoard();
          toast('🚀 已提交审批');
        } catch (err) { toast('❌ ' + err.message); }
      };
    });
    grid.querySelectorAll('[data-rb-act]').forEach((b) => {
      b.onclick = () => {
        const hit = props.find((x) => x.id === Number(b.dataset.rbId));
        if (!hit) return;
        const act = b.dataset.rbAct;
        let note = hit.reviewNote || '';
        if (act === 'changes_requested') {
          const typed = prompt('填写退回修改意见（给共创者参考）：', note);
          if (typed === null) return;
          note = typed;
        }
        doReviewProposal(hit, act, note);
      };
    });
  }

  function isPlannedTask(t) {
    if (!t) return false;
    const c = String(t.content || '');
    return c.includes('[已列入共创计划') || c.includes('[已入库实拍计划');
  }
  function getActivePlannedTasks(mod) {
    return (mod && Array.isArray(mod.tasks) ? mod.tasks : []).filter(
      (t) => (t.status === 'open' || t.status === 'in_progress') && isPlannedTask(t)
    );
  }
  function updateContentPendingBadge() {
    const el = $('content-pending-cnt');
    if (!el || !S.contentData) return;
    const cnt = (S.contentData.proposals || []).filter((p) => p.status === 'pending_review' || p.status === 'recommended').length;
    el.textContent = String(cnt);
    el.classList.toggle('hidden', cnt === 0);
  }
  async function loadContentData(force = false) {
    if (S.contentLoading) return;
    if (S.contentData && !force) return;
    S.contentLoading = true;
    if (S.mainTab === 'content') renderContentBoard();
    try {
      S.contentData = await api('/api/studio-cloud/content');
      updateContentPendingBadge();
    } catch (err) {
      if (S.mainTab === 'content') toast('❌ 加载内容共创失败：' + err.message);
    } finally {
      S.contentLoading = false;
      if (S.mainTab === 'content') {
        renderContentBoard();
        renderSide();
      }
    }
  }

  function renderContentBoard() {
    const pillsBox = $('content-sub-pills');
    const body = $('content-stage-body');
    if (!pillsBox || !body) return;
    const cd = S.contentData;
    const allProps = (cd && Array.isArray(cd.proposals)) ? cd.proposals : [];
    const cntPend = (k) => allProps.filter((p) => p.kind === k && (p.status === 'pending_review' || p.status === 'recommended')).length;
    const subDefs = [
      ['npc', '💬 NPC 对话', (cd?.npcs?.length || 0), cntPend('npc')],
      ['kb', '📚 肖肖知识库', (cd?.kb?.length || 0), cntPend('kb')],
      ['event', '📌 校园活动', (cd?.events?.length || 0), cntPend('event')],
    ];
    pillsBox.innerHTML = '';
    for (const [k, lbl, liveN, pendN] of subDefs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill' + (S.contentSub === k ? ' on' : '');
      b.textContent = lbl + ' (' + liveN + '在线' + (pendN ? ' · ' + pendN + '待审' : '') + ')';
      b.onclick = () => { S.contentSub = k; renderContentBoard(); renderSide(); };
      pillsBox.appendChild(b);
    }
    if (S.contentLoading && !cd) {
      body.innerHTML = '<div style="color:var(--muted);padding:16px">⏳ 正在加载内容共创数据…</div>';
      return;
    }
    if (!cd) {
      body.innerHTML = '<div style="color:var(--muted);padding:16px">暂无数据，请刷新重试。</div>';
      return;
    }
    const v = S.data?.viewer || {};
    const q = S.search.trim().toLowerCase();
    const kind = S.contentSub;
    const props = allProps.filter((p) => {
      if (p.kind !== kind) return false;
      if (!q) return true;
      const hay = (p.title + ' ' + p.summary + ' ' + p.authorName + ' ' + JSON.stringify(p.payload || {})).toLowerCase();
      return hay.includes(q);
    });

    const propCardsHtml = props.length
      ? '<div class="content-grid">' + props.map((p) => {
          const stMeta = PROP_ST[p.status] || { label: p.status };
          const isOwner = Number(p.authorId) === Number(v.id);
          const pl = p.payload || {};
          let bodyTxt = '';
          if (p.kind === 'npc') {
            bodyTxt = '📍 片区：' + (pl.zone || '-') + (pl.npc ? ' · NPC：' + pl.npc : '') + '\\n💬 「' + (pl.line || '') + '」';
          } else if (p.kind === 'kb') {
            bodyTxt = '🏷️ 分类：' + (pl.category || '校园常识') + (pl.tags ? ' · 标签：' + pl.tags : '') + '\\n' + (pl.content || '');
          } else {
            bodyTxt = '📍 地点：' + (pl.zone || '校园') + (pl.timeText ? ' · 时间：' + pl.timeText : '') + (pl.organizer ? ' · 主办：' + pl.organizer : '') + '\\n' + (pl.desc || '');
          }
          return '<div class="content-card">' +
            '<div class="prop-hd"><span class="p-st ' + esc(p.status) + '">' + esc(stMeta.label) + '</span><span class="prop-title">#' + p.id + ' ' + esc(p.title) + '</span></div>' +
            '<div class="prop-meta"><span>👤 ' + esc(p.authorName) + '</span></div>' +
            '<div class="content-quote">' + esc(bodyTxt) + '</div>' +
            (p.summary ? '<div class="prop-sum">说明：' + esc(p.summary) + '</div>' : '') +
            (p.reviewNote ? '<div class="prop-rev-note">💬 ' + esc(p.reviewerName || '审批者') + '：' + esc(p.reviewNote) + '</div>' : '') +
            '<div class="row">' +
              (isOwner && (p.status === 'draft' || p.status === 'changes_requested')
                ? '<button type="button" class="btn sm primary" data-cp-sub="' + p.id + '">🚀 提交审批</button>' +
                  '<button type="button" class="btn sm bad" data-cp-del="' + p.id + '">删</button>'
                : (v.isAdmin ? '<button type="button" class="btn sm bad" data-cp-del="' + p.id + '">删</button>' : '')) +
            '</div>' +
            (v.isReviewer && p.status !== 'draft' && p.status !== 'adopted'
              ? '<div class="row" style="margin-top:2px">' +
                  '<input class="fld" style="flex:1;padding:4px 7px;font-size:11px" data-cp-rnote="' + p.id + '" value="' + esc(p.reviewNote || '') + '" placeholder="审批意见…">' +
                  (p.status === 'archived'
                    ? '<button type="button" class="btn sm primary" data-cp-rev="pending_review" data-cp-id="' + p.id + '">🔄 启用</button>'
                    : '<button type="button" class="btn sm warn" data-cp-rev="recommended" data-cp-id="' + p.id + '">⭐ 推荐</button>' +
                      '<button type="button" class="btn sm" data-cp-rev="archived" data-cp-id="' + p.id + '">📦 备选</button>' +
                      '<button type="button" class="btn sm bad" data-cp-rev="changes_requested" data-cp-id="' + p.id + '">✏️ 退回</button>') +
                  (v.isAdmin ? '<button type="button" class="btn sm ok" data-cp-rev="adopted" data-cp-id="' + p.id + '">✅ 采纳并发布上线</button>' : '') +
                '</div>'
              : '') +
          '</div>';
        }).join('') + '</div>'
      : '<div style="font-size:12px;color:var(--muted);padding:6px 2px">当前分类暂无待审/历史共创提案，欢迎在右侧提交第一条！</div>';

    let liveHtml = '';
    if (kind === 'npc') {
      const list = (cd.npcs || []).filter((x) => !q || (x.zoneName + ' ' + x.zone + ' ' + x.npc + ' ' + x.line).toLowerCase().includes(q));
      liveHtml = list.length
        ? '<div class="content-grid">' + list.slice(0, 60).map((x) =>
            '<div class="content-card live-item">' +
              '<div class="prop-meta"><span class="mini-tag">' + esc(x.zoneName || x.zone) + '</span>' + (x.npc ? '<b>' + esc(x.npc) + '</b>' : '') + '</div>' +
              '<div class="content-quote">' + esc(x.line) + '</div>' +
            '</div>'
          ).join('') + '</div>'
        : '<div style="font-size:12px;color:var(--muted)">暂无匹配的线上 NPC 台词</div>';
    } else if (kind === 'kb') {
      const list = (cd.kb || []).filter((x) => !q || (x.category + ' ' + x.title + ' ' + x.content + ' ' + x.tags).toLowerCase().includes(q));
      liveHtml = list.length
        ? '<div class="content-grid">' + list.slice(0, 60).map((x) =>
            '<div class="content-card live-item">' +
              '<div class="prop-hd"><span class="mini-tag">' + esc(x.category) + '</span><span class="prop-title">' + esc(x.title) + '</span></div>' +
              '<div class="content-quote">' + esc(x.content) + '</div>' +
              (x.tags ? '<div style="font-size:11px;color:var(--muted)">标签：' + esc(x.tags) + '</div>' : '') +
            '</div>'
          ).join('') + '</div>'
        : '<div style="font-size:12px;color:var(--muted)">暂无匹配的肖肖知识库词条</div>';
    } else {
      const list = (cd.events || []).filter((x) => !q || (x.title + ' ' + x.venue + ' ' + x.description).toLowerCase().includes(q));
      liveHtml = list.length
        ? '<div class="content-grid">' + list.slice(0, 40).map((x) =>
            '<div class="content-card live-item">' +
              '<div class="prop-hd"><span class="mini-tag">' + (x.campus === 'shahe' ? '沙河' : (x.campus === 'hangzhou' ? '国际' : (x.campus === 'baimahu' ? '高研院' : '学院路'))) + '</span><span class="prop-title">' + esc(x.title) + '</span></div>' +
              '<div style="font-size:11.5px;color:#9fc6e4">📍 ' + esc(x.venue || '') + ' · 📅 ' + esc(x.eventDate || '') + ' ' + esc(x.timeRange || '') + '</div>' +
              (x.description ? '<div class="content-quote">' + esc(x.description) + '</div>' : '') +
            '</div>'
          ).join('') + '</div>'
        : '<div style="font-size:12px;color:var(--muted)">暂无已上线活动</div>';
    }

    body.innerHTML =
      '<div class="content-sec-hd"><span class="content-sec-title">📝 共创提案队列（' + props.length + '）</span><span class="content-sec-line"></span></div>' +
      propCardsHtml +
      '<div class="content-sec-hd" style="margin-top:8px"><span class="content-sec-title">🌐 当前线上正式词条（只读对照）</span><span class="content-sec-line"></span></div>' +
      liveHtml;

    body.querySelectorAll('[data-cp-sub]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api('/api/studio-cloud/content/proposals/' + Number(b.dataset.cpSub), { method: 'PATCH', body: JSON.stringify({ status: 'pending_review' }) });
          toast('🚀 内容提案已提交审批');
          await loadContentData(true);
        } catch (err) { toast('❌ ' + err.message); }
      };
    });
    body.querySelectorAll('[data-cp-del]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('确认删除这条内容提案吗？')) return;
        try {
          await api('/api/studio-cloud/content/proposals/' + Number(b.dataset.cpDel), { method: 'DELETE' });
          toast('已删除内容提案');
          await loadContentData(true);
        } catch (err) { toast('❌ ' + err.message); }
      };
    });
    body.querySelectorAll('[data-cp-rev]').forEach((b) => {
      b.onclick = async () => {
        const pid = Number(b.dataset.cpId);
        const st = b.dataset.cpRev;
        const noteEl = body.querySelector('[data-cp-rnote="' + pid + '"]');
        const reviewNote = noteEl ? noteEl.value.trim() : '';
        if (st === 'adopted' && !confirm('确认采纳这条内容提案并直接发布上线吗？')) return;
        b.disabled = true;
        try {
          const r = await api('/api/studio-cloud/content/proposals/' + pid, {
            method: 'PATCH',
            body: JSON.stringify({ action: 'review', status: st, reviewNote }),
          });
          toast(st === 'adopted' ? (r.published ? '✅ 已采纳并直接发布上线！' : '✅ 已采纳') : '✅ 审批状态已更新');
          await loadContentData(true);
        } catch (err) {
          toast('❌ ' + err.message);
          b.disabled = false;
        }
      };
    });
  }

  function renderContentSide() {
    const kind = S.contentSub;
    const zones = (S.contentData && Array.isArray(S.contentData.npcZones)) ? S.contentData.npcZones : [];
    const zoneOpts = zones.length
      ? zones.map((z) => '<option value="' + esc(z.id) + '">' + esc(z.name) + (z.desc ? '（' + esc(z.desc) + '）' : '') + '</option>').join('')
      : '<option value="green_garden">绿园</option><option value="main_building">主楼片区</option><option value="library">图书馆片区</option><option value="canteen">食堂片区</option><option value="dorm">宿舍片区</option>';
    let fieldsHtml = '';
    if (kind === 'npc') {
      fieldsHtml =
        '<div style="font-size:12px;color:#9fc6e4">所属片区 *</div>' +
        '<select id="cp-npc-zone" class="fld">' + zoneOpts + '</select>' +
        '<div style="font-size:12px;color:#9fc6e4">NPC 称呼（选填）</div>' +
        '<input id="cp-npc-name" class="fld" maxlength="32" placeholder="如：绿园晨读同学 / 图书馆管理员">' +
        '<div style="font-size:12px;color:#9fc6e4">NPC 对话台词 *</div>' +
        '<textarea id="cp-npc-line" class="fld" rows="4" maxlength="260" placeholder="写一句自然有趣的北航校园台词（2～260字）…"></textarea>';
    } else if (kind === 'kb') {
      fieldsHtml =
        '<div style="font-size:12px;color:#9fc6e4">知识分类</div>' +
        '<input id="cp-kb-cat" class="fld" maxlength="30" value="校园常识" placeholder="如：食堂美食 / 教学楼指南 / 校史科普">' +
        '<div style="font-size:12px;color:#9fc6e4">主题标题 *</div>' +
        '<input id="cp-kb-title" class="fld" maxlength="100" placeholder="如：合一厅二层特色窗口推荐">' +
        '<div style="font-size:12px;color:#9fc6e4">详细内容 *</div>' +
        '<textarea id="cp-kb-content" class="fld" rows="5" maxlength="1200" placeholder="填写准确实用的校园知识，采纳后肖肖学姐 AI 将自动引用…"></textarea>' +
        '<div style="font-size:12px;color:#9fc6e4">检索标签（选填，逗号分隔）</div>' +
        '<input id="cp-kb-tags" class="fld" maxlength="120" placeholder="如：食堂, 合一厅, 美食">';
    } else {
      fieldsHtml =
        '<div style="font-size:12px;color:#9fc6e4">活动标题 *</div>' +
        '<input id="cp-ev-title" class="fld" maxlength="60" placeholder="如：北航航模协会草坪飞行日">' +
        '<div style="font-size:12px;color:#9fc6e4">地点 / 建筑名 *</div>' +
        '<input id="cp-ev-zone" class="fld" maxlength="40" value="知行北楼" placeholder="如：绿园 / 晨兴音乐厅 / 沙河操场">' +
        '<div style="font-size:12px;color:#9fc6e4">活动时间（选填）</div>' +
        '<input id="cp-ev-time" class="fld" maxlength="60" placeholder="如：2026-12-10 14:00-16:00">' +
        '<div style="font-size:12px;color:#9fc6e4">主办方 / 社团（选填）</div>' +
        '<input id="cp-ev-org" class="fld" maxlength="50" placeholder="如：北航学生航模协会">' +
        '<div style="font-size:12px;color:#9fc6e4">活动简介 *</div>' +
        '<textarea id="cp-ev-desc" class="fld" rows="4" maxlength="600" placeholder="填写活动亮点、面向人群与参与方式…"></textarea>';
    }
    const titMap = { npc: '💬 新增 NPC 对话台词', kb: '📚 补充肖肖知识库词条', event: '📌 起草校园活动提案' };
    $('side-body').innerHTML =
      '<div class="b-head"><div class="b-title-wrap"><h2 class="b-title">' + titMap[kind] + '</h2><div class="b-sub">提交后进入左侧提案队列，经总管理员「采纳并发布上线」后即刻在校园生效（+30s 弹跳奖励）。</div></div></div>' +
      '<div class="prop-box" style="gap:8px">' +
        fieldsHtml +
        '<div style="font-size:12px;color:#9fc6e4">给审批者的备注（选填）</div>' +
        '<input id="cp-summary" class="fld" maxlength="400" placeholder="可补充灵感来源或核实链接…">' +
        '<div class="row" style="justify-content:flex-end;margin-top:4px">' +
          '<button type="button" class="btn sm" id="btn-cp-draft">📝 存个人草稿</button>' +
          '<button type="button" class="btn sm primary" id="btn-cp-submit">🚀 提交审批</button>' +
        '</div>' +
      '</div>';

    const sendContentProp = async (status) => {
      const payload = { kind, status, summary: ($('cp-summary')?.value || '').trim() };
      if (kind === 'npc') {
        payload.zone = ($('cp-npc-zone')?.value || '').trim();
        payload.npc = ($('cp-npc-name')?.value || '').trim();
        payload.line = ($('cp-npc-line')?.value || '').trim();
      } else if (kind === 'kb') {
        payload.category = ($('cp-kb-cat')?.value || '').trim();
        payload.title = ($('cp-kb-title')?.value || '').trim();
        payload.content = ($('cp-kb-content')?.value || '').trim();
        payload.tags = ($('cp-kb-tags')?.value || '').trim();
      } else {
        payload.title = ($('cp-ev-title')?.value || '').trim();
        payload.zone = ($('cp-ev-zone')?.value || '').trim();
        payload.timeText = ($('cp-ev-time')?.value || '').trim();
        payload.organizer = ($('cp-ev-org')?.value || '').trim();
        payload.desc = ($('cp-ev-desc')?.value || '').trim();
      }
      try {
        await api('/api/studio-cloud/content/proposals', { method: 'POST', body: JSON.stringify(payload) });
        toast(status === 'draft' ? '📝 已保存个人草稿' : '🚀 内容提案已提交审批');
        await loadContentData(true);
      } catch (err) { toast('❌ ' + err.message); }
    };
    const bd = $('btn-cp-draft'); if (bd) bd.onclick = () => sendContentProp('draft');
    const bs = $('btn-cp-submit'); if (bs) bs.onclick = () => sendContentProp('pending_review');
  }

  // ---------- 主模式与左右视图切换 ----------
  function syncStageViews() {
    const isBldg = S.mainTab === 'buildings';
    const isSys = S.mainTab === 'systems';
    const isContent = S.mainTab === 'content';
    const isRev = S.mainTab === 'reviews';
    $('main-tab-seg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.mainTab));
    $('campus-seg').classList.toggle('hidden', !isBldg);
    $('btn-only-gaps').classList.toggle('hidden', !isBldg);
    $('stage-float-bar').classList.toggle('hidden', isRev || isContent);
    $('bldg-view-seg').classList.toggle('hidden', !isBldg);
    $('sys-view-seg').classList.toggle('hidden', !isSys);
    $('search-input').placeholder = isBldg ? '搜建筑名…' : (isSys ? '搜玩法 / 功能…' : (isContent ? '搜 NPC / 知识库 / 活动…' : '搜方案 / 模块 / 作者…'));

    const show2D = isBldg && S.bldgView === '2d';
    const show3D = (isBldg && S.bldgView === '3d') || (isSys && S.sysView === 'play');
    const showSys = isSys && S.sysView === 'cards';

    $('map-viewport').style.display = show2D ? '' : 'none';
    $('view3d-wrap').classList.toggle('show', show3D);
    $('sys-board').classList.toggle('show', showSys);
    $('review-board').classList.toggle('show', isRev);
    $('content-board').classList.toggle('show', isContent);

    $('bldg-view-seg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.bldgView));
    $('sys-view-seg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.sv === S.sysView));

    const mod = getSelected();
    const canFocus = isBldg && S.bldgView === '3d' && mod && mod.kind === 'building';
    $('btn-focus-3d').classList.toggle('hidden', !canFocus);
    if (canFocus) $('btn-focus-3d').textContent = '🎯 聚焦「' + mod.name + '」';
    $('view3d-tip').textContent = isBldg
      ? '左键点击任意建筑即可选中修改 · 拖拽旋转 · 右键平移 · 滚轮缩放'
      : '🎮 自由试玩模式：可直接体验玩法，右侧随时提调参与改进建议';

    render3DPreviewBanner();
    if (show2D) setTimeout(fitMap, 20);
    if (showSys) renderSystemsBoard();
    if (isRev) renderReviewBoard();
    if (isContent) {
      if (!S.contentData) loadContentData(false);
      else renderContentBoard();
    }
  }

  function open3DForBuilding(mod, camPose = null, pitchHint = 'eye') {
    S.mainTab = 'buildings';
    S.bldgView = '3d';
    if (mod && mod.campus && mod.campus !== S.campus) S.campus = mod.campus;
    syncStageViews();
    const spec = mod
      ? {
          id: mod.id,
          campus: mod.campus,
          x: mod.x,
          z: mod.z,
          tpKey: mod.tpKey || '',
          camX: camPose && Number.isFinite(camPose.x) ? camPose.x : undefined,
          camZ: camPose && Number.isFinite(camPose.z) ? camPose.z : undefined,
          pitchHint,
        }
      : { campus: S.campus };
    ensure3DFrame(false, spec);
  }

  function openPlayForSystem(mod) {
    S.mainTab = 'systems';
    S.sysView = 'play';
    syncStageViews();
    ensure3DFrame(true, {
      campus: (mod && mod.previewCampus) || 'xueyuanlu',
      tpKey: (mod && mod.previewTp) || '',
    });
  }

  // ---------- 2D 校园地图渲染 ----------
  function campusBuildings(cid = S.campus) {
    return (S.data?.buildings || []).filter((b) => b.campus === cid);
  }
  function updateGapCounter() {
    const list = campusBuildings();
    const gaps = list.filter((b) => b.health && (b.health.level === 'missing' || b.health.level === 'low')).length;
    $('gap-cnt').textContent = String(gaps);
    $('btn-only-gaps').classList.toggle('on', S.onlyGaps);
  }

  function filteredBuildings() {
    const q = S.search.trim().toLowerCase();
    return campusBuildings().filter((b) => {
      if (S.onlyGaps && b.health && b.health.level === 'good') return false;
      if (q && !b.name.toLowerCase().includes(q) && !(b.desc || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderMapPins() {
    updateGapCounter();
    const box = $('map-pins');
    box.innerHTML = '';
    for (const b of filteredBuildings()) {
      const [px, py] = worldToPx(b.x, b.z);
      const lvl = (b.health && b.health.level) || (b.photos.length === 0 ? 'missing' : (b.photos.length <= 2 ? 'low' : 'good'));
      const d = document.createElement('div');
      d.className = 'pin' + (b.id === S.selectedId ? ' sel' : '') + (lvl !== 'good' ? (' hl-' + lvl) : '');
      d.style.left = px + 'px';
      d.style.top = py + 'px';
      const propCnt = (b.proposals || []).length;
      const planCnt = getActivePlannedTasks(b).length;
      d.innerHTML =
        '<span class="dot h-' + lvl + '"></span>' +
        '<span>' + esc(b.name) + '</span>' +
        '<span class="cnt' + (b.photos.length === 0 ? ' zero' : '') + '">' + (b.photos.length === 0 ? '缺图' : b.photos.length) + '</span>' +
        (planCnt ? '<span class="cnt plan">·🔧' + planCnt + '修</span>' : '') +
        (propCnt ? '<span class="cnt" style="color:#d6b8ff">·' + propCnt + '案</span>' : '');
      d.onclick = (e) => {
        e.stopPropagation();
        if (S.pinningPhotoId) return;
        selectModule(b.id);
      };
      box.appendChild(d);
    }
    renderPoseOverlay();
  }

  function renderPoseOverlay() {
    const svg = $('map-svg'), dots = $('map-cam-dots');
    svg.innerHTML = '';
    dots.innerHTML = '';
    const mod = getSelected();
    if (!mod || mod.kind !== 'building' || mod.campus !== S.campus) return;
    const [w, h] = curMapSize();
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    const drawArrow = (x1, y1, x2, y2, color, dash = '') => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1); line.setAttribute('y1', y1);
      line.setAttribute('x2', x2); line.setAttribute('y2', y2);
      line.setAttribute('stroke', color); line.setAttribute('stroke-width', '3');
      if (dash) line.setAttribute('stroke-dasharray', dash);
      svg.appendChild(line);
    };
    mod.photos.forEach((ph, idx) => {
      if (!ph.cameraPose || !Number.isFinite(ph.cameraPose.x)) return;
      const [px1, py1] = worldToPx(ph.cameraPose.x, ph.cameraPose.z);
      const [px2, py2] = worldToPx(ph.cameraPose.targetX, ph.cameraPose.targetZ);
      const active = ph.id === S.activePhotoId;
      drawArrow(px1, py1, px2, py2, active ? '#f5b841' : '#3db4f2');
      const c = document.createElement('div');
      c.className = 'cam-dot' + (active ? ' active' : '');
      c.style.left = px1 + 'px';
      c.style.top = py1 + 'px';
      c.textContent = String(idx + 1);
      dots.appendChild(c);
    });
    if (S.pinDraft) {
      drawArrow(S.pinDraft.px1, S.pinDraft.py1, S.pinDraft.px2, S.pinDraft.py2, '#f5b841', '5 4');
    }
  }

  function switchCampus(cid) {
    S.campus = cid;
    $('campus-seg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.campus === cid));
    const curSel = getSelected();
    if (curSel && curSel.kind === 'building' && curSel.campus !== cid) S.selectedId = '';
    const img = $('map-img');
    img.onload = () => { fitMap(); renderMapPins(); };
    img.src = '/api/studio-cloud/minimap/' + cid;
    if (img.complete && img.naturalWidth > 0) { fitMap(); renderMapPins(); }
    if (S.bldgView === '3d' && S.frameMounted) {
      ensure3DFrame(false, { campus: cid });
    }
    renderSide();
  }

  // ---------- 玩法与功能模块板渲染 ----------
  function renderSystemsBoard() {
    if (!S.data) return;
    const groups = S.data.systemGroups || [];
    const systems = S.data.systems || [];
    const pillsBox = $('sys-group-pills');
    pillsBox.innerHTML = '';
    const addPill = (id, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill' + (S.sysGroup === id ? ' on' : '');
      b.textContent = label;
      b.onclick = () => { S.sysGroup = id; renderSystemsBoard(); };
      pillsBox.appendChild(b);
    };
    addPill('all', '全部 (' + systems.length + ')');
    for (const g of groups) {
      const n = systems.filter((s) => s.group === g.id).length;
      addPill(g.id, (g.icon ? g.icon + ' ' : '') + g.title + ' (' + n + ')');
    }

    const q = S.search.trim().toLowerCase();
    const list = systems.filter((s) => {
      if (S.sysGroup !== 'all' && s.group !== S.sysGroup) return false;
      if (q && !s.name.toLowerCase().includes(q) && !(s.desc || '').toLowerCase().includes(q) && !(s.needs || '').toLowerCase().includes(q)) return false;
      return true;
    });

    const container = $('sys-grid');
    container.innerHTML = '';
    if (!list.length) {
      container.innerHTML = '<div style="color:var(--muted);padding:20px">没有匹配的玩法模块</div>';
      return;
    }

    // 按大板块分组渲染，每个大类独立成区并用清晰横线分隔
    const groupOrder = groups.map((g) => ({ id: g.id, icon: g.icon || '🎮', title: g.title || g.id }));
    const knownIds = new Set(groupOrder.map((g) => g.id));
    for (const s of list) {
      if (!knownIds.has(s.group)) {
        knownIds.add(s.group);
        groupOrder.push({ id: s.group, icon: '🧩', title: s.group || '其他模块' });
      }
    }

    for (const grp of groupOrder) {
      const items = list.filter((s) => s.group === grp.id);
      if (!items.length) continue;
      const sec = document.createElement('section');
      sec.className = 'sys-section';
      sec.innerHTML =
        '<div class="sys-sec-hd">' +
          '<span class="sys-sec-title">' + esc(grp.icon) + ' ' + esc(grp.title) + '</span>' +
          '<span class="sys-sec-cnt">' + items.length + ' 项</span>' +
          '<span class="sys-sec-line"></span>' +
        '</div>';
      const subGrid = document.createElement('div');
      subGrid.className = 'sys-grid';
      for (const s of items) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'sys-card' + (s.id === S.selectedId ? ' sel' : '');
        card.innerHTML =
          '<div class="sys-card-hd">' +
            '<span class="sys-card-ico">' + esc(s.icon || '🎮') + '</span>' +
            '<span class="sys-card-name">' + esc(s.name) + '</span>' +
          '</div>' +
          '<div class="sys-card-desc">' + esc(s.desc) + '</div>' +
          '<div class="sys-card-need">💡 ' + esc(s.needs) + '</div>' +
          '<div class="sys-card-ft">' +
            (getActivePlannedTasks(s).length ? '<span class="mini-tag plan">🔧 ' + getActivePlannedTasks(s).length + ' 条待修计划</span>' : '') +
            ((s.links && s.links.length) ? '<span class="mini-tag" style="color:#8cd8ff">🕸️ ' + s.links.length + ' 联动</span>' : '') +
            (s.params.length ? '<span class="mini-tag vio">🎛️ ' + s.params.length + ' 项可调参</span>' : '') +
            ((s.proposals && s.proposals.length) ? '<span class="mini-tag vio">🔀 ' + s.proposals.length + ' 套方案</span>' : '') +
            (s.photos.length ? '<span class="mini-tag">📷 ' + s.photos.length + ' 图</span>' : '') +
            (s.openTaskCount ? '<span class="mini-tag warn">📝 ' + s.openTaskCount + ' 条待办</span>' : '') +
          '</div>';
        card.onclick = () => selectModule(s.id);
        subGrid.appendChild(card);
      }
      sec.appendChild(subGrid);
      container.appendChild(sec);
    }
  }

  // ---------- 选中模块（建筑或玩法） ----------
  function selectModule(id, opts = {}) {
    S.selectedId = id;
    S.previewPropId = 0;
    S.pendingPreviewProp = null;
    S.propComposerOpen = false;
    S.activePhotoId = '';
    S.photoTab = 'all';
    S.selectedTag = '';
    cancelPinning();
    if (S.frameReady) postTo3D({ type: 'studio_preview_proposal', proposal: null });
    const mod = getSelected();
    if (mod && mod.kind === 'building') {
      if (S.mainTab !== 'buildings') S.mainTab = 'buildings';
      if (mod.campus !== S.campus) {
        S.campus = mod.campus;
        $('campus-seg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.campus === S.campus));
        const img = $('map-img');
        img.onload = () => { fitMap(); renderMapPins(); };
        img.src = '/api/studio-cloud/minimap/' + S.campus;
      }
      if (S.bldgView === '3d' && !opts.skipFocus3D) {
        ensure3DFrame(false, { id: mod.id, campus: mod.campus, x: mod.x, z: mod.z, tpKey: mod.tpKey || '' });
      }
    } else if (mod && mod.kind === 'system') {
      if (S.mainTab !== 'systems') S.mainTab = 'systems';
    }
    syncStageViews();
    if (S.mainTab === 'buildings') renderMapPins();
    else renderSystemsBoard();
    renderSide();
  }

  // ---------- 2D 标定拍摄方位 ----------
  function startPinning(pid) {
    if (S.bldgView !== '2d') {
      S.bldgView = '2d';
      syncStageViews();
    }
    S.pinningPhotoId = pid;
    S.activePhotoId = pid;
    $('map-viewport').classList.add('pinning');
    $('pin-banner').classList.add('show');
    renderPoseOverlay();
  }
  function cancelPinning() {
    S.pinningPhotoId = '';
    S.pinDraft = null;
    $('map-viewport').classList.remove('pinning');
    $('pin-banner').classList.remove('show');
    renderPoseOverlay();
  }

  // ---------- 图片压缩与上传 ----------
  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(String(reader.result));
        img.onload = () => {
          const maxSide = 1600;
          let w = img.naturalWidth, h = img.naturalHeight;
          if (w > maxSide || h > maxSide) {
            const sc = maxSide / Math.max(w, h);
            w = Math.round(w * sc); h = Math.round(h * sc);
          }
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', 0.86));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadFilesToSelected(fileList) {
    const mod = getSelected();
    if (!mod) return toast('请先选一栋建筑或一个玩法模块');
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/')).slice(0, 8);
    if (!files.length) return;
    toast('正在上传 ' + files.length + ' 张照片…');
    try {
      const photos = [];
      for (const f of files) photos.push({ dataUrl: await fileToDataUrl(f), origName: f.name, pitchHint: 'eye' });
      const r = await api('/api/studio-cloud/modules/' + encodeURIComponent(mod.id) + '/photos', {
        method: 'POST',
        body: JSON.stringify({ photos }),
      });
      const added = (r.added || []).map((p) => ({ ...p, isBase: false }));
      mod.photos.push(...added);
      recomputeHealthLocal(mod);
      if (S.mainTab === 'buildings') renderMapPins(); else renderSystemsBoard();
      renderSide();
      toast('✅ 已上传 ' + added.length + ' 张照片');
    } catch (e) {
      toast('❌ ' + e.message);
    }
  }

  function recomputeHealthLocal(mod) {
    if (!mod || mod.kind !== 'building') return;
    const total = mod.photos.length;
    const baseCount = mod.photos.filter((p) => p.isBase).length;
    const contribCount = total - baseCount;
    const posedCount = mod.photos.filter((p) => p.cameraPose && Number.isFinite(p.cameraPose.x)).length;
    if (total === 0) {
      mod.health = { level: 'missing', label: '缺实拍素材', hint: '还没有任何参考照片，欢迎上传正面 / 侧面 / 入口实拍', baseCount, contribCount, posedCount };
    } else if (total <= 2) {
      mod.health = { level: 'low', label: '素材偏少', hint: '目前仅 ' + total + ' 张参考图，建议补拍侧面、背面或入口细节', baseCount, contribCount, posedCount };
    } else {
      mod.health = { level: 'good', label: mod.status === 'draft' ? '有图待建' : (mod.status === 'wip' ? '精修中' : '素材较齐'), hint: '已有 ' + total + ' 张参考图（' + posedCount + ' 张已标方位）· 可对照 3D 继续精修', baseCount, contribCount, posedCount };
    }
  }

  // ---------- 右侧修改工作区渲染 ----------
  function renderSide() {
    if (S.mainTab === 'content') {
      renderContentSide();
      return;
    }
    const v = S.data.viewer;
    const mod = getSelected();
    const stLabels = { planned: '🆕 规划中', draft: '草模', wip: '精修中', local_done: '本地完成', live: '已上线' };
    const tLabels = { open: '待处理', in_progress: '施工中', done: '已采纳', dismissed: '暂缓' };

    if (!mod) {
      if (S.mainTab === 'buildings') {
        const list = campusBuildings();
        const cMissing = list.filter((b) => b.health?.level === 'missing').length;
        const cLow = list.filter((b) => b.health?.level === 'low').length;
        const cGood = list.length - cMissing - cLow;
        $('side-body').innerHTML =
          '<div class="empty-guide">' +
            '<div class="ico">🏛️</div>' +
            '<h2>点击地图或 3D 建筑，直接修改</h2>' +
            '<div style="font-size:12.5px;line-height:1.5">随时切换 2D 地图与 3D 实景，对照原参考图补拍或提细节改进。</div>' +
            '<div class="stat-strip">' +
              '<div class="stat-box bad"><b>' + cMissing + '</b><span>完全缺图</span></div>' +
              '<div class="stat-box warn"><b>' + cLow + '</b><span>素材偏少</span></div>' +
              '<div class="stat-box ok"><b>' + cGood + '</b><span>素材较齐</span></div>' +
            '</div>' +
            '<div class="row" style="justify-content:center;margin-top:6px">' +
              ((cMissing + cLow > 0) ? '<button type="button" class="btn bad" id="btn-empty-gaps">🔴 只看缺素材建筑</button>' : '') +
              '<button type="button" class="btn primary" id="btn-empty-3d">🏛️ 切 3D 实景选楼</button>' +
            '</div>' +
          '</div>';
        const eg = $('btn-empty-gaps');
        if (eg) eg.onclick = () => { S.onlyGaps = true; renderMapPins(); };
        const e3 = $('btn-empty-3d');
        if (e3) e3.onclick = () => open3DForBuilding(null);
      } else if (S.mainTab === 'reviews') {
        const allP = allProposals();
        const cPend = allP.filter((p) => p.status === 'pending_review').length;
        const cRec = allP.filter((p) => p.status === 'recommended').length;
        const cArch = allP.filter((p) => p.status === 'archived').length;
        const cAd = allP.filter((p) => p.status === 'adopted').length;
        $('side-body').innerHTML =
          '<div class="empty-guide">' +
            '<div class="ico">📋</div>' +
            '<h2>多方案并行审批与备选库</h2>' +
            '<div style="font-size:12.5px;line-height:1.55">所有共创方案均隔离存放在草稿与审批库，绝不篡改正式版。点左侧任意方案的「👁️ 同屏对比预览」，即可直接切换对照正式版与多个并行版本。</div>' +
            '<div class="stat-strip">' +
              '<div class="stat-box warn"><b>' + (cPend + cRec) + '</b><span>待审 / 推荐</span></div>' +
              '<div class="stat-box"><b>' + cArch + '</b><span>备选方案库</span></div>' +
              '<div class="stat-box ok"><b>' + cAd + '</b><span>已采纳上线</span></div>' +
            '</div>' +
            '<div style="font-size:11.5px;color:#8cb2d2;margin-top:4px;line-height:1.5">' +
              (v.isAdmin
                ? '👑 总管理员权限：可采纳上线方案，并自动把其余并行方案收入备选库。'
                : (v.isReviewer
                    ? '🛡️ 高级审批者权限：可对比预览所有方案，标记「推荐采纳 / 暂存备选 / 退回修改」。'
                    : '✨ 共创者权限：可在任意建筑或玩法右侧创建多套并行草稿并提交审批。')) +
            '</div>' +
          '</div>';
      } else {
        const sysList = S.data.systems || [];
        const tunable = sysList.filter((s) => (s.params || []).length > 0).length;
        $('side-body').innerHTML =
          '<div class="empty-guide">' +
            '<div class="ico">🎮</div>' +
            '<h2>选一个玩法，直接调参或提建议</h2>' +
            '<div style="font-size:12.5px;line-height:1.5">覆盖小游戏、虚拟社区、载具互动与界面社交，可边试玩边调参数生成提案（0 代码风险）。</div>' +
            '<div class="stat-strip">' +
              '<div class="stat-box ok"><b>' + sysList.length + '</b><span>玩法模块</span></div>' +
              '<div class="stat-box warn"><b>' + tunable + '</b><span>可可视化调参</span></div>' +
              '<div class="stat-box"><b>0</b><span>敏感源码暴露</span></div>' +
            '</div>' +
          '</div>';
      }
      return;
    }

    const isBldg = mod.kind === 'building';
    const quickTags = isBldg
      ? ['外观细节', '贴图配色', '比例结构', '入口互动', '缺图补齐']
      : ['数值平衡', '手感体验', '新创意', '界面文案', 'BUG体验'];
    if (!S.selectedTag) S.selectedTag = '';

    // 诊断卡（建筑=素材缺口诊断；玩法=可提升方向）
    let diagHtml = '';
    if (isBldg) {
      const h = mod.health || { level: 'missing', label: '缺实拍素材', hint: '暂无参考图' };
      const ico = h.level === 'missing' ? '🔴' : (h.level === 'low' ? '🟡' : '🟢');
      diagHtml =
        '<div class="health-box ' + h.level + '">' +
          '<div class="health-hd"><span>' + ico + ' ' + esc(h.label) + '</span><span>原参考 ' + (h.baseCount || 0) + ' · 新补 ' + (h.contribCount || 0) + '</span></div>' +
          '<div>' + esc(h.hint) + '</div>' +
        '</div>';
    } else {
      diagHtml =
        '<div class="health-box low">' +
          '<div class="health-hd"><span>💡 当前可提升方向</span><span>' + (mod.params.length ? ('支持 ' + mod.params.length + ' 项参数调优') : '支持建议与截图投稿') + '</span></div>' +
          '<div>' + esc(mod.needs || '欢迎体验后直接提手感、平衡或界面优化建议') + '</div>' +
        '</div>';
    }

    // 玩法可视化参数面板
    let paramsHtml = '';
    if (!isBldg && mod.params && mod.params.length) {
      const drafts = S.paramDrafts[mod.id] || {};
      const dirtyCount = mod.params.filter((p) => drafts[p.key] !== undefined && Number(drafts[p.key]) !== Number(p.current)).length;
      paramsHtml =
        '<div class="param-box">' +
          '<div class="param-hd">' +
            '<span>🎛️ 可视化参数调优（改完点下方提交生成提案）</span>' +
            (dirtyCount ? '<button type="button" class="btn sm" id="btn-reset-params">重置 (' + dirtyCount + ')</button>' : '') +
          '</div>' +
          mod.params.map((p) => {
            const val = drafts[p.key] !== undefined ? Number(drafts[p.key]) : Number(p.current);
            const dirty = val !== Number(p.current);
            return '<div class="param-row' + (dirty ? ' dirty' : '') + '">' +
              '<div><div class="param-lbl">' + esc(p.label) + '</div>' +
              '<div class="param-cur">当前：' + p.current + esc(p.unit || '') + (dirty ? (' → 拟改 ' + val + esc(p.unit || '')) : '') + '</div></div>' +
              '<div class="param-ctrl">' +
                '<input type="range" class="param-range" data-pk="' + esc(p.key) + '" min="' + p.min + '" max="' + p.max + '" step="' + p.step + '" value="' + val + '">' +
                '<input type="number" class="param-num" data-pk-num="' + esc(p.key) + '" min="' + p.min + '" max="' + p.max + '" step="' + p.step + '" value="' + val + '">' +
                '<span class="param-unit">' + esc(p.unit || '') + '</span>' +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>';
    }

    // 照片筛选（全部 / 原参考图 / 新补实拍）
    const baseCnt = mod.photos.filter((p) => p.isBase).length;
    const newCnt = mod.photos.length - baseCnt;
    const visPhotos = mod.photos.filter((p) => {
      if (S.photoTab === 'base') return !!p.isBase;
      if (S.photoTab === 'new') return !p.isBase;
      return true;
    });

    const photosHtml = visPhotos.length
      ? '<div class="photo-grid">' + visPhotos.map((ph) => {
          const origIdx = mod.photos.indexOf(ph);
          const hasPose = ph.cameraPose && Number.isFinite(ph.cameraPose.x);
          return '<div class="ph-tile' + (ph.id === S.activePhotoId ? ' active' : '') + '" data-pid="' + esc(ph.id) + '">' +
            '<div class="ph-img-wrap">' +
              '<img src="' + esc(ph.url) + '" loading="lazy" alt="参考图" data-zoom="' + esc(ph.url) + '">' +
              '<span class="ph-idx">#' + (origIdx + 1) + ' <span class="ph-src ' + (ph.isBase ? 'base' : 'new') + '">' + (ph.isBase ? '原参考' : '新实拍') + '</span></span>' +
              (ph.canDelete ? '<button type="button" class="ph-del" data-del-ph="' + esc(ph.id) + '" title="删除">×</button>' : '') +
            '</div>' +
            '<div class="ph-meta">' +
              (isBldg
                ? '<div class="ph-bar">' +
                    (hasPose ? '<button type="button" class="ph-pin-btn cam3d" data-cam3d="' + esc(ph.id) + '" title="把左侧 3D 镜头转到这张照片的拍摄视角进行对照">👁️ 3D同视角</button>' : '') +
                    (ph.canEdit
                      ? '<button type="button" class="ph-pin-btn' + (hasPose ? ' done' : '') + '" data-pin="' + esc(ph.id) + '">' + (hasPose ? ('✓ ' + esc(ph.cameraPose.cardinal || '已标')) : '📍 标方位') + '</button>'
                      : (hasPose ? '<span style="font-size:10.5px;color:#7cf0be">✓ ' + esc(ph.cameraPose.cardinal || '') + '</span>' : '')) +
                  '</div>'
                : '') +
              (ph.canEdit
                ? '<input class="ph-cap" data-cap="' + esc(ph.id) + '" value="' + esc(ph.caption || '') + '" placeholder="写一句备注（选填）">'
                : (ph.caption ? '<div class="ph-cap-ro" title="' + esc(ph.caption) + '">' + esc(ph.caption) + '</div>' : '')) +
            '</div></div>';
        }).join('') + '</div>'
      : '<div style="font-size:12px;color:var(--muted);padding:4px 2px">' + (S.photoTab === 'base' ? '暂无原始建校参考图' : (S.photoTab === 'new' ? '暂无同学新补实拍，点击上方立即上传' : '暂无参考图，点上方上传第一张实拍')) + '</div>';

    const inLinks = (!isBldg && Array.isArray(mod.incomingLinks)) ? mod.incomingLinks : [];
    const outLinks = (!isBldg && Array.isArray(mod.links)) ? mod.links : [];
    const linksHtml = (!isBldg && (inLinks.length || outLinks.length))
      ? '<div class="param-box" style="border-color:rgba(82,200,242,.34);gap:6px">' +
          '<div class="param-hd"><span>🕸️ 关联模块（改这里时会联动检查）</span><span>' + (inLinks.length + outLinks.length) + ' 项</span></div>' +
          outLinks.map((lk) =>
            '<div class="mod-link-row">' +
              '<div style="min-width:0"><b style="color:#dff4ff">' + esc(lk.toIcon || '🧩') + ' ' + esc(lk.toName) + '</b><div style="color:#8db4d2;font-size:10.5px">' + esc(lk.reason || '') + '</div></div>' +
              '<button type="button" class="btn sm" data-jump-mod="' + esc(lk.to) + '">看</button>' +
            '</div>'
          ).join('') +
          inLinks.map((lk) =>
            '<div class="mod-link-row">' +
              '<div style="min-width:0"><b style="color:#fff0c8">' + esc(lk.fromIcon || '🧩') + ' ' + esc(lk.fromName) + '</b><div style="color:#9ebad2;font-size:10.5px">' + esc(lk.reason || '') + '</div></div>' +
              '<button type="button" class="btn sm" data-jump-mod="' + esc(lk.from) + '">看</button>' +
            '</div>'
          ).join('') +
        '</div>'
      : '';

    const plannedTasks = getActivePlannedTasks(mod);
    const planBannerHtml = plannedTasks.length
      ? '<div class="plan-banner">' +
          '<div class="plan-banner-hd"><span>🔧 运营后台已列入的待修计划（' + plannedTasks.length + ' 条）</span><span style="font-size:11px;font-weight:600;color:#ffd578">玩家反馈直送</span></div>' +
          plannedTasks.slice(0, 4).map((t) => '<div class="plan-banner-item">' + esc(t.content) + '</div>').join('') +
        '</div>'
      : '';

    const tasksHtml = (mod.tasks || []).map((t) => {
      const canOwnerDel = Number(t.authorId) === Number(v.id) && t.status === 'open';
      const isPlan = isPlannedTask(t);
      return '<div class="task-item"' + (isPlan ? ' style="border-color:rgba(245,184,65,.48)"' : '') + '>' +
        '<div class="task-top">' +
          (isPlan ? '<span class="mini-tag plan">🔧 待修计划</span>' : '') +
          '<span class="t-st ' + esc(t.status) + '">' + esc(tLabels[t.status] || t.status) + '</span>' +
          '<span>' + esc(t.authorName) + '</span>' +
          '<div class="spacer"></div>' +
          ((v.isAdmin || canOwnerDel) ? '<button type="button" class="btn sm bad" data-del-task="' + t.id + '">删</button>' : '') +
        '</div>' +
        '<div style="white-space:pre-wrap;line-height:1.5;font-size:12.5px">' + esc(t.content) + '</div>' +
        (t.adminNote ? '<div style="font-size:11.5px;color:#7de3b5">回复：' + esc(t.adminNote) + '</div>' : '') +
        (v.isAdmin ? '<div class="row" style="margin-top:2px">' +
          '<select class="fld" style="width:auto;padding:3px 6px;font-size:11px" data-tst="' + t.id + '">' +
            Object.entries(tLabels).map(([k, l]) => '<option value="' + k + '"' + (t.status === k ? ' selected' : '') + '>' + l + '</option>').join('') +
          '</select>' +
          '<input class="fld" style="flex:1;padding:4px 7px;font-size:11px" data-tnote="' + t.id + '" value="' + esc(t.adminNote || '') + '" placeholder="回复说明…">' +
          '<button type="button" class="btn sm ok" data-tsave="' + t.id + '">保存</button>' +
        '</div>' : '') +
      '</div>';
    }).join('');

    const adminFold = v.isAdmin
      ? '<details class="adm-fold"><summary>⚙️ 进度状态管理（仅管理员）</summary>' +
          '<div class="adm-fold-body">' +
            '<select id="sel-mod-status" class="fld">' +
              Object.entries(stLabels).map(([k, l]) => '<option value="' + k + '"' + (mod.status === k ? ' selected' : '') + '>' + l + '</option>').join('') +
            '</select>' +
            '<textarea id="inp-mod-notes" class="fld" rows="2" placeholder="内部施工备注…">' + esc(mod.notes || '') + '</textarea>' +
            '<div class="row" style="justify-content:flex-end"><button type="button" class="btn sm primary" id="btn-save-mod">保存</button></div>' +
          '</div></details>'
      : '';

    const headActionBtn = isBldg
      ? (S.bldgView === '2d'
          ? '<button type="button" class="btn sm primary" id="btn-side-jump-3d">🏛️ 看 3D 模型</button>'
          : '<button type="button" class="btn sm" id="btn-side-jump-2d">🗺️ 回 2D 地图</button>')
      : (S.sysView === 'play'
          ? '<button type="button" class="btn sm" id="btn-side-cards">🧩 回玩法总览</button>'
          : '<button type="button" class="btn sm primary" id="btn-side-play">🎮 现场试玩</button>');

    // 多方案并行、同屏对比预览与备选方案库区块
    const modProps = mod.proposals || [];
    const cmpSysProps = (!isBldg && mod.params && mod.params.length)
      ? modProps.filter((p) => Array.isArray(p.payload?.paramChanges) && p.payload.paramChanges.length > 0)
      : [];
    let cmpTableHtml = '';
    if (cmpSysProps.length > 0) {
      const showCols = cmpSysProps.slice(0, 4);
      const rowsHtml = mod.params.map((spec) => {
        const anyDiff = showCols.some((p) => (p.payload?.paramChanges || []).some((c) => c.key === spec.key));
        if (!anyDiff) return '';
        return '<tr>' +
          '<td>' + esc(spec.label) + '</td>' +
          '<td>' + esc(spec.current) + esc(spec.unit || '') + '</td>' +
          showCols.map((p) => {
            const hit = (p.payload?.paramChanges || []).find((c) => c.key === spec.key);
            const isSel = S.previewPropId === p.id;
            return '<td class="' + (hit ? 'chg ' : '') + (isSel ? 'sel-col' : '') + '">' +
              (hit ? (esc(hit.to) + esc(spec.unit || '')) : '<span style="color:var(--muted)">同正式版</span>') +
            '</td>';
          }).join('') +
        '</tr>';
      }).filter(Boolean).join('');
      if (rowsHtml) {
        cmpTableHtml =
          '<div class="cmp-table-wrap"><table class="cmp-table">' +
            '<thead><tr><th>参数项</th><th>🏛️ 正式版</th>' +
            showCols.map((p) => '<th class="' + (S.previewPropId === p.id ? 'sel-col' : '') + '">#' + p.id + ' ' + esc(p.title.slice(0, 7)) + '</th>').join('') +
            '</tr></thead><tbody>' + rowsHtml + '</tbody></table></div>';
      }
    }

    const draftsMap = (!isBldg && S.paramDrafts[mod.id]) ? S.paramDrafts[mod.id] : {};
    const pendingParamDiffs = (!isBldg && mod.params)
      ? mod.params.filter((p) => draftsMap[p.key] !== undefined && Number(draftsMap[p.key]) !== Number(p.current))
      : [];

    const propComposerHtml = S.propComposerOpen
      ? '<div class="prop-form" id="prop-composer-box">' +
          '<input id="inp-prop-title" class="fld" value="' + esc(S.propDraft.title || '') + '" placeholder="' + (isBldg ? '方案标题（如：北航图书馆暖光立面微调）' : '方案标题（如：世界聊天冷却调整为 15 秒）') + '">' +
          '<textarea id="inp-prop-summary" class="fld" rows="2" placeholder="说明设计思路、改动细节与参考依据（绝不修改正式版）…">' + esc(S.propDraft.summary || '') + '</textarea>' +
          (isBldg
            ? '<div class="row" style="justify-content:space-between;font-size:11.5px;color:#b8d7f5">' +
                '<span>🎨 视觉色调试看</span>' +
                '<div class="swatch-row">' +
                  SWATCHES.map((hx) => '<button type="button" class="swatch' + (S.propDraft.tintHex === hx ? ' on' : '') + '" data-sw="' + hx + '" style="background:' + hx + '" title="' + hx + '"></button>').join('') +
                  '<input id="inp-prop-tint" type="color" value="' + esc(S.propDraft.tintHex || '#a78bfa') + '" style="width:24px;height:20px;border:0;background:none;padding:0;cursor:pointer">' +
                '</div>' +
              '</div>' +
              '<div class="row" style="justify-content:space-between;font-size:11.5px;color:#b8d7f5">' +
                '<span>📏 体量高度倍率：<b id="lbl-prop-hs">' + Math.round((Number(S.propDraft.heightScale) || 1) * 100) + '%</b></span>' +
                '<input id="inp-prop-hs" type="range" min="0.7" max="1.4" step="0.05" value="' + (Number(S.propDraft.heightScale) || 1) + '" style="width:120px;accent-color:#a78bfa">' +
              '</div>' +
              '<div class="row">' +
                '<select id="sel-prop-amb" class="fld" style="flex:1;padding:5px 8px;font-size:12px">' +
                  Object.entries(AMB_LABELS).map(([k, l]) => '<option value="' + k + '"' + (S.propDraft.ambiance === k ? ' selected' : '') + '>' + l + '</option>').join('') +
                '</select>' +
                '<input id="inp-prop-sign" class="fld" style="flex:1.2;padding:5px 8px;font-size:12px" value="' + esc(S.propDraft.signText || '') + '" placeholder="招牌/铭牌试看文案（选填）">' +
              '</div>'
            : '<div style="font-size:11.5px;color:#d6c0ff">' +
                (pendingParamDiffs.length
                  ? ('🎛️ 将自动打包上方已调整的 ' + pendingParamDiffs.length + ' 项参数变动')
                  : '💡 提示：可先在上方拖动任意参数滑块，再一键打包成并行方案') +
              '</div>') +
          '<div class="row" style="justify-content:flex-end;margin-top:2px">' +
            (isBldg ? '<button type="button" class="btn sm vio" id="btn-prop-live-try">👁️ 先在 3D 试看</button>' : '') +
            '<button type="button" class="btn sm" id="btn-prop-save-draft">📝 存个人草稿</button>' +
            '<button type="button" class="btn sm primary" id="btn-prop-submit">🚀 提交审批</button>' +
          '</div>' +
        '</div>'
      : '';

    const propCardsHtml = modProps.length
      ? modProps.map((p) => {
          const stMeta = PROP_ST[p.status] || { label: p.status };
          const isOwner = Number(p.authorId) === Number(v.id);
          const isActive = S.previewPropId === p.id;
          return '<div class="prop-card ' + esc(p.status) + (isActive ? ' active' : '') + '">' +
            '<div class="prop-hd">' +
              '<span class="p-st ' + esc(p.status) + '">' + esc(stMeta.label) + '</span>' +
              '<span class="prop-title">#' + p.id + ' ' + esc(p.title) + '</span>' +
            '</div>' +
            '<div class="prop-meta"><span>👤 ' + esc(p.authorName) + '</span>' + (p.tag ? '<span class="mini-tag">' + esc(p.tag) + '</span>' : '') + '</div>' +
            (p.summary ? '<div class="prop-sum">' + esc(p.summary) + '</div>' : '') +
            formatProposalChipsHtml(p) +
            (p.reviewNote ? '<div class="prop-rev-note">💬 ' + esc(p.reviewerName || '审批者') + '：' + esc(p.reviewNote) + '</div>' : '') +
            '<div class="row">' +
              '<button type="button" class="btn sm ' + (isActive ? 'ok' : 'vio') + '" data-p-prev="' + p.id + '">' + (isActive ? '✓ 预览中（切回正式版）' : '👁️ 对比预览') + '</button>' +
              (p.previewUrl ? '<a class="btn sm" href="' + esc(p.previewUrl) + '" target="_blank" rel="noopener">🔗 隔离页</a>' : '') +
              (isOwner && (p.status === 'draft' || p.status === 'changes_requested')
                ? '<button type="button" class="btn sm primary" data-p-sub="' + p.id + '">🚀 提交审批</button>' +
                  '<button type="button" class="btn sm bad" data-p-del="' + p.id + '">删</button>'
                : (v.isAdmin ? '<button type="button" class="btn sm bad" data-p-del="' + p.id + '">删</button>' : '')) +
            '</div>' +
            (v.isReviewer && p.status !== 'draft' && p.status !== 'adopted'
              ? '<div class="row" style="margin-top:2px">' +
                  '<input class="fld" style="flex:1;padding:4px 7px;font-size:11px" data-p-rnote="' + p.id + '" value="' + esc(p.reviewNote || '') + '" placeholder="审批意见 / 备选备注…">' +
                  (p.status === 'archived'
                    ? '<button type="button" class="btn sm primary" data-p-rev="pending_review" data-p-id="' + p.id + '">🔄 重新启用</button>'
                    : '<button type="button" class="btn sm warn" data-p-rev="recommended" data-p-id="' + p.id + '">⭐ 推荐</button>' +
                      '<button type="button" class="btn sm" data-p-rev="archived" data-p-id="' + p.id + '">📦 存备选</button>' +
                      '<button type="button" class="btn sm bad" data-p-rev="changes_requested" data-p-id="' + p.id + '">✏️ 退回</button>') +
                  (v.isAdmin ? '<button type="button" class="btn sm ok" data-p-rev="adopted" data-p-id="' + p.id + '" title="正式采纳上线，并自动将其余并行方案收入备选库">✅ 采纳上线</button>' : '') +
                '</div>'
              : '') +
          '</div>';
        }).join('')
      : '<div style="font-size:11.5px;color:var(--muted)">暂无并行方案。点右上角「➕ 新建方案」可无损创建草稿，多人并行互不干扰、不篡改正式版。</div>';

    const proposalsBoxHtml =
      '<div class="prop-box">' +
        '<div class="param-hd">' +
          '<span>🔀 多方案并行与对比预览（' + modProps.length + '）</span>' +
          '<button type="button" class="btn sm vio" id="btn-toggle-prop-composer">' + (S.propComposerOpen ? '收起' : '➕ 新建方案') + '</button>' +
        '</div>' +
        (modProps.length
          ? '<div class="prop-sw-bar">' +
              '<button type="button" class="prop-sw-btn' + (S.previewPropId === 0 ? ' live-on' : '') + '" data-p-sw="0">🏛️ 正式版</button>' +
              modProps.map((p) => {
                const stMeta = PROP_ST[p.status] || { short: p.status };
                return '<button type="button" class="prop-sw-btn' + (S.previewPropId === p.id ? ' on' : '') + '" data-p-sw="' + p.id + '">#' + p.id + ' ' + esc(p.title.slice(0, 8)) + ' · ' + esc(stMeta.short) + '</button>';
              }).join('') +
            '</div>'
          : '') +
        cmpTableHtml +
        propComposerHtml +
        propCardsHtml +
      '</div>';

    $('side-body').innerHTML =
      '<div class="b-head">' +
        '<div class="b-title-wrap">' +
          '<h2 class="b-title">' + (isBldg ? '' : (esc(mod.icon || '🎮') + ' ')) + esc(mod.name) + '</h2>' +
          ((mod.focusScope || mod.desc) ? '<div class="b-sub">' + esc(mod.focusScope || mod.desc) + '</div>' : '') +
        '</div>' +
        '<div class="row" style="flex:none">' +
          '<span class="b-st">' + esc(stLabels[mod.status] || mod.status) + '</span>' +
          headActionBtn +
        '</div>' +
      '</div>' +
      diagHtml +
      planBannerHtml +
      linksHtml +
      paramsHtml +
      proposalsBoxHtml +
      '<div class="tag-row">' +
        quickTags.map((tg) => '<button type="button" class="qtag' + (S.selectedTag === tg ? ' on' : '') + '" data-qtag="' + esc(tg) + '">' + esc(tg) + '</button>').join('') +
      '</div>' +
      '<div class="suggest-row">' +
        '<input id="inp-new-task" class="fld" placeholder="' + (isBldg ? '写一句快速反馈（如：南门雨棚颜色偏暗）…' : '补充调参理由或快速改进建议…') + '">' +
        '<button type="button" class="btn primary" id="btn-add-task">' + (isBldg ? '快速留言' : '提交建议') + '</button>' +
      '</div>' +
      (tasksHtml ? '<div class="task-list">' + tasksHtml + '</div>' : '') +
      '<label class="upload-hero" id="drop-hero">' +
        '<span>📷</span>' +
        '<span class="u-main">' + (isBldg ? '补充实拍参考图' : '上传参考图 / 灵感截图') + '</span>' +
        '<span class="u-sub">点选 · 拖入 · 粘贴</span>' +
        '<input id="inp-file-up" type="file" accept="image/*" multiple style="display:none">' +
      '</label>' +
      '<div class="sec-tit">' +
        '<span>' + (isBldg ? '参考照片对照（' + mod.photos.length + '）' : '参考截图（' + mod.photos.length + '）') + '</span>' +
        (isBldg && mod.photos.length > 0
          ? '<div class="ph-tabs">' +
              '<button type="button" class="ph-tab' + (S.photoTab === 'all' ? ' on' : '') + '" data-pht="all">全部 ' + mod.photos.length + '</button>' +
              '<button type="button" class="ph-tab' + (S.photoTab === 'base' ? ' on' : '') + '" data-pht="base">原参考 ' + baseCnt + '</button>' +
              '<button type="button" class="ph-tab' + (S.photoTab === 'new' ? ' on' : '') + '" data-pht="new">新实拍 ' + newCnt + '</button>' +
            '</div>'
          : '') +
      '</div>' +
      photosHtml +
      adminFold;

    // 绑定事件
    const j3 = $('btn-side-jump-3d');
    if (j3) j3.onclick = () => open3DForBuilding(mod);
    const j2 = $('btn-side-jump-2d');
    if (j2) j2.onclick = () => { S.bldgView = '2d'; syncStageViews(); renderSide(); };
    const sp = $('btn-side-play');
    if (sp) sp.onclick = () => { openPlayForSystem(mod); renderSide(); };
    const sc = $('btn-side-cards');
    if (sc) sc.onclick = () => { S.sysView = 'cards'; syncStageViews(); renderSide(); };
    $('side-body').querySelectorAll('[data-jump-mod]').forEach((b) => {
      b.onclick = () => {
        const hit = findModuleById(b.dataset.jumpMod);
        if (hit) selectModule(hit.id);
      };
    });

    // 多方案事件绑定
    const togComp = $('btn-toggle-prop-composer');
    if (togComp) togComp.onclick = () => { S.propComposerOpen = !S.propComposerOpen; renderSide(); };
    $('side-body').querySelectorAll('[data-p-sw]').forEach((b) => {
      b.onclick = () => {
        const pid = Number(b.dataset.pSw);
        const target = pid ? modProps.find((x) => x.id === pid) : null;
        applyProposalPreview(mod, target);
      };
    });
    $('side-body').querySelectorAll('[data-p-prev]').forEach((b) => {
      b.onclick = () => {
        const pid = Number(b.dataset.pPrev);
        if (S.previewPropId === pid) return applyProposalPreview(mod, null);
        const target = modProps.find((x) => x.id === pid);
        if (target) applyProposalPreview(mod, target);
      };
    });
    const readDraftInputs = () => {
      const t = $('inp-prop-title'); if (t) S.propDraft.title = t.value;
      const sm = $('inp-prop-summary'); if (sm) S.propDraft.summary = sm.value;
      const ti = $('inp-prop-tint'); if (ti) S.propDraft.tintHex = ti.value;
      const hs = $('inp-prop-hs'); if (hs) S.propDraft.heightScale = Number(hs.value) || 1.0;
      const am = $('sel-prop-amb'); if (am) S.propDraft.ambiance = am.value;
      const sg = $('inp-prop-sign'); if (sg) S.propDraft.signText = sg.value;
    };
    $('side-body').querySelectorAll('[data-sw]').forEach((sw) => {
      sw.onclick = () => {
        readDraftInputs();
        S.propDraft.tintHex = sw.dataset.sw;
        const ti = $('inp-prop-tint'); if (ti) ti.value = sw.dataset.sw;
        $('side-body').querySelectorAll('[data-sw]').forEach((x) => x.classList.toggle('on', x.dataset.sw === S.propDraft.tintHex));
      };
    });
    const hsEl = $('inp-prop-hs');
    if (hsEl) hsEl.oninput = () => {
      S.propDraft.heightScale = Number(hsEl.value) || 1.0;
      const lbl = $('lbl-prop-hs'); if (lbl) lbl.textContent = Math.round(S.propDraft.heightScale * 100) + '%';
    };
    const liveTryBtn = $('btn-prop-live-try');
    if (liveTryBtn) {
      liveTryBtn.onclick = () => {
        readDraftInputs();
        applyProposalPreview(mod, {
          id: -1,
          title: S.propDraft.title.trim() || '新建草稿试看',
          authorName: v.name || '',
          status: 'draft',
          payload: {
            visualOverrides: {
              tintHex: S.propDraft.tintHex,
              heightScale: S.propDraft.heightScale,
              ambiance: S.propDraft.ambiance,
              signText: S.propDraft.signText,
            },
          },
        });
        toast('👁️ 已在左侧 3D 渲染草稿试看效果（不影响正式版）');
      };
    }
    const submitProposal = async (status) => {
      readDraftInputs();
      const title = (S.propDraft.title || '').trim();
      if (title.length < 2) return toast('请为方案填写至少 2 个字的标题');
      const body = {
        title,
        summary: (S.propDraft.summary || '').trim(),
        tag: S.selectedTag || '',
        status,
        photoIds: S.activePhotoId ? [S.activePhotoId] : [],
      };
      if (isBldg) {
        body.visualOverrides = {
          tintHex: S.propDraft.tintHex,
          heightScale: S.propDraft.heightScale,
          ambiance: S.propDraft.ambiance,
          signText: (S.propDraft.signText || '').trim(),
        };
      } else {
        const dMap = S.paramDrafts[mod.id] || {};
        body.paramChanges = (mod.params || [])
          .filter((p) => dMap[p.key] !== undefined && Number(dMap[p.key]) !== Number(p.current))
          .map((p) => ({ key: p.key, to: Number(dMap[p.key]) }));
      }
      try {
        const r = await api('/api/studio-cloud/modules/' + encodeURIComponent(mod.id) + '/proposals', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        syncProposalInLocalState(r.proposal);
        S.propComposerOpen = false;
        S.propDraft = { title: '', summary: '', tintHex: '#a78bfa', heightScale: 1.0, ambiance: 'default', signText: '' };
        if (!isBldg) delete S.paramDrafts[mod.id];
        if (isBldg) renderMapPins(); else renderSystemsBoard();
        applyProposalPreview(mod, r.proposal);
        toast(status === 'draft' ? '📝 方案草稿已保存（仅自己可见）' : '🚀 方案已提交审批（不修改正式版）');
      } catch (err) { toast('❌ ' + err.message); }
    };
    const btnDraft = $('btn-prop-save-draft');
    if (btnDraft) btnDraft.onclick = () => submitProposal('draft');
    const btnSub = $('btn-prop-submit');
    if (btnSub) btnSub.onclick = () => submitProposal('pending_review');

    $('side-body').querySelectorAll('[data-p-sub]').forEach((b) => {
      b.onclick = async () => {
        const pid = Number(b.dataset.pSub);
        try {
          const r = await api('/api/studio-cloud/proposals/' + pid, { method: 'PATCH', body: JSON.stringify({ status: 'pending_review' }) });
          syncProposalInLocalState(r.proposal);
          if (isBldg) renderMapPins(); else renderSystemsBoard();
          renderSide();
          toast('🚀 草稿已提交审批');
        } catch (err) { toast('❌ ' + err.message); }
      };
    });
    $('side-body').querySelectorAll('[data-p-del]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('确认删除这个方案？')) return;
        const pid = Number(b.dataset.pDel);
        try {
          await api('/api/studio-cloud/proposals/' + pid, { method: 'DELETE' });
          removeProposalLocal(pid, mod.id);
          if (isBldg) renderMapPins(); else renderSystemsBoard();
          renderSide();
          toast('已删除方案');
        } catch (err) { toast('❌ ' + err.message); }
      };
    });
    $('side-body').querySelectorAll('[data-p-rev]').forEach((b) => {
      b.onclick = () => {
        const pid = Number(b.dataset.pId);
        const hit = modProps.find((x) => x.id === pid);
        if (!hit) return;
        const noteEl = $('side-body').querySelector('[data-p-rnote="' + pid + '"]');
        doReviewProposal(hit, b.dataset.pRev, noteEl ? noteEl.value : '');
      };
    });

    $('side-body').querySelectorAll('[data-qtag]').forEach((b) => {
      b.onclick = () => { S.selectedTag = (S.selectedTag === b.dataset.qtag) ? '' : b.dataset.qtag; renderSide(); };
    });
    $('side-body').querySelectorAll('[data-pht]').forEach((b) => {
      b.onclick = () => { S.photoTab = b.dataset.pht; renderSide(); };
    });

    // 玩法参数双向滑块/输入框联动
    const setParamVal = (key, rawVal) => {
      const spec = (mod.params || []).find((p) => p.key === key);
      if (!spec) return;
      const num = Number(rawVal);
      if (!Number.isFinite(num)) return;
      const clamped = Math.max(spec.min, Math.min(spec.max, num));
      if (!S.paramDrafts[mod.id]) S.paramDrafts[mod.id] = {};
      S.paramDrafts[mod.id][key] = clamped;
      renderSide();
    };
    $('side-body').querySelectorAll('[data-pk]').forEach((rg) => {
      rg.oninput = () => {
        const numEl = $('side-body').querySelector('[data-pk-num="' + rg.dataset.pk + '"]');
        if (numEl) numEl.value = rg.value;
      };
      rg.onchange = () => setParamVal(rg.dataset.pk, rg.value);
    });
    $('side-body').querySelectorAll('[data-pk-num]').forEach((ni) => {
      ni.onchange = () => setParamVal(ni.dataset.pkNum, ni.value);
    });
    const rp = $('btn-reset-params');
    if (rp) rp.onclick = () => { delete S.paramDrafts[mod.id]; renderSide(); };

    const dropHero = $('drop-hero');
    if (dropHero) {
      dropHero.ondragover = (e) => { e.preventDefault(); dropHero.classList.add('dragover'); };
      dropHero.ondragleave = () => dropHero.classList.remove('dragover');
      dropHero.ondrop = (e) => {
        e.preventDefault(); dropHero.classList.remove('dragover');
        if (e.dataTransfer?.files?.length) uploadFilesToSelected(e.dataTransfer.files);
      };
    }
    const fileInp = $('inp-file-up');
    if (fileInp) fileInp.onchange = () => { uploadFilesToSelected(fileInp.files); fileInp.value = ''; };

    const saveModBtn = $('btn-save-mod');
    if (saveModBtn) {
      saveModBtn.onclick = async () => {
        try {
          const status = $('sel-mod-status').value;
          const notes = $('inp-mod-notes').value;
          await api('/api/studio-cloud/modules/' + encodeURIComponent(mod.id), { method: 'PATCH', body: JSON.stringify({ status, notes }) });
          mod.status = status; mod.notes = notes;
          recomputeHealthLocal(mod);
          if (isBldg) renderMapPins(); else renderSystemsBoard();
          renderSide();
          toast('✅ 已保存进度');
        } catch (e) { toast('❌ ' + e.message); }
      };
    }
    $('side-body').querySelectorAll('[data-zoom]').forEach((img) => {
      img.onclick = () => { $('lightbox-img').src = img.dataset.zoom; $('lightbox-modal').classList.add('open'); };
    });
    $('side-body').querySelectorAll('.ph-tile').forEach((card) => {
      card.onclick = (e) => {
        if (e.target.closest('button,input,img')) return;
        S.activePhotoId = card.dataset.pid;
        renderPoseOverlay();
        $('side-body').querySelectorAll('.ph-tile').forEach((c) => c.classList.toggle('active', c.dataset.pid === S.activePhotoId));
      };
    });
    $('side-body').querySelectorAll('[data-cam3d]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const ph = mod.photos.find((x) => x.id === b.dataset.cam3d);
        if (!ph || !ph.cameraPose) return;
        S.activePhotoId = ph.id;
        open3DForBuilding(mod, ph.cameraPose, ph.pitchHint || 'eye');
        renderSide();
        toast('👁️ 已切 3D 同视角对照（' + (ph.cameraPose.cardinal || '') + '向）');
      };
    });
    $('side-body').querySelectorAll('[data-pin]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); startPinning(b.dataset.pin); };
    });
    $('side-body').querySelectorAll('[data-cap]').forEach((inp) => {
      inp.onchange = async () => {
        const pid = inp.dataset.cap;
        try {
          await api('/api/studio-cloud/photos/' + encodeURIComponent(pid), { method: 'PATCH', body: JSON.stringify({ caption: inp.value }) });
          const ph = mod.photos.find((x) => x.id === pid);
          if (ph) ph.caption = inp.value;
          toast('已保存备注');
        } catch (e) { toast('❌ ' + e.message); }
      };
    });
    $('side-body').querySelectorAll('[data-del-ph]').forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('删除这张照片？')) return;
        const pid = b.dataset.delPh;
        try {
          await api('/api/studio-cloud/photos/' + encodeURIComponent(pid), { method: 'DELETE' });
          mod.photos = mod.photos.filter((x) => x.id !== pid);
          recomputeHealthLocal(mod);
          if (isBldg) renderMapPins(); else renderSystemsBoard();
          renderSide();
          toast('已删除照片');
        } catch (err) { toast('❌ ' + err.message); }
      };
    });

    const submitTask = async () => {
      const inp = $('inp-new-task');
      const content = inp ? inp.value.trim() : '';
      const drafts = (!isBldg && S.paramDrafts[mod.id]) ? S.paramDrafts[mod.id] : {};
      const paramChanges = (!isBldg && mod.params)
        ? mod.params.filter((p) => drafts[p.key] !== undefined && Number(drafts[p.key]) !== Number(p.current))
            .map((p) => ({ key: p.key, to: Number(drafts[p.key]) }))
        : [];
      if (content.length < 2 && !paramChanges.length) {
        return toast(isBldg ? '请至少写 2 个字描述修改点' : '请调整至少 1 项参数，或写 2 个字以上建议');
      }
      try {
        const r = await api('/api/studio-cloud/modules/' + encodeURIComponent(mod.id) + '/tasks', {
          method: 'POST',
          body: JSON.stringify({
            tag: S.selectedTag,
            content,
            paramChanges,
            photoIds: S.activePhotoId ? [S.activePhotoId] : [],
          }),
        });
        mod.tasks.unshift(r.task);
        mod.openTaskCount = mod.tasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
        delete S.paramDrafts[mod.id];
        S.selectedTag = '';
        if (isBldg) renderMapPins(); else renderSystemsBoard();
        renderSide();
        toast(paramChanges.length ? '✅ 调参提案已提交' : '✅ 修改建议已提交');
      } catch (e) { toast('❌ ' + e.message); }
    };
    const addTaskBtn = $('btn-add-task');
    if (addTaskBtn) addTaskBtn.onclick = submitTask;
    const taskInp = $('inp-new-task');
    if (taskInp) taskInp.onkeydown = (e) => { if (e.key === 'Enter') submitTask(); };

    $('side-body').querySelectorAll('[data-tsave]').forEach((b) => {
      b.onclick = async () => {
        const tid = Number(b.dataset.tsave);
        const st = $('side-body').querySelector('[data-tst="' + tid + '"]').value;
        const note = $('side-body').querySelector('[data-tnote="' + tid + '"]').value;
        try {
          const r = await api('/api/studio-cloud/tasks/' + tid, { method: 'PATCH', body: JSON.stringify({ status: st, adminNote: note }) });
          const idx = mod.tasks.findIndex((x) => x.id === tid);
          if (idx >= 0) mod.tasks[idx] = r.task;
          mod.openTaskCount = mod.tasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
          if (isBldg) renderMapPins(); else renderSystemsBoard();
          renderSide();
          toast('✅ 已更新');
        } catch (e) { toast('❌ ' + e.message); }
      };
    });
    $('side-body').querySelectorAll('[data-del-task]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('删除这条建议？')) return;
        const tid = Number(b.dataset.delTask);
        try {
          await api('/api/studio-cloud/tasks/' + tid, { method: 'DELETE' });
          mod.tasks = mod.tasks.filter((x) => x.id !== tid);
          mod.openTaskCount = mod.tasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
          if (isBldg) renderMapPins(); else renderSystemsBoard();
          renderSide();
          toast('已删除');
        } catch (e) { toast('❌ ' + e.message); }
      };
    });
  }

  // ---------- 地图拖拽缩放 & 标定 ----------
  const vp = $('map-viewport');
  vp.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.pin,.map-hud,.map-legend')) return;
    if (S.pinningPhotoId) {
      const [px1, py1] = clientToStagePx(e.clientX, e.clientY);
      S.pinDraft = { px1, py1, px2: px1, py2: py1 };
      vp.setPointerCapture(e.pointerId);
      renderPoseOverlay();
      return;
    }
    S.pan = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: S.tx, ty: S.ty };
    vp.classList.add('dragging');
    vp.setPointerCapture(e.pointerId);
  });
  vp.addEventListener('pointermove', (e) => {
    if (S.pinDraft) {
      const [px2, py2] = clientToStagePx(e.clientX, e.clientY);
      S.pinDraft.px2 = px2; S.pinDraft.py2 = py2;
      renderPoseOverlay();
      return;
    }
    if (S.pan && S.pan.id === e.pointerId) {
      S.tx = S.pan.tx + (e.clientX - S.pan.x);
      S.ty = S.pan.ty + (e.clientY - S.pan.y);
      applyTransform();
    }
  });
  vp.addEventListener('pointerup', async () => {
    if (S.pinDraft) {
      const draft = S.pinDraft;
      const pid = S.pinningPhotoId;
      const mod = getSelected();
      cancelPinning();
      if (mod && pid) {
        const [wx1, wz1] = pxToWorld(draft.px1, draft.py1);
        const dragPx = Math.hypot(draft.px2 - draft.px1, draft.py2 - draft.py1);
        const [wx2, wz2] = dragPx > 12 ? pxToWorld(draft.px2, draft.py2) : [mod.x, mod.z];
        try {
          const r = await api('/api/studio-cloud/photos/' + encodeURIComponent(pid), {
            method: 'PATCH',
            body: JSON.stringify({ cameraPose: { x: wx1, z: wz1, targetX: wx2, targetZ: wz2 } }),
          });
          const ph = mod.photos.find((x) => x.id === pid);
          if (ph) ph.cameraPose = r.photo.cameraPose;
          recomputeHealthLocal(mod);
          renderPoseOverlay();
          renderSide();
          toast('📍 已标定拍摄方位');
        } catch (err) { toast('❌ ' + err.message); }
      }
      return;
    }
    if (S.pan) { S.pan = null; vp.classList.remove('dragging'); }
  });
  vp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = vp.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const f = e.deltaY < 0 ? 1.16 : 0.86;
    const ns = Math.max(0.18, Math.min(3.5, S.scale * f));
    S.tx = mx - (mx - S.tx) * (ns / S.scale);
    S.ty = my - (my - S.ty) * (ns / S.scale);
    S.scale = ns;
    applyTransform();
  }, { passive: false });

  $('btn-zin').onclick = () => { S.scale = Math.min(3.5, S.scale * 1.25); applyTransform(); };
  $('btn-zout').onclick = () => { S.scale = Math.max(0.18, S.scale * 0.8); applyTransform(); };
  $('btn-zfit').onclick = fitMap;
  $('btn-cancel-pin').onclick = cancelPinning;
  $('lightbox-modal').onclick = () => $('lightbox-modal').classList.remove('open');

  // 顶栏与浮动切换绑定
  $('main-tab-seg').querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      const next = b.dataset.tab;
      if (next === S.mainTab) return;
      S.mainTab = next;
      const cur = getSelected();
      if (next === 'reviews' || next === 'content' || (cur && ((next === 'buildings' && cur.kind !== 'building') || (next === 'systems' && cur.kind !== 'system')))) {
        S.selectedId = '';
        S.previewPropId = 0;
        if (S.frameReady) postTo3D({ type: 'studio_preview_proposal', proposal: null });
      }
      syncStageViews();
      renderSide();
    };
  });
  $('bldg-view-seg').querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      const next = b.dataset.v;
      if (next === '3d') {
        const cur = getSelected();
        open3DForBuilding(cur && cur.kind === 'building' ? cur : null);
      } else {
        S.bldgView = '2d';
        syncStageViews();
      }
      renderSide();
    };
  });
  $('sys-view-seg').querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      const next = b.dataset.sv;
      if (next === 'play') {
        const cur = getSelected();
        openPlayForSystem(cur && cur.kind === 'system' ? cur : null);
      } else {
        S.sysView = 'cards';
        syncStageViews();
      }
      renderSide();
    };
  });
  $('btn-focus-3d').onclick = () => {
    const mod = getSelected();
    if (mod && mod.kind === 'building') open3DForBuilding(mod);
  };
  $('btn-only-gaps').onclick = () => { S.onlyGaps = !S.onlyGaps; renderMapPins(); };
  $('search-input').oninput = (e) => {
    S.search = e.target.value;
    if (S.mainTab === 'buildings') renderMapPins();
    else if (S.mainTab === 'systems') renderSystemsBoard();
    else if (S.mainTab === 'content') renderContentBoard();
    else renderReviewBoard();
  };
  $('campus-seg').querySelectorAll('button').forEach((b) => { b.onclick = () => switchCampus(b.dataset.campus); });

  $('btn-admin-more').onclick = (e) => { e.stopPropagation(); $('admin-menu').classList.toggle('open'); };
  document.addEventListener('click', () => $('admin-menu').classList.remove('open'));

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (S.data && S.mainTab === 'buildings' && S.bldgView === '2d') fitMap(); }, 120);
  });
  window.addEventListener('paste', (e) => {
    const items = Array.from(e.clipboardData?.items || []).filter((it) => it.type.startsWith('image/'));
    if (!items.length || !getSelected()) return;
    const files = items.map((it) => it.getAsFile()).filter(Boolean);
    if (files.length) uploadFilesToSelected(files);
  });

  async function loadMembers(q = '') {
    try {
      const r = await api('/api/studio-cloud/admin/cocreators' + (q ? ('?q=' + encodeURIComponent(q)) : ''));
      const renderUserRow = (u) => '<div class="member-row">' +
        '<div><b>' + esc(u.name) + '</b> <span style="font-size:11.5px;color:#88a4c2">GID ' + esc(u.gid || '-') + '</span>' +
          (u.role === 'admin'
            ? ' <span class="mini-tag" style="background:rgba(58,210,146,.18);color:#8bf7c7">👑 总管理员</span>'
            : (u.studioReviewer ? ' <span class="mini-tag vio">🛡️ 高级审批者</span>' : (u.cocreator ? ' <span class="mini-tag">✨ 共创者</span>' : ''))) +
        '</div>' +
        (u.role === 'admin' ? '<span style="font-size:11.5px;color:#7bf0ba">全权限</span>' :
          '<div class="row" style="flex:none">' +
            '<button type="button" class="btn sm ' + (u.cocreator ? 'bad' : 'ok') + '" data-toggle-cc="' + u.id + '" data-cc-val="' + (u.cocreator ? '0' : '1') + '">' +
              (u.cocreator ? '撤销共创' : '授共创者') + '</button>' +
            '<button type="button" class="btn sm ' + (u.studioReviewer ? 'warn' : 'vio') + '" data-toggle-rev="' + u.id + '" data-rev-val="' + (u.studioReviewer ? '0' : '1') + '">' +
              (u.studioReviewer ? '撤销审批' : '授审批者') + '</button>' +
          '</div>') +
      '</div>';
      $('member-list').innerHTML = (r.cocreators || []).map(renderUserRow).join('') || '<div style="color:#88a4c2;font-size:12px">暂无已授权成员</div>';
      $('member-search-res').innerHTML = q ? ((r.searchResults || []).map(renderUserRow).join('') || '<div style="color:#88a4c2;font-size:12px">未找到匹配账号</div>') : '';
      $('members-modal').querySelectorAll('[data-toggle-cc]').forEach((b) => {
        b.onclick = async () => {
          try {
            const res = await api('/api/studio-cloud/admin/cocreators', {
              method: 'POST',
              body: JSON.stringify({ userId: Number(b.dataset.toggleCc), enabled: b.dataset.ccVal === '1' }),
            });
            toast(res.cocreator ? '✅ 已授权「' + res.name + '」为共创者' : '已撤销共创权限');
            loadMembers($('member-q').value.trim());
          } catch (err) { toast('❌ ' + err.message); }
        };
      });
      $('members-modal').querySelectorAll('[data-toggle-rev]').forEach((b) => {
        b.onclick = async () => {
          try {
            const res = await api('/api/studio-cloud/admin/cocreators', {
              method: 'POST',
              body: JSON.stringify({ userId: Number(b.dataset.toggleRev), studioReviewer: b.dataset.revVal === '1' }),
            });
            toast(res.studioReviewer ? '🛡️ 已授权「' + res.name + '」为高级审批者' : '已撤销审批者权限');
            loadMembers($('member-q').value.trim());
          } catch (err) { toast('❌ ' + err.message); }
        };
      });
    } catch (e) { toast('❌ ' + e.message); }
  }
  $('btn-members').onclick = () => { $('admin-menu').classList.remove('open'); $('members-modal').classList.add('open'); loadMembers(''); };
  $('btn-close-members').onclick = () => $('members-modal').classList.remove('open');
  $('btn-search-member').onclick = () => loadMembers($('member-q').value.trim());
  $('member-q').onkeydown = (e) => { if (e.key === 'Enter') loadMembers($('member-q').value.trim()); };

  $('btn-refresh-oss').onclick = async () => {
    $('admin-menu').classList.remove('open');
    try {
      const r = await api('/api/studio-cloud/admin/refresh-oss', { method: 'POST', body: '{}' });
      toast('🔄 已刷新图库（' + r.baseCount + ' 张）');
      await init();
    } catch (e) { toast('❌ ' + e.message); }
  };

  async function init() {
    try {
      S.data = await api('/api/studio-cloud/bootstrap');
      const v = S.data.viewer || {};
      if (v.isAdmin) $('admin-menu-wrap').style.display = 'block';
      const rc = $('viewer-role-chip');
      if (rc) {
        rc.classList.remove('hidden', 'adm', 'rev');
        if (v.isAdmin) { rc.textContent = '👑 总管理员'; rc.classList.add('adm'); }
        else if (v.isReviewer) { rc.textContent = '🛡️ 高级审批者'; rc.classList.add('rev'); }
        else { rc.textContent = '✨ 共创者'; }
      }
      const rBtn = $('tab-reviews-btn');
      if (rBtn && !v.isReviewer) {
        rBtn.childNodes[0].textContent = '📋 我的方案 ';
      }
      const hasPending = allProposals().some((p) => p.status === 'pending_review');
      S.reviewFilter = (v.isReviewer && hasPending) ? 'pending_review' : 'all';
      updatePendingProposalBadge();
      loadContentData(false);
      const rawHash = String(location.hash || '').replace(/^#/, '');
      if (rawHash.startsWith('content=')) {
        const sub = rawHash.slice(8);
        if (['npc', 'kb', 'event'].includes(sub)) S.contentSub = sub;
        S.mainTab = 'content';
        syncStageViews();
        renderSide();
      } else if (rawHash.startsWith('mod=')) {
        const targetId = decodeURIComponent(rawHash.slice(4));
        const hit = findModuleById(targetId);
        if (hit) {
          if (hit.kind === 'building' && hit.campus) S.campus = hit.campus;
          switchCampus(S.campus || 'xueyuanlu');
          selectModule(hit.id);
        } else {
          syncStageViews();
          switchCampus(S.campus || 'xueyuanlu');
        }
      } else {
        syncStageViews();
        switchCampus(S.campus || 'xueyuanlu');
      }
    } catch (e) {
      $('side-body').innerHTML = '<div class="empty-guide"><div class="ico">⚠️</div><div>' + esc(e.message) + '</div></div>';
    }
  }
  init();
})();
</script>
</body>
</html>`;
}

module.exports = { renderCloudStudioPage };
