# Shared helpers for the procedural vehicle scripts (ambulance_type3.py, ambulance_types12.py).
# Blender frame: meters, Z up, -Y forward, ground at z = 0. Facing -Y, the driver's left is +X,
# so the driver sits at +X and the curb side is -X.
import math
import os

import bmesh
import bpy


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def material(name, hexcolor, emit=0.0, rough=0.6, metal=0.0):
    r, g, b = (int(hexcolor[i:i + 2], 16) / 255 for i in (1, 3, 5))
    srgb = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (srgb(r), srgb(g), srgb(b), 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = (srgb(r), srgb(g), srgb(b), 1)
        bsdf.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (srgb(r), srgb(g), srgb(b), 1)   # Workbench preview color
    return m


M = {}


def init_materials():
    M.clear()
    M.update({
        "body": material("Body_White", "#F2F1EC", rough=0.24),
        "stripe": material("Stripe_Red", "#C8312B", rough=0.3),
        "trim": material("Trim_DarkGray", "#2B2F33", rough=0.55),
        "tire": material("Tire", "#1C1D1F", rough=0.93),
        "rim": material("Rim", "#C3C7CB", rough=0.3, metal=0.9),
        "glass": material("Glass", "#26323A", rough=0.05),
        "red": material("Lamp_Red", "#E0362C"),
        "white": material("Lamp_White", "#F5F2E6"),
        "amber": material("Lamp_Amber", "#F2A23A"),
        # Exterior detail (vehicle_detail.py)
        "chrome": material("Chrome", "#D8DBDE", rough=0.16, metal=1.0),
        "alum": material("Alum", "#C4C8CC", rough=0.36, metal=0.9),
        "diamond": material("Alum_Diamond", "#AEB3B8", rough=0.42, metal=0.9),
        "rubber": material("Rubber", "#17181A", rough=0.85),
        "frame": material("Frame_Black", "#141517", rough=0.6),
        "seam": material("Seam", "#4A4F55", rough=0.6),
        "gold": material("Stripe_Gold", "#D9A521", rough=0.3),
        "lime": material("Reflect_Lime", "#D8E63A", rough=0.3),
        "letters": material("Letters_Navy", "#14305C", rough=0.3),
        "turn": material("Lens_Turn", "#F0951E", rough=0.15),
        "tail": material("Lens_Tail", "#8E1512", rough=0.15),
        "clear": material("Lens_Clear", "#DDE4EA", rough=0.1, metal=0.4),
        "plate": material("Plate", "#EDEBE3", rough=0.45),
        # Interior
        "dash": material("Int_Dash", "#3A3F45"),
        "seat": material("Int_Seat", "#4A4F57"),
        "headliner": material("Int_Headliner", "#C9C6BE"),
        "door": material("Int_Door", "#8E8A83"),
        "screen": material("Int_Screen", "#1E3A4A"),
        "gauge": material("Int_Gauge", "#E8E4D8"),
        "label": material("Int_Label", "#F2F0E8"),
    })
    return M


def finish(obj, mat, bevel=0.0, segments=2):
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.03, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.active_object
    o.name = name
    o.scale = (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0))
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, mat, bevel, segments)


def prism(name, profile_yz, x0, x1, mat, bevel=0.04):
    """Extrude a Y-Z outline across x0..x1."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    left = [bm.verts.new((x0, y, z)) for y, z in profile_yz]
    right = [bm.verts.new((x1, y, z)) for y, z in profile_yz]
    bm.faces.new(list(reversed(left)))
    bm.faces.new(right)
    n = len(profile_yz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((left[i], left[j], right[j], right[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    return finish(o, mat, bevel)


def join(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return o


def cut_with(obj, cutter_obj):
    m = obj.modifiers.new("Cut", "BOOLEAN")
    m.operation, m.object, m.solver = "DIFFERENCE", cutter_obj, "EXACT"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter_obj, do_unlink=True)


def arch_cut(obj, axle_y, radius, wheel_r, depth=2.6):
    """Subtract a wheel-arch cylinder from obj at an axle."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radius, depth=depth, location=(0, axle_y, wheel_r),
                                        rotation=(0, math.radians(90), 0))
    cut_with(obj, bpy.context.active_object)
    return obj


