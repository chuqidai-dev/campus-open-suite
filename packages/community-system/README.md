# @campus-suite/community-system

虚拟社区、社团空间、AI 社团建筑师、校园论坛与实时多人联机全栈模块（前后端洁净分目录）：
- **`client/` (ESM 前端)**：
  - `community-stage.js` / `community-templates.js` / `community-ui.js`: 支持 S/M/L/XL 社团大礼堂与社员独立小屋串门、四面体 1m 网格实时编辑（地板+双墙真剖窗+通透吊顶）、AI 社团建筑师、书架知识库与一键折叠全屏 3D；
  - `campus-online-ui.js` / `forum-config.js` / `campus-xiaoxiao-ui.js` / `i18n.js`: 电子学生卡主页、好友实时位置、校园论坛、AI 导览助手与中/英/法三语框架；
- **`server/` (CommonJS 后端)**：
  - `community-api.js` / `api.js` / `online.js` / `server.js`: 社团与小屋持久化、防巨物化人体工学护栏、WebSocket 多人实时位置与聊天同步；
  - `content-filter.js` / `moderation-adapter.js` / `captcha-adapter.js` / `mailer.js` / `xiaoxiao-memory.js`: 本地敏感词、可插拔云审与验证码、SMTP 邮件与 AI 记忆限流（全套配置见 `config/*.example.json`）。
