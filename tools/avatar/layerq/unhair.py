#!/usr/bin/env python3
"""Recover the cloth a reference picture hides under long hair.
  unhair.py REF [--what hair,scarf] [--seed 1] [--box x0,y0,x1,y1[,x2,y2,...];... [--changed]] [--labels NAMES] [--below ROW] [--paint x0,y0,x1,y1,x2,y2,...;...] [--note TEXT] [--edit EDIT.png]      writes layerq/unhaired/NAME.png
FLUX.2 klein (local, Apache-2.0) redraws the reference with the hair cropped short. Only the pixels under the original hair
are taken from that drawing; every other pixel is the original art, so visible cloth does not move. The result is a
stand-in reference for cutout.py. Look at it before using it: what was under the hair is the model's drawing."""
import os, sys
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REMOVE = {"shorts": "Change her red shorts into dark blue denim jeans. Keep her red jacket and red t-shirt exactly as they are, including where they end. ",
          "jewelry": "Take off her necklaces, bracelet and wristwatch, so her neck and wrists are bare. ",
          "belt": "Take off her belt, holster and every pouch, so nothing is strapped over her shirt or sleeves. ",
          "hair": "Remove all of her long hair so that no hair at all hangs in front of or behind her clothes: she has a very short cropped cut. ",
          "scarf": "Take off her scarf completely, so her neck is bare and her coat and top are fully visible. "}
PROMPT = ("Where the {what} was, draw the clothing that was hidden under it, continuing its stripes, seams, collar and folds. "
          "Keep the exact same clothing, colours, pose, body, face, framing, anime art style, clean line art and plain background. Change nothing else.")

def prompt_for(what, note=""):
    """Stripes are only asked for where the hidden cloth may carry them: on a plain top the word makes the model invent some."""
    text = PROMPT.format(what=" and ".join(what))
    if "jewelry" in what:
        text = text.replace("continuing its stripes, seams", "in the same plain fabric with the same seams")
    return "".join(REMOVE[w] for w in what) + text + " " + note

def backdrop(a, px):
    """The plain backdrop as a smooth surface (quadratic in x and y per channel), fitted to the pixels px marks as backdrop."""
    h, w = px.shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); x /= w; y /= h
    terms = np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], -1)
    A, b = terms[px], a[px].astype(np.float32)
    keep = np.ones(len(A), bool)
    for _ in range(4):                                  # sparkles and stray lines are outliers, not backdrop
        coef = np.linalg.lstsq(A[keep][::7], b[keep][::7], rcond=None)[0]
        keep = np.abs(A @ coef - b).max(1) < 8
    return terms @ coef

def paint_out(a, poly):
    """Fill a polygon from the pixels around it. No model: for an accessory over a hem, where a redraw moves the hem too."""
    mask = np.zeros(a.shape[:2], np.uint8); cv2.fillPoly(mask, [np.array(poly, np.int32).reshape(-1, 2)], 1)
    return cv2.inpaint(a, mask, 3, cv2.INPAINT_TELEA)

