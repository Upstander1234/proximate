# Proximate art brief (for Gemini or any AI image tool)

Proximate is a life-sim and EMS training game. Its art is a soft anime illustration style: clean line art, soft cel
shading, warm natural light, grounded modern American small-town settings. This file lists every image the game
still needs, with a ready-to-paste prompt for each.

## How to use this file

1. Start a new chat in Gemini (or another image tool). Attach the reference images for the section you are
   working on (listed at the top of each section; they are in `refs/` next to this file).
2. Paste the section's STYLE BLOCK once, then paste one request at a time. One image per request works best.
3. Save each result into `incoming/` using the exact file name given (PNG or JPG). Claude picks them up from there,
   cleans backgrounds, checks them and wires them into the game.
4. If a result drifts from the reference style, say: "Match the attached reference images more closely: same line
   weight, same soft cel shading, same proportions." Regenerate rather than accepting a mismatch.

## Rules for every image

- Original characters and places only. No real people, no existing game, anime or brand characters, no logos,
  no readable brand names. Signs may show generic words ("PHARMACY", "THRIFT") only where a request says so.
- All characters are adults (18+). Nothing sexual or suggestive. Normal, everyday clothing.
- No text, watermarks, captions or borders in the image.
- Keep the look consistent with the attached references: soft anime style, not photoreal, not chibi, not 3D.

---

## Section A: Characters (the named cast)

Attach: `refs/01_character_style_uniform.jpg`, `refs/02_character_style_casual.jpg`,
`refs/03_character_style_masculine.jpg`.

STYLE BLOCK (paste first):

> Anime illustration in exactly the style of the attached reference images: clean line art, soft cel shading,
> realistic adult proportions. One adult character standing facing the viewer, full body from head to feet with
> shoes fully visible, relaxed natural pose, arms at the sides or one hand on the hip, plain light gray background,
> even studio lighting, no shadow on the floor, no text. Same camera distance and framing as the references.

Then one request per character (file name, then what to paste):

