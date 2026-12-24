# Campus Open Suite

> **合规 · 共创 · 规范化 · 代码简洁 —— 基于参考高程与水彩低模美学的开源 3D 风格化校园引擎与代码化像素角色套件（`v1.5.0 · Workflow v5.0`）**

[![Zero npm install](https://img.shields.io/badge/deps-zero%20npm%20install-2ea043)](#五30-秒启动与自动化门禁)
[![Node 20+](https://img.shields.io/badge/node-20%2B%20native%20ESM-3b82f6)](#五30-秒启动与自动化门禁)
[![Compliance Gate](https://img.shields.io/badge/compliance-automated%20hygiene%20%26%20desensitization-0ea5e9)](#一五大核心定位)
[![License: Non-Commercial ShareAlike](https://img.shields.io/badge/license-Non--Commercial%20%C2%B7%20ShareAlike%20%C2%B7%20Anti--Monopoly-f59e0b)](./LICENSE)

![Campus Open Suite — 晴空 × 黄昏 × 夜晚同机位三时段水彩风格化校园全景（纯 3D 实机直出）](docs/images/showcase_00_hero_tri_time.png)

---

## 一、五大核心定位

Campus Open Suite 不是传统意义上依赖重型商业引擎或倾斜摄影贴图的“写实数字孪生”，而是一次围绕**合规底线、社区共创、工程规范、代码洁净度与高辨识度风格化造型**展开的开源探索：

| 核心维度 | 我们在坚持什么 | 工程落地 |
|---|---|---|
| **1. 合规先行**<br>*(Compliance-by-Design)* | 把脱敏与隐私红线写进架构与自动门禁，而不只是口头约定 | • **零实拍上传**：参考照片与测绘资料仅留存创作者本地电脑，仓库与平台零隐私照片入库；<br>• **自动脱敏清洗**：建筑与室内自动剥离真实房号、行政部门名、商业 Logo、真校徽、监控/消防/配电设施与屋顶设备杂件；<br>• **CI 硬拦截**：`npm run hygiene` 自动扫描密钥、域名、私图与违规文本，遵循 [非商用 · 强共享 · 反垄断协议](./LICENSE)。 |
| **2. 零冲突共创**<br>*(Plug-and-Play Co-Creation)* | 独立自建或并入大世界，无需触碰核心代码，天然适配多人与 AI 协同 | • **4 大插卡轨道**：新校园地图 `maps/<id>/` · 建筑分片 `zones/<id>.js` · 小游戏玩法 `plugins/<id>/` · 像素校服 `outfits/<id>.json`；<br>• 一键脚手架 `init-map` / `init-game` / `shard-zones`，支持 GitHub PR / GitLab MR 自动体检，永久保留署名权。 |
| **3. 工程规范化**<br>*(Deterministic Gates)* | 用自动化契约与量化门禁代替“凭感觉肉眼调参” | • **两步建校法**（[TWO_STEP_WORKFLOW.md](docs/TWO_STEP_WORKFLOW.md)）+ **景观设计思维 Skill**（[landscape-design-thinking](skills/landscape-design-thinking/SKILL.md)）+ **9 大景观尺规铁律**（[LANDSCAPE_HARD_RULES.md](docs/LANDSCAPE_HARD_RULES.md)）；<br>• 一键基座构建（`build-base` / `auto-align`）→ 真北底图 `sha256` 锁 → 2D 矢量平面剖分（Site Compiler v2）→ `0.125m` 路网微 X 光（`road-xray`）→ 原型分流精雕门禁（`fidelity-gate`）+ 合规 Gate 2C（`compliance_rules`）→ **43 项** Workflow 回归自测（`test:workflow`）。 |
| **4. 代码简洁洁净**<br>*(Zero-Bloat Modular Code)* | 拒绝过度封装与黑盒构建链，人类开发者和 AI 都能直接读懂并修改 | • **零 `npm install`、零构建黑盒、零外部 CDN**：仅需 Node.js 20+ 原生 ESM；<br>• 9 大职责包严格单向依赖，由 `@campus-suite/contracts` 隔离边界，`apps/demo-campus` 30 秒开箱启动。 |
| **5. 参考高程 × 风格美学**<br>*(Stylized Elevation Aesthetics)* | **洗去真实敏感信息，保留真实高程与空间尺度**，追求干净耐看的艺术造型 | • 参考真实地形高程、屋顶形制与建筑比例关系，通过**洁净低模体块 × 水彩像素着色 × `#768` 物理建筑玻璃 × 四季昼夜光影 × 中式块面水岸**统一视觉语言；<br>• 同一套渲染管线自动适配 PC 端高清水彩与移动端复古掌机像素质感。 |

---

## 二、3D 像素小人核心亮点：可捏脸 · 全代码化 · 骨骼拆解适配多游戏模式

角色系统（[`packages/avatar-studio/`](packages/avatar-studio/README.md)）是本项目极具特色的独立核心包，**零外部 FBX/GLB 重型模型文件、零商业骨骼绑定依赖**，完全通过简洁可读的 JavaScript 代码驱动：

- **🎨 全参数可捏脸（FaceDNA v3）** — [`pixel-face-rig.js`](packages/avatar-studio/src/pixel-face-rig.js)
  - 摒弃静态贴图换脸，采用纯代码 **9 大独立五官分块**（眼型 / 上眼线 / 下眼线 / 睫毛眼角 / 瞳孔高光 / 眉毛 / 鼻子 / 嘴巴 / 腮红面纹），支持分块选款、自由调色、大小/间距/偏移微调与 **24 种动态像素情绪**（自然眨眼、说话口型、视线张望），可编码为极短 `BFD2_` 参数分享码跨端无损同步。
- **💻 100% 代码化造型与服装烘焙** — [`character.js`](packages/avatar-studio/src/character.js) · [`pixel-human-skin.js`](packages/avatar-studio/src/pixel-human-skin.js) · [`pixel-diy-creator.js`](packages/avatar-studio/src/pixel-diy-creator.js)
  - 全身采用统一 `~1.50 cm/px` 精像素网格与 `128×128` 锐利图集（`NearestFilter` 零糊边、零额外 DrawCall），内置 **8 部位校园衣橱** 与 **插卡 JSON 服饰自动发现**（`outfits/*.json`）；
  - 内置 `37×74` 正/背整身 T 型纸样 2D→3D 实时烘焙引擎与**纯浏览器本地 MC（`64×64` / `64×32`）皮肤格式解码映射**（不传图、零服务端负担）。
- **🦴 多节骨骼拆解 × 适配多种游戏模式** — [`pixel-rig-motion.js`](packages/avatar-studio/src/pixel-rig-motion.js)
  - 将 **头部 / 颈部 / 躯干 / 大臂 / 肘关节 / 小臂 / 手 / 大腿 / 膝关节 / 小腿 / 鞋履** 完整分层拆解，并内置双马尾、高马尾、披肩长发与围巾的**次级弹簧物理**及可调**体型 DNA**（严格锁死 `y=0.000m` 鞋底接地防浮空）；
  - 同一套轻量代码化骨骼无需重做模型，即可直接驱动 **开放校园漫游 / 跑步与二段跳 / 骑行与驾车 / 足球·篮球·排球·网球球类互动 / 伏案虚拟自习 / 无暴力《猫鼠追逐》 / HD-2D 格斗 / 巡逻 QTE** 等多元游戏模式。

| 8 部位代码化衣橱与 360° 像素角色展台 | 同一套拆解骨骼驱动：虚拟自习室 × 多模式互动 |
|---|---|
| ![8-Slot Code-Driven Pixel Wardrobe](docs/images/showcase_18_wardrobe_8slot.png) | ![Multi-Mode Avatar in Cozy Study Room](docs/images/showcase_19_cozy_study_room.png) |

---

## 三、风格化建筑与光影探索实机画廊

> 以下画面均由本引擎纯代码几何与水彩像素管线 **实机直出（零后期 PS）**，呈现「参考高程与空间比例 × 洁净屋顶零杂件 × `#768` 物理建筑玻璃 × 四季昼夜氛围」的风格化造型探索；仓库自带脱敏示范园 `starter-template` 开箱即跑。

| 新古典礼堂 · 黄金黄昏山花全景（参考高程比例与块面浮雕） | 大尺度门洞与彩绘大台阶 · `#768` 物理建筑玻璃中庭 |
|---|---|
| ![Golden Sunset Pediment](docs/images/showcase_01_concert_hall_sunset.png) | ![Portal Archway & Grand Painted Stairs](docs/images/showcase_02_newmain_portal_day.png) |

| 空中庭院 · `#768` 物理玻璃（上方映天 × 下方映景零闪烁） | 夜景逐窗 `1:1` 锁框暖光与零倒影纯发光法则 |
|---|---|
| ![#768 Physical Building Glass](docs/images/showcase_03_newmain_courtyard_glass.png) | ![Night Exact Per-Pane Window Lights](docs/images/showcase_04_newmain_portal_night.png) |

| 中式古典块面水岸与拱桥 · 晴空实时镜面水倒影 | 黄金黄昏镜湖 · 水面晚霞与暖灯楼群倒影 |
|---|---|
| ![Sunny Lotus Pond Real-Time Mirror](docs/images/showcase_05_pond_day_mirror.png) | ![Golden Sunset Mirror Pond](docs/images/showcase_06_pond_sunset_mirror.png) |

| 简洁屋顶零设备硬红线 · 洁净脱敏建筑群全景 | 多层 1:1 可进入室内空间（单层懒构 LRU + 脱敏平面） |
|---|---|
| ![Clean-Roofline Aerial](docs/images/showcase_17_clean_roofs_aerial.png) | ![1:1 Multi-Floor Library Interior](docs/images/showcase_16_library_interior_1to1.png) |

| 莫奈冬雪与结冰水面 · 季节氛围切换 | 开源示范园 `starter-template` 开箱即用全栈演示 |
|---|---|
| ![Monet Winter Frozen Lake](docs/images/showcase_07_winter_frozen_lake.png) | ![Starter Template Open Demo](docs/images/showcase_20_starter_open_demo.png) |

<details>
<summary>📱 展开查看：同一套管线的跨端风格自适应（PC 高清水彩 vs 手机复古掌机像素风）与更多细节</summary>

| 叠台曲阶、皮克敏野花与可吹散蒲公英 | 夜景体育场体积光束 × 拆解骨骼 AI 绿茵足球 |
|---|---|
| ![Garden Terraces & Wildflowers](docs/images/showcase_15_garden_terraces_flora.png) | ![Night Stadium Volumetric Floodlights & AI Soccer](docs/images/showcase_08_night_stadium_floodlights.png) |

| 手机横屏（`844×390`）· 浓郁复古像素颗粒 + 虚拟摇杆 | 手机横屏（`844×390`）· 黄昏水岸低功耗流畅模式 |
|---|---|
| ![Mobile Landscape Pixel Mode - Stairs](docs/images/showcase_11_mobile_land_newmain.png) | ![Mobile Landscape Pixel Mode - Sunset Pond](docs/images/showcase_12_mobile_land_pond_sunset.png) |

</details>

---

## 四、洁净 Monorepo 架构（9 大低耦合独立包）

每个包均有独立职责、独立 `package.json` 与 `README.md`，可整套启动，也可只抽取你需要的模块（例如单独复用 `art-engine` 水彩管线，或单独抽取 `avatar-studio` 代码化捏脸小人）：

| 包路径 | 核心职责 | 文档 |
|---|---|---|
| `packages/contracts/` | 跨模块零耦合契约：`CampusWorldBridge` / `AuthAdapter` / `ActivityFeedProvider` / `CommunityPlugin` | [README](packages/contracts/README.md) |
| `packages/art-engine/` | 0 向上依赖渲染层：水彩像素着色、`#768` 物理玻璃（`fwidth()` 抗闪 + 逐窗锁框）、1px 描边、吉卜力天空、**第一人称漫游控制器（`3D / 第一人称`）**、**PC HLOD 与微构件剔除**、天气与雪景 | [README](packages/art-engine/README.md) |
| `packages/world-kits/` | 风格化建筑（洁净屋顶红线）、**标准化 1:1 室内套件（`interior-kit/`）与接近自动平滑开门**、2D 布尔圆角步径、中式块面水岸与水彩水 shader、水生植物、通用绿园野花生态、**CozyTrees v2.0（含 Layer-7 树影代理）**、空间分格车辆 LOD、蓝图编译器与 Site Compiler v2 | [README](packages/world-kits/README.md) |
| `packages/avatar-studio/` | **可捏脸·全代码化·多节拆解骨骼 3D 像素小人**（FaceDNA v3 捏脸 UI、次级弹簧运动、2D→3D 纸样与本地 MC 皮肤解码、8 部位衣橱、JSON 插卡服饰、通用座椅交互） | [README](packages/avatar-studio/README.md) |
| `packages/map-system/` | **多校共享 Stage 3A 运行时基座（`base-world/`）**、插卡地图自动发现（`maps/*/manifest.json`）、多校区热切换与 GPU 回收、2D/3D 导览图、脱敏多层矢量室内图（`sanitizeIndoorPlan`）与 `starter-template` | [README](packages/map-system/README.md) |
| `packages/minigames-system/` | 插卡玩法插件标准（`plugins/` + `starter-campus-quiz` 范本 + `init-game`）与 3 个多模式小游戏（猫鼠追逐 / HD-2D 格斗 / 巡逻 QTE） | [README](packages/minigames-system/README.md) |
| `packages/community-system/` | 全屏小屋装修、番茄虚拟自习室、社团徽章、实时联机同步与服务端状态模块 | [README](packages/community-system/README.md) |
| `packages/activities-system/` | 实体活动 API、3D 建筑光柱信标与无密钥服务端适配器 | [README](packages/activities-system/README.md) |
| `packages/workflow-tools/` | **Workflow v5.0 规范化门禁与一键建校套件**：`build-base` / `auto-align` / `whitebox-exclude` / `fetch-refs`、合规 Gate 2C（`compliance_rules`）、底图锁、路网微 X 光、原型分流 `fidelity-gate`、`hygiene` 与 **43 项**回归自测 | [README](packages/workflow-tools/README.md) |
| `apps/demo-campus/` | 零构建演示宿主：自动扫描 `/api/maps`、`/api/outfits`、`/api/games`，30 秒本地开箱运行 | [README](apps/demo-campus/README.md) |

---

## 五、30 秒启动与自动化门禁

仅需 **Node.js 20+**，无需 `npm install`：

```bash
# 1. 启动开源演示站（自动发现插卡地图、服饰与玩法插件）
npm run dev
# 访问 http://127.0.0.1:8123/

# 2. 四道自动化规范与合规门禁（提交 PR 前推荐一键跑通）
npm run verify            # 语法、导入完整性与静态防闪校验
npm run hygiene           # 零密钥、零私图、零敏感域名与架构分层合规体检
npm run validate:dropins  # 插卡地图 / 社区服饰 / 玩法插件契约校验
npm run test:workflow     # Workflow v5.0 全量 43 项正反回归自测
```

> 如需本地接入邮箱、飞书或自定义审核服务，请复制 [`config/`](config/) 中的 `*.example.json` 并在本地填写配置；真实密钥文件已被 `.gitignore` 与 `hygiene_scan.mjs` 双重拦截，严禁入库。

---

## 六、5 分钟零冲突共创指南（人类 & AI 友好）

无论你想 **Fork 独立建设自己的校园/创意世界**，还是 **提交 PR/MR 并入共创大世界**，4 类高频创作均已做到目录隔离、零改核心代码：

- **① 新增一座校园/园区地图**：`npm run init-map -- --id=my-campus --name="我的校园"` → 编辑 `packages/map-system/maps/my-campus/`（[规范](packages/map-system/maps/README.md)）
- **② 新增一个校园小游戏/互动玩法**：`npm run init-game -- --id=my-game --name="我的玩法"` → 编辑 `packages/minigames-system/plugins/my-game/`（[规范](packages/minigames-system/plugins/README.md)）
- **③ 新增一套像素校服/装扮**：在 `packages/avatar-studio/outfits/` 新增 1 个 `<id>.json`（[规范](packages/avatar-studio/outfits/README.md)）
- **④ 多人并发精修楼宇分片**：`npm run shard-zones -- --map=my-campus --zones="library:L1" --mode=incremental --per-zone --apply`

> ⚡ **用你自己的 AI 编程助手（Antigravity / Claude Code / Cursor / Codex）直接开工**：打开 **[docs/AI_COCREATE_QUICKSTART.md](docs/AI_COCREATE_QUICKSTART.md)** 复制现成开场提示词即可 30 秒按规范起步！

---

## 七、开源底线与配套文档

本项目免费开放全部源码、规范与工具链，采用定制化 **[非商用 · 强共享 · 反垄断开源协议（v1.1）](./LICENSE)**：
1. **严禁任何商业使用**：未经书面授权，禁止收费产品/内购/广告变现、有偿外包交付或打包为闭源商业资产库；
2. **严禁垄断与排他独占**：任何个人、社团或机构均不得宣称为“唯一官方独占版本”或排斥他人构建平行版本；
3. **强共享与永久署名**：衍生修改与公网部署必须同等开源，所有共创者永久保留原创署名权（`Co-authored-by` + 界面 `author`）。

**完整文档导航**：
[两步建校固定工作流](docs/TWO_STEP_WORKFLOW.md) · [景观与道路尺规铁律](docs/LANDSCAPE_HARD_RULES.md) · [AI 协同共创速查卡](docs/AI_COCREATE_QUICKSTART.md) · [跨包架构设计](docs/ARCHITECTURE.md) · [美术与风格化规范](docs/ART_STYLE_GUIDE.md) · [Workflow v5.0 建图规范](WORKFLOW.md) · [建校 AI 技能](skills/campus-builder/SKILL.md) · [景观设计 AI 技能](skills/landscape-design-thinking/SKILL.md) · [共创指南](CONTRIBUTING.md) · [LICENSE](./LICENSE) · [CLA](./CLA.md) · [共创积分与回馈](./REWARDS.md)
