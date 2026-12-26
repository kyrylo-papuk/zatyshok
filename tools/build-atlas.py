"""Cuts the sprites the game uses out of the source sheets in art-src/ and packs them.

Usage: python tools/build-atlas.py [preview.png]

Writes
  public/assets/atlas.png   side-view furniture, lamps, plants (pH64 pack), 3 screen units per art pixel
  public/assets/lpc.png     books, paintings, laptop, cat (Liberated Pixel Cup), 2 screen units per art pixel
  public/assets/views/*.png what is seen through the window, one set of pictures per view (see VIEWS)
  src/game/atlas.json       name -> { s: sheet (0 atlas, 1 lpc), x, y, w, h, k: units per pixel, ...facts }
  src/game/views.json       view id -> which of its pictures exist

Facts worked out here so that the game does not have to look at pixels:
  wood / fabric / pot   the sprite has colours of that palette ramp, so it can be recoloured
  glow [x, y]           centre of the lampshade (cream pixels)
  top [x0, x1]          how far the flat top reaches, for things that stand on it
  sym                   the sprite is its own mirror image

The pH64 sheets have no grid: sprites are found as connected groups of pixels and numbered in reading
order (top to bottom, left to right). The numbers below are those indices.
"""
import json
import os
import sys
from PIL import Image, ImageDraw

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SRC = os.path.join(ROOT, "art-src")
L = os.path.join(SRC, "lpc")
K = os.path.join(L, "objectkit", "Objects")
T = 32

# ------------------------------------------------------------------ pH64 palette
OUTLINE = (0x32, 0x2B, 0x28)
OUTLINE_NEW = (0x2B, 0x22, 0x33)  # a soft plum instead of brown-black: sits better on pastel walls
WOOD = [(0x4C, 0x3D, 0x2E), (0x72, 0x4B, 0x2C), (0x85, 0x5F, 0x39), (0xB4, 0x75, 0x38), (0x45, 0x2A, 0x1B)]
FABRIC = [(0x46, 0x54, 0x56), (0x64, 0x87, 0x8C), (0x8A, 0xC4, 0xC3)]
POT = [(0x67, 0x39, 0x31), (0xB0, 0x5B, 0x2C), (0xE8, 0x8A, 0x36)]
SHADE = [(0xF6, 0xD8, 0x96), (0xFC, 0xF7, 0xBE)]

