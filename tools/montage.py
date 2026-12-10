"""Montage of several sprite sheets, each with a labelled 32px grid, for reading sprite rectangles.

Usage: python tools/montage.py <out.png> <scale> <sheet.png[:x0,y0,w,h in tiles]> [...]
"""
import os
import sys
from PIL import Image, ImageDraw

out_path, sc = sys.argv[1], int(sys.argv[2])
T = 32
tiles = []
for spec in sys.argv[3:]:
    crop = None
    path = spec
    if ".png:" in spec:
        path, c = spec.rsplit(":", 1)
        crop = [int(v) for v in c.split(",")]
    im = Image.open(path).convert("RGBA")
    x0 = y0 = 0
    if crop:
        x0, y0, w, h = crop
        im = im.crop((x0 * T, y0 * T, (x0 + w) * T, (y0 + h) * T))
    W, H = im.size
    c = Image.new("RGBA", (W * sc + 18, H * sc + 30), (60, 60, 70, 255))
    bg = Image.new("RGBA", (W * sc, H * sc), (120, 120, 130, 255))
    bg.alpha_composite(im.resize((W * sc, H * sc), Image.NEAREST))
    c.paste(bg, (18, 30))
    d = ImageDraw.Draw(c)
    d.text((2, 2), f"{os.path.basename(path)} {W}x{H}", fill=(255, 255, 120, 255))
    for cx in range(W // T + 1):
        X = 18 + cx * T * sc
        d.line([(X, 30), (X, 30 + H * sc)], fill=(255, 255, 0, 110))
        if cx < W // T:
            d.text((X + 3, 16), str(cx + x0), fill=(255, 255, 255, 255))
    for cy in range(H // T + 1):
        Y = 30 + cy * T * sc
        d.line([(18, Y), (18 + W * sc, Y)], fill=(255, 255, 0, 110))
        if cy < H // T:
            d.text((2, Y + 3), str(cy + y0), fill=(255, 255, 255, 255))
    tiles.append(c)
maxw = 1900
x = y = rowh = 0
pos = []
for c in tiles:
    if x + c.width > maxw:
        x = 0
        y += rowh + 8
        rowh = 0
    pos.append((x, y))
    x += c.width + 8
    rowh = max(rowh, c.height)
out = Image.new("RGB", (maxw, y + rowh), (30, 30, 36))
for c, (px, py) in zip(tiles, pos):
    out.paste(c.convert("RGB"), (px, py))
out.save(out_path)
print(out_path, out.size)
