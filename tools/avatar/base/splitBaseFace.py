#!/usr/bin/env python3
"""Split the blank base into a tintable skin image and an untinted face-feature image (eyes, lashes, brows, mouth, nose line).
The renderer recolours the skin image to the player's skin tone; recolouring the whole figure turned the green eyes orange.
Features = pixels of the head that differ from the surrounding skin (CIELAB distance to a wide median). In the skin image they are
replaced by the surrounding skin colour.  Usage: splitBaseFace.py BASE.webp OUT_SKIN.webp OUT_FACE.webp [--preview P.png]"""
import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
im = np.array(Image.open(sys.argv[1]).convert("RGBA")); H, W = im.shape[:2]
al = im[:, :, 3] > 200
Y = np.arange(H)[:, None]
head = (Y < 285) & al
rgb = im[:, :, :3]
lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
# wide median of the skin colour with the feature pixels excluded iteratively
skin_lab = np.stack([cv2.medianBlur(lab[:, :, c].astype(np.uint8), 31) for c in range(3)], -1).astype(np.float32)
dist = np.sqrt(((lab - skin_lab) ** 2).sum(2))
fa = np.clip((dist - 9.0) / 7.0, 0, 1) * head                     # feature opacity: strong differences only, soft edges, no dilation
X = np.arange(W)[None, :]
zone = np.zeros((H, W), bool)                                       # eyes with brows, nose, mouth; the ear and jaw line stay in the skin image
for x0, y0, x1, y1 in [(126, 138, 205, 214), (212, 138, 282, 216), (196, 190, 238, 232), (178, 226, 250, 256)]: zone[y0:y1, x0:x1] = True
fa *= zone
fa *= ~ndi.binary_dilation(~al, iterations=3)                       # not the head outline
fb = fa > 0.2
lab_, k = ndi.label(fb)
sz = ndi.sum(fb, lab_, range(1, k + 1)); keep = np.isin(lab_, [i + 1 for i, s_ in enumerate(sz) if s_ >= 12])
fa = fa * keep
feat = ndi.binary_dilation(fa > 0.2, iterations=1)
face = im.copy(); face[:, :, 3] = (fa * im[:, :, 3]).round().astype(np.uint8)
skin = im.copy()
fill = cv2.inpaint(np.ascontiguousarray(rgb), (feat * 255).astype(np.uint8), 5, cv2.INPAINT_TELEA)
skin[:, :, :3] = np.where(feat[:, :, None], fill, rgb)
Image.fromarray(skin).save(sys.argv[2], "WEBP", lossless=True, exact=True)
Image.fromarray(face).save(sys.argv[3], "WEBP", lossless=True, exact=True)
if "--preview" in sys.argv:
    bg = Image.new("RGBA", (W, H), (25, 32, 40, 255)); f = Image.fromarray(face); s = Image.fromarray(skin)
    a = bg.copy(); a.alpha_composite(f)
    b = bg.copy(); b.alpha_composite(s)
    S = Image.new("RGB", (540 * 2, 560)); S.paste(a.convert("RGB").crop((90, 20, 360, 300)).resize((540, 560), Image.LANCZOS), (0, 0)); S.paste(b.convert("RGB").crop((90, 20, 360, 300)).resize((540, 560), Image.LANCZOS), (540, 0)); S.save(sys.argv[sys.argv.index("--preview") + 1])
print("feature px", int(feat.sum()))
