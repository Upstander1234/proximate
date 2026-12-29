# Eyelashes for the built adult bodies, added to the exported GLBs (needs numpy only; patient_mh.py and
# npc.py run it on what they write).
#   python tools/blender/lashes.py [file.glb ...]     (default: every player_, patient_ and npc_ body)
# The lid margin is read off each file: where the eyeball stops showing past the skin, seen from the front.
# Lashes are tapered strips at real size (upper 7 to 10 mm, lower 4 to 6 mm), one strip standing for two
# or three real lashes.
#   player_, patient_: a "lashes" mesh (MH_Lash) for open eyes, and lashes along the closed lids' line.
#   npc_: added into the pupils mesh, so a person in the crowd costs no extra draw call.
# A file that already has them is left alone.
import json
import math
import os
import random
import struct
import sys

import numpy as np

MODELS = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models"))
FLOAT, TYPES = 5126, {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
DTYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, FLOAT: np.float32}

# (strands per eye, length m at the inner corner, middle and outer corner, width at the root m,
#  direction at the root, direction at the tip) with y up and z out of the face.
UPPER = (48, (0.0065, 0.0095, 0.0090), 0.00034, (-0.05, 1.0), (0.72, 0.70))
LOWER = (24, (0.0028, 0.0042, 0.0036), 0.00014, (-0.40, 0.92), (-0.75, 0.66))
CLOSED = (48, UPPER[1], 0.00030, (-0.75, 0.66), (-0.35, 0.94))  # shut: the upper lashes rest over the lower lid


class Glb:
    def __init__(self, path):
        raw = open(path, "rb").read()
        n = struct.unpack_from("<I", raw, 12)[0]
        self.path, self.doc = path, json.loads(raw[20:20 + n])
        self.bin = bytearray(raw[28 + n:])

    def read(self, i):
        acc = self.doc["accessors"][i]
        view = self.doc["bufferViews"][acc["bufferView"]]
        dt, k = DTYPES[acc["componentType"]], TYPES[acc["type"]]
        off = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        step = view.get("byteStride", dt().itemsize * k)
        rows = np.frombuffer(bytes(self.bin[off:off + step * (acc["count"] - 1) + dt().itemsize * k]), np.uint8)
        at = np.arange(acc["count"])[:, None] * step + np.arange(dt().itemsize * k)
        return rows[at].reshape(-1).view(dt).reshape(acc["count"], k)

    def add(self, data, like=None, kind=None, component=None, target=34962):
        """Append an array as a new accessor; its type is copied from the accessor `like` or given."""
        src = self.doc["accessors"][like] if like is not None else {"type": kind, "componentType": component}
        data = np.ascontiguousarray(data, DTYPES[src["componentType"]])
        self.bin += b"\0" * (-len(self.bin) % 4)
        self.doc["bufferViews"].append({"buffer": 0, "byteOffset": len(self.bin), "byteLength": data.nbytes, "target": target})
        self.bin += data.tobytes()
        acc = {"bufferView": len(self.doc["bufferViews"]) - 1, "componentType": src["componentType"],
               "count": len(data), "type": src["type"]}
        if src.get("normalized"):
            acc["normalized"] = True
        if src["componentType"] == FLOAT:
            acc["min"], acc["max"] = np.atleast_1d(data.min(0)).tolist(), np.atleast_1d(data.max(0)).tolist()
        self.doc["accessors"].append(acc)
        return len(self.doc["accessors"]) - 1

    def node(self, name):
        return next((n for n in self.doc["nodes"] if "mesh" in n and n.get("name", "").split(".")[0] == name), None)

    def prim(self, name, material=None):
        node = self.node(name)
        if node is None:
            return None
        for p in self.doc["meshes"][node["mesh"]]["primitives"]:
            if material is None or self.doc["materials"][p["material"]]["name"].split(".")[0] == material:
                return p
        return None

    def extend(self, prim, pos, nrm, faces):
        """Add triangles to a primitive; other attributes repeat its first vertex's (head bone, skin color)."""
        attrs = prim["attributes"]
        old = self.read(prim["indices"]).reshape(-1)
        first = attrs["POSITION"]
        count = self.doc["accessors"][first]["count"]
        for key, i in list(attrs.items()):
            new = pos if key == "POSITION" else nrm if key == "NORMAL" else np.repeat(self.read(i)[:1], len(pos), 0)
            attrs[key] = self.add(np.concatenate([self.read(i), new]), like=i)
        index = np.concatenate([old, faces.reshape(-1) + count]).reshape(-1, 1)
        prim["indices"] = self.add(index, kind="SCALAR", component=5125, target=34963)

    def save(self):
        self.bin += b"\0" * (-len(self.bin) % 4)
        self.doc["buffers"][0]["byteLength"] = len(self.bin)
        body = json.dumps(self.doc, separators=(",", ":")).encode()
        body += b" " * (-len(body) % 4)
        head = struct.pack("<4sII", b"glTF", 2, 28 + len(body) + len(self.bin))
        with open(self.path, "wb") as f:
            f.write(head + struct.pack("<I4s", len(body), b"JSON") + body + struct.pack("<I4s", len(self.bin), b"BIN\0") + self.bin)