# ------------------------------------------------------------------ what to cut from the pH64 sheets
F, E, P, D = "furniture", "electronics", "plants", "doors_and_windows"
PH = {
    # beds
    "bed_single": (F, 1), "bed_day": (F, 22), "bed_double": (F, 17), "bed_big": (F, 39), "bed_poster": (F, 0),
    # desks and tables
    "desk_drawers": (F, 68), "desk_simple": (F, 69), "desk_small": (F, 27), "table_long": (F, 86), "table_dining": (F, 49),
    "table_round": (F, 60), "table_bistro": (F, 48), "table_coffee": (F, 51), "table_console": (F, 25), "table_fold": (F, 23),
    "table_low": (F, 29), "vanity": (F, 24),
    # seats
    "chair_office": (F, 57), "chair_office_b": (F, 53), "chair_office_front": (F, 61), "chair_boss": (F, 52),
    "chair_wood_side": (F, 76), "chair_soft_side": (F, 71), "chair_wood_front": (F, 78), "chair_soft_front": (F, 75),
    "chair_spindle": (F, 80), "stool": (F, 66), "pouf": (F, 37), "ottoman": (F, 28), "bench": (F, 40),
    "armchair_modern": (F, 32), "armchair_club": (F, 43), "armchair_tufted": (F, 42), "chair_egg": (F, 30),
    "chair_scoop": (F, 33), "chair_rocking": (F, 70), "sofa_three": (F, 35), "sofa_two": (F, 45), "sofa_love": (F, 46),
    "sofa_camel": (F, 41), "chaise": (F, 38), "beanbag": (F, 36),
    # storage
    "wardrobe": (F, 7), "hutch": (F, 8), "cabinet": (F, 6), "bookcase_open": (F, 16), "shelf_narrow": (F, 18),
    "cubby": (F, 15), "chest": (F, 12), "chest_tall": (F, 14), "chest_small": (F, 13), "nightstand": (F, 3),
    "nightstand_b": (F, 26), "cabinet_low": (F, 2), "sideboard": (F, 4), "drawers_low": (F, 5), "tv_stand": (F, 50),
    "vanity_mirror": (F, 19), "filing": (F, 9),
    # lights
    "lamp_floor_a": (E, 31), "lamp_floor_b": (E, 30), "lamp_floor_c": (E, 32), "lamp_floor_d": (E, 36), "lamp_floor_e": (E, 39),
    "lamp_arc": (E, 41), "lamp_torch": (E, 34),
    "lamp_table_a": (E, 61), "lamp_table_b": (E, 64), "lamp_table_c": (E, 53), "lamp_table_d": (E, 62), "lamp_table_e": (E, 58),
    "lamp_table_f": (E, 59), "lamp_small": (E, 60),
    "lamp_desk_a": (E, 76), "lamp_desk_b": (E, 75), "lamp_desk_c": (E, 77),
    "pendant_wide": (E, 0), "pendant_cone": (E, 12), "pendant_dome": (E, 3), "pendant_tri": (E, 13), "pendant_globe": (E, 15),
    "pendant_bulb": (E, 7), "pendant_bulb_long": (E, 6), "pendant_lantern": (E, 1), "chandelier": (E, 5),
    "lamp_track": (E, 28), "lamp_sconce": (E, 29), "lamp_lantern": (E, 45),
    # tech and small things
    "monitor": (E, 35), "monitor_big": (E, 46), "pc_tower": (E, 42), "tv": (E, 25), "tv_retro": (E, 18), "radio": (E, 43),
    "speaker": (E, 52), "speaker_tall": (E, 47), "fan_desk": (E, 71), "alarm": (E, 68), "alarm_b": (E, 94), "phone": (E, 99),
    "arcade": (E, 50), "clock_round": (E, 84), "clock_square": (E, 67), "clock_cuckoo": (E, 82), "clock_mantel": (E, 93),
    "projector": (E, 56),
    # plants: on the floor
    "plant_fern": (P, 96), "plant_snake": (P, 110), "plant_spiky": (P, 114), "plant_grass": (P, 132), "plant_bush": (P, 99),
    "plant_palm": (P, 100), "plant_sprout": (P, 126), "plant_wide": (P, 75), "plant_tall": (P, 131),
    "cactus_tall": (P, 104), "cactus_arm": (P, 106), "cactus_round": (P, 129),
    # plants: small
    "plant_small_a": (P, 120), "plant_small_b": (P, 142), "plant_small_c": (P, 138), "plant_small_d": (P, 139),
    "plant_small_e": (P, 136), "cactus_small": (P, 141), "cactus_small_b": (P, 140), "cactus_pot": (P, 135),
    "flower_white": (P, 108), "flower_roses": (P, 84), "flower_red": (P, 85), "flower_blue": (P, 105), "flower_peony": (P, 36),
    "flower_mix": (P, 55), "flower_yellow": (P, 58), "flower_pot_a": (P, 89), "flower_pot_b": (P, 73), "flower_pot_c": (P, 101),
    "flower_pot_d": (P, 113), "flower_box": (P, 130), "flower_tulips": (P, 122), "flower_violets": (P, 112),
    # plants: hanging
    "plant_hang_a": (P, 119), "plant_hang_b": (P, 4), "plant_hang_c": (P, 5),
    # doors
    "door_glass": (D, 10), "door_panel": (D, 8), "door_windows": (D, 5),
    # kitchen and café
    "counter": (F, 58), "stool_bar": (F, 65), "stool_thin": (F, 67), "fridge": (E, 102), "stove": (E, 112),
    "coffee_machine": (E, 70), "coffee_maker": (E, 73), "mixer": (E, 88), "blender": (E, 85),
    "microwave": (E, 106), "toaster": (E, 108),
    # hobbies
    "sewing": (E, 95), "camera": (E, 48), "mic": (E, 37), "bike": (E, 111), "treadmill": (E, 109),
    "printer": (E, 23), "fan_ceiling": (E, 86),
    # a gamer's corner
    "monitor_small": (E, 20), "monitor_mid": (E, 16), "monitor_wide": (E, 14), "tv_wall": (E, 24), "tv_old": (E, 26),
    "router": (E, 17), "pc_mini": (E, 33), "fan_box": (E, 69), "chair_round": (F, 56),
}

# ------------------------------------------------------------------ LPC extras (regions in 32px tiles)
LPC_SHEETS = {
    "cabinets": K + "/Storage/Cabinets.png",
    "decor": K + "/Furniture/Decorative Furniture.png",
    "planters": K + "/Decoration/Planters.png",
    "paintings": K + "/Decoration/Paintings.png",
    "laptop": L + "/office/Laptop.png",
    "cup": L + "/office/Coffee Cup.png",
    "cat": L + "/cats/cat.png",
}


def R(sheet, tx, ty, tw, th, **opt):
    return dict(sheet=sheet, box=(int(tx * T), int(ty * T), int(tw * T), int(th * T)), **opt)


LPC = {}
LPC["books_tall_a"] = R("cabinets", 2, 3, 1, 3)
LPC["books_tall_b"] = R("cabinets", 3, 3, 1, 3)
LPC["books_low_a"] = R("cabinets", 5, 4, 1, 2)
LPC["books_low_b"] = R("cabinets", 6, 4, 1, 2)
LPC["clock_grand"] = R("decor", 0, 2, 1, 3)
LPC["plant_tree"] = R("planters", 2, 0, 1, 3)
LPC["plant_box"] = R("planters", 0, 1, 1, 2)
for n, c in dict(dark=0, silver=2).items():
    for row, d in enumerate(("S", "E", "W", "N")):  # direction the screen faces
        LPC[f"laptop_{n}_{d}_off"] = R("laptop", c, row, 1, 1)
        LPC[f"laptop_{n}_{d}_on"] = R("laptop", c + 1, row, 1, 1)
