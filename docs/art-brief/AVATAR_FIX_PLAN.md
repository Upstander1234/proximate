# Avatar fix plan: every error found, its cause, and the procedural fix (2026-12-02)

Compiled from every render reviewed this session: the 209 kit looks, the 184 wardrobe items on the old and new base, the new blank base,
the combination test (croptee + pleatskirt + blazer + accessories + twin braids), and the tests. Counts are measured, not estimated.

Principle: one defect class, one detector, one procedural fix, one regression test. No hand edits to single files unless a detector
cannot find the problem. Detector first, fix second, re-render third.

## A. Error catalog

| # | Defect | Cause | Scope | Status |
|---|---|---|---|---|
| A1 | Extra, missing or mismatched arms; a sleeve ending in no hand | Each top, outer and dress was drawn with its own arm pose; the base has one. Measured: of 107 arm-bearing items, 25 agree with the base arms (>= 80% overlap), 23 partly, 59 do not (hand-on-hip poses). Arm shapes fall into about 24 families; the 5 largest hold 72 items | 107 items | OPEN, no rule works (two tried, reverted) |
| A2 | Stray leg pieces on worn trousers | A top's own skin layer kept slivers of the trousers it was drawn with | tops, outers, dresses | FIXED (renderer cuts the leg zone) |
| A3 | Leg-only items that look broken alone | doctor, doctorq, parkaq, raincoatq, lifeguardjacket bottoms are only the legs below their own coat | 5 | FIXED (they come with their top) |
| A4 | Whole garment pieces missing | The split put the garment in the wrong layer or lost it (scrubs, scrubsprint, EMS polos, patrolq, nurse) | 11 found | 6 FIXED from `derived/`; rest OPEN (doctor torso, lifeguard sliver) |
| A5 | Old-system garments torn or garbled | Made by the old transfer system from named PNGs (date, elegant, flight, hangout, jogging, pajamas, pajamasbraid, police_long) | 8 outfits, 112 kit looks | HIDDEN; FLUX versions `vh_*` exist for 6, need export |
| A6 | Pale or mismatched skin patches (torso, thigh) | Whole torso sat in the slot-tinted underwear fill; body fill colour did not match | every top | FIXED (base rebuilt) |
| A7 | Black bar and teeth at the waist and hip | Straight-row body masks; ragged garment edge; pink rim bled from the old body | every bottom | FIXED for the starter jeans and 69 bottoms (fit + outline smoothing); band masks regenerated |
| A8 | Holes in garments | Pinholes from the split; large enclosed holes can be real (lace, mesh) | 456 layers | FIXED for isolated pinholes (5,174 px); large holes open |
| A9 | Jagged edges | Stair-stepped alpha | all garments, base | FIXED (outer silhouette only, thin parts excluded) |
| A10 | Ghost bra and brief lines, grey flecks, muddy shading on the base | Residue of the old underwear art in the FLUX base | 1 base | MOSTLY FIXED; faint band under chest, flecks beside left forearm, muddy shade by right hand OPEN |
| A11 | Glasses layer carried body-outline junk; floating ink; cyan accessory streak; fake fill in the arm gap; ghost arm; zero-byte file | Composition artifacts | 418 kits | FIXED (`polishKit`, `consensusRepair`, `eraseArmGap`) |
| A12 | Orange flecks through the hair on the new head | Small enclosed holes in the hair layers | 416 hair layers | FIXED (`fillHairHoles`) |
| A13 | Untinted pink swoosh on the neck | The face layer (never recoloured) probably carries neck or jaw shading, or the base neck is more saturated than the ramp assumes | all skin tones | OPEN, cause not confirmed |
| A14 | Ragged, speckled outline on hair | Matting residue on hair edges and the ink layer | 416 hair layers | OPEN |
| A15 | Eye colour cannot change | Eyes are baked into the base face | all avatars | OPEN |
| A16 | Bikini and sportsset bases, doctor torso, other odd variants (`bl`, `blazers`, `h`, `ho`, `p`, `pa`, `rain`, `lea`, `fla`, `doc`) | Old splits | about 14 | OPEN, need keep/fix/hide decision |
| A17 | Duplicate accessory (parka neck appears twice) | Export listed it for parka and parkaq | 1 | OPEN |
| A18 | Layer order | Accessories drew over clothing | all | FIXED (base, face, tattoos, accessories, clothing, hair; per-accessory over/under option) |
| A19 | Hair roots versus the new skull | Hair was drawn over the old head | 20 hairstyles | NOT CHECKED |
| A20 | Masculine bodies | Not touched | 1 body, 18 hairs | NOT STARTED |

## B. The procedural strategy

### B1. Arms (A1), the main open problem
Arms differ per garment, so there are three honest routes, in order of cost:
1. **Agreeing items (25) use the base's arms.** Procedural: hide the garment's arm pieces, show the base arm. No art change. Detector: arm overlap >= 0.8.
2. **Pose families (59 items in about 5 families).** Cluster arm silhouettes (done: 24 families at IoU 0.25, top five hold 72 items). For each large family build one more blank base in that pose with `blankbase_pose.py`, taking the family's most typical garment as the pose reference. A garment is drawn on the base of its family. Rule: top, outer and dress must share a family; the Dresser only offers compatible pieces, or switches the base. About 5 extra bases instead of 107 redrawn garments.
3. **Leftover odd poses (about 20 items).** Regenerate the garment on the nearest family base with FLUX (the `edit.py` pipeline), or hide until done.
Gate: arm overlap with the chosen base >= 0.9 for every shipped item, measured by script.

