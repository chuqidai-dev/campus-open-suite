# Step 5 · 独立评审签字与定稿锁定（Independent Review & S5 Lock）

> **编审分离铁律**：评审员须与编写该建筑的会话分离（或由人类创作者直接审图拍板），防止作者自卖自夸。

## 必做 3 步
1. 对目标分区自动拍摄四立面无透视实机图 + **`y=2.0m` 距门 `8–12m` 人视主入口特写** + **90° 正俯拍 + 45° 顺街鸟瞰**（若有实拍原图加 `--compare-ref` 出并排找茬板）：
   ```bash
   node packages/workflow-tools/src/verify_shot.mjs --campus=<mapId> --zone=<zoneId> --no-hud --out=tmp_review
   ```
   除立面比例、材质与合规红线外，**必核两项高频盲区**：① 在 `2.0m` 人视入口特写中确认无压路门廊、无埋入人行道台阶、无挡门柱/路灯/陷地单车/窗穿门/孤岛落草门，门套+分格双开玻璃门+拉手+连廊齐全；② 在 `45°` 顺街视角逐线核对「建筑长立面 ↔ 合院底板边 ↔ 车行道 ↔ 围墙/外路」四线是否等距平行（零楔形挤偏），并核对无未经实拍佐证的垂柳/竹丛。
2. 在 `specs/<zoneId>_breakdown.md` 第二部分填写真实独立评审结论（有明显缺失直接标 `FAIL` 退回 Step 2/4；全通过标 `PASS` 并绑定 `*_compare.png`），或对 L2/景观实体在 `specs/world_manifest.json` 标记 `"manualSignOff": true, "locked": true`。
3. 过签字门禁并刷新全区进度总表（确认该行升至 **`S5 定稿 100% 🔒`**）：
   ```bash
   node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<mapId> --stage=review --format=json
   node packages/workflow-tools/src/campus_cli.mjs status --map=<mapId>
   ```
