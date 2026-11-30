# Zero-To-Hero location scenes

**Purpose:** full-screen backgrounds for the open week (`src/campaign/LifeHub.jsx`), one per place in
`src/campaign/life.js` `LOCATIONS`. The player's avatar stands in front of the scene, activity buttons sit
along the bottom, and the town view shows each scene as a picture card.

**Theme/style:** painted semi-realistic anime visual-novel background, like a life-sim game. No people,
no text or signage readable as a real brand. 16:9, exported at 1920x1080 JPEG into
`public/assets/backgrounds/life/`, then added to `LIFE_SCENES` in `LifeHub.jsx` and to the
"Location scenes" credit in `src/credits.js`.

**How they were made:** Canva's image tool (owner-approved, overriding the "specs only" rule for these
scenes). The tool returns only a thumbnail, so each image is placed full-bleed in a 16:9 Canva design and
the design is exported at 1920 px wide. Both steps use Canva credits.

**Notes for the artist or generator:** every prompt starts with "Visual novel background, painted
semi-realistic anime style, same look as a life-sim game:" and ends with "no people, no readable text or
lettering anywhere (blank signs, blank whiteboards, unlabeled boxes), clean floors, wide 16:9". The image
model garbles any text it draws: the first PATROL station came back with a repeated "STUDENTS SERVICE"
poster, a misaligned roster, nonsense bulletin-board notes and a "DIAGNOSTICS & CPRS" bin, plus stained floors.
Check every new scene at full size for text, hands and object errors before adding it. A few bad spots
don't need a regeneration: draw the correction as SVG in the image's own 1920x1080 pixel space and add it to
`SCENE_PATCHES` in `src/campaign/scenePatches.js` (sample the image's colours at the spot so the patch matches
the lighting). The hub lays the patch layer over the scene with the same cover fit, so it stays aligned. Night is
done in code (the hub darkens the scene after 18:00), so one daytime image per place is enough.

| Place id | File | Status | Scene |
|---|---|---|---|
| home | apartment.jpg | done | small modern one-bedroom apartment near a college campus, daytime, bed, desk with laptop and an EMT textbook, kitchenette |
| station | patrol_station.jpg | done; garbled poster, roster, contacts note and bin label are painted over in `src/campaign/scenePatches.js` (floor grime left as is) | small campus first-responder office, radio chargers, whiteboard shift schedule, jump bags and an AED on shelves, couch, coffee maker |
| library | library.jpg | done (local FLUX.2 klein, Apache-2.0) | modern university library study floor, long tables with lamps, tall shelves, big windows, computer lab corner |
| gym | rec_center.jpg | done (local FLUX.2 klein, Apache-2.0) | community rec center gym, weight racks, treadmills, indoor track, CPR manikins visible through a glass classroom wall |
| diner | diner.jpg | done (local FLUX.2 klein, Apache-2.0) | cozy corner diner, morning, red vinyl booths, counter and stools, coffee pots, chalkboard menu |
| park | park.jpg | done (local FLUX.2 klein, Apache-2.0) | riverside city park, paved running path, trees, benches, small bridge, city in the distance |
| arena | arena.jpg | done (local FLUX.2 klein, Apache-2.0) | arena concourse at evening, event first-aid post with a red cross sign, cot, supply bins, stage lights beyond |
| dispatch | dispatch.jpg | done (local FLUX.2 klein, Apache-2.0) | dim 911 dispatch center, consoles with map monitors, headsets, wall screen with a city map, blue glow |
| hospital | hospital.jpg | done (local FLUX.2 klein, Apache-2.0) | emergency department hallway, curtained bays, nurses station, stretcher, wall monitors |
| crosswind | crosswind.jpg | done (local FLUX.2 klein, Apache-2.0) | private ambulance company base, lot with white transfer ambulances, small dispatch office, wash bay, morning |
| ems4 | ems_station.jpg | done (local FLUX.2 klein, Apache-2.0) | county EMS apparatus bay, two ambulances with doors open, gear racks, door to a day room |
| lecture | lecture_hall.jpg | done (local FLUX.2 klein, Apache-2.0) | university lecture hall, tiered seats, projector screen with an anatomy slide, lectern |
| college | community_college.jpg | done (local FLUX.2 klein, Apache-2.0) | community college classroom in the evening, desks, whiteboard, dusk through the windows |
| rescue | volunteer_rescue.jpg | done (local FLUX.2 klein, Apache-2.0) | small-town volunteer rescue building, two-bay garage with an older ambulance and a rescue truck, bulletin board |
| (map) | town_map.jpg | done (local FLUX.2 klein, Apache-2.0) | isometric aerial illustrated map of a small college town: campus, hospital, EMS station, arena, river park, downtown, apartments, no labels |
