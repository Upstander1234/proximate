# Playing CC0 clips on this rig

Clips from the CC0 packs (Quaternius Universal Animation Library 1 and 2, KayKit Character Animations; the
downloaded zips live in `~/Documents/proximate_cc0_assets/animations`, outside the repo) are baked offline into
joint angles in `pose.js`'s own convention and played by `src/sim3d/people/clipPose.js`. No skinned mesh and no
clip file ships: a clip is about 9 KB of numbers in `src/sim3d/people/clips/<name>.js`, so it is cheap on a phone.

## Bake a clip

    node tools/anim/bakeClip.mjs <UAL glb> <ClipName> src/sim3d/people/clips/<name>.js --ground --lean=0.06 --head=-0.01

`tools/anim/glbClip.mjs` evaluates the glb's skeleton (no dependencies); `bakeClip.mjs` does the retarget.

| step | what it does |
|---|---|
| direction matching | each limb's world direction (thigh to calf, calf to foot, upper arm to forearm, pelvis to neck) becomes this rig's angles, parents first; limb lengths stay this rig's |
| hips frame | yaw and roll from the line of the thighs, no pitch (the spine carries the lean) |
| foot | the clip's ankle-to-ball slope minus the clip's own flat-foot slope (A pose), since the ankle sits above the ball even on a flat foot |
| grounding (`--ground`) | the hips offset is set so the lower sole is on the floor in every frame (legs.js), so a stance foot is planted |
| `cycleM` | the planted foot's speed under the pelvis times the clip length: the metres one cycle covers. Callers advance the phase by distance over this, so a foot does not skate |
| `--lean`, `--head` | re-center the trunk lean and head pitch (a choice: the clip's own mean reads as a stoop on this rig) |

Not transferred: twist about a limb's own axis (forearm roll), fingers, and any clip that is not legs-on-floor
needs `--ground` off. Round trip on `Walk_Loop`: ankle position within 1.8 cm of the clip's.

## Clips in use

| clip | pack | used for |
|---|---|---|
| `Walk_Loop` | UAL 1 | every walk: pedestrians, the partner, the bystander, the player in third person, the far-LOD bake |
| `Sitting_Idle_Loop` (`--hips0`) | UAL 1 | the partner seated in the cab (`basePose("sitIdle")`, played by `partnerMover` while they are in the seat) |
| `Sitting_Talking_Loop` (`--hips0`) | UAL 1 | the same seat while the partner is speaking (`basePose("sitTalk")`; `peopleAnim.partnerSpeaking` is passed to `partnerMover.update`) |

Walk numbers: 40 frames at 30 fps (1.33 s), 0.98 m/s, 1.31 m per cycle (the old hand-written walk assumed 1.4 m).

## Checks

`src/scripts/verifyPeoplePose.mjs`: every frame finite, no sole through the floor, each foot planted a quarter of the
cycle, the planted foot slides at the ground speed (no skating), cycle length in range, loops, left and right half a
cycle apart, `basePose("walk")` is the clip. Mutating the hips height or the cycle length each fails a check.

## Look before you ship: the clip lab

`/sim3d-clips.html?pose=<name>&n=6` draws a strip of people at evenly spaced phases of any `basePose` name;
`node tools/browser/shotClips.mjs --pose=<name> --n=6 --out=x.png` screenshots it (needs the dev server).

## Evaluated and not used (2026-12-28, viewed in the lab)

Most of the pack's standing clips are character-game idles (a wide stance with the pelvis turned about 13 degrees and
one hip dropped), which reads wrong on an EMT, a bystander or a pedestrian. Not shipped: `Idle_Loop`, `Idle_Talking_Loop`,
`Idle_FoldArms_Loop` (the folded arms read as hands on the shoulders without forearm twist), `Idle_TalkingPhone_Loop`,
`Idle_No_Loop`, `Yes`, `Interact`, `PickUp_Table`, `Walk_Formal_Loop` (a strut). `Jog_Fwd_Loop` is a 5.4 m/s run
(`Sprint_Loop` 8 m/s), far above the game's hurry speed of 2.5 m/s, so played by distance it is slow motion.
`Crouch_Idle_Loop`, `Crouch_Fwd_Loop` and `Push_Loop` are low, hunched, hands-on-knees or braced-on-a-wall movements with
no matching gameplay moment yet. `Walk_Carry_Loop` holds a big box out in front at chest height, not a bag at the side.
`Sitting_Talking_Loop` looks right and is the candidate for a seated person who is speaking.
