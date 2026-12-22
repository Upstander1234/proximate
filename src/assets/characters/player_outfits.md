# Asset spec: the player's outfits in their own files

- **Output:** `public/models/player_<body>_outfit_<id>.glb` for body `f` and `m`, one file per outfit,
  built by `tools/blender/outfit_files.py` (Blender 5.x, headless) from `tools/blender/outfits_more.json`
  and the textures `tools/blender/outfit_textures.py` paints from the same file. The player models
  (`public/models/player_f.glb`, `player_m.glb`) gain a cover mask, `hide2`, in the same run.
- **Why separate files:** the player model is near Cloudflare's 25 MiB limit for one file, and its first
  cover mask holds one bit per outfit in one float (24 at most, 11 used). An outfit file is 1.5 to 2.5 MB
  and loads only when worn (`src/sim3d/people/playerOutfit.js`).
- **Geometry:** cut from the player's own skin by `garments.py`'s code (the same cut, ease, drape and
  fold fixes as the 11 built-in outfits), skinned to the player's rig (17 bones, matched by name at load),
  with the body's 5 shape keys (build, waist, hips, chest, shoulders). Original geometry; no third-party mesh.
- **Fit (2026-12-22, after the owner's review):** full-length pant legs come down over the sock to the shoe
  (polish.py's own leg pass, as the built-in outfits have); sleeves sit within 8 mm plus a third of the rest of
  the ease at the shoulder and upper arm, so jackets and long sleeves no longer read as padded; the front
  drape leaves the arm alone, so no flap of cloth hangs across the armpit.
- **Textures:** painted in code (fabric, seams, pockets, prints, bands, lapels and the like), one 1024 px
  JPEG per garment. No brand names or logos.
- **Cover mask:** glTF `TEXCOORD_2` on the body and the base layer (Babylon `uv3`). Outfit j of
  `outfits_more.json` is bit j of u (j < 24) or bit j - 24 of v; 48 outfits at most.
- **References:** each outfit was modeled to match its reference image (CC0 or public domain, drawn
  character illustrations in `tools/avatar/refs/cc0/offpose`) and its 2D wardrobe drawing
  (`public/avatars/wardrobe`), which sets its colors. Rules as in `docs/art-brief/AVATAR.md`.
- **License:** project-owned.

## The 44 outfits here

aodaipink, baggyshirt, bardot, bikini, blazer, blazerdress, blazerskirt, cheongsam, cheongsampink, croptee,
deepvtee, denimmini, denimpinafore, denimskirt, denimskirt2, dungarees, emsclassb, fitsweater, flaredskirt,
floralwrapq, frillydress, gothlolita, gothstreet, greenwrap, halterdress, lifeguard, lifeguardjacket,
loosetee, pajamas, pajamasbraid, pleatskirt, scrubs, scrubsprint, shouldertop, sleevelessturtle,
sportyshorts, tattoodenim, teeshorts, tornshorts, turnoutq, volleyball, workout, wrapskirt, yukata.
pajamasbraid and tattoodenim are the same clothes as pajamas and denimskirt (their 2D drawings differ in
hair and tattoos); the character screen lists each once.

## Still to model (2D drawing only, no reference image here)

aodaibrocade, aodaifloral, chefedit, date, doctor, doctorq, elegant, emscrop, flight, flightsuit,
gothicdress, hangout, hivis, jogging, leather, nurse, parka, parkaq, patrolq, pencilskirt, police_long,
raincoat, raincoatq, rave, scrubshijab, sportsset, sportyskirt, teedress, wildland, workshirt.
These need reference images first (the Mac's task). Until then a save wearing one shows the character's
own 3D outfit.

## Not in this pass

Frills, ruffles and tiers are painted, not modeled; skirts are a stiff flare; sheer fabric is opaque;
accessories (bags, belts with buckles, whistles, stethoscopes) are left out.
