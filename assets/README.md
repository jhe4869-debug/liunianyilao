# 素材放置与命名指南 (`assets/`)

将你保存好的画卷素材放入本文件夹，并按以下文件名重命名即可生效（无需外部图床，推送到 GitHub 后随插件本地直读）：

## 1. 三套画卷顶图与底图（直接放入即可）
| 皮肤 | 顶图文件名 (16:9) | 底图文件名 (4:1) |
| :--- | :--- | :--- |
| **墨刃残梅（夜）** | `scroll-night-top.jpg` | `scroll-night-bottom.jpg` |
| **素宣刃影（白）** | `scroll-ivory-top.jpg` | `scroll-ivory-bottom.jpg` |
| **青玉烟雨（青）** | `scroll-jade-top.jpg` | `scroll-jade-bottom.jpg` |

## 2. 透明遮罩、字素与 6 枚顶栏小图标（一键脚本自动处理）
将原图按下面名字放进本目录，然后运行 `python3 process_assets.py`：
- `raw-mask.jpg` → 自动生成 `mask-ink.png`（水墨头像融图遮罩）
- `raw-calligraphy.jpg` → 自动生成 `calligraphy-suiying.png`（竖排字素「碎于雾中 / 或碎此雾」）
- `raw-icons.jpg` → 自动裁切并去白底生成 `icon-plum.png`、`icon-bamboo.png`、`icon-sword.png`、`icon-maple.png`、`icon-seal.png`、`icon-moon.png`
