# Regression test for qc.py, built from outfits a person reviewed by eye (review_flags.json, 2026-11-30).
#   .venv/bin/python transfer/test_qc_regress.py      -> exit 1 if any expectation breaks
# Each case is (outfit key, check, expected). A key is looked up in derived/, then in derived/_failed/ (newest copy),
# because failing outfits get moved there; a case whose outfit no longer exists anywhere is reported and skipped.
import os, sys, glob
sys.path.insert(0, os.path.dirname(__file__))
from qc import check
from base import load_base

ROOT = os.path.join(os.path.dirname(__file__), "..", "derived")
CASES = [
    # length gate: labeled long/maxi but not longer, or labeled mini/short but unchanged
    ("polkadress__long", "length", False),     # came out knee length from a floor-length parent
    ("pinkdress__long", "length", False),
    ("denimskirt__maxi", "length", False),     # stopped at the knee
    ("pencilskirt__maxi", "length", False),
    ("leather__long", "length", False),        # shows shorts
    ("teedress__long", "length", False),       # same length as parent
    ("denimmini__mini", "length", False),      # identical to parent
    ("sportyskirt__mini", "length", False),
    # length gate must still pass real length changes
    ("tornshorts__long", "length", True),      # shorts to full pants
    ("pinkdress__short", "length", True),
    ("polkadress__short", "length", True),
    # sleeve warning (not a gate): mismatched undershirt sleeves are marked, matching sleeves are not
    ("cheongsam__longsleeve", "sleeveWarn", True),
    ("pinkdress__longsleeve", "sleeveWarn", True),
    ("greenwrap__longsleeve", "sleeveWarn", False),
]

def find(k):
    d = os.path.join(ROOT, "medic_bun_x_" + k)
    if os.path.isdir(d): return d
    old = sorted(glob.glob(os.path.join(ROOT, "_failed", k + ".*")) + glob.glob(os.path.join(ROOT, "_failed", "medic_bun_x_" + k)))
    return old[-1] if old else None

base = load_base(); bad = skipped = 0
for k, what, want in CASES:
    d = find(k)
    if not d: print("SKIP", k, "(not found)"); skipped += 1; continue
    r = check(d, base)
    got = any("new sleeves differ" in w for w in r["warnings"]) if what == "sleeveWarn" else r["checks"].get(what, {}).get("pass")
    ok = got == want; bad += not ok
    print("ok  " if ok else "FAIL", k, what, "got", got, "want", want)
# an outfit built from a length reference has no variantOf; the length gate must still find its parent by id
# (bug 2026-11-30: reference-built denimskirt__maxi skipped the gate). Simulated by copying the failed variant
# and dropping variantOf.
import json, shutil, tempfile
src = find("denimskirt__maxi"); total = len(CASES) - skipped
if src:
    tmp = tempfile.mkdtemp(dir=ROOT, prefix="_qctest_"); d = os.path.join(tmp, "medic_bun_x_denimskirt__maxi")
    try:
        shutil.copytree(src, d); mp = os.path.join(d, "manifest.json"); m = json.load(open(mp)); m.pop("variantOf", None)
        m["id"] = "medic_bun_x_denimskirt__maxi"; json.dump(m, open(mp, "w"))
        got = check(d, base)["checks"].get("length", {}).get("pass"); ok = got is False; bad += not ok; total += 1
        print("ok  " if ok else "FAIL", "denimskirt__maxi (no variantOf) length got", got, "want False")
    finally: shutil.rmtree(tmp)
else: print("SKIP ref-built length case (not found)"); skipped += 1
print(f"{total - bad} passed, {bad} failed, {skipped} skipped"); sys.exit(1 if bad else 0)
