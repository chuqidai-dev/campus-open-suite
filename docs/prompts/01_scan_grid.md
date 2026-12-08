# Step 1 · 整体扫描区域并拉坐标网格（Scan Grid & Initial Progress Ledger）

> **适用模型**：DeepSeek / Qwen / GPT / Claude / Gemini（纯文本即可完成）

## 你的唯一任务
针对目标地图 `<mapId>`，完成空间边界与全区实体扫描，拉出 `50m` 标准坐标网格，列出所有**建筑**与**景观**，并输出初始进度总表。**本步严禁写任何 3D 渲染代码。**

## 必做 3 步
1. 若为全新地图，先创建骨架：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs init-map --id=<mapId> --name="<区域名称>"
   ```
2. 在 `packages/map-system/maps/<mapId>/<mapId>-plan.js` 中补全区域内所有建筑底坪（`buildings[]`）与道路/水体/绿地/平台（`roads[]` / `waterBodies[]` / `complexLawns[]` / `decks[]`），严格遵守相邻高程差 `>= 0.03m`。
3. 执行网格扫描与状态看板生成：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs scan-grid --map=<mapId> --grid=50 --apply
   node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
   ```

## 输出要求（必须原样贴给用户）
- 展示 `specs/GRID_OVERVIEW.svg` 路径与网格范围；
- 原样贴出 `campus_cli status --map=<mapId>` 生成的**全区建筑与景观完成度总表**；
- 请用户确认表格清单并点名下一轮先推进哪 1–2 个实体。
