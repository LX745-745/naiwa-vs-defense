# NOTICE · 素材来源与授权边界

本项目代码以 MIT 发布（见 `LICENSE`）。**代码许可不覆盖美术、音频素材的第三方权利**，以下说明来源与使用边界。

## 1. 与《植物大战僵尸》的关系

- 玩法结构（草坪塔防、阳光经济、卡牌冷却、行波次、护甲僵尸、奶狗式最后防线）参考 PopCap Games 2009 年 PC 版《植物大战僵尸》。
- 《Plants vs. Zombies》《植物大战僵尸》的名称、商标、原版角色形象、原版美术与音乐归 PopCap Games / Electronic Arts 及其关联方所有。
- **本仓库的 `dist/assets/classic/` 目录保留了原版 UI 框、草坪底图、僵尸身体部件与部分经典音效**，用于复现 2009 版的操作手感与界面结构。这部分文件**不是本项目原创，也未取得商业授权**，仅随本项目作非商业的玩法学习用途；来源与逐文件哈希见 [docs/classic-assets.json](docs/classic-assets.json)。
- 如果你要商用、二次发布或对外分发，请先按第 4 节替换 `dist/assets/classic/`，或直接删除该目录（删除后游戏会在启动时报「僵尸动画数据加载失败」，需要同时改写 `dist/js/scene.mjs` 的 `loadClassic`）。
- 与 PopCap / EA 无关联、无授权、无隶属关系，仅作非商业的玩法学习与二次创作。
- 若权利人认为本项目存在不当使用，请通过仓库 Issue 联系，我们会立即移除相关内容。

## 2. 项目内素材的来源

| 素材 | 位置 | 来源 |
| --- | --- | --- |
| 奶娃系列植物、僵尸、奶狗立绘 | `dist/assets/`（图集与透明 WebP） | 项目内图像生成，参考用户提供的角色设定稿；提示词见 `docs/asset-prompts.md`、`docs/assets.md` |
| 草坪、夜晚、水池、屋顶、迷雾场景 | `dist/assets/garden*.jpg`、`garden-*.jpg` | 项目内生成，场景结构参考原版关卡布局，画面为原创绘制 |
| 屋顶花盆、泳圈、撑杆等道具 | `dist/assets/stage-props-v1/` | 项目内生成并裁切为透明 WebP，提示词见 `docs/assets.md` |
| 背景音乐 | `dist/assets/audio/lawn-bgm-v1.ogg` | 项目内编排合成的 80 秒立体声循环，脚本 `scripts/compose-bgm.py` |
| 音效 | `dist/assets/audio/` | 项目自制采样与作者提供的定制音效，仅音轨，不含视频素材 |
| 角色技能动作图集 | `dist/assets/plant-actions-v*/` | 由项目内图集插值生成，脚本 `scripts/interpolate-plant-actions.py`、`scripts/outline-plant-sprites.py` |
| **原版 UI 框、草坪底图、僵尸部件、经典音效** | **`dist/assets/classic/`** | **PopCap / EA 原版资源，未获授权，仅作非商业学习用途；来源与 SHA256 见 `docs/classic-assets.json`** |

### 需要替换的原版文件（如对外分发）

`dist/assets/classic/` 整目录 + 代码里对它的引用：

- `dist/js/scene.mjs` 的 `loadClassic()`：菜单底图、9 宫格对话框、背景、豌豆、僵尸动画图集；
- `dist/js/audio.mjs` 里的 `CLASSIC_SFX` 映射：`chomp`、`plant`、`sun`、`winmusic` 等经典音效；
- `dist/style.css` 中的 `assets/classic/*.png` 背景图（按钮、对话框、铲子栏）。

替换成项目自绘的同名文件后，游戏逻辑无需改动。

## 3. 使用建议

- 学习、研究、个人试玩：欢迎，MIT 覆盖代码部分。
- 二次分发：请保留本 NOTICE 与 `LICENSE`，并自行确认所用素材的授权范围。
- 商业用途：本项目未授予任何商业使用权；如需商用，请替换全部美术与音频素材，并自行取得相应授权。

## 4. 第三方工具

- 开发过程使用 Node.js、Playwright（仅测试与截图，不是运行依赖）、Pillow / NumPy / OpenCV（素材处理脚本）。
- 运行游戏本身不需要任何第三方运行时依赖。
