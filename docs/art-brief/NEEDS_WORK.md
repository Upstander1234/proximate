# What still needs work (art and look), 2026-12-01

Measured from the files in the repo, not from memory. "Placeholder" means a flat color card, not real art.
The section letters point to the matching prompts in `ART_BRIEF.md`.

## Backdrops

**Missing entirely (places you can go have no painting):**
- New places the day-to-day systems will need: laundromat, grocery store, tailor, bus stop, bathroom (shower),
  bedroom at night. (B)

**Still placeholders, local generation queued (can be replaced with Gemini versions, which are likely better):**
- station locker room. (B) (Wired 2026-12-01: dorm room, campus quad day and night, station office, break room,
  training room, campus map, thrift, mall; picks from the local and Qwen candidates, check: `src/scripts/verifyArtWiring.mjs`.)
- Wired 2026-12-01 (`src/phaseBackdrops.js`, title in `App.jsx`): title screen (station at dusk), driving to a call
  (windshield at night), arriving at a call (street, daytime only for now), hospital handoff (ambulance bay).
  Still unused: ambulance patient compartment (the transport screen draws its own UI over the whole page). (B)

**Done (15 paintings):** apartment, arena, community college, Crosswind base, diner, dispatch, EMS station,
hospital, lecture hall, library, park, PATROL station, rec center, town map, volunteer rescue.

**Weather and time-of-day overlays (7):** dawn, dusk, fog, night, rain, smoke, snow are all placeholders with no
transparency. Better made in code as gradient and particle layers than as images.

**Backdrop review, 2026-12-01 (every painting at full size):**
- Fixed: training room (dismembered manikins) and hospital bay (two fused ambulances) and arrived street (ambulance
  parked on the lawn into the porch) and volunteer rescue (a malformed ambulance and a blank sign; the title and menu backdrop) swapped for clean candidates; EMS station garage (a room inside an ambulance),
  PATROL station (garbled roster and
  labels) corrected with hand-drawn patches baked into the files (`src/campaign/scenePatches.js`, unpatched sources in
  `tools/avatar/scenes/raw/`, rerun `node tools/avatar/bakePatches.mjs`).
- 2026-12-02: community college classroom regenerated (tidy rows), library plaque patched (baked), title station dusk
  swapped, coffee/grocery/bar/dealership/bikeshop painted. Still imperfect: break room (odd chair legs), windshield (doubled wheel rim),
  diner at night (garbled neon signs).
- Story-event backdrops: 44 are named by events, 5 exist (bus stop, diner at night, apartment at night, ambulance
  interior, campus quad at night). The other 39 show the location's painting, darkened. (B)

## Characters

- All 17 named characters have a cut-out portrait wired in `storyEvents.js` CAST (2026-12-01). Bea and Priya are
  softer and more 3D than the rest and should be redone in flat cel shading. (A)
- Expressions (happy, sad, angry, surprised, thinking): Dana has all 5, Priya 3 (cut out, not wired; story lines
  carry no mood yet). The other 15 have none. (A)
