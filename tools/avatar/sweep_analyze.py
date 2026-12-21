#!/usr/bin/env python3
"""Detectors for the avatar sweep renders (tools/avatar/sweep.mjs). One defect class, one detector. Compares every
single-item render with _base.png (the blank base in briefs) and reports a ranked defect list.
  specks    : tiny connected components (<=40 px) away from the main body, outside the head
  floating  : large components (>40 px) not touching the main body
  armgap    : a garment's arm pixels disagree with the base arms (rows 300-760, x outside the torso) = base arm visible
              next to a garment arm that sits elsewhere (double arm): overlap of garment-minus-base vs base-minus-garment
  edge      : outer-silhouette roughness (perimeter / sqrt(area) of the item's added pixels)
  neckhue   (UNVALIDATED, not reported): pink/untinted pixels on the neck (rows 215-290) whose hue is far from the skin tone
Run: tools/avatar/.venv/bin/python tools/avatar/sweep_analyze.py SWEEP_DIR  [--json out.json]"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
d = sys.argv[1]
A = lambda f: np.array(Image.open(f).convert("RGBA"))
base = A(f"{d}/_base.png"); ba = base[:, :, 3] > 40
SKIN = np.array([0xe3, 0xb8, 0x9d])
rows = {}
for f in sorted(os.listdir(d)):
    if f.startswith("_") or not f.endswith(".png"): continue
    im = A(f"{d}/{f}"); a = im[:, :, 3] > 40
    added = a & ~ba                                  # pixels the item adds outside the base silhouette
    lab, n = ndi.label(a)
    sizes = ndi.sum(a, lab, range(1, n + 1)) if n else []
    big = int(np.argmax(sizes)) + 1 if n else 0
    # bald render keeps the kit's hair-ink strokes (they sit under hair in play), so count only components below the head
    # and only those the item ADDS: a component that overlaps no base pixel
    below = a.copy(); below[:300] = False
    lab2, n2 = ndi.label(below)
    specks = floating = 0
    for i in range(1, n2 + 1):
        m = lab2 == i; sz = int(m.sum())
        if (m & ba).any() or m.sum() == below.sum(): continue
        if sz <= 40: specks += 1
        else: floating += 1
    la, ln = ndi.label(added)
    ls = ndi.sum(added, la, range(1, ln + 1)) if ln else []
    edge = 0.0
    if added.sum() > 200:
        er = ndi.binary_erosion(added); per = int((added & ~er).sum()); edge = per / np.sqrt(added.sum())
    # arm agreement: items that change the arms region outside the torso column
    arm = np.zeros_like(a); arm[300:760, :] = True
    torso = np.zeros_like(a); torso[:, 150:330] = True
    out = arm & ~torso
    garm = a & out; barm = ba & out
    inter = (garm & barm).sum(); armagree = inter / max(1, barm.sum())
    # neck hue: only meaningful for items that leave the neck bare; clothing at the neck is legitimate
    nk = im[215:290, 190:290]; m = nk[:, :, 3] > 200; hue_bad = 0
    bn = base[215:290, 190:290]; same = (np.abs(nk.astype(int) - bn.astype(int)).sum(axis=2) < 12) & m
    if same.sum() > 0.8 * m.sum():                         # the neck is unchanged by this item: it is the base's own neck
        rgb = nk[:, :, :3][m].astype(float); med = np.median(rgb, axis=0)
        hue_bad = int((np.abs(rgb - med).sum(axis=1) > 90).sum())
    rows[f[:-4]] = dict(specks=specks, floating=floating, edge=round(edge, 2), armagree=round(float(armagree), 3), neckhue=hue_bad, added=int(added.sum()))
if "--json" in sys.argv: json.dump(rows, open(sys.argv[sys.argv.index("--json") + 1], "w"), indent=1)
for k in ("floating", "specks", "edge"):   # neckhue is computed but NOT reported: unvalidated (flags every item), kept for the next pass
    top = sorted(rows.items(), key=lambda kv: -kv[1][k])[:10]
    print(f"\n== {k} (worst 10)"); [print(f"  {n:34s} {r[k]}") for n, r in top if r[k]]
print("\n== arm agreement < 0.8 (items that draw their own arm pose):", sum(1 for r in rows.values() if r['armagree'] < 0.8), "of", len(rows))

# ---- fit gate: which items are acceptable on THIS base, per measured limit (floating pieces, specks, arm agreement).
# Limits: floating 0 and specks <= 10 (the 90th percentile of the first sweep was 10; the median item has 0), arm agreement
# >= 0.8 for garments that have sleeves (top/outer/dress), the same threshold the plan uses for 'agrees with the base arms'.
LIM = dict(floating=0, specks=10, armagree=0.8)
fails = {}
for n, r in rows.items():
    slot = n.rsplit("__", 1)[-1]
    why = []
    if r["floating"] > LIM["floating"]: why.append(f"floating {r['floating']}")
    if r["specks"] > LIM["specks"]: why.append(f"specks {r['specks']}")
    if slot in ("top", "outer", "dress") and r["armagree"] < LIM["armagree"]: why.append(f"arms {r['armagree']}")
    if why: fails[n] = why
print(f"\n== FIT GATE: {len(rows) - len(fails)} pass, {len(fails)} fail of {len(rows)}")
if "--gate-out" in sys.argv: json.dump(fails, open(sys.argv[sys.argv.index("--gate-out") + 1], "w"), indent=1)
