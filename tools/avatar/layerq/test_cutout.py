#!/usr/bin/env python3
"""Regression tests for the cutter's hem and strap steps, on drawn shapes where the right answer is known.
  test_cutout.py
Each case is a bug seen on a real outfit (the later ones: trousers in a coat, glasses in a parka, lost white piping and
shoulder straps, a forearm in a jacket): a jagged bite in a hem, line ends of the legwear hanging from it, a good edge
being redrawn, a sleeveless strap dragged out to the shoulder by the fitting step, and the shaded end of a dyed braid taken
for a panel of the top beside it."""
import cv2, numpy as np
import cutout as C, templates as T

K = C.K

def figure(line=True):
    """1x art of a torso: grey cloth on white, the drawn hem at row 240, legwear of the same grey below it."""
    src = np.full((400, 300, 3), 245, np.uint8)
    src[60:330, 90:211] = 150
    if line:
        src[239:242, 90:211] = 20
    ks = np.zeros((len(C.NAMES), 3), np.float32)
    for n, xy in (("l_sho", (200, 80)), ("r_sho", (100, 80)), ("l_hip", (195, 250)), ("r_hip", (105, 250)),
                  ("l_elb", (262, 160)), ("r_elb", (38, 160)), ("l_wri", (270, 220)), ("r_wri", (30, 220))):
        ks[C.NAMES.index(n)] = (*xy, 1)
    al = np.zeros((400 * K, 300 * K), np.float32)
    al[60 * K:242 * K, 90 * K:211 * K] = 1
    return src, al, ks, np.zeros((400, 300), bool)

def hem_at(al, x):
    return (np.nonzero(al[:, x * K] > 0.5)[0].max() + 1) / K

src, al, ks, bare = figure()
al[228 * K:242 * K, 140 * K:160 * K] = 0                       # a bite out of the hem
al[242 * K:272 * K, 120 * K:124 * K] = 1                       # a trouser line hanging from it
out = C.snap_hem(src, al, ks, bare)
assert abs(hem_at(out, 150) - 242) <= 2, f"bite not filled: hem at {hem_at(out, 150)}"
assert abs(hem_at(out, 122) - 242) <= 2, f"hanging line not cut: hem at {hem_at(out, 122)}"
assert np.array_equal(out[:220 * K], al[:220 * K]), "cloth away from the hem changed"

src, al, ks, bare = figure()
out = C.snap_hem(src, al, ks, bare)
assert int(((out > 0.5) != (al > 0.5)).sum()) < 40 * K * K, "a good edge was redrawn"

src, al, ks, bare = figure(line=False)
al[228 * K:242 * K, 140 * K:160 * K] = 0
assert np.array_equal(C.snap_hem(src, al, ks, bare), al), "cut along a hem nobody drew"

