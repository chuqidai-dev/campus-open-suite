# 开源 3D 校园 / 虚拟地图建模方法路径（WORKFLOW.md · v5.0 两步建校法 × 景观设计思维 × 合规脱敏硬闸 × 通用基座与 HLOD 性能版）

> 本项目是一套**完全开源、零硬编码路径、零外部 npm 依赖、全模型普适（DeepSeek / Qwen / GPT / Claude / Gemini / Cursor / Cline）**的大面积 1:1 3D 校园与虚拟地图全生命周期方法论与工具包。
> **v5.0 核心演进（相对 v4.6 新增）**：
> - **两步固定建校法 + 景观尺规硬铁律**（[docs/TWO_STEP_WORKFLOW.md](docs/TWO_STEP_WORKFLOW.md) · [docs/LANDSCAPE_HARD_RULES.md](docs/LANDSCAPE_HARD_RULES.md) · 新技能 [skills/landscape-design-thinking/SKILL.md](skills/landscape-design-thinking/SKILL.md)）：严格先「`① 打好基座`（底图自动配准 `<2m`、零断头路、等宽人行道尺规、`≤5.0m` 建筑全联通、围合完整性草坪）」再「`② 单体精雕`（实拍比例解剖表、4× 地面剖面、360° 隐蔽角、共享单例收口）」；
> - **全站自动合规与脱敏硬闸（Gate 2C）+ 原型分流 `fidelity-gate`**（`compliance_rules.mjs` + `verify_demo3d.mjs` + `building_fidelity_gate.mjs`）：按 `--archetype=auto|building|gate|pavilion|monument` 分类评分不逼牌坊石门塞假窗；自动硬拦屋顶/外景设备杂件、商业 Logo/真校徽/书法字、监控/消防/配电/管井、室内真实房号与源码照片文件名溯源注释；
> - **通用多校基座与 1:1 标准化室内/生态套件**：多校共享运行时基座（`packages/map-system/src/base-world/`：`campus-base-world.js`、`campus-roads-builder.js`、`campus-block-lawns.js`、`campus-road-scale.js`、`campus-arch-details.js`、`campus-ambient-life.js`）、标准化室内套件（`packages/world-kits/src/interior-kit/` + `campus-auto-door.js`）、2D 布尔圆角步径（`campus-ruler-paths.js`）、全校通用绿园生态（`campus-universal-flora.js`）、水生植物与水彩水面着色器（`campus-aquatic-plants.js`、`campus-water-shader.js`）以及白模替换与底图配准工具（`add_whitebox_exclude.mjs`、`auto_align_basemaps.mjs`）；
> - **零视觉损失渲染性能 & 第一人称漫游 & FaceDNA v3**：Layer-7 树影简模代理（阴影面数 `-93.9%`）、停放车辆细部空间分格 LOD、PC 端 HLOD（`campus-hlod.js`）+ 亚像素微构件剔除（`campus-lod.js`）、第一人称漫游控制器（`campus-first-person.js`）以及 FaceDNA v3 捏脸/DIY 涂装/本地 MC 皮肤解码全套 UI；
> - **可执行 AI 技能与详细范式参考**：[skills/campus-builder/SKILL.md](skills/campus-builder/SKILL.md) · [skills/landscape-design-thinking/SKILL.md](skills/landscape-design-thinking/SKILL.md) · [waterfront_and_multisat_paradigm.md](skills/campus-builder/references/waterfront_and_multisat_paradigm.md) · [interior_and_cocreation_paradigm.md](skills/campus-builder/references/interior_and_cocreation_paradigm.md)。
>
> **全链路示范样板**：[packages/map-system/maps/starter-template/](packages/map-system/maps/starter-template/) 已完整跑通 `specs/basemap_orthophoto.png` → `specs/site-plan.svg`（0.2s `--overlay` 叠校）→ `compileSitePlanToThree` 零缝 3D 场地 + `specs/blueprints/*.blueprint.json` 蓝图建筑 + `fidelity-gate` + `road-xray` + `flicker_gate` 全链路。
>
> **★ 四禁最高执行铁律（Zero-Deviation Lock，全流程零容忍）**：
> 1. **不幻想**：无实拍照片的立面/盲区绝不脑补造型，必须明确标 `L3-缺图禁脑补` 并列入《缺图补采清单》；`logic_gate` 绿灯仅是零硬伤下限，绝不代表 L1 精雕达标；
> 2. **不遗漏**：每栋建筑必须显式拆解并构建 **6 个子区块**（`buildFacade_South / North / East / West / Roof_And_Parapet / Local_Landscape`），逐面登记证据等级与独立评审验收（`fast-gate` 机器硬查 `MISSING_FACADE_SUBBLOCK` / `UNFILLED_FACADE_BREAKDOWN_CARD`）；
> 3. **不偷懒**：绝不允许把多栋大建筑硬塞进粗大单文件（`shard-zones` 与 `logic_gate` 自动拦截 `SHARD_TOO_COARSE_WARN` / `ZONE_SHARD_TOO_COARSE_WARN` / `CAMPUS_SHARD_DENSITY_LOW_WARN`），也绝不允许只精雕正面而对侧面/背面贴纯色墙盒；
> 4. **严禁 AI 自主改道**：严禁 AI 以“省时间/合并做/先简化”为由擅自跳过 `route` / `shard-zones` / `CP1` / `CP2` / `CP3` / 逐立面拆解卡或独立并排找茬；任何偏离本标准路径的捷径，**必须先停下来征得用户明确同意**！
>
> **配套权威文档（单一真源，不跨文件重复抄写）**：
> - 两步建校固定工作流与踩坑库：[docs/TWO_STEP_WORKFLOW.md](docs/TWO_STEP_WORKFLOW.md)
> - 景观与道路尺规硬规则：[docs/LANDSCAPE_HARD_RULES.md](docs/LANDSCAPE_HARD_RULES.md)
> - 全栈美术与角色规范（3D 场景/建筑/`#768` 物理玻璃/室内/水体 + FaceDNA v3 像素角色与服饰）：[docs/ART_STYLE_GUIDE.md](docs/ART_STYLE_GUIDE.md)
> - 模块化开源架构契约：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
> - AI 协作规则模板：[AGENTS.md](AGENTS.md)

