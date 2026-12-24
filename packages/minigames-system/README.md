# @campus-suite/minigames-system

校园互动小游戏与插件化玩法合集（v1.3.0）：
- **`plugins/`（推荐共创入口 · 零核心侵入插卡玩法）**：
  - 完整对接标准与最小 70 行可运行范本见 [plugins/README.md](./plugins/README.md) 与 [plugins/starter-campus-quiz/](./plugins/starter-campus-quiz/)；
  - 一键生成新玩法脚手架：`npm run init-game -- --id=my-game --name="我的校园玩法"`，服务端 `/api/games` 与 `npm run validate:dropins` 自动发现校验。
- **`brawler/`**: HD-2D 像素校园格斗对战引擎（物理、AI、连招、2D 渲染与主题房间）；
- **`shooter/`**: **无暴力《猫鼠追逐》校园多人派对玩法**（经典泡泡营救 + 变猫感染追逐双模式、第一/第三人称 `V` 键秒切、体素水彩猫耳/鼠耳发箍与尾巴、8 款校园贩卖机特饮技能、Dijkstra 绕楼 AI、一键拼桌热替补与零 Emoji 的 FF-Flat UI；`client/` 13 模块 + `server/shooter-online.js` 联机房间）；
- **`patrol-qte/`**: 校园骑行巡逻合规、牵手带飞锁定/安全脱离与走廊 QTE 挑战（含服务端 `patrol-logic.js` 与 `corridor-anticheat.js`）。
