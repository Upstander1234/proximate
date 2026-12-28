"""Rewrite the camisole's hide mask in the shipped player models, by the rule in underlayer.py, without a
rebake. Only base_0's second UV changes. Running it twice changes nothing.

    python3 tools/blender/fix_underlayer_mask.py
"""
import json
import os
import struct

import numpy as np

from underlayer import front_bits

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "..", "..", "public", "models")
TYPES = {5123: np.uint16, 5125: np.uint32, 5126: np.float32}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}


def fix(path, outfits):
    data = bytearray(open(path, "rb").read())
    size = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20:20 + size])
    start = 20 + size + 8

    def view(i):  # a writable view of accessor i inside the file
        a = gltf["accessors"][i]
        bv = gltf["bufferViews"][a["bufferView"]]
        dtype, n = np.dtype(TYPES[a["componentType"]]), SIZES[a["type"]]
        stride = bv.get("byteStride", dtype.itemsize * n)
        offset = start + bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        raw = np.frombuffer(data, np.uint8, stride * (a["count"] - 1) + dtype.itemsize * n, offset)
        return np.ndarray((a["count"], n), dtype, raw, strides=(stride, dtype.itemsize))

    def prims(node):
        return gltf["meshes"][node["mesh"]]["primitives"]

    def positions(p):  # glTF is y up with the front at +z
        v = view(p["attributes"]["POSITION"]).astype(float)
        return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)

    meshes = [n for n in gltf["nodes"] if "mesh" in n]
    tops = {}
    for name in outfits:
        tris = [positions(p)[view(p["indices"]).ravel().astype(int)].reshape(-1, 3, 3)
                for n in meshes if n["name"].startswith(f"G_{name}_") for p in prims(n)]
        tops[name] = np.concatenate(tris)
    (camisole,) = prims(next(n for n in meshes if n["name"] == "base_0"))
    everywhere, bits, front = front_bits(positions(camisole), outfits, tops)
    uv = view(camisole["attributes"]["TEXCOORD_1"])
    mask = np.round(uv[:, 0]).astype(np.int64)
    mask[front] = bits
    mask |= everywhere
    changed = int((mask != np.round(uv[:, 0])).sum())
    uv[:, 0] = mask
    open(path, "wb").write(data)
    print(os.path.basename(path), "camisole points changed:", changed)


if __name__ == "__main__":
    with open(os.path.join(HERE, "outfits.json")) as f:
        spec = json.load(f)
    for sex in "fm":
        fix(os.path.join(MODELS, f"player_{sex}.glb"), spec)
