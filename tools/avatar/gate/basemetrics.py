"""Measurable defect metrics for a body-base layer (RGBA 479x1024). Used by base_gate.py (the lock) and for calibration
against the old kit skin. Every metric is a count of pixels or components so a threshold has a unit.
  components  : connected pieces of alpha>40 (a clean base is 1)
  holes       : enclosed transparent holes inside the silhouette (a skin layer has none)
  spikes      : boundary pixels with <=2 opaque 8-neighbours (1 px whiskers)
  rough       : boundary length / boundary length of the same mask blurred (sigma 3); 1.0 = perfectly smooth
  dark        : opaque pixels darker than a line colour (max channel < 70) = stray ink
  blotch      : px in blobs (>=40 px) whose Lab colour differs by dE>6 from the local (sigma 10) mean = patches and flecks
  hue_out     : opaque px whose hue is >10 deg from the skin median = untinted or pink residue
  ghost       : strongest horizontal edge (mean |dL| across a row, rows 400-700 of the torso) = ghost garment seam"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage import color

def load(path): return np.array(Image.open(path).convert("RGBA"))

def metrics(im, mask_rows=(0, 1024)):
    a = im[:, :, 3] > 40
    rgb = im[:, :, :3].astype(float) / 255
    lab = color.rgb2lab(rgb)
    m = {}
    lab_, n = ndi.label(a, structure=np.ones((3, 3))); m["components"] = n
    filled = ndi.binary_fill_holes(a); m["holes"] = int((filled & ~a).sum())
    nb = ndi.convolve(a.astype(int), np.ones((3, 3), int), mode="constant") - a
    edge = a & ~ndi.binary_erosion(a)
    m["spikes"] = int((edge & (nb <= 2)).sum())
    sm = ndi.gaussian_filter(a.astype(float), 3) > 0.5
    pe = lambda x: int((x & ~ndi.binary_erosion(x)).sum())
    m["rough"] = round(pe(a) / max(1, pe(sm)), 3)
    solid = im[:, :, 3] > 200
    m["dark"] = int((solid & (rgb.max(axis=2) < 70 / 255)).sum())
    # blotch: deviation from the local mean colour inside the eroded silhouette (so the edge does not count)
    inner = ndi.binary_erosion(solid, iterations=6)
    w = ndi.gaussian_filter(inner.astype(float), 10) + 1e-6
    loc = np.stack([ndi.gaussian_filter(lab[:, :, i] * inner, 10) / w for i in range(3)], axis=2)
    de = np.sqrt(((lab - loc) ** 2).sum(axis=2)) * inner
    bl, nbl = ndi.label(de > 6)
    sizes = ndi.sum(de > 6, bl, range(1, nbl + 1)) if nbl else []
    m["blotch"] = int(sum(s for s in sizes if s >= 40))
    hue = np.degrees(np.arctan2(lab[:, :, 2], lab[:, :, 1]))
    ch = np.hypot(lab[:, :, 1], lab[:, :, 2])
    ok = inner & (ch > 4)
    med = np.median(hue[ok]) if ok.any() else 0
    m["hue_out"] = int((ok & (np.abs(hue - med) > 10)).sum())
    row = np.abs(np.diff(lab[:, :, 0], axis=0)) * inner[1:]
    prof = row.sum(axis=1) / np.maximum(1, inner[1:].sum(axis=1))
    m["ghost"] = round(float(prof[400:700].max()), 2)
    return m
if __name__ == "__main__":
    import sys, json
    for p in sys.argv[1:]: print(p, json.dumps(metrics(load(p))))
