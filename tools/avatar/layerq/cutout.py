#!/usr/bin/env python3
"""Cut a garment from original art drawn in (nearly) the base's pose and lay it on the untouched base. The art's own folds and
line work are kept; the only change to it is one smooth fit computed from body keypoints (ViTPose) on both pictures.
  cutout.py CLASS[,CLASS] REF_IMAGE OUT_DIR
Writes <ref>__<class>.png (RGBA layer), view.png (reference | base wearing it)."""
import os, sys, numpy as np, cv2, torch
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, HERE + "/../transfer")
import templates as T

NAMES = ["nose", "l_eye", "r_eye", "l_ear", "r_ear", "l_sho", "r_sho", "l_elb", "r_elb", "l_wri", "r_wri", "l_hip", "r_hip",
         "l_kne", "r_kne", "l_ank", "r_ank"]
USE = {"upper": ["nose", "l_eye", "r_eye", "l_sho", "r_sho", "l_elb", "r_elb", "l_hip", "r_hip"],
       "pants": ["l_sho", "r_sho", "l_hip", "r_hip", "l_kne", "r_kne", "l_wri"]}

def flat(f):
    im = Image.open(f).convert("RGBA"); c = Image.new("RGB", im.size, (236, 236, 236)); c.paste(im, mask=im.split()[3]); return c

def keypoints(img, cache):
    if os.path.exists(cache):
        return np.load(cache)
    from transformers import AutoProcessor, VitPoseForPoseEstimation
    name = "usyd-community/vitpose-plus-large"
    proc = AutoProcessor.from_pretrained(name); model = VitPoseForPoseEstimation.from_pretrained(name).eval()
    boxes = [[[0, 0, img.width, img.height]]]
    x = proc(img, boxes=boxes, return_tensors="pt")
    with torch.no_grad():
        out = model(**x, dataset_index=torch.tensor([0]))
    r = proc.post_process_pose_estimation(out, boxes=boxes)[0][0]
    k = np.concatenate([r["keypoints"].numpy(), r["scores"].numpy()[:, None]], 1)
    np.save(cache, k); return k

def labels(img, cache):
    if os.path.exists(cache):
        return np.load(cache)
    from parse2 import parse2
    cv2.setRNGSeed(0); lab, _ = parse2(img); np.save(cache, lab); return lab

