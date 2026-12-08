# Step 4 · 纯文本模型 JSON 门禁自修复闭环（Text-Only Self-Repair Loop）

> **专为 DeepSeek-V3 / DeepSeek-R1 / 纯文本推理模型设计**：无需多模态看图，直接消费机器 JSON 工单清零全部硬伤。

## 循环规则（最多 3 轮，第 3 轮仍未归零则熔断报给用户）
1. 执行结构化 JSON 门禁：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<mapId> --stage=3bc --format=json
   ```
2. 读取输出的 `tickets[]` 数组，每条工单包含 `{ code, file, symbol, message, fixHint }`：
   - 仅修改 `ticket.file` 中指明的函数或字段；
   - 按 `ticket.fixHint` 逐条修复（严禁删掉校验代码或留空函数体）。
3. 复跑第 1 步直到 `"result": "PASS"` 且 `"failedCount": 0`。
4. 刷新全区进度总表并汇报给用户：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
   ```