---

## 一、边界治理与四类任务统一路由（消灭“小改大跑”与“大改漏步”）

### 1.1 共同核心层（Core）与个性地图层（Custom）严格边界

| 层次 | 涵盖目录 / 文件 | 规范分支前缀 | 改动纪律 |
|---|---|---|---|
| **共同核心层（Core）** | `demo3d/main.js`、`pixel-*.js`、`character.js`、`campus-perf.js`、`zones/campus-*-kit.js`、`zones/campus-material-presets.js`、`tools/*.mjs` | `core/<topic>` | 100% 普适，禁止硬编码单一学校坐标/素材；须过全量门禁 |
| **个性地图层（Custom）** | `demo3d/maps/<id>/`（`<id>-config.js`、`<id>-plan.js` 含 `zoneContracts`、`<id>-materials.js`、薄总装 `<id>-world.js`、**并行分片目录 `zones/<id>-<zone>.js`**、`specs/`） | `map/<id>/<zone>` | 一语义区一独立文件一分支；多智能体并发严格锁文件所有权，禁止改 Core 与他人分区；私有原图放 `raw_assets/<id>/`（已 `.gitignore`） |

### 1.2 五类场景统一路由矩阵（兼顾极速微调与大面积并行高精）

开工前先用 `node tools/campus_cli.mjs route --task=<tweak|zone|expand|parallel|new>` 确认轨道：

