# Step 3 · 单片景观 / 路网 / 水体优化（Landscape & Environment Pass）

> **适用模型**：DeepSeek / Qwen / GPT / Claude / Gemini

## 你的唯一任务
只优化 `WORLD_STATUS.md` 中点名的 **1 片未锁定景观实体**（如主干道路网、荷花池水体、弯曲草坪或中心广场）。严禁修改已锁定的建筑文件。

## 硬约束（防闪烁 & 美术统一）
- 所有灌木/绿篱带必须复用 `BoxGeometry` + `CAMPUS_HEDGE_MAT`，且 `receiveShadow = false`；
- 花坛/树池/休憩湾/单车区直接调用 `createPrefabKitBuilder`（`placeFormalFlowerBed` / `placeTreePit` / `placeRestBay` / `placeBikeParkingBay`）；
- 相邻地坪层高差必须 `>= 0.03m`（`waterY < asphalt < sidewalk < lawn < plaza < parkPath < deck`），零共面 Z-Fighting。

## 完工必跑（刷新进度表）
```bash
node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<mapId> --format=json
node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
```
在回复中必须附带最新 `WORLD_STATUS.md` 表格，标注本次该景观实体的阶段与百分比变化（如 `S1 20% -> S4 85%`）。
