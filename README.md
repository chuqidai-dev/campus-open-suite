# Campus Open Suite · 全栈开源 3D 水彩像素校园共创平台（`v1.3.0`）

> **一套零外部 CDN 依赖、模块洁净解耦、原生支持“插卡式零冲突共创”的 3D 水彩像素风校园开源全栈平台（持续迭代打磨中）。**
> 覆盖 **3D 水彩像素渲染与 `#768` 真实物理建筑玻璃引擎** · **四季多源卫星融合 + Site Compiler v2 + 中式园林 6 原型块面水岸 + 皮克敏野花/蒲公英/低多边形飞鸟生态套件** · **8 部位 `128×128` 像素校园衣橱与插卡服饰工坊** · **多校区热切换 + 多层 1:1 室内矢量导览 + 插卡式新场景注册表** · **实体活动 3D 光柱通知** · **星布谷地式全屏小屋装修 / 番茄目标虚拟自习室 v2.2 / 119 款 Solar 徽章 / 实时联机** · **无暴力《猫鼠追逐》等 3 大校园小游戏** · **Workflow v4.6 硬锁零幻觉 AI 建图技能（`skills/campus-builder/SKILL.md`）、简洁屋顶零设备硬闸、L1 精雕度门禁与 Git Worktree 隔离 AI 共创沙盒**。

![Campus Open Suite — 晴空 × 黄昏 × 夜晚同机位三时段全校大鸟瞰无缝融合首图（纯 3D 无 UI 实机直出）](docs/images/showcase_00_hero_tri_time.png)

---

## 🎯 两种打开方式：独立自建 × 加入虚拟校园共创世界

无论你是想**自己独立做一个新校园/创意空间**，还是想**加入我们一起把虚拟校园大世界越做越大**，这套开源套件都已为你铺好零冲突路径：

| 使用方式 | 适合谁 | 你能做什么 |
|---|---|---|
| **方式一 · 拿走代码独立自建**<br>*(Fork / Clone 独立开发)* | 想为**自己的母校、园区、小镇、工作室或任意虚构世界**搭建 3D 水彩像素空间的人 | 直接复用全部 9 大模块（渲染引擎、`#768` 玻璃、中式水岸与生态组件、8 部位衣橱、多层室内与插卡场景、全屏装修与番茄自习室、猫鼠追逐小游戏与 Workflow v4.6 工具链），在遵循 [非商用 · 强共享 · 反垄断协议](./LICENSE) 的前提下自由二次开发与部署。 |
| **方式二 · 成为共创者并入大世界**<br>*(插卡目录 PR/MR 或直交维护者)* | 想**参与优化现有校园（如北航学院路/沙河/杭州等校区共建）**，或想**把自己的学校/像素校服接入这个统一的开源虚拟校园世界**的共创者 | 1. 认领楼宇分片 / 渲染 / UI / 小游戏优化；<br>2. 在 `packages/map-system/maps/<your-school>/` 新增插卡地图包，或在 `packages/avatar-studio/outfits/<id>.json` 新增一套像素校服，零改核心代码合入主世界，永久保留署名并纳入 [REWARDS.md](./REWARDS.md) 共创积分体系！ |

---

## 一、开源底线与共创公约（使用与共创前请先阅读）

本项目面向个人学习、学术研究与非营利校园/公益社区共创**免费开放全部源码、规范与工具链**，采用定制化 **[非商用 · 强共享 · 反垄断开源协议（v1.1）](./LICENSE)**，严格执行以下三大底线：

1. **严禁任何商业使用（Strict Non-Commercial）**
   未经维护方书面授权，禁止一切直接或变相商用——包括收费产品/SaaS/内购/广告变现、企业/高校/政府有偿外包交付（3D 校园定制、数字孪生、元宇宙宣传、招投标）、付费课程/模板商店售卖，以及“免费外壳 + 收费地图/皮肤/后端”或打包为闭源商业资产库。
2. **严禁垄断、独占与排他指定（Anti-Monopoly & Anti-Exclusivity）**
   任何个人、社团、商业机构或校方均**不得**将基于本项目搭建的校园作品声明为“唯一官方独占/排他合法版本”，严禁排斥、封锁或打压其他师生与开源创作者构建同校/同区域的平行版本。
3. **强共享、永久署名与网络部署透明（ShareAlike + Attribution + Network Copyleft）**
   所有衍生修改（**包含公网部署的社区/活动后端**）必须在显著位置保留版权声明与本仓库链接，并以同等严格的本协议公开源码，杜绝云端套壳闭源。

