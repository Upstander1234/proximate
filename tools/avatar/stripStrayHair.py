#!/usr/bin/env python3
"""Remove hair-layer fragments that are not connected to the main hair mass.

The default player sprite (src/avatar/sprites/medic) shipped with five stray hair-coloured shards on the torso and
hem (cut out of the original art's hair, where strands crossed the uniform). Re-tinted to the player's hair color they
read as red stains on a white tee. This keeps only the largest connected component of the layer.

  stripStrayHair.py check <hair.webp> ...    exit 1 if any layer has fragments (reports them)
  stripStrayHair.py shards-check|shards-fix <hair.webp> ...   only the neck/chest/hem box (styles with separate parts)
  stripStrayHair.py fix   <hair.webp> ...    rewrite in place (lossless webp); use git to recover the original
Only for layers whose hair is ONE mass (single connected shape). Twin-tail or braid sprites have legitimately
separate pieces; do not run this on those."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

MIN_PX = 20

def strays(a):
    lab, n = ndi.label(a[..., 3] > 20)
    if n < 2:
        return lab, []
    sizes = ndi.sum(a[..., 3] > 20, lab, range(1, n + 1))
    big = int(sizes.argmax()) + 1
    return lab, [(i + 1, int(s)) for i, s in enumerate(sizes) if i + 1 != big and s >= 1]

def shards(a):
    """Torso shards: small fragments off the main mass inside the neck/chest/hem box where the source art's hair strands
    crossed the uniform (same place in every kit). Safe for styles with legitimately separate pieces (tails, buns, braid
    ends sit outside this box or are connected)."""
    lab, n = ndi.label(a[..., 3] > 20)
    if n < 2:
        return lab, []
    sizes = ndi.sum(a[..., 3] > 20, lab, range(1, n + 1)); big = int(sizes.argmax()) + 1
    out = []
    for i, sl in enumerate(ndi.find_objects(lab)):
        if i + 1 == big or sizes[i] >= 5000:
            continue
        cx = (sl[1].start + sl[1].stop) / 2; y0 = sl[0].start
        if 140 <= cx <= 370 and 175 <= y0 <= 600:
            out.append((i + 1, int(sizes[i])))
    return lab, out

def main(mode, files):
    bad = 0
    for f in files:
        a = np.array(Image.open(f).convert("RGBA"))
        lab, st = (shards(a) if mode.startswith("shards") else strays(a))
        if not st:
            print("clean", f); continue
        bad += 1
        print(f"{len(st)} stray fragments ({sum(s for _, s in st)} px)", f)
        if mode in ("fix", "shards-fix"):
            for i, _ in st:
                a[lab == i] = 0
            Image.fromarray(a).save(f, lossless=True, quality=100, method=6)
    return 1 if (bad and mode in ("check", "shards-check")) else 0

if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("check", "fix", "shards-check", "shards-fix"):
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1], sys.argv[2:]))