def composite(src, edit, hair, bg=None, boxes=(), changed_only=False):
    """Original art everywhere except the hair (grown 5 px, for its soft rim and cast shadow), which takes the edited art, as do
    the unlabelled strand ends around it. The edit is first slid onto the original by matching the pixels the hair never touched."""
    zone = cv2.dilate(hair.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    grey = lambda a: cv2.cvtColor(a, cv2.COLOR_RGB2GRAY).astype(np.float32)
    W = np.eye(2, 3, dtype=np.float32)
    _, W = cv2.findTransformECC(grey(src), grey(edit), W, cv2.MOTION_AFFINE,
                                (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), 1 - zone, 5)
    edit = cv2.warpAffine(edit, W, (src.shape[1], src.shape[0]), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    # something the parser has no label for, pointed at by hand: the whole box takes the edit, or (changed) only what the edit
    # clearly redrew there, so the untouched cloth around it keeps its own tone
    redrawn = cv2.morphologyEx((cv2.GaussianBlur(np.abs(src.astype(np.int16) - edit).max(2).astype(np.uint8), (0, 0), 2) > 30).astype(np.uint8),
                               cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    for box in boxes:
        if len(box) > 4:                                     # a polygon x0,y0,x1,y1,x2,y2...: exactly those pixels take the edit
            cv2.fillPoly(zone, [np.array(box, np.int32).reshape(-1, 2)], 1)
            continue
        x0, y0, x1, y1 = box
        zone[y0:y1, x0:x1] |= cv2.dilate(redrawn, np.ones((5, 5), np.uint8))[y0:y1, x0:x1] if changed_only else 1
    # strand ends the parser never labelled: where the edit clearly differs, in a patch that touches the hair
    changed = (cv2.medianBlur(np.abs(src.astype(np.int16) - edit).max(2).astype(np.uint8), 3) > 28).astype(np.uint8)
    changed &= cv2.dilate(hair.astype(np.uint8), np.ones((41, 41), np.uint8))
    n, cc = cv2.connectedComponents(changed & (1 - zone), 8)
    thick = np.zeros(n)                                  # only thin patches: a whole collar or hood the edit redrew is not a strand
    np.maximum.at(thick, cc.ravel(), cv2.distanceTransform(changed & (1 - zone), cv2.DIST_L2, 5).ravel())
    touches = np.zeros(n, bool); touches[cc[cv2.dilate(zone, np.ones((5, 5), np.uint8)) > 0]] = True
    zone |= ((touches & (thick <= 5))[cc] & (changed > 0)).astype(np.uint8)
    zone = cv2.dilate(zone, np.ones((3, 3), np.uint8))
    if bg is not None and bg.sum() > 5000:               # where the edit shows bare backdrop, use the original's own tone
        empty = np.abs(edit - backdrop(edit, bg)).max(2) < 12
        edit = np.where((empty & (zone > 0))[..., None], backdrop(src, bg), edit).clip(0, 255).astype(np.uint8)
    soft = cv2.GaussianBlur(zone.astype(np.float32), (0, 0), 1.0)[..., None]
    return (src * (1 - soft) + edit * soft).round().astype(np.uint8), edit

def draw(src, seed, what, note=""):
    sys.path.insert(0, HERE + "/../transfer")
    import torch
    from edit import pipe
    H, W = src.shape[:2]
    s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
    out = pipe()(image=Image.fromarray(src).resize((Ws, Hs), Image.LANCZOS), prompt=prompt_for(what, note), height=Hs, width=Ws, num_inference_steps=4,
                 guidance_scale=1.0, generator=torch.Generator("cpu").manual_seed(seed)).images[0]
    return np.asarray(out.resize((W, H), Image.LANCZOS).convert("RGB"))

def main():
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    sys.path.insert(0, HERE)
    import cutout as C
    from parse import LABELS
    a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
    name = os.path.splitext(os.path.basename(a[0]))[0]
    out = HERE + "/unhaired"; os.makedirs(out + "/work", exist_ok=True)
    img = C.flat(a[0]); src = np.asarray(img)
    lab = C.labels(img, f"{out}/work/{name}.labels.npy")
    what = opt("--what", "hair").split(",")
    given = opt("--edit", "")
    edit = np.asarray(Image.open(given).convert("RGB")) if given else draw(src, opt("--seed", 1), what, opt("--note", ""))
    hair = np.isin(lab, [LABELS.index(w) for w in opt("--labels", ",".join(what)).split(",") if w])
    hair[:opt("--below", 0)] = False                     # above the chin no cloth is hidden, and a redrawn crop reads as cloth
    boxes = [[int(v) for v in b.split(",")] for b in opt("--box", "").split(";") if b]
    res, moved = composite(src, edit, hair, lab == LABELS.index("bg"), boxes, "--changed" in a)
    far = cv2.dilate(hair.astype(np.uint8), np.ones((31, 31), np.uint8)) == 0
    print("edit differs from the original away from the hair by %.1f grey levels (mean)" % np.abs(moved.astype(int) - src)[far].mean())
    for poly in opt("--paint", "").split(";"):            # a small worn item (a watch): filled in from the art around it
        if poly:
            res = paint_out(res, [int(v) for v in poly.split(",")])
    Image.fromarray(res).save(f"{out}/{name}.png")
    Image.fromarray(edit).save(f"{out}/work/{name}.edit.png")
    print("wrote", f"{out}/{name}.png")

if __name__ == "__main__":
    main()
