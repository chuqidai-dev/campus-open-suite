# Drop-In Community Outfits (`packages/avatar-studio/outfits/`)

**无需修改 `character.js` 核心代码！** 想贡献一套全新的像素校园服饰，只需要在本目录新增 **1 个 `.json` 文件**，刷新页面就会自动加载进换装列表。

## 示例文件（保存为 `my-outfit.json`）

```json
{
  "id": "autumn-trench",
  "name": "枫叶学院风衣",
  "author": "Your Name",
  "description": "深秋米驼色学院风衣 + 暖酒红围巾 + 黑框眼镜",
  "cfg": {
    "hairStyle": "bob",
    "hairColor": "#382318",
    "shirtColor": "#c4b496",
    "sleeveColor": "",
    "stripeColor": "#e8e0d0",
    "pantsColor": "#3a3d46",
    "shoeColor": "#5a3822",
    "skirt": false,
    "longCoat": true,
    "glasses": true,
    "scarfColor": "#7a2838",
    "backpack": true,
    "packColor": "#5a3822"
  }
}
```

## 字段速查
- `id`：唯一英文小写 ID（字母/数字/`-`/`_`，2–48 字符）
- `name`：中文或英文显示名称
- `author`：署名（会展示在换装界面与贡献者名单中）
- `cfg.hairStyle`：常用值 `"short"`, `"bob"`, `"pigtails"`, `"ponytail"`, `"cap"`, `"bucket"`, `"beanie"`, `"spiky"`
- 颜色字段：请使用 6 位十六进制 `#rrggbb`，推荐优先选用 [ART_STYLE_GUIDE.md](../../../docs/ART_STYLE_GUIDE.md) 中的 30 色和谐校园色卡
- 布尔开关：`skirt`（百褶裙）、`longCoat`（长风衣/实验服）、`glasses`（眼镜）、`shortSleeve`（短袖）、`sleeveless`（无袖）、`backpack`（双肩包）
