#!/usr/bin/env python3
"""Regression: single-mass hair layers (half-up bun) must have no disconnected fragments. Before the fix the
default player showed hair-coloured stains on the shirt hem and chest. Also proves the checker catches them."""
import glob, sys, subprocess, tempfile, os
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from stripStrayHair import strays, shards

files = glob.glob(os.path.join(here, "../../public/avatars/kit/kit_halfup_*/hair.webp")) + [os.path.join(here, "../../src/avatar/sprites/medic/hair.webp")]
dirty = [f for f in files if strays(np.array(Image.open(f).convert("RGBA")))[1]]
# neck/chest/hem shards must be gone from every kit hair layer (same box in every style)
kits = glob.glob(os.path.join(here, "../../public/avatars/kit/*/hair.webp"))
dirty_kits = [f for f in kits if shards(np.array(Image.open(f).convert("RGBA")))[1]]
print(f"{len(kits)} kit hair layers, {len(dirty_kits)} with torso shards")
# the detector must fire on a layer with a shard
a = np.array(Image.open(files[0]).convert("RGBA")); a[900:930, 20:60] = (200, 30, 40, 255)
fires = bool(strays(a)[1])
print(f"{len(files)} layers, {len(dirty)} with stray fragments; detector fires on seeded shard: {fires}")
b = np.array(Image.open(kits[0]).convert("RGBA")); b[560:600, 320:350] = (200, 30, 40, 255)
fires2 = bool(shards(b)[1])
print("shard detector fires on seeded hem shard:", fires2)
bald = np.array(Image.open(os.path.join(here, "../../src/avatar/sprites/masc_bald/hair.webp")).convert("RGBA"))
bald_ok = int((bald[..., 3] > 20).sum()) == 0
print("masc_bald has no hair pixels (a red patch used to show on the scalp):", bald_ok)
sys.exit(0 if bald_ok and not dirty and not dirty_kits and fires and fires2 else 1)
