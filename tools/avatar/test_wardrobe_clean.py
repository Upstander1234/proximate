#!/usr/bin/env python3
"""Regression test for the wardrobe base and garment fixes of 2026-12-02.
  * the base's beige garment layer covers only the bra and the briefs (it used to hold the whole torso, so belly, chest and
    thighs showed as pale patches on any skin tone but the default)
  * the base skin layer is the whole body, the flat torso patch is gone
  * the printed scrubs have a shirt (the parser had put it in the trousers layer), plain scrubs and the EMS polos are complete
  * rave and lifeguard carry no leg slivers
  * quarantined (old-system) outfits are not listed in either index
Run: tools/avatar/.venv/bin/python tools/avatar/test_wardrobe_clean.py"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
W = R + "/public/avatars/wardrobe/"
fails = 0
def ok(c, m):
    global fails; print("PASS" if c else "FAIL", m); fails += 0 if c else 1
A = lambda f: np.array(Image.open(W + f).convert("RGBA"))[:, :, 3] > 40
uf = A("underwear/underwear_fill.webp"); us = A("underwear/underwear_skin.webp")
rows = np.where(uf.any(axis=1))[0]
ok(not uf[514:608].any() and not uf[:290].any(), f"underwear garment layer has no belly or neck pixels (rows {rows.min()}-{rows.max()})")
ok(us.sum() > 100000, f"base skin layer is the whole body ({int(us.sum())} px)")
ok(A("body_fill.webp").sum() == 0, "flat torso patch removed")
ok(A("scrubsprint/top_fill.webp").sum() > 30000, "printed scrubs have a shirt")
ok(A("scrubs/top_fill.webp").sum() > 30000, "plain scrubs have a shirt")
ok(A("emsuniform/top_fill.webp").sum() > 25000, "EMS polo is complete")
ok(not A("rave/top_skin.webp")[690:, 140:300].any() and not A("lifeguard/top_skin.webp")[690:, 140:300].any(), "no leg slivers on rave or lifeguard tops")
r0 = subprocess.run([sys.executable, R + "/tools/avatar/fitBottomToBase.py", "loosetee"], capture_output=True, text=True)
ok(r0.returncode == 0, "starter jeans fill matches a fresh fit to the base (" + r0.stdout.strip() + ")")
bad = []
for d in sorted(os.listdir(W := R + "/public/avatars/wardrobe")):
    if os.path.exists(f"{W}/{d}/bottom_fill.webp"):
        rr = subprocess.run([sys.executable, R + "/tools/avatar/smoothBottomOutline.py", d, "check"], capture_output=True, text=True)
        n = int(rr.stdout.split(":")[1].split()[0]) if rr.stdout.strip() else 0
        if n > 3: bad.append((d, n))          # a spike or two is within tolerance; more is a ragged edge
ok(not bad, f"no bottom has a ragged outline ({bad[:4]})")
r = subprocess.run(["node", R + "/tools/avatar/applyQuarantine.mjs", "check"], capture_output=True, text=True, cwd=R)
ok(r.returncode == 0, "old-system outfits are hidden (" + r.stdout.strip() + ")")
print("all passed" if not fails else f"{fails} failed"); sys.exit(1 if fails else 0)
