# @campus-suite/workflow-tools

Workflow **v4.6** 跨平台零硬编码工业化 3D 建图、室内规范与 AI 共创沙盒质量门禁工具链：
- `campus_cli.mjs`: 全生命周期命令行（`route` / `init-map` / `basemap-lock` / `pano-ingest` / `import-osm` / `scan-grid` / `status` / `shard-zones` / `compile-site --overlay` / `validate-blueprint` / `fidelity-gate` / `fast-gate` / `road-xray` / `iterate` / `check --all-gates` / `hygiene` / `devlog` / `publish-git`）；
- `multi_sat_base.mjs`: 官方总平 × 四季多源卫星底图（夏/冬/秋/春）融合对齐（`<1.5m`）与常绿/落叶树种提取器；
- `site_compiler_cli.mjs`: 2D 互斥平面剖分与 0.2s 底图叠校 CLI（含反稀释 `outdoorHardscapeIoU` 硬门禁与水密自动路缘）；
- `building_fidelity_gate.mjs`: **Gate 4 L1 建筑精雕量化门禁**（专属微纹理、非方盒异形几何、5 层立面凹凸、`#768` 物理玻璃、6 子区块厚度、**Gate F 简洁屋顶零设备硬拦截**，并自动生成 18m 贴脸 + 40m 中景街景衔接机位 `--emit-closeup-spec`）；
- `verify_demo3d.mjs`: Gate 1 全仓 ESM/CJS 语法、相对导入完整性、模板血统（草坪/树/载具）与**全站零豁免简洁屋顶硬拦截（`TEMPLATE_ROOFTOP_EQUIPMENT`）**；
- `logic_gate.mjs` & `spatial_logic_rules.mjs` & `road_xray_gate.mjs`: Gate 2 CAD 拓扑、机读红线校外灰模校验与 `0.125m` 亚米级路缘微 X 光门禁；
- `flicker_gate.mjs`: Gate 3 实景共面（`traverseVisible`）、树冠自阴影、`shadowSide=DoubleSide` 与贴图 Mipmap 治闪门禁；
- `worktree_mgr.mjs`: 跨平台 Git Worktree 隔离沙盒管理器（支持单建筑 `allowedFiles` 白名单硬锁、红线文件拦截与冲突原子回滚合车）；
- `verify_shot.mjs` & `chrome_lock.mjs`: 自动 12m 接缝巡检、四维验收与无头 Chrome 互斥锁；
- `hygiene_scan.mjs` & `validate_dropins.mjs`: 开源安全/密钥/硬编码路径/跨包架构层边界扫描与插卡地图/服饰校验；
- `test_workflow_v33.mjs`: **39 项全自动正反例回归自测套件**（覆盖 v3.3 → v4.6 全部机械硬锁与新模块导入）。
