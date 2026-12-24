# @campus-suite/art-engine

核心 3D 水彩像素风渲染、第一人称漫游与零损失性能优化底座（**v1.5.0** · 零外部 CDN 依赖，0 向上跨包依赖，纯 Three.js ESM + GLSL）：
- `pixel-shading.js`: 3 阶暖冷色阶水彩着色 + **#768 真实物理建筑玻璃光学**（上方映蓝天白云 × 下方映对面建筑与树影、1 面/帧渐进柔焦烘焙零 TDR、背阴解耦、逐窗 1:1 锁框、三类玻璃分流、`fwidth()` 奈奎斯特抗闪烁、夜晚零倒影纯发光）；
- `pixel-pass.js`: 单 Pass 24-bit 深度自适应 1px 描边 + WebGL2 MSAA / 非 MSAA 防反馈环（0 `glErr=1282`）+ FXAA 3.11 + 移动端自动降级防黑屏；
- `campus-first-person.js`: **第一人称漫游控制器**（独立透视相机 `near=0.045` / FOV `35°–90°`、Pointer Lock + 拖动降级、左右 `Alt` ±135° 独立环视平滑回正、真实步态晃动、低头见身体与本地隐藏头模/剪影、触屏右侧拖动转头与多层室内快捷机位导览）；
- `campus-hlod.js` & `campus-lod.js`: **PC/移动端 HLOD + 1D 地平线遮挡剔除 + 亚像素微构件远距隐身**（零视觉损失大幅减面提帧）；
- `campus-ghibli-sky.js` & `campus-weather.js` & `campus-snow.js`: 白昼/黄昏/夜景程序化水彩天空、云层与动态天气/雪景；
- `campus-perf.js` & `campus-occlusion.js`: 材质去重与零拷贝 `instSlices` 静态空间合批、2D 轮廓光栅化建筑遮挡透明化（内置 `window.__disableBuildingOcclusion`）；
- `campus-uniforms.js` / `campus-power-governor.js` / `campus-keybinds.js` / `campus-touch-layout.js` / `hd2d-effects.js`。