| 任务场景 | CLI 参数 | 对应档位 | 必走路径 | 安全跳过 | 核心退出底线 |
|---|---|---|---|---|---|
| **A. 单点微调 / 修小 Bug**（配色/参数/文案/单件位移） | `--task=tweak` | **L0 极速** (≤1m) | 直接改 → `fast-gate --files=...` | 跳过 0/1/2/3A/4 全套/5 重检 | 单文件语法+防闪 0 错（点名才拍 1 张） |
| **B. 单栋楼 / 局部片区精修** | `--task=zone` | **L1 常规** (2–4m) | 查证据 (`audit --query`) → L1 先填立面拆解卡 → 改独立模块 → `fast-gate` → 独立评审 `verify_shot --compare-ref` 5 维找茬 → 局部 `flicker_gate` → `devlog` | 跳过第 0 道、全区重检与构建 | 并排 5 维找茬全 PASS + 局部治闪通过 |
| **C. 存量校区扩建 / 大改景观** | `--task=expand` | **L2 增量** | 局部 `audit` (CP1) → 增量 2D 拓扑+`zoneContracts` 冻结（`shard-zones`）→ **3A 硬骨架冻结 (CP2)** → 3B/3C 并行精雕 → 编审分离 + `iterate` 2–3 轮 (CP3) → `check --all-gates` → `devlog` | 跳过第 0 道建骨架 | 3A 骨架先冻结；并排 5 维 + 四重终检全绿 |
| **E. 大面积多区并行高精建模**（★ v3.0 核心推荐） | `--task=parallel` | **L2 并行高精** | `audit` 语义分区与 L1/L2/L3 定级 (CP1) → 冻结 `<id>-plan.js` (`zoneContracts`) + `shard-zones --apply` → 3A 骨架冻结 (CP2) → **N 个 Worker 按文件所有权锁并发精雕 `zones/<id>-<zone>.js`** → **编审分离（`--compare-ref` 5 维找茬）** + 全区合装接缝收敛 (CP3) → `check --all-gates` | 绝不串行大锅烩（禁把 10+ 栋楼塞进单文件） | 每区零越界/零埋墙 + L1 独立评审 5 维 PASS + 四重全绿 |
| **D. 从零新建校园 / 地图** | `--task=new` | **L2 全量** | 完整走通 **0 → 1(CP1) → 2(`shard-zones`) → 3A(CP2) → 3B/3C 并行精雕 → 4 编审分离(CP3) → 5 → 6** | 无跳过 | 3 个拍板点 + L1 并排 5 维 PASS + 连续 1 轮四维零新增 + 四重全绿 |

---

## 二、v3.0 并行高精与去幻觉建模全路径全景图

```mermaid
flowchart TD
    R0["入口：任务路由定轨 (campus_cli route --task=parallel)"] --> S1["阶段 1：素材体检 + 语义分区 + L1/L2/L3 三级证据账本 (audit)"]
    S1 --> CP1{"CP1 人工拍板 (30秒)：确认语义分区、L1/L2/L3 级别与 5 大标准件"}
    CP1 -- "补采/隔离错图" --> S1
    CP1 -- "锁定分区与证据" --> S2["阶段 2：冻结 CAD 真源 plan.js(含 zoneContracts) + shard-zones 生成并行分片骨架"]
    S2 --> FG1["左移快检 A (5秒)：campus_cli fast-gate --stage=2"]
    FG1 -- "拓扑/断头/缺圆角" --> S2
    FG1 -- "2D 拓扑与分片契约冻结" --> S3A["阶段 3A：硬骨架与地坪白模拍 (只建路/角/高程/体量/穿门，禁摆细部)"]
    S3A --> FG2["左移快检 B (10秒)：campus_cli fast-gate --stage=3a"]
    FG2 -- "有残角/断头/共面" --> S3A
    FG2 -- "骨架零瑕疵" --> CP2{"CP2 人工拍板 (30秒)：冻结体量、路网接缝、屋顶属性与各区坐标契约"}
    CP2 -- "调大方向" --> S3A
    CP2 -- "契约冻结 · 并行扇出!" --> PAR["阶段 3B-3C：多智能体并发精雕 (1 语义区 = 1 独立文件 zones/<id>-<zone>.js，严格文件所有权锁)"]
    PAR --> REV["阶段 4A：编审分离独立评审 (verify_shot --compare-ref 原图×同机位渲染并排 + 5 维客观找茬表)"]
    REV -- "任何明显实拍特征被拍扁成盒子 -> 退回该区 Worker 返工" --> PAR
    REV -- "L1 全区 5 维找茬 PASS" --> IT["阶段 4B：全区合装接缝四维收敛 (campus_cli iterate --contact-sheet，3 轮熔断)"]
    IT -- "同类错>=2强制修上游方法；第3轮未收敛触发熔断回查上游" --> PAR
    IT -- "连续1整轮四维零新增" --> CP3{"CP3 人工拍板：并排对比板与零瑕疵成品复核"}
    CP3 -- "微调" --> PAR
    CP3 -- "验收满意" --> S5["阶段 5：四重自动化重型终检 (check --all-gates，含 logic_gate v2.9 埋墙/越界门禁)"]
    S5 -- "终检红灯" --> PAR
    S5 -- "全绿 PASS" --> S6["阶段 6：日志登记 + 1分钟缺陷上移沉淀 + 安全同步 GitHub"]
```

---

## 三、六张一页纸「阶段动作卡」（执行到哪一道，只盯哪一张卡）

