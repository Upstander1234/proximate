# Zero-To-Hero in 3D

Owner direction (3d.md, 2026-12-21): Zero-To-Hero becomes a slice-of-life sandbox in
the same world as the calls, converting the existing 2D content rather than designing
new. This file is the plan for that move, what is built, and what is left.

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

## Built (branch `claude/zth-3d`)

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

## Compatibility notes

1. **Calls report no outcome.** `startCall3d` returns `{engine, scene, dispose}` and
   calls `onLeave()` with nothing, so a 3D shift call closes with its length only
   (`correct: null`, `died: false`). Needs a result from the call's debrief through
   `onLeave(result)`: waiting on the owner.
2. **3D scenarios per job.** 15 scenarios play in 3D (`call/scenario3d.js` STAGING).
   County 911 EMT (`od`, COPD) and medic (`od`, missed dialysis), volunteer rescue
   (faint, panic, back pain), event medic (faint, panic), IFT (10 of its 11: every home
   pickup; the nursing home call, `deliriumFluctuating`, waits for a care home to stage
   it in) and PATROL (all of Chapter 1's pool). Every call is staged in the same call
   house.
   - PATROL in 3D is a paged shift (`lifeWorld.js` startPatrolShift): Chapter 1's own
     queue (`seedCh1Queue`), with an outdoor frequent-flyer draw redrawn from the pool.
     Chapter 1's story around the shift (station, roster, the supervisor talk) stays 2D.
   - A PATROL call runs `call3d.js` with `unit=patrol` (`call/patrolCall.js`): the
     player starts on foot one or two blocks out with the 2D patrol backpack (gloves
     and hands only), and the county ambulance in quarters drives itself in, lights
     and siren, to pull up Chapter 1's one to three minutes after the player reaches
     the patient. Its crew takes over and the call is over, unscored, as in 2D. The
     crew stays in the cab, and the player still wears the EMS uniform (note 4).
   - Postures added for these calls: `sofaSit`, `sofaLie`, `chairSit` (an armchair now
     stands beside the sofa in `furnish.js`). Not posed yet: lying on one side
     (testicular torsion), propped up in bed (bradycardia), a raised leg (DVT); those
     calls use the nearest posture and say so in STAGING.
3. **Street doors face party walls.** `interiors.js` always puts the street door on
   local +x, and for many kit lots (Little Tokyo shops, downtown storefronts, the
   market hall) +x is the next building's wall, so the door opens into a neighbor. The
   life mode arrives on the side facing the nearest street instead, so places work
   from outside, but those buildings cannot be walked into. A `world/` fix (door on the
   street face); for the city-detail work.
4. **Outfits.** 55 of the wardrobe's 85 2D outfits have a 3D model: 11 built into the player
   model and 44 in their own files (`src/assets/characters/player_outfits.md`). The body
   wears the 2D wardrobe's outfit off duty and the job's uniform on shift
   (`life/lifeLook.js`); a drawing-only outfit shows the character's own 3D outfit.
5. **Two avatar stores.** Each save keeps its own 3D character in `g.avatar.look3d`, made
   on the character screen the first time the save is played in 3D (a 3D-started save gets
   a default 2D avatar with it). The browser's `proximate.avatar3d` is the starting point for
   the next new character and the look in the plain call pages. The two do not convert into
   each other: the 3D build, sliders and hair are not the 2D `Appearance`.
6. **Moving house.** The home pack moves you by `life.home.housing`; the 3D home stays
   the starting house.
7. **No sound on foot.** `audio/ambient.js` carries the ambulance's engine bed, so the
   life mode is silent until the city has its own ambience.
8. **Screens missing in 3D.** Shops, dealer, garage, bank, phone, app store: their
   activities are on the ring, greyed, "not in 3D yet".
9. **Story minigames.** CPR and BP choices resolve as Skip does in 2D, and say so.
10. **App entry.** Opening a life save in 3D from the app needs `Sim3dMode.jsx` and
    `RootApp.jsx` (open PR #3 edits both); for now the life is on its own dev page.

## Left, in order

1. Co-op in 3D (networked play); the shift score is written so it can use it.
2. The 30 drawing-only outfits (list in `player_outfits.md`), once the Mac has their
   reference images.
3. App entry from the save list for "3d" saves.
4. Street doors on the street face (`world/`), so every place can be walked into.
5. The phone as an overlay (`PhoneUI.jsx` is React), then shops, dealer, bank.
6. People at places (staff at counters, crew at stations) and city ambience.
7. Home follows `life.home.housing`; a care home for the IFT nursing home call and
   outdoor staging for PATROL's frequent flyers; the chapters and story minigames in 3D.