LPC["cup"] = R("cup", 0, 0, 1, 1)
for n, (x, y, w, h) in dict(
    waterfall=(3, 0, 2, 1), flowers=(5, 0, 1, 2), sea=(6, 0, 2, 1), blossom=(3, 1, 2, 1), still=(6, 1, 2, 1),
    barn=(3, 2, 3, 1), mountains=(3, 3, 3, 1), orange=(4, 4, 2, 1), ice=(4, 5, 2, 1), starry=(6, 4, 1, 2),
    beach=(7, 4, 1, 1), daisies=(7, 5, 1, 1),
).items():
    LPC["paint_" + n] = R("paintings", x, y, w, h)
for i, (x, y) in enumerate(((6, 2), (7, 2), (6, 3), (7, 3))):
    LPC[f"photo_{i + 1}"] = R("paintings", x, y, 1, 1)
LPC["cat_sheet"] = R("cat", 0, 0, 16, 5, raw=True)

# Four more coats, painted over the white cat: its three fur tones (light, mid, dark) are swapped; the
# outline, eyes and pink ears stay. They go below the sheet's own four, in the same order of columns.
WHITE_FUR = ((0xEF, 0xE9, 0xE7), (0xB7, 0xB3, 0xB2), (0x82, 0x7C, 0x7C))
CAT_COATS = {
    "grey": ((170, 170, 178), (130, 130, 140), (94, 93, 104)),
    "cream": ((246, 226, 190), (222, 190, 140), (178, 142, 98)),
    "smoky": ((164, 180, 204), (124, 140, 170), (90, 102, 134)),
    "lilac": ((214, 192, 236), (172, 148, 206), (130, 108, 170)),
}


PLANE_BG = (49, 162, 242)


def plane_sheet():
    """The little planes of the kind surprises: "Airplane Variations" by zwonky (CC0), 4 colours (rows) x 6
    planes of 16 x 16 at x = 0, 17, 34, 51, 67, 84, nose to the left, on a blue ground that is cut away."""
    im = Image.open(os.path.join(SRC, "plane", "airplanes_2.png")).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][:3] == PLANE_BG:
                px[x, y] = (0, 0, 0, 0)
    return im


def cat_coats(sheet):
    white = sheet.crop((0, 0, 128, sheet.height))
    out = Image.new("RGBA", (sheet.width, sheet.height * 2), (0, 0, 0, 0))
    out.paste(sheet, (0, 0))
    for i, tones in enumerate(CAT_COATS.values()):
        swap = dict(zip(WHITE_FUR, tones))
        im = white.copy()
        px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b, a = px[x, y]
                if a and (r, g, b) in swap:
                    px[x, y] = (*swap[(r, g, b)], a)
        out.paste(im, (i * 128, sheet.height))
    return out


# ------------------------------------------------------------------ pH64: find the sprites
_sheets = {}


def ph_sheet(name):
    if name in _sheets:
        return _sheets[name]
    im = Image.open(os.path.join(SRC, "ph64", f"pH64_{name}_OGA_alpha.png")).convert("RGBA")
    W, H = im.size
    a = im.getchannel("A").load()
    lab = [[0] * W for _ in range(H)]
    boxes = []
    for y0 in range(H):
        for x0 in range(W):
            if a[x0, y0] <= 8 or lab[y0][x0]:
                continue
            n = len(boxes) + 1
            st = [(x0, y0)]
            lab[y0][x0] = n
            b = [x0, y0, x0, y0, 0]
            while st:
                x, y = st.pop()
                b[4] += 1
                b[0], b[1], b[2], b[3] = min(b[0], x), min(b[1], y), max(b[2], x), max(b[3], y)
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        xx, yy = x + dx, y + dy
                        if 0 <= xx < W and 0 <= yy < H and a[xx, yy] > 8 and not lab[yy][xx]:
                            lab[yy][xx] = n
                            st.append((xx, yy))
            boxes.append(b + [n])
    boxes = [b for b in boxes if b[4] >= 6]
    boxes.sort(key=lambda b: b[1] * 1000 + b[0])
    _sheets[name] = (im, lab, boxes)
    return _sheets[name]


def ph_cut(name, idx):
    im, lab, boxes = ph_sheet(name)
    x0, y0, x1, y1, _, n = boxes[idx]
    out = Image.new("RGBA", (x1 - x0 + 1, y1 - y0 + 1), (0, 0, 0, 0))
    src, dst = im.load(), out.load()
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if lab[y][x] == n:
                r, g, b, a = src[x, y]
                dst[x - x0, y - y0] = (r, g, b, 255)
    return out


