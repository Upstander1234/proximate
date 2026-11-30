# Fill small see-through holes inside a hair layer (speckle left by matting dense curls, e.g. afros), by inpainting
# them from the surrounding hair. Only holes fully enclosed by hair and smaller than --max-frac of the hair area are
# filled, so the open face/neck gap is never touched. Writes hair.webp in place after backing it up to hair.orig.webp.
#   .venv/bin/python transfer/fillhairholes.py ../../src/avatar/sprites/medic_afro_s1 [--max-frac 0.01] [--dry]
import argparse, os, shutil, numpy as np, cv2
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser(); ap.add_argument("dirs", nargs="+"); ap.add_argument("--max-frac", type=float, default=0.01)
ap.add_argument("--dry", action="store_true"); ap.add_argument("--close", type=int, default=2); a = ap.parse_args()
for d in a.dirs:
    p = os.path.join(d, "hair.webp"); im = np.array(Image.open(p).convert("RGBA"))
    solid = im[..., 3] > 128
    closed = ndimage.binary_closing(solid, iterations=a.close)          # bridge hairline gaps so speckle reads as enclosed
    holes = ndimage.binary_fill_holes(closed) & ~solid
    lab, n = ndimage.label(holes); area = solid.sum()
    sizes = ndimage.sum(holes, lab, range(1, n + 1)) if n else []
    keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s < a.max_frac * area])
    print(f"{os.path.basename(d)}: {int(keep.sum())} px in {int(sum(1 for s in sizes if s < a.max_frac*area))} holes filled ({keep.sum()/area:.1%} of hair)")
    if a.dry or not keep.any(): continue
    rgb = cv2.inpaint(im[..., :3].copy(), keep.astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA)
    out = im.copy(); out[keep, :3] = rgb[keep]; out[keep, 3] = 255
    bak = os.path.join(d, "hair.orig.webp")
    if not os.path.exists(bak): shutil.copy(p, bak)
    Image.fromarray(out).save(p, lossless=True)
