# Zero-To-Hero in 3D

Owner direction (3d.md, 2026-12-21): Zero-To-Hero becomes a slice-of-life sandbox in
the same world as the calls, converting the existing 2D content rather than designing
new. This file records the decisions and how the 3D version works. Open work is in `WISHLIST.md`.

## Owner decisions (2026-12-21)

- Plan before building, and stay compatible with the current 3D game.
- The life clock runs at real time (one hour of play is one game hour); activities,
  sleep, waiting and trips skip ahead by their own hours, as in 2D.
- Names: the implementer's call. Where the 2D place does not exist in 3D, it is added
  to the 3D map.
- The call-result hook in `game/call3d.js` waits (it is shared with other open work).
  Later the same day: built, with shift scoring. Medical Education Mode and Co-op get an
  end-of-shift score (3D first, since everything is moving to 3D); a Zero-To-Hero shift ends
  with a written QA review like a real one, with no numbers.
- Zero-To-Hero gets the 3D clothes. Outfits with a reference image are modeled here; the ones with
  only a 2D drawing are the Mac's task (it has the reference images).

## What Zero-To-Hero is

- Rules, all pure functions on the save `g`: `src/campaign/life.js` (clock, needs,
  rent, jobs, courses, shifts), `transport.js` (walk, bus, bike, car), 27 content packs
  in `content/` (125 places, 545 activities, 51 jobs), `storyEvents.js` and `events/`
  (scenes), the chapters (`prologue.js` to `chapter9_10.js`).
- Screens, React and 2D only: `LifeHub.jsx`, `TownMap.jsx`, `MetroMap.jsx`,
  `OffshoreMap.jsx`, `PhoneUI.jsx`, `ClothesPanels.jsx`, the job, course, dealer,
  garage and bank panels, `LecturePlayer`, the CPR and BP story minigames.

The rules run in 3D unchanged. Nothing in `src/campaign/` was edited for this.

## How it works

- `src/sim3d/life/places3d.js`: every place has a spot in the 3D city.
  - 111 in the old core (98 buildings; the hospital's ED, ED tech room and scribe desk
    share the trauma center, the courthouse holds court and family court, campus
    offices share the administration building, and so on).
  - 5 only exist out in the region: dispatch center, EMS headquarters, air medical
    base, rehabilitation institute, assisted living (2 to 7 km out; bus or car).
  - 4 added to the 3D map as ground spots on land the region already draws: Seaside
    Cove on Northwood Beach, Pine Ridge Cabin in Northwood Hills, Northwood State Park
    and Camp Pinecrest in the woodland.
  - 5 stay trips out of town with no spot: the offshore platform, the ski area and its
    patrol hut (no snow mountain), Metro Center and Home Town (other cities).
  - Picks are the nearest free building of the right kind to the place's area,
    landmarks by id, deterministic for a given map. A building whose street spot would
    stand inside a neighbor is passed over.
  - Names: a landmark keeps its 3D name on its sign and in the HUD (the 2D mall
    "Northwood Commons" is the 3D Galleria, since the 3D Commons is the park; the 2D
    "Northwood General" is the Northwood Trauma Center). A kit lot takes the 2D name on
    its sign. A room inside another place reads "ED Tech Workroom, Northwood Trauma
    Center". Story text is not rewritten.
  - The map is labelled, never edited in `world/`: the home house gets the residence
    plan, kit lots get a sign name.
  - Trip times: the campaign's own `roadKm` reads each place's 3D street spot (the
    travel table is put back when 3D closes).
- `src/sim3d/life/lifeWorld.js`: the campaign's rules against the body's position.
  Walking into a building (or up to its street spot) is arriving there. A place's ring
  lists what the 2D hub listed there with the hub's own reasons; jobs are asked about
  at the employer's own building and courses signed up for where they are taught
  (no boards). Shifts whose calls the 3D game can play draw only those calls from the
  job's own list. Pages fire when their time comes. Fast travel is the 2D `travel()`.
- `src/sim3d/life/lifeHud.js`: top bar (clock, date, energy, satiety, mood, burnout,
  money, where you are, what is next, status chips), log toasts, and the story scene
  overlay (lines, choices, reply; the 2D StoryScene's steps).
- `src/sim3d/game/life3d.js`: the 3D life mode. The city, the furnished home (the
  existing `life/apartment*.js`, now wired: bed, stove, wardrobe), on-foot and third
  person, the ring at places and at home, the self ring (wait an hour, go somewhere by
  bus, bike or car), the minimap pointing at today's shift, pause, autosave.
- `sim3d-life.html` with `src/sim3d/dev/lifePad.js`: plays a real save slot
  (`saves.js`, render mode "3d"), so the 2D game can open the same save. A shift's
  page runs in `call3d.js` on the same canvas and the life resumes after the call.
- Clothes (branch `claude/zth-3d-clothes`): 44 more outfits, each in its own file
  (`tools/blender/outfit_files.py`, `src/sim3d/people/playerOutfit.js`), on the character
  screen and on the body seen with C. `src/sim3d/life/lifeLook.js` picks what to wear:
  the save's own 3D character, in the worn 2D outfit, or the job's uniform on shift
  (patrol, CPR, event, dispatch, ranger, camp and ski patrol jobs: EMS Class B; ED tech and CNA:
  scrubs; IFT, 911 and medic: the EMS uniform; fire jobs: turnout gear; lifeguard: the lifeguard
  outfit). A call from a shift shows the same
  body in the same clothes. Check: `src/scripts/verifyPlayerOutfit.mjs`.
- Shift scoring (branch `claude/shift-score`): a call reports its result when it ends
  (`call3d.js` callResult: the true final vitals, what was measured, the impression and its
  verdict, the handoff, the findings). `src/sim3d/shift/shiftScore.js` rates each call on the 2D
  sandbox rating's two axes (stable patient, complete care), scores the shift, and writes the
  Zero-To-Hero QA review: a note from the job's reviewer (the county QA coordinator, the ED
  charge nurse, the medical director) on what went well, what concerns them and what to do,
  in words. The 3D call from the home page is now a Medical Education shift: a grade after each
  call, Next call or End shift, and the shift's score (`Sim3dMode.jsx`, `shift/shiftPanel.js`).
  In life mode a shift's results are kept until it is over, then the review plays on the story
  panel (`lifeWorld.js` closeCall, reviewIfShiftOver, dueReview). Checks:
  `src/scripts/verifyShiftScore.mjs`, `verifyLife3d.mjs`.
- Check: `src/scripts/verifyLife3d.mjs` (181 checks, Node).
