# Garment transfer onto the medic drawing.
#   python transfer.py <source.png> <out_dir> [--keep upper,skirt,pants,dress,belt,scarf,hat] [--label "Jogging set"]
#
# How it works (no training; two off-the-shelf networks plus geometry):
#  1. ViTPose gives COCO body keypoints on the source and on the medic; SegFormer (ATR human parsing) labels every
#     pixel (upper clothes, skirt, pants, dress, arms, legs, face, hair, bag...).
#  2. Occluders on the source garment (forearms and hands crossing it, bags) are cut out and inpainted from the
#     surrounding cloth, so the garment can be re-posed without carrying the source's arms with it.
#  3. Body below the neck is remapped row by row: vertical levels (shoulders, hips, knees) are matched piecewise
#     linearly and each row is scaled about the body centre line by the local body-width ratio, so the source
#     garment keeps its own silhouette (a flared skirt stays flared) at the medic's size and position.
#  4. Arms are mapped bone by bone in each bone's own frame (along-bone t, across-bone s scaled by limb width), so
#     a sleeve follows the medic's arm whatever the source arm was doing. The medic's own hands are kept.
#  5. Restyle to the drawing: edge-preserving smoothing, soft luminance banding (cel shading) and XDoG ink lines
#     plus an outline, in the medic's ink colour. Garment pixels are written as recolourable layers (luminance
#     ramp, like every other sprite layer); exposed body skin is re-toned to the medic's skin ramp.
#  6. Head, face, neck, hair, eyes and the medic's own hand ink are kept from the drawing, so the face is untouched.
import sys, os, json, argparse, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from pose import keypoints
from parse import parse, LABELS
from base import load_base

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
L = {n: i for i, n in enumerate(LABELS)}
GARMENT_TOP = {"upper", "dress", "scarf"}; GARMENT_BOTTOM = {"skirt", "pants", "belt"}