| file | paste this |
|---|---|
| `cast_dana.png` | Dana Reyes, a woman in her late 30s, Latina, paramedic and CPR instructor. Short dark brown hair tucked behind her ears, a confident no-nonsense expression. Navy EMS uniform shirt with a generic star-of-life patch, navy cargo pants, black boots, a watch, a stethoscope around her neck. |
| `cast_priya.png` | Priya Anand, a woman around 20, South Asian, university student who volunteers as a bike EMR. Long black hair in a high ponytail, warm friendly smile. Bright red cycling jacket over a white tee, black athletic leggings, bike gloves clipped to her belt, sneakers. |
| `cast_marcus.png` | Marcus Webb, a man around 21, Black, university student who volunteers as a bike EMR. Short twists, easygoing grin, athletic build. Red cycling jacket over a gray tee, black athletic shorts over leggings, sneakers, a small med bag on a shoulder strap. |
| `cast_yolanda.png` | Yolanda Briggs, a woman in her 50s, Black, EMS instructor. Short natural gray-streaked hair, reading glasses pushed up on her head, patient but strict expression. Navy polo with a generic training academy patch, khaki pants, comfortable black shoes, a clipboard in one hand. |
| `cast_harper.png` | Harper Nakamura, a woman around 22, Japanese American, EMS classmate. Shoulder-length straight black hair with blunt bangs, slightly nervous smile. Oversized cream hoodie, dark jeans, white sneakers, a backpack on one shoulder. |
| `cast_renee.png` | Renee Fischer, a woman in her 40s, white, captain at a county EMS station. Blonde hair in a tight low bun, serious composed expression. White uniform shirt with captain bars and a generic county EMS patch, navy pants, black boots, a radio on her belt. |
| `cast_nathan.png` | Nathan Cole, a man in his 40s, white, supervisor at a private ambulance company. Short graying brown hair, neat beard, tired but kind eyes. Light blue company polo, dark navy pants, black work boots, a phone in one hand. |
| `cast_leo.png` | Leo Bautista, a man in his mid 20s, Filipino American, EMT. Short black undercut hair, relaxed smile. Light blue EMT polo with a generic company patch, navy cargo pants, black boots, nitrile gloves tucked in a back pocket. |
| `cast_jenna.png` | Jenna Whitfield, a woman in her 30s, white, event medical coordinator. Wavy auburn hair in a half-up style, upbeat organized look. Bright yellow event staff vest over a black long-sleeve shirt, black pants, sneakers, a lanyard badge and a radio. |
| `cast_sal.png` | Sal Moreno, a man in his 60s, Mexican American, cook at a small diner. Bald with a gray mustache, friendly crinkled eyes, sturdy build. White short-sleeve cook shirt, a stained white apron, dark pants, black kitchen clogs, a dish towel over one shoulder. |
| `cast_bea.png` | Beatrice "Bea" Okafor, a woman in her late 60s, Nigerian American, retired ICU nurse and the player's neighbor. Short gray natural hair, warm knowing smile. Colorful patterned cardigan over a plain blouse, comfortable slacks, house slippers, holding a mug of tea. |
| `cast_theo.png` | Theo Lin, a man around 22, Chinese American, nursing student. Neat short black hair, round glasses, shy smile. Navy nursing-student scrubs with a long-sleeve gray shirt underneath, white sneakers, a lanyard ID. |
| `cast_gus.png` | Gus Halvorsen, a man in his 60s, white, chief of a small-town volunteer rescue squad. Short white hair, big gray beard, broad build, gruff but kind. Dark green work jacket with a generic "RESCUE" patch, jeans, heavy work boots. |
| `cast_maya.png` | Maya Ortiz, a woman in her late 20s, Puerto Rican, 911 dispatcher. Long curly dark hair in a loose ponytail, headset around her neck, sharp alert expression. Black zip-up fleece over a navy polo, dark jeans, comfortable sneakers. |
| `cast_kit.png` | Kit Ramsey, a woman in her 40s, white, emergency department charge nurse. Short choppy red hair, freckles, brisk expression. Ceil blue hospital scrubs, a long-sleeve white undershirt, a badge reel, clogs, a stethoscope. |
| `cast_ames.png` | Dr. Ames, a man in his 50s, Korean American, emergency physician. Short neat black hair graying at the temples, calm tired eyes. Dark blue scrubs under an open white coat, clogs, a pen in the coat pocket. |
| `cast_rook.png` | Rook, a large friendly black Labrador mix, the rescue station's dog, sitting and facing the viewer with his tongue out, wearing a red collar. Same art style, plain light gray background, full body. |

After a character looks right, ask for expressions of the SAME character in the same pose and framing, one image
each: `cast_<name>_happy.png`, `cast_<name>_sad.png`, `cast_<name>_angry.png`, `cast_<name>_surprised.png`,
`cast_<name>_thinking.png`. Paste: "Same character, same outfit, pose and framing as the previous image, but with a
<happy / sad / angry / surprised / thinking> expression."

---

## Section B: Backdrops (places in town)

Attach: `refs/04_backdrop_style_interior.jpg`, `refs/05_backdrop_style_station.jpg`,
`refs/06_backdrop_style_outdoor.jpg`, `refs/07_backdrop_style_home.jpg`.

STYLE BLOCK (paste first):

> Anime background art in exactly the style of the attached reference images: painted, soft light, clean
> perspective, warm and lived-in, eye-level camera, wide 16:9 landscape (1920 x 1080). No people, no characters, no
> text, no logos, no readable signs. Leave the lower third fairly simple, because dialogue boxes sit there.

