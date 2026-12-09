# @campus-suite/workflow-tools

Workflow **v4.0** 跨平台零硬编码工业化 3D 建图与自动化质量门禁工具链：
- `campus_cli.mjs`: 全生命周期命令行（`route` / `init-map` / `import-osm` / `scan-grid` / `status` / `shard-zones` / `compile-site --overlay` / `validate-blueprint` / `fast-gate` / `iterate` / `check --all-gates` / `hygiene` / `devlog` / `publish-git`）；
- `site_compiler_cli.mjs`: **v4.0 2D 互斥平面剖分与 0.2s 底图叠校 CLI**（`compile-site --svg=... --overlay=<basemap.png|jpg> --min-align=0.85 --emit-js=...`），自动输出 50% 透明底图叠合图、水密 Marching-Squares 自动路缘石、距离场布景硬校验与零 `fetch` ES 模块；
- `verify_demo3d.mjs`: Gate 1 全仓 ESM/CJS 语法、相对导入完整性与静态防闪扫描；
- `logic_gate.mjs` & `spatial_logic_rules.mjs`: Gate 2 CAD 拓扑、单一真源 `specs/zone_contracts.json` 边界守卫与实景 3D 物理门禁；
- `flicker_gate.mjs`: Gate 3 实景共面、树冠自阴影与贴图 Mipmap 治闪门禁；
- `verify_shot.mjs`: Stage 4 `--zone` 自动四立面+90°顶视 5 视角、`--compare-ref` 原实拍并排找茬板与 `--no-occlusion` 防 X-Ray；
- `chrome_lock.mjs`: 跨平台无头 Chrome 单实例互斥锁；
- `hygiene_scan.mjs`: 开源发版安全/密钥/硬编码路径/体积扫描；
- `test_workflow_v33.mjs`: 23 项正反例 v4.0 门禁（含 2D 底图叠校、自动路缘、约束布景与 `starter-template` 全链路）自动化自测套件。