def load_rgba(p): return np.array(Image.open(p).convert("RGBA"))
def bbox(a): ys, xs = np.nonzero(a > 40); return (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
def lum(rgb): return (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255.0

def medic_layers(cfg_path=None):  # kept for harmonize/transfer callers; the base now comes from a config file
    _, man, lay, comp = load_base(cfg_path)
    return man, lay, comp

def kp(img):
    k = keypoints(Image.fromarray(img), bbox(img[..., 3]) if (img[..., 3] < 250).any() else (0, 0, img.shape[1] - 1, img.shape[0] - 1))
    return {n: np.array(v[:2]) for n, v in k.items()}

def seg_dist(P, A, B):
    AB = B - A; t = np.clip(((P - A) @ AB) / max(AB @ AB, 1e-6), 0, 1); Q = A + t[..., None] * AB
    return np.linalg.norm(P - Q, axis=-1), t

def arm_bones(k, side):  # side "L"/"R" in COCO person terms
    return [(k["sh" + side], k["el" + side]), (k["el" + side], k["wr" + side])]

def body_levels(k):
    sh = (k["shL"][1] + k["shR"][1]) / 2; hp = (k["hipL"][1] + k["hipR"][1]) / 2; kn = (k["knL"][1] + k["knR"][1]) / 2
    return sh, hp, kn

def width_at(k, y):  # body width scale reference at height y: shoulder width above hips, hip width below
    sw = abs(k["shL"][0] - k["shR"][0]); hw = abs(k["hipL"][0] - k["hipR"][0]); sh, hp, _ = body_levels(k)
    t = np.clip((y - sh) / (hp - sh), 0, 1); return sw * (1 - t) + hw * t

def centre_at(k, y):
    sh, hp, kn = body_levels(k); cs = (k["shL"][0] + k["shR"][0]) / 2; ch = (k["hipL"][0] + k["hipR"][0]) / 2; ck = (k["knL"][0] + k["knR"][0]) / 2
    return np.where(y < hp, cs + (ch - cs) * np.clip((y - sh) / (hp - sh), 0, 1), ch + (ck - ch) * np.clip((y - hp) / (kn - hp), 0, 1))

def neck_base(k, lab):
    """Lowest row of exposed neck/face skin between the shoulders, above the shoulder line (the collar line)."""
    x0, x1 = sorted([k["shR"][0], k["shL"][0]]); cx = (x0 + x1) / 2; w = (x1 - x0) * 0.22
    sh = min(k["shL"][1], k["shR"][1]); ys, xs = np.nonzero(lab == L["face"])
    sel = (xs > cx - w) & (xs < cx + w) & (ys < sh + 15) & (ys > k["nose"][1])
    return float(np.percentile(ys[sel], 97)) if sel.sum() > 30 else sh - 0.35 * (sh - k["nose"][1])

def map_y(kt, ks, y):
    T = np.array([kt["nose"][1], *body_levels(kt)]); S = np.array([ks["nose"][1], *body_levels(ks)])
    # piecewise linear with linear extrapolation at both ends
    out = np.interp(y, T, S)
    lo = y < T[0]; out[lo] = S[0] + (y[lo] - T[0]) * (S[1] - S[0]) / (T[1] - T[0])
    hi = y > T[-1]; out[hi] = S[-1] + (y[hi] - T[-1]) * (S[-1] - S[-2]) / (T[-1] - T[-2])
    return out

def torso_band(k, H, W, inset=0.0, widen=0.35):
    """Pixels between the line shoulder-R -> hip-R and shoulder-L -> hip-L (extended up and down)."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    def xline(a, b, y): return a[0] + (b[0] - a[0]) * (y - a[1]) / max(b[1] - a[1], 1)
    xr = xline(k["shR"], k["hipR"], yy); xl = xline(k["shL"], k["hipL"], yy)
    lo, hi = np.minimum(xr, xl), np.maximum(xr, xl); w = hi - lo
    band = (xx >= lo + inset * w) & (xx <= hi - inset * w)
    # below the hips: a band from the hips to the knees, widened, so skirts and flared legs stay but hands and bags held
    # out at the side do not
    hy = (k["hipL"][1] + k["hipR"][1]) / 2; hw = abs(k["hipL"][0] - k["hipR"][0])
    kr = k.get("knR", k["hipR"]); kl = k.get("knL", k["hipL"])
    lo2 = np.minimum(xline(k["hipR"], kr, yy), xline(k["hipL"], kl, yy)) - widen * hw; hi2 = np.maximum(xline(k["hipR"], kr, yy), xline(k["hipL"], kl, yy)) + widen * hw
    legs = (yy > hy) & (xx >= lo2) & (xx <= hi2)
    return np.where(yy > hy, legs, band)

def inpaint_occluders(src, lab, ks):
    """Remove forearms/hands/bags lying over the garment and refill from the cloth around them."""
    H, W = lab.shape; yy, xx = np.mgrid[0:H, 0:W]; P = np.stack([xx, yy], -1).astype(np.float32)
    occ = np.isin(lab, [L["bag"]])
    garment = np.isin(lab, [L[n] for n in GARMENT_TOP | GARMENT_BOTTOM])
    gd = cv2.dilate(garment.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0
    occ |= np.isin(lab, [L["armL"], L["armR"]])  # source arms: re-drawn from the medic's own arms, never from here
    occ |= (lab == L["hair"]) & gd & (yy > min(ks["shL"][1], ks["shR"][1]) - 10)  # long hair falling over the cloth
    shy = (ks["shL"][1] + ks["shR"][1]) / 2
    # skin-labelled patches not connected to the neck are mislabelled shadows/highlights inside the cloth
    n_, cc = cv2.connectedComponents((lab == L["face"]).astype(np.uint8), connectivity=8)
    nx, ny = int(np.clip(ks["nose"][0], 0, W - 1)), int(np.clip(ks["nose"][1], 0, H - 1))
    main = cc[ny, nx] if cc[ny, nx] else (np.bincount(cc[cc > 0]).argmax() if n_ > 1 else 0)
    occ |= (lab == L["face"]) & (cc != main) & (yy > shy - 10)
    # source sleeves: re-drawn on the medic's arms separately, so cut them out of the torso texture.
    # Torso = between the shoulder-to-hip lines; garment outside them near an arm bone is sleeve.
    outside = ~torso_band(ks, H, W)
    rs = 0.17 * np.linalg.norm(ks["shL"] - ks["shR"]); near_arm = np.zeros((H, W), bool)
    for side in "LR":
        for A, B in arm_bones(ks, side):
            d, _ = seg_dist(P, A, B); near_arm |= d < rs * 3.0
    # also the bag strap: thin non-garment line inside the garment hull
    occ = cv2.dilate(occ.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    # transparent pixels carry arbitrary RGB (often white): give them their nearest opaque colour first
    rgb = src[..., :3].copy(); known = (src[..., 3] > 200) & ~occ
    _, idx = cv2.distanceTransformWithLabels((~known).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ky, kx = np.nonzero(known); lut = np.zeros((idx.max() + 1, 3), np.uint8); lut[idx[ky, kx]] = rgb[ky, kx]
    rgb[~known] = lut[idx[~known]]
    fill = cv2.inpaint(rgb, occ.astype(np.uint8) * 255, 9, cv2.INPAINT_TELEA)
    lab2 = lab.copy()
    # occluded pixels take the nearest garment label
    if occ.any() and garment.any():
        _, idx = cv2.distanceTransformWithLabels((~garment).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        gy, gx = np.nonzero(garment); lut = np.zeros(idx.max() + 1, np.int32); lut[idx[gy, gx]] = lab[gy, gx]
        within = occ & gd; lab2[within] = lut[idx[within]]
        lab2[occ & ~gd] = L["bg"]
    hy = (ks["hipL"][1] + ks["hipR"][1]) / 2
    slv = np.isin(lab2, [L[n] for n in GARMENT_TOP | GARMENT_BOTTOM]) & outside & (near_arm | (yy > hy))  # after relabelling: arm skin turned cloth goes too
    lab2[slv] = L["bg"]
    out = src.copy(); out[..., :3] = np.where(occ[..., None], fill, src[..., :3]); out[occ & ~gd, 3] = 0; out[slv, 3] = 0
    return out, lab2, occ

def cel(rgb, mask, levels=4, soft=0.35):
    """Edge-preserving smoothing + soft luminance banding: painted render -> cel-shaded look."""
    sm = rgb.copy()
    for _ in range(3): sm = cv2.bilateralFilter(sm, 9, 40, 7)
    f = sm.astype(np.float32) / 255.0; Y = np.maximum(lum(sm), 1e-3)
    m = Y[mask].mean() if mask.any() else 0.5; lo, hi = np.percentile(Y[mask], [3, 97]) if mask.any() else (0, 1)
    z = np.clip((Y - lo) / max(hi - lo, 1e-3), 0, 1) * (levels - 1)
    q = np.floor(z) + np.clip((z - np.floor(z) - (1 - soft)) / soft, 0, 1)  # steps with a soft ramp
    Yq = lo + (q / (levels - 1)) * (hi - lo); Yq = 0.6 * Yq + 0.4 * Y  # keep a little of the gradient
    out = np.clip(f * (Yq / Y)[..., None], 0, 1)
    return (out * 255).astype(np.uint8)

def xdog(gray, mask, sigma=0.9, k=1.6, p=22, eps=-0.02, phi=10):
    g = gray.astype(np.float32) / 255.0
    a = cv2.GaussianBlur(g, (0, 0), sigma); b = cv2.GaussianBlur(g, (0, 0), sigma * k)
    d = (1 + p) * a - p * b
    e = np.where(d >= eps, 1.0, 1.0 + np.tanh(phi * (d - eps)))
    lines = (1 - np.clip(e, 0, 1)) * mask
    return np.clip(lines * 1.4, 0, 1)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--keep", default="upper,skirt,pants,dress,belt,scarf"); ap.add_argument("--label", default=None)
    ap.add_argument("--id", default=None); ap.add_argument("--debug", action="store_true")
    a = ap.parse_args(); keep = set(a.keep.split(","))
    man, lay, mcomp = medic_layers(); Ht, Wt = mcomp.shape[:2]
    src = load_rgba(a.src)
    if not (src[..., 3] < 250).any():  # opaque source: separate the figure from the background by parsing alone
        pass
    ks = kp(src); kt = kp(mcomp)
    ls = parse(Image.fromarray(src)); lt = parse(Image.fromarray(mcomp))
    if (src[..., 3] == 255).all(): src[..., 3] = np.where(ls == L["bg"], 0, 255).astype(np.uint8)
    ks["_neck"] = np.array([ks["nose"][0], neck_base(ks, ls)]); kt["_neck"] = np.array([kt["nose"][0], neck_base(kt, lt)])
    srcI, lsI, occ = inpaint_occluders(src, ls, ks)

    yy, xx = np.mgrid[0:Ht, 0:Wt].astype(np.float32); P = np.stack([xx, yy], -1)
    Hs, Ws = ls.shape; ys_, xs_ = np.mgrid[0:Hs, 0:Ws].astype(np.float32); Pfull_s = np.stack([xs_, ys_], -1)
    # ---- torso / legs: row remap about the centre line
    sy = map_y(kt, ks, yy)
    scale = width_at(ks, sy) / np.maximum(width_at(kt, yy), 1)
    sx = centre_at(ks, sy) + (xx - centre_at(kt, yy)) * scale
    # ---- arms: the medic's own arm shape; sleeve length and sleeve cloth measured along each source arm bone
    rt = 0.17 * np.linalg.norm(kt["shL"] - kt["shR"]); rs = 0.17 * np.linalg.norm(ks["shL"] - ks["shR"])
    tmask = np.zeros((Ht, Wt), np.uint8); cv2.fillPoly(tmask, [np.array([kt["shR"], kt["shL"], kt["hipL"], kt["hipR"]], np.int32)], 1)
    tcore = cv2.erode(tmask, np.ones((15, 15), np.uint8)) > 0
    medic_armlab = np.isin(lt, [L["armL"], L["armR"]]) | (lay["skin"][..., 3] > 40) & ~np.isin(lt, [L["face"], L["hair"]]) & (yy > kt["nose"][1] + 40)
    shirt_m = (lay["shirt"][..., 3] > 40) | (lay["fixed"][..., 3] > 40)  # the uniform patches sit on the sleeve too
    Ma = np.zeros((Ht, Wt), bool); side_of = np.zeros((Ht, Wt), np.int8); bone_of = np.zeros((Ht, Wt), np.int8); tpar = np.zeros((Ht, Wt), np.float32)
    bestd = np.full((Ht, Wt), 1e9, np.float32)
    for si, side in enumerate("LR"):
        for j, (A, B) in enumerate(arm_bones(kt, side)):
            d, t = seg_dist(P, A, B)
            cand = ((medic_armlab & (d < rt * 2.4)) | (shirt_m & (d < rt * 1.25) & ~tcore)) & (d < bestd)
            bestd[cand] = d[cand]; Ma |= cand; side_of[cand] = si; bone_of[cand] = j; tpar[cand] = t[cand]
            if j == 1:  # beyond the wrist is the hand: never sleeve
                AB = B - A; tu = ((P - A) @ AB) / (AB @ AB); hand_m = cand & (tu > 0.96); tpar[hand_m] = 9.0
    garm_lab = [L[n] for n in (GARMENT_TOP | GARMENT_BOTTOM) & keep]
    tq_s = np.zeros((Hs, Ws), np.uint8); cv2.fillPoly(tq_s, [np.array([ks["shR"], ks["shL"], ks["hipL"], ks["hipR"]], np.int32)], 1); tq_s = cv2.erode(tq_s, np.ones((11, 11), np.uint8)) > 0
    figure = mcomp[..., 3] > 40
    sleeve = np.zeros((Ht, Wt), bool); sleeve_rgb = np.zeros((Ht, Wt, 3), np.uint8)
    NB = 20; covs = np.full((2, 2, NB), np.nan); cols = np.zeros((2, 2, NB, 3)); gmean = src[..., :3][np.isin(ls, garm_lab)].mean(0)
    skin_lab = np.isin(ls, [L["armL"], L["armR"]])
    for si, side in enumerate("LR"):
        for j, (As, Bs) in enumerate(arm_bones(ks, side)):
            d, t = seg_dist(Pfull_s, As, Bs); near = d < rs * 1.6
            g = near & np.isin(ls, garm_lab) & ~tq_s; sk = near & skin_lab
            for b in range(NB):
                inb = (t >= b / NB) & (t < (b + 1) / NB + (b == NB - 1)); ng, nsk = (g & inb).sum(), (sk & inb).sum()
                if ng + nsk > 20: covs[si, j, b] = ng / (ng + nsk)
                cols[si, j, b] = src[..., :3][g & inb].mean(0) if ng else gmean
    # measure on the arm that is most clearly separated from the torso (an arm lying against the shirt reads as cloth),
    # and use that profile for both arms: outfits are almost always symmetric
    tq_full = np.zeros((Hs, Ws), np.uint8); cv2.fillPoly(tq_full, [np.array([ks["shR"], ks["shL"], ks["hipL"], ks["hipR"]], np.int32)], 1); tq_full = tq_full > 0
    free = []
    for side in "LR":
        pts = np.concatenate([np.linspace(A, B, 30) for A, B in arm_bones(ks, side)])
        ins = [tq_full[int(np.clip(y_, 0, Hs - 1)), int(np.clip(x_, 0, Ws - 1))] for x_, y_ in pts]; free.append(1 - np.mean(ins))
    best_side = int(np.argmax(free)); prof = covs[best_side].copy(); bcol = cols[best_side].copy()
    seq = prof.reshape(-1)
    for i in range(len(seq)):
        if np.isnan(seq[i]): seq[i] = seq[i - 1] if i else 1.0
    covs[:] = seq.reshape(2, NB)[None]; cols[:] = bcol[None]
    if a.debug: print("arm freeness L/R", np.round(free, 2))
    if a.debug: print("sleeve coverage (L upper, L fore, R upper, R fore):\n", np.round(covs.reshape(4, NB), 1))
    for si, side in enumerate("LR"):
        for j in range(2):
            cov = covs[si, j]; col = cols[si, j]
            m = Ma & (side_of == si) & (bone_of == j)
            bi_ = np.clip((np.minimum(tpar[m], 1) * NB).astype(int), 0, NB - 1)
            # one clean hem: the sleeve runs from the shoulder to the first point where the arm is mostly bare
            # sleeve segments along the arm (an off-shoulder sleeve starts below a bare shoulder), median-filtered
            allc = covs[si].reshape(-1); pad = np.pad(allc, 2, mode="edge"); med = np.array([np.median(pad[i:i + 5]) for i in range(len(allc))])
            u = np.clip((j * NB + tpar[m] * NB).astype(int), 0, 2 * NB - 1); sl = (med[u] > 0.5) & figure[m] & (tpar[m] < 5); mm = np.zeros_like(m); mm[m] = sl
            sleeve |= mm
            # cloth: per-row sample of the source sleeve along the bone, then shade across the arm like a cylinder
            Q = P[mm] - arm_bones(kt, side)[j][0]; At_, Bt_ = arm_bones(kt, side)[j]; ut = (Bt_ - At_) / np.linalg.norm(Bt_ - At_); nt = np.array([-ut[1], ut[0]])
            sacross = np.clip((Q @ nt) / (rt * 1.2), -1, 1); shade = 0.78 + 0.32 * np.sqrt(np.clip(1 - sacross ** 2, 0, 1)) - 0.08 * sacross
            flat = np.clip(col[bi_[sl]] * shade[:, None], 0, 255)
            # real cloth: the same (along, across) position on the source sleeve, where that is still cloth
            As_, Bs_ = arm_bones(ks, side)[j]; us_ = (Bs_ - As_) / np.linalg.norm(Bs_ - As_); ns_ = np.array([-us_[1], us_[0]])
            flip = 1.0 if nt @ ns_ >= 0 else -1.0
            tt = np.minimum(tpar[mm], 1); S_ = As_ + np.outer(tt * np.linalg.norm(Bs_ - As_), us_) + np.outer(flip * sacross * rs * 1.1, ns_)
            sx_ = np.clip(S_[:, 0].round().astype(int), 0, Ws - 1); sy_ = np.clip(S_[:, 1].round().astype(int), 0, Hs - 1)
            okc = np.isin(ls[sy_, sx_], garm_lab) & (src[sy_, sx_, 3] > 200)
            tex = src[sy_, sx_, :3].astype(np.float32)
            sleeve_rgb[mm] = np.where(okc[:, None], tex, flat).astype(np.uint8)
    mx, my = sx.astype(np.float32), sy.astype(np.float32)
    warped = cv2.remap(srcI, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    wlab = cv2.remap(lsI, mx, my, cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    wlab[warped[..., 3] < 60] = L["bg"]
    # ---- what each target pixel becomes
    head_y = kt["nose"][1] + 0.62 * (body_levels(kt)[0] - kt["nose"][1])  # chin / upper neck
    medic_head = np.isin(lt, [L["face"], L["hair"], L["hat"], L["sunglasses"]]) & (yy < body_levels(kt)[0]) | (yy < head_y)
    neck = (lt == L["face"]) & (yy >= head_y)
    # NOTE: source hair lying over bare shoulders is NOT filled here. Rule-based fills (inpaint + medic outline + profile
    # smoothing) were tried and gave blocky, flat shoulders; the outline under hair is unknown, so it is left to the
    # diffusion redraw, which can draw a natural shoulder there.
    top_m = np.isin(wlab, [L[n] for n in GARMENT_TOP & keep]) & ~Ma; bot_m = np.isin(wlab, [L[n] for n in GARMENT_BOTTOM & keep]) & ~Ma
    top_m &= ~(medic_head & ~neck); bot_m &= ~(medic_head & ~neck)
    top_m |= sleeve; gar = top_m | bot_m
    skin_src = (np.isin(wlab, [L["armL"], L["armR"], L["legL"], L["legR"], L["face"]]) | np.isin(wlab, [L[n] for n in (GARMENT_TOP | GARMENT_BOTTOM) - keep])) & ~Ma
    body_skin = skin_src & ~gar & ~medic_head
    # where the uniform's loose sleeve was and the new garment is sleeveless: a real arm is narrower than the sleeve
    sleeve &= ~torso_band(kt, Ht, Wt)  # sleeves live outside the torso; the chest stays torso cloth
    loose = Ma & ~sleeve & (lay["skin"][..., 3] <= 40) & ((bestd >= rt * 0.9) | np.isin(wlab, garm_lab))  # new torso cloth wins over a bare arm the drawing never had
    Ma = Ma & ~loose
    def clean(m, n=400):
        c, lb, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8); keep_ = np.zeros(c, bool); keep_[1:] = st[1:, 4] >= n; return keep_[lb]
    def smooth(m, r=2):
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)); return cv2.morphologyEx(cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, k), cv2.MORPH_CLOSE, k) > 0
    sleeve = smooth(sleeve, 3)
    top_m = smooth(clean(np.isin(wlab, [L[n] for n in GARMENT_TOP & keep]) & ~Ma & ~(medic_head & ~neck)) | sleeve)
    bot_m = clean(np.isin(wlab, [L[n] for n in GARMENT_BOTTOM & keep]) & ~Ma & ~(medic_head & ~neck)); gar = top_m | bot_m
    skin_src = (np.isin(wlab, [L["armL"], L["armR"], L["legL"], L["legR"], L["face"]]) | np.isin(wlab, [L[n] for n in (GARMENT_TOP | GARMENT_BOTTOM) - keep])) & ~Ma
    # under the medic's hanging hair (below the chin) the source's shoulders still show: hair is drawn on top, and
    # excluding it cut the bare shoulders off in a flat, collar-shaped line beside the neck
    head_block = medic_head & ~((lt == L["hair"]) & (yy >= head_y))
    body_skin = clean(skin_src & ~gar & ~head_block, 150)
    # garment islands not attached to the figure (held bags, drapes cut loose by the re-posing) are dropped
    fig_new = gar | body_skin | (lay["skin"][..., 3] > 40) | medic_head
    nc, cc, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(fig_new.astype(np.uint8), np.ones((3, 3), np.uint8)), 8)
    if nc > 2:
        main = 1 + np.argmax(st[1:, 4]); detached = (cc != main)
        top_m &= ~detached; bot_m &= ~detached; gar = top_m | bot_m; body_skin &= ~detached
    if a.debug: print("notch sleeve", sleeve[395:460, 350:405].sum(), "torso", (top_m & ~sleeve)[395:460, 350:405].sum(), "Ma", Ma[395:460, 350:405].sum(), "fig", figure[395:460, 350:405].sum())
    arm_skin = Ma & ~sleeve
    medic_skin = lay["skin"][..., 3] > 40
    # the medic's hands always stay, in front of any pasted garment: her skin below the hips is only hands, and a
    # warped skirt or trouser leg lying there used to cover the fingers
    hip_y = int(min(kt["hipL"][1], kt["hipR"][1])); medic_hand = medic_skin & (yy > hip_y)
    medic_hand = cv2.dilate(medic_hand.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & medic_skin
    top_m &= ~medic_hand; bot_m &= ~medic_hand; gar = top_m | bot_m; body_skin &= ~medic_hand
    keep_medic_skin = medic_skin & ~gar & (medic_head | neck | arm_skin | medic_hand)
    synth_arm = arm_skin & ~medic_skin  # was under the uniform's sleeve, now bare
    # above the shoulders the outline must be the SOURCE's (a bare shoulder slopes down from the neck); the medic's
    # uniform rose into a collar there, and skin synthesized into it read as a collar made of skin
    sh_y = min(kt["shL"][1], kt["shR"][1]) + 12
    synth_arm &= (yy >= sh_y) | (warped[..., 3] > 60)
    # enclosed holes in the new figure (where a removed hand or glove was) become the surrounding cloth
    from scipy.ndimage import binary_fill_holes
    solid = gar | body_skin | (lay["skin"][..., 3] > 40) | medic_head | (lay["hair"][..., 3] > 40)
    holes = binary_fill_holes(solid) & ~solid
    if holes.any():
        near_top = cv2.dilate(top_m.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
        hole_top = holes & near_top; hole_bot = holes & ~near_top
        warped[..., :3] = cv2.inpaint(np.ascontiguousarray(warped[..., :3]), (holes * 255).astype(np.uint8), 7, cv2.INPAINT_TELEA)
        top_m |= hole_top; bot_m |= hole_bot & (cv2.dilate(bot_m.astype(np.uint8), np.ones((15, 15), np.uint8)) > 0); gar = top_m | bot_m
    # ---- style
    wr = warped[..., :3]
    wr = np.where(sleeve[..., None], sleeve_rgb, wr)
    top_rgb = cel(wr, top_m); bot_rgb = cel(wr, bot_m)
    skin_rgb = cel(wr, body_skin, levels=3)
    # re-tone body skin to the medic's skin layer (luminance ramp around the drawing's skin value)
    ms = lay["skin"][..., :3][lay["skin"][..., 3] > 200].reshape(-1, 3).mean(0)
    Ys = lum(skin_rgb); mY = Ys[body_skin].mean() if body_skin.any() else 0.5
    skin_new = np.clip(ms[None, None, :] * (0.55 + 0.45 * Ys / mY)[..., None], 0, 255).astype(np.uint8)
    # bare upper arm where the uniform sleeve was: medic skin tone, shaded by the old sleeve's folds
    shl = lum(lay["shirt"][..., :3]); msl = shl[shirt_m].mean() if shirt_m.any() else 0.2
    arm_new = np.clip(ms[None, None, :] * np.clip(0.8 + 0.25 * (shl / msl - 1), 0.7, 1.05)[..., None], 0, 255).astype(np.uint8)
    skin_new = np.where(synth_arm[..., None], arm_new, skin_new); body_skin = body_skin | synth_arm
    # ---- ink: medic ink on head/hands/kept skin, XDoG on the garment, an outline around everything new
    ink_keep = (lay["ink"][..., 3] > 0) & (cv2.dilate((medic_head | keep_medic_skin).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & (~gar | (yy < head_y))
    # the old uniform's outline (its collar at the neck) is not the new outfit's: drop medic ink on the uniform's edge
    old_cloth = np.zeros(yy.shape, bool)
    for n_ in ("shirt", "pants", "fixed"):
        if n_ in lay: old_cloth |= lay[n_][..., 3] > 40
    ink_keep &= ~((cv2.dilate(old_cloth.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & (yy >= head_y) & ~medic_hand)
    newbody = gar | body_skin
    composed = np.where(top_m[..., None], top_rgb, np.where(bot_m[..., None], bot_rgb, np.where(body_skin[..., None], skin_new, 0)))
    g = cv2.cvtColor(composed.astype(np.uint8), cv2.COLOR_RGB2GRAY)
    lines = xdog(cv2.GaussianBlur(g, (0, 0), 0.6), (cv2.erode(newbody.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0).astype(np.float32))
    soft = cv2.GaussianBlur(newbody.astype(np.float32), (0, 0), 1.2) > 0.5  # smoothed silhouette, no stair steps
    edge = cv2.morphologyEx(soft.astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)).astype(np.float32)
    # XDoG speckle (lace, noise) is not line work: keep only connected strokes
    nl, ccl, stl, _ = cv2.connectedComponentsWithStats((lines > 0.35).astype(np.uint8), 8)
    lines = lines * (stl[ccl, 4] >= 14)
    seams = cv2.morphologyEx((top_m & gar).astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((2, 2), np.uint8)) & (bot_m | body_skin).astype(np.uint8)
    ink_a = np.clip(np.maximum.reduce([lines * 0.85, edge * 0.95, seams.astype(np.float32) * 0.8]), 0, 1)
    inkc = np.array([0x22, 0x12, 0x18], np.float32)
    def rgba(rgb, m, alpha=None):
        o = np.zeros((Ht, Wt, 4), np.uint8); o[..., :3] = rgb; o[..., 3] = (m * 255 if alpha is None else alpha).astype(np.uint8); o[~m] = 0; return o
    skin_l = rgba(np.where(keep_medic_skin[..., None], lay["skin"][..., :3], skin_new), keep_medic_skin | body_skin)
    ink_l = np.zeros((Ht, Wt, 4), np.uint8)
    ink_l[ink_keep] = lay["ink"][ink_keep]
    na = (ink_a * 255).astype(np.uint8); put = na > ink_l[..., 3]; ink_l[put, :3] = inkc; ink_l[put, 3] = na[put]
    out_layers = {"skin": skin_l, "top": rgba(top_rgb, top_m & gar), "bottom": rgba(bot_rgb, bot_m & gar),
                  "hair": lay["hair"], "eyes": lay["eyes"], "ink": ink_l}
    # bare shoulders follow a natural line, not the old uniform's collar: the medic silhouette rises in a narrow stand
    # beside the neck, and bare skin drawn into it reads as a collar made of skin. Per column, the top of the body (below
    # the chin, outside the neck itself) is grey-closed over ~41 px, which removes narrow upward bumps only.
    from scipy.ndimage import grey_closing
    body_u = (out_layers["skin"][..., 3] > 40) | (out_layers["top"][..., 3] > 40) | (out_layers["bottom"][..., 3] > 40)
    below_chin = yy >= head_y; neck_cols = np.zeros(Wt, bool)
    if neck.any(): nx_ = np.nonzero(neck.any(0))[0]; neck_cols[max(0, nx_.min() - 2):nx_.max() + 3] = True
    ytop = np.full(Wt, Ht, np.float32)
    for x in range(Wt):
        col = np.nonzero(body_u[:, x] & below_chin[:, x])[0]
        if len(col): ytop[x] = col[0]
    # bridge the neck (it legitimately rises to the chin) so the collar stand beside it reads as a bump to remove
    yb = ytop.copy()
    if neck_cols.any():
        nc_ = np.nonzero(neck_cols)[0]; l_, r_ = max(0, nc_.min() - 30), min(Wt - 1, nc_.max() + 30)
        yb[l_:r_ + 1] = np.linspace(ytop[l_], ytop[r_], r_ - l_ + 1)
    yclose = np.maximum(grey_closing(yb, size=41), np.minimum(yb, ytop))
    bump = (yy < yclose[None, :]) & below_chin & ~neck_cols[None, :] & (out_layers["skin"][..., 3] > 0) & ~(medic_head & (yy < head_y))
    out_layers["skin"][bump] = 0
    ink_l = out_layers["ink"]; ink_l[(cv2.dilate(bump.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & below_chin & ~neck_cols[None, :]] = 0
    # final pass on the finished layers: any gap enclosed by the figure (where a source hand or glove was cut out) is
    # filled from the garment or skin that surrounds it, measured the same way the QC gate measures holes
    from scipy.ndimage import binary_fill_holes as _fill
    union = np.zeros((Ht, Wt), bool)
    for n_ in ("skin", "bottom", "top", "hair"): union |= out_layers[n_][..., 3] > 40
    gaps = _fill(union) & ~union
    if gaps.any():
        ng, cg, sg, _ = cv2.connectedComponentsWithStats(gaps.astype(np.uint8), 8)
        for i in range(1, ng):
            g = cg == i; ring = (cv2.dilate(g.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & ~g
            votes = {n_: int((out_layers[n_][..., 3][ring] > 40).sum()) for n_ in ("top", "bottom", "skin")}
            tgt = max(votes, key=votes.get)
            if votes[tgt] == 0: continue
            lyr = out_layers[tgt]; known = lyr[..., 3] > 40
            rgb = cv2.inpaint(np.ascontiguousarray(lyr[..., :3]), (~known & cv2.dilate(g.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)).astype(np.uint8), 5, cv2.INPAINT_TELEA)
            lyr[g, :3] = rgb[g]; lyr[g, 3] = 255
    order = ["skin", "bottom", "top", "hair", "eyes", "ink"]
    os.makedirs(a.out, exist_ok=True); layers = []
    for n in order:
        b = out_layers[n]; m = b[..., 3] > 0
        if not m.any(): continue
        Image.fromarray(b).save(os.path.join(a.out, n + ".webp"), quality=92)
        base = b[..., :3][b[..., 3] > 200].reshape(-1, 3).mean(0) if (b[..., 3] > 200).any() else np.array([128, 128, 128])
        Lb = float(lum(b[..., :3][b[..., 3] > 200].reshape(-1, 1, 3)).mean()) if (b[..., 3] > 200).any() else 0.5
        layers.append({"name": n, "file": n + ".webp", "base": "#%02x%02x%02x" % tuple(int(v) for v in base), "Lb": round(Lb, 3), "pixels": int(m.sum())})
    names = [l["name"] for l in layers]
    Image.fromarray(((gar | body_skin) * 255).astype(np.uint8)).save(os.path.join(a.out, "_region.png"))  # for harmonize.py
    oid = a.id or "medic_bun_" + os.path.splitext(os.path.basename(a.src))[0].lower().replace(" ", "_")
    m = dict(man); m.update({"id": oid, "label": f"EMT ({a.label or oid})", "bind": {k: v for k, v in {"hair": "hair", "skin": "skin", "eyes": "eyes", "top": "upper", "bottom": "lower"}.items() if k in names},
             "order": [n for n in order if n in names], "overlay": None, "outfitKind": oid.replace("medic_bun_", ""), "outfitLabel": a.label or oid, "transferredFrom": os.path.basename(a.src), "layers": layers})
    json.dump(m, open(os.path.join(a.out, "manifest.json"), "w"), indent=1)
    if a.debug:
        import colorsys
        pal = np.array([[0,0,0]] + [[int(c*255) for c in colorsys.hsv_to_rgb(i/17, .8, .95)] for i in range(17)], np.uint8)
        dbg = pal[wlab].copy(); dbg[Ma & (side_of == 0)] = [255, 255, 255]; dbg[Ma & (side_of == 1)] = [120, 120, 120]; dbg[sleeve] = [0, 0, 255]
        for k_, v_ in kt.items(): cv2.circle(dbg, (int(v_[0]), int(v_[1])), 4, (255, 0, 0), -1)
        Image.fromarray(dbg).save(os.path.join(a.out, "_dbg.png"))
        sd = pal[lsI].copy(); sd[srcI[..., 3] < 60] = 0
        for k_, v_ in ks.items(): cv2.circle(sd, (int(v_[0]), int(v_[1])), 4, (255, 0, 0), -1)
        Image.fromarray(sd).save(os.path.join(a.out, "_srcdbg.png")); Image.fromarray(srcI).save(os.path.join(a.out, "_srcI.png"))
        comp = np.zeros((Ht, Wt, 3), np.float32) + 225
        for n in m["order"]:
            b = out_layers[n].astype(np.float32); al = b[..., 3:] / 255; comp = b[..., :3] * al + comp * (1 - al)
        Image.fromarray(comp.astype(np.uint8)).save(os.path.join(a.out, "_preview.png"))
        json.dump({"src": {k: np.asarray(v).tolist() for k, v in ks.items()}, "medic": {k: np.asarray(v).tolist() for k, v in kt.items()}}, open(os.path.join(a.out, "_pose.json"), "w"))
    print(oid, names)

if __name__ == "__main__":
    main()
