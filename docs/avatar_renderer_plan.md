# Procedural avatar renderer: reaching illustrated-sprite quality

Status: started 2026-11-25. The source of truth is the illustrated medic sprite
(`src/assets/avatar-src/medic.jpg`, built into `src/avatar/sprites/medic/` by
`tools/avatar/buildSpriteLayers.mjs`, rendered by `src/avatar/sprite.js`).

## 1. What the sprite looks like (measured on the 479 x 1024 source)

| Aspect | Sprite | Procedural doll (art2) today |
|---|---|---|
| Framing | knee-cut, three-quarter turn, one arm behind back | full body to the soles, mostly frontal |
| Proportion | about 7 heads; shoulders about 1.75 face widths | 6.4 to 7.0 heads, then the head is scaled 1.14x about the chin |
| Eye line | about 0.64 crown to chin | 0.58 |
| Face | narrow V jaw, small mouth, nose almost absent, freckles | similar parts, rounder and heavier |
| Eyes | large almond, heavy dark upper lash line, vertical iris gradient (dark top), one catchlight | similar idea, sized for the enlarged head |
| Hair | hundreds of thin tapered strands; each strand outlined in a darker hair tone; soft gradient body; long glossy highlight streaks; side bangs crossing the glasses | a dozen thick locks, flat three-value cel |
| Linework | 1 to 2 px, coloured (a dark of the local material, never black), thinner on interior folds | ink-mixed colour, globally thinned uniform weight |
| Shading | soft painted gradient plus one cel edge, light from upper left, warm pink skin shadow | three flat values from shifted copies of the shape (reads as stickers) |
| Clothing | seams, stitching, button placket, pocket flaps; folds drawn as lines more than shadows | panel shapes and pockets, few seams |
| Texture | painterly, slight grain, soft edge falloff | crisp vector fills |

Largest gaps, in order: (1) framing and pose, (2) head scale and eye line,
(3) hair construction, (4) shading style, (5) clothing detail, (6) linework.

## 2. Why pure vector shapes cannot close the gap, and the approach taken

The sprite is a painted raster: soft airbrushed gradients, hundreds of
anti-aliased strands, variable-width brush lines and grain. SVG paths with
flat fills cannot express that density at a usable size or speed.

The approach is a **hybrid raster renderer (art3)**:

- **Geometry stays procedural.** `geom.ts` remains the single source of body
  landmarks, so every customization option keeps working.
- **Painting moves to Canvas 2D.** At render time the doll is painted onto a
  canvas, not emitted as flat SVG paths:
  - soft shading: blurred, clipped radial and linear gradients per material
    (an airbrush), plus one hard cel edge;
  - hair: thousands of procedurally generated tapered bezier strands grown
    along each lock's flow field, each with a darker edge, plus glossy
    highlight streaks; the strand count is a style constant;
  - lines: variable-width brush strokes (pressure tapers at the ends), coloured
    from the local material;
  - finish: paper grain and a soft edge falloff.
- **Raster part kit.** Where geometry alone cannot match the art (eyes, mouth,
  freckles, cloth stitching), raster parts are cut from CC0 source sprites,
  mesh-warped onto procedural landmarks and recoloured with the same luminance
  ramp `sprite.js` already uses.
- **Same output contract.** The canvas result is embedded as a PNG inside an
  SVG, so `avatarSvg()` callers (`<img>`, the hub, the editor) do not change.
  SVG art2 stays as the fallback for server/node contexts with no canvas.

## 3. Phases

1. **Comparison tooling first** (`tools/avatar/compare.mjs`): render sprite and
   procedural avatars in headless Chromium at identical size and framing, then
   write side-by-side, 50/50 overlay and difference PNGs. Report:
   - silhouette IoU of alpha masks;
   - landmark error (eyes, chin, shoulders, waist, crotch) against hand-placed
     points on the source;
   - per-material colour error (delta E);
   - SSIM.
   Save a "before" baseline.
2. **Central style spec** (`src/avatar/art2/style.ts`): proportions, line
   weights, ink rule, palette and shading rules, light direction, hair strand
   rules, clothing conventions, all measured from the sprite. Replace the
   scattered constants (cel shift x2.1/1.6, HEAD_K, stroke widths, eye line).
3. **Geometry** (`geom.ts`): sprite proportions, a three-quarter "sprite" pose,
   knee-cut framing option, retire the 1.14x head scale.
4. **Face** (`face.ts`): jaw, eye position and size, lash line, iris gradient.
5. **art3 painter**: Canvas 2D soft shading and brush lines over art2 geometry.
6. **Hair** (`locks.ts` plus art3 strands): strand clusters, coloured edges,
   gloss streaks, a long side-swept style matching the sprite.
7. **Clothing** (`wear0.ts`, `wear2.ts`): seams, stitching, placket, fold lines.
8. **Raster part kit**: eyes and mouth from CC0 sprites, warped and recoloured.
9. **Iterate** on the comparison scores, in the order silhouette, proportion,
   face, hair, clothing, lines, shading, detail.
10. **Regression**: 200 random renders, `verifyLifeHub`, lint, saved avatars.

## 4. Constraints

- Every customization option and saved Appearance stays valid.
- The sprite path (`sprite.js`) is untouched.
- No new runtime dependency (Canvas 2D is built in; `sharp` and Playwright are
  dev tools already installed).
- No claim of visual equivalence without rendered comparisons and scores.