### 卡片 1 · 阶段 1：素材盘点与 L1/L2/L3 证据定调（`audit` → **CP1**）
- **输入**：`raw_assets/<id>/inbox` 中的照片、视频、航拍、卫星图、消防图、设计图。
- **必做 3 步**：① 跑 `campus_cli audit --map=<id> --src=... --extract-frames` 自动分类去重并生成 `ASSET_READINESS_GRID.png` 与 `ASSET_AUDIT_REPORT.md`；② **一图双轨分别打标**（`bodyTrack` 建筑本体 + `envTrack` 周边道路/绿化/街具，清零 `ENV_NEGLECT_WARN`），确认各区块 **L1 实拍实锤 / L2 卫星图纸推演 / L3 盲区** 证据级别；③ 提取全区 **5 大通用视觉标准件**（铺装主色、树种配比、路灯阻车桩、灌木风格、驳岸围墙）。
- **严禁踩线**：严禁删除用户原图（错/杂图只用 `--quarantine` 移入 `_excluded/`）；**未过 CP1 人工拍板严禁写 3D 代码**。
- **退出签字**：CP1 确认开工范围、补采清单与 5 大视觉标准件。

### 卡片 2 · 阶段 2：CAD-First 真源测绘 + 并行分片边界契约冻结（`plan.js` + `shard-zones` → **2D 拓扑冻结**）
- **输入**：已核验卫星图（优先含 12 月–次年 2 月冬季无叶影像）+ 消防/设计图 + 阶段 1 语义分区与 L1/L2/L3 证据账本。
- **必做 4 步**：① 编写零依赖纯 JS 真源 `<id>-plan.js`（3D 与 2D 小地图同源），锁定高程阶梯（相邻层净差 `≥25–30mm`）；② 录全建筑底坪（外扩 `1.5–3m` 散水）、自然曲线水岸（`≥14` 点）与绿地（`≥12` 点）、主/次干道、路口圆角（`R≥3.5m`）、穿门支路端头、斑马线与亲水引道；③ **按量化粒度铁律冻结并行分片契约（v3.1 硬门槛，杜绝大校区反倒分粗！）**：
  - **L1 核心地标块**：严格 **`1 栋核心建筑（或 ≤2 栋连体不可分地标）+ 紧邻 15–30m 周边庭院/散水/入口景观 = 1 独立分片文件`**，跨度 **`≤ 180m`**；
  - **L2 同构常规群组块**：每块 **`≤ 3–4 栋`** 同构排楼 + 院内绿化/步径，跨度 **`≤ 220m`**；
  - **全局 `ENV` 底座块**：只负责跨区主干道、自然大水系、边界围墙与全局地形底盘（禁把建筑与楼前庭院精雕堆进 `ENV`）；
  - **面积驱动最低块数 & 存量渐进拆楼双轨**：新建/全量重排按地块面积 **每 `~3.5 万 m²` 至少 1 建筑分片**（`<10 万 m²` 如白马湖 `≥6` 块；`10–40 万 m²` 如学院路 `≥16–30+` 块；`>40 万 m²` 如沙河/杭州瓶窑 `≥24–40` 块），运行 `node tools/campus_cli.mjs shard-zones --map=<id> --mode=full --zones="..." --apply`（过粗自动拦截 `SHARD_BLOCKED`）；**存量四校（含 `xueyuanlu`/`shahe`/`hangzhou`/`baimahu`）按需精修 1–3 栋楼时走 `--mode=incremental --apply`**，自动合并保留历史契约、生成自动装配注册表 `zones/<id>-zone-registry.js` 与单一真源 `specs/zone_contracts.json`（`logic_gate` 与 `verify_shot --zone` 直接自动读取，杜绝双真源漂移），同时对新拆单块 100% 强制跨度 ≤180m、6 立面防空壳与 `--stage=review` 评审签字硬拦！
  ④ 跑 **左移快检 A**：`node tools/campus_cli.mjs fast-gate --campus=<id> --stage=2`。
- **严禁踩线**：严禁画直线方盒河岸/绿地；严禁穿门支路端头落在草坪内或斑马线撞草坪；严禁把多栋大建筑塞进粗大单文件或超过 `1800` 行/块（触发 `MONOLITHIC_WORLD_FILE_WARN` / `ZONE_SHARD_TOO_COARSE_WARN` / `CAMPUS_SHARD_DENSITY_LOW_WARN`）。
- **退出签字**：`validatePlan()` 与 `fast-gate --stage=2` 全绿，2D 拓扑与各区坐标契约冻结。

