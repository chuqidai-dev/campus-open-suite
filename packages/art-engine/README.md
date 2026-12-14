# @campus-suite/art-engine

核心 3D 水彩像素风渲染与交互底座（v1.3.0 · 零外部 CDN 依赖，0 向上跨包依赖，纯 Three.js ESM + GLSL）：
- `pixel-shading.js`: 3 阶暖冷色阶水彩着色 + **#768 真实物理建筑玻璃光学**（上方映蓝天白云 × 下方映对面建筑与树影、1 面/帧渐进柔焦烘焙零 TDR、背阴解耦、逐窗 1:1 锁框、三类玻璃分流、`fwidth()` 奈奎斯特抗闪烁、夜晚零倒影纯发光）；
- `pixel-pass.js`: 单 Pass 24-bit 深度自适应 1px 描边 + WebGL2 MSAA / 非 MSAA 防反馈环（0 `glErr=1282`）+ FXAA 3.11 + 移动端自动降级防黑屏；
- `campus-ghibli-sky.js`: 白昼/黄昏/夜景程序化水彩天空与云层；
- `campus-perf.js`: 材质去重（支持数组入参与 `_noVColBake` 物理玻璃保护）与零拷贝 `instSlices` 静态空间合批；
- `campus-occlusion.js`: 2D 轮廓光栅化建筑遮挡透明化（内置 `window.__disableBuildingOcclusion` 拍照防 X-Ray 开关）；
- `campus-uniforms.js` / `campus-snow.js` / `campus-lod.js` / `campus-power-governor.js` / `campus-keybinds.js` / `campus-touch-layout.js` / `hd2d-effects.js`。
