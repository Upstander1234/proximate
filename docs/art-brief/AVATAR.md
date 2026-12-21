# 2D avatar art: what still holds

Condensed 2026-12-21; the full plans and sweeps are in git history. Prompts are in `ART_BRIEF.md`.

## Licensing
- References: CC0 or public domain from the actual creator only. images.cv rejected (scraped sources). Verify each
  Met, Smithsonian or Rijksmuseum item before download. The owner's own outfit photos are kept separate and are the
  cleanest references.
- Gemini, Qwen and Canva images are references only, never targets or shipped assets.
- Record provenance for every piece: model, prompt, seed, reference, license.

## Wardrobe approach
- One piece per generation, then layer. Garments declare z-order and the body regions they occlude or reveal.
- Current route (2026-12-13): cutout from original drawings. From `tools/avatar`:
  `HF_HUB_OFFLINE=1 .venv/bin/python layerq/run_outfits.py OUT_DIR`. Checks: cutout QC, `edge_qc.py`,
  `strict_qc.py`. Passing them is not approval.
- Art hidden by hair, scarf or backpack, or drawn in another pose, needs new source art.
- Templates exist for tee, tank, pants and shorts only (`layerq/templates.py test`).
- Base preservation: compare against the original base image; translation <= 2 px; at least 99.5% of pixels outside
  the piece unchanged.
- Compatibility is measured from silhouettes. Block incompatible pairs with a warning override; never auto-clip.
- Default tuck is untucked.

## Open defects (2026-12-02 counts)
- Arms: garments drawn with their own arm pose disagree with the base (29 of 211 below 0.8 agreement in the last
  sweep). No rule fixes it; options are one extra base per pose family, or regeneration.
- Missing pieces (doctor torso, lifeguard sliver), large holes, neck color swoosh, ragged hair outlines, baked eye
  color, a faint band and flecks on the base, a duplicate parka accessory.
- About 14 odd old-split variants need a keep, fix or hide decision. Hair roots on the new skull are unchecked.
- Masculine body: not started (one hairstyle, one outfit).
- Sweep tools: `tools/avatar/sweep.mjs`, `sweep_analyze.py`. Interaction sets are not built.

## Art still missing (measured 2026-12-01 and 02)
- Backdrops: laundromat, grocery, tailor, bus stop, shower, bedroom at night; station locker room; 39 of 44
  story-event scenes. Flaws remain in the break room, windshield and night diner. Weather overlays are placeholders
  (better made in code).
- Characters: Bea and Priya need flat cel redraws; only Dana has all expressions (Priya 3, unwired); 10 poses and
  Jason are placeholders; no usable generic role portraits (hidden in game by `assets.js` `realArt`).
- Hair: 17 feminine styles never came out right.
- Clothing: 17 length variants need references; 39 flagged outfits and some mislabels need pipeline fixes.
- Rerun `tools/avatar/scanPlaceholders.py` after adding art.
