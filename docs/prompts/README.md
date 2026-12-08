# 全模型普适化原子分步指令包（Model-Agnostic Prompt Pack · v3.4）

> 专为让 **DeepSeek-V3 / DeepSeek-R1 / Qwen / GPT / Claude / Gemini / Cursor / Cline / Windsurf** 都能稳定、可控地构建 3D 水彩像素校园而设计。
> **核心原则**：每一步只给 AI 喂 **1 张 ≤1,500 tokens 的原子指令卡** + **1 条确定性 CLI 校验命令** + **自动刷新的全区进度总表 (`specs/WORLD_STATUS.md`)**，彻底消除长上下文遗忘、手算坐标穿模和进度失控。

## 5 步标准执行顺序（任何模型照抄即用）

| 步骤 | 指令卡 | 核心动作 | 必跑验收命令 |
|---|---|---|---|
| **Step 1** | [01_scan_grid.md](01_scan_grid.md) | 整体扫描目标区域、拉 `50m` 坐标网格、建立建筑与景观清单并打印初始总表 | `campus_cli scan-grid --map=<id> --apply` + `campus_cli status --map=<id>` |
| **Step 2** | [02_build_blueprint.md](02_build_blueprint.md) | 点名 1 栋建筑，先用 `campus-blueprint/v1` JSON 蓝图保底 85 分再按需精雕 | `campus_cli validate-blueprint --file=... --format=json` + `campus_cli status` |
| **Step 3** | [03_optimize_landscape.md](03_optimize_landscape.md) | 点名 1 片道路/水体/广场/绿地景观，复用标准件并严禁改已锁定建筑 | `campus_cli fast-gate --campus=<id> --format=json` + `campus_cli status` |
| **Step 4** | [04_repair_from_json.md](04_repair_from_json.md) | **纯文本模型闭环（DeepSeek 强烈推荐）**：读取 JSON 修复工单逐条清零报错 | `campus_cli fast-gate --campus=<id> --stage=3bc --format=json` |
| **Step 5** | [05_independent_review.md](05_independent_review.md) | 独立评审拍图对照签字，完成后把该实体锁定为 `S5 100% 🔒` | `campus_cli fast-gate --campus=<id> --stage=review` + `campus_cli status` |