| file | paste this |
|---|---|
| `bg_thrift.jpg` | The inside of a small secondhand clothing store: crowded racks of mixed used clothes, a shelf of folded jeans, a bin of scarves, a full-length mirror, a worn wooden counter with an old register, a hand-written "THRIFT" sign is allowed, afternoon light through the front window. |
| `bg_mall.jpg` | The inside of a modest suburban shopping mall: a clothing store entrance with mannequins in casual outfits, a bench and potted plants in the walkway, skylights, polished floor, generic store fronts with no readable names. |
| `bg_laundromat.jpg` | A small neighborhood laundromat: rows of front-loading washers and stacked dryers, a folding table, plastic chairs, a vending machine, fluorescent light, evening outside the window. |
| `bg_grocery.jpg` | A small grocery store aisle: shelves of cereal boxes and canned goods with blank labels, a shopping basket on the floor, bright clean light. |
| `bg_tailor.jpg` | A tiny tailor and alterations shop: a sewing machine on a wooden table, spools of thread on the wall, a dress form with a half-pinned jacket, a counter with a tape measure, warm lamp light. |
| `bg_bus_stop.jpg` | A covered city bus stop on a small-town main street, a bench, a route map panel with no readable text, trees and brick storefronts behind, late afternoon. |
| `bg_bathroom.jpg` | A small apartment bathroom: a shower with a plain curtain, a sink with a mirror, a towel on a hook, a few toiletries, soft morning light. |
| `bg_bedroom_night.jpg` | The same style of small apartment bedroom as the attached home reference, at night: a bed with rumpled sheets, a phone charging on the nightstand, a desk lamp on low, blue moonlight through blinds. |
| `bg_dorm_room.jpg` | A shared university dorm room: two twin beds, two desks, posters with no readable text, a mini fridge, string lights, a window onto a campus lawn. |
| `bg_campus_quad_day.jpg` | A university campus quad in daytime: brick buildings, a lawn with crisscrossing paths, trees, benches, a clock tower in the distance. |
| `bg_campus_quad_night.jpg` | The same campus quad at night: lamp posts lighting the paths, lit windows, a few stars. |
| `bg_station_office.jpg` | A small EMS station office: a desk with two monitors, a whiteboard with a shift schedule grid (no readable text), filing cabinets, a coffee maker, a window into the ambulance bay. |
| `bg_station_breakroom.jpg` | An EMS station break room: a worn couch, a kitchen counter with a microwave and coffee pot, a round table with mismatched chairs, a TV on the wall, lockers by the door. |
| `bg_station_training.jpg` | An EMS training room: CPR manikins on mats, an AED trainer, a projector screen, folding tables with chairs, shelves of equipment bags. |
| `bg_station_locker_room.jpg` | An EMS station locker room: metal lockers, a wooden bench, a uniform hanging on a hook, boots under the bench. |
| `bg_title_station_dusk.jpg` | The outside of a small-town EMS station at dusk: two open bay doors with ambulances inside glowing with warm light, a flagpole, purple and orange sky. Wide, calm, inviting. |
| `bg_response_windshield_night.jpg` | The view through an ambulance windshield at night on a wet city street: red light reflections, the dashboard and a mounted radio in the foreground, blurred traffic lights ahead. |
| `bg_arrived_street.jpg` | A quiet residential street at night where an ambulance has just pulled up: a house with the porch light on, a driveway, red light washing across the houses. |
| `bg_ambulance_compartment.jpg` | The patient compartment of a modern ambulance: the stretcher, a cardiac monitor on the wall, cabinets with clear doors, an oxygen outlet, a bench seat, bright clean light. |
| `bg_hospital_bay.jpg` | A hospital ambulance bay entrance at night: sliding doors under a covered drop-off, an ambulance parked with its back doors open, bright overhead lights. |
| `bg_campus_map.jpg` | A top-down illustrated map of a small university campus in the same painted style: buildings, lawns, paths, a parking lot, a small police and EMS station. No labels or text at all (the game draws its own). |

---

## Section C: Masculine hairstyles (biggest gap)

The masculine body has only ONE hairstyle; the feminine body has about 60. Each hairstyle is made from one
reference image of the same character.

Attach: `refs/03_character_style_masculine.jpg` only.

STYLE BLOCK (paste first):

