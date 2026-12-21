#!/usr/bin/env python3
"""Remove the broken outline (dotted halo) and stray fragments around the head and shoulders of the base render, keeping the body untouched.
The body silhouette is the largest alpha component after a morphological opening (thin dotted lines and specks vanish under the opening);
every pixel farther than --margin px from that silhouette becomes transparent. Reports how many pixels were removed.
  clean_halo.py IN.png OUT.png [--margin 3] [--open 7]"""
import sys, numpy as np, cv2
from PIL import Image
a = sys.argv[1:]; mg = int(a[a.index("--margin") + 1]) if "--margin" in a else 3; op = int(a[a.index("--open") + 1]) if "--open" in a else 7
im = np.asarray(Image.open(a[0]).convert("RGBA")).copy(); al = im[..., 3] > 10
core = cv2.morphologyEx(al.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (op, op)))
n, cc, st, _ = cv2.connectedComponentsWithStats(core, 8); keep = cc == (1 + int(st[1:, 4].argmax()))
near = cv2.dilate(keep.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * mg + 1, 2 * mg + 1))) > 0
rm = al & ~near; im[rm] = 0; Image.fromarray(im).save(a[1]); print("removed", int(rm.sum()), "px in", int(cv2.connectedComponents(rm.astype(np.uint8), connectivity=8)[0] - 1), "pieces")
# second pass (--straps): thin dark strap remnants inside the old underwear area (not the silhouette outline) are inpainted from the surrounding skin
if "--straps" in a:
    import os
    R = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + "/../../..")
    im = np.asarray(Image.open(a[1]).convert("RGBA")).copy(); H, W = im.shape[:2]; uw = np.zeros((H, W), np.uint8)
    for n_ in ("fill", "line"):
        f = f"{R}/public/avatars/wardrobe/underwear/underwear_{n_}.webp"
        if os.path.exists(f): uw |= (np.asarray(Image.open(f).convert("RGBA").resize((W, H)))[..., 3] > 10).astype(np.uint8)
    sil = cv2.erode((im[..., 3] > 200).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0                      # keep the outline itself
    g = cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2GRAY); bh = cv2.morphologyEx(g, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    m = ((bh > 9) & sil).astype(np.uint8); m[: int(H * 0.25)] = 0; m[int(H * 0.34):] = 0                      # shoulder and neck rows only (the face keeps its lines)
    n_, cc_, st_, _ = cv2.connectedComponentsWithStats(m, 8)                                                   # strap remnants are short broken strokes; long continuous lines (collarbone) stay
    for i_ in range(1, n_):
        if max(st_[i_, 2], st_[i_, 3]) > 70: m[cc_ == i_] = 0
    m = cv2.dilate(m, np.ones((3, 3), np.uint8)); rgb = cv2.inpaint(np.ascontiguousarray(im[..., :3]), m, 3, cv2.INPAINT_TELEA); im[..., :3] = np.where(m[..., None] > 0, rgb, im[..., :3])
    Image.fromarray(im).save(a[1]); print("strap pixels inpainted", int(m.sum()))
# --patch x0,y0,x1,y1 (repeatable): inpaint the smudge inside that box (pixels deviating from the local median), for one-off leftovers of the old art
for i_, t_ in enumerate(a):
    if t_ == "--patch":
        x0, y0, x1, y1 = map(int, a[i_ + 1].split(",")); im = np.asarray(Image.open(a[1]).convert("RGBA")).copy(); lb_ = cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
        md_ = cv2.cvtColor(cv2.medianBlur(np.ascontiguousarray(im[..., :3]), 31), cv2.COLOR_RGB2LAB).astype(np.float32); dv_ = np.abs(lb_ - md_).sum(2)
        m_ = np.zeros(dv_.shape, np.uint8); m_[y0:y1, x0:x1] = (dv_[y0:y1, x0:x1] > 3).astype(np.uint8); m_ = cv2.dilate(m_, np.ones((3, 3), np.uint8))
        im[..., :3] = cv2.inpaint(np.ascontiguousarray(im[..., :3]), m_, 4, cv2.INPAINT_TELEA); Image.fromarray(im).save(a[1]); print("patched", int(m_.sum()), "px in", (x0, y0, x1, y1))
