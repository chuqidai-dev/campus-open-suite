# Campus Open Suite — 全栈开源 3D 水彩像素校园平台

> **一套零外部 CDN 依赖、模块高度解耦、全栈脱敏的 3D 水彩像素风校园平台开源套件**：涵盖 **3D 美术渲染引擎（`#768` 真实物理建筑玻璃 + 1px 描边 + 零闪烁水彩树）**、**三层建模原语库**、**`128×128` 像素角色与换装工坊**、**多校区导览地图系统**、**校园实体活动通知与 3D 光柱系统**、**虚拟社区（社团大礼堂/社员小屋四面体编辑/AI 社团建筑师/论坛/实时联机）**、**互动小游戏合集** 以及 **Workflow v3.3 工业化 AI 建图与自动化质量门禁工具链**。

![Large-Scale Watercolor-Pixel Campus Showcase](docs/images/case_scale_aerial.png)

---

## 一、9 大洁净模块一览（Monorepo 边界清晰、可独立复用）

| 模块路径 | 包名 | 核心职责 | 独立说明 |
|---|---|---|---|
| `packages/contracts/` | `@campus-suite/contracts` | 4 份跨模块零耦合契约（`CampusWorldBridge` / `AuthAdapter` / `ActivityFeedProvider` / `CommunityPlugin`） | [README](packages/contracts/README.md) |
| `packages/art-engine/` | `@campus-suite/art-engine` | 3D 水彩像素着色、`#768` 物理建筑玻璃（上方映天×下方映建筑/分帧烘焙/夜景零倒影纯发光）、1px 描边+MSAA/FXAA、天空、合批、防 X-Ray 遮挡、雪景 | [README](packages/art-engine/README.md) |
| `packages/world-kits/` | `@campus-suite/world-kits` | 建筑/水体/园林/球场/预制微场景/零闪雕塑树（CozyTrees）/单车汽车 17 套通用程序化建模原语库 | [README](packages/world-kits/README.md) |
| `packages/avatar-studio/` | `@campus-suite/avatar-studio` | `128×128` Q 版体素角色、13 套服饰×30 配色实时换装、3D 像素表情、巡游行人、NPC 对话与云端服装工坊 | [README](packages/avatar-studio/README.md) |
| `packages/map-system/` | `@campus-suite/map-system` | 多校区热切换（含完整 GPU `dispose()`）、2D/3D POI 交互导览大地图、标准 Geo Schema 与开箱即用 `starter-template` 示范园 | [README](packages/map-system/README.md) |
| `packages/activities-system/` | `@campus-suite/activities-system` | 校园实体活动 CRUD 与审核 API、3D 建筑悬浮活动光柱插件（`ActivityPinLayer`）、飞书/Webhook/ICS 零密钥通知适配器 | [README](packages/activities-system/README.md) |
| `packages/community-system/` | `@campus-suite/community-system` | `client/`（社团大礼堂与社员小屋 4 面 1m 网格编辑器、AI 社团建筑师、论坛/学生卡/好友/AI 导览/三语）+ `server/`（社区/认证/WebSocket 多人联机/敏感词与云审适配器） | [README](packages/community-system/README.md) |
| `packages/minigames-system/` | `@campus-suite/minigames-system` | 4 大独立校园小游戏：`brawler/`（HD-2D 像素对战）、`shooter/`（3D 射击+联机）、`flight/`（低空航模）、`patrol-qte/`（巡逻与走廊 QTE） | [README](packages/minigames-system/README.md) |
| `packages/workflow-tools/` | `@campus-suite/workflow-tools` | Workflow **v3.3** 跨平台零硬编码 CLI、渐进拆楼脚手架、6 立面防空壳与评审签字门禁、自动四立面拍图、`chrome_lock`、`hygiene_scan` 与 11 项正反自测 | [README](packages/workflow-tools/README.md) |
| `apps/demo-campus/` | `@campus-suite/demo-campus` | 零配置可运行演示应用，通过 `CampusWorldBridge` 拼装 3D 示范园 + 角色换装 + 活动光柱与 POI 传送 | [README](apps/demo-campus/README.md) |

---

## 二、极速上手（仅需 Node.js 20+，零 `npm install` 即可运行）

```bash
# 1. 一键启动全栈演示应用（3D 水彩像素示范园 + 换装 + 活动光柱 + POI 传送）
npm run dev
# 浏览器打开 http://127.0.0.1:8123/

# 2. 全仓语法、相对导入完整性与防闪静态校验（Gate 1）
npm run verify:all

# 3. 开源安全、零密钥与零硬编码合规体检
npm run hygiene

# 4. 运行 Workflow v3.3 11 项正反例自动化自测
npm run test:workflow

# 5. 对示范园运行全套 Gate 1 + Gate 2(CAD+Live 3D) + Gate 3(防闪) + Hygiene 终检
npm run check:starter
```

> 如需启用社区/活动/邮件/飞书/AI 社团建筑师等外部服务，请复制 `config/*.example.json` 并填入你自己的本地配置（真实密钥文件已被 `.gitignore` 与 `hygiene_scan.mjs` 双重拦截，严禁入库）。

---

## 三、配套权威规范与治理文件
- 架构与跨包零耦合契约：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Workflow v3.3 工业化建图与四禁铁律：[WORKFLOW.md](WORKFLOW.md) · [AGENTS.md](AGENTS.md)
- 全栈水彩像素风与 `#768` 物理玻璃美术规范：[docs/ART_STYLE_GUIDE.md](docs/ART_STYLE_GUIDE.md)
- 开源协议（非商用 · 强共享 · 反垄断 v1.0）：[LICENSE](LICENSE) · [CLA.md](CLA.md) · [REWARDS.md](REWARDS.md) · [CONTRIBUTING.md](CONTRIBUTING.md)
