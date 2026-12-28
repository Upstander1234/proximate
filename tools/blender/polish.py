# Finishing pass on a built person, run by patient_mh.py just before export, and by
# tools/blender/repolish.py on an exported player_<sex>.glb or patient_<sex>.glb (so a fix can be checked without the MakeHuman
# source folder). It works only on the scene's objects by name, after the shape keys are made, so both
# paths give the same result:
#   pants      the pant legs stopped where the shoe asset hid the shin, 2 cm under the sock top, leaving
#              8 to 13 cm of white sock showing under every pair; they now come down over the sock and
#              rest on the shoe
#   base layer the camisole under every outfit was a pale brown that read as skin in each neckline and
#              armhole, and as a patch of light skin on dark skin tones; it is now a dark charcoal knit, and
#              it is kept at the bottom of V necks, where the gap showed the inside of the back of the top
#   brows      the brow cards stood off the skin with a pale haze round the hairs; they now lie on the
#              skin, the faint texels take the hairs' color and the faintest are cut away
#   eyes       the low-poly eyeball showed its 96 flat facets on the white; it is subdivided and rounded
import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

P_ = {o.name: o for o in bpy.data.objects}
P_BODY = P_["body"]
P_PANTS = [o for n, o in P_.items() if n.startswith("G_") and n.endswith("_0") and
           max(v.co.z for v in o.data.vertices) < 0.75 * max(v.co.z for v in P_BODY.data.vertices) and
           min(v.co.z for v in o.data.vertices) < 0.3]


def p_keys(ob):
    sk = ob.data.shape_keys
    return [k.name for k in sk.key_blocks] if sk else []


def p_weights(ob):
    names = [g.name for g in ob.vertex_groups]
    return [{names[g.group]: g.weight for g in v.groups if g.weight > 0} for v in ob.data.vertices]


def p_offsets(ob):
    """Per shape key, each vertex's offset from the basis."""
    sk = ob.data.shape_keys
    if not sk:
        return {}
    base = [v.co.copy() for v in sk.key_blocks[0].data]
    return {k.name: [d.co - b for d, b in zip(k.data, base)] for k in sk.key_blocks[1:]}