> Same character as the attached image: same face, same body, same pose, same polka-dot shirt, white tee, dark
> cargo pants and shoes, same framing and plain light gray background, same art style. Change ONLY the hairstyle
> as described. Brown hair unless stated.

Requests (file name, then hairstyle): `masc_hair_buzz.png` buzz cut; `masc_hair_crew.png` short crew cut;
`masc_hair_sidepart.png` short side part; `masc_hair_quiff.png` textured quiff; `masc_hair_undercut.png` undercut
with longer top swept back; `masc_hair_curtains.png` middle-part curtain bangs; `masc_hair_messy.png` messy
medium-length layers; `masc_hair_manbun.png` long hair tied in a man bun; `masc_hair_long.png` straight
shoulder-length hair; `masc_hair_wolf.png` wolf cut; `masc_hair_curly.png` short curly top with faded sides;
`masc_hair_afro.png` medium afro, black hair; `masc_hair_twists.png` short twists, black hair;
`masc_hair_locs.png` shoulder-length locs, black hair; `masc_hair_cornrows.png` straight-back cornrows, black hair;
`masc_hair_waves.png` short 360 waves, black hair; `masc_hair_mohawk.png` short faux-hawk;
`masc_hair_bald.png` shaved bald head; `masc_hair_ponytail.png` long hair in a low ponytail;
`masc_hair_glasses.png` short side part plus round glasses.

## Section D: Feminine hairstyles to redo

These were attempted by the local model and none of the tries came out right (textured hair is the hardest).

Attach: `refs/02_character_style_casual.jpg` only.

STYLE BLOCK (paste first):

> Same character as the attached image: same face, same body, same pose, same white tee, jeans and sneakers, same
> framing and plain light gray background, same art style. Change ONLY the hairstyle as described.

Requests: `fem_hair_afro.png` full rounded afro, dark brown hair; `fem_hair_boxbraids.png` long box braids, black;
`fem_hair_cornrows.png` cornrows into a low bun, black; `fem_hair_locs.png` half-up locs, black;
`fem_hair_lowbun.png` neat low bun at the nape; `fem_hair_lowsidepony.png` low side ponytail over one shoulder;
`fem_hair_messypony.png` messy high ponytail with loose strands; `fem_hair_sidebraid.png` loose side braid over one
shoulder; `fem_hair_undercutpixie.png` pixie cut with a shaved side; `fem_hair_wolfshort.png` short wolf cut;
`fem_hair_wolfmedium.png` medium wolf perm; `fem_hair_hush.png` Korean-style hush cut, layered medium;
`fem_hair_twowaybob.png` medium bob with two-way curtain bangs; `fem_hair_milkteabob.png` short bob, milk-tea blonde;
`fem_hair_greige.png` medium layered hair, greige color; `fem_hair_burgundylayers.png` burgundy layered hair with
see-through bangs; `fem_hair_highlights.png` rounded short cut with blonde highlights.

---

## Section E: Clothing lengths (outfit variants the local model cannot make)

Attach: `refs/02_character_style_casual.jpg` only.

STYLE BLOCK (paste first):

> Anime illustration, one young woman standing facing the viewer, full body from head to feet with the feet and
> shoes fully visible, arms relaxed at her sides, plain light gray background, soft cel shading. Same character,
> face, hair and framing as the attached image. She wears:

