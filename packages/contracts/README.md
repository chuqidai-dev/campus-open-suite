# @campus-suite/contracts

跨模块零耦合契约层（所有业务模块之间禁止直接跨包访问内部实现，统一经由本包 4 份契约通信）：
- `createCampusWorldBridge`: 传送、多校区切换、POI 列表、3D 悬浮活动光柱挂载与事件总线；
- `createAuthAdapter` / `createLocalDevAuthAdapter`: 可插拔身份认证与 RBAC 角色中间件契约；
- `validateActivityEvent` / `createActivityFeedClient`: 校园实体活动与通知标准 Schema；
- `defineCommunityPlugin` / `createPluginHost`: 虚拟社区、社团箱庭与小游戏生命周期挂载协议。
