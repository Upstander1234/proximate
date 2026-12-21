# Avatar wardrobe: one piece per generation, then layer

Status: planning (2026-12-02). Supersedes the cut-and-transfer route in `AVATAR_FIX_PLAN.md` for garments.
Nothing here is implemented yet except where marked.

## Principle

Generate the artwork once, extract its structure once, and make the compositor responsible for every outfit
combination. Three separate problems:

1. **Art generation**: the model draws ONE piece onto the locked base, using any of our images as reference.
2. **Asset extraction**: turn that output into a transparent, recolorable, layer-aware asset package.
3. **Composition**: a deterministic compositor combines packages into outfits.

Gemini (and Qwen/Canva) images are **references only**, never training targets or assets: they redraw the body,
so they fail the on-base check (measured 2026-12-02: 20-49% of body pixels wrong when their pieces are laid on the base).

## Layer stack (back to front, refined per region below)

| # | Layer | Examples |
|---|---|---|
| 0 | Back pieces | long hair back, hood back, jacket lining, cape, backpack body |
| 1 | Base skin | recolored per skin tone |
| 2 | Tattoos | blended so they follow skin tone |
| 3 | Undergarments | bra, underwear |
| 4 | Legwear | socks, tights, stockings |
| 5 | Shoes (under pants) | |
| 6/7 | Shirt and pants, order per tuck state | untucked: shirt over pants; tucked: pants over shirt |
| 6-7 alt | Dress | replaces shirt and pants |
| 8 | Shoes (over pants) | boots with pants tucked in |
| 9 | Accessories under | watch under a sleeve, necklace under a collar |
| 10 | Outer | jacket, cardigan, open flannel, vest |
| 11 | Accessories over | bag strap, scarf, necklace over shirt |
| 12 | Hair front | |
| 13 | Headwear, glasses | hats carry a hair clip mask |

A global order is not enough (a watch is over the arm but under a jacket sleeve), so order and occlusion are
resolved **per region** (next section).

## Body-region map (labelled once on the locked base)

Hierarchical anatomical regions:

```
Body
├── Head: Face, Hair, Neck
├── Torso: Chest, Abdomen, Pelvis
├── Left Arm / Right Arm: Upper Arm, Elbow, Forearm, Hand
└── Left Leg / Right Leg: Thigh, Knee, Lower Leg, Foot
```

Anatomical regions are distinct from **rendering regions** (garment components): a sleeve is one component that
covers upper arm, elbow and forearm. Each garment component declares its z and what it occludes or reveals:

```json
{ "item": "open_cardigan",
  "regions": {
    "torso":        { "z": 10, "occludes": ["shirt_torso"] },
    "left_sleeve":  { "z": 12, "occludes": ["left_arm", "shirt_left_sleeve"] },
    "right_sleeve": { "z": 12, "occludes": ["right_arm", "shirt_right_sleeve"] },
    "front_opening":{ "reveals": ["shirt_torso"] } } }
```

The base is locked and there is one pose, so the map is made once and every piece inherits it.

## Generation (per piece)

- Input: locked base + reference image (whole outfit, any pose) + prompt naming the single piece ("draw ONLY the t-shirt").
- **Two bases per piece**: a light-skin and a dark-skin version of the same base, identical prompt, reference,
  size, settings and seed policy. Each output is aligned and gated independently.
