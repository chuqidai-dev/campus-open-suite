# @campus-suite/avatar-studio

`128×128` Q 版体素像素角色、8 部位校园衣橱、社交特效与 3D AI 共创工作台（v1.3.0）：
- `src/pixel-human-skin.js` & `src/character.js`: 2.5 头身体素角色骨架、`NearestFilter` 锐利像素图集（新增 Row F 配件分区，零新增 DrawCall）、伏案自习/二段跳/高空缓降/拉手飞行动作状态机与头饰发型自动防穿模解耦；
- `src/wardrobe-catalog.js` & `src/campus-wardrobe-ui.js`: **8 大独立部位自由搭配校园衣橱**（发型/头饰/上衣/下装/鞋履/眼饰/颈饰/背包，360° 3D 展台、30 色和谐色盘、v3 PNG 无损编解码与自习打卡/活动兑换扩展体系）；
- `src/outfit-registry.js` & `outfits/*.json`: 零改核心代码的社区插卡像素服饰自动发现；
- `src/campus-emote-fx.js` & `src/nekketsu-3d-expressions.js` & `src/pixel-identity.js`: 3D 社交交互特效（呼唤波纹/许愿灯等）、3D 像素动态表情与像素 ID；
- `src/campus-pedestrians.js` & `src/campus-npc-dialogue.js`: 校园路网巡游行人及纯台词对话气泡；
- `server/studio-cloud.js` & `server/studio-cloud-ui.js` & `server/studio-manual.html` & `server/release-queue.js` & `server/wardrobe-api.js`: 公网共创工作台后端（支持 3D 截屏红线/蓝箭头圈画、单建筑白名单隔离 AI 对话改模与新增插卡新场景、多楼层室内直达、发版队列与衣橱所有权校验）。
