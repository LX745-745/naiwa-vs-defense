# v0.4.3 用户音效

从 `D:/naiwa-vs/音效` 中的MP4提取第一个音轨，以AAC原码流封装为M4A（`-map 0:a:0 -vn -c:a copy -movflags +faststart`）；不剪辑、不重编码、不引入视频。原始文件保留。

| 原文件 | 游戏音频 | 触发事件 | 时长 |
| --- | --- | --- | --- |
| 点击阳光音效.mp4 | dist/assets/audio/custom-collect-v1.m4a | 点击收集阳光 | 1.517秒 |
| 奶狗冲刺音效.mp4 | dist/assets/audio/custom-dog-v1.m4a | 奶狗启动冲刺 | 1.705秒 |
| 奶瓜攻击音效.mp4 | dist/assets/audio/custom-smash-v1.m4a | 奶瓜砸落命中 | 1.791秒 |
| 胜利后音效.mp4 | dist/assets/audio/custom-win-v2.m4a | 通关胜利 | 2.30 秒 |

四段音效优先替换对应旧音效，同一次事件不叠加旧声。奶瓜准备动作不播放砸落音效，奶包爆炸仍使用原有声音。所有新音效使用既有音效音量及全局静音开关。背景音乐保持现状。

校验：四个输出均只有一个AAC音频流，没有视频流。

验证记录（2026-10-29）：语法检查通过、40项测试通过。浏览器四段新音效均成功解码为双声道AudioBuffer，分别触发collect/dog/smash/won事件时创建正常播放声部；播放中静音后音量归零，浏览器无error/warn。测试页面采用隔离存档，验证后已删除，不进入交付包。

原版胜利抽轨保留为 `custom-win-v1.m4a`。v0.9.15 从尾部静音裁出 v2，保留原表演和编码。
