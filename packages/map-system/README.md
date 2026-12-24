# @campus-suite/map-system

多校共享 Stage 3A 基座引擎、热切换、2D/3D 导览大地图、脱敏多层室内矢量图、插卡式新场景注册表与开源示范园模板（**v1.5.0**）：
- `src/base-world/`: **多校共享 Stage 3A 运行时基座套件**（`campus-base-world.js` 总装引擎、`campus-roads-builder.js` 任意夹角圆角与国标标线编译器、`campus-road-scale.js` 6 档人类尺度人行道尺规、`campus-block-lawns.js` 平行吸附矢量草坪、`campus-base-materials.js` 含 `CAMPUS_BACKDROP_GRAY_SPEC` 远景灰影单源、`campus-arch-details.js`、`campus-perimeter-kit.js`、`campus-ambient-life.js`）；
- `src/map-registry.js` & `src/campus-switcher.js`: 可插拔多校区注册表与完整 Three.js GPU 显存 `dispose()` 切换器，零硬编码特定学校；
- `src/map-schema.js` & `src/campus-map-ui.js`: 标准 Geo/POI 坐标 Schema、分类筛选、地标抽屉与一键传送；
- `src/campus-indoor-map.js`: 统一多层 2D 矢量室内导览图、楼层切换器与 **`sanitizeIndoorPlan` 真实房号/行政部门自动脱敏兜底**；
- `src/custom-scene-registry.js`: 插卡式新室内/室外新建筑/独立主题场景注册表（自动隔离坐标槽 `x ≥ 7200`、按需懒加载、自动合并传送点与传送门）；
- `maps/starter-template/`: 开箱即用的通用水彩像素风示范园区（已跑通 Workflow v5.0 全链路门禁样板）。