### 卡片 3 · 阶段 3A：硬骨架与地坪白模拍（**3A 骨架冻结** → **CP2**）
- **输入**：冻结后的 `<id>-plan.js`（含 `zoneContracts`）与共享色盘 `<id>-materials.js`。
- **必做 3 步**：① 只建地坪高程板、车行道/人行道/圆角喇叭口（开启 `fillCornerPocket: true`）、水岸驳岸、建筑白模体量与穿门洞口；② 跑 **左移快检 B**：`node tools/campus_cli.mjs fast-gate --campus=<id> --stage=3a`；③ 拍顶视 + 路口接缝初检，交 **CP2（30 秒）** 确认体量、路网、屋顶属性与分片边界契约。
- **严禁踩线**：**3A 未冻结前，严禁放一棵树、一盏灯、一个花坛或一张长椅！**
- **退出签字**：骨架无残角、无断头、无共面，CP2 拍板冻结并允许并行扇出。

### 卡片 4 · 阶段 3B–3C：多智能体并行分片精雕 & 标准微场景装配（1 区 = 1 文件 = 1 上下文）
- **输入**：冻结骨架 + `specs/parallel_dispatch.json` + 证据账本（按轨道分别调用 `--query --track=body` 与 `--query --track=env`）。
- **必做 4 步**：
  1. **严格文件所有权锁并行施工**：按 `specs/parallel_dispatch.json` 并发启动多名 Worker / 多窗口，每人独占 1 个 `zones/<id>-<zone>.js`（严禁越界修改 `<id>-plan.js`、`<id>-materials.js`、`<id>-world.js`、`main.js` 或他人分区，坐标严格落在 `zoneContracts` 内，受 `ZONE_CONTRACT_OUT_OF_BOUNDS` 门禁守护）；
  2. **一楼一照 × 逐立面 6 子区块先确认再精雕（对齐新主楼 103 KB / 音乐厅 84 KB 精度）**：**每一栋 L1 建筑动工前，必须先逐一对照实拍照片填完 `specs/<zone>_breakdown.md` 中的全部 6 个子区块**（`南立面 / 北立面 / 东立面 / 西立面 / 屋顶与女儿墙 / 紧邻 15–30m 周边景观`，每面单独标清 `L1实拍 / L2推演 / L3-缺图禁脑补`、主副墙实拍固有选色与玻璃类型），确认后再在对应 6 个子区块函数（`buildFacade_South / North / East / West / buildRoof_And_Parapet / buildLocal_Landscape`）内逐面写 3D 真几何（真实进深窗洞、壁柱、挑檐、拱券、大台阶、连桥；**缺照的那一面严禁幻想瞎编，只保结构闭合与主材一致并记入缺图清单**；`fast-gate` 自动拦截漏函数或未填拆解卡！）；
  3. **全校真实物理玻璃表现铁律（`#764`–`#768`）**：全部立面窗墙/幕墙材质必须标注 `mat.userData._isWindowGlass = true`（`uGlassMode=1`），玻璃金字塔/天窗/雨棚必须标注 `mat.userData._isSkylightGlass = true`（`uGlassMode=2`），自动接入 `createCampusGlassEnvBaker` 分帧渐进 `128×128` 柔焦烘焙（1 面/帧零 TDR）+ **本体色主导×「上方映天、下方映对面建筑与树影」（`fwidth()` 零闪烁）× 背阴解耦 × 三类玻璃分流 × 夜晚 `reflTimeGate=0` 零倒影纯发光**；
  4. **ENV 周边轨与 L2/L3 分流**：ENV Worker 负责压低人行道对比度、复用 `campus-prefab-kit.js`（`placeFormalFlowerBed` / `placeTreePit`）与 `campus-sports-kit.js`；L2 轮廓按图 + 5 大标准件；L3 缺照盲区**严禁瞎编造型**，只保零硬 BUG 并出具《缺图补采清单》。
- **严禁踩线**：严禁窗户埋入实心墙内（`WINDOW_OR_DOOR_BURIED_IN_WALL`）；严禁手搓孤立圆球花坛、硬质裸树无树池、植被开自阴影（`receiveShadow` 必为 `false`）；严禁拿脑补覆盖 L1 实拍细节。
- **退出签字**：各分片 `fast-gate --files=zones/<id>-<zone>.js` 全绿，进入阶段 4 编审分离验收。

