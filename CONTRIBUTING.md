# 共创与贡献指南 · Contributing to Campus Open Suite

欢迎同学、开发者、像素画师与 3D 校园爱好者参与共创！
本仓库采用 **「插卡式（Drop-In）零冲突架构」**：无论你是通过 **GitHub PR / GitLab MR** 在线提交，还是把做好的独立文件夹打包发给维护者（详见对应站点公告或仓库 Issues）由维护者代为合并，**都无需阅读或修改任何核心大文件**，放进对应插卡目录即可自动识别生效。

> ⚡ **用你自己的 AI（Antigravity / Claude Code / Cursor / Codex）共创？** 直接看 [docs/AI_COCREATE_QUICKSTART.md](./docs/AI_COCREATE_QUICKSTART.md) 复制开场提示词即可 30 秒开工！

---

## 一、先读协议（非商用 · 强共享 · 反垄断 · 共创权益）

提交 PR/MR 或发来共创包前，请先阅读仓库根目录下的三份文件：
1. **[LICENSE](./LICENSE)** —— 非商用 · 强共享 · 反垄断开源协议 v1.1（严禁一切直接或变相商业使用、禁止机构/校方独占垄断、衍生修改与网络部署须同协议开源并署名）。
2. **[CLA.md](./CLA.md)** —— 共创者许可与权益保护协议（你永久保留版权与署名权——包括由维护者代合时的 `Co-authored-by` 署名，同时授权社区统一开源维护与反侵权维权）。
3. **[REWARDS.md](./REWARDS.md)** —— 透明的共创积分记录、署名荣誉与未来合法净收益回馈机制。

---

## 二、共创者只需关注这 4 个清爽插卡目录（零改核心文件）

| 你想贡献什么 | 只需要放进哪里（**零改核心文件**） | 一键脚手架与本地校验 |
|---|---|---|
| **1. 一张全新的学校/园区地图** | `packages/map-system/maps/<id>/`<br>（含 `manifest.json` + 入口 JS，详见 [maps/README.md](./packages/map-system/maps/README.md)） | `npm run init-map -- --id=my-campus --name="我的校园"`<br>`npm run validate:dropins` |
| **2. 给同一张地图精雕 1 栋楼/室内** | `packages/map-system/maps/<id>/zones/<zone>.js` + `specs/zones/<zone>.contract.json`<br>（1 栋楼 = 1 个文件，支持多人并发） | `npm run shard-zones -- --map=<id> --zones="<zone>:L1" --mode=incremental --apply`<br>`npm run fidelity-gate` |
| **3. 一个全新校园小游戏 / 互动玩法** | `packages/minigames-system/plugins/<id>/`<br>（含 `manifest.json` + `index.js`，详见 [plugins/README.md](./packages/minigames-system/plugins/README.md)） | `npm run init-game -- --id=my-game --name="我的校园玩法"`<br>`npm run validate:dropins` |
| **4. 一套全新 128×128 像素校服** | 新增 **1 个 JSON 文件**：`packages/avatar-studio/outfits/<id>.json`<br>（详见 [outfits/README.md](./packages/avatar-studio/outfits/README.md)） | `npm run validate:dropins` |

> **两种公共投递通道（均永久保留署名）**：
> - **通道 1 · GitHub Pull Request（推荐开发者）**：Fork 仓库并提交 PR，CI 会自动跑完全套质检，维护方审阅后一键合入。
> - **通道 2 · 打包直交维护者（免翻墙 · 无需会 Git）**：不熟 Git 的同学可直接通过站点公告公布的共创交流群或仓库 Issues，把你新建的那 1 个独立插卡文件夹（或 `.json` 文件）发给维护者，并说明「我已阅读并同意 `LICENSE` 与 `CLA.md`」，维护者审核放进对应目录即可生效，并在提交记录（`Co-authored-by`）与界面 `author` 中永久署名。

---

## 三、开发与提交前一键体检（GitHub / GitLab CI 也会自动跑）

本仓库已配置 **GitHub Actions**（[.github/workflows/ci.yml](./.github/workflows/ci.yml)）与 **GitLab CI**（[.gitlab-ci.yml](./.gitlab-ci.yml)）自动初审门禁。提交前请先在本地跑一遍确保全绿：

```bash
# 1. 语法、相对导入与静态闪烁检查
npm run verify

# 2. 安全、密钥、隐私与大小（<=8MB）脱敏扫描
npm run hygiene

# 3. 插卡地图、像素服饰与玩法插件 manifest 自动校验
npm run validate:dropins

# 4. 2D CAD 拓扑与一区一契约静态校验
node packages/workflow-tools/src/logic_gate.mjs --campus=all --static-only

# 5. Workflow v5.0 全量 43 项自动化回归自测
npm run test:workflow
```

本地带 GPU 环境精修 3D 校园地图时，建议再跑一次实机渲染全门禁与启动预览：

```bash
npm run dev                  # 打开 http://127.0.0.1:8123/ 查看自动发现的地图、服饰与 /api/games 玩法
npm run check:starter        # 全套静态 + 实机 Chrome 3D + 治闪门禁（也可替换为你的 --campus=<id>）
```

---

## 四、风格与合规红线速览

- **统一视觉美学**：请遵循 [docs/ART_STYLE_GUIDE.md](./docs/ART_STYLE_GUIDE.md)（水彩像素建筑、30 色校园和谐色卡、`#768` 物理玻璃、屋顶零杂物设备、128×128 像素角色规范）。
- **Workflow v5.0 建模纪律**：详见 [docs/TWO_STEP_WORKFLOW.md](./docs/TWO_STEP_WORKFLOW.md)、[docs/LANDSCAPE_HARD_RULES.md](./docs/LANDSCAPE_HARD_RULES.md)、[WORKFLOW.md](./WORKFLOW.md)、[skills/campus-builder/SKILL.md](./skills/campus-builder/SKILL.md) 与 [skills/landscape-design-thinking/SKILL.md](./skills/landscape-design-thinking/SKILL.md)。
- **严禁提交**：任何**实拍参考照片**（参考图仅保留在贡献者自己电脑，绝不上传至 GitHub 或 QQ 群！）、真实 API Key / 密码 / Webhook、`.db` 数据库、真实房间号/校徽/商标 Logo、涉密目标、或大于 `8 MB` 的文件。
