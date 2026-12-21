#!/usr/bin/env python3
"""Deterministic garment templates on the locked base. Geometry is authored ONCE here (base pixels, 479x1024); colour comes per item.
No model runs: the same (template, colour) always gives the same bytes, the alpha never depends on colour, and pixels outside
the garment are the base, exactly.
  templates.py render TEMPLATE "#rrggbb" OUT.png      one RGBA layer
  templates.py sheet OUT.png                          every template and a few outfits over the base
  templates.py test                                   the guarantees above"""
import os, sys, numpy as np, cv2
from functools import lru_cache
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = HERE + "/../base/bare_base_v3.png"           # base/clean_specks.py then base/clean_outline.py
W, H, SS = 479, 1024, 4          # SS: supersampling, for anti-aliased edges
LINE = (62, 42, 38)              # the base's line-art colour

# Outlines are clockwise. "lines" are seams drawn over the fabric, "folds" are soft shadow wedges.
TEE_NECK = [(218, 295), (226, 309), (240, 318), (258, 320), (277, 315), (292, 306), (301, 295)]
TEE_R = [(323, 302), (350, 311), (368, 328), (382, 357), (398, 399), (413, 447), (376, 459), (340, 464), (330, 436), (319, 402),
         (325, 440), (322, 472), (308, 505), (300, 530), (307, 555), (327, 584), (344, 618)]
TEE_HEM = [(350, 640), (370, 658), (374, 668), (300, 672), (248, 673), (192, 668), (143, 657)]
def curve(p, n=6):
    """Catmull-Rom through the points, so a body contour is a smooth line and not a chain of corners."""
    q = [p[0]] + p + [p[-1]]; out = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]):
        for t in np.arange(n) / n:
            out.append(tuple(0.5 * (2 * np.array(b) + (np.array(c) - a) * t + (2 * np.array(a) - 5 * np.array(b) + 4 * np.array(c) - d) * t * t
                                    + (3 * np.array(b) - a - 3 * np.array(c) + d) * t ** 3)))
    return out + [p[-1]]

# smooth runs of the outline; where two runs meet the corner stays sharp
NECK_C = curve(TEE_NECK)
SHOULDER_R = curve([(301, 295), (323, 302), (350, 311), (368, 328), (382, 357), (398, 399), (413, 447)])
SLEEVE_HEM = curve([(413, 447), (378, 459), (340, 464)])
SIDE_R = curve([(329, 450), (326, 482), (311, 510), (301, 532), (307, 556), (327, 586), (346, 620), (361, 646), (372, 668)])
HEM = curve([(372, 668), (300, 673), (248, 674), (192, 669), (143, 657)])
SIDE_L = [(143, 657), (147, 610), (156, 575), (159, 552), (150, 505), (140, 480), (127, 462), (119, 436)]
TEE_OUTLINE = NECK_C + SHOULDER_R + SLEEVE_HEM + [(329, 450)] + SIDE_R + HEM + curve(
    SIDE_L + [(119, 414), (122, 392), (125, 366), (133, 343), (147, 321), (168, 308), (193, 300), (218, 295)])
TANK_OUTLINE = curve([(210, 308), (222, 336), (240, 352), (258, 356), (278, 348), (296, 328), (308, 303)]) + curve(
    [(308, 303), (330, 309)]) + curve([(330, 309), (326, 350), (320, 402), (326, 440), (326, 482), (311, 510), (301, 532), (307, 556),
    (327, 586), (346, 620), (361, 646), (372, 668)]) + HEM + curve(SIDE_L + [(120, 412), (130, 390), (150, 372), (172, 358), (184, 338), (190, 318), (197, 308), (210, 308)])
