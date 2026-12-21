#!/usr/bin/env python3
"""One command for every outfit: cut, fit, run all the checks, and write a picture sheet and a results table.
  run_outfits.py OUT_DIR [name ...]      (default: every picture in src/assets/avatar-src/outfits)
Nothing here writes into public/ or the game."""
import os, sys, glob, subprocess, hashlib
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.abspath(HERE + "/../../../src/assets/avatar-src/outfits")
DRESSES = {"pink_dress", "polka_dress_bob"}

def run(*args):
    env = dict(os.environ, HF_HUB_OFFLINE="1")
    p = subprocess.run([sys.executable, *args], capture_output=True, text=True, env=env)
    return p.returncode, p.stdout, p.stderr

def main():
    out = os.path.abspath(sys.argv[1]); os.makedirs(out + "/work", exist_ok=True)
    names = sys.argv[2:] or sorted(os.path.splitext(os.path.basename(f))[0] for f in glob.glob(ART + "/*.jpg"))
    table, tiles = [], []
    for name in names:
        ref, cls, work = f"{ART}/{name}.jpg", "dress" if name in DRESSES else "upper", out + "/work"
        clear = f"{HERE}/unhaired/{name}.png"                    # unhair.py's stand-in, where hair or a scarf hid the cloth
        ref = clear if os.path.exists(clear) else ref
        code, text, err = run(HERE + "/cutout.py", cls, ref, work)
        if code:
            table.append(f"{name}: cutout.py CRASHED {err.strip().splitlines()[-1]}"); continue
        fails = []
        cut_qc = next(l for l in text.splitlines() if l.startswith("QC "))
        fails += [k.strip(" '{") for k, v in (p.split(":") for p in cut_qc[3:].strip("{}").split(",")) if int(v)]
        for script, args in (("edge_qc.py", [ref, f"{work}/{name}__{cls}.png", f"{work}/{name}.labels.npy", f"{work}/{name}.marked.png"]),
                             ("strict_qc.py", [ref, work, cls])):
            code, text, err = run(f"{HERE}/{script}", *args)
            if code not in (0, 1) or ("VERDICT" not in text and "STRICT" not in text):
                fails.append(script + " CRASHED"); continue
            fails += [l.split(":")[0].split()[1] for l in text.splitlines() if l.startswith("FAIL")]
        digest = hashlib.sha1(open(f"{work}/{name}__{cls}.png", "rb").read()).hexdigest()[:10]
        table.append(f"{name}: {'FAILS ' + ', '.join(fails) if fails else 'no check fails (needs eyes)'}  [{digest}]")
        print(table[-1], flush=True)
        im = Image.open(f"{work}/view.png").convert("RGB"); im.thumbnail((640, 430))
        d = ImageDraw.Draw(im); d.rectangle((0, 0, 160, 14), fill=(255, 255, 0)); d.text((3, 1), name, fill=(0, 0, 0))
        tiles.append(im)
    open(out + "/results.txt", "w").write("\n".join(table) + "\n")
    for n in range(0, len(tiles), 8):
        sheet = Image.new("RGB", (1300, (len(tiles[n:n + 8]) + 1) // 2 * 440), (255, 255, 255))
        for i, t in enumerate(tiles[n:n + 8]):
            sheet.paste(t, ((i % 2) * 655, (i // 2) * 440))
        sheet.save(f"{out}/sheet{n // 8 + 1}.png")

if __name__ == "__main__":
    main()