def recover(s, lab, m, LABELS, waist=None):
    """Parts of the garment the parser called background (contrast panels, yokes): anything that is not background-coloured,
    not skin, and shares a good part of its border with the garment. waist (a top only): legwear centred below it is legwear,
    never a panel. Nothing inside the face's outline (eyes, glasses, a fringe) is ever a panel."""
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    w = max(4, s.shape[1] // 25)
    bg = (np.median(c[:, :w], 1) + np.median(c[:, -w:], 1)) / 2                   # background colour per row (gradients)
    fg = np.linalg.norm(c - bg[:, None], axis=2) > 14
    face = lab == LABELS.index("face")
    skin = np.linalg.norm(c - np.median(c[face], 0), axis=2) < 16 if face.any() else np.zeros(m.shape, bool)
    hair = lab == LABELS.index("hair")
    if hair.any() and face.any():
        top = hair & (np.arange(m.shape[0])[:, None] < np.nonzero(face)[0].mean())    # true hair: above the face
        if top.any():
            mane = np.median(c[top], 0)
            same = np.linalg.norm(c - mane, axis=2) <= 30
            if np.linalg.norm(mane[1:] - 128) > 15:          # coloured hair: its shaded plaits keep the hue, not the lightness
                same |= np.linalg.norm(c[..., 1:] - mane[1:], axis=2) <= 15
            fg &= ~(hair & same)
    if face.any():
        ys, xs = np.nonzero(face)
        inside = np.zeros(m.shape, np.uint8); cv2.fillConvexPoly(inside, cv2.convexHull(np.stack([xs, ys], 1).astype(np.int32)), 1)
        fg &= cv2.dilate(inside, np.ones((9, 9), np.uint8)) == 0
    legwear = [LABELS.index(k) for k in ("pants", "skirt")]
    out = m.copy(); near = cv2.dilate(m, np.ones((7, 7), np.uint8)) > 0
    skip = [LABELS.index(k) for k in ("face", "armL", "armR", "legL", "legR")]
    for label in np.unique(lab):                      # per label, so a trim panel never merges with real hair or trousers
        if label in skip:
            continue
        free = cv2.morphologyEx((fg & (lab == label) & ~skin & (m == 0)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        n, cc, st, _ = cv2.connectedComponentsWithStats(free, 8)
        for i in range(1, n):
            if st[i, 4] < 60 or st[i, 4] > 0.25 * m.sum():
                continue
            x, y, bw, bh = st[i, :4]
            if waist is not None and label in legwear and np.nonzero(cc == i)[0].mean() > waist:
                continue
            sl = (slice(max(0, y - 2), y + bh + 2), slice(max(0, x - 2), x + bw + 2))
            comp = (cc[sl] == i).astype(np.uint8)
            border = (comp - cv2.erode(comp, np.ones((3, 3), np.uint8))) > 0
            share = near[sl][border].mean()
            if share > 0.3:
                print("  recovered", LABELS[label], st[i, 4], "px, border shared %.2f" % share)
                out[sl][comp > 0] = 1
    return cv2.morphologyEx(out, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))

def defringe(s, m):
    """Drop backdrop-coloured pixels from the mask's rim, so no pale halo travels with the garment."""
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    w = max(4, s.shape[1] // 25); bg = (np.median(c[:, :w], 1) + np.median(c[:, -w:], 1)) / 2
    near_bg = np.linalg.norm(c - bg[:, None], axis=2) < 30
    for _ in range(3):
        rim = (m > 0) & ~(cv2.erode(m, np.ones((3, 3), np.uint8)) > 0)
        m = (m & ~(rim & near_bg)).astype(np.uint8)
    return m

def drop_skin(s, lab, m, LABELS):
    """The wearer's own skin must not travel with the garment: skin-coloured mask pixels that touch face or arm."""
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    face = lab == LABELS.index("face")
    if not face.any():
        return m
    skin = ((np.linalg.norm(c - np.median(c[face], 0), axis=2) < 14) & (m > 0)).astype(np.uint8)
    body = cv2.dilate(np.isin(lab, [LABELS.index(k) for k in ("face", "armL", "armR")]).astype(np.uint8), np.ones((7, 7), np.uint8))
    n, cc = cv2.connectedComponents(skin, 8)
    return (m & ~np.isin(cc, np.unique(cc[(body > 0) & (skin > 0)]))).astype(np.uint8)

K = 4                  # everything is cut and warped at four times the base size, then area-averaged down
NEAR_ROWS = (586, 628)  # where the torso's line runs in front of the near arm
FAR_ROWS = (473, 720)  # where the torso's own line runs in front of the far (viewer's left) arm on the locked base

def backdrop_of(s, lab):
    """LAB distance of every pixel from the backdrop behind it. The backdrop is rebuilt under the figure from what
    surrounds it, so gradients and glows are followed."""
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB)
    fig = cv2.dilate((lab != 0).astype(np.uint8), np.ones((17, 17), np.uint8))
    sz = (s.shape[1] // 4, s.shape[0] // 4)
    small = cv2.inpaint(cv2.resize(c, sz, interpolation=cv2.INTER_AREA), cv2.resize(fig, sz, interpolation=cv2.INTER_NEAREST), 5, cv2.INPAINT_TELEA)
    bg = cv2.resize(cv2.GaussianBlur(small, (0, 0), 2), (s.shape[1], s.shape[0]), interpolation=cv2.INTER_LINEAR)
    return np.linalg.norm(c.astype(np.float32) - bg.astype(np.float32), axis=2)

def open_sky(s, lab, near=10):
    """Backdrop that really is backdrop: it reaches the picture's edge or is a large gap. A small backdrop-coloured island
    closed in by line work is part of a garment (a white flag stripe, a name tape)."""
    a = (backdrop_of(s, lab) < near).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(a, 4)
    h, w = a.shape
    keep = [i for i in range(1, n) if st[i, 4] >= 200 or st[i, 0] == 0 or st[i, 1] == 0 or st[i, 0] + st[i, 2] >= w or st[i, 1] + st[i, 3] >= h]
    return np.isin(cc, keep)

def patches(s, lab, m, LABELS):
    """Badges and flags the parser calls backdrop because of their pale parts: whatever the garment closes around that is
    mostly not backdrop colour, and is not skin, hair or another garment."""
    near = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (71, 71)))
    back = backdrop_of(s, lab) < 8
    # white stripes open onto the backdrop, so they are judged with the colour around them: the figure's mask, closed
    solid = cv2.morphologyEx((~back).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    face = lab == LABELS.index("face")
    skin = np.linalg.norm(c - np.median(c[face], 0), axis=2) < 22 if face.any() else np.zeros(m.shape, bool)
    mistaken = np.isin(lab, [LABELS.index(k) for k in ("bg", "armL", "armR", "upper", "dress")])   # red stripes read as arm,
                                                                        # and a split outfit can drop its own badge
    rows = np.nonzero(m.any(1))[0]                       # a sleeve badge can read as legwear; only up top can it be one
    mistaken |= np.isin(lab, [LABELS.index(k) for k in ("skirt", "pants")]) & (np.arange(m.shape[0])[:, None] < rows.min() + 0.45 * np.ptp(rows))
    hole = ((near > 0) & (m == 0) & mistaken & ~skin & (solid > 0)).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(hole, 8)
    pale = np.bincount(cc.ravel(), back.ravel(), n) / np.maximum(st[:, 4], 1)
    out = np.zeros(m.shape, bool)
    plain_ref = np.median(c[lab == LABELS.index("bg")], 0)
    skin_ref = np.median(c[face], 0) if face.any() else None
    for i in range(1, n):
        if not (60 <= st[i, 4] <= 4000 and pale[i] < 0.7):
            continue
        mid = np.median(c[cc == i], 0)          # the piece as a whole must be neither backdrop nor shaded skin
        if np.linalg.norm(mid - plain_ref) < 10 or (skin_ref is not None and np.linalg.norm(mid - skin_ref) < 45):
            continue
        out |= cc == i
    return out

def complete(s, lab, m, LABELS):
    """The parser can stop short inside one drawn piece of cloth (the bottom of a top showing through an open coat). Finish
    any line-bounded region that is mostly garment already, in the same colour, never lower than the garment in it reaches."""
    big = cv2.resize(s, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY)
    lines = cv2.morphologyEx(g, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)).astype(int) - g > 18
    up = lambda a: cv2.resize(a.astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST) > 0
    not_cloth = up(open_sky(s, lab) | np.isin(lab, [LABELS.index(k) for k in ("face", "hair", "hat", "bag", "belt")]))
    n, cc, st, _ = cv2.connectedComponentsWithStats((~lines & ~not_cloth).astype(np.uint8), 4)
    have = up(m)
    c = cv2.cvtColor(big, cv2.COLOR_RGB2LAB).astype(np.float32)
    add = np.zeros(cc.shape, np.uint8)
    for i in range(1, n):
        x, y, w, h, area = st[i]
        win = (slice(y, y + h), slice(x, x + w))
        here = cc[win] == i
        inside = here & have[win]
        if area < 400 or not 0.5 * area <= inside.sum() <= area - 100:
            continue
        more = here & ~have[win]
        more[np.nonzero(inside.any(1))[0].max() + 1:] = False
        if more.sum():
            d = np.median(c[win][more], 0) - np.median(c[win][inside], 0)
            if np.hypot(d[1], d[2]) < 7 and abs(d[0]) < 35:       # the same dye, lit or in shadow
                add[win][more] = 1
    add = cv2.dilate(add, np.ones((5, 5), np.uint8)) & ~not_cloth.astype(np.uint8)       # up to the middle of the line
    return (cv2.resize(add.astype(np.float32), (s.shape[1], s.shape[0]), interpolation=cv2.INTER_AREA) > 0.5).astype(np.uint8) & (1 - m)

def legwear_shown(s, lab, m, LABELS, hips):
    """Legwear seen between the flaps of an open coat is not the coat, however close its colour and however far the parser's
    garment label bleeds into it: every drawn piece below the hips that is partly legwear goes, and so does the labelled rest."""
    hip, left, right = hips[:, 1].mean(), hips[:, 0].min(), hips[:, 0].max()
    left, right = left - 0.15 * (right - left), right + 0.15 * (right - left)       # a cuff hanging beside the hips is no legwear
    big = cv2.resize(s, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY)
    lines = cv2.morphologyEx(g, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)).astype(int) - g > 18
    leg = np.isin(lab, [LABELS.index("pants"), LABELS.index("skirt")])
    leg2 = cv2.resize(leg.astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST) > 0
    n, cc, st, cen = cv2.connectedComponentsWithStats((~lines).astype(np.uint8), 4)
    share = np.bincount(cc.ravel(), leg2.ravel(), n) / np.maximum(st[:, 4], 1)
    pieces = (share >= 0.25) & (cen[:, 1] > 2 * hip) & (cen[:, 0] > 2 * left) & (cen[:, 0] < 2 * right)
    pieces[0] = False
    out = cv2.dilate(pieces[cc].astype(np.uint8), np.ones((5, 5), np.uint8))
    out = cv2.resize(out, (s.shape[1], s.shape[0]), interpolation=cv2.INTER_NEAREST)
    out[:, :max(0, int(left))] = 0                       # a piece that runs on into a sleeve gives up only what is between the hips
    out[:, int(right):] = 0
    if (leg & (m == 0)).sum() > 500:                     # labelled cloth in a clearly different colour is the top, line or no line
        c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
        px = c[leg & (m == 0)]
        cv2.setRNGSeed(0)
        _, _, pal = cv2.kmeans(px[:: max(1, len(px) // 20000)], 4, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0), 3, cv2.KMEANS_PP_CENTERS)
        ys, xs = np.nonzero(out & m)
        other = np.linalg.norm(c[ys, xs][:, None, 1:] - pal[None, :, 1:], axis=2).min(1) > 30
        out[ys[other], xs[other]] = 0
    rest = cv2.erode((leg & (m == 0)).astype(np.uint8), np.ones((5, 5), np.uint8))
    rest[:int(hip)] = 0
    return out | rest

def snap_hem(src, al, ks, bare):
    """The bottom of a top is the line the artist drew there, not wherever the parser's mask stops. Find the best continuous
    dark line near the mask's bottom edge across the body (a seam: at most 3 px of rise per column at 4x), cut the matte
    just under it and fill any bite above it. Left alone when no drawn line runs along at least 70% of the edge."""
    P = {n: ks[NAMES.index(n), :2] * K for n in ("l_sho", "r_sho", "l_hip", "r_hip", "l_elb", "r_elb", "l_wri", "r_wri")}
    sho_y = (P["l_sho"][1] + P["r_sho"][1]) / 2; t = (P["l_hip"][1] + P["r_hip"][1]) / 2 - sho_y
    tube = np.zeros(al.shape, np.uint8)                   # the arms hang past the hem and must not be cut with it
    sleeves = 0
    wide = np.linalg.norm(P["l_sho"] - P["r_sho"])
    for a in ("l", "r"):
        cv2.line(tube, P[a + "_sho"].astype(int), P[a + "_elb"].astype(int), 1, int(0.34 * wide))
        hidden = sorted((P["l_sho"][0], P["r_sho"][0]))     # a hand behind the back: its forearm ends at the torso
        end = P[a + "_wri"]
        if hidden[0] < end[0] < hidden[1]:
            end = P[a + "_elb"] + 0.55 * (end - P[a + "_elb"])
        along = (P[a + "_elb"] + np.linspace(0.15, 0.85, 40)[:, None] * (end - P[a + "_elb"])) / K
        along = np.clip(along.astype(int), 0, np.array(bare.shape[::-1]) - 1)
        if bare[along[:, 1], along[:, 0]].mean() < 0.5:      # a bare forearm carries no sleeve to protect
            cv2.line(tube, P[a + "_elb"].astype(int), end.astype(int), 1, int(0.27 * wide))
            sleeves += 1
    fat = np.zeros(al.shape, np.uint8)                    # a wider one for finding the hem, where no sleeve may vote
    for a in ("l", "r"):
        cv2.polylines(fat, [np.array([P[a + "_sho"], P[a + "_elb"], P[a + "_wri"]], np.int32)], False, 1, int(0.42 * wide))
    body = (al > 0.5) & (fat == 0)
    bottom = np.where(body.any(0), body.shape[0] - 1 - np.argmax(body[::-1], 0), 0)
    g = cv2.cvtColor(cv2.resize(src, (al.shape[1], al.shape[0]), interpolation=cv2.INTER_CUBIC), cv2.COLOR_RGB2GRAY)
    ink = np.clip((cv2.morphologyEx(g, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))).astype(np.float32) - g) / 70, 0, 1)
    W = int(0.05 * t); off = np.arange(-W, W + 1); steps = np.arange(-3, 4)

    def seam(inner):
        x = np.nonzero(bottom > sho_y + 0.55 * t)[0]
        if inner:
            x = x[(x > min(P["l_sho"][0], P["r_sho"][0])) & (x < max(P["l_sho"][0], P["r_sho"][0]))]
        if len(x) < 100:
            return None
        y = bottom[x].astype(float); w = np.ones(len(x))
        for _ in range(12):                                   # robust parabola: tails below and bites above are outliers
            c = np.polyfit(x, y, 2, w=w); r = y - np.polyval(c, x)
            w = np.where(r > 3 * K, 0.02, np.where(r < -5 * K, 0.1, 1.0))
        inl = x[np.abs(y - np.polyval(c, x)) < 3 * K]
        if len(inl) < 100:
            return None
        xs = np.arange(inl.min(), inl.max() + 1); q = np.polyval(c, xs)
        rows = np.clip((q[:, None] + off).astype(int), 0, al.shape[0] - 1)
        unary = ink[rows, xs[:, None]] - 0.25 * np.abs(off) / W
        total = unary[0].copy(); back = np.zeros(unary.shape, np.int8)
        for i in range(1, len(xs)):
            cand = np.stack([np.where((np.arange(len(off)) + d >= 0) & (np.arange(len(off)) + d < len(off)),
                                      total[np.clip(np.arange(len(off)) + d, 0, len(off) - 1)] - 0.02 * abs(d), -1e9) for d in steps])
            k = cand.argmax(0); back[i] = steps[k]; total = unary[i] + cand[k, np.arange(len(off))]
        j = np.zeros(len(xs), int); j[-1] = total.argmax()
        for i in range(len(xs) - 1, 0, -1):
            j[i - 1] = j[i] + back[i, j[i]]
        path = rows[np.arange(len(xs)), j]
        return float((ink[path, xs] > 0.45).mean()), xs, q, path

    # two readings of where the hem roughly is (sleeves beside the body can mislead either one): keep the better drawn one
    found = [f for f in (seam(True), seam(False)) if f]
    if not found:
        return al
    on, xs, q, path = max(found, key=lambda f: f[0])
    print("  drawn hem line under %.0f%% of the bottom edge" % (100 * on))
    if on < 0.7:
        return al
    low = np.where(ink[np.clip(path[:, None] + np.arange(0, 3 * K), 0, al.shape[0] - 1), xs[:, None]] > 0.45, 1, 0)
    path = path + np.argmin(low, 1) + 2                   # the lower side of the drawn line
    w = np.ones(len(xs))
    for _ in range(12):                                   # at its ends the seam wanders off down the legwear's lines
        c = np.polyfit(xs, path, 2, w=w); r = path - np.polyval(c, xs)
        w = np.where(np.abs(r) > 3 * K, 0.02, 1.0)
    path = np.clip(path, (np.polyval(c, xs) - 3 * K).astype(int), (np.polyval(c, xs) + 2 * K).astype(int))
    path = cv2.GaussianBlur(np.median(np.lib.stride_tricks.sliding_window_view(np.pad(path, 15, "edge"), 31), 1).astype(np.float32)[None],
                            (0, 0), 4, borderType=cv2.BORDER_REPLICATE)[0].round().astype(int)     # one hem, not a staircase
    yy = np.arange(al.shape[0])[:, None]
    # where the mask's own edge already runs with the drawn line it is left exactly as it is: only bites and tails are fixed
    was = al[:, xs] > 0.5
    edge = al.shape[0] - 1 - np.argmax(was[::-1], 0)
    off_line = cv2.dilate((np.abs(edge - path) > 6 * K).astype(np.uint8)[None], np.ones((1, 8 * K + 1), np.uint8))[0] > 0
    lo, hi = sorted((P["l_sho"][0], P["r_sho"][0]))
    lo, hi = lo - 0.25 * (hi - lo), hi + 0.25 * (hi - lo)                   # past the torso the sleeves hang: leave them whole
    off_line &= (xs > lo) & (xs < hi)
    cut = (yy > path[None]) & (tube[:, xs] == 0) & off_line[None]
    fill = (yy <= path[None]) & (yy > (q - W)[None]) & off_line[None]
    # a bite is filled only with what is the garment's own cloth: a slot that shows the legwear stays open
    lab4 = cv2.resize(cv2.cvtColor(src, cv2.COLOR_RGB2LAB), (al.shape[1], al.shape[0]), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    cloth = np.median(lab4[al > 0.5][::17], 0)
    n, cc, _, _ = cv2.connectedComponentsWithStats((fill & (al[:, xs] <= 0.5)).astype(np.uint8), 4)
    for i in range(1, n):
        if np.linalg.norm(np.median(lab4[:, xs][cc == i], 0) - cloth) > 30:
            fill &= cc != i
    out = al.copy(); part = out[:, xs]
    print("  hem: cut %d px below the line, filled %d px above it" % (int((part[cut] > 0.5).sum()), int((part[fill] <= 0.5).sum())))
    part[cut] = 0; part[fill] = 1; out[:, xs] = part
    ext = np.interp(np.arange(al.shape[1]), xs, path)
    # a drawn piece that lies mostly under the hem and is no sleeve (flap, pocket, pouch) is part of the legwear
    full = cv2.morphologyEx(g, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))).astype(int) - g
    lines = cv2.dilate((full > 30).astype(np.uint8), np.ones((3, 3), np.uint8))
    n, cc, st, cen = cv2.connectedComponentsWithStats((out > 0.5).astype(np.uint8) & (1 - lines), 4)
    under = np.bincount(cc[yy > (ext - K)[None]], minlength=n) / np.maximum(st[:, 4], 1)
    arm = np.bincount(cc[tube > 0], minlength=n) / np.maximum(st[:, 4], 1)
    aside = np.abs(cen[:, 0] - (xs[0] + xs[-1]) / 2) > 0.35 * len(xs)          # pouches hang at the sides
    gone = np.nonzero((under > np.where(aside, 0.35 if sleeves else 0.15, 0.6)) & (arm < 0.3) & (st[:, 4] > 100) & (st[:, 4] < 0.02 * (out > 0.5).sum()))[0]
    if not sleeves:                       # no sleeve can hang there, so a small drawn thing low at either side is kit on the belt
        low_down = cen[:, 1] > ext[np.clip(cen[:, 0].astype(int), 0, al.shape[1] - 1)] - 0.12 * t
        kit = np.nonzero(aside & low_down & (arm < 0.3) & (st[:, 4] > 5000) & (st[:, 4] < 0.02 * (out > 0.5).sum()))[0]
        gone = np.union1d(gone, kit).astype(int)
    gone = gone[gone > 0]
    if sleeves:                                        # a sleeve's edge strips are not the legwear's
        gone = gone[(cen[gone, 0] > lo) & (cen[gone, 0] < hi)]
    if len(gone):
        drop = cv2.dilate(np.isin(cc, gone).astype(np.uint8), np.ones((11, 11), np.uint8))
        drop &= (yy > (ext - K - (0 if sleeves else 0.2 * t))[None]).astype(np.uint8)
        print("  drawn pieces under the hem removed: %d px" % int((out[drop > 0] > 0.5).sum()))
        out[drop > 0] = 0
    # line ends of the legwear that hang from the hem, also just past the ends of the seam: thinner than any cloth
    solid = (out > 0.5).astype(np.uint8)
    thin = solid & (1 - cv2.morphologyEx(solid, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))))
    near = (np.arange(al.shape[1]) >= xs[0] - 0.1 * len(xs)) & (np.arange(al.shape[1]) <= xs[-1] + 0.1 * len(xs))
    n, cc, st, _ = cv2.connectedComponentsWithStats(thin, 8)
    thin = np.isin(cc, np.nonzero(st[:, 4] >= 40 * K * K)[0][1:])          # a rounded-off corner is not a hanging end
    out[thin & (yy > (ext - 2 * K)[None]) & ((tube == 0) | near[None])] = 0
    return out

