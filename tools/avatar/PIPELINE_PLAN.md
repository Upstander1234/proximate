# Outfit pipeline: robustness plan

Goal: every generated outfit and hairstyle is correct, correctly named, and on-style, with QC catching anything that is not.

## Root-cause fixes (do first)
1. **Keep the generator's raw image** next to the layers, and add a QC check comparing the composited layers against it (catches stale line art, missing pieces, swapped garments).
2. **Pick the best candidate by QC score + fidelity**, not CLIP prompt similarity alone.
3. **Fix the matting step** that tears sleeve/pant outlines (47 outfits fail `edgeJag`; the raw images are clean).

## Generation
4. 6 candidates instead of 4 for hard materials (lace, sheer, mesh, fur, dense curls).
5. Prompts ask for opaque fabric and clean outlines; avoid sheer/off-shoulder references where possible.
6. Variants only from parents that pass QC (done, `runqueue.sh`).

## LoRA (style training)
7. Train a LoRA on FLUX.2 klein. Training set:
   - **Core: the original Gemini art the whole project is based on**, `src/assets/avatar-src/` (9 base characters + 79 outfits/hairstyles, 88 images). This is the target style itself, made by the user.
   - **Optional top-up: the best-scoring generated outfits** (QC pass, lowest edgeJag, best label-check rank), only if the core set lacks a fabric type; user approves. Keep them a minority so the LoRA learns the original style, not our outputs' drift.
   - Aim: better handling of sheer/lace/mesh and other non-opaque fabric, where generation fails most today; include good examples of those, not only solid fabric.
   - Caption each image by what it shows (garment, fabric, hair) so the LoRA learns the style without memorising one outfit.
   - Train locally at low priority (`nice`/`taskpolicy`, Mac runs hot).
   - Test: regenerate 20 outfits that failed QC (weighted to sheer/lace) with and without the LoRA; compare pass rate, edgeJag ratio, and look.
   - Caveat: matting can still tear sheer fabric after the model draws it well, so fix 3 is still needed.
   - Never train on images that failed QC; their defects would be learned.

## Naming
8. Name from the generated picture: CLIP picks the best description; low-confidence names go to a review list (`labelcheck.py` / `LABELCHECK.md` is the first step).

## QC hardening
9. Regression test per QC check, built from the user's screenshots (afro holes, date collar lines, jagged edges, wrong vest).
10. Eyeball the 46 edgeJag failures for false alarms (fuzzy knits).
11. Rebuild the 116 failing outfits, parents first.

## References
- CC0 / public domain from the actual creator only. images.cv rejected (scraped sources).
- To add: Met Museum Open Access, Smithsonian Open Access, Rijksmuseum (vintage and formal wear). Verify each before download.
- The user's own outfit photos are the cleanest references (front-facing, full body, plain background).

## Waiting on the user
- Gemini images from the earlier list.
- Approve LoRA training set.
- Go-ahead to commit (gitignore heavy avatar folders first).
