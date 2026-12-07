# @campus-suite/art-engine

核心 3D 水彩像素风渲染与交互底座（零外部 CDN 依赖，纯 Three.js ESM + GLSL）：
- `pixel-shading.js`: 3 阶暖冷色阶水彩着色 + **#768 真实物理建筑玻璃光学**（上方映蓝天白云 × 下方映对面建筑与树影、1 面/帧渐进柔焦烘焙零 TDR、背阴解耦、三类玻璃分流、夜晚零倒影纯发光）；
- `pixel-pass.js`: 单 Pass 24-bit 深度自适应 1px 描边 + WebGL2 MSAA / FXAA 3.11 + 移动端自动降级防黑屏；
- `campus-ghibli-sky.js`: 白昼/黄昏/夜景程序化水彩天空与云层；
- `campus-perf.js`: 材质去重与静态空间合批；
- `campus-occlusion.js`: 2D 轮廓光栅化建筑遮挡透明化（内置 `window.__disableBuildingOcclusion` 拍照防 X-Ray 开关）；
- `campus-snow.js` / `campus-lod.js` / `campus-power-governor.js` / `campus-keybinds.js` / `campus-touch-layout.js` / `hd2d-effects.js`。
