# Stair chair carry: a person walking down a flight behind the chair

What `src/sim3d/people/stairCarry.js`, the `carry` job in `partnerMover.js` and the `stairchair` task of the
work lab (`sim3d-work.html?task=stairchair`) are built from. Reference footage is outside the repo and never
committed; this file has the video id, times and the numbers read from it.

The stair chair itself (`equipment/stairChair.js`, its model and view) is not in the call yet. This is the body
for when it is: the feet landing on the treads, the hips riding the flight and the two arms down to the top
handle. Nothing in the call starts it.

## Reference

`8LGkQ7jGiSQ` (portrait, 55 s): one rescuer in a stairwell sets a stair evacuation chair with a seated rider,
tilts it back and carries it down two flights. Tracked with `tools/anim/bodyTrack.py` (MediaPipe pose, heavy
model; `--who top` follows the standing rescuer rather than the rider) and read with `tools/anim/refMotion.py`:

    python3 -I tools/anim/bodyTrack.py VIDEO track.json --model pose_landmarker_heavy.task \
        --t0 17 --t1 55 --fps 12 --people 2 --who top --crop 0,0,1,0.62 --width 900
    python3 -I tools/anim/refMotion.py arms track.json 34.4 44.5
    python3 -I tools/anim/refMotion.py rate track.json 34.4 44.5

What the video can and cannot give. The rescuer is seen from the front and below, the rider hides everything under
the waist, and the railing hides the trunk in the side-on stretch (0 to 17 s, where the tracker's torso is wrong
and nothing is read from it). From 29.7 to 48 s the shoulders, elbows and wrists are tracked. So the video gives the
pace and the arms. It gives nothing about the knees or the lean of the trunk.

| quantity | read from the video | what the code does |
|---|---|---|
| pace | vertical rhythm of the hips 0.73 Hz (29.7 to 34 s) and 0.77 Hz (34.4 to 44.5 s): 44 to 46 steps a minute | `STEP_S` = 60/45 s |
| arm straightness | shoulder-to-wrist over upper-arm-plus-forearm 0.90 to 0.97 in the image plane (a lower bound: an arm straight in space can only read lower) | wrist at 0.95 of the rig's upper arm plus forearm (palm excluded) |
| hands | wrist 0.94 torso lengths below the shoulders (sd 0.05, 36 to 43 s), level with the belt | `HAND_DROP_TORSO` = 0.94 |
| arm direction | shoulder to wrist 3 and -8 degrees from straight down in the image (a front view: says nothing fore and aft) | the arms hang almost straight down: the 0.95 reach and the 0.94 drop leave the wrist 0.12 m ahead of the shoulder |
| shoulder bob | 0.14 to 0.20 shoulder widths over a step (image plane) | not copied: the hips ride the pitch line, so the shoulders come down a riser a step |
| legs, trunk | not visible | choices, below |

The two arm numbers are only just compatible: with the wrist 0.94 torso lengths down, the arm has to be at least 0.92
straight to reach at all, and 0.90 to 0.97 was measured. So the forward reach (0.12 m) is very sensitive to
`CARRY_ARM_STRAIGHT`; the number is not tuned, and a check holds the posed arm to the measured range.

## What was chosen, and the arithmetic

- **One step is one tread.** Step n stands on tread n with one foot while the other goes from tread n-1 to tread
  n+1, and the feet swap each step. The hips ride the pitch line (the line through every tread's middle), so they
  come down one riser and go on one tread a step, with no bob of their own.
- **Stance foot: still. Swing foot: 80 percent of the step**, smoothstep along the pitch line with 7 cm of lift
  (`FOOT_CLEAR`, a choice) and toes pitched down 0.3 rad as it leaves, flat as it lands. Both feet are down for
  the last fifth of a step.
- **Hip height 0.73 m above the tread** (`HIP_ABOVE_TREAD`). A ceiling, not a taste: the leg that lands lowest has
  to reach, and the rig's thigh plus shin is 0.815 m. At 0.78 it was 0.851 m, 3.6 cm out of reach, so 0.73 leaves
  the peak at 0.802. The standing leg is always bent; the front leg is nearly straight at landing.
- **Trunk upright.** No anchor: the video does not show it.
- **Rig lengths** are `person_a.glb`'s (`legs.js`): the ankle comes out exact on that build and 2.2 cm off on
  `person_b.glb`, the partner's build, whose legs are 5 percent shorter. The kneel has the same difference. A
  rig-aware `legs.js` would fix both.

## Where the chair has to be (a finding for when it joins the call)

With the hands where the video puts them, the top handle has to be 0.72 m above the pitch line under the carrier and
0.13 m ahead of the hips. The chair as modeled does not get there: standing on the nosings at `stairChair.js`'s own
`idealTilt` (43 degrees back on a 37 degree flight) with its handle at the hands' distance, its handle bar is
0.82 m **below** where the hands are (`sim3d-work.html?task=stairchair&chair=1`, `__work.chairLab.handleGap`). With the
tracks laid on the nosings the back frame lies almost along the flight, so the handle is nearly on the stairs.
The chair in the video sits more upright than the stairs, which puts the handle high. One of three things has to
give when the chair is wired in: the idealTilt rule, the handle's height on the back frame, or the carrier's hold
(bent over, which the video does not show).

## Wiring

`mover.update(dt, { player, work: { carry } })` with `carry = { origin, yaw, steps, rise, run, hands }`: `origin` the
first tread's middle on the pitch line, `yaw` the way down, `steps` how far into the flight (fractional), and
`hands` the two world points the palms go to (the chair's handle grips, or `carryHands()` in the root frame until
the chair is there). The caller owns where the flight is; the mover puts the body there and shows it stepping.

## Checks

`src/scripts/verifyPeoplePose.mjs` ("stair carry": the feet on the treads and still, the reach of every leg,
the pace, the arms against the measured ranges, and two flights of other proportions, one of them too steep, so the
reach check is two-sided). `tools/browser/verifyStairCarry.mjs` runs the mover on the lab's flight.

Not done: the player's own body on the chair (first person has hands only: `handsOn.js` would take the handle the
same way it takes the cot's rails), the second rescuer at the foot bar, the chair's tilt following the carrier's
pull, and the carry on the landing turns.
