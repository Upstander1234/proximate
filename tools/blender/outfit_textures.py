# Paint each garment in outfits.json: run with a Python that has Pillow.
#   python tools/blender/outfit_textures.py <out dir> [spec.json]   (outfits.json by default; outfits_more.json too)
# A sheet is 1024x1024: left half the front, right half the back. u covers x = -0.5..0.5 m, v covers
# height 0..1 of the wearer, so one sheet fits both builds. Colors and patterns follow the 2D wardrobe.
import json
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
SPEC = {k: v for k, v in json.load(open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "outfits.json"))).items()
        if not k.startswith("_")}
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
        elif pat["type"] == "floral":
            # Small five-petal flowers scattered over the cloth, a few colors (prints and embroidery).
            cols = [rgb(c) for c in pat.get("colors", [pat["color"]])]
            r0 = 9 * pat.get("size", 1.0)
            for _ in range(int(2600 * pat.get("density", 0.4))):
                x, y, r = random.randrange(W), random.randrange(H), r0 * random.uniform(0.6, 1.3)
                c = random.choice(cols)
                for k in range(5):
                    a = k * 1.2566 + random.uniform(0, 0.3)
                    cx, cy = x + r * 0.6 * __import__("math").cos(a), y + r * 0.6 * __import__("math").sin(a)
                    d.ellipse([cx - r * 0.45, cy - r * 0.45, cx + r * 0.45, cy + r * 0.45], fill=c)
                d.ellipse([x - r * 0.25, y - r * 0.25, x + r * 0.25, y + r * 0.25], fill=rgb(pat["color"], 0.8))
        elif pat["type"] == "print":
            # A busy small print (scrubs): little crosses and hearts in a few colors.
            cols = [rgb(c) for c in pat.get("colors", [pat["color"]])]
            for j, y in enumerate(range(10, H, 30)):
                for x in range((j % 2) * 15 + 8, W, 30):
                    c = random.choice(cols)
                    if random.random() < 0.5:
                        d.rectangle([x - 5, y - 1.5, x + 5, y + 1.5], fill=c)
                        d.rectangle([x - 1.5, y - 5, x + 1.5, y + 5], fill=c)
                    else:
                        d.ellipse([x - 4, y - 4, x, y], fill=c)
                        d.ellipse([x, y - 4, x + 4, y], fill=c)
                        d.polygon([(x - 4, y - 2), (x + 4, y - 2), (x, y + 4)], fill=c)
        elif pat["type"] == "houndstooth":
            # A broken check, about 2 cm to the repeat.
            n = 10
            for y in range(0, H, n * 2):
                for x in range(0, W, n * 2):
                    d.rectangle([x, y, x + n - 1, y + n - 1], fill=c)
                    d.polygon([(x + n, y), (x + n + n // 2, y), (x + n, y + n // 2)], fill=c)
                    d.polygon([(x, y + n), (x + n // 2, y + n), (x, y + n + n // 2)], fill=c)
                    d.polygon([(x + n + n // 2, y + n), (x + n * 2, y + n // 2), (x + n * 2, y + n)], fill=c)
        elif pat["type"] == "blotch":
            # Soft patches of several colors (an iridescent fabric).
            for _ in range(900):
                x, y, r = random.randrange(W), random.randrange(H), random.randrange(8, 34)
                d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=rgb(random.choice(pat["colors"])))
            im = im.filter(ImageFilter.GaussianBlur(6))
            d = ImageDraw.Draw(im)
        elif pat["type"] == "bands":
            # Reflective trim: bands round the body at the given heights (and the same height on the sleeves).
            for h in pat["at"]:
                y = (1 - h) * H
                d.rectangle([0, y - 11, W, y + 11], fill=(205, 205, 205))
                d.rectangle([0, y - 5, W, y + 5], fill=c)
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
        elif name == "ruffle":
            top = 0.77 if part.get("neck") == "offshoulder" else 0.8
            for back in (False, True):
                for k in range(-40, 41):
                    line([(k * 0.008, top), (k * 0.008 + 0.004, top - 0.03)], back, width=2)
        elif name == "lapels":
            for s in (1, -1):
                d.polygon([px(s * 0.012, 0.66), px(s * 0.075, 0.8), px(s * 0.105, 0.77), px(s * 0.05, 0.66)], fill=rgb(part["color"], 0.9), outline=seam)
            for k in range(2):
                x, y = px(-0.025, 0.62 - k * 0.04)
                d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=rgb(part["color"], 0.5))
        elif name == "bibpocket":
            box(-0.06, 0.72, 0.06, 0.66, fill=None)
        elif name == "tiers":
            for h in (part.get("hem", 0.3) + 0.06, part.get("hem", 0.3) + 0.13, part.get("hem", 0.3) + 0.2):
                for back in (False, True):
                    line([(-0.5, h), (0.5, h)], back, width=4)
        elif name == "lace":
            for _ in range(9000):
                x, y = random.randrange(W), random.randrange(H)
                d.ellipse([x - 2, y - 2, x + 2, y + 2], outline=rgb(part["color"], 1.5))
        elif name == "piping":
            hem = part.get("length", 0.055)
            for back in (False, True):
                line([(-0.5, hem + 0.01), (0.5, hem + 0.01)], back, fill=rgb(color), width=5)
                for s in (1, -1):
                    line([(s * 0.16, hem + 0.01), (s * 0.15, 0.56)], back, fill=rgb(color), width=4)
        elif name == "cross":
            x, y = px(-0.12, 0.45 if part["kind"] == "pants" else 0.73)
            d.rectangle([x - 14, y - 4, x + 14, y + 4], fill=rgb(color))
            d.rectangle([x - 4, y - 14, x + 4, y + 14], fill=rgb(color))
        elif name == "zipper":
            line([(0, 0.82), (0, part.get("hem", 0.5))], fill=(170, 172, 176), width=4)
        elif name == "knot":
            x, y = px(0.03, part.get("hem", 0.63) + 0.01)
            d.ellipse([x - 16, y - 10, x + 16, y + 10], fill=rgb(part["color"], 0.86), outline=seam)
        elif name == "sidepanels":
            for back in (False, True):
                for s in (1, -1):
                    d.polygon([px(s * 0.13, 0.78), px(s * 0.18, 0.78), px(s * 0.18, 0.55), px(s * 0.12, 0.55)], fill=rgb(color))
        elif name == "number":
            for back in (False, True):
                x, y = px(0, 0.7, back)
                d.line([(x - 16, y - 24), (x + 16, y - 24), (x - 6, y + 24)], fill=rgb(color), width=9)
        elif name == "kneepads":
            for s in (1, -1):
                box(s * 0.04, 0.32, s * 0.15, 0.24, fill=rgb(color), outline=rgb(color, 0.6))
        elif name == "frayed":
            hem = part.get("length", 0.055)
            for back in (False, True):
                for k in range(-60, 61):
                    line([(k * 0.008, hem), (k * 0.008 + random.uniform(-0.003, 0.003), hem + random.uniform(0.005, 0.02))], back, fill=(232, 232, 236), width=2)
        elif name == "stethoscope":
            # Round the neck, 1 cm tubing, the 4.5 cm chest piece on one side and the earpieces on the other.
            tube, metal = (38, 40, 46), (184, 188, 196)
            line([(-0.062, 0.84), (-0.07, 0.77), (-0.075, 0.71)], fill=tube, width=7)
            line([(0.062, 0.84), (0.07, 0.775), (0.06, 0.74)], fill=tube, width=7)
            line([(0.06, 0.74), (0.045, 0.71)], fill=metal, width=4)
            line([(0.06, 0.74), (0.078, 0.71)], fill=metal, width=4)
            x, y = px(-0.075, 0.697)
            d.ellipse([x - 12, y - 13, x + 12, y + 13], fill=metal, outline=tube)
            d.ellipse([x - 6, y - 7, x + 6, y + 7], fill=(128, 132, 140))
        elif name == "coatpockets":
            for s in (1, -1):
                box(s * 0.065, 0.47, s * 0.17, 0.39)
                line([(s * 0.065, 0.458), (s * 0.17, 0.458)], width=2)
        elif name == "patches":
            box(-0.125, 0.765, -0.045, 0.74, fill=(38, 40, 34))
            box(0.05, 0.775, 0.11, 0.73, fill=(54, 66, 96), outline=(205, 190, 130))
            line([(0.062, 0.752), (0.098, 0.752)], fill=(205, 190, 130), width=3)
        elif name == "hemband":
            hem = part.get("hem", 0.5)
            for back in (False, True):
                box(-0.5, hem + 0.035, 0.5, hem - 0.02, back, fill=rgb(color), outline=rgb(color))
        elif name == "doublebreasted":
            for back in (False,):
                line([(0.075, 0.82), (0.075, part.get("hem", 0.53))])
                for s in (1, -1):
                    for k in range(4):
                        x, y = px(s * 0.042, 0.755 - k * 0.055)
                        d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(52, 52, 58), outline=(20, 20, 24))
        elif name == "epaulettes":
            for back in (False, True):
                for s in (1, -1):
                    box(s * 0.085, 0.83, s * 0.165, 0.805, back, fill=(44, 48, 60))
        elif name == "quilt":
            # A puffer jacket's channels, about 7 cm apart, down the body and the sleeves.
            for k in range(10):
                h = 0.82 - k * 0.042
                if h < part.get("hem", 0.5):
                    break
                for back in (False, True):
                    line([(-0.5, h), (0.5, h)], back, width=5)
                    line([(-0.5, h - 0.006), (0.5, h - 0.006)], back, fill=light, width=4)
        elif name == "snaps":
            for k in range(7):
                h = 0.8 - k * 0.075
                if h > part.get("hem", 0.3):
                    x, y = px(0.014, h)
                    d.ellipse([x - 6, y - 5, x + 6, y + 5], fill=rgb(color) if color else seam)
        elif name == "policebadge":
            x, y = px(-0.085, 0.748)
            d.polygon([(x - 17, y - 20), (x + 17, y - 20), (x + 15, y + 6), (x, y + 22), (x - 15, y + 6)], fill=(196, 200, 208), outline=(70, 72, 80))
            d.ellipse([x - 7, y - 11, x + 7, y + 3], outline=(90, 92, 100), width=3)
            box(0.045, 0.752, 0.11, 0.737, fill=(190, 196, 206), outline=(70, 72, 80))
        elif name == "sleeves":
            # The arms in another cloth (a raglan sleeve): everything past the shoulders.
            sleeve = Image.new("RGB", (W, H), rgb(color))
            if pat and pat["type"] == "floral":
                s_ = ImageDraw.Draw(sleeve)
                for _ in range(1400):
                    x, y = random.randrange(W), random.randrange(H)
                    s_.ellipse([x - 5, y - 5, x + 5, y + 5], fill=rgb(random.choice(pat.get("colors", [pat["color"]])), 0.8))
            for x0, x1 in ((-0.5, -0.172), (0.172, 0.5)):
                for back in (False, True):
                    a, b = px(x0, 0.86, back), px(x1, 0.3, back)
                    area = (int(min(a[0], b[0])), int(a[1]), int(max(a[0], b[0])), int(b[1]))
                    im.paste(sleeve.crop(area), area)
            d = ImageDraw.Draw(im)
        elif name == "net":
            # Lace: a dark diamond net over a paler ground, on the sleeves and the yoke.
            over = Image.new("RGB", (W, H), rgb(color))
            o = ImageDraw.Draw(over)
            for k in range(-H, W + H, 13):
                o.line([k, 0, k + H, H], fill=rgb(part["color"]), width=3)
                o.line([k, 0, k - H, H], fill=rgb(part["color"]), width=3)
            for back in (False, True):
                for x0, h0, x1, h1 in ((-0.5, 0.86, -0.168, 0.3), (0.168, 0.86, 0.5, 0.3), (-0.168, 0.86, 0.168, 0.765)):
                    a, b = px(x0, h0, back), px(x1, h1, back)
                    area = (int(min(a[0], b[0])), int(a[1]), int(max(a[0], b[0])), int(b[1]))
                    im.paste(over.crop(area), area)
            d = ImageDraw.Draw(im)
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
