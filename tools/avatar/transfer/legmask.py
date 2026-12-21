# Leg-skin mask per outfit, for body decals (tattoos): skin below the hips minus the arms, which share the skin layer
# (a hand on the hip lies on the thigh). Arms are removed along their keypoint corridor (shoulder-elbow-wrist plus the
# hand), so a decal clipped to this mask only ever shows on bare leg.
#   python legmask.py derived/<outfit> [...]      -> legs.webp (alpha mask) + manifest "decalMasks": {"legs": "legs.webp"}
import os, sys, json, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from transfer import kp

def seg_dist(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / max(1e-6, ab @ ab), 0, 1); return np.linalg.norm(P - (a + t[..., None] * ab), axis=-1)

def leg_mask(d, m=None):
    """Bare-leg mask (bool HxW) of an outfit folder, computed from its layers; run() saves it, qc.py measures it."""
    m = m or json.load(open(os.path.join(d, "manifest.json"))); L = {l["name"]: l for l in m["layers"]}
    H, W = m["height"], m["width"]; comp = np.zeros((H, W, 4), np.float32)
    for n in m["order"]:
        b = np.array(Image.open(os.path.join(d, L[n]["file"])).convert("RGBA")).astype(np.float32); a = b[..., 3:] / 255
        comp[..., :3] = b[..., :3] * a + comp[..., :3] * (1 - a); comp[..., 3:] = np.maximum(comp[..., 3:], b[..., 3:])
    k = kp(comp.astype(np.uint8))
    skin = np.array(Image.open(os.path.join(d, L["skin"]["file"])).convert("RGBA"))[..., 3] > 100
    hipY = min(k["hipL"][1], k["hipR"][1]) - 10 if k.get("hipL") is not None else H * 0.6
    yy, xx = np.mgrid[0:H, 0:W]; P = np.stack([xx, yy], -1).astype(np.float32)
    arm = np.zeros((H, W), bool); shw = np.linalg.norm(np.array(k["shL"]) - np.array(k["shR"]))
    for s in ("L", "R"):
        sh, el, wr = (k.get(f"{j}{s}") for j in ("sh", "el", "wr"))
        if el is not None and wr is not None:
            arm |= seg_dist(P, np.array(el, np.float32), np.array(wr, np.float32)) < 0.16 * shw
            e, w_ = np.array(el, np.float32), np.array(wr, np.float32); tip = w_ + 0.75 * (w_ - e)   # the hand continues past the wrist
            arm |= seg_dist(P, w_, tip) < 0.22 * shw
        if sh is not None and el is not None:
            arm |= seg_dist(P, np.array(sh, np.float32), np.array(el, np.float32)) < 0.16 * shw
    return skin & (yy > hipY) & ~arm

def run(d):
    m = json.load(open(os.path.join(d, "manifest.json"))); H, W = m["height"], m["width"]
    legs = leg_mask(d, m)
    out = np.zeros((H, W, 4), np.uint8); out[..., 3] = np.where(legs, 255, 0)
    Image.fromarray(out).save(os.path.join(d, "legs.webp"), lossless=True)
    # stored as a layer the renderer loads but never draws (not in "order"); kit builds carry it like any layer
    m["layers"] = [l for l in m["layers"] if l["name"] != "legs"] + [{"name": "legs", "file": "legs.webp", "base": "#000000", "Lb": 0.5, "mask": True, "pixels": int(legs.sum())}]
    m.pop("decalMasks", None); json.dump(m, open(os.path.join(d, "manifest.json"), "w"), indent=1)
    print(os.path.basename(d.rstrip("/")), "leg px", int(legs.sum()))

if __name__ == "__main__":
    for d in sys.argv[1:]: run(d)
