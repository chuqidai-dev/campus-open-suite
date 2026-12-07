# @campus-suite/demo-campus

零配置、零外部依赖开箱即用演示应用，通过 `@campus-suite/contracts` 中的 `CampusWorldBridge` 零入侵拼装全部子包：
- 3D 水彩像素风渲染管线 + `#768` 物理建筑玻璃 + 昼/黄昏/夜切换（`@campus-suite/art-engine`）
- `starter-template` 开源示范园区与多校区切换器（`@campus-suite/map-system` + `@campus-suite/world-kits`）
- `128×128` Q 版体素像素角色与 13 套×30 色实时换装（`@campus-suite/avatar-studio`）
- 3D 活动光柱覆盖层与 POI 一键传送抽屉（`@campus-suite/activities-system`）
- 内置轻量示例 `/api/events`、`/api/health` 接口与模块边界总览

启动命令（仓库根目录）：
```bash
npm run dev
# 访问 http://127.0.0.1:8123/
```