### 卡片 5 · 阶段 4：编审分离并排找茬 + 四维视觉收敛循环（`--compare-ref` + `iterate` → **CP3**）
- **输入**：阶段 3 并行分片产物。
- **必做 3 步**：
  1. **4A · 编审分离与「原图 × 同机位 3D 渲染」并排找茬（反幻觉核心！）**：
     - **铁律**：验收 L1 建筑的评审员（独立子代理/审查窗口）**不得与编写该区的 Worker 为同一上下文**，彻底杜绝“作者自己夸自己 1:1 完美”；
     - 对所有 L1 核心立面执行 `node tools/verify_shot.mjs --campus=<id> --no-hud --compare-ref="<实拍原图>" --spec="<机位JSON>" --out="<临时目录>"`，产出 `[REAL REF | 3D RENDER]` 无裁切并排对照板 `*_compare.png`；
     - 评审员逐图填写 **5 维客观找茬表**（`① 大体量与剪影轮廓 / ② 立面开窗与柱网节奏 / ③ 特色异形构造 / ④ 材质色彩与三时段玻璃 / ⑤ 落地散水与邻区接缝`）——**凡照片中清晰可见的标志性特征在渲染中被拍扁成盒子或遗漏，直接判 `FAIL` 退回对应分片 Worker 返工！**
  2. **4B · 全区合装接缝四维显微收敛（`iterate` R1→R2）**：跑 `node tools/campus_cli.mjs iterate --campus=<id> --round=2 --contact-sheet`，一次性输出 **① 90°正射顶视 + ② ≤20m 接缝/跨区拼缝显微 + ③ 1.7m 人眼动线实走 + ④ 白天/黄昏/夜晚玻璃切光** 及 `contact_sheet.png` 与含 5 维找茬表的 `ROUND_2_CHECKLIST.md`；
  3. **4C · 根因二分类 + 原位归零复拍（R3）**：把问题分为 **「单点数据错」** vs **「方法/模式错（同类 `≥2` 处禁手打补丁，须改公共方法）」**，修完跑 `--round=3 --contact-sheet` 原位归零复拍。
- **熔断红线**：常规 **2–3 轮**收敛；**若第 3 轮仍有同类新瑕疵，触发 3 轮熔断——立即停止局部补丁，回退复查阶段 2 拓扑或施工方法！**
- **退出签字**：全部 L1 分片 5 维找茬表 `PASS` + 连续 **1 整轮**四维显微零新增瑕疵 + 4 红线/12 维销号 → **CP3** 人工终审满意。

### 卡片 6 · 阶段 5–6：重型终检（去幻觉 v2.9）、复盘上移与安全发布（`check` → `devlog` → `publish-git`）
- **必做 3 步**：
  1. **阶段 5 四重重型终检**：`node tools/campus_cli.mjs check --campus=<id> --all-gates`（Gate 1 静态防闪 + Gate 2A/2B/2C `logic_gate v2.9` 含 `WINDOW_OR_DOOR_BURIED_IN_WALL` / `ZONE_CONTRACT_OUT_OF_BOUNDS` / `MONOLITHIC_WORLD_FILE_WARN` + Gate 3 动态微抖治闪 + Gate 4 性能兼容）；**切记：`baseIntegrityScore` 与四重全绿仅代表「零硬伤下限」达标，绝不替代阶段 4A 的并排 5 维找茬！**
  2. **1 分钟缺陷上移沉淀**：凡本轮人眼揪出的**新类别问题**，按优先级沉淀：**① 最优：变成前置约束（阶段 2/3A 默认防错） > ② 次优：变成左移快检规则 > ③ 兜底：才写进人工检查表**；
  3. **日志与安全提交**：`campus_cli devlog ...` 记录实测命令与未验证项；`campus_cli publish-git --msg="..."` 先 `dry-run` 预检，**仅用户明确要求推送/上线时才加 `--apply --push`**。

---

## 四、核心方法细则速查（按需翻阅）

### 4.1 三级证据账本（L1 / L2 / L3）与素材不足止损铁律

第 1 道 `audit` 自动按每块子网格的实拍核验度划分三级证据，并写入 `asset_manifest.json` 与 `ASSET_AUDIT_REPORT.md`：

