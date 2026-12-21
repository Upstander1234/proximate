# Paint each garment in outfits.json: run with a Python that has Pillow.
#   python tools/blender/outfit_textures.py <out dir>
# A sheet is 1024x1024: left half the front, right half the back. u covers x = -0.5..0.5 m, v covers
# height 0..1 of the wearer, so one sheet fits both builds. Colors and patterns follow the 2D wardrobe.
import json
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
SPEC = json.load(open(os.path.join(HERE, "outfits.json")))
W = H = 1024
random.seed(7)


def rgb(h, k=1.0):
    return tuple(max(0, min(255, int(int(h[i:i + 2], 16) * k))) for i in (1, 3, 5))


def px(x, h, back=False):  # x in meters (wearer's left positive), h as a fraction of height
    u = (x + 0.5) * 512
    return (512 + (512 - u) if back else u), (1 - h) * H


def paint(part):
    im = Image.new("RGB", (W, H), rgb(part["color"]))
    d = ImageDraw.Draw(im)
    pat = part.get("pattern")
    if pat:
        c = rgb(pat["color"])
        if pat["type"] == "stripes":
            for y in range(0, H, 17):
                d.rectangle([0, y, W, y + 5], fill=c)
        elif pat["type"] == "rib":
            for x in range(0, W, 7):
                d.line([x, 0, x, H], fill=c, width=2)
        elif pat["type"] == "dots":
            for j, y in enumerate(range(0, H, 17)):
                for x in range((j % 2) * 9, W, 18):
                    d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=c)
        elif pat["type"] == "plaid":
            over = Image.new("L", (W, H), 0)
            o = ImageDraw.Draw(over)
            for x in range(0, W, 52):
                o.rectangle([x, 0, x + 22, H], fill=120)
            rows = Image.new("L", (W, H), 0)
            r = ImageDraw.Draw(rows)
            for y in range(0, H, 46):
                r.rectangle([0, y, W, y + 19], fill=120)
            solid = Image.new("RGB", (W, H), c)
            im.paste(solid, (0, 0), over)
            im.paste(solid, (0, 0), rows)
            d = ImageDraw.Draw(im)
            for x in range(36, W, 52):
                d.line([x, 0, x, H], fill=rgb(part["color"], 1.35), width=1)
    seam, light = rgb(part["color"], 0.62), rgb(part["color"], 1.22)

    def line(pts, back=False, fill=seam, width=3):
        d.line([px(x, h, back) for x, h in pts], fill=fill, width=width)

    def box(x0, h0, x1, h1, back=False, fill=None, outline=seam):
        a, b = px(x0, h0, back), px(x1, h1, back)
        d.rectangle([min(a[0], b[0]), a[1], max(a[0], b[0]), b[1]], fill=fill, outline=outline, width=2)

    for det in part.get("details", []):
        name, _, color = det.partition(":")
        if name == "denim":
            for _ in range(26000):
                x, y = random.randrange(W), random.randrange(H)
                d.line([x, y, x + 2, y + 4], fill=rgb(part["color"], random.uniform(0.85, 1.18)))
        elif name == "belt":
            for back in (False, True):
                box(-0.3, 0.615, 0.3, 0.59, back, fill=rgb(color), outline=rgb(color, 0.6))
            box(-0.03, 0.617, 0.03, 0.588, fill=None, outline=(190, 192, 196))
        elif name == "sash":
            for back in (False, True):
                box(-0.3, 0.625, 0.3, 0.592, back, fill=rgb(color))
        elif name == "fly":
            line([(0, 0.59), (0, 0.5)])
            line([(0.022, 0.59), (0.022, 0.52), (0, 0.5)], width=2, fill=light)
        elif name == "pockets":
            for s in (1, -1):
                line([(s * 0.05, 0.59), (s * 0.09, 0.54), (s * 0.17, 0.555)])
                box(s * 0.035, 0.53, s * 0.14, 0.46, back=True)
        elif name == "cargo":
            for s in (1, -1):
                box(s * 0.1, 0.38, s * 0.2, 0.28)
                line([(s * 0.1, 0.355), (s * 0.2, 0.355)])
        elif name == "kangaroo":
            line([(-0.13, 0.535), (-0.13, 0.57), (-0.085, 0.635), (0.085, 0.635), (0.13, 0.57), (0.13, 0.535), (-0.13, 0.535)])
        elif name == "drawstrings":
            top = 0.8 if part["kind"] == "top" else 0.595
            for s in (1, -1):
                line([(s * 0.02, top), (s * 0.028, top - 0.09)], fill=(225, 225, 225), width=4)
        elif name == "ribbing":
            hem = part.get("hem", 0.56)
            for back in (False, True):
                for k in range(-60, 61):
                    line([(k * 0.008, hem + 0.035), (k * 0.008, hem)], back, width=2)
        elif name == "placket":
            line([(0.012, 0.8), (0.012, part.get("hem", 0.56))])
            line([(-0.012, 0.8), (-0.012, part.get("hem", 0.56))])
            for k in range(6):
                x, y = px(0, 0.775 - k * 0.033)
                d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=light, outline=seam)
        elif name == "collar":
            for s in (1, -1):
                d.polygon([px(s * 0.02, 0.805), px(s * 0.1, 0.825), px(s * 0.085, 0.775)], fill=rgb(part["color"], 1.08), outline=seam)
        elif name == "chestpockets":
            for s in (1, -1):
                box(s * 0.045, 0.73, s * 0.125, 0.685)
                line([(s * 0.045, 0.718), (s * 0.085, 0.708), (s * 0.125, 0.718)])
        elif name == "hippockets":
            for s in (1, -1):
                box(s * 0.05, 0.6, s * 0.14, 0.54)
        elif name == "badge":
            box(0.06, 0.745, 0.11, 0.715, fill=(232, 234, 238), outline=(60, 60, 70))
            line([(0.066, 0.737), (0.104, 0.737)], fill=(60, 60, 70), width=2)
        elif name == "wrap":
            line([(0.09, 0.79), (-0.11, 0.625)])
            line([(-0.09, 0.79), (-0.01, 0.705)])
    # Cloth grain and soft folds.
    noise = Image.effect_noise((W, H), 24).filter(ImageFilter.GaussianBlur(0.7))
    folds = Image.effect_noise((64, 64), 60).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(9))
    for layer, amount in ((noise, 0.09), (folds, 0.11)):
        tone = layer.point(lambda v: int(128 + (v - 128) * amount * 2))
        im = ImageChops.soft_light(im, Image.merge("RGB", (tone, tone, tone)))
    return im


os.makedirs(OUT, exist_ok=True)
for name, o in SPEC.items():
    for i, part in enumerate(o["parts"]):
        paint(part).save(os.path.join(OUT, f"{name}_{i}.jpg"), quality=88)
print("painted", len(SPEC), "outfits")
