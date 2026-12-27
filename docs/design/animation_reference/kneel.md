# Kneeling: how the partner gets down to a half kneel

What `kneelPose` in `src/sim3d/people/pose.js` is built from. The reference footage is outside the repo
and is never committed (see "Reference videos" in `docs/design/3d.md`); this file has video ids, times and
the numbers read from them, nothing else. Times are approximate, read from frames tracked at 30 fps.

## What was wrong

The old `kneelPose` was an eased blend from standing to a symmetric pose on both knees. Nothing was
planted: the feet were not placed anywhere, the hips went straight down with no forward travel, the trunk
leaned a fixed 0.45 rad, the whole thing took 0.9 s, and the end pose (both knees down, shins flat) is not
what a person does to get to a patient. Both feet slid because nothing tied them to the floor.

## Reference

`ceLw5yTkG8g`, about 1:17 to 1:20: one EMT crossing to a seated patient and dropping to a half kneel to work
at the patient's knees. A camera cut falls inside it (about 78.55 s), so the track was read in ranges, not
frame by frame. Pose tracking is MediaPipe Pose Landmarker (heavy) on the cropped clip, with `tools/bodyTrack.py`
and `tools/refMotion.py` from the reference-tools pull request. The tracker latched on the patient for a few
frames and swapped left and right across the cut, so every number below is a median over a window, not a sample.

What the clip shows, in order:

| time from the lead foot leaving the floor | what happens |
|---|---|
| 0 to about 0.45 s | the lead foot swings out and lands on its heel about 0.5 m ahead of where it started; the trailing foot stays put |
| about 0.45 to 1.15 s | the hips travel forward over the lead foot and drop; the trunk leans to 35 to 45 degrees; the hands reach out; the trailing foot is on its toes with the heel rising |
| about 1.15 s | the rear knee meets the floor |
| about 1.15 to 2.05 s | the trunk comes up (about 30 to about 10 degrees over 0.9 s in the clip) and the hips come up and forward over the knee |

Settled half kneel, read in the last 0.3 s: lead thigh 91 to 97 degrees forward of vertical (a little above
horizontal), lead shin leaning about 30 degrees forward (knee ahead of the ankle, interior knee angle about 55
degrees), rear thigh about 23 degrees forward of vertical, rear shin along the floor behind it, rear foot
pointing down and a little back (heel up, toes tucked; 120 to 140 degrees from forward in the track), hip
height about 0.46 m, trunk 10 to 13 degrees at seated-patient height. The pelvis ends about 0.29 m ahead of where
the person stood. The rear ankle ends within about 0.1 m of where it started.

## What the code takes from it, and what it chooses

Taken from the clip: the order of events, the lead step of about 0.5 m, the settled angles above, the trunk arc
(peak 0.7 rad, then up to 0.18), and a total of about 2 s from the lead foot leaving to settled, so `KNEEL_S` is that plus the 0.35 s of weight shift before the foot leaves: 2.4 s. The old kneel took 0.9 s, so every task that waits on the partner's hands starts about 1.5 s later.

Chosen, with no anchor in the clip:

- Rig lengths decide where the rear knee lands. The rig's thigh is 0.40 m and shin 0.415 m; the subject is a
  different size. The knee lands one shin-length back from the planted rear ankle, and the hips settle one
  thigh-length from that knee, so nothing stretches. That makes the hips travel 0.34 m, not 0.29, which is the
  clip's number scaled to this rig, and `KNEEL_LUNGE_M` is computed from the geometry rather than set.
- Hips rise 4.7 cm after the knee lands. The clip's hip track suggests more, but with the rear toe planted
  the leg lengths allow about this much; the rest of the clip's rise is the trunk coming up.
- Lead-foot swing clearance (9 cm), the heel-strike angle (-0.12 rad, toes up), and the time the sole takes to
  come down flat (0.25 s). The clip is too far and too blurred for foot angles at landing.
- The way up is the same path run backward at `KNEEL_UP_S` = 1.5 s. The clip has no get-up. A rise is quicker
  than a descent and keeps the real order (lean forward, push through the lead leg, the rear knee leaves last),
  but the 1.5 s is an inference.
- The rear toe drags back about 0.25 m as the foot rolls to point backward after the knee lands. The rig's foot
  is rigid, so the roll has to happen somewhere; a shoe sliding on the floor is what it looks like in the clip.

## What changed outside `pose.js`

The patient is on the floor beside the partner, so a lunge pointed at the patient would put the lead leg through
them. The legs lunge along the patient toward the feet, 0.9 rad off the line to the patient, and the spine turns
the torso back to face them (`turn` in `kneelPose`, and `KNEEL_TURN`, `stand` and the heading in
`partnerMover.js`). 0.9 rad keeps the lead knee about 0.3 m from the patient's midline at the usual 0.55 m kneel
distance, which clears a chest. The clip has the patient in front, not beside, so this twist is not from it.
The torso's twist comes from one joint (Spine), 52 degrees, more than a spine twists alone; the rig has no
second twisting joint that the arm solver can follow.

## Checks

`node src/scripts/verifyPeoplePose.mjs` (pure, no browser) measures the pose with `legs.js`: no sole or knee through
the floor, no snap in any joint or the hips, the lead foot does not move after it lands, the rear toe does not move
until the knee is down, the rear knee does not move once it is down, the settled angles and heights above, and that
a turned kneel twists only the torso. Mutating the lead step length, the rear-toe plant, the settled hip height or
the settled rear foot angle each makes it fail.

Looked at: contact sheets from the pose lab (`sim3d-pose.html`, `tools/browser/shotPoses.mjs`) next to a strip of the
clip, and the real partner mover run against a box patient from the side and above, both sides of the patient.