| 证据等级 | 判定规则 | 阶段 3 施工策略 | 阶段 4 验收策略 |
|---|---|---|---|
| **🟢 `L1` 实拍实锤** | 有已核实地面近景/航拍覆盖达标 | **100% 按实拍还原**，严禁脑补覆盖真实构造与配色 | **强制「原实拍图 vs 同角度 3D 截图」并排比对** |
| **🟡 `L2` 卫星/图纸推演** | 有高清卫星图/总平/消防图但缺近景细节 | 轮廓、定位、功能属性 100% 按图；材质与街具承袭本区 5 大通用标准件 | 核对 2D 拓扑贴合度 + 全区风格统一性 |
| **🔴 `L3` 盲区/缺照** | 缺实拍且受遮挡或低清 | **素材不足止损原则**：严禁瞎编未经证实的复杂造型！优先只修硬 BUG（零穿模/断头/残角/闪烁）并向用户输出《缺图补采清单》；仅当命中 `10m×10m` 留白红线且需交付完整性时，按“分场景克制补全”并标 `[待实拍复核]` | 4 条红线 + 12 维反向排错终审 |

**多时相卫星资料榨取四招（第 1→2 道）**：
1. 提取 5 大基底掩膜（深灰车行道 / 浅灰米黄广场人行道 / 绿地 / 运动场 / 水体），树冠遮挡处顺露出边界延长还原；
2. 调取 **12 月–次年 2 月冬季无叶期卫星影像** 透视树下小路、拼花与停车线；
3. 按树冠几何反推地面（双排直线→林荫道/水渠；规则矩形阵→树阵广场/停车场；生硬直线切边→围墙/球场边）；
4. 交叉核对 OSM 次级矢量标签（`footway / path / parking / pitch`）。

### 4.2 4 条硬性红线 & 12 维反向排错终审清单（阶段 4）

**4 条一票否决红线**（详规见 [docs/ART_STYLE_GUIDE.md](docs/ART_STYLE_GUIDE.md)）：
1. **留白红线（`10m×10m`）**：连续超 `10m×10m` 无闭合拼花波打线且无立体设施即判毛坯白板；
2. **载体红线（万物皆有根）**：硬质树必配 `placeTreePit`、花坛必用 `placeFormalFlowerBed` 连续块状+浅灰石压边、设施紧贴路缘/墙脚不漂浮；
3. **路网连续红线**：路口必做圆弧倒角与 `fillCornerPocket` 无缝包角、人行道不断流、斑马线对齐硬质开口、穿门通道延伸汇入广场网格不撞草坪、绕楼车道退界 `≥2m`；
4. **主次与收口红线**：人行道纹理对比度低于核心广场、材质交界有压边条/路缘石、零三角/弧形残片与屋顶半绿半灰撕裂。

**12 维反向排错速查表（配合 `campus_cli detail-audit` 初筛）**：

| 维度 | 典型踩线特征 | 修正方向（L1 实拍区以实拍为准） |
|---|---|---|
| **1. 底层拓扑** | 弯道/路口多边形重叠、细条斜穿沥青路 | 清理矢量重叠，严格共边并加密弯道分段 |
| **2. 路网衔接** | 直角硬插、人行道腰斩、步道撞墙/撞灯、穿门断头、贴楼急弯 | 补圆弧倒角与 `fillCornerPocket`；拉通人行道；深色石材穿门汇入广场；车道外移留 `≥2m` 退界 |
| **3. 交通开口** | 斑马线撞草坪或对车道、门前/斑马线长树放件 | 斑马线对齐硬质开口并断道牙；门前与路口净空 |
| **4. 接缝与对比** | 拐角残留三角/弧形残片、人行道纹理抢戏、铺装硬接无收口 | 清残片；压低人行道对比度低于核心广场；交界加压边条/道牙 |
| **5. 波打线模数** | 分隔线凭空断头/未闭合/歪斜；超 `10m×10m` 白板 | 拉通闭合外框、删断头线；按柱网/门轴补浅灰大网格 |
| **6. 卫星伪线条** | 阴影误识别斜黑条、空转细圆环、屋顶半绿半灰撕裂 | 清除伪影；平屋顶统一材质+女儿墙（或屋顶绿化闭合+内外护栏） |
| **7. 硬质植物载体** | 硬砖直接长树；高饱和无边石孤立圆球花坛 | 强制 `placeTreePit` + `placeFormalFlowerBed` 连续块状浅灰石压边 |
| **8. 设施漂浮断联** | 长椅浮在草坪中央、单车散停广场中心、亲水平台隔草坪断联 | 挪至硬质边缘/墙脚配 `placeBikeParkingBay`/休憩港湾；亲水平台补硬质引道 |
| **9. 植被疏密分层** | 撒胡椒面种树、草坪孤立“绿豆”灌木球、礼仪中轴被大树挡死 | 行道树等距、绿地 `placeTreeClusterNatural` 成团；清绿豆球改边缘片状灌木；清空礼仪中轴 |
| **10. 节点与水景** | 节点广场空停机坪、水下管网像黑线浮水面、同屏水色割裂、光秃水泥渠 | 加 `placeNodePlazaAnchor` 锚点；水下管网降对比叠折射；统一水色；河岸加置石芦苇 |
| **11. 建筑落地功能** | 墙体直插草地、宿舍无单车区、门前无踏步缓冲 | 底面外扩 `1.5–3m` 硬质散水；主入口配踏步/迎宾铺装；按功能补停放/后勤区 |
| **12. 尺度与封口** | 人行道宽窄失调、小品比例打架、视口边缘露白板 | 以标准车（`4.5m×1.8m`）与单层高（`3.5m`）校尺度；绿地/划线停车封死边缘 |

