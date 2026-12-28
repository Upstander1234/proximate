# Standing by: the partner between jobs

What `src/sim3d/people/standIdle.js` and the `standBy` branch of `partnerMover.js` are built from. Reference footage is
outside the repo and never committed; this file has the video id, times and the numbers read from it.

## What was missing

The partner is the person the player sees most. Between jobs they stand next to the player, and they stood in
`basePose("stand")`: arms hanging, no breath, no shift of weight, facing wherever the last walk ended, head
straight ahead, nothing at all when they spoke (only the seated partner gestured). The bystander had a living idle
(`bystanderPose`); the partner had none.

## Reference

`kz4I6ERGn2A` (854x480): a trauma team standing by for an arriving patient. One clinician, front-on and
full length, stands at rest 132 to 145 s (13 s, one shot). Tracked with `tools/anim/bodyTrack.py` (MediaPipe pose,
heavy model) and read as numbers:

    python3 -I tools/anim/bodyTrack.py VIDEO track.json --model pose_landmarker_heavy.task \
        --t0 130 --t1 190 --fps 12 --people 1 --crop 0.8,0.2,1.0,1.0 --width 720

The camera was handheld, so a landmark's place in the image mixes the person and the camera. Only what is relative to
the body is read (wrists against hips, hips against ankles, shoulder line after removing its drift).

| quantity | read from the video | what the code does |
|---|---|---|
| hands | wrists 0.21 torso lengths above the hip joints (sd 0.03); 0.41 shoulder widths apart; elbows bent 106 to 124 degrees, about 0.15 shoulder widths outboard of the shoulders | `CLASP`: wrists 0.11 m above the hip joints, 0.18 m apart, forearms in from an elbow at 115 degrees; how far forward falls out of that (0.15 m) |
| breath | peak at 0.32 Hz (19 a minute) in the shoulder line, 0.034 shoulder widths of travel | `BREATH_PER_MIN` = 19, `BREATH_M` = 1.5 cm, through the rig's `lift` (both shoulder joints) |
| weight shift | hips over the ankles 0.126 shoulder widths (5.7 cm) between p5 and p95: one move in 13 s, about 2 s long, the hips still for the other 8 s and more | `SHIFT_M` = 5.7 cm, a smoothstep over about 2 s, then still; once every `SHIFT_PERIOD_S` = 14 s (the period is a choice: one move cannot give one) |
| stance | ankles 0.70 shoulder widths apart (about 0.31 m), feet planted | `STANCE_M` = 0.31, the thighs swung out from the hips against the shift so the ankles stay put |

Not measured, and chosen: the trunk upright; the head follows the player (`partnerMover` works the angle out as
`peopleAnim` does for the bystander) and the body turns toward them at a quarter turn a second or so
(`STAND_TURN_RATE`); the gesture while speaking (a hand out ahead of the chest, moving a few centimeters; the
clinician in the video was not speaking). The head-down posture of the man in the video (his nose sat 0.32 torso
lengths below the shoulder line) is his, not a stance, and is not copied.

## Where it shows

The partner standing within 1.6 m of the player with no job: on scene while the player works, at the car, in the
hall. `partnerMover.update` already received `speaking` for the seated partner; the standing one now uses it too.
It does not touch a job's pose, the walk, the kneel, the seat or the carry.

## The player's own body

`standIdle(t, { arms: "side" })` is the same stance, breath and weight shift with the arms left as `basePose("stand")` has
them (nobody gesturing, no clasp: the player is not "standing by"). `player/thirdPerson.js` uses it in the body view when the
player is still: before, the body froze in a stand pose the moment they stopped (snapping out of the stride), and
stayed a statue for as long as they stood. It now eases out of the walk (rate 12) and breathes and shifts. The first-person
body (hands and feet only) is unchanged. `tools/browser/verifyThirdPerson.mjs` checks it in the real game page: the hips go
5.9 cm over to one foot within a cycle, the feet stay within 0.4 cm, the shoulders rise 2 cm with the breath (all three read 0
without the change).

## Checks

`src/scripts/verifyPeoplePose.mjs` ("stand idle": breath rate and travel, the shift's size, length and stillness,
the ankles' place through it, the clasp's forward kinematics, the gesture, the head). `tools/browser/verifyStandIdle.mjs`
runs the mover on the work lab (`sim3d-work.html?task=idle`): the feet planted within 1.5 cm over 30 s, the stance, the
hips' travel and stillness, the breath, the hands, the turn toward a player who moves round them, and the gesture.

Not done: more than one rest posture (hands on the belt, arms folded: the video shows one clinician and one posture),
a glance away now and then, and the station crew on the same body (the bystander has its own idle in `pose.js`).