# --- pants ---
def p_pants():
    """Carry each pant leg down over the sock to the shoe."""
    SHOES = P_.get("shoes01")
    if not (SHOES and P_PANTS):
        return
    if True:
        s_me = SHOES.data
        s_tree = BVHTree.FromPolygons([v.co for v in s_me.vertices], [p.vertices for p in s_me.polygons])
        s_kd = KDTree(len(s_me.vertices))
        for v in s_me.vertices:
            s_kd.insert(v.co, v.index)
        s_kd.balance()
        s_w, s_off = p_weights(SHOES), p_offsets(SHOES)
        sock_top = max(v.co.z for v in s_me.vertices)

        def shoe_reach(c, d, z):
            """How far the shoe (or sock) surface lies from the leg axis c along horizontal direction d at z."""
            o = Vector((c.x, c.y, z)) + d * 0.3
            hit = s_tree.ray_cast(o, -d, 0.3)
            return (Vector((hit[0].x, hit[0].y, 0)) - Vector((c.x, c.y, 0))).length if hit[0] is not None else 0.0

        def shoe_collar(c, d):
            """Height of the shoe's top edge under direction d from the leg axis: scanning down from the sock,
            the first height where the outline steps out past the sock by more than 6 mm."""
            sock = shoe_reach(c, d, sock_top - 0.03)
            z = sock_top - 0.03
            while z > 0.04:
                if shoe_reach(c, d, z) > sock + 0.006:
                    return z
                z -= 0.003
            return 0.06

        for ob in P_PANTS:
            me = ob.data
            names = p_keys(ob)
            bm = bmesh.new()
            bm.from_mesh(me)
            bm.verts.ensure_lookup_table()
            hem = [e for e in bm.edges if e.is_boundary and all(v.co.z < sock_top + 0.012 for v in e.verts)
                   and abs(e.verts[0].co.z - e.verts[1].co.z) < 0.5 * (e.verts[0].co.xy - e.verts[1].co.xy).length]  # not a side seam
            if not hem or min(v.co.z for e in hem for v in e.verts) < sock_top - 0.04:  # none, or already done
                bm.free()
                continue
            uv = bm.loops.layers.uv.active
            sh = [bm.verts.layers.shape[n] for n in names] if names else []
            dl = bm.verts.layers.deform.active
            hv = {v for e in hem for v in e.verts}
            # Each leg's axis at the hem.
            axes = {}
            for sx in (1, -1):
                pts = [v.co for v in hv if v.co.x * sx > 0]
                axes[sx] = sum(pts, Vector()) / len(pts)
            # Each leg stops at the shoe's top edge: the lowest edge height found round the ankle's back half
            # (in front, the outline steps out at the instep, well above the opening).
            collars = {}
            for sx, c in axes.items():
                hs = []
                for k in range(16):
                    a = math.pi * (k / 15)  # behind the ankle, side to side
                    hs.append(shoe_collar(c, Vector((math.cos(a), math.sin(a), 0))))
                hs.sort()
                collars[sx] = hs[len(hs) // 4]
            # The uv of each hem corner and how it changes going down the leg (from the face above it).
            uv_at, uv_dz = {}, {}
            for e in hem:
                f = e.link_faces[0]
                for l in f.loops:
                    if l.vert in e.verts:
                        uv_at.setdefault((l.vert.index, f.index), l[uv].uv.copy())
                up = [l for l in f.loops if l.vert not in e.verts]
                for v in e.verts:
                    lv = next(l for l in f.loops if l.vert is v)
                    if up:
                        u = min(up, key=lambda l: (l.vert.co - v.co).length)
                        dz = u.vert.co.z - v.co.z
                        if abs(dz) > 1e-4:
                            uv_dz[(v.index, f.index)] = (u[uv].uv - lv[uv].uv) / dz
            ROWS = 5
            new_rings = {}
            for v in hv:
                sx = 1 if v.co.x > 0 else -1
                c = axes[sx]
                out = Vector((v.co.x - c.x, v.co.y - c.y, 0))
                out.normalize()
                front = max(0.0, -out.y)  # the leg's front rests a little higher, on the instep
                stop = collars[sx] + 0.004 + 0.01 * front
                ring = []
                for r in range(1, ROWS + 1):
                    t = r / ROWS
                    z = v.co.z + (stop - v.co.z) * t
                    flare = 0.006 * t + 0.004 * t * t  # a little wider toward the hem, as cloth hangs
                    p = Vector((v.co.x, v.co.y, z)) + out * flare
                    hit, n, _, _ = s_tree.find_nearest(p, 0.05)
                    if hit is not None:  # never inside the shoe or sock: at least 4 mm off it
                        d = (p - hit).dot(n)
                        if d < 0.004:
                            p += n * (0.004 - d)
                    ring.append(p)
                new_rings[v.index] = ring
            # Build the strip below each hem edge, ring by ring.
            made, origin = {}, {}

            def vert(src, r):
                key = (src.index, r)
                if key not in made:
                    nv = bm.verts.new(new_rings[src.index][r - 1])  # weights and shape values are set below
                    made[key] = nv
                    origin[nv] = src
                return made[key]
            new_faces = []
            for e in hem:
                a, b = e.verts
                f0 = e.link_faces[0]
                # keep the face winding of the face above
                la = next(l for l in f0.loops if l.vert is a)
                if la.link_loop_next.vert is not b:
                    a, b = b, a
                prev = (a, b)
                for r in range(1, ROWS + 1):
                    na, nb = vert(a, r), vert(b, r)
                    f = bm.faces.new((prev[1], prev[0], na, nb))
                    f.smooth = True
                    f.material_index = f0.material_index
                    for l in f.loops:
                        src = origin.get(l.vert, l.vert)
                        base_uv = uv_at[(src.index, f0.index)]
                        slope = uv_dz.get((src.index, f0.index), Vector((0, 0)))
                        l[uv].uv = base_uv + slope * (l.vert.co.z - src.co.z)
                    new_faces.append(f)
                    prev = (na, nb)
            # Weights and shape keys from the sock under each new point, blended with the hem's own.
            for (si, r), nv in made.items():
                src = origin[nv]
                t = r / ROWS
                _, k, _ = s_kd.find(nv.co)
                dv = nv[dl]
                dv.clear()
                mix = {}
                for g, w in src[dl].items():
                    mix[g] = mix.get(g, 0) + w * (1 - t)
                for gname, w in s_w[k].items():
                    gi = ob.vertex_groups.find(gname)
                    if gi < 0:
                        gi = ob.vertex_groups.new(name=gname).index
                    mix[gi] = mix.get(gi, 0) + w * t
                tot = sum(mix.values()) or 1
                for g, w in mix.items():
                    dv[g] = w / tot
                for n, layer in zip(names, sh):
                    if n == names[0]:
                        nv[layer] = nv.co
                        continue
                    hem_off = src[layer] - src[sh[0]]
                    sock_off = s_off.get(n, [Vector()] * len(s_me.vertices))[k]
                    nv[layer] = nv.co + hem_off.lerp(sock_off, t)
            bm.normal_update()
            bm.to_mesh(me)
            bm.free()
            if me.shape_keys:
                me.shape_keys.key_blocks[0].data.foreach_set("co", [c for v in me.vertices for c in v.co])
            print("pants", ob.name, "+", len(made), "verts")


p_pants()

# --- base layer: a dark knit, not a skin tone ---
for m in bpy.data.materials:
    if m.name == "MH_Underlayer":
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (0.022, 0.022, 0.026, 1)
        b.inputs["Roughness"].default_value = 0.92


# --- brows: on the skin, without the pale fringe ---
def p_brows():
    brows = P_.get("brows")
    if not brows:
        return
    me = P_BODY.data
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
    for v in brows.data.vertices:
        hit, n, _, _ = tree.find_nearest(v.co, 0.03)
        if hit is not None:
            v.co = hit + n * 0.0004  # 0.4 mm proud: on the skin, never inside it
    for m in brows.data.materials:
        for node in m.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image and not node.image.get("polished"):
                import numpy as np
                im = node.image
                w, h = im.size
                px = np.empty(w * h * 4, dtype=np.float32)
                im.pixels.foreach_get(px)
                px = px.reshape(-1, 4)
                a = px[:, 3]
                solid = a > 0.6
                if solid.any():
                    hair = px[solid, :3].mean(axis=0)
                    # Faint texels carried the light color of the brow sheet's background: give them the
                    # hairs' own color, and drop the faintest, which only ever showed as a haze.
                    soft = ~solid
                    k = (a[soft] / 0.6)[:, None]
                    px[soft, :3] = px[soft, :3] * k + hair * (1 - k)
                    px[a < 0.07, 3] = 0
                    im.pixels.foreach_set(px.ravel())
                    im.pack()
                    im["polished"] = 1


p_brows()


# --- eyes: a round eyeball, not 96 flat facets ---
def p_eyes():
    eyes = P_.get("eyes")
    if not eyes or len(eyes.data.vertices) > 200:  # the low-poly eyes have 96 points; more means done
        return
    me = eyes.data
    old = [v.co.copy() for v in me.vertices]
    centers = {}
    for sx in (1, -1):
        pts = [p for p in old if p.x * sx > 0]
        # The eyeball's center: the middle of its extent across and up-down, and back from the cornea by
        # the same half width.
        cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2
        cz = (max(p.z for p in pts) + min(p.z for p in pts)) / 2
        half = (max(p.x for p in pts) - min(p.x for p in pts)) / 2
        cy = min(p.y for p in pts) + half
        centers[sx] = Vector((cx, cy, cz))
    front_before = {sx: min(p.y for p in old if p.x * sx > 0) for sx in (1, -1)}
    rad = [(p - centers[1 if p.x > 0 else -1]).length for p in old]
    dirs = [(p - centers[1 if p.x > 0 else -1]).normalized() for p in old]
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True, smooth=0.0)
    for v in bm.verts:  # out to the radius of the original corners round it, so the ball is smooth
        sx = 1 if v.co.x > 0 else -1
        c = centers[sx]
        d = (v.co - c).normalized()
        ws = [(max(0.0, d.dot(dd)) ** 24, r) for dd, r, p in zip(dirs, rad, old) if p.x * sx > 0]
        tot = sum(w for w, _ in ws)
        if tot > 0:
            v.co = c + d * (sum(w * r for w, r in ws) / tot)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    # The pupil discs sit 0.6 mm in front of the cornea: keep them there.
    pupils = P_.get("pupils")
    if pupils:
        for sx in (1, -1):
            shift = min(v.co.y for v in me.vertices if v.co.x * sx > 0) - front_before[sx]
            for v in pupils.data.vertices:
                if v.co.x * sx > 0:
                    v.co.y += shift