- **Outerwear is generated over a probe garment**: the base wearing a standard bright fitted long-sleeve top
  (and probe pants for bottoms' waist behavior). Where the probe stays visible = the garment's openings.
- Tuckable tops get a generated tucked variant (not a clip).
- Best-of-N, but every candidate must pass all acceptance checks below.

## Extraction: three sources of evidence

Pixel difference alone fails (white shirt on pale skin, black shirt on dark skin, lace). Classify each pixel by
agreement between:

1. light-base difference,
2. dark-base difference,
3. geometric garment silhouette and probe-derived openings.

Fabric changes the same way on both bases; skin follows the base. The parser assists only where these disagree.
Edges get soft alpha (1 px band scored by alpha, not in/out).

## Asset package (per item)

```
wardrobe/<category>/<item>/
  color.png  alpha.png  silhouette.png  occlusion.png  openings.png (outer)  skin_cutout.png
  regions.png (fill/trim/lining, recolorable)  back.png (if any)  tucked/ (if any)
  metadata.json  preview.png
```

Distinct masks: silhouette, visible pixels, occlusion, skin cutout, openings (outer: inner opening, body
occlusion, sleeve occlusion, neckline opening, back silhouette).

`metadata.json`: id, category, anchor, body model, recolorable regions, region layering rules, compatibility
constraints, tuck variants, front/back components, generation provenance (model, prompt, seed, reference, license).
The format must outlive the generator: swapping the model must not require rebuilding the compositor.

## Compatibility metadata (measured, not typed)

Bulk, fit, sleeve length, waist behavior (cropped/tucked/untucked), neckline, layer role: **measured from the
extracted silhouette against the body regions**, so they cannot drift from the art. Material may be tagged by hand.
Compatibility is **directional** (hoodie under jacket is not jacket over hoodie).

Incompatible pairs are **blocked**, with a manual override that warns. Never auto-clip: clipping destroys silhouettes.
Not every top is tuckable (crop tops, oversized sweaters have their own waist behavior).

## Tolerances (calibrated, not guessed)

Canonical reference = the original base image, never an encoded/decoded copy. Colour and spatial noise are
calibrated separately from **50+ no-op edits** of the base through the same pipeline (plus one VAE round trip):

| Metric | Calibration | Starting heuristic (replaced by measurement) |
|---|---|---|
| Per-pixel LAB dE | 99.5th percentile of no-op noise | 1.5x that percentile (about dE 6) |
| Translation | measured registration displacement | <= 2 px |
| Changed-pixel distribution | noise-only connected components | |
| Largest changed region | 99.5th percentile of noise component size | < 40 px blob at dE > 15 |
| Base preserved outside the piece | | >= 99.5% of pixels |

The 1.5x factor is a heuristic, not a statistical guarantee; revisit after the vertical slice.

## Acceptance checks per generated piece

| Check | Catches |
|---|---|
| Base preservation | changes to anatomy, face, background |
| Requested-item verification | extra clothing or accessories |
| Silhouette verification | wrong garment shape |
| Mask verification | missing or excess pixels |
| Region verification | skin classified as fabric |
| Recolor verification | garment cannot be recolored cleanly |
| Layering verification | poke-through, wrong occlusion |
| Visual inspection | artistic defects |

Every piece is also rendered on **four skin tones and several recolors**.

## Definition of done (measured)

| Test | Bar |
|---|---|
| Base preserved outside piece | >= 99.5% of pixels within calibrated tolerance |
| Extraction IoU vs exact masks (held-out renders) | >= 0.99 |
| Compatibility sweep: top x bottom (both tuck states), outer x top, dress x outer, shoes x pants | 0 failures, or explicitly marked incompatible |
| Catalog items passing all gates | >= 99% |
| Parser (when trained) on held-out **generated** art never used in training | >= 0.99 |
| Random-combination review sheet | signed off by the owner |

## Parser role

Deterministic first: extraction and compositor need no neural parser, because synthetic renders have exact masks.
Then the compositor produces unlimited exact-label synthetic outfits, used to fine-tune SegFormer. Domain gap:
score it on a separate set of real generated assets never used for training. It assists extraction only where
deterministic methods fail.

## Build order

1. **Spec**: this document plus the layer/region/metadata schema.
2. **Calibration**: 50+ no-op edits; dE, translation, component-size distributions.
3. **Region map** of the locked base (anatomical + rendering regions).
4. **Vertical slice**: t-shirt, pants, open jacket, shoes, one accessory; two skin-tone bases; full packages.
5. **Deterministic compositor**: regional occlusion, tuck states, back layers, contact shadows, recoloring.
6. **Validation**: four skin tones, both tuck states, all compatible combinations.
7. **Hard set** before scaling: white on pale skin, black on dark skin, lace/sheer, oversized sleeves, open
   outerwear, crop tops, layered necklaces, long hair against clothing.
8. **Scale** to the catalog; feed gated passers back as training pairs.
9. **Parser fine-tune** on synthetic labels, scored on held-out generated art.

## Decisions taken

| Decision | Answer |
|---|---|
| Gemini/Qwen/Canva | references only |
| Default tuck | untucked; player toggle where the item supports it |
| Shoes and legwear | in the architecture now; shoes over or under pants, plus pants that partly cover a shoe |
| Back layers | infrastructure now; essential back pieces first (long hair, hood, backpack straps, capes) |
| Incompatible pairs | block, manual override with warning, no auto-clip |

## Open questions

- Does the locked base have underwear baked in? Swappable undergarments need a bare skin layer beneath them.
- Light/dark base pair: recolor the one base (exact geometry) or two generations? Recolor is the default.
- Training data for one-piece generation: the 212 existing single-item renders on the base, with captions naming
  the piece; confirm which pass the fit gate (162 of 211 on 2026-12-02).
- How many probe garments (top, pants, maybe dress) and their exact design.
- Contact-shadow model: procedural multiply below upper-layer edges; strength and width to be tuned on the slice.

## Queue (staged 2026-12-02, not running)

`tools/avatar/layerq/build_queue.py` writes `layerq/mega_queue.jsonl` (one job per wardrobe item: slot, piece phrase,
reference image, light/dark bases, probe, tuck variants, seeds, tier) and `layerq/test_set.json` (the first runs).
The old transfer queue `tools/avatar/queue.txt` is untouched and stays stopped. `__inner` alternate cuts are skipped:
outers are generated over a probe top instead. Shoes have no wardrobe slot yet (3 blocked jobs).
Nothing runs until calibration, the region map and the bare base are done.

## Revision 2026-12-13: garments are templates, not generations

Tested on the loose tee: instruction edit (FLUX.2 klein), difference extraction, key-colour matting and masked SDXL inpainting.
None kept shape, pose and mask consistent from run to run. Replacement, implemented in `tools/avatar/layerq/templates.py`:

- Garment geometry (outline, seams, folds) is authored once per garment type on the locked base. Alpha is the outline itself,
  so there is no extraction step.
- Colour is per item; shading comes from the base's own luminance. Output is byte-identical on every run.
- `templates.py test` checks: alpha independent of colour, deterministic, base unchanged outside the garment, one piece.
- Built: tee, tank, pants, shorts. Not built: outerwear, dresses, long sleeves, shoes, hair, accessories, prints/patterns,
  reading colour from a reference image.
- An image model is only for optional surface art (prints, fabric detail) painted inside a template's alpha.

## Revision 2026-12-13 (later): cut the real art, do not template it

Templates did not look like the reference garments. The current route cuts each garment out of its original drawing and fits
it to the locked base (`tools/avatar/layerq/cutout.py`, base `tools/avatar/base/bare_base_v3.png`).

- Run everything: `HF_HUB_OFFLINE=1 .venv/bin/python layerq/run_outfits.py OUT_DIR` from `tools/avatar`. It writes picture
  sheets and `results.txt`. Latest: `docs/art-brief/_preview/outfits/`.
- Checks: cutout QC, `edge_qc.py`, `strict_qc.py`. Passing them is not approval; the pictures are judged by eye.
- `body_slivers` (limit 0) cannot reach 0 with a slanted sleeve hem. The artist's own work shirt drawing measures about
  1100 px on it.
- Art hidden by hair, scarf or backpack, or drawn in a different pose, cannot be recovered by cutting. Those outfits need
  new source art.
