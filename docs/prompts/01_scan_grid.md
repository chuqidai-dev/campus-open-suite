# Step 1 · 整体扫描区域并拉坐标网格（Scan Grid & Initial Progress Ledger）

> **适用模型**：DeepSeek / Qwen / GPT / Claude / Gemini（纯文本即可完成）

## 你的唯一任务
针对目标地图 `<mapId>`，完成空间边界与全区实体扫描，拉出 `50m` 标准坐标网格，列出所有**建筑**与**景观**，并输出初始进度总表。**本步严禁写任何 3D 渲染代码。**

## 必做 3 步
1. **【最快路径 · 强烈推荐】直接从 GeoJSON / OpenStreetMap 2 秒导入真实建筑轮廓、路网、湖泊并自动拉网格 + 生成单楼蓝图 + 初始进度总表**：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs import-osm --file=<campus.geojson> --map=<mapId> --name="<区域名称>" --grid=50 --apply
   ```
   > 若无 GeoJSON，也可手工建骨架：`init-map --id=<mapId> --name="<区域名称>"`，再在 `<mapId>-plan.js` 补全坐标后执行下方第 3 步。
2. 核对生成的 `specs/GRID_OVERVIEW.svg` 与 `specs/blueprints/*.blueprint.json` 边界无明显偏差。
3. 刷新并打印全区进度总表：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs scan-grid --map=<mapId> --grid=50 --apply
   node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
   ```

## 输出要求（必须原样贴给用户）
- 展示 `specs/GRID_OVERVIEW.svg` 路径与网格范围；
- 原样贴出 `campus_cli status --map=<mapId>` 生成的**全区建筑与景观完成度总表**；
- 请用户确认表格清单并点名下一轮先推进哪 1–2 个实体。