p_eyes()


# --- base layer at the bottom of a V neck ---
def p_base_front():
    """Where a neckline opens down the front, the camisole is what should show. Hidden there with the skin
    (both under a top's margin, while the top itself hangs forward of the skin), the gap showed the inside
    of the back of the top. Under a closed neckline it must not be there at all: underlayer.py has the rule."""
    cam = P_.get("base_0")
    if not cam or len(cam.data.uv_layers) < 2:
        return
    import json
    import os
    import sys

    import numpy as np
    here = os.path.join(ROOT, "tools", "blender")
    sys.path.insert(0, here)
    from underlayer import front_bits

    def triangles(ob):
        me = ob.data
        me.calc_loop_triangles()
        co = np.array([v.co for v in me.vertices])
        return co[np.array([t.vertices for t in me.loop_triangles])]

    with open(os.path.join(here, "outfits.json")) as f:
        spec = json.load(f)
    tops = {name: np.concatenate([triangles(o) for n, o in P_.items() if n.startswith(f"G_{name}_")]) for name in spec}
    points = np.array([v.co for v in cam.data.vertices])
    everywhere, bits, front = front_bits(points, spec, tops)
    by_point = dict(zip(np.flatnonzero(front).tolist(), bits.tolist()))
    layer = cam.data.uv_layers[1]
    for loop in cam.data.loops:
        u, v = layer.data[loop.index].uv
        layer.data[loop.index].uv = (by_point.get(loop.vertex_index, int(round(u))) | everywhere, v)
    print("base layer mask set at the front:", len(by_point), "points")


p_base_front()
