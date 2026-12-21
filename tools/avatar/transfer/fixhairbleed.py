# Move the base drawing's own hair out of a sprite's skin layer into its hair layer (2026-12-01).
# The underwear base kits (public/avatars/kit/kit_<hair>_underwear_<g|n>/) were split from one source body whose short
# black haircut stayed in skin.webp. The chosen hairstyle (hair.webp) is recoloured to the player's hair colour and
# does not cover that haircut everywhere, so dark patches showed beside the face and through gaps in light hair
# (seen in the character editor with grey hair). Pixels SegFormer calls hair in the skin layer, that the hair layer
# does not already cover and that are not skin coloured, are moved into hair.webp (so they take the hair colour ramp)
# and removed from skin.webp.  Run: python fixhairbleed.py <kit dir>... [--check]  (--check only reports pixel counts)
import sys, os, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
HEAD = 300

def bleed(d):
    from parse import parse
    sk = np.asarray(Image.open(f"{d}/skin.webp").convert("RGBA")).astype(np.float32)
    hr = np.asarray(Image.open(f"{d}/hair.webp").convert("RGBA")).astype(np.float32)
    lab = parse(Image.fromarray(sk.astype(np.uint8)))
    hairlab = cv2.dilate((lab == 2).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    rgb = sk[..., :3] / 255; mx, mn = rgb.max(-1), rgb.min(-1)
    # skin tones: warm, red >= green >= blue, reasonably light; hair of the base drawing is near-black to dark grey
    skinish = (rgb[..., 0] >= rgb[..., 1]) & (rgb[..., 1] >= rgb[..., 2] - 0.02) & (mx > 0.55) & (mx - mn > 0.06)
    cand = hairlab & (sk[..., 3] > 8) & (hr[..., 3] < 200) & ~skinish & (mx < 0.6)
    # head only (the rows wardrobe body_mask.webp also treats as head): below it, dark skin-layer pixels are the
    # underwear's edges and outlines, which a first run wrongly moved into the hair (blotches on the tee)
    cand[HEAD:] = False
    return sk, hr, cand

def fix(d, check=False):
    sk, hr, cand = bleed(d); n = int(cand.sum())
    if check or not n: return n
    a_s = sk[..., 3:4] / 255; a_h = hr[..., 3:4] / 255; c = cand[..., None]
    # hair over the moved pixels: composite the existing hair over them, so partial hair edges keep their own colour
    out_a = a_h + a_s * (1 - a_h); out_rgb = (hr[..., :3] * a_h + sk[..., :3] * a_s * (1 - a_h)) / np.maximum(out_a, 1e-4)
    nh = np.where(c, np.dstack([out_rgb, out_a * 255]), hr); ns = sk.copy(); ns[..., 3] = np.where(cand, 0, sk[..., 3])
    Image.fromarray(nh.clip(0, 255).astype(np.uint8), "RGBA").save(f"{d}/hair.webp", lossless=True)
    Image.fromarray(ns.clip(0, 255).astype(np.uint8), "RGBA").save(f"{d}/skin.webp", lossless=True)
    return n

if __name__ == "__main__":
    chk = "--check" in sys.argv
    for d in [x for x in sys.argv[1:] if not x.startswith("--")]: print(d, fix(d, chk), flush=True)
