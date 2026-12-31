# Step 3 · 单片景观 / 路网 / 水体优化（Landscape & Environment Pass）

> **适用模型**：DeepSeek / Qwen / GPT / Claude / Gemini

## 你的唯一任务
只优化 `WORLD_STATUS.md` 中点名的 **1 片未锁定景观实体**（如主干道路网、荷花池水体、弯曲草坪或中心广场）。严禁修改已锁定的建筑文件。

## 硬约束（防闪烁 & 轴线平行 & 美术统一）
- **开工先锁区块主轴平行**：先检查 `logic_gate` 输出的 `CORRIDOR_*_WEDGE` 警告，确保本区块「道路 ↔ 建筑长立面 ↔ 合院底板边 ↔ 校园围墙」全部对齐同一基准角 `θ_master`（偏差 `<1.5°`），合院与绿带边线一律按道路平行偏移派生，严禁手填近似四角挤出楔形；
- **实证植物硬锁**：垂柳/竹丛/棕榈/造型油松仅在实拍证实确有该树种时使用，无证一律用当地常规阔叶乔木与普通常绿灌木；
- 所有灌木/绿篱带必须复用 `BoxGeometry` + `CAMPUS_HEDGE_MAT`，且 `receiveShadow = false`；
- 花坛/树池/休憩湾/单车区直接调用 `createPrefabKitBuilder`（`placeFormalFlowerBed` / `placeTreePit` / `placeRestBay` / `placeBikeParkingBay`）；
- 相邻地坪层高差必须 `>= 0.03m`（`waterY < asphalt < sidewalk < lawn < plaza < parkPath < deck`），零共面 Z-Fighting。

## 完工必跑（刷新进度表）
```bash
node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<mapId> --format=json
node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
```
在回复中必须附带最新 `WORLD_STATUS.md` 表格，标注本次该景观实体的阶段与百分比变化（如 `S1 20% -> S4 85%`）。