B = T.base_rgba()[..., 3] > 128
al = cv2.dilate(B.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
inside = cv2.erode(B.astype(np.uint8), np.ones((9, 9), np.uint8))
al[:360] = inside[:360]                                        # a 4 px rim of skin around the shoulders only
assert C.misfit(al > 0.5, B)[:360].any(), "fixture: the rim should count as a misfit"
assert not C.misfit(al > 0.5, B)[372:].any(), "fixture: nothing should be wrong lower down"
assert np.abs(C.bend(al, B)).max() > 1, "the fitting step should move an edge that does not fit"
assert np.abs(C.bend(al, B, top=372)).max() == 0, "a sleeveless strap was dragged"
from parse import LABELS
pink, shade = (230, 120, 150), (110, 40, 60)                    # one dye, lit and in shadow
s = np.full((300, 200, 3), 245, np.uint8)
lab = np.zeros((300, 200), np.uint8)
s[20:60, 70:130] = pink; lab[20:60, 70:130] = LABELS.index("hair")
s[60:100, 80:120] = (240, 200, 180); lab[60:100, 80:120] = LABELS.index("face")
s[120:240, 60:140] = 150; lab[120:240, 60:140] = LABELS.index("upper")
s[150:200, 140:152] = shade; lab[150:200, 140:152] = LABELS.index("hair")        # the braid hanging beside the top
s[150:200, 48:60] = (40, 90, 160); lab[150:200, 48:60] = LABELS.index("hair")    # a blue panel mislabelled as hair
m = (lab == LABELS.index("upper")).astype(np.uint8)
out = C.recover(s, lab, m, LABELS)
assert not out[155:195, 144:150].any(), "the braid's shaded end was taken into the top"
assert out[155:195, 50:58].all(), "a panel in another colour should still be recovered"
# A figure with keypoints for the later cases: face, a top in row 100 to 250, hips at 250
import unhair as U
def pose():
    ks = np.zeros((len(C.NAMES), 3), np.float32)
    for n, xy in (("nose", (150, 50)), ("l_sho", (190, 100)), ("r_sho", (110, 100)), ("l_hip", (180, 250)), ("r_hip", (120, 250)),
                  ("l_elb", (230, 170)), ("r_elb", (70, 170)), ("l_wri", (240, 240)), ("r_wri", (60, 240))):
        ks[C.NAMES.index(n)] = (*xy, 1)
    return ks
L = {k: LABELS.index(k) for k in LABELS}
skin, red, blue = (245, 205, 180), (200, 40, 40), (40, 60, 120)
def blank():
    s = np.full((400, 300, 3), 240, np.uint8); lab = np.zeros((400, 300), np.uint8)
    s[20:80, 120:180] = skin; lab[20:80, 120:180] = L["face"]
    return s, lab

# glasses labelled as the top go, a high collar below the mouth stays
s, lab = blank()
lab[40:48, 130:170] = L["upper"]                       # glasses
lab[75:95, 115:185] = L["upper"]                       # collar over the chin
h = C.head(lab, LABELS, pose(), ["upper"])
assert h[44, 150], "glasses inside the face stayed in the top"
assert not h[85, 150], "the collar was cut off with the head"

# jeans between the flaps of a coat go; a differently coloured top that runs into them without a line stays
s, lab = blank()
s[100:250, 90:210] = red; lab[100:250, 90:210] = L["upper"]
s[250:380, 90:210] = blue; lab[250:380, 90:210] = L["pants"]
s[249:252, 90:210] = 10
m = (lab == L["upper"]).astype(np.uint8)
cut = C.legwear_shown(s, lab, m, LABELS, pose()[[C.NAMES.index("l_hip"), C.NAMES.index("r_hip")], :2])
assert cut[300, 150], "the legwear was kept"
assert not cut[180, 150], "the top above the legwear was cut"

# white piping the parser calls backdrop comes back
s, lab = blank()
s[100:250, 90:210] = red; lab[100:250, 90:210] = L["upper"]
s[110:240, 150:154] = 245; lab[110:240, 150:154] = L["bg"]
st = C.stripes(s, lab, (lab == L["upper"]).astype(np.uint8), LABELS)
assert st[170, 151], "the piping was not given back"
assert not st[170, 120], "cloth counted as piping"

# a strap the parser calls skin is traced to the shoulder; a skin-coloured line is not
s, lab = blank()
s[100:130, 90:210] = skin; lab[100:130, 90:210] = L["face"]
s[130:300, 100:200] = red; lab[130:300, 100:200] = L["dress"]
s[95:131, 112:118] = red                                # strap, labelled face like the chest
lab[95:131, 112:118] = L["face"]
st = C.shoulder_straps(s, lab, (lab == L["dress"]).astype(np.uint8), LABELS, pose())
assert st[110, 114], "the strap was not traced"
assert not st[110, 150], "bare chest was taken for a strap"

# a bare forearm drawn inside a sleeve goes; a striped badge by the arm that averages to skin stays
s, lab = blank()
s[100:300, 80:220] = blue; lab[100:300, 80:220] = L["upper"]
s[180:230, 82:98] = skin; s[178:180, 80:100] = 10; s[230:232, 80:100] = 10; s[178:232, 80:82] = 10; s[178:232, 98:100] = 10
lab[180:230, 70:82] = L["armR"]
for x in range(200, 220, 4):                             # the badge: red and white stripes
    s[120:140, x:x + 2] = (190, 30, 40); s[120:140, x + 2:x + 4] = (255, 250, 245)
s[117:120, 197:223] = 10; s[140:143, 197:223] = 10; s[117:143, 197:200] = 10; s[117:143, 220:223] = 10
lab[120:140, 220:228] = L["armL"]
m = (lab == L["upper"]).astype(np.uint8)
out = C.skin_shown(s, lab, m, LABELS)
assert out[205, 90], "the forearm stayed in the sleeve"
assert not out[130, 210], "a badge was taken for skin"

# hair recovery: nothing inside the face outline, and no legwear below the hips
s, lab = blank()
s[100:250, 90:210] = red; lab[100:250, 90:210] = L["upper"]
s[255:380, 90:210] = blue; lab[255:380, 90:210] = L["pants"]
s[250:255, 90:210] = red
out = C.recover(s, lab, (lab == L["upper"]).astype(np.uint8), LABELS, 250)
assert not out[320, 150], "trousers were recovered as a panel of the top"

# the hair-free composite: original pixels away from the hair, the edit's under it
s, lab = blank()
s[100:300, 80:220] = blue
rng = np.random.default_rng(0)
s = np.clip(s + rng.integers(-6, 7, s.shape), 0, 255).astype(np.uint8)
hair = np.zeros((400, 300), bool); hair[100:250, 140:150] = True
src = s.copy(); src[hair] = (220, 180, 90)
edit = s.copy(); edit[280:290, 90:100] = 0              # an unasked change far from the hair
res, _ = U.composite(src, edit, hair)
assert np.abs(res[170, 145].astype(int) - s[170, 145]).max() < 20, "the hair is still there"
assert np.array_equal(res[270:, :], src[270:, :]), "pixels away from the hair moved"
# a strap on one bare shoulder is held even when the other arm wears a sleeve
bare_arm = np.zeros((400, 300), bool); bare_arm[100:200, 180:240] = True
sho = np.array([[90.0, 100.0], [210.0, 100.0]])
bare = C.bare_shoulders(bare_arm, sho)
assert bare == [False, True], "the bare shoulder was not told apart from the sleeved one"
hold = C.held_straps((400, 300), bare, sho[:, 0], 145)
assert hold[:145, 150:].all() and not hold[:, :150].any() and not hold[145:].any(), "the hold is on the wrong side"
assert not C.held_straps((400, 300), [False, False], sho[:, 0], 145).any(), "a sleeved top was held"
# skin beside a near-black top, with no line the eye of the matte can see between them
s, lab = blank()
s[:] = (240, 238, 236)
s[100:300, 90:200] = (25, 27, 35); lab[100:300, 90:200] = L["upper"]
s[20:80, 120:180] = (240, 200, 170)
s[150:200, 200:212] = (240, 200, 170); lab[150:200, 200:206] = L["upper"]; lab[150:200, 206:212] = L["armR"]
out = C.skin_shown(s, lab, (lab == L["upper"]).astype(np.uint8), LABELS)
assert out[175, 202], "skin beside a black top stayed in the garment"
assert not out[175, 150], "the black top was taken for skin"
# the same colour against anything that is not near-black is left alone: a pink lining, a flag stripe
s, lab = blank()
s[100:300, 90:200] = (90, 110, 60); lab[100:300, 90:200] = L["upper"]
s[150:200, 188:200] = (235, 185, 165)                     # skin-toned trim inside an olive sleeve
s[149, 188:200] = 10; s[200, 188:200] = 10; s[150:200, 187] = 10
s[150:200, 200:212] = (240, 200, 170); lab[150:200, 206:212] = L["armR"]
s[150:200, 199:201] = 10
out = C.skin_shown(s, lab, (lab == L["upper"]).astype(np.uint8), LABELS)
assert not out[175, 193], "a skin-toned trim on an olive sleeve was cut out"
# the colour pass keeps out of sleeved shoulders (fur collars, shoulder flags)
kpt = np.zeros((17, 3), np.float32)
kpt[C.NAMES.index("l_sho")] = (100, 120, 1); kpt[C.NAMES.index("r_sho")] = (200, 120, 1)
lab = np.zeros((400, 300), np.uint8)
assert not C.underarms(lab, LABELS, kpt).any(), "a sleeved shoulder got an underarm"
lab[115:200, 185:220] = L["armR"]
z = C.underarms(lab, LABELS, kpt)
assert z[150, 200] and not z[150, 100], "the underarm is under the wrong shoulder"
# deep shadow inside an armhole of a pink dress goes; the dress's own shading stays
s, lab = blank()
s[100:300, 90:200] = (235, 130, 150); lab[100:300, 90:200] = L["dress"]
s[60:90, 130:170] = (240, 200, 170); lab[60:90, 130:170] = L["face"]
s[20:80, 120:180] = (240, 200, 170)
s[150:190, 180:200] = (190, 115, 100)                     # skin seen through the armhole
s[220:260, 180:200] = (175, 85, 105)                      # a fold of the dress
s[150:170, 210:215] = (240, 200, 170); lab[150:170, 210:215] = L["armR"]
zone = np.zeros(lab.shape, np.uint8); zone[120:280, 150:230] = 1
out = C.skin_shown(s, lab, (lab == L["dress"]).astype(np.uint8), LABELS, zone)
assert out[170, 190], "the skin inside the armhole stayed"
assert not out[240, 190], "a fold of the dress was cut out"
# a seam of backdrop between garment and body is closed; a real opening is not
px = np.zeros((100, 100, 4), np.uint8); px[20:80, 20:80] = (40, 50, 60, 255)
body = np.zeros((100, 100), bool); body[20:80, 79:90] = True
px[30:34, 79:80] = 0; body[30:34, 79] = False              # 4 px seam against the body
px[50:70, 40:50] = 0                                       # 200 px opening
out = C.fill_slivers(px, body)
assert (out[30:34, 79, 3] == 255).all() and (out[31, 79, :3] == (40, 50, 60)).all(), "the seam stayed open"
assert (out[60, 45, 3] == 0), "a drawn opening was filled"
assert np.array_equal(out[px[..., 3] > 0], px[px[..., 3] > 0]), "garment pixels changed"
# half-clear garment over a nearly clear body pixel is the same seam, even above the body's solid edge
px2 = px.copy(); px2[29, 79] = (40, 50, 60, 140)
base_a = body * 255; base_a[29, 79] = 20
out = C.fill_slivers(px2, body, base_a=base_a)
assert out[29, 79, 3] == 255, "a half-clear dot was left beside the seam"
# the soft outer edge of the garment, open to the whole backdrop, is left alone
px3 = px.copy(); px3[19, 30:60] = (40, 50, 60, 140)
assert np.array_equal(C.fill_slivers(px3, body, base_a=body * 255)[19], px3[19]), "the garment's soft edge was hardened"
print("test_cutout ok")