def cube_cutter(x0, x1, y0, y1, z0, z1):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    c = bpy.context.active_object
    c.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return c


def hollow_cab(cab, inner, ws_a, ws_b, ws_half_w, side_profile, side_x):
    """Make a solid cab a shell the driver can sit in: hollow the interior box, then open the
    windshield (the band along the line ws_a -> ws_b, both (y, z)) and the side windows."""
    cut_with(cab, cube_cutter(*inner))
    (ay, az), (by, bz) = ws_a, ws_b
    L = math.hypot(by - ay, bz - az)
    ny, nz = -(bz - az) / L, (by - ay) / L
    if ny > 0:
        ny, nz = -ny, -nz
    t = 0.2
    quad = [(ay + ny * t, az + nz * t), (by + ny * t, bz + nz * t), (by - ny * t, bz - nz * t), (ay - ny * t, az - nz * t)]
    cut_with(cab, prism("WsCut", quad, -ws_half_w, ws_half_w, M["trim"], 0.0))
    for sx in (-1, 1):
        cut_with(cab, prism(f"SideCut_{sx}", side_profile, sx * side_x - 0.15, sx * side_x + 0.15, M["trim"], 0.0))


def label(text, x, y, z, size, parts):
    """Flat text on a horizontal surface, readable from the driver's side (+Y looking -Y)."""
    bpy.ops.object.text_add(location=(x, y, z), rotation=(0, 0, math.pi))
    t = bpy.context.active_object
    t.data.body = text
    t.data.size = size
    t.data.align_x, t.data.align_y = "CENTER", "CENTER"
    t.data.resolution_u = 1  # few curve segments per glyph: labels are 1.6 cm tall
    bpy.ops.object.convert(target="MESH")
    parts.append(finish(bpy.context.active_object, M["label"]))


# Siren and light control head buttons, in panel order. Each button is its own object and
# material (Ctl_<NAME> / Btn_<NAME>) so the game can pick it and light it.
CONTROL_BUTTONS = [("LIGHTS", "LIGHTS"), ("WAIL", "WAIL"), ("YELP", "YELP"), ("PHASER", "PHSR"),
                   ("HILO", "HI-LO"), ("RUMBLER", "RMBL"), ("AIRHORN", "HORN"), ("OFF", "OFF")]