> **共创者权益保障**：无论你通过 **GitHub PR / GitLab MR** 提交，还是把做好的文件夹打包发给维护方代为合并，你均**永久保留原创著作权与署名权**（Git `Co-authored-by` + 界面 `author` 展示）。详情必读：
> **[LICENSE（许可正文）](./LICENSE)** · **[CLA.md（共创者许可与权益协议）](./CLA.md)** · **[REWARDS.md（共创积分与透明收益回馈机制）](./REWARDS.md)** · **[CONTRIBUTING.md（共创操作指南）](./CONTRIBUTING.md)**

---

## 二、核心技术与标志性地标实机画廊（晨兴音乐厅 · 新主楼 · `#768` 玻璃 · 四季昼夜 · 全栈 UI）

> 以下全部为本引擎与完整青石深海 FF-Flat UI **实机直出截图**（零后期 PS；示范场景取自学院路高完成度核心区。本开源仓内置脱敏可运行演示园、完整去品牌化真实 UI 与插卡式多校区扩展机制，放入 1 个文件夹即可接入任意校园地图）。

| 晨兴音乐厅 · 黄金黄昏完整山花全景（新古典干挂花岗岩与巴洛克浮雕） | 新主楼 · H 座巨型藻井大门洞、彩绘大台阶与 D 座玻璃中庭 |
|---|---|
| ![Sunrise Concert Hall Golden Sunset Full Pediment](docs/images/showcase_01_concert_hall_sunset.png) | ![New Main Portal Archway & Grand Painted Stairs](docs/images/showcase_02_newmain_portal_day.png) |

