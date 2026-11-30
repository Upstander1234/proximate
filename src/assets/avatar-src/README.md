# Illustrated (sprite) avatars

Artist-drawn characters the game recolours per player. Each character is one source image plus a small config;
`tools/avatar/buildSpriteLayers.mjs` splits it into material layers, and `src/avatar/sprite.js` picks up every
built sprite automatically. No renderer code changes are needed to add a character.

## Adding a character

1. Put the source image here (`name.jpg` or `.png`): the figure on a plain, light, low-saturation background.
   The source must be original, CC0, or otherwise licensed for this use; record it in `src/credits.js`.
2. Write `name.config.json` (copy `medic.config.json`):
   - `seeds`: for each material, a few `[x, y]` points (or `[x, y, radius]`) that sit squarely on it in the image.
     Pick points in its lit tone and in its shadow. Any material name works.
   - `bind`: which appearance colour drives each material: `hair`, `skin`, `eyes`, `upper`, `lower`, `shoes`.
     A material with no binding (glasses, jewellery, a bag) is kept exactly as drawn.
   - `order`: draw order, back to front. Keep `fixed` and `ink` last.
   - `fixedRegions`: polygons around badges, tags and prints on a garment, so they keep their own colours when the
     garment is recoloured. `from` lists which materials inside the polygon are frozen.
   - `framing`: how the portrait sits in a scene (`left`, `bottom`, `height`, CSS units).
   - `overlay`: optional SVG in the image's pixel space, drawn on top. Use it to replace garbled lettering. Slots:
     `{{NAME}}` (player's last name), `{{NAMESIZE}}` (font size that fits the name), `{{RANK}}` (certification).
3. Run `node tools/avatar/buildSpriteLayers.mjs src/assets/avatar-src/name.config.json /tmp/labels.png` and open
   the debug image: the right half colours each pixel by material (black = linework, yellow = fixed). Add seeds
   where a region is mislabelled and rebuild.
4. It now appears under "Character art" in the avatar editor.

## Notes

- With every colour at the art's own value, the sprite reproduces the source pixel for pixel.
- Recolouring keeps the artist's shading: each layer's lightness is mapped through a ramp built around the new colour.
- Expressions, poses and hairstyles come from the art. A second expression or outfit cut needs another source image.

## Offline pipeline: from new images to thousands of finished characters

The goal: render on your own machine, publish the results. Everything below runs locally with Node; nothing heavy runs
in players' browsers.

1. **Add source images.** They must come from the same base so they stay pixel-registered: same canvas (479 x 1024),
   same pose and body, with only hair or outfit changed. Measured: every current image aligns at 0 px offset. Put them
   in this folder as `medic-<key>.jpg`.
2. **Split into layers:** `node tools/avatar/buildMedicVariants.mjs`.
   - Add the image to `VARIANTS` in that script: a hairstyle key, or an `outfit` key.
   - A new outfit with new materials needs an `OUTFITS` entry: materials with seed boxes, bindings, draw order, bands.
   - Seeds are found automatically and checked against colour rules; the debug maps land in `tools/avatar/compare-out`.
3. **Compose the parts kit:** `node tools/avatar/composeKit.mjs`, which writes every hairstyle x outfit x glasses
   combination to `public/avatars/kit/` in about 9 s.
   - `--validate` rebuilds the drawn uniform variants from parts and reports the error (mean 3 to 13 of 255; 0.6 to
     2.7% of pixels clearly off, mostly where the source faces differ).
   - New hairstyles go in `HAIRS`, new outfits in `OUTFITS` at the top of the script.
4. **Bake finished images:** `node tools/avatar/bake.mjs <spec.json>`, see `tools/avatar/bake.example.json`.
   - Choose members (`all`, `kit`, `bundled` or ids) and colour palettes per material (skin, hair, eyes, upper, lower).
   - Bake every combination, or a seeded random sample.
   - It writes WebP or PNG files plus `index.json` (file -> parameters) for the site to list and filter.
   - About 75 ms per image on one thread: roughly 4,000 images in 5 minutes.
   - Kit members that duplicate a bundled original are skipped; the original is the real drawing.
5. **In the game,** players also get live recolouring of any member. The editor's Illustrated outfit / hairstyle menus
   list every kit combination, fetched only when chosen.

Contact sheets for checking: `node tools/avatar/sheet.mjs` (bundled), `node tools/avatar/kitSheet.mjs [filter]` (kit).
Tests: `node tools/avatar/verifyKitLoading.mjs` (lazy loading), `node tools/avatar/verifyEngineAdapter.mjs`.

Known kit artifacts:
- small residue where the source bun's side locks were (left cheek in some long styles);
- glasses come only from the messy-bun image, so on long styles the frames sit over the bangs, not under them;
- the floral print recolours as tone (flowers keep their lightness, not their colours);
- light specks between the arm and hip are real background gaps in the source art.

### Derived outfits (police, fire, security, park ranger)

`node tools/avatar/deriveOutfits.mjs` repaints the uniform drawing (`medic_bunnoglasses`) in place: it removes the EMS
patches, fills the shirt underneath from its surroundings, and draws new badges, shoulder patches, name plates and (police,
security) a tie, shaded by the shirt's own folds. Because the result is the same drawing, it stays pixel-registered, so
`composeKit.mjs` combines each one with every hairstyle and glasses. Bases go to `tools/avatar/derived/` (not bundled);
kit members are served from `public/avatars/kit` like the others. Shirt and trousers stay recolourable: pick light blue
for police, white for security, tan and olive for a ranger in the baker palettes. To add another derived outfit, add an
entry to `OUTFITS` in deriveOutfits.mjs and one to `OUTFITS` in composeKit.mjs, then run both scripts.

### Imported outfits (the outfit pipeline, `tools/avatar/transfer/`)

The pipeline is project-agnostic: a base character is described by a config file (`tools/avatar/bases/medic.json`:
its layer folder, which layers are the head, output folder, id prefix, torso width, `headMaxY`). Paths are relative
to the config, so the same tools can serve another project (VignetteHub) with its own base configs.

- `align.py <image> --key <k> --label "<label>" [--base cfg] [--license ... --author ... --source-url ...]`:
  for sources that show the SAME character in the SAME pose (any scale/position). One similarity transform registers
  it; the base's head is kept, everything below the chin is the source's own drawing. Best quality; use this whenever
  the source allows it.
- `transfer.py` + `harmonize.py`: for sources in another pose (re-posing plus an anime diffusion redraw). Lower
  quality; mostly fails QC today (fingertips, waist holes).
- `qc.py <dir>... [--write]`: the automatic quality gate. Checks detached islands, floating fragments, holes where the
  base had clothing, the face, and the hands; warns about labelling slips that would recolour wrong. `align.py` runs
  it automatically. `composeKit.mjs` leaves failing outfits out of the player library, prints them as a review queue
  (`AVATAR_INCLUDE_QC_FAIL=1` builds them anyway), and deletes kit folders it did not build.
- Every outfit manifest records `provenance` (license, author, source URL, file, date). Only CC0, owner-supplied or
  license-confirmed sources may be published.

Drop folder for new sources: `src/assets/avatar-src/outfits/`.

### New bases (`tools/avatar/transfer/makebase.py`)

`makebase.py <image> --id <id> --family <family> ...` splits one opaque full-body illustration into a recolourable
sprite family member (skin, eyes, top, bottom, hair, plus a fixed layer for shoes, accessories and an undershirt) and
writes it to `src/avatar/sprites/<id>/`; the editor's Art picker discovers it automatically. Build into
`tools/avatar/staging/` first and review a recolour test before installing. `node tools/avatar/verifyBaseFamilies.mjs`
checks every family registers and renders. First one: `masc_spiky` (family `masc`), from the owner-supplied
polka-dot shirt image. Known limit: a sliver of the arm behind his back sits in the fixed layer and does not recolour.
