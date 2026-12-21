#!/usr/bin/env python3
"""Regression test for the composed kit layers (public/avatars/kit).

Each check comes from a defect seen in the character creator (2026-12-02):
  * a zero-byte layer file (a disk-full write truncated kit_messybun_flightsuit_g/bottom.webp)
  * glasses layers carried body-outline fragments down to the knees (dashed marks beside the hips)
  * ink dashes floating over opaque cloth, and black blobs of ink where hair strands used to be
  * a cyan hair-accessory streak left inside a blazer and a polka-dot dress
  * a radial star / gray wedge painted into the gap between the hanging arm and the torso
  * body layers that disagree with the same outfit under other hairstyles (a ghost arm, 6700 extra px)
Run: tools/avatar/.venv/bin/python tools/avatar/test_kit_clean.py
"""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable
ROOT = os.path.abspath(os.path.join(HERE, "../.."))
fails = 0


def ok(c, m):
    global fails
    print("PASS" if c else "FAIL", m)
    fails += 0 if c else 1


zero = [os.path.join(dp, f) for dp, _, fs in os.walk(os.path.join(ROOT, "public/avatars")) for f in fs if f.endswith(".webp") and os.path.getsize(os.path.join(dp, f)) == 0]
ok(not zero, f"no zero-byte webp layers ({zero[:3]})")
for script, what in [("polishKit.py", "no stray glasses/ink pixels, no cyan streaks"),
                     ("consensusRepair.py", "every outfit's body layers agree across hairstyles"),
                     ("eraseArmGap.py", "no fake fill in the arm gap")]:
    args = [PY, os.path.join(HERE, script), "check"] + (["--min", "1"] if script == "consensusRepair.py" else [])
    r = subprocess.run(args, capture_output=True, text=True)
    ok(r.returncode == 0, f"{what} ({r.stdout.strip().splitlines()[-1] if r.stdout.strip() else r.stderr[-120:]})")
print("all passed" if not fails else f"{fails} failed")
sys.exit(1 if fails else 0)
