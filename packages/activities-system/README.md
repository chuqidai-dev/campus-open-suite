# @campus-suite/activities-system

地图关联的校园实体活动通知与 3D 导览系统：
- `src/activity-pin-layer.js` (ESM): 经 `CampusWorldBridge` 在 3D 建筑上方挂载轻量活动光柱与悬浮晶体，零入侵地图源码；
- `server/events-api.js` (CommonJS): 校园讲座/社团/演出/赛事活动 CRUD、POI 坐标锚定、时间范围聚合与审核状态机；
- `server/adapters/feishu-adapter.js` & `webhook-adapter.js`: 可插拔飞书多维表格/Webhook/ICS 日历同步适配器（零硬编码密钥，详见 `config/feishu.example.json`）。