### B2. Every other class: detector, fixer, test
Build one sweep, `tools/avatar/sweep.mjs` plus `sweep_analyze.py`:
- Render each item alone on its base (about 230 single renders: 184 garments, 20 hairstyles, 26 accessories) with a transparent background and flat skin.
- Render a fixed list of interaction sets (a few hundred): every outer over three tops; every bottom under three tops; each dress; each accessory over and under; each hairstyle with each glasses frame and with a hat.
- Detectors work against the base silhouette, not against "gaps" (the earlier gap detector gave false alarms on skirts):
  - cloth or skin outside the base silhouette plus 12 px (floating pieces)
  - bare base showing where the garment should cover (inside the garment's own span)
  - specks: connected pieces under 150 px
  - hue outliers inside skin (untinted pieces)
  - alpha roughness along the outer edge (row-to-row jumps)
  - arm agreement score (B1)
- A fix is accepted only if it lowers its detector's count and raises no other.
Existing fixers become one pass each (already written): `polishGarments`, `fitBottomToBase`, `smoothBottomOutline`, `fillHairHoles`, `restoreFromDerived`, `polishKit`, `consensusRepair`.

### B3. New procedural tools to add
- **Untinted-hue check (A13):** compute, for the base skin and face images, hue and saturation against the ramp; move any pink shading that sits outside the face zones into the skin image.
- **Hair edge cleanup (A14):** the garment polish applied to hair and ink layers (outer silhouette only, drop specks under 40 px, close pinholes), then check the roots against the new skull (A19).
- **Iris recolor (A15):** a mask of the iris pixels (green hue inside the eye boxes) with its own tint ramp.
- **Base cleanup (A10):** one more local pass restricted to the chest band and forearm box already identified.
- **Pose gate (B1):** `armAgreement.py` computes the score for every item and writes `pose_family` into `index.json`; the Dresser and `toggleWorn` read it.

### B4. Item metadata (stops errors at the source)
Add to `public/avatars/wardrobe/index.json`: `pose` (family id), `needs` (pair rule, replaces the hard-coded `PAIR_BOTTOMS`), `hidden` (quarantine). The renderer and Dresser read only these fields.

## C. Order of work
1. Sweep and detectors, run once on today's art to get a ranked list (hours of machine time, no art change).
2. A13 neck, A14 hair edges, A19 hair roots, A17 duplicate, A10 leftovers (pixel passes, low risk).
3. B1 step 1 (agreeing items use base arms), then pose families and bases.
4. A4/A16 odd variants and missing pieces: restore from `derived/`, else FLUX, else hide.
5. A5: export the 6 `vh_*` outfits through the pipeline, then resume the generation queue.
6. A15 iris recolor.
7. A20 masculine body after the feminine set passes the sweep.
Each step ends with the sweep and the existing tests; nothing ships if a detector count goes up.

## D. Test inventory (all pass today)
`tools/avatar/test_kit_clean.py`, `test_wardrobe_clean.py`, `test_stray_hair.py`; `tools/browser/verifyBaseLayering.mjs`, `verifyAvatarLayers.mjs`, `verifyHairPickerDistinct.mjs`; `src/scripts/verifyArtWiring.mjs`, `verifyClothing.mjs`. To add with each fix: a sweep assertion for that detector.

## E. Open decisions for the owner
- Keep, fix or hide the odd variants listed in A16.
- Accept up to about 5 extra base poses (B1 step 2), or prefer redrawing garments on the single base.
- Resume the generation queue only after the vh_* export (step 5).

## F. Methods researched (2026-12-02) and the first test

Searched for existing work; nothing generates aligned 2D garment sprites for a fixed-pose base. Related: See-through (single anime image to about
23 inpainted PSD layers), Qwen-Image-Layered, Bunraku (preprint, unverified), DreamCoser/InterCoser (3D layered characters), DiffFit and
OmniVTON++ (try-on, the latter claims anime support), FLUX.2 klein 9B pose/depth LoRAs (9B is non-commercial; our 4B is Apache), FLUX.2-dev
ControlNet union (not confirmed for klein 4B), SAM 2 + BiRefNet + LaMa for masks, edges and holes, vtracer/potrace for smooth vector lines,
ImageMagick morphology. Industry practice (Live2D outfit packs, Roblox/S&box layered clothing): one shared canvas, line/base/shadow layers,
clipping masks, a fitting "cage" around the body. That is what the renderer already does.

Added to the plan, by defect class:
| method | use | status |
|---|---|---|
| vtracer/potrace round trip on `*_line` layers | smooth lines (A9, A14) | not tried; test on line layers |
| SAM 2 + BiRefNet + LaMa | enclosed holes, hair edges, halo (A8, A14) | not installed |
| See-through layer decomposition | rebuild garments whose split lost pieces (A4, A16) | not installed; test on scrubs, doctor, lifeguard |
| FLUX.2 klein pose control / ControlNet | pose-family bases (B1) | 4B pose by prompt works (0.83 to 0.88 overlap); LoRAs/ControlNet not tried |
| Live2D-style mesh warp of the arm | retarget a bent arm to the base arm without regenerating (B1) | TESTED, FAILED (below) |

### Mesh-warp test (3 garments: croptee, loosetee, denimskirt tops), `tools/avatar/retarget/armwarp.py`
Landmarks (shoulder, elbow, wrist, fingertip) from each garment's arm, matched by arc length to the base arm's centreline; thin-plate spline with
anchors holding the torso. Result: all three arms became long, thin, curled shapes and dragged the shirt hem (loosetee) or the tank edge (denimskirt).
Cause: the hand-on-hip arm is foreshortened (shoulder to fingertip about 340 px against 516 px on the hanging base arm), so any warp must stretch
the forearm about 2x, which no cloth or skin texture survives. A mesh warp only suits small pose differences (the 25 items that already agree and
some of the 23 partial ones). Hand-on-hip garments need regeneration on a matching pose (B1 step 2) or a base arm drawn to match.