- Character poses (10, e.g. demonstrating CPR, holding naloxone): all placeholders.
- Jason (4 images): all placeholders.
- **Generic role portraits (the campaign's partners, supervisors, radio voices): none usable.** Measured 2026-12-01
  with `tools/avatar/scanPlaceholders.py`: 146 of the 164 are still placeholder cards (the old note of 14 was wrong),
  and the other 18 are off-style (robots in diving helmets for police, sheriff and a campus EMR, a fantasy barbarian
  supervisor, photo-real and chibi heads at mixed scales). The game now hides all of them (`assets.js` `realArt`), so
  those scenes show no sprite. Needs one consistent set in the cast's style. (A)

## Hairstyles

- **Masculine body: 1 hairstyle** (spiky). The feminine body has about 60. (C, 20 requests)
- **Feminine styles where no attempt came out right (17):** afro, box braids, cornrows with low bun, locs (half
  up), low bun, low side ponytail, messy ponytail, side braid, undercut pixie, short wolf cut, medium wolf perm,
  Korean hush cut, medium bob with two-way bangs, milk-tea blonde bob, greige medium, burgundy layers, rounded
  short with highlights. (D)
- Visible jagged edges along the hair outline on some sprites (seen in the life hub at the shoulders). This is a
  cleanup problem in the pipeline, not a prompt problem; Claude will fix it in the edge-cleanup step.

## Clothing

- **Masculine body has no clothes at all** beyond its one outfit; the shop and dresser say "still being drawn".
  (F, starting with the tee-and-jeans starter outfit)
- 17 feminine outfit length variants (long or short versions of skirts and dresses) need a reference image; the
  local model cannot lengthen clothes. (E)
- 39 outfits flagged in review: mostly long-sleeve variants with mismatched undershirt sleeve colors (14), plus
  mislabeled pieces, hair changes and near-duplicates. Pipeline fixes, no new art needed.
- Label check: a handful of outfits whose picture does not match their name (for example fire turnout gear that
  looks like a hoodie). Pipeline fixes.

## Other

- **Placeholder cards are hidden in game** (2026-12-01): `src/assets/placeholderArt.json` lists every file still holding
  its card (306 of 430). Rerun `tools/avatar/.venv/bin/python tools/avatar/scanPlaceholders.py` after adding art so it
  shows. Still cards: all achievements badges (a trophy icon stands in), all vehicles, all emergency and event cards,
  all poses and expressions, Jason (4), the classic doll's eye layers and nonbinary bodies.

- Emergency scene cards (8 of 9), story event cards (all 11), vehicles (12 of 19), achievements (6 of 14): all
  placeholders. (G, lower priority)
- UI art (16 pieces: buttons, dialogue box, frames) and 8 icons: placeholders, but the game draws its UI in code,
  so these are low priority and should stay in code.

## Avatar audit, 2026-12-02 (kit and wardrobe, every look viewed)

Fixed with tools and `tools/avatar/test_kit_clean.py`: `polishKit.py` (glasses layers carried body-outline junk to the knees; floating ink over cloth; cyan streak in blazer and polka dress), `consensusRepair.py` (ghost arm and black blobs from per-hairstyle compositing, by voting across hairstyles), `eraseArmGap.py` (fake star-shaped fill between arm and torso), one zero-byte layer restored.

Still broken (kit outfits, source art is torn; needs regeneration): date, elegant, flight, hangout; milder: police_long, flannel hem, jogging holes.
Still broken (wardrobe path, `public/avatars/wardrobe`): pajamas and pajamasbraid sleeves sit in the skin layer so they tint as skin; pale patches and a black bar at the midriff under cropped tops; torn or patchy: date, doc, elegant, jogging, lifeguard, patrolq, police_long, rave, scrubs, scrubsprint.
Cause: garments were extracted from art drawn in different poses. Direction: regenerate each garment on the single base pose (edit the underwear base with FLUX, mask to the body).
Flaky: `verifyAvatarLayers.mjs` near-black-beside-face check varies 8 to 44 between runs on random avatars; not caused by one layer in isolation.

### Wardrobe fixes, 2026-12-02 (second pass)
Old-system outfits hidden (`quarantine.json`, `applyQuarantine.mjs`): date, elegant, flight, hangout, jogging, pajamas, pajamasbraid, police_long. FLUX versions `vh_*` of date, elegant, flight, hangout, pajamas and police_long already exist in `derived/` and still need split + export; jogging and pajamasbraid are queued.
Rebuilt the base body (`rebuildUnderwearBase.py`): the old base was patchy on every skin tone (whole torso in the beige garment layer). Now the bra and briefs are the only garment layer.
Restored lost garment pixels from `derived/` (`restoreFromDerived.py`): scrubs, scrubsprint (shirt was in the trousers layer), EMS polos, patrolq, nurse. Band-mask taper (`makeBandMasks.py`) removes the black hip rectangle. Test: `tools/avatar/test_wardrobe_clean.py`.
Still open: doctor torso patches; a bare patch on the left thigh with rave and denim-skirt tops (not traced to a layer); jagged edge at the jeans' right hip; lifeguard right-hip sliver and lighter right arm; bikini and sportsset bases still use the old patchy layers; arms and leg slivers for skirt outfits.

### Blank base rebuild, 2026-12-02 (in progress, not wired into the game)
New blank base (bald, bare, original pose): `public/avatars/base/base.webp`, built by tools in `tools/avatar/base/` and `transfer/blankbase*.py` (FLUX.2 klein, image-to-image and inpaint) plus pixel passes (`makeBaseAlpha.py`, `refineBaseEdge.py`, `cleanBlotches.py`). Body below the neck matches the original silhouette (IoU 0.996 against the pixel-built body); the head is FLUX's, rotated so the eyes sit on the original eye positions.
Known: the earlier 0.87 "overlap" compared against a silhouette that included the hair. Faint pink band under the chest; a few grey flecks beside the left forearm; muddy shading by the right hand. Garments drawn with their own arm pose (tee with hand on hip) still disagree with the base arms; the layering system (arms, body masks) is the next step.

### Blank base wired in, 2026-12-02 (layering system)
`src/avatar/sprite.js`: with `public/avatars/base/` present the wardrobe path draws base -> face (never recoloured) -> tattoos -> accessories -> clothing -> hair (wrist pieces stay after the clothing, since the arms they sit on belong to the garment). Kit eyes are skipped, kit ink is limited to strokes beside the hair, a top's/outer's/dress's leg slivers are cut away (the base has the legs). `a.oldBase = true` draws the old way. Tests: `tools/browser/verifyBaseLayering.mjs`, `tools/avatar/test_wardrobe_clean.py`.
Also: kit hair layers had small enclosed holes (`fillHairHoles.py`, 416 layers) that showed as orange flecks over the new head; starter jeans fitted to the base (`fitBottomToBase.py`).
Open: eye colour is baked into the base face (the colour picker no longer changes it); every bottom other than the starter jeans still needs `fitBottomToBase.py` and a look; Linh-set outfits remain hidden; the doc/lea/h/ho/p/pa/rain/bl variants and torn items (see sheets) need a per-garment review; accessories drawn under clothing includes belts and bags (confirm that is wanted); faint pink band under the chest of the base.