def facts(im):
    px = im.load()
    W, H = im.size
    has = dict(wood=False, fabric=False, pot=False)
    shade = []
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if not a:
                continue
            c = (r, g, b)
            if c in WOOD:
                has["wood"] = True
            elif c in FABRIC:
                has["fabric"] = True
            elif c in POT:
                has["pot"] = True
            elif c in SHADE:
                shade.append((x, y))
            if c == OUTLINE:
                px[x, y] = OUTLINE_NEW + (255,)
    out = {k: 1 for k, v in has.items() if v}
    if len(shade) >= 6:
        xs = [p[0] for p in shade]
        ys = [p[1] for p in shade]
        out["glow"] = [round((min(xs) + max(xs) + 1) / 2, 1), round((min(ys) + max(ys) + 1) / 2, 1)]
    # flat top: opaque extent of the two highest rows
    xs = [x for y in range(min(2, H)) for x in range(W) if px[x, y][3]]
    out["top"] = [min(xs), max(xs) + 1]
    # mirror image
    same = total = 0
    for y in range(H):
        for x in range(W):
            if px[x, y][3] or px[W - 1 - x, y][3]:
                total += 1
                same += px[x, y] == px[W - 1 - x, y]
    if total and same / total > 0.985:
        out["sym"] = 1
    return out


def lpc_cut(spec, cache):
    sheet = spec["sheet"]
    if sheet not in cache:
        cache[sheet] = Image.open(LPC_SHEETS[sheet]).convert("RGBA")
    x, y, w, h = spec["box"]
    im = cache[sheet].crop((x, y, x + w, y + h))
    if spec.get("raw"):
        return im
    bbox = im.getchannel("A").getbbox()
    if not bbox:
        raise SystemExit(f"empty region on {sheet}: {spec['box']}")
    return im.crop(bbox)


def pack(cuts, width):
    """Shelf packing, tallest first. Returns (image, {name: (x, y)})."""
    order = sorted(cuts, key=lambda n: (-cuts[n].height, n))
    x = y = rowh = 0
    pos = {}
    for n in order:
        im = cuts[n]
        if x + im.width + 1 > width:
            x = 0
            y += rowh + 1
            rowh = 0
        pos[n] = (x, y)
        x += im.width + 1
        rowh = max(rowh, im.height)
    atlas = Image.new("RGBA", (width, y + rowh), (0, 0, 0, 0))
    for n, im in cuts.items():
        atlas.paste(im, pos[n])
    return atlas, pos


# ------------------------------------------------------------------ made here: things the pack lacks
# A few small things for a gamer's, a young scientist's and a musician's room, drawn in the pack's colours
# (letters -> colours below), and some put together from the pack's own sprites.
INK = {
    ".": None, "o": OUTLINE,
    "d": (0x47, 0x42, 0x4F), "g": (0x8C, 0x88, 0x92), "l": (0xC8, 0xC5, 0xCC), "w": (0xF1, 0xEE, 0xE9),
    "a": WOOD[0], "b": WOOD[1], "c": WOOD[2], "e": WOOD[3],
    "k": FABRIC[0], "t": FABRIC[1], "T": FABRIC[2],
    "G": (0xCF, 0xEA, 0xF0), "n": (0x6F, 0xC2, 0x7A), "N": (0x3F, 0x8A, 0x54), "p": (0xE8, 0x79, 0x9B),
    "u": (0x6A, 0xA9, 0xE0), "U": (0x3E, 0x7A, 0xBD), "y": (0xF2, 0xC9, 0x4C), "r": (0xC8, 0x45, 0x3C),
    "s": (0xF6, 0xD8, 0x96),
}
DRAWN = {
    "flask_cone": [
        "..ooooo..",
        "...oGo...",
        "...oGo...",
        "...oGo...",
        "..oGGGo..",
        "..oGGGo..",
        ".oGnnnGo.",
        ".onnnnno.",
        "onnNnnnno",
        "onnnnnNno",
        ".ooooooo.",
    ],
    "flask_round": [
        "..ooooo..",
        "...oGo...",
        "...oGo...",
        "...oGo...",
        "..ooGoo..",
        ".oGGGGGo.",
        "oGGGGGGGo",
        "opppppppo",
        "oppwppppo",
        ".opppppo.",
        "..ooooo..",
    ],
    "tubes": [
        "..ooo.ooo.ooo..",
        "..oGo.oGo.oGo..",
        "..oGo.oGo.oGo..",
        "ooooooooooooooo",
        "oeeeeeeeeeeeeeo",
        "ooooooooooooooo",
        "o.ouo.oyo.ono.o",
        "o.ouo.oyo.ono.o",
        "o.ooo.ooo.ooo.o",
        "ooooooooooooooo",
        "obbbbbbbbbbbbbo",
        "ooooooooooooooo",
    ],
    "microscope": [
        ".....oooo...",
        ".....ollo...",
        ".....oooo...",
        "..oooogdo...",
        ".oddddgdo...",
        ".odoooodo...",
        ".odo.ogdo...",
        ".odo.oooo...",
        ".odo..olo...",
        ".odo..ooo...",
        ".odo........",
        ".odo.ooooooo",
        ".odo.ollllgo",
        ".odo.ooooooo",
        ".odo...oo...",
        "oooooooooooo",
        "odddddddddgo",
        "oooooooooooo",
    ],
    "globe": [
        "...ooooo...",
        "..ouuuuuo..",
        ".ounnuuuuo.",
        "ounnnuuuuuo",
        "ouunnuunnuo",
        "ouuuuunnnuo",
        ".oUuuunnuo.",
        "..oUUuuuo..",
        "...ooooo...",
        ".....o.....",
        "....obo....",
        "..ooobooo..",
        "..oebbbeo..",
        "..ooooooo..",
    ],
    "guitar": [
        "....ooo....",
        "....obo....",
        "....obo....",
        "....ooo....",
        "....oao....",
        "....oao....",
        "....oao....",
        "....oao....",
        "....oao....",
        "....oao....",
        "....oao....",
        "....oao....",
        "...ooaoo...",
        "..oeeaeeo..",
        ".oeeeaeeeo.",
        ".oeeoooeeo.",
        ".oeeoaoeeo.",
        ".oeeoooeeo.",
        "..oeeeeeo..",
        ".oeeeeeeeo.",
        "oeeeeeeeeeo",
        "oeeeobboeeo",
        "oeeeeeeeeeo",
        "oceeeeeeeco",
        ".occeeecco.",
        "..ooooooo..",
    ],
    "headphones": [
        "..ooooo..",
        ".oodddoo.",
        "ood...doo",
        "od.....do",
        "od.....do",
        "ooo...ooo",
        "oTo...oTo",
        "oto...oto",
        "ooo...ooo",
    ],
    "gamepad": [
        ".ooo.....ooo.",
        "odddooooodddo",
        "odlddddddrddo",
        "olllddddudydo",
        "odlddooodnddo",
        "odddo...odddo",
        ".ooo.....ooo.",
    ],
}


