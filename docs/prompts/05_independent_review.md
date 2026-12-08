# Step 5 · 独立评审签字与定稿锁定（Independent Review & S5 Lock）

> **编审分离铁律**：评审员须与编写该建筑的会话分离（或由人类创作者直接审图拍板），防止作者自卖自夸。

## 必做 3 步
1. 对目标分区自动拍摄四立面无透视实机图（若有实拍原图加 `--compare-ref` 出并排找茬板）：
   ```bash
   node packages/workflow-tools/src/verify_shot.mjs --campus=<mapId> --zone=<zoneId> --no-hud --out=tmp_review
   ```
2. 在 `specs/<zoneId>_breakdown.md` 第二部分填写真实独立评审结论（有明显缺失直接标 `FAIL` 退回 Step 2/4；全通过标 `PASS` 并绑定 `*_compare.png`），或对 L2/景观实体在 `specs/world_manifest.json` 标记 `"manualSignOff": true, "locked": true`。
3. 过签字门禁并刷新全区进度总表（确认该行升至 **`S5 定稿 100% 🔒`**）：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<mapId> --stage=review --format=json
   node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
   ```
