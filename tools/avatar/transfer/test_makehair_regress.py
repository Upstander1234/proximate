# Regression test for makehair.py defects found in the masculine hairstyles (2026-12-01 click-through):
#  1. HOLE beside the eye: the glasses-frame test (V < 70 near the eyes) took black hair for frame (masc_afro);
#  2. BACKDROP pixels kept in the head: the gap fill copied the source's light grey backdrop beside the ears
#     (masc_wolf, masc_manbun), the hair mask's anti-aliased outer edge was half backdrop (a white outline on a dark
#     scene) and backdrop pockets between strands stayed opaque (masc_manbun, between bun and crown).
# Measured on each sprite's composited head (top of the sprite to 40 px below the eyes, above the T-shirt collar):
#   eyeband_holes = transparent pixels inside the head silhouette (gaps up to 25 px closed) in the rows of the eyes
#                   +-30 px. The afro hole sat there; see-through gaps between strands sit higher, at the crown.
#   backdrop      = opaque pixels within 30 levels of the backdrop grey the art-brief images were drawn on.
#   tools/avatar/.venv/bin/python tools/avatar/transfer/test_makehair_regress.py [ids...] [--measure]
#   --self-test   rebuilds masc_afro and masc_manbun with the makehair.py from git HEAD (the version with the bugs)
#                 under scratch ids and requires both to FAIL, then deletes them (the test must fire, not only pass)
import os, sys, json, shutil, subprocess, numpy as np, cv2
from PIL import Image
from scipy.ndimage import binary_fill_holes
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
SP = os.path.join(REPO, "src", "avatar", "sprites")
BACKDROP = np.array([229, 229, 228])   # median border colour of every masc_hair_*.png art-brief source
# Measured 2026-12-01: fixed sprites eye-band 6-433 (messy: natural gaps), backdrop 43-55 (eye whites); makehair.py at
# git HEAD (the bugs): afro eye-band 1516, manbun backdrop 289. Limits sit between.
EYEBAND_MAX, BACKDROP_MAX = 800, 120

def measure(sid):
    d = os.path.join(SP, sid); m = json.load(open(os.path.join(d, "manifest.json"))); H, W = m["height"], m["width"]
    comp = Image.new("RGBA", (W, H), (0, 0, 0, 0)); eyes = np.zeros((H, W), bool)
    for n in m["order"]:
        l = next(x for x in m["layers"] if x["name"] == n); im = Image.open(os.path.join(d, l["file"])).convert("RGBA")
        comp.alpha_composite(im)
        if n == "eyes": eyes = np.asarray(im)[..., 3] > 20
    a = np.asarray(comp); er = np.nonzero(eyes.any(1))[0]; a = a[: er.max() + 40]
    op = a[..., 3] > 120
    closed = cv2.morphologyEx(op.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))) > 0
    hole = binary_fill_holes(closed) & ~op; band = np.zeros_like(op); band[max(0, er.min() - 30): er.max() + 30] = True
    near = np.abs(a[..., :3].astype(np.int16) - BACKDROP).max(-1) < 30
    return int((hole & band).sum()), int((op & near).sum())

def run(ids):
    fail = 0
    for sid in ids:
        h, b = measure(sid); bad = h > EYEBAND_MAX or b > BACKDROP_MAX; fail += bad
        print(f"{'FAIL' if bad else 'PASS'} {sid}: eye-band holes {h} (max {EYEBAND_MAX}), backdrop pixels {b} (max {BACKDROP_MAX})")
    return fail

if "--self-test" in sys.argv:
    src = subprocess.run(["git", "-C", REPO, "show", "HEAD:tools/avatar/transfer/makehair.py"], capture_output=True, text=True, check=True).stdout
    old = os.path.join(HERE, "_makehair_head.py"); open(old, "w").write(src)
    inc = os.path.expanduser("~/Desktop/Proximate Art Brief/incoming"); fails = 0
    try:
        for s in ("afro", "manbun"):
            sid = f"masc_selftest_{s}"
            subprocess.run([sys.executable, old, os.path.join(inc, f"masc_hair_{s}.png"), "--id", sid, "--style", "selftest", "--label", "x",
                            "--base", os.path.join(HERE, "..", "bases", "masc.json")], check=True, capture_output=True, cwd=HERE)
            fails += run([sid]) == 1; shutil.rmtree(os.path.join(SP, sid))
    finally:
        os.remove(old)
    print(f"self-test: {fails}/2 old-version sprites caught"); sys.exit(0 if fails == 2 else 1)

ids = [x for x in sys.argv[1:] if not x.startswith("--")] or sorted(x for x in os.listdir(SP) if x.startswith("masc_") and x != "masc_spiky")
fail = run(ids)
print(f"{len(ids) - fail} passed / {fail} failed"); sys.exit(1 if fail and "--measure" not in sys.argv else 0)
