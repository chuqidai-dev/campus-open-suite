# Drop-In Campus Maps (`packages/map-system/maps/`)

**无需修改任何核心文件！** 只需在本目录下新建一个独立文件夹，即可把自己的学校 / 园区地图自动接入 `Campus Open Suite`。

## 目录结构（以 `my-campus/` 为例）

```text
packages/map-system/maps/my-campus/
├── manifest.json            # 必填：地图元信息与入口声明（服务端自动发现）
├── my-campus-plan.js        # 推荐：2D CAD 平面与高程真源（供 logic_gate 校验）
├── my-campus-config.js      # 地图边界、出生点、传送点
├── my-campus-world.js       # 入口模块，导出 buildWorld()
├── zones/                   # Workflow v3.3 分片建筑目录（1 栋楼 = 1 个独立文件）
│   └── ...
└── specs/                   # 分片契约与立面拆解卡（支持一区一文件 specs/zones/<id>.contract.json）
    └── zones/
```

## `manifest.json` 示例

```json
{
  "id": "my-campus",
  "name": "我的校园名称",
  "description": "一句话介绍校园风格与包含区域",
  "entry": "./my-campus-world.js",
  "exportName": "buildMyCampusWorld",
  "author": "Your Name / Team",
  "version": "1.0.0"
}
```

## 入口函数返回值约定

`entry` 文件导出的 `exportName`（默认 `buildWorld`）返回对象：

```js
{
  root,          // THREE.Group，包含整个校园 3D 节点
  bounds,        // { minX, maxX, minZ, maxZ }
  defaultSpawn,  // { x, y, z, yaw }
  teleports,     // 可选：传送点数组
  colliders,     // 可选：碰撞盒数组
  getGroundY,    // (x, z) => number
  update,        // 可选：(dt, elapsedSec) => void
}
```

放好文件夹后刷新 `http://127.0.0.1:8123/`（或访问 `/?campus=my-campus`），地图会自动出现在左上角地图列表并可一键切换。
提交前请运行：

```bash
npm run verify
npm run hygiene
node packages/workflow-tools/src/campus_cli.mjs check --campus=my-campus --all-gates
```
