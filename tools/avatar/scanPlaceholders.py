# Lists every file under public/assets that is still the flat placeholder card scripts/generate_placeholders.py drew
# before any art existed, and writes src/assets/placeholderArt.json. The game reads that list (assets.js
# isPlaceholderArt) to hide a card instead of showing "PORTRAIT captain male 01" on screen. Rerun after adding art.
#   tools/avatar/.venv/bin/python tools/avatar/scanPlaceholders.py
# The generator is rerun into a temporary folder (its colours are a hash of each file's name) and each shipped file is
# compared with its regenerated card: the share of pixels that differ by more than 24 levels in any channel. Measured
# 2026-12-01 on all 406 same-size pairs: cards still shipped differ on 0-7.5% (font anti-aliasing from another machine),
# the first replaced file on 24% (classic-doll hair layers), so CUTOFF = 0.15 sits in that gap. A file of a different
# size is never a card. (A colour-share heuristic was tried first, 2026-12-01: cards scored 0.59-0.90, a product photo on
# white 0.89, so no threshold separated them.)
import os, sys, json, tempfile, subprocess, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.normpath(os.path.join(HERE, "..", ".."))
ASSETS = os.path.join(REPO, "public", "assets"); OUT = os.path.join(REPO, "src", "assets", "placeholderArt.json")

def regenerate(dst):
    src = open(os.path.join(REPO, "scripts", "generate_placeholders.py")).read()
    src = src.replace('ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "assets")', f"ROOT = {dst!r}", 1)
    assert f"ROOT = {dst!r}" in src, "generate_placeholders.py no longer sets ROOT the expected way"
    # cards for keys the generator no longer lists (campus_officer_* were dropped from its lists but still ship): draw
    # one for every shipped file of a card folder that has no regenerated twin, with that folder's size and tag
    src += f"""
FOLDERS = {{"characters/portraits": (512, 512, "portrait"), "characters/poses": (384, 384, "pose"),
    "characters/expressions": (256, 256, "expression"), "vehicles": (640, 400, "vehicle"), "equipment": (256, 256, "equipment"),
    "emergencies": (1280, 720, "emergency"), "events": (1280, 720, "event"), "icons": (128, 128, "icon"),
    "achievements": (320, 320, "badge"), "ui": (512, 256, "ui")}}
for d, (w, h, tag) in FOLDERS.items():
    for f in sorted(os.listdir(os.path.join({ASSETS!r}, d))):
        if f.endswith(".png") and not os.path.exists(os.path.join(ROOT, d, f)):
            make_placeholder(os.path.join(ROOT, d, f), w, h, f[:-4], tag, force=True)
"""
    p = os.path.join(dst, "_gen.py"); open(p, "w").write(src)
    subprocess.run([sys.executable, p, "--force"], check=True, capture_output=True)

CUTOFF = 0.15
def same(a, b):
    try:
        x, y = Image.open(a).convert("RGBA"), Image.open(b).convert("RGBA")
        if x.size != y.size: return False
        return float((np.abs(np.asarray(x, np.int16) - np.asarray(y, np.int16)).max(-1) > 24).mean()) < CUTOFF
    except Exception:
        return False

with tempfile.TemporaryDirectory() as tmp:
    regenerate(tmp); cards, real = [], 0
    for dp, _, fs in os.walk(tmp):
        for f in fs:
            if not f.endswith(".png"): continue
            rel = os.path.relpath(os.path.join(dp, f), tmp); shipped = os.path.join(ASSETS, rel)
            if not os.path.exists(shipped): continue
            if same(os.path.join(dp, f), shipped): cards.append(rel)
            else: real += 1
cards.sort()
json.dump(cards, open(OUT, "w"), indent=0); open(OUT, "a").write("\n")
print(f"{len(cards)} placeholder cards still shipped, {real} replaced with real art -> {os.path.relpath(OUT, REPO)}")
