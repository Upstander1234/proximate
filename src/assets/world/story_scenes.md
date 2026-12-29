# Zero-To-Hero story scenes in 3D

**Purpose:** each 2D location screen (`public/assets/backgrounds/life/<id>.jpg`, listed in
`src/assets/backgrounds/LifeScenes.md`) gets a modeled 3D room that the story frame can show in place of the picture.
One screen per PR; the 2D image is the reference for layout, furniture and mood.

**Build:** `blender -b -P tools/blender/story_<id>.py -- [--preview out.png]` writes `public/models/story/<id>.glb`.
Shared helpers are in `tools/blender/story_common.py`. Meters, Z up, a room spans x -w/2..w/2, y 0..d.
Plain flat-color materials (the game lights the scene); no people, no readable text (boards stay blank).

**Dimensions:** real ones (counter 0.92 m, table 0.75 m or bar 1.05 m, chair seat 0.45 m, door 2.05 m, ceiling 2.4 to 3 m).

**Contract with the frame:** the GLB has one mesh (the room) and an empty node named `StoryCam` placing the viewpoint of
the 2D screen. `src/sim3d/life/storyScenes.js` lists which ids have a model, so the frame asks `storyScene(id)`
and falls back to the 2D picture when it returns null.

| Place id | File | Status |
|---|---|---|
| diner | diner.glb | first pass: windows, booths, counter, stools |
| coffee | coffee.glb | first pass: counter with machines, menu boards, bar tables, chairs |
| grocery | grocery.glb | first pass: two aisle gondolas with stocked shelves, end shelving, a basket |
| library | library.glb | first pass: window wall, bookcases, lamp-lit study tables with chairs, computer desks |
| apartment | apartment.glb | first pass: queen bed, desk, kitchenette, round dining table, window with curtains |
| park | park.glb | first pass: riverside path with rail, benches, trees, lamp post, footbridge and a skyline |
| bar | bar.glb | first pass: back shelves with bottles, bar with stools and foot rail, pendant lamps, high tables |
| bikeshop | bikeshop.glb | first pass: workbenches, helmet shelves, hung bikes, repair stand and platform bikes |
| dispatch | dispatch.glb | first pass: console desks with monitors, task chairs, wall map displays, back desk |
| hospital | hospital.glb | first pass: curtained bays, hand rail, parked stretcher, nurses station with window |
| hospital_bay | hospital_bay.glb | first pass: covered bay with two ambulances, cots, glass wall, posts and doors |
| lecture_hall | lecture_hall.glb | first pass: tiered rows of desks and seats, windows, stage with screen, lectern and projector |
| dorm_room | dorm_room.glb | first pass: platform bed, window with sill, desk and chair, moving boxes |
| rec_center | rec_center.glb | first pass: treadmills, power rack, track lane, glass CPR classroom with manikins |
| arena | arena.glb | first pass: concourse with doors, stage opening, red-cross signs, cot, counter and supply bins |
| mall | mall.glb | first pass: glass shopfronts with mannequins and clothes rails, skylights, bench, planters, entrance doors |
| dealership | dealership.glb | first pass: glass wall showroom with two pearl sedans, sales desk, counter and balloons |
| thrift | thrift.glb | first pass: clothes rails, folded stacks, window, counter with register and a leaning mirror |
| station_office | station_office.glb | first pass: desk with monitors, file cabinets, whiteboard, window onto the ambulance bay, clock and corkboard |
| station_breakroom | station_breakroom.glb | first pass: locker, sofa, round table with chairs, kitchen counter with microwave, TV, window and door |
| station_training | station_training.glb | first pass: window wall, folding tables and chairs, CPR manikins on mats, whiteboard, bag shelves, AED cart |
| patrol_station | patrol_station.glb | first pass: sofa and coffee table, blank whiteboard, radio chargers, steel shelving with jump bags and AED, counter, desk |
| ems_station | ems_station.glb | first pass: two backed-in ambulances, roof trusses, lockers, tool chest, gear shelf, day room doorway |
| crosswind | crosswind.glb | first pass: lot with parked transfer vans, office building, wash canopy, trees |
| campus_quad_day | campus_quad_day.glb | first pass: brick halls, main hall, lawns, paths, trees, benches, lamps (one script builds day and night) |
| campus_quad_night | campus_quad_night.glb | first pass: brick halls with windows glowing at night, lawns, paths, trees, benches, lamp posts |
| community_college | community_college.glb | first pass: window wall, rows of student desks and chairs, whiteboard, teaching desk, anatomy manikin |
| volunteer_rescue | volunteer_rescue.glb | first pass: two-bay station and wing with glowing open bays, vans, flagpole, lamp post, trees |
| station_dusk | station_dusk.glb | first pass: three-bay flat-roofed station with a glowing open bay, parked ambulance, wet street, lamp post and trees |
| arrived_street | arrived_street.glb | first pass: two-story house with porch and gable roof, curb-side ambulance van, cot on the lawn, trees and fence |
| response_windshield | response_windshield.glb | first pass: ambulance cab (dash, wheel, pillars, headliner) looking down a 12 m avenue with traffic, lamps, trees and the lead ambulance |
| campus_map | campus_map.glb | first pass: aerial campus diorama: two-story brick halls, quad lawn, student center, dorm, two parking lots with marked stalls and cars, cross street |
| town_map | town_map.glb | first pass: aerial town diorama: 12 m street grid with 70 x 55 m blocks, mid-rise brick and cream buildings, stadium, pond, training center with ambulance, trees and cars |
| (first screen) | family_bedroom.glb | your bedroom at home, furniture only: bed, desk, chair, shelf unit, window trim; the game builds the shell and the three papers (`src/sim3d/story/lifePathStage.js`), so it has no `StoryCam` |

## Dressing with CC0 models

A scene can place Poly Haven models (CC0, `polyhaven()` in `tools/blender/story_common.py`; library in `assets_library/polyhaven`, fetched by `tools/fetchPolyhaven.py`, not committed) in place of box furniture. Size each to its real dimensions, keep its textures, and add the model to the Poly Haven entry in `src/credits.js`. Scenes dressed so far: apartment, dorm_room, library, coffee, bar, diner, hospital, station_breakroom, thrift, station_office, station_training, ems_station, dealership. Medical devices (monitor, defibrillator, stretcher, airway gear) have no CC0 photoreal source: they stay in-house Blender work. A repeated asset shares its meshes and textures (the placer clones the first copy), so repeats are nearly free in the file.


## Our own models

What no CC0 library has is modeled here at real size. `tools/blender/gym_kit.py` (treadmill 0.9 x 2.0 x 1.4 m, four-post power rack with hole lines and a loaded 2.2 m Olympic bar, flat bench, two-tier dumbbell rack, kettlebells, rolled mats) is used by the rec center. The lecture hall has modeled auditorium seats (cushion, leaning back with headrest, armrests on standards). The grocery has modeled products (cans with label bands, bottles, jars, cereal boxes with label windows, cartons, bags) with price rails, a shopping cart and a hanging aisle sign. The mall has modeled mannequins (base, legs, hips, torso, shoulders, arms, neck, head) beside Poly Haven benches and planters. The arena has modeled sign stands, stage truss with spot cans, speaker stacks, crowd barriers, stanchions with belts and an AED cabinet, beside Poly Haven first aid box, wheelchair and extinguisher.
