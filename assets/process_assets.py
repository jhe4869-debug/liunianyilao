#!/usr/bin/env python3
"""
碎影江湖 · 素材一键去白底与切图脚本
用法：
1. 将保存好的白底素材放入本 assets/ 目录下：
   - raw-mask.jpg        (水墨头像遮罩原图)
   - raw-calligraphy.jpg (碎于雾中/或碎此雾 竖排字素原图)
   - raw-icons.jpg       (2行3列 6枚水墨小图标原图)
2. 在终端运行：python3 process_assets.py
即可自动生成：
   - mask-ink.png
   - calligraphy-suiying.png
   - icon-plum.png, icon-bamboo.png, icon-sword.png,
     icon-maple.png, icon-seal.png, icon-moon.png
"""

from pathlib import Path
import sys

try:
    from PIL import Image
except ImportError:
    print("请先安装 Pillow：pip3 install pillow")
    sys.exit(1)

BASE = Path(__file__).resolve().parent


def white_to_alpha(img: Image.Image, threshold: int = 242, invert_alpha: bool = True) -> Image.Image:
    """将白底转为透明通道，保留柔和的水墨边缘羽化。"""
    rgba = img.convert("RGBA")
    pixels = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, _ = pixels[x, y]
            lum = int(0.299 * r + 0.587 * g + 0.114 * b)
            if lum >= threshold:
                pixels[x, y] = (r, g, b, 0)
            else:
                alpha = int((threshold - lum) / threshold * 255) if invert_alpha else 255
                alpha = max(0, min(255, int(alpha * 1.18)))
                pixels[x, y] = (r, g, b, alpha)
    return rgba


def process_mask():
    src = BASE / "raw-mask.jpg"
    if not src.exists():
        print("跳过遮罩：未找到 raw-mask.jpg")
        return
    img = Image.open(src).convert("L")
    w, h = img.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    src_px = img.load()
    out_px = out.load()
    for y in range(h):
        for x in range(w):
            # 越黑越不透明，白底完全透明
            val = 255 - src_px[x, y]
            if val < 12:
                val = 0
            out_px[x, y] = (0, 0, 0, val)
    out.save(BASE / "mask-ink.png")
    print("已生成：mask-ink.png")


def process_calligraphy():
    src = BASE / "raw-calligraphy.jpg"
    if not src.exists():
        print("跳过字素：未找到 raw-calligraphy.jpg")
        return
    out = white_to_alpha(Image.open(src), threshold=240)
    bbox = out.getbbox()
    if bbox:
        out = out.crop(bbox)
    out.save(BASE / "calligraphy-suiying.png")
    print("已生成：calligraphy-suiying.png")


def process_icons():
    src = BASE / "raw-icons.jpg"
    if not src.exists():
        print("跳过图标组：未找到 raw-icons.jpg")
        return
    img = Image.open(src)
    w, h = img.size
    names = [
        "icon-plum.png",
        "icon-bamboo.png",
        "icon-sword.png",
        "icon-maple.png",
        "icon-seal.png",
        "icon-moon.png",
    ]
    cw, ch = w // 3, h // 2
    for idx, name in enumerate(names):
        col = idx % 3
        row = idx // 3
        cell = img.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
        clean = white_to_alpha(cell, threshold=242)
        bbox = clean.getbbox()
        if bbox:
            clean = clean.crop(bbox)
        clean.save(BASE / name)
        print(f"已生成：{name}")


if __name__ == "__main__":
    process_mask()
    process_calligraphy()
    process_icons()
    print("素材处理完成。")
