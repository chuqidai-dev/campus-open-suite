# Step 2 · 单栋建筑声明式蓝图建模（Model-Agnostic Blueprint Build）

> **适用模型**：DeepSeek / Qwen / GPT / Claude / Gemini（无需手算 Three.js 坐标）

## 你的唯一任务
只构建用户（或 `WORLD_STATUS.md`）点名的 **1 栋未锁定建筑 `<entityId>`**。严禁触碰表格中已标 `🔒` 或他人负责的文件。

## 必做 4 步
1. 参考 `packages/world-kits/blueprints/` 中的 4 套黄金样板（`modern-library` / `neoclassical-concert-hall` / `red-brick-heritage` / `concrete-design-studio`），新建：
   `packages/map-system/maps/<mapId>/specs/blueprints/<entityId>.blueprint.json`
2. 确保 JSON 完整填写 6 个核心区块：
   - `footprint`（精确对齐 `world_manifest.json` 的中心 `cx, cz` 与宽高）
   - `facades.south / north / east / west`（四面全填；**反臆测铁律**：凡标 `"evidenceTier": "L1"` 必须填写实拍原图路径 `"evidenceRef": "raw_assets/<map>/..."`，缺照片的面必须标 `"L3"` 且**禁止脑补山花/门洞/雨棚/拱窗**；尚无照片时保持 `"draftStage": "whitebox_3a"` 纯白模占位）
   - `roof`（`hollow_parapet` 或 `pitched_gable`）
   - `localLandscape`（前广场、标准矩形绿篱 `hedges`、花坛、树池）
3. 跑离线毫秒级 Schema 校验（报错就按 JSON `fixHint` 修到 `valid: true`）：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs validate-blueprint --file=packages/map-system/maps/<mapId>/specs/blueprints/<entityId>.blueprint.json --format=json
   ```
4. 在分片或建筑文件中用 `buildBuildingFromBlueprint(parent, blueprint, { addCollider })` 挂载，随后**必须刷新并展示全区进度总表**：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<mapId> --format=json
   node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
   ```
