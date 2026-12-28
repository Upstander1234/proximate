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
