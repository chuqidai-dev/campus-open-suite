# @campus-suite/world-kits

四层程序化与声明式 3D 校园/园区建模原语、生态环境与编译器库（v1.3.0 · 零硬编码单一高校数据，内置结构与防闪自检审计）：
1. **声明式编译器与四季卫星地表层（Workflow v4.6）**：`campus-site-compiler.js`（`site-plan/v1` 分层 SVG → 2D 互斥平面剖分、水密 Marching-Squares 自动 3D 路缘石、红线内外城市底盘剥离与距离场布景约束校验）、`campus-sat-ground.js`（大面积校园红线内统一卫星生物群系草坪地表）、`campus-blueprint-builder.js` & `blueprint-schema.js`（`campus-blueprint/v2` 多翼/山花/连桥/6 立面建筑蓝图编译器）；
2. **中式园林水岸与几何原语层**：`campus-waterfront-kit.js`（中式古典园林 6 类岸线原型块面驳岸、呼吸白沫裙边与植物避让校验）、`campus-arch-kit.js`（深窗洞/门斗/拱券/挑檐 + 遵循简洁屋顶零设备硬红线）、`campus-water-kit.js`（曲线河道/阶梯跌水/圆角路口）、`campus-rounded-apron.js`（支路/入户道口小圆角与连续路缘包边）、`campus-garden-kit.js`（折面叠台与花坛树池）、`campus-sports-kit.js`（400m 田径场/球场）；
3. **统一材质与生态植被/飞鸟层**：`campus-cozy-trees.js`（CozyTrees v2.0 实心树冠 + `DoubleSide` 零缝阴影）、`campus-foliage-3to2.js`（`curatedFoliage` 精修区自动免散射保护）、`campus-pikmin-flora.js`（皮克敏竖草签、手绘水彩野花甸与花瓣/树叶雨）、`campus-clover-dandelions.js`（3D 立体四叶草与可吹散飞舞蒲公英）、`campus-birds.js`（5 物种低多边形水彩飞鸟群，1–4 DrawCall 合批）、`campus-lawn-curbs.js`、`campus-materials.js`、`campus-material-presets.js`；
4. **标准微场景、座椅灯具与共享载具层**：`campus-prefab-kit.js`（25 单件 + 8 标准化微场景）、`campus-benches.js`（全校统一可坐防腐木长椅）、`campus-garden-lamps.js`（4 DrawCall 合批庭院灯）、`campus-bikes.js`（单车/电摩统一批处理模板）、`campus-cars.js`（`sedan/suv/mini` 共享车模）及闸机/售货机/充电桩通用街具。
