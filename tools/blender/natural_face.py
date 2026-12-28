# The female player's head was built drawn toward the old 2D figure (large eyes, small nose, pointed chin).
# This gives the exported player model the patient's unaltered CC0 MakeHuman head, eyes and brows, by
# rewriting vertex positions and normals in place, so nothing else in the file (outfit masks, shape keys,
# skin weights) changes and it needs no source folder.
#   python tools/blender/natural_face.py            (needs numpy; rewrites public/models/player_f.glb)
# patient_mh.py no longer applies those face shapes, so a full rebuild comes out natural without this.
import json
import os
import struct

import numpy as np

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models")


def read(name):
    raw = bytearray(open(os.path.join(MODELS, name), "rb").read())
    n = struct.unpack_from("<I", raw, 12)[0]
    return raw, json.loads(raw[20:20 + n]), 28 + n


def view(raw, doc, start, index, width):
    """An accessor's floats, as a writable window on the file's bytes."""
    a = doc["accessors"][index]
    v = doc["bufferViews"][a["bufferView"]]
    assert a["componentType"] == 5126 and v.get("byteStride", width * 4) == width * 4
    return np.frombuffer(raw, "<f4", a["count"] * width, start + v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, width)


def meshes(raw, doc, start):
    out = {}
    for node in doc["nodes"]:
        if "mesh" not in node:
            continue
        for k, p in enumerate(doc["meshes"][node["mesh"]]["primitives"]):
            at = p["attributes"]
            out[(node["name"], k)] = {
                "pos": view(raw, doc, start, at["POSITION"], 3),
                "nrm": view(raw, doc, start, at["NORMAL"], 3),
                "uv": view(raw, doc, start, at["TEXCOORD_0"], 2) if "TEXCOORD_0" in at else None,
                "acc": doc["accessors"][at["POSITION"]],
            }
    return out


def height(doc, name):
    parent = {c: i for i, n in enumerate(doc["nodes"]) for c in n.get("children", [])}
    i = next(i for i, n in enumerate(doc["nodes"]) if n.get("name") == name)
    y = 0.0
    while i is not None:
        y += doc["nodes"][i].get("translation", [0, 0, 0])[1]
        i = parent.get(i)
    return y


praw, pdoc, pstart = read("player_f.glb")
qraw, qdoc, qstart = read("patient_f.glb")
player, patient = meshes(praw, pdoc, pstart), meshes(qraw, qdoc, qstart)
neck, head = height(pdoc, "Neck"), height(pdoc, "Head")
for key, m in player.items():
    name = key[0]
    if name not in ("body", "eyes", "brows", "pupils", "lids"):
        continue
    src = patient[key]
    if name == "body":  # the patient's covered skin is left out, so match by texture coordinate
        at = {(round(float(u), 4), round(float(v), 4)): i for i, (u, v) in enumerate(src["uv"])}
        pairs = [(i, at.get((round(float(u), 4), round(float(v), 4)))) for i, (u, v) in enumerate(m["uv"])]
    else:  # the same mesh, vertex for vertex
        assert len(m["pos"]) == len(src["pos"]), name
        pairs = [(i, i) for i in range(len(m["pos"]))]
    moved = 0
    for i, j in pairs:
        if j is None:
            continue
        t = min(1.0, max(0.0, (float(m["pos"][i][1]) - neck) / (head - neck))) if name == "body" else 1.0
        if t == 0 or (name == "body" and np.linalg.norm(src["pos"][j] - m["pos"][i]) > 0.06):
            continue
        t = t * t * (3 - 2 * t)
        m["pos"][i] += (src["pos"][j] - m["pos"][i]) * t
        n = m["nrm"][i] * (1 - t) + src["nrm"][j] * t
        m["nrm"][i] = n / (np.linalg.norm(n) or 1)
        moved += 1
    m["acc"]["min"], m["acc"]["max"] = m["pos"].min(0).tolist(), m["pos"].max(0).tolist()
    print(name, key[1], "moved", moved, "of", len(m["pos"]))

# The bounds live in the JSON chunk: rewrite it at the same length (padded with spaces) if it still fits.
body = json.dumps(pdoc, separators=(",", ":")).encode()
room = pstart - 28
if len(body) <= room:
    praw[20:20 + room] = body + b" " * (room - len(body))
    out = praw
else:
    body += b" " * (-len(body) % 4)
    tail = bytes(praw[20 + room:])
    out = bytearray(praw[:12]) + struct.pack("<I", len(body)) + praw[16:20] + body + tail
    struct.pack_into("<I", out, 8, len(out))
open(os.path.join(MODELS, "player_f.glb"), "wb").write(bytes(out))