def depth(tris, xs, ys):
    """The front-most z of the triangles at each point of the grid (rows ys, columns xs); -inf where none."""
    z = np.full((len(ys), len(xs)), -np.inf)
    for a, b, c in tris:
        i0, i1 = np.searchsorted(xs, [min(a[0], b[0], c[0]), max(a[0], b[0], c[0])])
        j0, j1 = np.searchsorted(ys, [min(a[1], b[1], c[1]), max(a[1], b[1], c[1])])
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if i0 == i1 or j0 == j1 or abs(area) < 1e-12:
            continue
        x, y = np.meshgrid(xs[i0:i1], ys[j0:j1])
        u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area
        v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area
        hit = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
        here = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])
        z[j0:j1, i0:i1] = np.where(hit, np.maximum(z[j0:j1, i0:i1], here), z[j0:j1, i0:i1])
    return z


def margins(body, eye):
    """The upper and lower lid margin of one eye as points running from -x to +x."""
    lo, hi = eye.reshape(-1, 3).min(0), eye.reshape(-1, 3).max(0)
    mid, half = (lo + hi) / 2, (hi[0] - lo[0]) / 2
    xs = np.arange(mid[0] - 1.5 * half, mid[0] + 1.5 * half, 0.00025)
    ys = np.arange(mid[1] - half, mid[1] + half, 0.0001)
    t = body[(np.abs(body[:, :, 0] - mid[0]).min(1) < 2 * half) & (np.abs(body[:, :, 1] - mid[1]).min(1) < 2 * half)
             & (body[:, :, 2].max(1) > lo[2])]
    skin, ball = depth(t, xs, ys), depth(eye, xs, ys)
    open_at = ball > skin
    cols = []
    for i in range(len(xs)):
        runs, start = [], None
        for j, o in enumerate(np.append(open_at[:, i], False)):
            if o and start is None:
                start = j
            elif not o and start is not None:
                runs.append((start, j - 1))
                start = None
        if runs:
            a, b = max(runs, key=lambda r: r[1] - r[0])
            if b - a >= 6:  # at least 0.7 mm open
                cols.append((i, a, b))
    # the longest unbroken span of columns is the opening between the lids
    spans = [[cols[0]]]
    for c in cols[1:]:
        if c[0] - spans[-1][-1][0] > 2:
            spans.append([])
        spans[-1].append(c)
    cols = max(spans, key=len)
    out = []
    for upper in (True, False):
        x = np.array([xs[i] for i, a, b in cols])
        y = np.array([ys[b] + 0.0001 if upper else ys[a] - 0.0001 for i, a, b in cols])
        z = []
        for i, a, b in cols:  # the skin's surface just past the margin
            j = min(len(ys) - 1, b + 3) if upper else max(0, a - 3)
            z.append(skin[j, i] if np.isfinite(skin[j, i]) else ball[b if upper else a, i])
        s = (x - x.mean()) / (np.ptp(x) / 2)
        smooth = lambda v: np.polyval(np.polyfit(s, v, 4), s)
        out.append(np.stack([x, smooth(y), smooth(np.array(z)) + 0.0002], 1))
    return out


