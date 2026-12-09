# @campus-suite/world-kits

四层程序化与声明式 3D 校园/园区建模原语与编译器库（零硬编码单一高校数据，内置结构与防闪自检审计）：
1. **声明式编译器层（Workflow v4.0）**：`campus-site-compiler.js`（`site-plan/v1` 分层 SVG → 2D 互斥平面剖分、水密 Marching-Squares 自动 3D 路缘石、自动水体镂空与距离场布景约束校验）、`campus-blueprint-builder.js` & `blueprint-schema.js`（`campus-blueprint/v2` 多翼/山花/连桥/6 立面建筑蓝图编译器）；
2. **几何原语层**：`campus-arch-kit.js`（深窗洞/门斗/拱券/挑檐 + 15 条防埋墙审计）、`campus-water-kit.js`（曲线河道/阶梯跌水/圆角路口）、`campus-garden-kit.js`（8 条花坛树池审计）、`campus-sports-kit.js`（400m 田径场/球场）；
3. **统一材质与零闪植被层**：`campus-cozy-trees.js`（8× 各向异性圆柱贴图零闪烁水彩雕塑树）、`campus-foliage-3to2.js`、`campus-lawn-curbs.js`、`campus-materials.js`、`campus-material-presets.js`；
4. **标准微场景与载具层**：`campus-prefab-kit.js`（25 单件 + 8 标准化微场景）、`campus-bikes.js`、`campus-cars.js` 及路灯/闸机/售货机/充电桩通用街具。