| file | paste this (after the style block) |
|---|---|
| `len_blazerdress__long.png` | a navy blazer over a fitted black dress that reaches her ankles, with a side slit |
| `len_blazerdress__short.png` | a navy blazer over a fitted black dress that ends at mid-thigh |
| `len_blazerskirt__maxi.png` | a navy blazer over a cream blouse with a navy pencil skirt that reaches her ankles |
| `len_blazerskirt__mini.png` | a navy blazer over a cream blouse with a navy mini skirt at mid-thigh |
| `len_cheongsam__long.png` | a red cheongsam with gold floral embroidery and a mandarin collar, floor length with side slits |
| `len_cheongsam__short.png` | a red cheongsam with gold floral embroidery and a mandarin collar, ending at mid-thigh |
| `len_denimmini__maxi.png` | a light blue denim jacket over a white tee with a black denim maxi skirt that reaches her ankles |
| `len_denimpinafore__long.png` | a navy floral print pinafore dress over a white tee, reaching her ankles |
| `len_denimpinafore__short.png` | a navy floral print pinafore dress over a white tee, ending at mid-thigh |
| `len_dungarees__long.png` | full-length light blue denim dungarees with straight legs to the ankles, over a white tee |
| `len_elegant__maxi.png` | a black lace long-sleeve blouse with a dark denim pencil skirt that reaches her ankles, with a front slit |
| `len_elegant__mini.png` | a black lace long-sleeve blouse with a dark denim pencil mini skirt at mid-thigh |
| `len_frillydress__long.png` | a white frilly lace dress with puff sleeves and tiered ruffles, floor length |
| `len_halterdress__long.png` | a green halter-neck dress with a pleated skirt, floor length |
| `len_sportyskirt__maxi.png` | a black sports crop top and an open pale pink cardigan with a navy pleated maxi skirt that reaches her ankles |
| `len_tattoodenim__maxi.png` | a white crop tank top with a light blue pleated denim maxi skirt that reaches her ankles (she has tattoos on one arm) |
| `len_teedress__long.png` | a gray t-shirt dress with a thin brown belt, reaching her ankles |

## Section F: Masculine starter clothes

Attach: `refs/03_character_style_masculine.jpg` only. Paste the Section C style block, but replace "same
polka-dot shirt, white tee, dark cargo pants and shoes" with "same hairstyle", and add "Change ONLY the clothes".

Requests: `masc_outfit_teejeans.png` plain white loose tee and light blue jeans, white sneakers (the starter
outfit); `masc_outfit_hoodie.png` gray hoodie and black joggers; `masc_outfit_flannel.png` red flannel over a white
tee, jeans, boots; `masc_outfit_parka.png` dark green winter parka, jeans, boots; `masc_outfit_suit.png` navy suit,
white shirt, no tie; `masc_outfit_workout.png` black tank top and gray athletic shorts, running shoes;
`masc_outfit_emsuniform.png` navy EMS uniform shirt with a generic star-of-life patch, navy cargo pants, black boots;
`masc_outfit_scrubs.png` ceil blue hospital scrubs, white sneakers; `masc_outfit_pajamas.png` plaid pajama pants and
a plain tee, barefoot.

---

## Section G: Small story illustrations (optional, lower priority)

Use the Section B style block with refs 04 to 07, but ask for a square 1:1 image with a simple background and no
people unless stated:

`ev_award_ceremony.jpg` a small podium with a plaque and folding chairs; `ev_birthday.jpg` a station break room
table with a cake and paper plates; `ev_graduation.jpg` mortarboards and a rolled diploma on a table;
`ev_storm.jpg` a dark stormy street with rain and bending trees; `ev_training_day.jpg` CPR manikins in a row on a
gym floor; `ev_equipment_failure.jpg` a cardiac monitor on a stretcher showing a blank screen;
`em_vehicle_collision.jpg` two damaged cars at an intersection at night with flares on the road;
`em_structure_fire.jpg` a two-story house with smoke from the roof at dusk; `em_water_rescue.jpg` a riverbank with
a rescue rope and a life ring.

Vehicles (side view, plain light gray background, same anime style): `veh_bls_ambulance.png` boxy white and red
ambulance; `veh_als_ambulance.png` same with a yellow stripe; `veh_fire_engine.png` red fire engine;
`veh_patrol_car.png` black and white police car with no markings; `veh_pso_bike.png` red bicycle with a medical
bag on the rack; `veh_supervisor_suv.png` white SUV with a light bar.

Not needed from an image tool: the weather and time-of-day overlays (rain, snow, fog, dusk) and the UI buttons and
icons. Those are better made in code.