| 新主楼二层空中花园 · `#768` 物理建筑玻璃（上方映天×下方映景零闪烁） | 新主楼夜景 · 逐窗 `1:1` 锁框暖光与零倒影纯发光法则 |
|---|---|
| ![New Main 2F Courtyard #768 Physical Glass](docs/images/showcase_03_newmain_courtyard_glass.png) | ![New Main Night Exact Per-Pane Locked Window Lights](docs/images/showcase_04_newmain_portal_night.png) |

| 绿园荷花池、中式块面水岸与汉白玉拱桥 · 晴空镜面水倒影、水禽与水彩树（v1.3.0 精修） | 黄金黄昏镜湖 · 实时镜面水倒映满天晚霞与暖灯楼群 |
|---|---|
| ![Sunny Lotus Pond Real-Time 3D Mirror Reflections](docs/images/showcase_05_pond_day_mirror.png) | ![Golden Sunset Lotus Pond Real-Time Mirror Water](docs/images/showcase_06_pond_sunset_mirror.png) |

| 步移景异 · 叠台曲阶、皮克敏野花甸、立体四叶草与可吹散蒲公英（v1.3.0 新增） | 简洁屋顶零设备硬红线 · 建筑群与园林片区全貌（v1.3.0 新增） |
|---|---|
| ![Garden Terraced Stone Stairs, Wildflowers & Dandelions](docs/images/showcase_15_garden_terraces_flora.png) | ![Clean-Roofline Campus District Aerial](docs/images/showcase_17_clean_roofs_aerial.png) |

| 多层 1:1 室内空间 · 图书馆 1F 阅览与自助借还大厅（单层懒构 LRU，v1.3.0 新增） | 开源示范园 `starter-template` 开箱即用全栈界面（Site Compiler v2 + FF-Flat UI） |
|---|---|
| ![1:1 Multi-Floor Library Interior](docs/images/showcase_16_library_interior_1to1.png) | ![Open-Source Starter Template Full UI](docs/images/showcase_20_starter_open_demo.png) |

| 8 部位 `128×128` 校园衣橱 · 360° 3D 展台、30 色盘与自习解锁（v1.3.0 实机） | 虚拟自习室 × 番茄目标与磨砂玻璃专注面板（含小屋装修与猫鼠校园入口，v1.3.0 实机） |
|---|---|
| ![8-Slot 3D Campus Wardrobe Studio](docs/images/showcase_18_wardrobe_8slot.png) | ![Cozy Study Room & Pomodoro Goals UI](docs/images/showcase_19_cozy_study_room.png) |

| 莫奈冬雪系统 · 结冰荷花池、积雪汉白玉拱桥与实时飘雪 | 夜景体育场体积泛光光束 · 实时 AI 绿茵踢球与星空夜跑 |
|---|---|
| ![Monet Winter Frozen Lake & Falling Snow](docs/images/showcase_07_winter_frozen_lake.png) | ![Night Stadium Volumetric Floodlights & AI Soccer](docs/images/showcase_08_night_stadium_floodlights.png) |

| 图书馆求是广场 × FF-Flat 实时画质/视角/气候/三语系统设置面板 | 全屏沉浸式多校区导览大地图 & DAY/WEEK/MONTH 实体活动栏 |
|---|---|
| ![Library Plaza with FF-Flat Real-Time Engine Settings](docs/images/showcase_09_library_ff_settings.png) | ![Interactive Full-Screen Multi-Campus Map & Events](docs/images/showcase_10_big_map_ui.png) |

### 📱 跨端自适应画风参考：PC 网页端（高清水彩）vs 手机触控端（浓郁复古像素风）

同一套代码通过 `campus-power-governor.js`、`CampusPixelPass` 与 `isMobileTouchUI()` 自动适配双端渲染管线与交互界面：
- **PC 网页端**（见上方主画廊）：高 DPR 水彩高清 + 实时 3D 平面镜面水倒影 + `2048` 阴影 + 底部键鼠操作指南栏；
- **手机触控端**（见下方实机）：自动切换移动端像素密度（`1px` 轮廓与几何体在紧凑视口下呈现出**更浓郁、更鲜明的复古像素颗粒与掌机质感**），同时自动切出左下角**半透明虚拟摇杆**与右下角**快捷交互键**，兼顾移动端温控流畅度与独特的像素艺术风格。

| 手机横屏（`844×390`）· 新主楼大台阶强像素风 + 虚拟摇杆（直对上方 PC 同机位） | 手机横屏（`844×390`）· 黄昏绿园强像素颗粒感 + 低功耗流畅模式 |
|---|---|
| ![Mobile Landscape Pixel Mode - New Main Stairs](docs/images/showcase_11_mobile_land_newmain.png) | ![Mobile Landscape Pixel Mode - Sunset Pond](docs/images/showcase_12_mobile_land_pond_sunset.png) |

<p align="center">
  <img src="docs/images/showcase_13_mobile_port_concert.png" alt="手机竖屏复古像素风 · 晨兴音乐厅" width="320" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/images/showcase_14_mobile_port_newmain.png" alt="手机竖屏复古像素风 · 新主楼彩绘大台阶" width="320" />
</p>
<p align="center"><sub>▲ 手机竖屏（<code>390×844</code>）实机参考：晨兴音乐厅三联拱廊（左）与新主楼彩绘大台阶（右）——更粗犷鲜明的掌机像素描边与完整触控摇杆 UI</sub></p>

---

## 三、9 大洁净模块与演示应用（Monorepo 架构）

所有系统按职责严格隔离到独立包中，自带独立 `package.json`、`README.md` 与明确入口，可整体运行，也可按需单独抽取复用：

| 模块路径 | 包名 | 核心职责 | 文档 |
|---|---|---|---|
| `packages/contracts/` | `@campus-suite/contracts` | 跨模块零耦合契约：`CampusWorldBridge` / `AuthAdapter` / `ActivityFeedProvider` / `CommunityPlugin` | [README](packages/contracts/README.md) |
| `packages/art-engine/` | `@campus-suite/art-engine` | 0 向上依赖核心渲染层：3D 水彩像素着色、`#768` 物理建筑玻璃（上方映天×下方映景、分帧烘焙、`fwidth()` 抗闪、逐窗锁框、夜景零倒影纯发光）、1px 描边（WebGL2 防反馈环）、吉卜力天空、零拷贝合批、抗遮挡透视、雪景 | [README](packages/art-engine/README.md) |
| `packages/world-kits/` | `@campus-suite/world-kits` | 建筑（洁净屋顶红线）、水体、**中式古典园林 6 原型块面水岸（`campus-waterfront-kit.js`）**、**红线卫星生物群系草地（`campus-sat-ground.js`）**、**CozyTrees v2.0 + 皮克敏野花/可吹散蒲公英/5 物种水彩飞鸟**、支路圆角道口、统一长椅/庭院灯/载具 + **建筑蓝图编译器（`campus-blueprint/v2`）** + **Site Compiler v2** | [README](packages/world-kits/README.md) |
| `packages/avatar-studio/` | `@campus-suite/avatar-studio` | `128×128` Q 版体素角色、**8 部位自由搭配校园衣橱**（`wardrobe-catalog.js` / `campus-wardrobe-ui.js` / `wardrobe-api.js`）+ 插卡 JSON 服饰自动发现（`outfits/*.json`）、3D 社交特效、纯台词 NPC、以及**支持 3D 截屏圈画 + AI 对话改模/增场景 + 发版队列的共创工作台后端** | [README](packages/avatar-studio/README.md) |
| `packages/map-system/` | `@campus-suite/map-system` | **插卡地图自动发现**（`maps/*/manifest.json`）、热切换与 GPU `dispose()` 回收、2D/3D 导览大地图、**多层 2D 矢量室内图（`campus-indoor-map.js`）**、**插卡式新场景注册表（`custom-scene-registry.js`）**与 `starter-template` 示范园 | [README](packages/map-system/README.md) |
| `packages/activities-system/` | `@campus-suite/activities-system` | 实体活动 CRUD 与审核 API、3D 建筑悬浮活动信标（`ActivityPinLayer`）、飞书/Webhook/ICS 无密钥纯服务端适配器 | [README](packages/activities-system/README.md) |
| `packages/community-system/` | `@campus-suite/community-system` | `client/`（**星布谷地式全屏小屋装修 + 18 套主题 + 5 款 60fps 流动 RGB 灯墙 + 番茄目标虚拟自习室 v2.2 + 119 款 Solar 莫兰迪社团徽章** + 拍立得合影 + 三语）与 `server/`（`study-api`/`deco-api`/`community-api`/`online`/WebSocket 二段跳与牵手飞行同步/云审适配器） | [README](packages/community-system/README.md) |
| `packages/minigames-system/` | `@campus-suite/minigames-system` | 3 个独立子目录校园小游戏：`brawler/`（HD-2D 格斗）、`shooter/`（**无暴力《猫鼠校园》泡泡营救 & 变猫感染双模式 + 8 款贩卖机特饮**）、`patrol-qte/`（巡逻、牵手带飞锁定与走廊 QTE） | [README](packages/minigames-system/README.md) |
| `packages/workflow-tools/` | `@campus-suite/workflow-tools` | 跨平台零硬编码 **Workflow v4.6** 硬锁工具链：官方总平×四季卫星融合（`multi_sat_base.mjs`）、真北底图 sha256 锁（`basemap-lock`）、2D 叠图防稀释 `outdoorHardscapeIoU` 锁、**简洁屋顶零设备静态+精度双硬闸**、**L1 建筑精雕量化门禁（`fidelity-gate` + 18m/40m 拍图）**、`0.125m` 路缘微 X 光、`flicker_gate`、**Git Worktree 隔离白名单沙盒（`worktree_mgr.mjs`）**与 **39 项自动化回归自测** + 可执行 AI 技能（`skills/campus-builder/SKILL.md`） | [README](packages/workflow-tools/README.md) |
| `apps/demo-campus/` | `@campus-suite/demo-campus` | 零外部 CDN 演示应用：自动扫描 `/api/maps` 与 `/api/outfits`，零配置运行 3D 示范园、8 部位衣橱、虚拟自习室与活动光柱 | [README](apps/demo-campus/README.md) |

---

## 四、30 秒本地启动与一键全检（仅需 Node.js 20+，零 `npm install`）

```bash
# 1. 启动全栈演示应用（自动加载所有插卡地图包与社区像素服饰）
npm run dev
# 浏览器打开 http://127.0.0.1:8123/

# 2. 语法、相对导入完整性与静态防闪校验（Gate 1）
npm run verify

# 3. 开源安全、零密钥、零私图、零硬编码体检
npm run hygiene

# 4. 插卡地图 manifest.json 与社区服饰 JSON 格式校验
npm run validate:dropins

# 5. Workflow v4.6 全量 39 项正反回归自测（底图锁 + 模板血统 + 简洁屋顶零设备硬闸 + L1 精雕门禁 + Worktree 白名单沙盒 + 新模块契约）
npm run test:workflow

# 6. L1 建筑精雕量化门禁 + 18m 贴脸 / 40m 中景衔接自动拍板
npm run fidelity-gate

# 7. 2 秒从真实地图 GeoJSON/OSM 一键建底图 + 自动生成 50m 网格与进度总表
npm run import-osm -- --file=packages/workflow-tools/examples/sample-campus.geojson --map=my-school --name="我的校园" --grid=50 --apply
npm run status -- --map=my-school

# 8. Workflow v4.6 硬锁真底图 -> 0.2 秒 2D 叠图防稀释校验 -> 一键编译 6 层共享真材质零缝 3D 地表
npm run basemap-lock -- --campus=starter-template --base-map=packages/map-system/maps/starter-template/specs/basemap_orthophoto.png --approve
npm run compile-site -- --svg=packages/map-system/maps/starter-template/specs/site-plan.svg --overlay=packages/map-system/maps/starter-template/specs/basemap_orthophoto.png --out-overlay=site-overlay.png --min-align=0.70 --min-hardscape-iou=0.65

# 9. 实机 Chrome 3D 全套终检（0.125m 亚米级路缘微 X 光 + 全量防闪 + 自动 6×12m 贴脸接缝拼图 + 脱敏插卡校验）
npm run road-xray
npm run audit-seams
npm run check:starter
```

> 如需启用邮箱验证、飞书机器人、内容审核或 AI 社团建筑师，请复制 [config/](config/) 下的 `*.example.json` 并在本地填入你自己的密钥；真实配置文件已被 `.gitignore` 与 `hygiene_scan.mjs` 双重拦截，严禁入库。

---

## 五、5 分钟“插卡式零冲突”共创入口

为了做到 **“不管多人并发提 PR/MR，还是把文件夹直接发给仓库主人代合，都完全不会改炸老代码”**，本仓库所有高频共创均采用即插即用设计：

- **贡献一座新学校 / 园区地图（零改核心代码）**：
  ```bash
  npm run init-map -- --id=my-campus --name="我的校园"
  ```
  自动生成 `packages/map-system/maps/my-campus/`（含 `manifest.json`），刷新 `http://127.0.0.1:8123/` 自动出现在地图切换栏！详见 [maps/README.md](packages/map-system/maps/README.md)。
- **贡献一套 `128×128` 像素校服（只需新增 1 个 JSON）**：
  在 `packages/avatar-studio/outfits/` 新建 `<id>.json`（参考 [autumn-trench.json](packages/avatar-studio/outfits/autumn-trench.json) 与 [outfits/README.md](packages/avatar-studio/outfits/README.md)），无需触碰核心 `character.js`。
- **同校多人并发新建/精修不同楼宇（一区一文件零冲突）**：
  ```bash
  npm run shard-zones -- --map=my-campus --zones="library:L1" --mode=incremental --per-zone --apply
  ```
  每人独立维护自己的 `zones/<id>.js` + `specs/zones/<id>.contract.json` + `specs/<id>_breakdown.md`。
- **自动初审双平台支持**：仓库已同时预置 **GitHub Actions**（[.github/workflows/ci.yml](.github/workflows/ci.yml)）与 **GitLab CI**（[.gitlab-ci.yml](.gitlab-ci.yml)），以及对应的 PR/MR 协议确认模板。

---

## 六、配套权威文档索引
- 跨包零耦合架构说明：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- 全栈美术与 `#768` 物理玻璃 / 像素角色规范：[docs/ART_STYLE_GUIDE.md](docs/ART_STYLE_GUIDE.md)
- Workflow v4.6 可执行 AI 建图技能（直接载入 Claude Code / Cursor / Codex / Antigravity）：[skills/campus-builder/SKILL.md](skills/campus-builder/SKILL.md)（附 [中式水岸与四季卫星范式](skills/campus-builder/references/waterfront_and_multisat_paradigm.md) · [多层 1:1 室内与 AI 沙盒共创范式](skills/campus-builder/references/interior_and_cocreation_paradigm.md)）
- Workflow v4.6 全模型普适建图方法与硬锁状态机：[WORKFLOW.md](WORKFLOW.md) · [AGENTS.md](AGENTS.md)
- 全模型原子分步指令包（适配 DeepSeek / Qwen / GPT / Cursor / Claude / Gemini）：[docs/prompts/README.md](docs/prompts/README.md) · [建筑蓝图样板库](packages/world-kits/blueprints/README.md)
- 共创操作与门禁指引：[CONTRIBUTING.md](CONTRIBUTING.md)
- 开源许可与共创治理：[LICENSE](LICENSE) · [CLA.md](CLA.md) · [REWARDS.md](REWARDS.md)
