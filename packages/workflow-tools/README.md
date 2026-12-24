# @campus-suite/workflow-tools

Workflow **v5.0** 跨平台零硬编码工业化两步建校、景观尺规、合规脱敏与自动化质量门禁工具链：
- `campus_cli.mjs`: 全生命周期命令行（`route` / `init-map` / `init-game` / `build-base` / `auto-align` / `whitebox-exclude` / `fetch-refs` / `basemap-lock` / `pano-ingest` / `import-osm` / `scan-grid` / `status` / `shard-zones` / `compile-site --overlay` / `validate-blueprint` / `fidelity-gate` / `fast-gate` / `road-xray` / `iterate` / `check --all-gates` / `hygiene` / `devlog` / `publish-git`）；
- `build_campus_base.mjs` & `auto_align_basemaps.mjs`: **一键 Stage 3A 基座构建器**（OSM 多边形解析 + 四期卫星融合 + `0.00m` 红线精确裁剪 + `ROAD HEAL v2` + `PATH HEAL v3` 建筑必联通 + v6.0 围合草坪 + GB 5768.3-2025 标线）与**四期卫星×OSM NCC 自动配准工具**；
- `add_whitebox_exclude.mjs` & `fetch_landmark_refs.mjs`: 替换白模时幂等写入 `whiteboxExcludeIds` / `vistaClearZones`，以及本机专用无水印参考图检索器（仅存 `.gitignore` 本地 `raw_assets/`，严禁入库）；
- `compliance_rules.mjs` (**Gate 2C SSOT**): 全站去隐私/版权/敏感设施静态脱敏引擎（拦截校徽/二维码、书法字体、商业品牌、真实电话、监控/读卡盒/消火栓/配电小房/户外储罐、室内真实房号及模型 `.js` 照片文件名溯源注释）；
- `building_fidelity_gate.mjs`: **原型分流 L1 建筑精雕门禁**（支持 `--archetype=auto|building|gate|pavilion|monument`，牌坊/石门/纪念物不强求假窗，叠加 Gate F 简洁屋顶零设备与 Gate G 合规硬拦，并自动生成 18m/40m 贴脸与接缝机位）；
- `verify_demo3d.mjs`: Gate 1 全仓 ESM/CJS 语法、相对导入完整性、模板血统（草坪/树/水生/载具/暖米白室内墙顶/零脚下传送垫）、简洁屋顶与合规 Gate 2C 硬拦截；
- `logic_gate.mjs` & `spatial_logic_rules.mjs` & `road_xray_gate.mjs`: Gate 2 CAD 拓扑、机读红线校外灰模校验与 `0.125m` 亚米级路缘微 X 光门禁（已排除 `BasePlate/WaterBed` 防自盲）；
- `flicker_gate.mjs` & `lib_struct_audit.mjs`: Gate 3 实景共面、局部 `zoneBox` 增量审计、树冠自阴影、`shadowSide=DoubleSide` 与贴图 Mipmap 治闪门禁；
- `multi_sat_base.mjs` & `site_compiler_cli.mjs` & `worktree_mgr.mjs` & `verify_shot.mjs` & `chrome_lock.mjs` & `hygiene_scan.mjs` & `validate_dropins.mjs`；
- `test_workflow_v33.mjs`: **43 项全自动正反例回归自测套件**（覆盖 v3.3 → v5.0 全部机械硬锁、合规 Gate 2C、原型分流门禁与新模块导入）。
