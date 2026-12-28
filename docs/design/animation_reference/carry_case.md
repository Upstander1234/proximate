# Carrying a case: the partner with the monitor

What `partnerMover.hold()`, `holdCase.js` and the monitor's `carryBy` / `handlePoint` are built from. The call's monitor
fetch (`call3d.js`, `fetchArrived`) has the partner walk to the truck, take the monitor and walk it back; the work lab shows
it with `sim3d-work.html?task=gear` (the partner walking up and down with it).

## What was wrong

The monitor hung from the partner's root at a fixed place, handle 0.755 m up, while the walk clip swung both arms. Two
faults: the hand hung 10 cm above the handle at best (shoulder 1.41 m up, the palm's reach 0.56 m: the hand cannot get below
0.85 m with the arm straight), and the arm swung through the case with every stride.

## What it does now

- The grip is the arm's own hang: 0.35 m out and 0.89 m up (`CARRIED` in `holdCase.js`), the case's base 0.555 m up, clear of
  the knee. The case's inner face is 1.5 cm outside the thigh at the extreme of the walk's pelvis sway.
- The carrying arm does not swing. The free arm still does (28 to 31 cm fore and aft of the hips).
- The arm is aimed at the handle's place in the spine's frame each frame, so the hand stays on a handle that is fixed to the
  body while the trunk bobs (the clip's hips move 4.9 cm up and down) and turns.
- The aim is corrected by where the palm actually is. The arm model in `pose.js` is a few centimeters off the rig: the rig's
  upper arm rests about 4 degrees out (at the zero pose the rig's elbow is 2 cm further out than the model says), and the
  build b arms are 5 percent shorter. Left alone the palm sat 3 to 5 cm off the handle. The miss is read off the rig's own
  joints every frame and fed back (gain 0.4, limited to 8 cm), which brings it to 1.3 cm at the worst on build a and b. The
  pose is followed tightly while something is held (rate 80), or the arm lags the bob.

What is not measured: the lean away from the load and the shorter stride that heavy one-handed carrying causes. The
literature gives the direction (less arm and shoulder swing and trunk rotation on the loaded side, a shorter stride) and no
figure for a case this size; nothing was added without one.

## Checks

`src/scripts/verifyPeoplePose.mjs` ("carry case": the grip reachable through the whole walk bob, the arm nearly straight,
the case clear of the thigh and the floor, and the old 0.755 m grip out of reach so the check is two-sided).
`tools/browser/verifyCarryCase.mjs` walks the real mover for 12 s: the palm on the handle within 2.5 cm, the carrying hand not
swinging and the free one swinging, the case clear of the thigh and knee. Removing the hold, or the palm feedback, each
fail it.

Not done: setting the case down by bending (the call still puts it on the floor in one frame), handing it over, and the
other hand taking the case's weight on a stair.
