# 共创与贡献指南 · Contributing to Campus Open Suite

欢迎同学、开发者、像素画师与 3D 校园爱好者参与共创！
本仓库采用 **「插卡式（Drop-In）零冲突架构」**：无论你是通过 **GitHub PR / GitLab MR** 在线提交，还是把做好的文件夹打包发给仓库维护者代为合并，**绝大多数共创都无需修改任何核心代码**，放进对应目录即可自动生效。

---

## 一、先读协议（非商用 · 强共享 · 反垄断 · 共创权益）

提交 PR/MR 或发来共创包前，请先阅读仓库根目录下的三份文件：
1. **[LICENSE](./LICENSE)** —— 非商用 · 强共享 · 反垄断开源协议 v1.1（严禁一切直接或变相商业使用、禁止机构/校方独占垄断、衍生修改与网络部署须同协议开源并署名）。
2. **[CLA.md](./CLA.md)** —— 共创者许可与权益保护协议（你永久保留版权与署名权——包括由维护者代合时的 `Co-authored-by` 署名，同时授权社区统一开源维护与反侵权维权）。
3. **[REWARDS.md](./REWARDS.md)** —— 透明的共创积分记录、署名荣誉与未来合法净收益回馈机制。

---

## 二、最推荐的 4 种“零冲突插卡式”共创方式

| 你想贡献什么 | 只需要放进哪里（**零改核心文件**） | 本地验证命令 |
|---|---|---|
| **1. 一张全新的学校/园区地图** | 新建 `packages/map-system/maps/<id>/`<br>（自带 `manifest.json` + 入口 JS，可一键脚手架生成） | `npm run init-map -- --id=my-campus --name="我的校园"`<br>`npm run validate:dropins` |
| **2. 一套全新 128×128 像素校服** | 新增 **1 个 JSON 文件**：`packages/avatar-studio/outfits/<id>.json`<br>（详见 [outfits/README.md](./packages/avatar-studio/outfits/README.md)） | `npm run validate:dropins` |
| **3. 给同一张地图新增/精修 1 栋楼** | `zones/<zone>.js` + `specs/zones/<zone>.contract.json` + `specs/<zone>_breakdown.md`<br>（1 栋楼 = 1 个文件，支持多人并发） | `npm run shard-zones -- --map=<id> --zones="<zone>:L1" --mode=incremental --per-zone --apply` |
| **4. 独立小游戏 / 社区插件 / 活动适配器** | `packages/minigames-system/<game>/` 或 `packages/activities-system/server/adapters/<name>.js` | `npm run verify` |

> **给直接打包投稿给维护者的朋友**：你甚至不需要懂 Git 合并！把你新建的那 1 个文件夹（或 1 个 `.json` 文件）发给维护者，并在消息里说明“我已阅读并同意 `LICENSE` 与 `CLA.md`”，维护者直接放进对应目录就能自动识别、零风险合并，并在提交记录（`Co-authored-by`）与界面 `author` 中永久保留你的署名。

---

## 三、开发与提交前一键体检（GitHub / GitLab CI 也会自动跑）

本仓库已同时配置 **GitHub Actions**（[.github/workflows/ci.yml](./.github/workflows/ci.yml)）与 **GitLab CI**（[.gitlab-ci.yml](./.gitlab-ci.yml)）自动初审门禁。每次提交 PR / MR 都会自动运行以下 5 项检查，建议提交前在本地先跑一遍确保全绿：

```bash
# 1. 语法、相对导入与静态闪烁检查
npm run verify

# 2. 安全、密钥、隐私与大小（<=8MB）脱敏扫描
npm run hygiene

# 3. 插卡地图 manifest.json 与像素服饰 JSON 格式校验
npm run validate:dropins

# 4. 2D CAD 拓扑与一区一契约静态校验
node packages/workflow-tools/src/logic_gate.mjs --campus=all --static-only

# 5. Workflow v3.3 12 项回归自测
npm run test:workflow
```

本地带 GPU 环境精修 3D 校园地图时，建议再跑一次实机渲染全门禁与启动预览：

```bash
npm run dev                  # 打开 http://127.0.0.1:8123/ 查看自动发现的地图与服饰
npm run check:starter        # 全套静态 + 实机 Chrome 3D + 治闪门禁（也可替换为你的 --campus=<id>）
```

---

## 四、风格与红线速览

- **统一视觉美学**：请遵循 [docs/ART_STYLE_GUIDE.md](./docs/ART_STYLE_GUIDE.md)（水彩像素建筑、30 色校园和谐色卡、`#768` 玻璃物理反光、128×128 像素角色规范）。
- **Workflow v3.3 建模纪律**：详见 [WORKFLOW.md](./WORKFLOW.md)（分层冻结 → 逐立面 6 子区块 → 独立评审签字）。
- **严禁提交**：任何真实 API Key / 邮箱密码 / 飞书 Webhook、`.db` 数据库、私有未授权校徽、私有参考原图（`raw_assets/`）、或大于 `8 MB` 的视频/压缩包。