def add_interior(parts, s):
    """Cab interior for the first-person view. s: dash (y0, y1, z0, z1), wheel (y, z), seat_y
    (y0, y1), floor, half_w, roof, back_y, ws_top_y, sill_z, bulkhead (bool), pass_through (bool).
    Returns the list of control objects (kept separate from Body)."""
    y0, y1, z0, z1 = s["dash"]
    hw, floor, roof = s["half_w"], s["floor"], s["roof"]
    # Dashboard: lower body, soft top pad, driver's cluster hood and gauge face.
    parts.append(box("Dash", -hw + 0.04, hw - 0.04, y0, y1, z0, z1 - 0.04, M["dash"], 0.03))
    parts.append(box("DashPad", -hw + 0.04, hw - 0.04, y0, y1 + 0.03, z1 - 0.04, z1, M["trim"], 0.02))
    parts.append(box("ClusterHood", 0.22, 0.68, y1 - 0.06, y1 + 0.06, z1, z1 + 0.07, M["trim"], 0.02))
    parts.append(box("ClusterFace", 0.26, 0.64, y1 + 0.03, y1 + 0.035, z1 - 0.16, z1 + 0.04, M["trim"], 0))
    for gx in (0.35, 0.55):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.065, depth=0.006, location=(gx, y1 + 0.038, z1 - 0.05),
                                            rotation=(math.radians(90), 0, 0))
        parts.append(finish(bpy.context.active_object, M["gauge"]))
        parts.append(box(f"Needle_{gx}", gx - 0.004, gx + 0.004, y1 + 0.041, y1 + 0.043, z1 - 0.05, z1 + 0.0, M["stripe"], 0))
    # Mobile data terminal on the passenger side of the dash, angled toward the driver.
    parts.append(box("MdtArm", -0.10, -0.06, y1, y1 + 0.20, z1 - 0.05, z1 + 0.02, M["trim"], 0.01))
    mdt = box("Mdt", -0.42, -0.08, y1 + 0.17, y1 + 0.20, z1, z1 + 0.22, M["trim"], 0.01)
    mdt.rotation_euler = (math.radians(-12), 0, math.radians(-14))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    parts.append(mdt)
    scr = box("MdtScreen", -0.40, -0.10, y1 + 0.204, y1 + 0.206, z1 + 0.02, z1 + 0.20, M["screen"], 0)
    scr.rotation_euler = (math.radians(-12), 0, math.radians(-14))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    parts.append(scr)
    # Steering wheel, column, gear selector, pedals.
    wy, wz = s["wheel"]
    bpy.ops.mesh.primitive_torus_add(major_radius=0.19, minor_radius=0.022, location=(0.45, wy, wz),
                                     rotation=(math.radians(-65), 0, 0), major_segments=24, minor_segments=6)
    parts.append(finish(bpy.context.active_object, M["trim"]))
    for ang in (0, 120, 240):
        a = math.radians(ang)
        sp = box(f"Spoke_{ang}", 0.45 - 0.012, 0.45 + 0.012, wy - 0.01, wy + 0.01, wz, wz + 0.17, M["trim"], 0)
        sp.rotation_euler = (math.radians(-65), 0, 0)
        bpy.context.scene.cursor.location = (0.45, wy, wz)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        sp.rotation_euler = (math.radians(-65), a, 0)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        parts.append(sp)
    parts.append(box("Column", 0.42, 0.48, wy - 0.02, y0 + 0.05, wz - 0.12, wz - 0.04, M["trim"], 0.01))
    parts.append(box("Shifter", 0.24, 0.27, wy - 0.06, wy - 0.03, wz - 0.12, wz - 0.02, M["trim"], 0.005))
    for px0, px1 in ((0.33, 0.43), (0.50, 0.58)):
        parts.append(box(f"Pedal_{px0}", px0, px1, y0 + 0.12, y0 + 0.15, floor + 0.08, floor + 0.20, M["trim"], 0.005))
    # Floor, center console with the control head on top.
    parts.append(box("Floor", -hw + 0.04, hw - 0.04, y0, s["back_y"], floor, floor + 0.03, M["trim"], 0))
    ctop = z0 - 0.05
    parts.append(box("Console", -0.17, 0.17, y1, y1 + 0.58, floor + 0.03, ctop, M["dash"], 0.02))
    parts.append(box("ControlHead", -0.15, 0.15, y1 + 0.04, y1 + 0.40, ctop, ctop + 0.02, M["trim"], 0.005))
    controls = []
    for i, (key, text) in enumerate(CONTROL_BUTTONS):
        row, col = divmod(i, 4)
        # Columns run driver side (+X) to passenger side so the first button is nearest the driver.
        cx = 0.105 - col * 0.07
        cy = y1 + 0.10 + row * 0.16
        btn = box(f"Ctl_{key}", cx - 0.028, cx + 0.028, cy - 0.035, cy + 0.035, ctop + 0.02, ctop + 0.035,
                  material(f"Btn_{key}", "#3B4148"), 0.004)
        controls.append(btn)
        label(text, cx, cy + 0.058, ctop + 0.022, 0.016, parts)
    # Headliner, sun visors, rear-view mirror.
    wt = s["ws_top_y"]
    parts.append(box("Headliner", -hw + 0.05, hw - 0.05, wt, s["back_y"], roof - 0.04, roof, M["headliner"], 0.01))
    for vx0, vx1 in ((0.08, 0.66), (-0.66, -0.08)):
        parts.append(box(f"Visor_{vx0}", vx0, vx1, wt + 0.02, wt + 0.22, roof - 0.07, roof - 0.045, M["headliner"], 0.01))
    parts.append(box("MirrorStem", -0.01, 0.01, wt + 0.05, wt + 0.07, roof - 0.12, roof - 0.04, M["trim"], 0))
    parts.append(box("Mirror", -0.13, 0.13, wt + 0.06, wt + 0.09, roof - 0.18, roof - 0.11, M["trim"], 0.01))
    # Door panels with armrests.
    for sx in (-1, 1):
        x_in, x_out = sx * (hw - 0.07), sx * (hw - 0.03)
        parts.append(box(f"DoorPanel_{sx}", min(x_in, x_out), max(x_in, x_out), y1 + 0.05, s["back_y"] - 0.06,
                         floor + 0.12, s["sill_z"], M["door"], 0.01))
        x_a = sx * (hw - 0.13)
        parts.append(box(f"Armrest_{sx}", min(x_a, x_in), max(x_a, x_in), y1 + 0.35, s["back_y"] - 0.25,
                         floor + 0.62, floor + 0.68, M["dash"], 0.01))
    # Seats: cushion, back, headrest.
    sy0, sy1 = s["seat_y"]
    for sx in (-1, 1):
        parts.append(box(f"SeatBase_{sx}", sx * 0.20, sx * 0.72, sy0 - 0.48, sy1, floor + 0.25, floor + 0.45, M["seat"], 0.04))
        parts.append(box(f"SeatBack_{sx}", sx * 0.22, sx * 0.70, sy0, sy1, floor + 0.45, floor + 1.15, M["seat"], 0.05))
        parts.append(box(f"Headrest_{sx}", sx * 0.34, sx * 0.58, sy0 + 0.02, sy1 - 0.02, floor + 1.18, floor + 1.36, M["seat"], 0.04))
    # Bulkhead behind the seats, with a pass-through opening to the patient compartment.
    if s.get("bulkhead"):
        by = s["back_y"]
        wall = box("Bulkhead", -hw + 0.04, hw - 0.04, by - 0.04, by, floor, roof, M["door"], 0)
        if s.get("pass_through"):
            cut_with(wall, cube_cutter(-0.28, 0.28, by - 0.1, by + 0.05, floor + 0.85, roof - 0.15))
        parts.append(wall)
    return controls


