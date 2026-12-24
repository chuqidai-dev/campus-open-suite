# AI 协同共创速查卡 · Contributing with Your Own AI

> 用你自己的 **Antigravity / Claude Code / Cursor / Codex / Gemini CLI** 在本地精雕任意校园、单栋建筑、新玩法或像素校服——**不用碰核心代码，不用上传任何实拍照片**，跑通门禁后通过 **GitHub PR** 或 **共创交流群直交维护者** 提交审核合入！

---

## 一、共创者只需关注这 4 个清爽插卡目录

你完全不需要阅读或修改几千行的社区主界面文件；所有共创都在独立插卡目录内完成，零合并冲突：

| 共创类型 | 插卡目录（只改这里） | 一键脚手架 | 规范说明 |
|---|---|---|---|
| **① 新增整座校园/园区** | `packages/map-system/maps/<id>/` | `npm run init-map -- --id=<id> --name="<校名>"` | [maps/README.md](../packages/map-system/maps/README.md) |
| **② 精雕单栋楼/室内** | `packages/map-system/maps/<id>/zones/<zone>.js` | `npm run shard-zones -- --map=<id> --zones="<zone>:L1" --mode=incremental --apply` | [skills/campus-builder/SKILL.md](../skills/campus-builder/SKILL.md) |
| **③ 新增校园小游戏/玩法** | `packages/minigames-system/plugins/<id>/` | `npm run init-game -- --id=<id> --name="<玩法名>"` | [plugins/README.md](../packages/minigames-system/plugins/README.md) |
| **④ 新增 128×128 像素校服** | `packages/avatar-studio/outfits/<id>.json` | 新增 1 个 JSON 文件 | [outfits/README.md](../packages/avatar-studio/outfits/README.md) |

---

## 二、复制即用：丢给你的 AI Agent 的开场提示词

克隆仓库后（`git clone https://github.com/chuqidai-dev/campus-open-suite.git`），把下面对应的一段话直接发给你的 AI 即可开工：

### 1. 精雕一栋真实高校建筑（最推荐！）
```text
请先阅读仓库根目录的 AGENTS.md、docs/ART_STYLE_GUIDE.md 与 skills/campus-builder/SKILL.md。
我想为 <学校名> 精雕 <建筑名>（参考照片保存在我本地的 <本地路径>，严禁把任何实拍照片提交进仓库）。
请先在独立插卡目录初始化建筑分片，遵循简洁屋顶零设备、#768 物理玻璃与水彩像素画风规范编写 Three.js 代码，并用 npm run dev 与 verify_shot 拍多角度对照图反复打磨，最后确保 npm run verify、npm run hygiene 与 npm run fidelity-gate 全部 PASS。
```

### 2. 新增一个校园互动小游戏 / 玩法插件
```text
请先阅读 packages/minigames-system/plugins/README.md 与 packages/contracts/src/community-plugin.js。
先运行 npm run init-game -- --id=<my-game> --name="<玩法名称>" 生成独立插卡目录，只在该目录内实现「<一句话描述玩法>」。
严禁修改社区核心代码、严禁外链 CDN、严禁 innerHTML 拼接文本，实现干净的 cleanup() 销毁函数，最后确保 npm run verify、npm run hygiene 与 npm run validate:dropins 全部 PASS。
```

### 3. 新增一套 128×128 像素校园服饰
```text
请先阅读 packages/avatar-studio/outfits/README.md 与 docs/ART_STYLE_GUIDE.md 的 30 色校园和谐色盘。
在 packages/avatar-studio/outfits/ 下新建 <my-outfit>.json，设计「<描述穿搭风格>」，运行 npm run validate:dropins 确认 PASS 并在 npm run dev 的 3D 展台上确认外观效果。
```

---

## 三、提交前 3 条必跑命令 & 两种公共投递方式

```bash
npm run verify            # 语法、相对导入与防闪烁静态门禁
npm run hygiene           # 安全、零密钥、零私图、单文件 <=8MB 脱敏扫描
npm run validate:dropins  # 地图、服饰、玩法插卡 manifest 自动校验
```

> 🛡️ **合规与隐私红线**：实拍参考照片、测量资料仅保留在你自己的本地电脑，**严禁向 GitHub PR 或 QQ 群上传任何实拍照片、清晰人脸/车牌、密钥或涉密目标**；只提交脱敏后的纯代码 / JSON 文件。

跑通全绿后，任选一种方式投递（**均永久保留署名与 [REWARDS.md](../REWARDS.md) 共创积分**）：
1. **GitHub Pull Request（推荐）**：Fork 仓库并提交 PR，GitHub Actions 会自动跑完 CI 质检，维护方审阅后合并；
2. **直交维护者代合（免翻墙 · 无需会 Git）**：通过对应站点的共创交流群或仓库 Issues，将你新建的那 1 个独立插卡文件夹（或 `.json` 文件）打包发给维护者，并附一句「已阅读并同意 `LICENSE` 与 `CLA.md`」，由维护者代合并在提交记录（`Co-authored-by`）与界面 `author` 中永久署名。