def strands(line, spec, side, seed):
    """Lashes along one margin. side: +1 for the eye at +x (its outer corner is toward +x)."""
    count, lengths, width, root_dir, tip_dir = spec
    rng = random.Random(seed)
    pos, faces = [], []
    order = line if side > 0 else line[::-1]  # inner corner first
    along = np.linspace(0, 1, len(order))
    for k in range(count):
        t = min(1, max(0, 0.04 + 0.93 * (k + 0.5 + rng.uniform(-0.4, 0.4)) / count))
        root = np.array([np.interp(t, along, order[:, a]) for a in range(3)])
        length = float(np.interp(t, [0, 0.55, 1], lengths)) * rng.uniform(0.85, 1.1)
        fan = side * (t - 0.4) * 0.55 + rng.uniform(-0.07, 0.07)  # splayed away from the nose at the outer end
        aim = lambda d: np.array([fan, d[0], d[1]]) / math.sqrt(fan * fan + d[0] ** 2 + d[1] ** 2)
        mid = root + aim(root_dir) * length * 0.55
        tip = mid + aim(tip_dir) * length * 0.45
        w = np.array([0.75, 0.66, 0.0]) * width / 2  # tilted, so it shows from the front and from the side
        n = len(pos)
        pos += [root - w, root + w, mid + w * 0.65, mid - w * 0.65, tip]
        faces += [(n, n + 1, n + 2), (n, n + 2, n + 3), (n + 3, n + 2, n + 4)]
    return np.array(pos, np.float32), np.array(faces, np.uint32)


def join(parts):
    pos, faces, n = [], [], 0
    for p, f in parts:
        pos.append(p)
        faces.append(f + n)
        n += len(p)
    pos, faces = np.concatenate(pos), np.concatenate(faces)
    nrm = np.zeros_like(pos)
    nrm[:, 2] = 1
    return pos, nrm, faces


def triangles(g, name):
    node = g.node(name)
    out = []
    for p in g.doc["meshes"][node["mesh"]]["primitives"]:
        out.append(g.read(p["attributes"]["POSITION"])[g.read(p["indices"]).reshape(-1)].reshape(-1, 3, 3))
    return np.concatenate(out)


def patch(path):
    g = Glb(path)
    if g.doc["asset"].get("extras", {}).get("lashes") or g.node("lashes"):
        return False
    body, eyes = triangles(g, "body"), triangles(g, "eyes")
    opened = []
    for side in (-1, 1):
        eye = eyes[eyes[:, :, 0].mean(1) * side > 0]
        upper, lower = margins(body, eye)
        opened += [strands(upper, UPPER, side, 7 + side), strands(lower, LOWER, side, 11 + side)]
    pos, nrm, faces = join(opened)
    if os.path.basename(path).startswith("npc_"):
        g.extend(g.prim("pupils"), pos, nrm, faces)
    else:
        pupils = g.node("pupils")
        attrs = g.prim("pupils")["attributes"]
        new = {"POSITION": g.add(pos, like=attrs["POSITION"]), "NORMAL": g.add(nrm, like=attrs["NORMAL"])}
        for key in ("JOINTS_0", "WEIGHTS_0"):  # all on the head bone, as the pupils are
            new[key] = g.add(np.repeat(g.read(attrs[key])[:1], len(pos), 0), like=attrs[key])
        g.doc["materials"].append({"name": "MH_Lash", "doubleSided": True, "pbrMetallicRoughness": {
            "baseColorFactor": [0.018, 0.011, 0.007, 1], "metallicFactor": 0, "roughnessFactor": 0.75}})
        index = g.add(faces.reshape(-1, 1), kind="SCALAR", component=5125, target=34963)
        g.doc["meshes"].append({"name": "lashes", "primitives": [{"attributes": new, "indices": index, "material": len(g.doc["materials"]) - 1}]})
        g.doc["nodes"].append({"name": "lashes", "mesh": len(g.doc["meshes"]) - 1, "skin": pupils["skin"]})
        parent = next(n for n in g.doc["nodes"] if g.doc["nodes"].index(pupils) in n.get("children", []))
        parent["children"].append(len(g.doc["nodes"]) - 1)
        line = g.prim("lids", "MH_LidLine")
        if line:  # along the closed lids' lower edge
            v = g.read(line["attributes"]["POSITION"])
            shut = []
            for side in (-1, 1):
                mine = v[v[:, 0] * side > 0]
                edge = np.array([min(mine[np.abs(mine[:, 0] - x) < 1e-5], key=lambda p: p[1]) for x in np.unique(mine[:, 0].round(5))])
                shut.append(strands(edge + [0, 0, 0.0002], CLOSED, side, 7 + side))
            g.extend(line, *join(shut))
    g.doc["asset"].setdefault("extras", {})["lashes"] = 1
    g.save()
    return True


def bodies():
    return sorted(os.path.join(MODELS, f) for f in os.listdir(MODELS)
                  if f.endswith(".glb") and f.startswith(("player_", "patient_", "npc_")) and "_hair" not in f and "_outfit_" not in f)


if __name__ == "__main__":
    for p in sys.argv[1:] or bodies():
        print(os.path.basename(p), "lashes added" if patch(p) else "already has them")
