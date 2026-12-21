#!/usr/bin/env python3
"""Remove leg slivers from a top's own skin layer (rave, lifeguard).

A top's skin layer keeps fragments of the legs of the outfit it was drawn with. The renderer draws top skin above the worn
bottom, so with the starter jeans a rectangle of bare thigh showed on the left leg. Clears the leg zone (x 140-300, y >= 690)
for the named tops; the arms and hands lie outside it. Usage: clearLegSlivers.py check|fix
"""
import os, sys
import numpy as np
from PIL import Image
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/avatars/wardrobe/")
TOPS = ["rave", "lifeguard"]
ZONE = (slice(690, 1024), slice(140, 300))
n = 0
for o in TOPS:
    f = f"{W}{o}/top_skin.webp"
    a = np.array(Image.open(f).convert("RGBA")); z = a[ZONE][:, :, 3] > 0
    if z.any():
        n += 1
        if sys.argv[1] == "fix":
            a[ZONE] = 0; Image.fromarray(a).save(f, "WEBP", lossless=True, exact=True)
print(f"{sys.argv[1]}: {n} tops {'cleared' if sys.argv[1] == 'fix' else 'carry leg slivers'}")
sys.exit(1 if sys.argv[1] == "check" and n else 0)