## 5. Known limits

- Only one reference sprite exists (feminine, one pose). Masculine bodies,
  other poses and other hairstyles follow the same rules but cannot be scored
  against art.
- A Canvas painter needs a browser; node-side callers get the SVG fallback.

## 6. Progress log

- 2026-11-25: plan written; comparison tool and baseline (phase 1) started.
- 2026-11-25: phase 1 done. `tools/avatar/compare.mjs [outDir] --label X --pose P` renders both, aligns by chin and
  crotch, writes side/overlay/diff PNGs and metrics. Baseline (`before-three`): IoU 0.635, landmark error 45.5 px,
  delta E 17.5, SSIM 0.618. `tools/avatar/smoke.mjs` renders 1000 random avatars across all poses (0 bad).
- 2026-11-25: phase 2 started. `art2/style.ts` now owns head scale (1.14 -> 1.1), eye/nose/mouth lines, feminine
  shoulder width, wrist height, line thinning and cel shift; geom/face/render read it.
- 2026-11-25: neck is drawn unscaled under the enlarged head with no outline on its bottom edge (it read as a pasted
  box). Hair locks gain strand detail (dark strand lines, gloss streaks; STYLE.hair) and a lighter palette;
  layeredlongwisp bangs are thinner and more numerous. Scores barely moved (IoU 0.62-0.63, SSIM 0.60-0.62): the
  scores are dominated by pose and silhouette, not detail.
- Design note: strands are SVG paths, not Canvas. Thin tapered SVG strands plus SVG filters (turbulence displacement,
  blur) give the raster density without losing node-side rendering or the `avatarSvg()` contract. Canvas stays an
  option only if SVG cost becomes a problem.
- Next, in order: (a) a sprite-matching three-quarter pose with one arm behind the back and knee-cut framing, since the
  silhouette score is mostly pose; (b) lock shape: pointed roots and thin tips instead of rounded petals; (c) face
  width and jaw outline, glasses lens spacing; (d) soft gradient shading pass replacing the three flat values;
  (e) clothing seams and stitching; (f) raster part kit for eyes.
- Known issue found by the tool: the sprite path recolours the medic's pants navy when the outfit's lower garment
  matches the art's own grey; check `bound()` in sprite.js.
- 2026-11-25 (later): **direction change, following what visual novels do.** Ren'Py layered images, Live2D and
  paper-doll kits all compose a character from artist-drawn parts and variants rather than generating the art. Seven
  more CC0 references from the owner (same body and uniform, different hair) became **sprite variants** of one family:
  half-up bun, high ponytail, side braid, twin buns, twin braids, twin tails, messy bun, and messy bun without glasses.
  - `tools/avatar/buildMedicVariants.mjs` writes each variant's config from `medic.config.json`, re-validates every seed
    against simple colour rules and auto-finds hair and skin seeds, then runs the builder.
  - Builder: material bands (`cfg.bands`, shirt above the belt, pants below), enclosed background pockets removed
    (`bgPocketMin`), floating sparkle specks removed, family metadata in the manifest, lossy WebP layers (5.45 MB PNG ->
    0.98 MB; `cfg.lossless` keeps PNG). The bodies line up only to a few px, so whole variants are used, not hair
    parts pasted onto one body (that would show seams).
  - `sprite.js`: `SPRITE_FAMILIES`, `resolveSprite(a)` (family + `a.spriteHair` + glasses picks the member),
    `spriteStyles()`; colours bind by the garment registry's slot (fixes `uniformshort` recolouring the pants).
  - Editor: the Art menu lists families; an "Illustrated hairstyle" menu appears for the sprite; glasses choose the
    with/without-glasses art where both exist.
  - `tools/avatar/sheet.mjs` renders every variant as drawn and recoloured.
  - Checks: smoke 1000/0 bad, `verifyLifeHub` 15/15, `verifyLifePaths` 10/10, lint clean, build passes.
  - Remaining: a 2 px sparkle speck at the right edge of the messy-bun variants; only the messy bun has a no-glasses
    version (other styles always show glasses); the procedural doll (art2) is still the "Custom" path and has not
    reached sprite quality. More variants from the same artist workflow (masculine EMT, expressions, other skin
    references) are the highest-leverage next step, and each is one config plus one image.
- 2026-11-25 (later): procedural raster engine built (see docs/avatar_engine_architecture.md section 8): canonical
  rig with 36 continuous parameters, mesh primitives, face, hair, garment and material systems, single-draw three.js
  renderer, avatarSrc adapter, editor beta option with sliders, comparison, benchmark and adapter tools. Metrics are on
  par with the classic doll (pose-dominated); warm render about 41 ms.
- 2026-11-25 (later): **direction set by the owner:** render offline on their machine, publish results; "fast" means
  minutes. Built the offline pipeline (see src/assets/avatar-src/README.md, "Offline pipeline"):
  - two outfits added (sundress, crop top + cargos);
  - parts kit composer: 7 hairstyles x 3 outfits x glasses = 42 members in about 9 s, lazily loaded in game;
  - baker: about 75 ms per finished image with an index for the site;
  - outfit dimension in the sprite resolver and editor;
  - builder improvements: material bands, no-ink zones for dark garments, row-matched background pockets, eye band.
  - Checks: kit loading 5/5, engine adapter 4/4, hub 15/15, life paths 10/10, smoke 0 bad, lint clean, build passes.
