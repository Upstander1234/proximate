# Gemini brief: the perfect base (2026-12-02)

Why this exists: the current blank base (`public/avatars/base/`) fails the base gate (`tools/avatar/gate/base_gate.py check`:
blotch 12288 against a limit of 6000; a ghost bra band, pink residue, patchy shading). It was built by FLUX image-to-image plus
pixel cleanup, so every defect in it is a defect under every garment. A clean base from Gemini, in the same pose, replaces it.
Claude could not drive Gemini this session (the Chrome tools were not connected), so this is the hand-off. If the Chrome
extension is connected in a later session, Claude can run these steps itself.

## Input
Upload `docs/art-brief/gemini/base_input_underwear.png` (the original bra-and-briefs figure, 479x1024, the pose every garment
was drawn for). It is the project's own art, so it is allowed as a Gemini input.

## Prompt A (the base with underwear, always acceptable)
> Redraw this exact figure in the exact same pose, same proportions, same framing and same size, as a clean, flawless anime
> character illustration. Make her completely bald, with a smooth rounded scalp and no hair strands, no hair shadow. Keep the
> face, expression, green eyes, eyebrows and mouth. Keep the plain beige sports bra and plain beige briefs exactly as they are,
> simple and seamless. Skin must be smooth, evenly lit and soft shaded, with no blotches, no speckles, no stray lines, no
> pink patches, and a clean smooth outline all around. Plain flat light grey background (#ebebf0). Output size 479x1024, or
> any size with the same aspect ratio, full figure, nothing cropped.

## Prompt B (the bare base, as a mannequin-style figure)
Same as A but replace the bra and briefs sentence with:
> She wears nothing, rendered as a smooth neutral mannequin-style body: no nipple, no navel detail beyond a soft dimple, no
> anatomical detail, like a posable art-doll.
If Gemini declines B, use A: the garment layers can be drawn over a base that already wears plain underwear, and the
underwear item stays a separate wardrobe item as today.

## Rules for picking the result
- Same pose as the input to the pixel: do not accept a result whose arms, hips, or head tilt moved.
- Generate 4 to 8 candidates, run each through the ingest check below, take the best.
- Provenance: record "Gemini, user's own prompt, source image project art" in `src/credits.js` when one is adopted.

## Check a candidate (no files in public/ are touched)
```
tools/avatar/.venv/bin/python tools/avatar/gate/ingest_base.py CANDIDATE.png /path/to/out_dir
```
It cuts the figure from the background, registers it to the canonical frame below the neck, and prints the overlap with the
canonical silhouette. Gate: overlap >= 0.97 (the exact-transform test of the registration itself scores 0.9705 against its
0.976 ceiling). Then split face from skin with `tools/avatar/base/splitBaseFace.py`, drop it into `public/avatars/base/`, and
run `tools/avatar/gate/base_gate.py check`. Only when that passes: `base_gate.py lock`. After the lock, `verify` runs in the
test suite and any change to the base files fails until it is deliberately re-locked.
