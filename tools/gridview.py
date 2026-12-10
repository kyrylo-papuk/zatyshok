"""Render a sprite sheet with a labelled 32px grid so sprite rectangles can be read off by eye.

Usage: python tools/gridview.py <sheet.png> <out.png> [scale=2] [x0 y0 w h (in tiles)]
"""
import sys
from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
scale = int(sys.argv[3]) if len(sys.argv) > 3 else 2
im = Image.open(src).convert("RGBA")
T = 32
if len(sys.argv) > 7:
    x0, y0, w, h = (int(v) for v in sys.argv[4:8])
    im = im.crop((x0 * T, y0 * T, (x0 + w) * T, (y0 + h) * T))
else:
    x0 = y0 = 0
W, H = im.size
M = 18
canvas = Image.new("RGBA", (W * scale + M, H * scale + M), (60, 60, 70, 255))
bg = Image.new("RGBA", (W * scale, H * scale), (120, 120, 130, 255))
big = im.resize((W * scale, H * scale), Image.NEAREST)
bg.alpha_composite(big)
canvas.paste(bg, (M, M))
d = ImageDraw.Draw(canvas)
for cx in range(0, W // T + 1):
    X = M + cx * T * scale
    d.line([(X, M), (X, M + H * scale)], fill=(255, 255, 0, 110), width=1)
    if cx < W // T:
        d.text((X + 3, 3), str(cx + x0), fill=(255, 255, 255, 255))
for cy in range(0, H // T + 1):
    Y = M + cy * T * scale
    d.line([(M, Y), (M + W * scale, Y)], fill=(255, 255, 0, 110), width=1)
    if cy < H // T:
        d.text((2, Y + 3), str(cy + y0), fill=(255, 255, 255, 255))
canvas.convert("RGB").save(out)
print(out, canvas.size)