COLLAR = curve([(215, 301), (226, 317), (241, 326), (259, 328), (279, 323), (296, 313), (305, 300)])
SIDE_HEM_LINE = curve([(147, 647), (192, 658), (248, 663), (300, 662), (366, 656)])
T = {
    "tee": dict(poly=TEE_OUTLINE, z=2,
                lines=[NECK_C, COLLAR, curve([(343, 454), (376, 449), (406, 439)]), curve([(329, 450), (320, 405), (314, 370), (316, 345)]), SIDE_HEM_LINE],
                folds=[[(318, 408), (262, 468), (312, 440)], [(150, 470), (196, 492), (152, 498)], [(302, 535), (250, 572), (306, 556)],
                       [(157, 560), (205, 590), (155, 585)]]),
    "tank": dict(poly=TANK_OUTLINE, z=2,
                 lines=[curve([(210, 308), (222, 336), (240, 352), (258, 356), (278, 348), (296, 328), (308, 303)]),
                        curve([(330, 309), (326, 350), (320, 402)]), curve([(201, 311), (193, 340), (178, 362), (152, 378), (125, 405)]), SIDE_HEM_LINE],
                 folds=[[(318, 408), (268, 466), (312, 440)], [(150, 470), (192, 492), (152, 498)], [(302, 535), (254, 570), (306, 556)]]),
    "pants": dict(poly=[(146, 640), (200, 652), (260, 655), (320, 648), (358, 636), (370, 658), (380, 692), (385, 732), (382, 762), (371, 802),
                        (352, 860), (327, 920), (302, 975), (294, 1024), (146, 1024), (146, 975), (137, 920), (131, 880), (127, 840),
                        (126, 800), (130, 750), (137, 710), (142, 678)], z=1,
                  lines=[[(146, 657), (200, 669), (260, 672), (320, 665), (363, 652)], [(250, 672), (247, 712), (239, 758)],
                         [(239, 758), (229, 800), (217, 860), (208, 920), (202, 975), (200, 1024)],
                         [(268, 672), (262, 712), (243, 728)], [(314, 667), (326, 700), (366, 706)], [(198, 669), (184, 694), (141, 699)]],
                  folds=[[(239, 756), (185, 722), (222, 782)], [(241, 756), (300, 716), (262, 790)], [(212, 900), (160, 868), (205, 930)]]),
    "shorts": dict(poly=[(146, 640), (200, 652), (260, 655), (320, 648), (358, 636), (370, 658), (380, 692), (385, 732), (382, 762), (372, 800),
                         (300, 812), (224, 800), (222, 806), (175, 812), (127, 800), (130, 750), (137, 710), (142, 678)], z=1,
                   lines=[[(146, 657), (200, 669), (260, 672), (320, 665), (363, 652)], [(250, 672), (247, 712), (239, 758)],
                          [(239, 758), (229, 800)], [(268, 672), (262, 712), (243, 728)], [(314, 667), (326, 700), (366, 706)],
                          [(198, 669), (184, 694), (141, 699)], [(128, 789), (175, 800), (222, 794)], [(228, 789), (300, 800), (372, 789)]],
                   folds=[[(239, 756), (188, 724), (222, 782)], [(241, 756), (298, 718), (262, 790)]]),
}
# long sleeve: the tee plus one tube per arm; cuffs end at the wrist (the right forearm passes behind the back)
SLEEVE_R = [(323, 302), (350, 311), (368, 328), (382, 357), (398, 399), (410, 450), (420, 500), (423, 553), (408, 580), (389, 601),
            (363, 628), (339, 591), (354, 564), (367, 538), (352, 500), (338, 462), (330, 436), (319, 402), (312, 355)]
SLEEVE_L = [(150, 500), (156, 560), (153, 598), (148, 632), (142, 668), (133, 723), (93, 723), (100, 688), (108, 640), (119, 580),
            (131, 525), (137, 478), (150, 470)]
T["longsleeve"] = dict(T["tee"], parts=[curve(SLEEVE_R, 4), curve(SLEEVE_L, 4)],
                       lines=[NECK_C, COLLAR, [(341, 618), (364, 611), (383, 593)], [(96, 709), (113, 712), (135, 708)],
                              T["tee"]["lines"][3], SIDE_HEM_LINE])
T["skirt"] = dict(poly=[(146, 640), (200, 652), (260, 655), (320, 648), (358, 636), (374, 668), (390, 730), (402, 815), (340, 832), (262, 836),
                        (190, 830), (124, 815), (130, 748), (137, 710), (142, 678)], z=1,
                  lines=[[(146, 657), (200, 669), (260, 672), (320, 665), (365, 652)], [(126, 801), (190, 816), (262, 822), (340, 818), (399, 801)]],
                  folds=[[(200, 674), (165, 826), (196, 828)], [(262, 678), (252, 832), (282, 832)], [(322, 674), (338, 828), (368, 822)]])

def base_rgba():
    return np.asarray(Image.open(BASE).convert("RGBA"))

@lru_cache(maxsize=1)
def shading():
    """Body form as a multiplier: base luminance with its line art removed, smoothed, relative to mid skin."""
    a = base_rgba(); g = cv2.cvtColor(a[..., :3], cv2.COLOR_RGB2GRAY)
    body = a[..., 3] > 200
    med = float(np.median(g[body]))
    lines = ((g < med - 45) & body).astype(np.uint8)
    g = cv2.inpaint(g, cv2.dilate(lines | (~body).astype(np.uint8), np.ones((3, 3), np.uint8)), 5, cv2.INPAINT_TELEA)
    s = cv2.GaussianBlur(g.astype(np.float32), (0, 0), 11) / med
    w = np.clip((np.arange(H, dtype=np.float32) - 325) / 45, 0, 1)[:, None]     # the chin's cast shadow is skin, not fabric folds
    s = 1 + (s - 1) * w
    t = np.clip((0.97 - s) / 0.09, 0, 1); t = t * t * (3 - 2 * t)      # a soft-edged second tone, no hard blotches
    return (1 - 0.12 * t) * np.clip(1 + (s - 1) * 0.2, 0.95, 1.03)

def _pts(p):
    return (np.array(p, np.float32) * SS).round().astype(np.int32)

