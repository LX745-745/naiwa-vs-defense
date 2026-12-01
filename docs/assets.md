# 素材与形象依据

## v0.9.11 僵尸配件与屋顶花盆

泳圈、头带、撑杆和花盆由内置 ImageGen 生成，裁成四张透明 WebP，位于 `dist/assets/stage-props-v1/`。泳圈配绿色泳装，跳瓦僵尸穿红色运动上衣，使用动画骨架同步摆动头带、入水和撑杆。参考原版的水陆区分、撑杆角色及屋顶关卡。 [EA 原版说明](https://akamai.cdn.ea.com/eadownloads/u/f/manuals/GAME-PVZ/en_US_readme.html) · [PopCap 游戏页面](https://store.steampowered.com/app/3590/Plants_vs_Zombies/)

用于生成新道具的提示词

> One square 2x2 game sprite atlas, genuine transparent RGBA background, wide empty margins and one independent isolated prop per quadrant. Art style: hand-painted cozy cartoon tower defense game, subtly sculpted textures, crisp dark brown thin contour, upper-left daylight, muted palette with readable highlights. Front / side slightly overhead camera. Upper left: an original golden-orange inflatable DUCK swimming tube, viewed from 3/4 SIDE with the expressive simple duck head and terracotta beak on the LEFT, head rises above the ring on the left, entire horizontal ellipse-shaped inflatable waist ring, visibly transparent open center large enough for a cartoon zombie torso, cream small stripe printed around lower side. NO body inside ring. Upper right: original raspberry-red athletics headband with an ivory narrow diagonal stripe, wrapped as a short curved frontal arc resting horizontally, short loose ends on the right, no head or model, the band is a compact cartoon prop. Lower left: one long THIN spruce-colored flexible athletic vault pole, extends straight diagonally from lower left to upper right within the quadrant, lightly tapered and has a dark teal grip with two small ivory bands near middle, no other objects. Lower right: one empty orange-red terracotta flowerpot viewed slightly overhead, horizontal oval rim and warm dark soil visible up inside, wide rolled rim and tapered terracotta sides, original shallow leaf-shaped maker’s stamp on front, short stout round clay silhouette, game-ready garden planting container. No ground, no shadows outside assets, no scenery, no characters, no text, no watermarks, no gridlines. The distinct self-contained tiles are centered exactly at 25%,25%; 75%,25%; 25%,75%; 75%,75%. True alpha-zero background between props, no white matte, no glows.

v0.9.10 从已确认的 v2 植物动作图集计算中间帧，首尾对齐同一张待机立绘，再依战斗事件推进各自的动作时间轴。运行时使用 `dist/assets/plant-actions-v3/`。重建命令为 `python scripts/interpolate-plant-actions.py`，需要 Pillow、NumPy 和 OpenCV。源动作依然可查看 [逐株动作设计与生成提示词](v0.9.8-plant-actions.md)。

v0.9.9 的植物细描边由 `python scripts/outline-plant-sprites.py` 从 v1 透明图生成。脚本从外缘清理奶瓜的粗黑边，并处理瓜蒂与瓜身的连接，再给十八种植物的卡面、待机图和九帧技能动作统一加细边。当前使用 `dist/assets/sprites-v2/` 和 `dist/assets/plant-actions-v2/`。脚本需 Pillow 与 NumPy。

v0.9.5 从已确认的 PNG 图集和单图裁取并转码，战斗与卡面使用 `dist/assets/sprites-v1/` 的透明 WebP，原图保留供后续再编码。由 `python scripts/optimize-sprites.py` 重新生成，需要支持 WebP 的 Pillow。选关缩略图由 v0.9.4 的实际战场预览生成，保存在 `dist/assets/map-preview-v1/`。详情见 [首屏优化记录](v0.9.5-playtest-fixes.md)。

v0.9.3 四张原创地图素材使用内置 ImageGen 制作，分别为 `garden-moonlit-v1.jpg`、`garden-poolside-v1.jpg`、`garden-rooftop-v1.jpg` 和 `pool-water-v1.jpg`，均位于 `dist/assets`。出处、提示词和场景接入记录见 [v0.9.3 地图美术记录](v0.9.3-map-art.md)。

奶狗确认基准：`D:/naiwa-vs/output/imagegen/naigou-source-faithful-v1.png`，用户明确回复“这个形象可以”。游戏复制该PNG为 `dist/assets/naigou.png`，不重新生成或替换其脸和身体。渲染时只进行缩放、水平翻转、轻微整体运动。

植物来源：用户提供的 `D:/naiwa-vs/植物形象/` 下各原图；通过内置 imagegen 生成 `dist/assets/plants.png` 透明图集。每个角色保留各自原始材质与表情特征。图集读入时按实际布局裁取，文件原件保留。

`dist/assets/zombies.png`：内置 imagegen 生成的普通/路障/铁桶三类僵尸、走路两帧及啃咬一帧透明图集，参考经典一代的类型、衣着与动作；不是从原版游戏包提取的精灵。

`dist/assets/garden.png`：内置 imagegen 生成的空白草坪背景，游戏角色、弹道、阳光和HUD均为实时叠加，不是烘焙在截图中的假交互。

所有生成提示词见 `asset-prompts.md`。背景与图集已复制到本项目，不依赖生成工具默认目录；用户参考图及之前的样稿均保留。

音频：使用 Web Audio 在代码中合成，不使用原版背景音乐或外部录音。


## v0.4 场景与原版素材

v0.4 的实时渲染已改用 `dist/assets/classic/` 原版素材。此前生成的 garden.png 与 zombies.png 作为历史素材保留，当前运行时不再加载。五种定制植物图集与已确认奶狗原文件继续使用。原版僵尸使用部件和动画帧数据组合绘制；PNG原件不改，RGB/灰度透明蒙版在浏览器内合成。来源、版权归属和SHA256记录在 classic-assets.json。原版音效用于对应事件，背景音乐仍为合成占位。


## v0.4.2 奶豆阳光

用户确认样稿：`D:/naiwa-vs/output/imagegen/奶豆阳光-v1.png`（2026-10-29）。内置 image_gen 参考用户的 `植物形象/奶豆-阳光/e9da1370086b9599615cec15ab89e500.jpg` 和原版阳光轮廓生成。

原样复制为 `dist/assets/sun-naidou-v1.png`，1254×1254 RGBA；不裁剪、不重画、不改变颜色。SHA256：`5c61584d06ecfbade297419756e97173f0b61ef9ceded6382ee69673d2d552f1`。

天降与奶葵产出的阳光共享该贴图，显示尺寸保持56×56原生像素；顶部阳光资源栏与加载图标同步替换。掉落、产出、过期闪烁、点击判定、收集后的+25反馈和资源值维持原逻辑。旧Sun.gif保留为来源参考，运行时不再加载。

本轮验证：语法检查通过，37项回归测试通过；正式入口实际种植奶葵，天降阳光及奶葵产出均显示新贴图，两次点击收集使资源350→375→400，浏览器无error/warn。实机截图位于工程外 `output/v0.4.2-naidou-sun.jpg`。

## v0.7.2 奶葵

用户于 2026-11-13 确认 `output/imagegen/奶葵更新-v1/奶葵-候选-v1.png` 并授权替换。参考《奶蛙资料（大全）》图谱 046 闲立微笑和 005 单手摸腹，通过内置 ImageGen 生成，另做透明底清理。原图及提示词保存在该目录。

确认 PNG 原样复制为 `dist/assets/sunflower-naikui-v2.png`，1254×1254 RGBA。SHA256 为 `356513e6aaf429800666f0dc1208e15329a6fc26d5f32fb61041a8e3163b06ff`。运行时使用独立图，自动裁透明空白并等比缩放，所有奶葵展示入口统一读取。原 plants.png 图集继续提供其余旧植物。

验证完成语法检查、57 项回归测试及浏览器实际种植，控制台无警告或错误。截图位于 `output/v0.7.2-naikui.png`。

## v0.9.0 后期植物

依据《奶蛙资料（大全）》和游戏内奶刺的造型，保留发呆的眼神、不对称比例和磨砂塑料感。通过内置 ImageGen 生成 `dist/assets/expansion-plants.png`，1774×887 RGBA。图集第一行从左到右为月酪灯、奶豆接力、奶帆投手、奶瓢投罐，第二行为奶罐转轮、奶星火台、双莓奶泡、凝露奶盏。卡面、图鉴和棋盘共用图集。

四张新战场由 Canvas 绘制。水面与岛礁、屋顶瓦脊、迷雾边界都读取战斗所使用的地形数据。

## v0.9.1 后期植物重绘

以《奶蛙资料（大全）》第 4、16、18 页和图谱 046 的站姿为形体参考，并比对奶蛋、奶豆射手的原图以及游戏里的奶冻和奶噬。奶蛋用绿环黑瞳和薄嘴唇保留脸部识别，奶豆射手用头身连成一体的轮廓、奶白腹部、带深色指趾的蹲姿保留身体识别。新一批角色同时保留这两组特征，按技能调整姿态、叶片和道具。

内置 ImageGen 生成两张 1254×1254 RGBA 图集。每张按 2×2 读取，卡面、图鉴、奖励和战场使用同一资源。

| 图集 | 左上 | 右上 | 左下 | 右下 |
| --- | --- | --- | --- | --- |
| `dist/assets/expansion-plants-naiwa-a-v2.png` | 月酪灯 | 奶豆接力 | 奶帆投手 | 奶瓢投罐 |
| `dist/assets/expansion-plants-naiwa-b-v2.png` | 奶罐转轮 | 奶星火台 | 双莓奶泡 | 凝露奶盏 |

实际生成提示词与游戏内对照截图保存在工程根目录的 `output/plant-art-v0.9.1/`。

## v0.9.7 爆炸图集

`dist/assets/bursts-v1.webp` 由内置 ImageGen 生成，裁切成 512 × 512 透明 WebP。四格从左上顺时针分别是火光、烟团、莓果泡沫、落地扬尘。四格的底部基准一致，运行时按战斗事件播放。战斗卡槽和阳光的简洁呈现参考原版 PC 游戏。 [PopCap 的 Steam 页面](https://store.steampowered.com/app/3590/Plants_vs_Zombies/)

最终采用的生成提示词

> Use case: stylized-concept. Transparent raster game VFX sprite sheet, one single square 2x2 atlas containing four entirely isolated compact sprites with very clean alpha, as for Unity. The background must be empty transparent alpha-zero pixels everywhere between and around sprites, including at least 16% of each cell as transparent padding; no ambient colored haze, no colored glow outside the silhouette, no ground plane, no shadows on a ground, no backdrop, no paper, no frame, no letters. Four square cells centered at 25%/25%, 75%/25%, 25%/75%, 75%/75%: upper left a squat hot butter-yellow and burnt-orange radial cartoon blast with dark little soil fragments and three orange sparks; upper right a pleasantly soft stylized charcoal-taupe smoke puff with sculpted bulbous forms and small attenuated wisps ending in transparency; lower left a short wide horizontal sandy beige dust splash with chunks and upward side sprays on both sides, base near the bottom, almost no height in the center; lower right a raspberry and pearl-white burst with isolated translucent pearls and coral lilac droplets. Handmade textured clay style with fixed, crisp outer shape and softly shaded interior. Four separate visual effects, keep cells small enough to ensure a very wide blank gap between adjacent effects; actual empty transparency distinguishes each silhouette. True transparent background, no flat neutral canvas.
