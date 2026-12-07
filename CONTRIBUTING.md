# 共创与贡献指南 · Contributing to Campus Open Suite

欢迎同学、开发者、像素画师与 3D 校园爱好者参与共创！
本仓库采用 **「插卡式（Drop-In）零冲突架构」**：无论你是直接提交 GitHub PR，还是把做好的文件夹打包发给维护者合并，**绝大多数共创都无需修改任何核心代码**，放进对应目录即可自动生效。

---

## 一、先读协议（License · CLA · 共创激励）

提交 PR 或发来共创包前，请先阅读仓库根目录下的三份文件：
1. **[LICENSE](./LICENSE)** —— 非商 · 共享 · 反垄断开源协议 v1.0（禁止未经授权的商业化与任何机构/厂商的垄断独占声明）。
2. **[CLA.md](./CLA.md)** —— 贡献者许可协议（你永久保留署名与版权，同时授权项目统一维护、开源分发与反侵权维权）。
3. **[REWARDS.md](./REWARDS.md)** —— 透明的贡献者积分与未来净收益分成机制。

---

## 二、最推荐的 4 种“零冲突插卡式”共创方式

| 你想贡献什么 | 只需要放进哪里（**零改核心文件**） | 本地验证命令 |
|---|---|---|
| **1. 一张全新的学校/园区地图** | 新建 `packages/map-system/maps/<id>/`<br>（自带 `manifest.json` + 入口 JS，可一键脚手架生成） | `npm run init-map -- --id=my-campus --name="我的校园"`<br>`npm run validate:dropins` |
| **2. 一套全新 128×128 像素校服** | 新增 **1 个 JSON 文件**：`packages/avatar-studio/outfits/<id>.json`<br>（详见 [outfits/README.md](./packages/avatar-studio/outfits/README.md)） | `npm run validate:dropins` |
| **3. 给同一张地图新增/精修 1 栋楼** | `zones/<zone>.js` + `specs/zones/<zone>.contract.json` + `specs/<zone>_breakdown.md`<br>（1 栋楼 = 1 个文件，支持多人并发） | `npm run shard-zones -- --map=<id> --zones="<zone>:L1" --mode=incremental --per-zone --apply` |
| **4. 独立小游戏 / 社区插件 / 活动适配器** | `packages/minigames-system/<game>/` 或 `packages/activities-system/server/adapters/<name>.js` | `npm run verify` |

> **给直接打包投稿给维护者的朋友**：你甚至不需要懂 Git 合并！把你新建的那 1 个文件夹（或 1 个 `.json` 文件）发给维护者，维护者直接放进对应目录就能自动识别、零风险合并。

---

## 三、开发与提交前一键体检（GitHub PR 也会自动跑）

本仓库已配置 **GitHub Actions 自动初审门禁**（[.github/workflows/ci.yml](./.github/workflows/ci.yml)）。每次提交 PR 都会自动运行以下 5 项检查，建议提交前在本地先跑一遍确保全绿：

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