def art(rows):
    """A sprite from rows of letters (see INK)."""
    im = Image.new("RGBA", (len(rows[0]), len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        if len(row) != len(rows[0]):
            raise SystemExit("uneven rows in a drawn sprite: " + row)
        for x, ch in enumerate(row):
            if INK[ch]:
                im.putpixel((x, y), INK[ch] + (255,))
    return im


def widen(im, at, by):
    """The sprite with column `at` repeated `by` more times (a longer table top)."""
    out = Image.new("RGBA", (im.width + by, im.height), (0, 0, 0, 0))
    out.paste(im.crop((0, 0, at, im.height)), (0, 0))
    col = im.crop((at, 0, at + 1, im.height))
    for i in range(by):
        out.paste(col, (at + i, 0))
    out.paste(im.crop((at, 0, im.width, im.height)), (at + by, 0))
    return out


def keyboard():
    """A synthesizer on a crossed stand."""
    w = 30
    im = art(["o" * w, "o" + "d" * (w - 2) + "o", "o" + "wwo" * 9 + "wo", "o" + "wwo" * 9 + "wo", "o" * w] + ["." * w] * 15)
    for r in range(15):
        d = round(r * 17 / 14)
        for x in (6 + d, 7 + d, 23 - d, 22 - d):
            im.putpixel((x, 5 + r), OUTLINE + (255,))
    for x in list(range(3, 10)) + list(range(20, 27)):
        im.putpixel((x, 19), OUTLINE + (255,))
    return im


def pc_gamer(tower, lit):
    """The pack's PC tower with a dark case and a glass side: three fans, glowing when it is on."""
    im = tower.copy()
    px = im.load()
    ink = OUTLINE_NEW + (255,)
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a and px[x, y] != ink:
                px[x, y] = (int(r * 0.3) + 14, int(g * 0.28) + 10, int(b * 0.32) + 20, 255)
    glass = (0x1C, 0x18, 0x26, 255)
    fans = [(0x5E, 0xE6, 0xFF), (0xFF, 0x5E, 0xC8), (0x7D, 0xFF, 0x8A)] if lit else [(0x3B, 0x36, 0x44)] * 3
    for y in range(3, im.height - 3):
        for x in range(2, im.width - 2):
            px[x, y] = glass
    for i, c in enumerate(fans):
        y = 4 + i * 5
        for x, yy in [(3, y), (4, y), (5, y), (2, y + 1), (6, y + 1), (2, y + 2), (6, y + 2), (3, y + 3), (4, y + 3), (5, y + 3)]:
            if 2 <= x < im.width - 2 and yy < im.height - 2:
                px[x, yy] = c + (255,)
    return im


def lab_cabinet(case):
    """The pack's open bookcase with glassware and a little plant on its shelves."""
    im = case.copy()
    mini = lambda liquid: art([".oo.", ".oG.", "oGGo", "o" + liquid * 2 + "o", "oooo"])
    plant = art([".n.n.", "nNnNn", ".nNn.", ".ooo.", ".oro."])
    for x, y, thing in [(3, 5, mini("n")), (8, 5, mini("p")), (12, 5, mini("u")), (3, 16, plant), (9, 16, mini("y")), (13, 16, mini("u"))]:
        fixed = thing.copy()
        q = fixed.load()
        for yy in range(fixed.height):
            for xx in range(fixed.width):
                if q[xx, yy][:3] == OUTLINE:
                    q[xx, yy] = OUTLINE_NEW + (255,)
        im.alpha_composite(fixed, (x, y))
    return im


def extras(ph):
    """name -> sprite, for everything made here; `ph` holds the pack's sprites already cut."""
    out = {name: art(rows) for name, rows in DRAWN.items()}
    out["keyboard"] = keyboard()
    # the three units of the pack's server, one on another
    units = [ph_cut(E, i) for i in (19, 21, 22)]
    rack = Image.new("RGBA", (units[0].width, sum(u.height for u in units) + 2), (0, 0, 0, 0))
    y = 0
    for u in units:
        rack.paste(u, (0, y))
        y += u.height + 1
    out["server"] = rack
    out["desk_wide"] = widen(ph["desk_drawers"], 8, 38)
    out["pc_gamer_on"] = pc_gamer(ph["pc_tower"], True)
    out["pc_gamer_off"] = pc_gamer(ph["pc_tower"], False)
    out["cabinet_lab"] = lab_cabinet(ph["bookcase_open"])
    return out


# ------------------------------------------------------------------ the view through the window
# The window opening is 528 x 210 screen units. Each view is cut to that shape at a whole-number scale
# (264 x 105 pixels at 2 units per pixel, 176 x 70 at 3, 528 x 210 at 1) and saved as up to four pictures:
#   <id>-sky.png         the far background, opaque
#   <id>-land.png        what stands in front of it (buildings, hills, trees), transparent around it
#   <id>-night-sky.png   the same at night, when the pack has a night version
#   <id>-night-land.png
# The sunset colours are painted by the game between sky and land. A view without night pictures is
# darkened by the game at night.
WIN_W, WIN_H = 528, 210


def layered(paths, tile_to=0):
    """Lay the layers on top of each other, back to front; repeat them sideways to at least `tile_to` pixels."""
    ims = [p if isinstance(p, Image.Image) else Image.open(p).convert("RGBA") for p in paths]
    w = max(i.width for i in ims)
    h = max(i.height for i in ims)
    reps = max(1, -(-tile_to // w)) if tile_to else 1
    out = Image.new("RGBA", (w * reps, h), (0, 0, 0, 0))
    for im in ims:
        for r in range(-(-(w * reps) // im.width)):
            out.alpha_composite(im, (r * im.width, h - im.height))
    return out


def window_cut(im, scale, x0, y0):
    """The part of `im` seen through the window when it is drawn `scale` times as big, from (x0, y0)."""
    w, h = WIN_W // scale, WIN_H // scale
    if WIN_W % scale or WIN_H % scale:
        raise SystemExit(f"scale {scale} does not divide the window")
    if x0 + w > im.width or y0 + h > im.height or x0 < 0 or y0 < 0:
        raise SystemExit(f"window cut {x0},{y0} {w}x{h} falls outside {im.size}")
    return im.crop((x0, y0, x0 + w, y0 + h))


def calm_sky(im, sat=0.55, flat=0.75):
    """A night sky made quieter: less colour, less difference between its light and dark parts."""
    im = im.convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            lum = 0.3 * r + 0.5 * g + 0.2 * b
            r, g, b = (lum + (c - lum) * sat for c in (r, g, b))
            px[x, y] = tuple(int(48 + (c - 48) * flat) for c in (r, g, b)) + (a,)
    return im


def calm_night(im, lit=120):
    """A city at night without neon: every building a soft navy, every bright light a warm dim window."""
    im = im.convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            lum = 0.3 * r + 0.5 * g + 0.2 * b
            if lum >= lit and (x + y) % 2 == 0:
                # half of the lights stay on, as warm windows
                px[x, y] = _mix((0x6E, 0x66, 0x62), (0xD8, 0xC0, 0x8E), min(1, (lum - lit) / 110)) + (a,)
            else:
                px[x, y] = _mix((0x18, 0x1F, 0x38), (0x33, 0x3F, 0x66), min(1, lum / max(lit, 1))) + (a,)
    return im


def city_view():
    night = os.path.join(SRC, "bg", "night-city")
    day = os.path.join(SRC, "bg", "urban-day")
    sky = day_sky(Image.open(os.path.join(day, "Sky-layer.png")).convert("RGB")).convert("RGBA")
    land = day_city(Image.open(os.path.join(day, "buildings-layer.png")).convert("RGBA"))
    nsky = calm_sky(Image.open(os.path.join(night, "1.png")))
    nland = calm_night(layered([os.path.join(night, f"{i}.png") for i in (2, 3, 4, 5)]), 95)
    return {
        "sky": window_cut(layered([sky], 600), 2, 0, 84),
        "land": window_cut(layered([land], 600), 2, 40, 9),
        "night-sky": window_cut(nsky, 2, 156, 4),
        "night-land": window_cut(nland, 2, 156, 104),
    }


def _bg(*parts):
    return os.path.join(SRC, "bg", *parts)


def scene(folder, sky, land, scale, x0, y0, night=None, place=None, night_at=None):
    """A view from one pack: `sky` and `land` are layer file names (back to front) inside `folder`
    (or full paths). With no `land` the whole picture is the sky. `night` gives the pack's own night
    layers as (sky, land), cut from `night_at` when its horizon sits elsewhere. `place` puts a small
    layer at a position on the first one: {name: (x, y)}."""
    place = place or {}
    size = Image.open(os.path.join(folder, sky[0])).size

    def stack(names, at=(x0, y0)):
        ims = []
        for n in names:
            im = Image.open(os.path.join(folder, n)).convert("RGBA")
            if n in place:
                big = Image.new("RGBA", size, (0, 0, 0, 0))
                big.alpha_composite(im, place[n])
                im = big
            ims.append(im)
        return window_cut(layered(ims), scale, *at)

    out = {"sky": stack(sky)}
    if land:
        out["land"] = stack(land)
    if night:
        out["night-sky"] = stack(night[0], night_at or (x0, y0))
        if night[1]:
            out["night-land"] = stack(night[1], night_at or (x0, y0))
    return out


def skyline_view():
    d = _bg("city-skyline", "Background_City_Skyline", "Layers")
    p = lambda n: os.path.join(d, f"Background_City_Skyline_{n}.png")
    # 250 pixels wide: the layers repeat sideways, which they are drawn to do
    sky = layered([p("Atmosfere_02"), p("Cloud_02")], 300)
    land = layered([p("Back_02"), p("Front_01"), p("Water_04")], 300)
    nsky = calm_sky(layered([p("Atmosfere_03"), p("Stars_01"), p("Cloud_01")], 300))
    nland = calm_night(layered([p("Back_03"), p("Front_02"), p("Water_03")], 300))
    x0, y0 = 0, 40
    return {k: window_cut(v, 2, x0, y0) for k, v in {"sky": sky, "land": land, "night-sky": nsky, "night-land": nland}.items()}


def dusk_view():
    d = _bg("dusk", "parallax_mountain_pack", "layers")
    names = ["parallax-mountain-bg", "parallax-mountain-montain-far", "parallax-mountain-mountains", "parallax-mountain-trees", "parallax-mountain-foreground-trees"]
    ims = [Image.open(os.path.join(d, n + ".png")).convert("RGBA") for n in names]
    ims = [im.crop((0, 0, 272, im.height)) for im in ims]  # the wide layers loop: the left part is one picture
    return {"sky": window_cut(layered(ims), 2, 4, 40)}


# id -> function returning its pictures; the order here is the order in the game's list
VIEWS = {
    "city": city_view,
    "skyline": skyline_view,
    "village": lambda: scene(_bg("village"), ["Village landscape Free Pixel Art Background1.png"], [f"Village landscape Free Pixel Art Background{i}.png" for i in (2, 3, 4)], 1, 24, 60),
    "mountains": lambda: scene(_bg("mountains", "Background"), ["1.png"], ["2.png", "3.png", "4.png"], 1, 24, 36),
    "forest": lambda: scene(_bg("forest", "Simple Pixel Game Background with Trees"), ["1.png", "2.png"], ["3.png", "4.png", "5.png"], 1, 24, 80),
    "river": lambda: scene(_bg("river"), ["Plan 4.png", "Plan 3.png"], ["Plan 2.png", "Plan 1.png"], 1, 24, 60),
    "fields": lambda: scene(_bg("fields"), ["1.png", "4.png"], ["2.png", "3.png"], 1, 24, 90),
    "sea": lambda: scene(_bg("sea"), ["1.png", "2.png", "3.png"], None, 1, 24, 60, night=([_bg("sea-night", f"{i}.png") for i in (1, 2, 3, 4)], None), night_at=(24, 72)),
    "winter": lambda: scene(_bg("winter"), ["Plan 5.png"], ["Plan 4.png", "Plan 3.png", "Plan 2.png", "Plan 1.png"], 1, 24, 60),
    "desert": lambda: scene(_bg("desert"), ["Desert mountains - Layer 1.png", "Desert mountains - Layer 2.png"], ["Desert mountains - Layer 3.png", "Desert mountains - Layer 4.png"], 1, 56, 150),
    "dusk": dusk_view,
    "space": lambda: scene(
        _bg("space", "space_background_pack", "layers"),
        ["parallax-space-backgound.png", "parallax-space-stars.png", "parallax-space-far-planets.png", "parallax-space-ring-planet.png", "parallax-space-big-planet.png"],
        None, 2, 4, 30,
        place={"parallax-space-ring-planet.png": (89, 45), "parallax-space-big-planet.png": (124, 41)},
    ),
    "underwater": lambda: scene(_bg("underwater"), ["1.png", "2.png", "3.png", "4.png", "5.png"], None, 1, 24, 80),
}


def views(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    meta = {}
    for vid, make in VIEWS.items():
        pics = make()
        for part, im in pics.items():
            if part.endswith("sky"):
                im = Image.alpha_composite(Image.new("RGBA", im.size, (0, 0, 0, 255)), im).convert("RGB")
            im.save(os.path.join(out_dir, f"{vid}-{part}.png"), optimize=True)
        meta[vid] = sorted(pics)
    with open(os.path.join(ROOT, "src", "game", "views.json"), "w", encoding="utf8") as f:
        json.dump(meta, f, separators=(",", ":"))
    print(f"views: {', '.join(meta)}")


def _mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


# The day layers come in one hazy grey-teal. They are recoloured here (colour for colour, no new pixels):
# a clear blue sky that pales towards the roofs, white clouds, and buildings in lilac-greys with more contrast.
SKY_TOP = (86, 152, 226)
SKY_LOW = (176, 216, 244)
SKY_TONES = {(182, 211, 225): 0.0, (190, 217, 225): 0.45, (203, 225, 233): 0.82}  # how far towards white


def day_sky(im):
    out = im.copy()
    px = out.load()
    for y in range(im.height):
        base = _mix(SKY_TOP, SKY_LOW, min(1.0, max(0.0, (y - 40) / 160)))
        for x in range(im.width):
            t = SKY_TONES.get(px[x, y])
            if t is not None:
                px[x, y] = _mix(base, (250, 252, 255), t)
    return out


CITY_TONES = {  # source colour (dark to light) -> new colour
    (102, 152, 160): (64, 76, 120),
    (116, 161, 169): (80, 94, 138),
    (130, 171, 178): (98, 112, 154),
    (134, 174, 181): (106, 120, 160),
    (148, 183, 189): (128, 142, 180),
    (161, 192, 198): (154, 166, 200),
    (180, 205, 209): (198, 204, 228),
}


def day_city(im):
    out = im.copy()
    px = out.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            n = CITY_TONES.get((r, g, b))
            if a and n:
                px[x, y] = (*n, a)
    return out


def main():
    meta = {}
    # pH64
    ph = {}
    info = {}
    for name, (sheet, idx) in PH.items():
        im = ph_cut(sheet, idx)
        info[name] = facts(im)
        ph[name] = im
    for name, im in extras(ph).items():
        if name in ph:
            raise SystemExit("duplicate sprite name " + name)
        info[name] = facts(im)
        ph[name] = im
    atlas, pos = pack(ph, 512)
    for n, im in ph.items():
        meta[n] = dict(s=0, x=pos[n][0], y=pos[n][1], w=im.width, h=im.height, k=3, **info[n])
    # LPC
    cache = {}
    lp = {n: lpc_cut(spec, cache) for n, spec in LPC.items()}
    lp["cat_sheet"] = cat_coats(lp["cat_sheet"])
    lp["plane_sheet"] = plane_sheet()
    lpc, pos2 = pack(lp, 512)
    for n, im in lp.items():
        if n in meta:
            raise SystemExit("duplicate sprite name " + n)
        xs = [x for y in range(min(3, im.height)) for x in range(im.width) if im.getpixel((x, y))[3]]
        meta[n] = dict(s=1, x=pos2[n][0], y=pos2[n][1], w=im.width, h=im.height, k=2, top=[min(xs), max(xs) + 1] if xs else [0, im.width])
    assets = os.path.join(ROOT, "public", "assets")
    os.makedirs(assets, exist_ok=True)
    atlas.save(os.path.join(assets, "atlas.png"), optimize=True)
    lpc.save(os.path.join(assets, "lpc.png"), optimize=True)
    views(os.path.join(assets, "views"))
    with open(os.path.join(ROOT, "src", "game", "atlas.json"), "w", encoding="utf8") as f:
        json.dump(meta, f, separators=(",", ":"), sort_keys=True)
    print(f"atlas.png {atlas.size}, {len(ph)} sprites; lpc.png {lpc.size}, {len(lp)} sprites")

    if len(sys.argv) > 1:
        cells = []
        for n in sorted(meta):
            if n == "cat_sheet":
                continue
            m = meta[n]
            im = (ph if m["s"] == 0 else lp)[n]
            sc = m["k"]
            w = max(im.width * sc + 6, len(n) * 6 + 6)
            c = Image.new("RGBA", (w, im.height * sc + 18), (222, 211, 234, 255))
            c.alpha_composite(im.resize((im.width * sc, im.height * sc), Image.NEAREST), (3, 15))
            ImageDraw.Draw(c).text((2, 2), n, fill=(40, 20, 60, 255))
            cells.append(c)
        maxw = 1500
        x = y = rowh = 0
        places = []
        for c in cells:
            if x + c.width > maxw:
                x = 0
                y += rowh + 6
                rowh = 0
            places.append((x, y))
            x += c.width + 6
            rowh = max(rowh, c.height)
        out = Image.new("RGB", (maxw, y + rowh), (60, 50, 80))
        for c, p in zip(cells, places):
            out.paste(c.convert("RGB"), p)
        out.save(sys.argv[1])
        print("preview", sys.argv[1], out.size)


main()
