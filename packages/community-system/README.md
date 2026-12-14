# @campus-suite/community-system

星布谷地式全屏小屋装修、番茄目标虚拟自习室、119 款 Solar 社团徽章与实时多人联机全栈模块（v1.3.0，前后端洁净分目录）：
- **`client/` (ESM 前端)**：
  - `community-templates.js` / `community-stage.js` / `community-ui.js` / `deco-catalog.js` / `deco-cozy-ui.js`: **星布谷地式全屏沉浸装修台**（18 套整屋主题、16 款地板、14 款墙面、5 款零动态光源 60fps 实时流动 RGB 灯墙、手办/黑胶/公路车/数码极客大件与 26 类家具交互、共享纹理 LRU 缓存）；
  - `study-catalog.js` / `study-room-scene.js` / `study-panel.js` / `study-goals-ui.js` / `study-desk-visual.js`: **虚拟自习室 × 番茄目标与循环习惯 v2.2**（我的小屋私人自习、小组公共自习大厅、12 座公共室/4 座私密小室、Checklist、56 天热力图、AI 目标拆解与努力复盘、3D 书桌番茄星光罐与盆栽、全站半透明磨砂玻璃 UI）；
  - `club-badge-catalog.js` & `club-badge-solar-svgs.js`: 119 款 `Solar Bold Duotone` 莫兰迪矢量社团徽章 × 10 套和谐配色（彻底禁传自定义图片免审零风险）；
  - `campus-online-ui.js` / `campus-xhs-meet-ui.js` / `campus-xiaoxiao-ui.js` / `forum-config.js` / `i18n.js`: 电子学生卡主页、拍立得双人合影、好友联机同步、AI 导览与中/英/法三语框架；
- **`server/` (CommonJS 后端)**：
  - `study-api.js` / `deco-api.js` / `community-api.js` / `pixel-id.js` / `api.js` / `online.js` / `server.js`: 番茄目标/习惯/打卡持久化、家装所有权与自习兑换校验、WebSocket 实时位置/二段跳/牵手飞行/自习防切屏广播；
  - `content-filter.js` / `moderation-adapter.js` / `captcha-adapter.js` / `mailer.js` / `xiaoxiao-memory.js`: 本地敏感词、可插拔云审与验证码、SMTP 邮件与 AI 记忆限流（全套配置见 `config/*.example.json`）。
