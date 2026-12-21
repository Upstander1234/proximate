#!/usr/bin/env python3
"""The base lock. A base is locked only if every measured defect count is inside its limit, and once locked its files
are hash-pinned, so no later script can change the base silently (this is how the pink band, flecks and ghost seams
got in: every tool rewrote the base and nothing re-checked it).
  base_gate.py check [DIR]   print metrics and PASS/FAIL per limit (DIR default public/avatars/base)
  base_gate.py lock  [DIR]   write DIR/base.lock.json only if every limit passes
  base_gate.py verify [DIR]  fail if a base file no longer matches the lock
Limits are measured, not tuned: the first group is zero by definition (a base is one clean piece), the second is 'no
worse than the old kit base' (measured 2026-12-02: blotch 6301, ghost 1.18, kit rough 1.45, so a clean base must beat it).
hue_out is reported but not gated: shading legitimately moves hue a little, and there is no reference of 'perfect' yet.
"""
import sys, os, json, hashlib
sys.path.insert(0, os.path.dirname(__file__))
from basemetrics import load, metrics
R = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
FILES = ["base_skin.webp", "base_face.webp", "base.webp", "manifest.json"]
LIMITS = {"components": 1, "spikes": 5, "rough": 1.06, "dark": 10, "blotch": 6000, "ghost": 1.2}
def check(d):
    m = metrics(load(os.path.join(d, "base_skin.webp")))
    res = {k: (m[k], lim, m[k] <= lim) for k, lim in LIMITS.items()}
    return m, res
def sha(d): return {f: hashlib.sha256(open(os.path.join(d, f), "rb").read()).hexdigest() for f in FILES if os.path.exists(os.path.join(d, f))}
if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"; d = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else R + "/public/avatars/base"
    if cmd in ("check", "lock"):
        m, res = check(d)
        for k, (v, lim, ok) in res.items(): print("PASS" if ok else "FAIL", f"{k}: {v} (limit {lim})")
        print("info hue_out:", m["hue_out"], "holes:", m["holes"])
        good = all(ok for _, _, ok in res.values())
        if cmd == "lock":
            if not good: print("not locked: the base has defects"); sys.exit(1)
            json.dump({"files": sha(d), "metrics": m}, open(d + "/base.lock.json", "w"), indent=1); print("locked")
        else: sys.exit(0 if good else 1)
    elif cmd == "verify":
        lk = d + "/base.lock.json"
        if not os.path.exists(lk): print("FAIL base is not locked"); sys.exit(1)
        want = json.load(open(lk))["files"]; got = sha(d)
        bad = [f for f in want if want[f] != got.get(f)]
        print("FAIL changed since lock: " + ", ".join(bad) if bad else "PASS base matches its lock"); sys.exit(1 if bad else 0)
