# 两步建校固定工作流（v4.0 · 编译器兜底 × 真门禁精简版）

> **历史细则归档**：原 v3.7 历史踩坑全文已无损归档至 [THREE_STEP_WORKFLOW_v37_legacy.md](file:///_archive/协作归档_20261231/THREE_STEP_WORKFLOW_v37_legacy.md)；本文件仅保留**当前仍需人工/AI 严格把关的核心工序与硬闸**（已由编译器和门禁自动接管的底层细则不再重复抄写）。
>
> **总原则**：
> - 严格按 **`① 打好基座 → ② 单体精雕`** 推进，**严禁跨步抢跑**；新加校区未过 `①` 的 4 项硬闸前，`②` 默认上锁。
> - **地建分离（批量共创铁律）**：平台 100% 独占 **Layer 0/1 地盘层**（道路/道牙/人行道/草坪/60Hz 水面/CozyTrees/可骑载具）；外部 Blender/GLB 共创统一按 [HIUNIGO_PACK_V1.md](./HIUNIGO_PACK_V1.md)（`buildings_only`）提交 **Layer 2 内容层**，经 `campus_cli.mjs ingest-pack` 入库。
> - **机器管下限，对照板管像不像**：`fidelity-gate` 只是工程卫生下限，绝不代表实拍还原度；缺多角度实拍板或遇 GPU 中断一律标「未验证」。

---

## 第一大步：`① 打好基座`（平台管理员负责，新加校区唯一可执行）

### 边界
- **只做**：真北底图锁与 90° 宏观叠图、一次清旧、轴线与零断头路网、等宽人行道与尺规草坪、卫星树列走廊。
- **严禁**：精雕单体立面雕花、摆设花坛长椅小品、靠猜测编造道路或步道。

### 固定 5 步
1. **真北底图锁 + 90° 宏观前置闸**：获取冬季无叶卫星图或官方总平（**禁自产 `*-minimap-base.jpg`**）→ `basemap-gate --init-lock`（误差 `<2m` 后用户 `--approve`）→ 跑 `ortho-gate --campus=<id>` 生成 `specs/ortho_macro_receipt.json`（量化拦截裸白压深地、误黑压亮坪与边缘错位）。
2. **一次清旧防重影 + 区块主轴锁平行**：动坐标前按框 `grep` 清理旧 OSM 路/步径/草坪/树/绿篱，先清零再重建；同步跑 `logic_gate` 中的 `auditCorridorParallelism` 检出 `1.5°–9.0°` 歪斜楔形（`CORRIDOR_FACADE_ROAD_WEDGE` / `CORRIDOR_BOUNDARY_ROAD_WEDGE` / `CORRIDOR_ROAD_PAIR_WEDGE`），先将本区块道路、建筑长立面、围墙及外围主干道一次锁死到同一基准轴 `θ_master`，再由该轴等距派生合院与花坛。
3. **编译器级零压路 & 零伸出**：
   - 全校道路/步径复用 `campus-base-world.js`（已内置 `createRoadClearanceIndex` + `buildBooleanFilletedFootwayNetwork({ roadClearance, roadStopAt:'asphalt' })` 12 步二分齐口裁切，步道不会再伸入机动车道）；
   - 任何自定义步径/建筑/门廊/街具必调用 `zones/campus-clearance-guard.js`（`clipPolylineToRoadEdge` / `retreatBoxOutsideRoad` / `isPropClearOfRoad`），物理上杜绝盖路与伸出断桩；
   - 道路标线对齐国标，车行转角 `R=2.5–3.5m`、步行转角 `R=0.45–0.75m`；严禁拿石板截断真实沥青路（仅在路口/广场框内抑制标线）。
4. **绿底 CAD 构图与净空沙盘**：核心院落贯彻绿底铺路 + `zones/campus-ruler-paths.js`（主轴 `5.4–6.0m` > 环路 `3.6–4.0m` > 园路 `2.4–2.8m`）；校外建筑统一单一柔灰 `CAMPUS_BACKDROP_GRAY_SPEC`，校外无绿地无树无模型山。
5. **全量 X 光分诊一轮修清**：跑 `road-xray --campus=<id>`（已内置零沥青硬拦、步道戳车道、首层实墙盖路、抬高黑沥青高台 4 大检测），按 **22m 路口工单（`junctionTickets`）+ `culprits`** 四类分诊整批修清，**禁按红圈逐点打地鼠**。

### 过关硬闸（4 项全过才解锁 `②`）
- `ortho-gate --campus=<id> --verify-only` **PASS**（底图锁 `<2m` + 宏观回执新鲜无大面失真）
- `road-xray --campus=<id>` **PASS**（`ASPHALT_M2 >= 50` 且零断头/盖路/步道戳车道/高台黑沥青）
- `landscape-diff --campus=<id>` **PASS**（`outdoorHardscapeIoU ≥ 0.70`）
- 90° 正俯拍与多期卫星对比确认：建筑朝向/球场/路网/草坪无重影无偏角

---

## 第二大步：`② 单体精雕`（实拍细化 + 景观收口 + 独立盲审一步到位）

### 边界
- **只做**：针对单栋楼或单个广场片区，查全实拍 → 先锁大形比例 → 分区材质与硬锁合规建模 → 周边单例收口与防闪 → 同机位对照板 + 甲方 5 问盲审。
- **严禁**：错骨架上贴壁纸刷分、为刷分强塞假窗或压扁绿球凑爬山虎；**若发现地基歪斜、断头路或未清旧重影，立即停手退回 `①`**！

### 固定 5 步
1. **证据锁全集 + 4 级溯源**：按顺序查 **① 冬季/四季卫星 → ② `_contact_sheets/*.jpg` + `_index.txt` + `cloud-photos list` + `SOURCE_INDEX.md`（禁只搜中文名）→ ③ 联网查真照 → ④ 确无照则严格中轴对称闭合设计**；缺照盲区标 `L3` 禁脑补。
2. **先量「实拍比例解剖表」+ 过 90° 宏观闸**：动码前锁定总宽高比、门洞/开间数、屋顶/穹顶高占比、落地 1m 地面材质与台阶高差；大形不对直接推倒重算几何体块。每次大改布局后复跑 `ortho-gate` 更新宏观回执，防止局部 9 分、全局歪斜。
3. **硬锁建模与自动脱敏**：
   - 分区砖石材质 + 世界米制等幅 UV（禁长墙拉伸），校准背光面明度防发紫灰；非模板元素（如爬山虎）直接省略；
   - 物理玻璃标 `_isWindowGlass=true` / `_isSkylightGlass=true`（哑光 0 埋墙）；
   - **简洁屋顶 & 净空外景零设备**；**合规脱敏零 Logo/校徽/书法/路牌字/摄像头/消防/配电室/真实电话/真实房号与行政部门名/源码实拍文件名注释**；可进入空间仅用 `campus-auto-door.js` 自动平滑开门（禁脚下传送垫/虚构房间牌）；
   - **建筑主入口优先精雕**：动笔前先量门前道路净距（`<3.5m` 强制 1F 内退门廊 + 高净空悬挑雨棚，零压路）；台阶起坡高于 `Y_PLAZA`/`Y_SIDEWALK`（`0.300m`）且无横杠压条/居中扶手/挡门柱/路灯/陷地单车（礼仪前坪入 `plan.noParkingZones`）；必配雕塑柱廊/石材门套 + 分格铝框双开玻璃门与竖拉手 + 连续 1F 廊地 + 路缘花岗岩连廊直通主路/广场（禁两根黑棍平板与孤岛落草门）；
   - **中式园林驳岸定型**：古典园林湖采用 `buildContinuousChineseGardenBank`（`maxTopYAt` 360° 下穿路/桥/栈道不断档）+ `options.chineseGardenWaterIds`（直壁深坑 `deepPit`，零入水草坡）；
   - 周边建筑/门廊必过 `roadClearance.retreatBoxOutsideRoad()` 净空校验；树/灌木/绿篱/路缘/载具/水生 100% 复用全站共享单例。
4. **工程卫生 + 治闪 + 局部 X 光**：
   - 跑 `fidelity-gate --require-ortho --emit-closeup-spec=<json>` + `road-xray --zone-box=...` + `fast-gate`（`esbuild TOTAL FAIL: 0, FLICKER_ERR: 0`）；
   - 若涉及共享水体/材质/光照/`main.js`，必跑 `golden-gate` 锁死 6 镜视觉与 60Hz 水面倒影零退化。
5. **同机位对照板 + `y=2.0m` 人视入口特写 + 甲方 5 问独立 `flash` 盲审**：
   - `verify_shot --plate --with-struct-audit --zone-box=...` 输出多角度实拍×3D 并排对照板 + **`y=2.0m` 距门 `8–12m` 人视主入口特写** + 90° 俯拍 + 隐蔽角；
   - 独立 `Model="flash"` 逐条硬审 5 问（小图剪影认得清 / 穹顶开间不胖碎 / 入口牌匾气势足 / 落地 1m 材质吻合 / 无发紫发灰碎网格）+**顺街 45° 视角四线平行核验**（建筑立面 ↔ 合院边 ↔ 车行道 ↔ 围墙/外路 0 楔形挤偏），第 3 轮未收敛立即熔断回查上游。
