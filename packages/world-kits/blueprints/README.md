# 声明式 3D 建筑蓝图样板库（`campus-blueprint/v1`）

> 专为**全模型普适化（DeepSeek / Qwen / GPT / Claude / Gemini / Cursor / Cline）**设计：AI 无需手算上百个 `BoxGeometry` 坐标，只需填写一份受 Schema 严格校验的 JSON 蓝图，底层编译器 `buildBuildingFromBlueprint()` 自动产出**真进深窗洞 + `#768` 真实物理玻璃 + 自动 `InstancedMesh` 合批 + 零闪标准矩形绿篱 + 碰撞箱**。

## 4 套开箱即用黄金样板（Few-Shot Recipes）

| 文件 | 风格预设 (`style`) | 适用建筑类型 | 特色构件 |
|---|---|---|---|
| `modern-library.blueprint.json` | `modern_glass` | 现代教学楼 / 图书馆 / 行政楼 | 4 层凹进窗格、悬挑钢玻雨棚、屋顶天窗脊、条纹前广场 |
| `neoclassical-concert-hall.blueprint.json` | `neoclassical_stone` | 音乐厅 / 礼堂 / 新古典地标 | 全立面半圆拱窗、门廊框、石材女儿墙、礼仪花坛 |
| `red-brick-heritage.blueprint.json` | `red_brick_heritage` | 红砖老教学楼 / 历史宿舍 | 暖红砖、双坡瓦屋顶、标准单车停放区、树池 |
| `concrete-design-studio.blueprint.json` | `minimalist_concrete` | 创客工坊 / 艺术馆 / 实验楼 | 底层架空柱廊、竖向百叶肋立面、休憩湾 |

## 3 行代码接入任意地图

```js
import { buildBuildingFromBlueprint } from '../../../world-kits/src/campus-blueprint-builder.js';
import blueprint from './specs/blueprints/my-hall.blueprint.json' with { type: 'json' };

const { group, stats } = buildBuildingFromBlueprint(parentGroup, blueprint, { addCollider });
```

## 毫秒级离线校验（纯文本模型闭环利器）

```bash
node packages/workflow-tools/src/campus_cli.mjs validate-blueprint --file=packages/world-kits/blueprints/modern-library.blueprint.json --format=json
```
