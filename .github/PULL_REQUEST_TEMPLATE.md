## 贡献类型 / Contribution Type
- [ ] 即插即用新地图包 (`packages/map-system/maps/<id>/`)
- [ ] 即插即用像素服饰 (`packages/avatar-studio/outfits/<id>.json`)
- [ ] 既有地图新增/精修楼宇分片 (`zones/<id>.js` + `specs/zones/<id>.contract.json`)
- [ ] 小游戏 / 社区插件 / 活动适配器
- [ ] 核心引擎 / 工具链优化 (`art-engine` / `world-kits` / `workflow-tools`)

## 改动摘要 / Summary
<!-- 简述本次新增或修改的内容；如涉及 3D 场景请附上对比截图 -->


## 协议与非商用底线确认（必填） / License & CLA (Mandatory)
- [ ] 我已阅读并同意本仓库的 **[LICENSE](../LICENSE)**（非商用 · 强共享 · 反垄断协议 v1.1）与 **[CLA.md](../CLA.md)**（共创者许可与权益保护协议）。
- [ ] 我确认提交内容为本人原创或拥有合法开源授权，**未包含**任何隐私密钥、私有服务器信息、未经授权的校徽/品牌物料、私密原图或 > 8 MB 二进制文件。

## 本地自检清单 / Verification Checklist
- [ ] `npm run verify`（语法、导入路径、静态防闪烁零报错）
- [ ] `npm run hygiene`（开源安全与脱敏扫描零违规）
- [ ] `npm run validate:dropins`（地图清单 / 服饰 JSON 校验通过）
- [ ] 如涉及 L1 建筑精修：已填实 `specs/<zone>_breakdown.md` 并附 `[原图|渲染]` 并排对照图