def revolve(name, profile, x, y, z, mat, segments=40):
    """A solid of revolution about the X axis. profile: (radius, x offset) pairs."""
    verts, faces = [], []
    n = len(profile)
    for i in range(segments):
        a = 2 * math.pi * i / segments
        c, s = math.cos(a), math.sin(a)
        verts += [(x + dx, y + r * c, z + r * s) for r, dx in profile]
    for i in range(segments):
        a, b = i * n, ((i + 1) % segments) * n
        for j in range(n - 1):
            faces.append((a + j, b + j, b + j + 1, a + j + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    return finish(o, mat)


def tire(name, x, y, width, wheel_r, face=None):
    """One tire and rim centered at (x, y). face: +1 or -1 to dress that side with the
    rim's dish, hub and lug nuts (the outer side); None dresses the side away from x = 0."""
    face = face or (1 if x > 0 else -1)
    h, R, bead = width / 2, wheel_r, wheel_r * 0.60
    # Sidewalls, rounded shoulders and four tread grooves.
    tread = [(R, -h + 0.035)]
    for g in (-0.42, -0.14, 0.14, 0.42):
        c = g * width
        tread += [(R, c - 0.008), (R - 0.012, c - 0.005), (R - 0.012, c + 0.005), (R, c + 0.008)]
    tread += [(R, h - 0.035)]
    profile = [(bead, -h + 0.02), (bead + 0.04, -h + 0.004), (R - 0.09, -h - 0.006), (R - 0.03, -h + 0.006), (R - 0.008, -h + 0.02)]
    profile += tread
    profile += [(R - 0.008, h - 0.02), (R - 0.03, h - 0.006), (R - 0.09, h + 0.006), (bead + 0.04, h - 0.004), (bead, h - 0.02)]
    parts = [revolve(name, profile, x, y, R, M["tire"])]
    # Rim barrel, outer flange and dished face.
    rim = [(bead, -h + 0.02), (bead, face * (h - 0.02)), (bead - 0.015, face * (h - 0.005)), (bead - 0.035, face * (h - 0.02)),
           (bead - 0.05, face * (h - 0.07)), (R * 0.30, face * (h - 0.085)), (R * 0.24, face * (h - 0.05)), (0.0, face * (h - 0.05))]
    parts.append(revolve(f"{name}_Rim", rim, x, y, R, M["rim"], 32))
    # Hub cap and eight lug nuts.
    cap = [(R * 0.16, face * (h - 0.05)), (R * 0.14, face * (h + 0.01)), (R * 0.07, face * (h + 0.035)), (0.0, face * (h + 0.038))]
    parts.append(revolve(f"{name}_Hub", cap, x, y, R, M["chrome"], 20))
    for i in range(8):
        a = 2 * math.pi * i / 8
        for nm, r_at, rad, depth, mat in (("Lug", R * 0.21, 0.016, 0.035, M["chrome"]), ("Vent", R * 0.43, 0.030, 0.006, M["frame"])):
            b = a + (math.pi / 8 if nm == "Vent" else 0)
            dx = face * (h - 0.05 + depth / 2) if nm == "Lug" else face * (h - 0.078)
            bpy.ops.mesh.primitive_cylinder_add(vertices=8 if nm == "Lug" else 12, radius=rad, depth=depth,
                                                location=(x + dx, y + r_at * math.cos(b), R + r_at * math.sin(b)),
                                                rotation=(0, math.radians(90), 0))
            parts.append(finish(bpy.context.active_object, mat))
    return parts


def wheel(name, cx, y, offsets, width, wheel_r):
    objs = []
    for i, dx in enumerate(offsets):
        objs += tire(f"{name}_{i}", cx + dx, y, width, wheel_r, 1 if cx > 0 else -1)
    o = join(name, objs)
    bpy.context.scene.cursor.location = (cx, y, wheel_r)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return o


# ---- doors (each node's origin is its hinge; the game swings them) ----------


def door(name, objs, hinge):
    o = join(name, objs)
    bpy.context.scene.cursor.location = hinge
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.context.scene.cursor.location = (0, 0, 0)
    return o


def cab_doors(cab, profile, window, half_w, band_z=(1.30, 1.42), mirror_reach=0.0):
    """Cut a doorway each side of a hollowed cab and hang a leaf in it, hinged at the front.
    profile and window are (y, z) outlines. Left-hand drive: the driver's side is +X."""
    ys, zs = [p[0] for p in profile], [p[1] for p in profile]
    front, back, sill = min(ys), max(ys), min(zs)
    for sx, name in ((1, "Door_Driver"), (-1, "Door_Passenger")):
        cut_with(cab, prism(f"{name}_Cut", profile, sx * half_w - 0.10, sx * half_w + 0.10, M["trim"], 0.0))
        m = half_w + mirror_reach  # mirrors sit this far out; a van's ride closer in
        leaf = prism(f"{name}_Leaf", profile, sx * (half_w - 0.05), sx * half_w, M["body"], 0.008)
        cut_with(leaf, prism(f"{name}_WinCut", window, sx * half_w - 0.15, sx * half_w + 0.15, M["trim"], 0.0))
        door(name, [leaf,
                    prism(f"{name}_Glass", window, sx * (half_w - 0.03), sx * (half_w - 0.02), M["glass"], 0.0),
                    box(f"{name}_Band", sx * (half_w - 0.005), sx * (half_w + 0.012), front + 0.07, back - 0.01, *band_z, M["stripe"], 0),
                    box(f"{name}_PinTop", sx * (half_w - 0.005), sx * (half_w + 0.012), front + 0.07, back - 0.01, band_z[1] + 0.025, band_z[1] + 0.055, M["gold"], 0),
                    box(f"{name}_HandleCup", sx * half_w, sx * (half_w + 0.012), back - 0.21, back - 0.05, 1.20, 1.27, M["frame"], 0.006),
                    box(f"{name}_Handle", sx * (half_w + 0.012), sx * (half_w + 0.038), back - 0.19, back - 0.07, 1.22, 1.25, M["chrome"], 0.008),
                    # Tow mirror: two arms, the housing and the convex spot glass under it.
                    box(f"{name}_ArmTop", sx * half_w, sx * (m + 0.24), front + 0.19, front + 0.22, 1.80, 1.83, M["frame"], 0.006),
                    box(f"{name}_ArmLow", sx * half_w, sx * (m + 0.24), front + 0.19, front + 0.22, 1.50, 1.53, M["frame"], 0.006),
                    box(f"{name}_Mirror", sx * (m + 0.18), sx * (m + 0.36), front + 0.16, front + 0.27, 1.56, 1.96, M["trim"], 0.035),
                    box(f"{name}_MirrorGlass", sx * (m + 0.20), sx * (m + 0.34), front + 0.27, front + 0.274, 1.70, 1.93, M["chrome"], 0),
                    box(f"{name}_SpotGlass", sx * (m + 0.20), sx * (m + 0.34), front + 0.27, front + 0.274, 1.59, 1.68, M["chrome"], 0)],
             (sx * half_w, front, sill))


def rear_doors(body, rear_y, half, z0, z1, band_z, window_z, extra=None):
    """Cut the rear doorway into a shell and hang the pair of leaves. extra(sx, name) returns
    more parts that ride on a leaf (chevrons, lettering)."""
    cut_with(body, cube_cutter(-half, half, rear_y - 0.10, rear_y + 0.10, z0, z1))
    for sx, name in ((1, "Door_Rear_Driver"), (-1, "Door_Rear_Curb")):
        door(name, [box(f"{name}_Leaf", sx * 0.005, sx * half, rear_y - 0.04, rear_y, z0, z1, M["body"], 0.008),
                    box(f"{name}_Window", sx * 0.08, sx * (half - 0.08), rear_y, rear_y + 0.012, *window_z, M["glass"], 0.0),
                    box(f"{name}_Band", sx * 0.01, sx * half, rear_y, rear_y + 0.01, *band_z, M["stripe"], 0),
                    box(f"{name}_Gasket", sx * (0.08 - 0.02), sx * (half - 0.06), rear_y, rear_y + 0.006, window_z[0] - 0.02, window_z[1] + 0.02, M["rubber"], 0),
                    box(f"{name}_HandleCup", sx * 0.03, sx * 0.13, rear_y, rear_y + 0.012, 1.58, 1.88, M["chrome"], 0.006),
                    box(f"{name}_Handle", sx * 0.06, sx * 0.09, rear_y + 0.012, rear_y + 0.045, 1.62, 1.84, M["trim"], 0.008),
                    *[box(f"{name}_Hinge{i}", sx * (half - 0.05), sx * half, rear_y, rear_y + 0.02, z, z + 0.16, M["chrome"], 0.006)
                      for i, z in enumerate((z0 + 0.12, (z0 + z1) / 2, z1 - 0.28))],
                    *(extra(sx, name) if extra else [])],
             (sx * half, rear_y, z0))


def side_door(body, x, y0, y1, z0, z1, window_z, band_z, extra=()):
    """The module's curb-side entry door (on -X), hinged at the front edge."""
    cut_with(body, cube_cutter(x - 0.10, x + 0.10, y0, y1, z0, z1))
    door("Door_Side", [box("Door_Side_Leaf", x, x + 0.04, y0, y1, z0, z1, M["body"], 0.008),
                       box("Door_Side_Window", x - 0.012, x, y0 + 0.2, y1 - 0.2, *window_z, M["glass"], 0.0),
                       box("Door_Side_Band", x - 0.01, x, y0, y1, *band_z, M["stripe"], 0),
                       box("Door_Side_Gasket", x - 0.006, x, y0 + 0.18, y1 - 0.18, window_z[0] - 0.02, window_z[1] + 0.02, M["rubber"], 0),
                       box("Door_Side_HandleCup", x - 0.012, x, y1 - 0.18, y1 - 0.04, 1.58, 1.74, M["chrome"], 0.006),
                       box("Door_Side_Handle", x - 0.04, x - 0.012, y1 - 0.15, y1 - 0.07, 1.64, 1.68, M["trim"], 0.008),
                       *extra],
         (x, y0, z0))


def export(out, tag):
    scene = bpy.context.scene
    tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == "MESH" for p in o.data.polygons)
    print(f"[{tag}] objects={len(scene.objects)} triangles={tris}")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True)
    print(f"[{tag}] wrote {out} bytes={os.path.getsize(out)}")


def preview(path, tag, cam_loc=(-7.5, -8.5, 3.6), target=(0, 0, 1.3), lens=35):
    from mathutils import Vector
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = cam_loc
    cam.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    cam_data.lens = lens
    scene.camera = cam
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    scene.display.shading.show_object_outline = True
    scene.render.resolution_x, scene.render.resolution_y = 1200, 800
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"[{tag}] preview {path}")
