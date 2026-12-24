# Drop-In Gameplay Plugins (`packages/minigames-system/plugins/`)

**无需修改任何主世界或社区核心代码！** 想为校园贡献一个全新小游戏、社团互动设施或休闲挑战玩法，只需在本目录新建 1 个独立文件夹，遵循下方的插卡契约即可被自动发现、校验并零冲突合入。

---

## 一、30 秒一键脚手架

```bash
npm run init-game -- --id=my-campus-game --name="我的校园玩法"
```

执行后会自动生成完整可运行模板：

```text
packages/minigames-system/plugins/my-campus-game/
├── manifest.json   # 必填：玩法元信息、分类与入口声明（服务端 /api/games 自动发现）
└── index.js        # 必填：导出 createPlugin()，返回 defineCommunityPlugin(...)
```

本地启动 `npm run dev` 后，访问 `http://127.0.0.1:8123/api/games` 即可看到你的玩法已被自动识别。

---

## 二、`manifest.json` 必填字段标准

```json
{
  "id": "my-campus-game",
  "name": "我的校园玩法",
  "category": "casual",
  "entry": "./index.js",
  "exportName": "createPlugin",
  "author": "你的署名 / 团队名",
  "version": "1.0.0",
  "description": "一句话说明玩法亮点与互动方式"
}
```

- `id`：唯一小写 ID（`^[a-z][a-z0-9_-]{1,40}$`），必须与文件夹名一致；
- `category`：允许值 `"casual" | "sports" | "quiz" | "music" | "social" | "coop" | "exploration"`；
- `entry`：相对入口路径（默认 `./index.js`，禁止越界出本插件目录）；
- `exportName`：默认 `"createPlugin"`，导出函数返回 `defineCommunityPlugin({...})` 对象。

---

## 三、插件生命周期与桥接契约

请参考同目录下的最小可运行范本：[starter-campus-quiz/index.js](./starter-campus-quiz/index.js)。

```js
import { defineCommunityPlugin } from '../../../contracts/src/community-plugin.js';

export function createPlugin() {
  return defineCommunityPlugin({
    id: 'my-campus-game',
    name: '我的校园玩法',
    version: '1.0.0',

    // 可选：向 3D 校园挂载交互点位、3D 道具或触发区
    registerWorldLoader(mapRegistry) {},

    // 必填：挂载界面并返回一个干净的 cleanup() 清理函数
    mountUI(container, bridge, auth) {
      // 通过 bridge 安全读取当前校区、玩家位置或订阅事件
      // 严禁直接 import 主站内部私有文件
      return () => {
        // 移除 DOM、取消定时器、释放 Three.js geometry/material
      };
    },
  });
}
```

---

## 四、合规、安全与提交前体检

- **健康无暴力**：贴合校园氛围（运动、音乐、解谜、问答、协作、探索等），严禁写实暴力、赌博、低俗或商业推广；
- **零外链与安全编码**：禁止外部 CDN、禁止 `eval`/`new Function`、禁止把用户输入直接拼进 `innerHTML`（统一用 `textContent`）、禁止上传实拍照片与真实隐私；
- **提交前运行三道门禁**（全绿后提 GitHub PR 或将独立文件夹打包发给仓库维护者代合）：

```bash
npm run verify
npm run hygiene
npm run validate:dropins
```