@lru_cache(maxsize=None)
def geometry(name):
    """(alpha, ink, fold) in 0..1 at base size; independent of colour."""
    t = T[name]; big = (H * SS, W * SS)
    a = np.zeros(big, np.uint8); shapes = [t["poly"]] + t.get("parts", [])
    for p in shapes:
        cv2.fillPoly(a, [_pts(p)], 255)
    edge = np.zeros(big, np.uint8); # outline of the union, so a sleeve joined to the body has no line across the joint
    cnt, _ = cv2.findContours(a, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(edge, cnt, -1, 255, int(2.2 * SS))
    seam = np.zeros(big, np.uint8)
    for l in t["lines"]:
        cv2.polylines(seam, [_pts(l)], False, 255, int(1.2 * SS))
    fold = np.zeros(big, np.uint8)
    for f in t["folds"]:
        cv2.fillPoly(fold, [_pts(f)], 255)
    fold = cv2.GaussianBlur(fold, (0, 0), 5.5 * SS)
    down = lambda m: cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    alpha = down(a | edge)                                          # the outline sits half outside the fill
    ink = np.maximum(down(edge), down(seam) * 0.6 * down(a))
    return alpha, ink, down(fold) * down(a)

MATERIAL = {"tee": "cotton", "tank": "cotton", "pants": "denim", "shorts": "denim", "longsleeve": "cotton", "skirt": "cotton"}

@lru_cache(maxsize=None)
def texture(material):
    """Fabric grain as a multiplier around 1. Seeded, so it is the same on every run; "flat" is none."""
    if material == "flat":
        return np.ones((H, W), np.float32)
    r = np.random.RandomState(11)
    grain = cv2.GaussianBlur(r.standard_normal((H, W)).astype(np.float32), (0, 0), 0.7)
    if material == "cotton":
        slub = cv2.GaussianBlur(r.standard_normal((H, W)).astype(np.float32), (0, 0), sigmaX=0.6, sigmaY=4)
        return 1 + 0.007 * grain / grain.std() + 0.003 * slub / slub.std()
    if material == "denim":
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        twill = np.sin((xx + yy) * (2 * np.pi / 4.0))
        wear = cv2.GaussianBlur(r.standard_normal((H, W)).astype(np.float32), (0, 0), sigmaX=1, sigmaY=9)
        return 1 + 0.028 * twill + 0.03 * grain / grain.std() + 0.022 * wear / wear.std()
    raise ValueError("unknown material " + material)

def render(name, color, material=None):
    alpha, ink, fold = geometry(name)
    c = (color.astype(np.float32) if isinstance(color, np.ndarray)      # a HxWx3 colour field: stripes, plaid, prints
         else np.array([int(color.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)], np.float32))
    shade = (shading() * (1 - 0.09 * fold))[..., None]
    rgb = np.clip(c * shade * texture(material or MATERIAL[name])[..., None], 0, 255)
    line = np.array(LINE, np.float32) * 0.6 + c * 0.15
    rgb = rgb * (1 - ink[..., None]) + line * ink[..., None]
    out = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
    out[out[..., 3] == 0] = 0
    return out

def compose(items, bg=(236, 236, 236)):
    """items: [(template, colour)]; drawn by template z (legwear under tops). Base first, then layers, on a flat backdrop."""
    b = Image.new("RGBA", (W, H), bg + (255,))
    b.alpha_composite(Image.fromarray(base_rgba()))
    for n, c in sorted(items, key=lambda i: T[i[0]]["z"]):
        b.alpha_composite(Image.fromarray(render(n, c)))
    return b.convert("RGB")

def test():
    naked = np.asarray(compose([])).astype(int)
    for n in T:
        a, b = render(n, "#ffffff"), render(n, "#101010")
        assert np.array_equal(a[..., 3], b[..., 3]), n + ": alpha depends on colour"
        geometry.cache_clear()
        assert np.array_equal(a, render(n, "#ffffff")), n + ": not deterministic"
        worn = np.asarray(compose([(n, "#3060c0")])).astype(int)
        out = a[..., 3] == 0
        assert np.array_equal(worn[out], naked[out]), n + ": base changed outside the garment"
        k, _ = cv2.connectedComponents((a[..., 3] > 127).astype(np.uint8))
        assert k == 2, f"{n}: {k - 1} pieces"
        flat = render(n, "#3060c0", "flat")
        assert np.array_equal(flat[..., 3], render(n, "#3060c0")[..., 3]), n + ": material changed the shape"
        assert not np.array_equal(flat, render(n, "#3060c0")), n + ": material has no effect"
        print("ok", n, int((a[..., 3] > 127).sum()), "px")

if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "test":
        test()
    elif cmd == "render":
        Image.fromarray(render(sys.argv[2], sys.argv[3])).save(sys.argv[4])
    else:
        looks = [[("tee", "#f4f3f0"), ("pants", "#8fb0cc")], [("longsleeve", "#2f5d50"), ("skirt", "#2b2d38")],
                 [("tank", "#b83b4a"), ("shorts", "#5d7fa8")], [("longsleeve", "#f4f3f0"), ("pants", "#33373f")]]
        s = Image.new("RGB", (W * len(looks), H - 100))
        for i, l in enumerate(looks):
            s.paste(compose(l).crop((0, 100, W, H)), (i * W, 0))
        s.save(sys.argv[2])