def not_face(s, lab, ks, LABELS):
    """White piping down an open jacket gets labelled "face". Below the chest, a face pixel that is not skin-coloured is cloth."""
    face = lab == LABELS.index("face")
    nose, sho = ks[NAMES.index("nose"), 1], ks[[NAMES.index("l_sho"), NAMES.index("r_sho")], 1].mean()
    above = face.copy(); above[int(nose + 0.5 * (sho - nose)):] = False
    if not above.any():
        return lab
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    wrong = face & (np.linalg.norm(c[..., 1:] - 128, axis=2) < 8)          # white or grey: skin, lit or shaded, has colour
    wrong[:int(sho + 0.3 * (sho - nose))] = False
    out = lab.copy(); out[wrong] = LABELS.index("upper")
    return out

def stripes(s, lab, m, LABELS):
    """White piping is the backdrop's colour and the parser calls it backdrop (or face). A pale stripe a few pixels wide, long,
    with garment on both sides, is trim."""
    pale = (cv2.cvtColor(s, cv2.COLOR_RGB2GRAY) > 190).astype(np.uint8)
    closed = cv2.morphologyEx(m & (1 - pale), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    gap = closed & pale & np.isin(lab, [LABELS.index(k) for k in ("bg", "face", "upper", "dress")]).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(gap, 8)
    long = [i for i in range(1, n) if max(st[i, 2], st[i, 3]) >= 25 and st[i, 4] <= 8 * max(st[i, 2], st[i, 3])]
    return np.isin(cc, long).astype(np.uint8)

def shoulder_straps(s, lab, m, LABELS, ks):
    """Thin straps the parser reads as skin: the garment's own colour, clearly not the skin's, running from the garment up to the
    shoulder."""
    face = lab == LABELS.index("face")
    if not face.any() or not m.any():
        return np.zeros(m.shape, np.uint8)
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    cloth, skin = np.median(c[m > 0], 0), np.median(c[face], 0)
    if np.linalg.norm(cloth[1:] - skin[1:]) < 16:          # a skin-toned garment cannot be traced by colour
        return np.zeros(m.shape, np.uint8)
    sho = ks[[NAMES.index("l_sho"), NAMES.index("r_sho")], 1].mean()
    t = ks[[NAMES.index("l_hip"), NAMES.index("r_hip")], 1].mean() - sho
    to_cloth, to_skin = np.linalg.norm(c[..., 1:] - cloth[1:], axis=2), np.linalg.norm(c[..., 1:] - skin[1:], axis=2)
    cand = (((to_cloth < 10) & (to_skin > 12) | (to_cloth < 17) & (to_skin > to_cloth)) & (c[..., 0] > 60)).astype(np.uint8)     # a lit strap is paler
    cand[int(sho + 0.3 * t):] = 0
    cand &= 1 - cv2.dilate(m, np.ones((3, 3), np.uint8))
    cand &= 1 - np.isin(lab, [LABELS.index("hair"), LABELS.index("hat"), LABELS.index("scarf")]).astype(np.uint8)
    cand = cv2.morphologyEx(cand, cv2.MORPH_CLOSE, np.ones((11, 5), np.uint8))     # a strap is crossed by its own drawn lines
    n, cc, st, _ = cv2.connectedComponentsWithStats(cand, 8)
    near = cv2.dilate(m, np.ones((15, 15), np.uint8)) > 0
    keep = [i for i in range(1, n) if st[i, 1] < sho + 0.05 * t and st[i, 3] >= 20 and st[i, 4] <= 14 * st[i, 3] and near[cc == i].any()]
    return np.isin(cc, keep).astype(np.uint8)

def underarms(lab, LABELS, ks):
    """The patch under each bare shoulder, where skin can lie against the side of a strap top. Empty for sleeved shoulders."""
    sho = ks[[NAMES.index("l_sho"), NAMES.index("r_sho")], :2]
    wide = float(np.linalg.norm(sho[0] - sho[1]))
    zone = np.zeros(lab.shape, np.uint8)
    for (x, y), bare in zip(sho, bare_shoulders(np.isin(lab, [LABELS.index("armL"), LABELS.index("armR")]), sho)):
        if bare:
            zone[max(0, int(y)):int(y + 0.7 * wide), max(0, int(x - 0.3 * wide)):int(x + 0.3 * wide)] = 1
    return zone

def skin_shown(s, lab, m, LABELS, zone=None):
    """Skin the matte took in beside the arms (an underarm, a wrist past a cuff): a drawn piece next to an arm that has the
    skin's colour, or its yellowness in shadow, and not the garment's."""
    face = lab == LABELS.index("face")
    none = np.zeros(m.shape, np.uint8)
    if not face.any() or not m.any():
        return none
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    cloth, skin = np.median(c[m > 0], 0), np.median(c[face], 0)
    if np.linalg.norm(cloth[1:] - skin[1:]) < 12:          # a skin-toned garment cannot be told from it by colour
        return none
    big = cv2.resize(s, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY)
    lines = cv2.morphologyEx(g, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)).astype(int) - g > 18
    b = cv2.cvtColor(big, cv2.COLOR_RGB2LAB).astype(np.float32)
    n, cc, st, _ = cv2.connectedComponentsWithStats((~lines).astype(np.uint8), 4)
    arm = cv2.dilate(np.isin(lab, [LABELS.index("armL"), LABELS.index("armR")]).astype(np.uint8), np.ones((5, 5), np.uint8))
    arm = cv2.resize(arm, None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST) > 0
    touches = np.zeros(n, bool); touches[cc[arm]] = True
    out = np.zeros(cc.shape, np.uint8)
    for i in range(1, n):
        x, y, w, h, area = st[i]
        if not touches[i] or not 150 <= area < 0.01 * g.size:
            continue
        win = (slice(y, y + h), slice(x, x + w))
        px = b[win][cc[win] == i]
        v = np.median(px, 0)
        near = (np.linalg.norm(px[:, 1:] - v[1:], axis=1) < 9) & (np.abs(px[:, 0] - v[0]) < 45)
        if near.mean() < 0.8:                    # skin is one hue in a narrow range of light; a flag that averages to it is not
            continue
        flesh = np.linalg.norm(v[1:] - skin[1:]) < 8
        shaded = abs(v[2] - skin[2]) < 4 and abs(v[2] - cloth[2]) >= 7 and v[1] > skin[1] and v[0] < skin[0]
        if flesh or shaded:
            out[win][cc[win] == i] = 1
    # Against a near-black garment the art's own line cannot be seen, and the skin beside it joins the cloth's region.
    # Take it by colour there: flesh in the arm's own range of light, in a piece that reaches an arm.
    L, A, Bc = b[..., 0], b[..., 1], b[..., 2]
    lit = (np.linalg.norm(b[..., 1:] - skin[1:], axis=2) < 6) & (np.abs(L - skin[0]) < 40)
    shade = (np.abs(Bc - skin[2]) < 8) & (A >= skin[1]) & (A < skin[1] + 14) & (L < skin[0]) & (L > skin[0] - 90)   # shadow reddens
    fm = ((lit | shade) & (np.linalg.norm(b[..., 1:] - cloth[1:], axis=2) >= 10) & ~lines).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(fm, 4)
    reach = np.zeros(n, bool)                       # across the one drawn crease that can lie between an underarm and its arm
    reach[cc[cv2.dilate(arm.astype(np.uint8), np.ones((13, 13), np.uint8)) > 0]] = True
    # solid near-black or navy cloth: not line work, and not the warm shadow inside a cuff
    black = cv2.erode(((b[..., 0] < 85) & (b[..., 1] < 140) & (b[..., 2] < 134)).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    black = cv2.dilate(black.astype(np.uint8), np.ones((25, 25), np.uint8))
    # only the part of the skin that lies by the black cloth: anywhere else the pass above has seen the edge
    bare = np.isin(cc, [i for i in range(1, n) if reach[i] and 80 <= st[i, 4] < 0.01 * g.size]).astype(np.uint8) & black
    bare &= (cv2.dilate(arm.astype(np.uint8), np.ones((31, 31), np.uint8)) > 0).astype(np.uint8)      # and by an arm: not fur at a collar
    if zone is not None:
        bare &= cv2.resize(zone, (bare.shape[1], bare.shape[0]), interpolation=cv2.INTER_NEAREST)
    deep = np.zeros(cc.shape, np.uint8)
    if zone is not None and cloth[2] <= skin[2] - 7:
        # Inside an armhole the skin is in deep, reddened shadow and no line joins it to the arm. Its yellowness stays
        # that of skin, which pink, blue or black cloth does not have. Only under a bare shoulder.
        fm = ((np.abs(Bc - skin[2]) < 4) & (A >= skin[1] + 5) & (A < skin[1] + 20) & (L < skin[0]) & (L > skin[0] - 90) & ~lines)
        fm = fm.astype(np.uint8) & cv2.resize(zone, (cc.shape[1], cc.shape[0]), interpolation=cv2.INTER_NEAREST)
        n, cc, st, _ = cv2.connectedComponentsWithStats(fm, 4)
        deep = np.isin(cc, [i for i in range(1, n) if 200 <= st[i, 4]]).astype(np.uint8)
    bare |= deep
    rim = lines | (np.linalg.norm(b[..., 1:] - skin[1:], axis=2) < 16)      # its crease and soft edge, not left as hairs and bumps
    out |= bare | (cv2.dilate(bare, np.ones((11, 11), np.uint8)) & rim.astype(np.uint8))
    out = cv2.dilate(out, np.ones((3, 3), np.uint8))
    return cv2.resize(out, (s.shape[1], s.shape[0]), interpolation=cv2.INTER_NEAREST)

def head(lab, LABELS, ks, worn):
    """The face, what it wears, and the hair joined to it, above the chin: no top or dress is ever drawn there, whatever the
    parser calls a pair of glasses. The chin is taken halfway from the nose to the shoulders: the parser's "face" runs on
    down an open neckline."""
    nose, sho = ks[NAMES.index("nose"), 1], ks[[NAMES.index("l_sho"), NAMES.index("r_sho")], 1].mean()
    chin = int(nose + 0.5 * (sho - nose))
    face = lab == LABELS.index("face")
    face[chin:] = False
    if not face.any():
        return face
    ys, xs = np.nonzero(face)
    hull = np.zeros(lab.shape, np.uint8); cv2.fillConvexPoly(hull, cv2.convexHull(np.stack([xs, ys], 1).astype(np.int32)), 1)
    n, cc = cv2.connectedComponents(hull | (lab == LABELS.index("hair")).astype(np.uint8), 8)
    worn_head = cv2.dilate(np.isin(cc, np.unique(cc[hull > 0])).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    worn_head &= ~np.isin(lab, [LABELS.index(k) for k in worn])
    eyes = cv2.erode(hull, np.ones((7, 7), np.uint8)) > 0            # inside the face, "garment" is a pair of glasses
    out = eyes | worn_head
    out[int(nose + 0.2 * (sho - nose)):] = False                     # below the mouth a collar or a lock of hair crosses:
    return out | face                                                # there only the face's own skin goes

def matte(s, lab, m, LABELS, snap=False, keep=None):
    """Snap the parser's rough mask to the art's own line work: watershed at 4x between sure garment and sure not-garment,
    then take in the outline stroke. Returns (4x art, 4x mask)."""
    big = cv2.resize(s, None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC)
    m4 = (cv2.resize(m.astype(np.float32), None, fx=K, fy=K, interpolation=cv2.INTER_LINEAR) > 0.5).astype(np.uint8)
    el = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    away = backdrop_of(s, lab)
    plain = away < 8
    # the art scatters white sparkles over its backdrop; one beside a sleeve gets welded on and leaves a stray loop
    bright = ((lab == LABELS.index("bg")) & (away >= 8) & (away < 30) & (cv2.cvtColor(s, cv2.COLOR_RGB2GRAY) > 242)).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(bright, 8)
    for i in range(1, n):
        x, y, w_, h, area = st[i]
        if area > 300 or area < 12 or not 0.4 <= w_ / h <= 2.5:      # a sparkle is small and round, a halo is long
            continue
        win = (slice(max(0, y - 4), y + h + 4), slice(max(0, x - 4), x + w_ + 4))
        here = cc[win] == i
        ring = cv2.dilate(here.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool) & ~here
        if plain[win][ring].mean() > 0.55:                  # isolated on the backdrop: a sparkle, not part of a garment
            plain[win] |= cv2.dilate(here.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    face = lab == LABELS.index("face")
    if face.any():
        plain |= np.linalg.norm(c - np.median(c[face], 0), axis=2) < 9
    plain4 = cv2.resize(plain.astype(np.uint8), None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST) > 0
    fg = cv2.erode(m4, el(17)) > 0
    if keep is not None and keep.any():
        keep4 = cv2.resize(keep.astype(np.uint8), None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST) > 0
        plain4 &= ~keep4
        fg |= cv2.erode(keep4.astype(np.uint8), el(9)) > 0
    if snap:
        plain4 &= m4 == 0                     # a split mask never holds backdrop, so white stripes inside it are cloth
    other = np.isin(lab, [LABELS.index(k) for k in ("skirt", "pants", "belt", "hair", "hat", "bag", "scarf", "armL", "armR", "face")]) & (m == 0)
    other4 = cv2.resize(other.astype(np.uint8), None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST) > 0
    bgm = (cv2.dilate(m4, el(41)) == 0) | ((plain4 | (other4 & (cv2.dilate(m4, el(9)) == 0))) & ~fg)
    marks = np.zeros(m4.shape, np.int32); marks[bgm] = 1; marks[fg] = 2
    cv2.watershed(cv2.cvtColor(cv2.GaussianBlur(big, (0, 0), 1.0), cv2.COLOR_RGB2BGR), marks)
    out = (marks == 2).astype(np.uint8)
    dark = (cv2.cvtColor(big, cv2.COLOR_RGB2GRAY) < 120).astype(np.uint8)
    for _ in range(5):                                   # take in most of the art's own stroke; outline() redraws it evenly
        out |= cv2.dilate(out, np.ones((3, 3), np.uint8)) & dark
    if snap:                    # only for a top split out of a merged outfit, whose rough mask stops short of the art's edge
        # Where the garment reaches the figure's silhouette, its edge IS the silhouette, which flat art draws exactly: take in the
        # whole band of figure pixels along the backdrop (6 source px), never arm, face or hair, never below the garment.
        bare = np.isin(lab, [LABELS.index(k) for k in ("armL", "armR", "face", "hair")]) & (m == 0)
        worn_over = np.isin(lab, [LABELS.index(k) for k in ("belt", "bag")]).astype(np.uint8)    # belts and pouches stay behind
        bare |= cv2.dilate(worn_over, np.ones((9, 9), np.uint8)) > 0
        plain_bg = (backdrop_of(s, lab) < 8).astype(np.uint8)
        band = (cv2.dilate(plain_bg, np.ones((13, 13), np.uint8)) > 0) & (plain_bg == 0) & ~bare
        band4 = (cv2.resize(band.astype(np.float32), None, fx=K, fy=K, interpolation=cv2.INTER_LINEAR) > 0.5).astype(np.uint8)
        band4[np.nonzero(out.any(1))[0].max() + 8:] = 0
        for _ in range(24):
            out |= cv2.dilate(out, np.ones((3, 3), np.uint8)) & band4
    nick = cv2.morphologyEx(out, cv2.MORPH_CLOSE, el(29))        # bites narrower than 7 px where a neighbour's line crossed
    out |= nick & (~(plain4 | other4)).astype(np.uint8)
    out = cv2.medianBlur(out, 13)
    out = (cv2.GaussianBlur(out.astype(np.float32), (0, 0), 6) > 0.5).astype(np.uint8)   # ragged edge of soft, small sources
    n, cc, st, _ = cv2.connectedComponentsWithStats(out, 8)
    out = np.isin(cc, [i for i in range(1, n) if st[i, 4] >= 0.08 * st[1:, 4].max()]).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(1 - out, 4)
    # an opening shows the backdrop only if the parser says so too: a white glint on the cloth is the colour of the backdrop
    behind = cv2.resize(((backdrop_of(s, lab) < 8) & (lab == LABELS.index("bg"))).astype(np.uint8), None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST)
    see = np.bincount(cc.ravel(), behind.ravel(), n) / np.maximum(st[:, 4], 1)
    inside = lambda i: st[i, 0] > 0 and st[i, 1] > 0 and st[i, 4] < 0.04 * out.sum() and see[i] < 0.3
    # a real opening is outlined in ink; a highlight on the cloth that the parser took for backdrop has no line round it
    ink = cv2.dilate(dark, el(9))
    def unlined(i):
        x, y, w_, h = st[i, :4]; win = (slice(max(0, y - 6), y + h + 6), slice(max(0, x - 6), x + w_ + 6))
        here = (cc[win] == i).astype(np.uint8)
        ring = (cv2.dilate(here, el(9)) > 0) & (here == 0)
        return st[i, 0] > 0 and st[i, 1] > 0 and st[i, 4] < 0.01 * out.sum() and ink[win][ring].mean() < 0.3
    out |= np.isin(cc, [i for i in range(1, n) if st[i, 4] < 100 * K * K or inside(i) or unlined(i)]).astype(np.uint8)
    # The mask reaches into the point of a V (armpit, neckline) and keeps the backdrop or skin there, which later shows as
    # a speck behind a stray bar. Give it back, only where the opening runs narrow, and only for a garment whose own cloth
    # cannot be mistaken for either: white and cream cloth sit within a few units of a cream backdrop and of skin.
    core = cv2.erode(out, el(33)) > 0
    lookalike = float(plain4[core].mean()) if core.any() else 1.0
    print("  cloth that looks like backdrop or skin: %.1f%%" % (100 * lookalike))
    if lookalike < 0.02:
        back = out & plain4.astype(np.uint8)
        open_side = 1 - out
        tip = open_side & (1 - cv2.morphologyEx(open_side, cv2.MORPH_OPEN, el(49)))
        for _ in range(48):
            tip |= cv2.dilate(tip, np.ones((3, 3), np.uint8)) & back
        out &= 1 - (tip & back)
    return big, out

def outline(pm):
    """Give the fitted garment one even edge in the base's own manner: thin stubs off, the contour smoothed along its
    length (it may move at most 1.5 px), one stroke in the art's line colour. All at 4x, premultiplied in and out."""
    al = (pm[..., 3] > 0.5).astype(np.uint8)
    al = cv2.morphologyEx(al, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    # thin stubs with no fabric in them (a line of the source's arm or strap): off. A collar tip is fabric and stays.
    thin = al & (1 - cv2.morphologyEx(al, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))))
    col = (pm[..., :3] / np.maximum(pm[..., 3], 1e-6)[..., None]).clip(0, 255)
    lab = cv2.cvtColor(col.astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)
    inkless = col.sum(2) >= 270
    body = lab[(cv2.erode(al, np.ones((25, 25), np.uint8)) > 0) & inkless]
    cv2.setRNGSeed(0)
    _, _, pal = cv2.kmeans(body[:: max(1, len(body) // 20000)], 8, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0), 3, cv2.KMEANS_PP_CENTERS)
    ys, xs = np.nonzero(thin)
    fabric = np.zeros(al.shape, bool)
    fabric[ys, xs] = (np.linalg.norm(lab[ys, xs][:, None] - pal[None], axis=2).min(1) < 12) & inkless[ys, xs]
    n, cc, st, _ = cv2.connectedComponentsWithStats(thin, 8)
    share = np.bincount(cc.ravel(), fabric.ravel(), n) / np.maximum(st[:, 4], 1)
    al &= (~((share[cc] < 0.25) & (thin > 0))).astype(np.uint8)
    out = np.zeros(al.shape, np.uint8); polys = []
    g = cv2.getGaussianKernel(49, 8.0).ravel()
    for c in cv2.findContours(al, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]:
        p = c[:, 0].astype(np.float64)
        if cv2.contourArea(c) < 40 * K * K:
            continue
        q = np.stack([np.convolve(np.pad(p[:, i], 24, mode="wrap"), g, "valid") for i in (0, 1)], 1)
        d = q - p; n = np.linalg.norm(d, axis=1)
        q = np.round((p + d * np.minimum(1, 6.0 / np.maximum(n, 1e-9))[:, None]) * 16).astype(np.int32)
        polys.append(q)
        one = np.zeros(al.shape, np.uint8); cv2.fillPoly(one, [q], 1, cv2.LINE_8, 4); out ^= one
    rgb = pm[..., :3] / np.maximum(pm[..., 3], 1e-6)[..., None]
    rgb[pm[..., 3] <= 0.5] = 0
    core = cv2.erode((pm[..., 3] > 0.99).astype(np.uint8), np.ones((3, 3), np.uint8))
    need = (out > 0) & (core == 0)                       # pixels the smoothing added take the nearest garment colour
    if need.any():
        _, lab = cv2.distanceTransformWithLabels((core == 0).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
        src = rgb[core > 0]
        grow = (out > 0) & (pm[..., 3] <= 0.5)
        rgb[grow] = src[lab[grow] - 1]
    rim = (al > 0) & ~(cv2.erode(al, np.ones((9, 9), np.uint8)) > 0)
    dark = rim & (rgb.sum(2) < 270)
    line = np.median(rgb[dark], 0) if dark.sum() > 100 else np.array(T.LINE, np.float32)
    stroke = np.zeros(al.shape, np.uint8)
    cv2.polylines(stroke, polys, True, 255, 12, cv2.LINE_AA, 4)          # clipped to the garment: 1.5 px at base size stays
    w = stroke.astype(np.float32)[..., None] / 255
    lum = rgb.sum(2, keepdims=True)
    rgb = np.where((lum > line.sum()), rgb * (1 - w) + line.astype(np.float32) * w, rgb)      # never lighten a darker line
    a = out.astype(np.float32)
    return np.dstack([rgb * a[..., None], a]).astype(np.float32)

def torso_line():
    """x of the outer side of the torso's far-side line, per row of FAR_ROWS."""
    g = cv2.cvtColor(T.base_rgba()[..., :3], cv2.COLOR_RGB2GRAY)
    x, xs = 138, []
    for y in range(*FAR_ROWS):
        x = x - 3 + int(g[y, x - 3:x + 4].argmin())
        xs.append(x + 1)                  # just inside the line: the garment's own stroke takes its place
    return np.array(xs, np.float32)

def conform_far(al):
    """Move a fitted garment's far-side edge onto the torso line: a row-wise shift that fades out toward the garment's middle.
    Returns the backward displacement (base pixels), or None where there is nothing to conform."""
    H, W = al.shape
    xt = torso_line(); ys = np.arange(*FAR_ROWS)
    edge, have = np.zeros(len(ys), np.float32), np.zeros(len(ys), bool)
    for i, y in enumerate(ys):
        lo = int(xt[i]) - 30
        run = np.convolve((al[y, lo:lo + 90] > 0.5).astype(int), np.ones(8, int), "valid")
        if (run == 8).any() and not (run[0] == 8):
            edge[i], have[i] = lo + int(np.argmax(run == 8)), True
    if not have.any():
        return None
    low = np.nonzero(ys > 600)[0]                    # the side seam ends where the edge turns inward into the hem
    turn = [i for i in low if have[i] and have[i - 6:i].any() and edge[i] - edge[i - 6:i][have[i - 6:i]].min() > 5]
    end = turn[0] - 2 if turn else len(ys)
    have[end:] = False
    outer = np.array([np.argmax(T.base_rgba()[y, :, 3] > 128) for y in ys], np.float32)
    # A garment may stand off the torso over the far arm (a flared hem does), but only if the arm still reads as an arm
    # along the whole seam; otherwise the whole seam sits on the torso line. One choice per seam, so the edge stays smooth.
    over = have & (edge < xt - 2) & (xt - outer >= 14)
    want = edge if over.any() and (edge - outer)[over].min() >= 14 else xt
    dx = np.where(have, np.clip(want - edge, -25, 25), 0)
    edge = np.interp(ys, ys[have], edge[have])
    g = cv2.getGaussianKernel(19, 3.0).ravel()
    smooth = lambda v: np.convolve(np.pad(v, 9, mode="edge"), g, "valid")
    last = np.nonzero(have)[0].max()
    dx[last + 1:] = dx[last]                          # below the seam the hem corner moves with it, then the shift dies out
    dx = smooth(dx) * np.clip((ys - ys[0]) / 10.0, 0, 1) * np.clip((last + 45 - np.arange(len(ys))) / 15.0, 0, 1)
    d = np.zeros((H, W, 2), np.float32)
    xx = np.arange(W, dtype=np.float32)
    for i, y in enumerate(ys):
        fade = np.clip(1 - (xx - edge[i] - 3) / 70.0, 0, 1) * np.clip((xx - edge[i] + 40) / 15.0, 0, 1)
        d[y, :, 0] = dx[i] * fade
    return d

def near_line():
    """x of the torso's own line where the near (viewer's right) arm passes behind it, per row."""
    g = cv2.cvtColor(T.base_rgba()[..., :3], cv2.COLOR_RGB2GRAY)
    x, out = 338, {}
    for y in range(*NEAR_ROWS):
        x = x - 3 + int(g[y, x - 3:x + 4].argmin()) if y > NEAR_ROWS[0] else x
        out[y] = x
    return out

def stops_short(G):
    """Five or more rows where the garment ends 3 to 8 px inside the near torso line."""
    short = 0
    for y, x in near_line().items():
        run = np.nonzero(G[y, x - 12:x + 13])[0]
        short += bool(len(run)) and -8 <= run.max() - 12 <= -3
    return short >= 5

def conform_near(al):
    """A garment edge that stops a few px short of that line leaves it showing as a second outline beside the garment's own.
    Move such an edge out onto the line. Returns the backward displacement, or None."""
    H, W = al.shape
    ys = np.arange(NEAR_ROWS[0] - 36, NEAR_ROWS[1] + 36)
    dx, edge, have = np.zeros(len(ys)), np.zeros(len(ys)), np.zeros(len(ys), bool)
    for y, x in near_line().items():
        run = np.nonzero(al[y, x - 12:x + 13] > 0.5)[0]
        if len(run) and x - 8 <= x - 12 + run.max() <= x:
            i = y - ys[0]
            edge[i], have[i] = x - 12 + run.max(), True
            dx[i] = x + 1 - edge[i]
    if not have.any():
        return None
    at = np.nonzero(have)[0]
    edge = np.interp(np.arange(len(ys)), at, edge[at])
    # one shift for the whole seam, ramped in and out: a shift that follows the edge row by row puts a kink in the line
    ramp = np.clip((np.arange(len(ys)) - at.min() + 28) / 28.0, 0, 1) * np.clip((at.max() + 28 - np.arange(len(ys))) / 28.0, 0, 1)
    dx = np.percentile(dx[at], 80) * ramp
    xx = np.arange(W, dtype=np.float32)
    d = np.zeros((H, W, 2), np.float32)
    for i, y in enumerate(ys):
        d[y, :, 0] = dx[i] * np.clip(1 - (edge[i] - 3 - xx) / 40.0, 0, 1) * np.clip((edge[i] + 40 - xx) / 15.0, 0, 1)
    return d

def warp(a, d):
    """Sample `a` (any scale) through a backward displacement given at base size."""
    h, w = a.shape[:2]; k = w // d.shape[1]
    if k > 1:
        d = cv2.resize(d, (w, h), interpolation=cv2.INTER_LINEAR) * k
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return cv2.remap(a, xx - d[..., 0], yy - d[..., 1], cv2.INTER_LINEAR)

def settle(pm):
    """4x premultiplied RGBA (float) -> base-size straight RGBA, anti-aliased by area averaging."""
    a = cv2.resize(pm, (T.W, T.H), interpolation=cv2.INTER_AREA)
    al = a[..., 3]
    out = np.dstack([a[..., :3] / np.maximum(al, 1e-6)[..., None], al * 255]).clip(0, 255).round().astype(np.uint8)
    out[out[..., 3] < 8] = 0
    return out

def lineart_top(s, lab, ks, LABELS):
    """A top that the parser merged with same-coloured legwear: the artist drew a hem between them. Take the cloth regions
    enclosed by line work that sit on the torso and do not run down past the hips. None if the torso is mostly labelled."""
    P = {n: ks[NAMES.index(n), :2] for n in ("l_sho", "r_sho", "l_hip", "r_hip")}
    poly = np.array([P["l_sho"], P["r_sho"], P["r_hip"], P["l_hip"]], np.int32)
    torso = np.zeros(lab.shape, np.uint8); cv2.fillPoly(torso, [poly], 1)
    legs = np.isin(lab, [LABELS.index(k) for k in ("pants", "skirt")])
    chest = torso.copy(); chest[int(np.nonzero(torso.any(1))[0].mean()):] = 0
    if legs[chest > 0].mean() < 0.25:
        return None
    sho_y = (P["l_sho"][1] + P["r_sho"][1]) / 2; hip_y = (P["l_hip"][1] + P["r_hip"][1]) / 2; t = hip_y - sho_y
    big = cv2.resize(s, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY)
    lines = (cv2.morphologyEx(g, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)).astype(int) - g > 18).astype(np.uint8)
    lines = cv2.dilate(lines, np.ones((3, 3), np.uint8))
    up = lambda a: cv2.resize(a.astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST)
    cloth = up(np.isin(lab, [LABELS.index(k) for k in ("upper", "dress", "pants", "skirt")]))
    # the parser's edge runs inside the art's own: let the regions reach it, but never into backdrop or skin
    c = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(np.float32)
    off = open_sky(s, lab)
    face = lab == LABELS.index("face")
    clothes = np.isin(lab, [LABELS.index(k) for k in ("upper", "dress", "pants", "skirt")])
    off |= (np.linalg.norm(c - np.median(c[face], 0), axis=2) < 16) & ~clothes       # tan camouflage is not skin
    off |= np.isin(lab, [LABELS.index(k) for k in ("face", "hair", "armL", "armR")])
    cloth = cv2.dilate(cloth, np.ones((19, 19), np.uint8)) & (1 - up(off))
    n, cc, st, cen = cv2.connectedComponentsWithStats((1 - lines) & cloth, 4)
    keep = [i for i in range(1, n) if st[i, 4] > 120 and st[i, 1] + st[i, 3] <= 2 * (hip_y + 0.45 * t)
            and 2 * (sho_y - 0.3 * t) <= cen[i, 1] <= 2 * (hip_y + 0.2 * t)]
    main = max(keep, key=lambda i: st[i, 4])                                  # nothing hangs below the body piece's hem
    keep = [i for i in keep if st[i, 1] + st[i, 3] <= st[main, 1] + st[main, 3] + 12]
    tube = np.zeros(cc.shape, np.uint8)
    wide = int(2 * 0.42 * np.linalg.norm(P["l_sho"] - P["r_sho"]))
    for side in ("l_", "r_"):
        pts = np.array([2 * ks[NAMES.index(side + j), :2] for j in ("sho", "elb", "wri")], np.int32)
        cv2.polylines(tube, [pts], False, 1, wide)
    within = np.bincount(cc.ravel(), tube.ravel(), n) / np.maximum(st[:, 4], 1)
    keep += [i for i in range(1, n) if i not in keep and st[i, 4] > 120 and within[i] > 0.75]
    m = np.isin(cc, keep).astype(np.uint8)
    cc_main = cc == main
    for _ in range(2):                                        # slivers between a seam and the outline belong to it too
        near = cv2.dilate(m, np.ones((11, 11), np.uint8)) > 0
        more = [i for i in np.unique(cc[near]) if i and i not in keep and st[i, 4] < 0.05 * st[main, 4]
                and st[i, 1] + st[i, 3] <= st[main, 1] + st[main, 3] + 4]
        keep += more; m = np.isin(cc, keep).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    patch = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))) & (1 - up(off))
    patch &= (1 - cv2.dilate(up(np.isin(lab, [LABELS.index(k) for k in ("belt", "bag")])), np.ones((9, 9), np.uint8)))
    patch[st[main, 1] + st[main, 3]:] = 0
    m |= patch                                                                 # a sleeve patch at the edge
    # busy fabric (camouflage) breaks into scraps: between the garment's two sides, above the body piece's hem, cloth is cloth
    hem = np.full(m.shape[1], -1)
    body = cc_main
    cols = np.nonzero(body.any(0))[0]
    hem[cols] = body.shape[0] - 1 - np.argmax(body[::-1][:, cols], 0)
    cl = cloth & (1 - cv2.dilate(up(np.isin(lab, [LABELS.index(k) for k in ("belt", "bag")])), np.ones((5, 5), np.uint8)))
    for y in np.nonzero(m.any(1))[0]:
        xs = np.nonzero(m[y])[0]
        span = np.arange(xs[0], xs[-1] + 1)
        span = span[y <= hem[span]]
        m[y, span] |= cl[y, span]
    # a sleeve in busy fabric breaks into scraps outside the body's sides: a sleeve covering the elbow is cloth along the arm
    shw = np.linalg.norm(P["l_sho"] - P["r_sho"])
    worn = np.isin(lab, [LABELS.index(k) for k in ("upper", "dress", "pants", "skirt")])
    for side in ("l_", "r_"):
        sho, elb, wri = (ks[NAMES.index(side + j), :2] for j in ("sho", "elb", "wri"))
        x, y = int(elb[0]), int(elb[1])
        if not worn[max(0, y - 6):y + 7, max(0, x - 6):x + 7].mean() > 0.6:
            continue
        sleeve = np.zeros(cc.shape, np.uint8)
        cv2.polylines(sleeve, [np.array([2 * sho, 2 * elb, 2 * (elb + 1.0 * (wri - elb))], np.int32)], False, 1, int(2 * 0.26 * shw))
        kit = cv2.morphologyEx((g < 50).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
        m |= sleeve & cloth & up(cv2.dilate(worn.astype(np.uint8), np.ones((3, 3), np.uint8))) & (1 - cv2.dilate(kit, np.ones((5, 5), np.uint8)))      # not a holster or pouch worn over the arm
    top = up(lab == LABELS.index("upper")) & cl                    # what the parser does call a top, above the hem, is one
    top[st[main, 1] + st[main, 3]:] = 0
    m |= top
    n, cc, st, _ = cv2.connectedComponentsWithStats(1 - m, 4)                 # badges, pockets, buttons inside
    gap = up(open_sky(s, lab) & (lab == LABELS.index("bg")))                    # but never a see-through to the backdrop
    sky = np.bincount(cc.ravel(), gap.ravel(), n) / np.maximum(st[:, 4], 1)
    m |= np.isin(cc, [i for i in range(1, n) if st[i, 4] < 0.03 * m.sum() and sky[i] < 0.5]).astype(np.uint8)
    return (cv2.resize(m.astype(np.float32), (s.shape[1], s.shape[0]), interpolation=cv2.INTER_AREA) > 0.5).astype(np.uint8)

def thin_runs(line, G, B, limit, gap_limit, top_only=False):
    """Along one row or column: short strips of body between garment and backdrop, and short backdrop slits between
    garment and body. Both are fit errors; the garment has to cover them."""
    kind = np.where(G, 2, np.where(B, 1, 0))
    edges = np.concatenate([[0], np.nonzero(np.diff(kind))[0] + 1, [len(kind)]])
    for i in range(1, len(edges) - 2):
        a, b = edges[i], edges[i + 1]
        k, sides = kind[a], {int(kind[edges[i - 1]]), int(kind[b])}
        if top_only and int(kind[b]) != 2:
            continue                       # in a column only a strip ABOVE the garment counts: below it is just the limb coming out
        if (k == 1 and b - a <= limit and sides == {0, 2}) or (k == 0 and b - a <= gap_limit and sides in ({1, 2}, {2})):
            line[a:b] = True

def fit_zone():
    """Where the garment is expected to cover the body: torso and upper arms. Neck, forearms and hands are left alone."""
    R = np.asarray(Image.open(HERE + "/../base/regions/regions.png"))
    rows = np.arange(R.shape[0])[:, None]
    return np.isin(R, [1, 2, 3, 4]) | (np.isin(R, [6, 10]) & (rows < 360))   # upper arms: shoulder tops only, not sleeve hems

def misfit(G, B, limit=12, gap_limit=6):
    bad = np.zeros(G.shape, bool)
    for y in range(G.shape[0]):
        thin_runs(bad[y], G[y], B[y], limit, gap_limit)
    for x in range(G.shape[1]):
        thin_runs(bad[:, x], G[:, x], B[:, x], limit, gap_limit, True)
    return bad & fit_zone()

def bare_shoulders(bare_arm, sho):
    """For each shoulder keypoint, whether skin rather than sleeve starts right under it."""
    return [bool(bare_arm[int(y) - 4:int(y) + 20, int(x) - 14:int(x) + 15].mean() > 0.2) for x, y in sho]

def held_straps(shape, bare, sho_x, chest_y):
    """Above the chest, on a side whose shoulder is bare, a strap sits where it was drawn and is never dragged outward."""
    hold = np.zeros(shape, bool)
    for k, side_bare in enumerate(bare):
        if side_bare:
            left = sho_x[k] < np.mean(sho_x)
            hold[:max(0, chest_y), slice(0, int(np.mean(sho_x))) if left else slice(int(np.mean(sho_x)), None)] = True
    return hold

def bend(al, B, top=0, hold=None):
    """One smooth displacement field that moves the garment's own outline out over each misfit. No pixels are invented and
    the base is never erased; the art (outline included) is only stretched by a few px. Returns the field."""
    H, W = B.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    total = np.zeros((H, W, 2), np.float32)
    cur = al
    for _ in range(12):
        G = cur > 0.5
        bad = misfit(G, B)
        bad[:top] = False
        if hold is not None:
            bad &= ~hold                          # a strap on a bare shoulder sits where it was drawn; never drag it outward
        if bad.sum() == 0:
            break
        _, lab = cv2.distanceTransformWithLabels((~G).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        gy, gx = np.nonzero(G)
        rim = G & ~(cv2.erode(G.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
        v = np.zeros((H, W, 2), np.float32); w = np.zeros((H, W), np.float32)
        w[rim] = 0.15                                                  # edges that already fit hold still
        far = np.zeros((H, W), np.float32)
        for y, x in zip(*np.nonzero(bad)):
            i = lab[y, x] - 1; qy, qx = gy[i], gx[i]
            d = np.hypot(x - qx, y - qy) + 1.5
            if d > far[qy, qx]:
                far[qy, qx] = d; k = d / max(1e-6, np.hypot(x - qx, y - qy))
                v[qy, qx] = ((x - qx) * k, (y - qy) * k); w[qy, qx] = 4.0
        num = cv2.GaussianBlur(v * w[..., None], (0, 0), 10); den = cv2.GaussianBlur(w, (0, 0), 10)
        step = num / np.maximum(den, 1e-6)[..., None]
        step *= np.clip(den / (den.max() * 0.02 + 1e-9), 0, 1)[..., None]   # fade out away from the outline
        step = cv2.GaussianBlur(step, (0, 0), 4)
        total = cv2.remap(total, xx - step[..., 0], yy - step[..., 1], cv2.INTER_LINEAR) + step
        cur = cv2.remap(al, xx - total[..., 0], yy - total[..., 1], cv2.INTER_LINEAR)
    return total

def spurs(G):
    """Area in tabs and notches narrower than about 7 px: what a jagged or patched outline is made of."""
    g = G.astype(np.uint8); e = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    return int((g - cv2.morphologyEx(g, cv2.MORPH_OPEN, e)).sum() + (cv2.morphologyEx(g, cv2.MORPH_CLOSE, e) - g).sum())

def fill_slivers(px, B, limit=12, base_a=None):
    """Backdrop showing through a few pixels between a garment's edge and the body: a seam, never a drawn opening. A pixel
    shows backdrop where garment and body together leave it part clear. Takes the nearest solid garment colour. Anything
    larger is a real gap and stays visible to the check."""
    G = px[..., 3] > 127
    base_a = B * 255 if base_a is None else base_a
    covered = 1 - (1 - px[..., 3] / 255.0) * (1 - base_a / 255.0)
    n, cc, st, _ = cv2.connectedComponentsWithStats((covered < 0.9).astype(np.uint8), 4)
    by = lambda a: np.unique(cc[cv2.dilate(a.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0])
    seams = np.intersect1d(by(G), by(base_a > 127))
    gap = np.isin(cc, [i for i in seams if i > 0 and st[i, 4] <= limit])
    if not gap.any():
        return px
    _, near = cv2.distanceTransformWithLabels((~G).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
    out = px.copy()
    out[gap, :3] = px[G][:, :3][near[gap] - 1]; out[gap, 3] = 255
    return out

def wear(layer):
    return Image.alpha_composite(T.compose([]).convert("RGBA"), Image.fromarray(layer)).convert("RGB")

def bent(cut, layer):
    """Outline roughness added by fitting: how much longer the edge got beyond 2 percent (ripples and scallops)."""
    def length(a):
        c, _ = cv2.findContours((a > 127).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        return sum(cv2.arcLength(k, True) for k in c)
    return max(0, int(length(layer[..., 3]) - 1.02 * length(cut[..., 3])))

def qc(layer, cut):
    """One number per known defect; all must be 0. `cut` is the garment before fitting: fitting must not roughen it."""
    G, B = layer[..., 3] > 127, T.base_rgba()[..., 3] > 128
    rim = G & ~(cv2.erode(G.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
    n, cc, st, _ = cv2.connectedComponentsWithStats((~(G | B)).astype(np.uint8), 4)
    holes = sum(int(st[i, 4]) for i in range(1, n) if st[i, 4] < 150 and (cv2.dilate((cc == i).astype(np.uint8), np.ones((3, 3), np.uint8))[G]).any())
    outside = layer[..., 3] == 0
    k = cv2.connectedComponentsWithStats(G.astype(np.uint8), 8)[2][1:, 4]
    return {"misfit_px": int(misfit(G, B).sum()), "pale_rim_px": int((rim & (cv2.cvtColor(layer[..., :3], cv2.COLOR_RGB2GRAY) > 170)).sum()),
            "pinholes_px": holes, "stray_pieces": int((k < 0.02 * k.sum()).sum()), "new_jagged_px": max(0, spurs(G) - spurs(cut[..., 3] > 127) - 20),
            "bent_art_px": bent(cut, layer),
            "base_changed_px": int((np.asarray(wear(layer))[outside] != np.asarray(T.compose([]))[outside]).any(-1).sum())}

def main():
    a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
    classes, ref, out = a[0].split(","), a[1], a[2]; os.makedirs(out, exist_ok=True)
    stem = os.path.splitext(os.path.basename(ref))[0]
    src = flat(ref); base = T.compose([])
    for cache in (f"{out}/{stem}.kp.npy", f"{out}/{stem}.labels.npy"):      # a redrawn reference must be read again
        if os.path.exists(cache) and os.path.getmtime(cache) < os.path.getmtime(ref):
            os.remove(cache)
    ks, kb = keypoints(src, f"{out}/{stem}.kp.npy"), keypoints(base, f"{out}/base.kp.npy")
    use = [NAMES.index(n) for n in USE["pants" if "pants" in classes else "upper"]]
    use = [i for i in use if ks[i, 2] > 0.4 and kb[i, 2] > 0.4]
    P, Q = ks[use, :2].astype(np.float32), kb[use, :2].astype(np.float32)
    M, _ = cv2.estimateAffinePartial2D(P, Q, method=cv2.LMEDS)
    err = np.linalg.norm(cv2.transform(P[None], M)[0] - Q, axis=1)
    print("keypoints used", len(use), "scale %.3f" % np.hypot(*M[0, :2]), "fit error px: " + " ".join(f"{NAMES[i]}={e:.0f}" for i, e in zip(use, err)))
    from parse import LABELS
    lab = labels(src, f"{out}/{stem}.labels.npy")
    s = np.asarray(src)
    if "upper" in classes or "dress" in classes:
        lab = not_face(s, lab, ks, LABELS)
    m = np.isin(lab, [LABELS.index(c) for c in classes]).astype(np.uint8)
    split = lineart_top(s, lab, ks, LABELS) if "upper" in classes else None
    if split is not None:
        print("  top and legwear merged by the parser: split along the art's hem line")
        m = split
    else:
        hip = ks[[NAMES.index("l_hip"), NAMES.index("r_hip")], 1].mean() if "upper" in classes else None
        m = recover(s, lab, m, LABELS, hip)
    n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
    big_cc = st[1:, 4].max()
    m = np.isin(cc, [i for i in range(1, n) if st[i, 4] >= 0.08 * big_cc]).astype(np.uint8)
    if split is None:                                                              # a split mask already left skin out
        m = drop_skin(s, lab, m, LABELS)
    if split is None:
        more = complete(s, lab, m, LABELS)
        if more.any():
            print("  drawn cloth the parser stopped short of: %d px" % int(more.sum()))
            m = m | more
    else:
        more = np.zeros(m.shape, np.uint8)
    islands = patches(s, lab, m, LABELS)
    if islands.any():
        print("  pale patches given back to the garment: %d px" % int(islands.sum()))
        m = m | islands.astype(np.uint8)
    islands = islands.astype(np.uint8) | more
    straps = shoulder_straps(s, lab, m, LABELS, ks)
    if straps.any():
        print("  shoulder straps traced: %d px" % int(straps.sum()))
        m, islands = m | straps, islands | straps
    piping = stripes(s, lab, m, LABELS)
    if piping.any():
        print("  thin pale stripes given back to the garment: %d px" % int(piping.sum()))
        m, islands = m | piping, islands | piping
    art, al = matte(s, lab, m, LABELS, snap=split is not None, keep=islands)
    if "upper" in classes or "dress" in classes:
        al = al * (1 - cv2.resize(head(lab, LABELS, ks, classes).astype(np.uint8), None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST))
    if "upper" in classes or "dress" in classes:
        al = al * (1 - cv2.resize(skin_shown(s, lab, m, LABELS, underarms(lab, LABELS, ks)), None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST))
    if "upper" in classes:
        below = legwear_shown(s, lab, m, LABELS, ks[[NAMES.index("l_hip"), NAMES.index("r_hip")], :2])
        below[cv2.dilate(piping, np.ones((5, 5), np.uint8)) > 0] = 0      # trim that runs on into the legwear stays
        al = al * (1 - cv2.resize(below, None, fx=K, fy=K, interpolation=cv2.INTER_NEAREST))
        al = snap_hem(s, al, ks, np.isin(lab, [LABELS.index("armL"), LABELS.index("armR")]))
    if os.environ.get('CUT_DEBUG'):
        Image.fromarray((al * 255).astype(np.uint8)).save(f"{out}/{stem}.al.png")
    pm = np.dstack([art.astype(np.float32), np.ones(al.shape, np.float32)]) * al[..., None].astype(np.float32)
    M4 = M.copy(); M4[:, 2] = K * M[:, 2] + 1.5 * (1 - np.array([M[0].sum() - M[0, 2], M[1].sum() - M[1, 2]]))
    pm = cv2.warpAffine(pm, M4, (T.W * K, T.H * K), flags=cv2.INTER_LINEAR)
    B = T.base_rgba()[..., 3] > 128
    elbow = ks[NAMES.index("r_elb")]                                    # the viewer's left elbow
    ex, ey = int(elbow[0]), int(elbow[1])
    long_sleeve = m[max(0, ey - 6):ey + 7, max(0, ex - 6):ex + 7].mean() > 0.3
    print("long sleeve on the far arm:", bool(long_sleeve))
    if os.environ.get('CUT_DEBUG'):
        Image.fromarray(settle(pm)).save(f"{out}/{stem}.preconform.png")
    if "upper" in classes and not long_sleeve:
        d = conform_far(cv2.resize(pm[..., 3], (T.W, T.H), interpolation=cv2.INTER_AREA))
        if d is not None:
            print("far side conformed, largest shift %.1f px" % np.abs(d).max())
            pm = warp(pm, d)
    cut = settle(outline(pm))
    if os.environ.get('CUT_DEBUG'):
        Image.fromarray(settle(pm)).save(f"{out}/{stem}.prebend.png")
    sho = ks[[NAMES.index("l_sho"), NAMES.index("r_sho")], :2]
    bare_arm = np.isin(lab, [LABELS.index("armL"), LABELS.index("armR")])
    bare = bare_shoulders(bare_arm, sho)
    sleeveless = all(bare)
    base_sho = cv2.transform(sho.astype(np.float32)[None], M)[0]
    chest_y = int(base_sho[:, 1].mean() + 45)
    hold = held_straps((T.H, T.W), bare, base_sho[:, 0], chest_y) if "upper" in classes or "dress" in classes else None
    if "upper" in classes or "dress" in classes:
        print("sleeveless:", bool(sleeveless))
    if sleeveless and ("upper" in classes or "dress" in classes):
        on_body = cv2.dilate(B.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
        on_body[chest_y:] = 1
        pm = pm * cv2.resize(on_body, (T.W * K, T.H * K), interpolation=cv2.INTER_LINEAR)[..., None]
    def finish(shape):
        size = lambda x: cv2.resize(x[..., 3], (T.W, T.H), interpolation=cv2.INTER_AREA)
        d = bend(size(shape), B, hold=hold)
        print("bend, largest shift %.1f px" % np.abs(d).max())
        if os.environ.get('CUT_DEBUG'):
            np.save(f"{out}/{stem}.bend.npy", d)
        return Image.fromarray(settle(outline(warp(shape, d))))
    layer = finish(pm)
    if stops_short(np.asarray(layer)[..., 3] > 127):       # the fitted edge leaves the near torso line showing beside it
        d = conform_near(cv2.resize(pm[..., 3], (T.W, T.H), interpolation=cv2.INTER_AREA))
        if d is not None:
            print("near side conformed, largest shift %.1f px; fitted again" % np.abs(d).max())
            layer = finish(warp(pm, d))
    # A hem corner can stop a pixel or two short of the silhouette it meets. Cover those last pixels with the edge's own
    # colour (at most 6: anything larger is a real misfit and must stay visible to the check).
    px = np.array(layer)
    short = misfit(px[..., 3] > 127, B)
    grown = px[..., 3] > 127
    for _ in range(6):                  # only what grows out of the garment's edge: a lone dot would fool the check, not fit
        grown = grown | (short & (cv2.dilate(grown.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0))
    short = short & grown
    if 0 < short.sum() <= 6:
        _, near = cv2.distanceTransformWithLabels((px[..., 3] <= 127).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
        colour = px[px[..., 3] > 127][:, :3]
        px[short, :3] = colour[near[short] - 1]; px[short, 3] = 255
        layer = Image.fromarray(px)
    if "upper" in classes:       # holster ends by the waist, or an earring the parser took for cloth: attached to no garment
        px = np.array(layer)
        n, cc, st, cen = cv2.connectedComponentsWithStats((px[..., 3] > 0).astype(np.uint8), 8)
        sho_y, hip_y = (kb[[NAMES.index("l_" + j), NAMES.index("r_" + j)], 1].mean() for j in ("sho", "hip"))
        low_down = cen[:, 1] > hip_y - 0.3 * (hip_y - sho_y)
        big = st[1:, 4].max()
        loose = np.nonzero((low_down & (st[:, 4] < 0.03 * big)) | (st[:, 4] < 0.004 * big))[0]
        loose = loose[loose > 0]
        if len(loose):
            print("  loose scraps removed: %d px" % int(st[loose, 4].sum()))
            px[np.isin(cc, loose)] = 0
            layer = Image.fromarray(px)
    layer = Image.fromarray(fill_slivers(np.asarray(layer), B, base_a=T.base_rgba()[..., 3]))
    art4, al4 = art, al
    cv2.imwrite(f"{out}/{stem}.matte.png", np.where(al4[..., None] > 0, art4[..., ::-1], (255, 0, 255)).astype(np.uint8)[::2, ::2])
    layer.save(f"{out}/{stem}__{'_'.join(classes)}.png")
    worn = wear(np.asarray(layer))
    print("QC", qc(np.asarray(layer), cut))
    ys, xs = np.nonzero(m)
    crop = src.crop((max(0, xs.min() - 30), max(0, ys.min() - 40), xs.max() + 30, ys.max() + 40))
    ys2, xs2 = np.nonzero(np.asarray(layer)[..., 3] > 127)
    box = (max(0, xs2.min() - 30), max(0, ys2.min() - 40), min(T.W, xs2.max() + 30), min(T.H, ys2.max() + 40))
    fit = lambda im: im.resize((int(im.width * 860 / im.height), 860), Image.LANCZOS)
    l, r = fit(crop), fit(worn.crop(box))
    view = Image.new("RGB", (l.width + r.width + 30, 860), (255, 255, 255)); view.paste(l, (0, 0)); view.paste(r, (l.width + 30, 0))
    view.save(f"{out}/view.png")

if __name__ == "__main__":
    main()
