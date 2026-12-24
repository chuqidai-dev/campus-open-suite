# @campus-suite/avatar-studio

**可捏脸 · 全代码化 · 骨骼拆解适配多游戏模式** 的 3D 像素角色与校园衣橱核心包（`v1.4.0`），零外部 FBX/GLB 重型模型文件、零商业骨骼插件依赖：

## 三大核心设计亮点

1. **全参数可捏脸（FaceDNA v3）** — `src/pixel-face-rig.js`
   - 纯代码 9 大独立五官分块（眼型 / 上眼线 / 下眼线 / 睫毛眼角 / 瞳孔高光 / 眉毛 / 鼻子 / 嘴巴 / 腮红面纹），支持自由上色、尺寸/间距/位置微调与 **24 种动态像素情绪**（自然眨眼、口型说话、眼神先动张望）；
   - 支持无损编码为短参数码（`BFD2_`），零静态五官贴图。
2. **100% 代码化生成与服装烘焙** — `src/character.js` · `src/pixel-human-skin.js` · `src/pixel-diy-creator.js`
   - 统一 `~1.50 cm/px` 精像素标准与 `128×128` 锐利像素图集（`NearestFilter` 防模糊、Row F 配件分区零新增 DrawCall）；
   - 内置 `37×74` 正/背整身 T 型纸样 2D→3D 实时烘焙引擎与**纯浏览器本地 MC（`64×64` / `64×32`）皮肤解码映射**（`validateMinecraftSkinDimensions` / `decodeMinecraftSkinToSheets` / `importMinecraftSkin`，严拒普通照片、零图片上传服务器）；
   - `src/wardrobe-catalog.js` & `src/campus-wardrobe-ui.js`：8 部位自由搭配校园衣橱（发型 / 头饰 / 上衣 / 下装 / 鞋履 / 眼饰 / 颈饰 / 背包）；
   - `src/outfit-registry.js` & `outfits/*.json`：零改核心代码的社区插卡像素服饰自动发现（只需新增 1 个 JSON 文件，详见 [outfits/README.md](./outfits/README.md)）。
3. **多节骨骼拆解 × 适配多种游戏模式** — `src/pixel-rig-motion.js` & `src/character.js`
   - 头、颈、躯干、大臂、肘关节、小臂、手、大腿、膝关节、小腿、鞋履完整分层关节 + 双马尾/高马尾/披肩长发/围巾**次级弹簧物理** + 可调**体型 DNA**（严格锁定 `y=0.000m` 鞋底接地）；
   - 同一套轻量代码化角色可直接驱动多种游戏与互动模式：**开放校园漫步/奔跑/二段跳/高空缓降/拉手飞行、骑行与驾车、足球/篮球/排球/网球球类互动、伏案虚拟自习、无暴力《猫鼠校园》、HD-2D 格斗、巡逻 QTE**。

## 模块清单

- `src/pixel-face-rig.js`: FaceDNA v3 9 大分块纯代码捏脸与 24 情绪引擎
- `src/pixel-rig-motion.js`: 多节拆解骨骼运动、体型 DNA、次级弹簧物理与情绪微动作状态机
- `src/pixel-human-skin.js`: 统一 `128×128` 像素皮肤图集动态烘焙与 UV 盒子生成器
- `src/pixel-diy-creator.js`: 发型/服装/帽子 2D→3D 体素与纸样实时烘焙、分享码编解码与本地 MC 皮肤解码器
- `src/character.js`: 完整 3D 分节像素角色构建器、多运动/多模式动作与载具/球类驱动
- `src/wardrobe-catalog.js` & `src/campus-wardrobe-ui.js`: 8 部位校园衣橱目录与 360° 3D 展台 UI
- `src/outfit-registry.js` & `outfits/*.json`: 插卡式社区服饰注册表与 JSON 范本
- `src/nekketsu-3d-expressions.js` & `src/campus-emote-fx.js` & `src/pixel-identity.js`: 3D 动态表情、社交交互特效与像素 ID
- `src/campus-pedestrians.js` & `src/campus-npc-dialogue.js`: 校园路网行人巡游与纯台词对话气泡
- `server/wardrobe-api.js` & `server/npc-dialogues.js`: 衣橱所有权校验后端与 NPC 对话配置