### 4.3 常用统一编排命令速查（`campus_cli.mjs`）

```bash
# 0) 开工定轨与建骨架/切分支（大面积推荐 --task=parallel）
node tools/campus_cli.mjs route --task=parallel
node tools/campus_cli.mjs init-map --id=my_uni --name="示例大学"
node tools/campus_cli.mjs branch --kind=map --map=my_uni --zone=plaza --track=env --create

# 1) 第 1 道：素材扫描 + 三级证据账本 (L1/L2/L3) + 语义网格图 + 施工期按轨取图
node tools/campus_cli.mjs audit --map=my_uni --src="./raw_assets/my_uni" --extract-frames --init-layout
node tools/campus_cli.mjs audit --manifest="./raw_assets/my_uni/_audit/asset_manifest.json" --query --zone="图书馆" --track=env --verified-only

# 2) 第 2 道：并行分片契约脚手架 + 左移快检（5-10 秒机筛，不浪费截图轮次）
node tools/campus_cli.mjs shard-zones --map=my_uni --zones="library:L1,main-hall:L1,dorms:L2,env:ENV" --dry-run
node tools/campus_cli.mjs shard-zones --map=my_uni --zones="library:L1,main-hall:L1,dorms:L2,env:ENV" --apply
node tools/campus_cli.mjs fast-gate --campus=my_uni --stage=2
node tools/campus_cli.mjs fast-gate --campus=my_uni --stage=3a --files=maps/my_uni/zones/my_uni-env.js

# 3) 第 3 <-> 第 4 道：编审分离并排找茬（原图×同机位渲染）+ 一键四维收敛循环
node tools/verify_shot.mjs --campus=my_uni --no-hud --compare-ref="./raw_assets/my_uni/front.jpg" --spec="./shots.json" --out="./tmp_review"
node tools/campus_cli.mjs iterate --campus=my_uni --round=1 --files=maps/my_uni/zones/my_uni-env.js
node tools/campus_cli.mjs iterate --campus=my_uni --round=2 --contact-sheet
node tools/campus_cli.mjs iterate --campus=my_uni --round=3 --contact-sheet
node tools/campus_cli.mjs detail-audit --campus=my_uni

# 4) 第 5 道：四重自动化重型终检（Gate 1 语法防闪 + Gate 2 logic_gate v2.9 + Gate 3 治闪 + Gate 4 性能）
node tools/campus_cli.mjs check --campus=my_uni --all-gates

# 5) 第 6 道：日志登记 & 安全同步 GitHub（默认 dry-run，显式 --apply --push 才推远端）
node tools/campus_cli.mjs devlog --author="Dev" --tag="汇报" --summary="..." --verified="..." --unverified="..."
node tools/campus_cli.mjs publish-git --msg="feat(my_uni): ..." [--tag=v0.1.0] [--apply] [--push]
```

---

## 五、绝对安全与开源合规红线

1. **素材原件只隔离不删除**：错图/废图只移入 `_excluded/`，严禁永久删除用户原始资料。
2. **隐私与大模型资产绝不入库**：`ai-config.json`、`mail-config.json`、`.env`、`db/`、`dist/`、`raw_assets/`、`video_keyframes/` 与 `>8MB` 原始视频严禁提交 GitHub（`publish-git` 与 `.gitignore` 双重硬拦截）。
3. **中性开源版权合规**：建筑标牌使用中性无衬线字体，禁止未授权校徽/书法贴图与高面写实雕像复刻（Gate 2C 守护）。
4. **未获用户显式指令绝不擅自 `git push` 或部署公网**。
