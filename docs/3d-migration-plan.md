# Moving the game to 3D: migration plan

Owner direction (2026-12-22): make the full move to 3D for everything except the
study materials (`src/education/`, the question bank). This file lists what still
lives only in the 2D game (`src/App.jsx` and the components, campaign screens and
modules it mounts), what 3D already has, and the order to move the rest.

Plan only. Nothing here is built yet. The 2D game is not deleted by any step below;
removing 2D code is a separate decision for the owner once 3D covers it.

Sizes: **S** is a day or less of work, **M** a few days, **L** a week or more,
**XL** several weeks and best split further when it starts.

## Where things stand (3d-game at 0bb0174)

- **Entry.** The home page "Run a call" opens 2D. 3D is a second button shown only
  in development or with `?3d`. `Sim3dMode.jsx` (89 lines) has no menu: it goes
  straight into a Medical Education shift of random 3D calls.
- **Calls.** 15 of the 188 scenarios in `data/scenarios.js` play in 3D, gated by the
  `STAGING` whitelist in `sim3d/call/scenario3d.js`: the original four (`od`,
  `respArrest`, `panicAttackHyperventilation`, `benignFaint`), PATROL
  (`chronicBackPain`, `testicularTorsion`) and 10 of the 11 transfer calls. All of
  them are staged in one three-storey walk-up. `deliriumFluctuating` waits on a care
  home.
- **3D procedures.** Gloves, rouse, look, penlight (text), head tilt and jaw thrust,
  suction, OPA and NPA, finger oximeter, oxygen (cylinder, regulator, cannula,
  masks), bag-mask with seal and second rescuer, manual BP, intranasal naloxone,
  monitor (ECG, SpO2, NIBP; no pads, pacing or 12-lead), kit bag, cot, unified
  medical menu, partner tasks, typed or spoken history, family and refusal.
- **3D shift.** Between-call grade and end-of-shift score (`shift/shiftScore.js`),
  QA review for Zero-To-Hero, transport to one hospital, typed handoff at the bay.
  Radio report is in draft PR 17 (not merged); hospital bay and bed transfer are next
  on the 3d.md task.
- **Zero-To-Hero in 3D** (`sim3d/life/`, `game/life3d.js`): every place has a spot in
  the city, the life rules run unchanged on the save, jobs and courses, travel, home,
  wardrobe, paged shifts that run as 3D calls. Only reachable from the dev page
  `sim3d-life.html`. Shops, dealer, garage, bank and phone are greyed. The chapters
  and their visual-novel scenes are still 2D.
- **Engine.** The 3D call steps the patient itself (`sim3d/call/patientRuntime.js`)
  and imports nothing from `App.jsx`. The 2D tick (crew autonomy, protocols, arriving
  units, monitoring, scene hazards, oxygen supply, NPC dialogue) still lives inside
  `App.jsx` (the `useEffect` at about line 2555). `src/call/callRuntime.js` exists
  but nothing in 3D uses it.

## Inventory: 2D-only content, apart from the study materials

### Modes and entry

| 2D content | Where in 2D | In 3D |
|---|---|---|
| Home page "Run a call" | `RootApp.jsx` | Hidden second button |
| Boot screen, first-run credits, disclaimer | `BootScreen.jsx`, `CreditsScreen.jsx`, App phases `boot`, `disclaimer` | None |
| Title: How it works, Scope of practice, Credits | App phases `tut`, `faq` | None |
| Save slots: new, continue, export, import, delete, name | `saves.js`, App phases `saves`, `namesave` | Life dev page only; no picker |
| Mode pick: Medical Education, Co-op | App phase `gmodePick` | Medical Education is the only mode, no menu |
| Level, scope, protocols setup wizard | App phases `level`, `scope`, `protocols`, `ready` | None (3D plays at a fixed level) |
| Scenario picker: medical, trauma, random, test patient, by body system, list or city map, partner-may-be-limited | App phase `cat`, `CityMap.jsx` | Random only |
| Custom scenario builder | `data/customScenario.js` | None |
| Story Mode title, life path pick, campaign opening scenes, difficulty | `StoryTitle.jsx`, `DifficultyPick.jsx`, App campaign phases | None (life starts from a save on the dev page) |
| First-call tutorial coachmarks | `tutorialSteps.js`, `TutorialCoachmark.jsx` | None |
| Co-op | `coop.js`, `server/coopServer.mjs` | None (owner: can wait) |
| Legacy career saves and orphaned setup screens (department, vehicle, recruitment, fleet, city/suburban/rural) | App phases | None; plan is to read old saves, not rebuild these screens |

### Before the call

| 2D content | Where in 2D | In 3D |
|---|---|---|
| Station screen, downtime events, call queue reorder, practice speed-boost | App phase `station`, `downtimeEvents.js` | Station building exists; no downtime |
| Kit: five bags, pockets, response code 1 to 3, fitness bag cap | App phase `kit`, `gear.js`, `kitRules.js`, `KitPickers.jsx` | One fixed kit bag |
| Limited items and restock | `data/loadout.js`, App phase `loadout` | None |
| Dispatch with units, first-on-scene rank, other agencies arriving | `fleet.js`, `mapGraph.js`, `data/maps.js`, App `scheduleUnits` | One ambulance, a dispatch timer |
| Response screen with pre-arrival planning | `DispatchUpdate.jsx` | MDT and GPS route |

### On scene

| 2D content | Where in 2D | In 3D |
|---|---|---|
| Crew orders with fail odds, command hierarchy, forced orders | App `order()`, `orderGates.js`, `orderTargets.js`, `limitations.js` | Partner tasks, no hierarchy |
| Protocol-driven crew autonomy | App tick, `protocols/` | None |
| Arriving units become crew, request ALS, call police, call 911 | App tick and `generalActs` | None |
| MICN base contact | App phase, `SC.micn` | None |
| Scope of practice, out-of-scope penalty, scope editor | `scope.js`, `scopes/`, `ScopeEditor.jsx` | None |
| Voice commands for orders | `hooks/useVoiceCommands.js` | Voice talk only |
| Exposure, shoes, clothing lock | `clothing.js`, exposure and shoe actions | None |
| Extrication and pinned patients | `extrication.js` | Stair chair rules only, not wired |
| Scene hazards | App tick | None |
| Multiple patients and MCI triage | App `triage` panel | None |
| Monitor: pads, defib, cardioversion, pacing, 12-lead print and transmit, capnography, alarms | Monitor panel, `ecg.js`, `twelveLead.js`, `monitorAlarms.js` | ECG, SpO2, NIBP |
| Oxygen supply runs out | App `oxygenSupplyTick` | One cylinder, no stock |
| Visible patient events, arrest warning | `call/patientEvents.js`, `call/monitoring.js` (used by 2D only) | Own `patientSigns.js` |
| Clinical event alert, LLM bystanders and crew lines | `ClinicalEventAlert.jsx`, App tick | Family and partner talk |
| Declare death, AMA wizard | App `declareDeath`, AMA phases, `traumaRules.js` | Refusal only, no death determination |

### Procedures (2D minigames)

| 2D minigame | In 3D |
|---|---|
| Bag-mask | Yes |
| Manual BP | Yes |
| ProcMinigame: suction, OPA, NPA, head tilt, jaw thrust, oxygen | Yes |
| GiveMed | Intranasal naloxone only |
| Device placement (oximeter, ECG, NIBP) | From the ring, no hands-on placement |
| Pupils | Text result only |
| Auscultation (heart and lung sounds) | No |
| Palpation | No |
| Glucometer | No |
| Draw-up | No |
| Hang (fluids, blood, drips) | No |
| Access (IV, IO) | No |
| CPR | No |
| Monitor screen (AED, defib, cardioversion, pacing) | No |
| Bleeding control (pressure, packing, tourniquet) | No |
| Splint | No |
| Airway: laryngoscopy and ETT | Models only |
| SGA | Model only |
| Cric | No |
| Valsalva | No |
| ProcMinigame long tail: needle decompression, chest seal, c-collar, manual c-spine, recovery position, abdominal thrusts, traction, pelvic binder, fundal massage, CPAP, vent, mouth-to-mask, ICD magnet, LUCAS, ultrasound, art line, chest tube, REBOA, PA catheter | No |

### Transport and after the call

| 2D content | Where in 2D | In 3D |
|---|---|---|
| Load modal: driver and riders, crew left behind | App `beginTransport`, `depart` | Cot loading, partner drives |
| Hospital choice (community, trauma, cardiac, stroke) and its scoring | `data/hospitals.js`, `chooseDestination` | One hospital |
| Radio report | App | Draft PR 17 |
| Verbal handoff graded against findings | App handoff phase | Typed handoff, scored only as given |
| Impression picker and diagnosis input (Medicle) | `KitPickers.jsx`, `medicle.js` | Impression is in the call result; no picker game |
| Debrief: outcome, lucky flag, sandbox rating, pay, morale, achievements | App phase `debrief` | Grade and gaps, end-of-shift score |
| Shift summary, off duty screen | App phases | End-of-shift summary |

### Story Mode (Zero-To-Hero)

| 2D content | In 3D |
|---|---|
| Life rules, places, jobs, courses, travel, home, wardrobe, paged shifts | Built, dev page only |
| Phone and its apps | Greyed |
| Shops, dealer, garage, bank panels | Greyed |
| Town, metro and offshore maps | City itself; metro and offshore are trips with no spot |
| Prologue (heat-stroke call, aftermath, library, supervisor class, PATROL briefing, tutorial finale) | None |
| Chapters 1 to 10 visual-novel scenes and story beats | Story scene overlay exists (`lifeHud.js`); chapters not ported |
| Story minigames (CPR, BP) | Resolve as Skip |
| Care home for the transfer calls | None |
| Outdoor PATROL staging | Calls redrawn indoors |
| People at places, home that follows housing | None |
| Relationships overlay and call-a-friend | None |

### Across the game

| 2D content | In 3D |
|---|---|
| Achievements (48), toast and overlay, lifetime stats | None |
| Settings: call speed, first-on-scene chance, crew protocol, procedure assist, sandbox options, scope editor, voice commands, weather, neural voice, local AI | Pause-menu settings: render distance, sound, controls, AI talk |
| Background music | Settings option and in-world radios (immersion work) |
| Save format and autosave | Same `saves.js`; `renderMode` recorded but 2D ignores it |

## Order of work

### Stage 1: foundations (everything else stands on these)

1. **3D front door** (M). A real 3D start: save slots (reuse `saves.js`), mode pick
   (Medical Education, Story Mode), settings, how it works, scope of practice,
   credits, disclaimer and first-run boot screen. Story Mode opens the life mode now
   on the dev page. 2D keeps working from a "Classic 2D" link. Touches
   `RootApp.jsx` and `Sim3dMode.jsx` (PR 18 also edits `Sim3dMode.jsx`, so start
   after it merges). No dependencies.
2. **Call runtime out of `App.jsx`** (XL, split by system). Move the 2D tick's
   systems into `src/call/` as pure modules both games call: crew autonomy and
   protocols, arriving units and command, oxygen supply, scene hazards, monitoring
   and visible events, layperson handoff, scene time limit. 2D keeps calling them,
   so both games share one rule set and 3D does not re-invent them. 3d.md already
   lists this as its last step; doing it early saves porting each system twice.
   Guard with the existing suites plus a 2D golden trace before and after.
3. **Scenario staging from data** (L, then ongoing). Replace the hand-written
   `STAGING` whitelist with staging read from the scenario (setting, posture,
   bystanders), and add the call locations the scenarios need: house, street and
   sidewalk, store, workplace, care home, school, vehicle. Every later scenario
   batch depends on this.
4. **One save, both games** (S). 2D reads `renderMode` and hands 3D saves to 3D;
   both keep the same `g` fields so a save moves either way.

1 and 4 can run side by side now. 2 and 3 can run side by side with each other.

### Stage 2: procedures, in order of how many scenarios each unlocks

Counts are from the 3d.md porting table (of 188 scenarios).

5. **Skin exam and hands-on assessment** (M): skin color, temperature and moisture,
   palpation, pupils as a hands-on look. Unlocks 92.
6. **Auscultation** (M): heart and lung sounds with the existing sound library
   (`data/auscultationSounds.js`). Unlocks 64 and 44.
7. **Drugs** (L): draw-up, route-shaped give (IM, IN, IV push, nebulizer, oral, SL),
   counted stock. Unlocks 64.
8. **Glucometer** (S): unlocks the hypoglycemia calls.
9. **IV, IO and fluids** (L): access, hang, drips. Unlocks 37. Needs drugs.
10. **Cardiac arrest** (XL): CPR as a team cycle, AED, pads, defib, cardioversion,
    pacing, capnography, death determination. Needs the monitor and the partner.
11. **12-lead** (M): placement, print, transmit, receiving-hospital choice.
12. **Trauma** (L): bleeding control and tourniquet, splint, c-collar and manual
    c-spine, chest seal and needle decompression, pelvic binder, traction.
13. **Advanced airway** (L): laryngoscopy and ETT, SGA, cric, CPAP, vent.
14. **Long tail** (M): valsalva, recovery position, abdominal thrusts, fundal massage,
    ICD magnet, LUCAS, ultrasound and the critical-care transfer devices.

Each procedure is its own draft PR. 5, 6, 8 and 12 have no dependency on each other
and can run in parallel; 7 comes before 9; 10 needs 6 and 7.

### Stage 3: the call around the patient

15. **Exposure and clothing** (M): cutting and removing clothes in 3D, the clothing
    lock, shoes. Needs the patient body work.
16. **Crew, command and scope** (L): crew orders with fail odds and hierarchy,
    protocol autonomy, scope of practice and the scope editor, MICN contact, voice
    orders. Needs the call runtime.
17. **Dispatch and finite resources** (L): units from stations, first-on-scene rank,
    ALS, fire and police arriving, call 911 as a layperson, limited items and restock,
    response code. Needs the call runtime; 3d.md has the design (station-based
    dispatch, living city dispatch).
18. **Kit packing** (M): the five bags and pockets as physical items in the
    compartment. Needs dispatch for the station flow.
19. **Extrication** (M): pinned patients, the stair chair model and wiring.
20. **Several hospitals and destination choice** (M): community, trauma, cardiac,
    stroke, with routing and scoring.
21. **Handoff and debrief parity** (M): handoff graded against findings, impression
    and diagnosis picker, Medicle, pay, morale, achievements hook. Comes after the
    radio report and hospital bay work on the 3d.md task.
22. **Death and AMA** (M): declare death, AMA capacity, risks and signature.
23. **Multiple patients and MCI triage** (L): needs child bodies and staging.

### Stage 4: modes and story

24. **Medical Education menu** (M): scenario picker (category, body system, random,
    test patient), level, scope and protocols, partner-may-be-limited, custom
    scenario builder. Needs the front door. The picker grows as Stage 2 opens
    scenarios.
25. **Zero-To-Hero in the app** (S): Story Mode opens life mode from the front door;
    new game runs life path pick and difficulty.
26. **Phone, shops, dealer, garage, bank** (L): the greyed panels as 3D overlays on
    the existing campaign rules.
27. **Care home and outdoor PATROL staging** (M): last transfer call, PATROL
    calls where Chapter 1 puts them. Needs scenario staging.
28. **Prologue and Chapters 1 to 10** (XL, one chapter per PR): visual-novel scenes
    through the 3D story overlay, scripted beats placed in the city, the heat-stroke
    call as a 3D call, story minigames as the real 3D procedures. Needs most of
    Stage 2 for the story minigames.
29. **People at places, housing, relationships** (M).
30. **Tutorial** (M): first-call coachmarks for 3D, consistent with the no
    hand-holding rule (opt-in, off by default).
31. **Achievements** (S): hook the 48 into the 3D call result and shift.
32. **Settings parity** (S): call speed, first-on-scene chance, procedure assist,
    weather, scope editor in the 3D settings.
33. **Co-op** (XL): waits, by owner direction. The shift score is already built for it.

### Stage 5: cut over

34. **Home page opens 3D** (S): "Run a call" goes to 3D once Stages 1 and 4's menus
    land and enough scenarios play. 2D stays reachable as "Classic 2D".
35. **Retire 2D** (owner's call): only after 3D covers a feature and the owner says
    so. Study materials are untouched throughout.

## Parallel work and file ownership

- The 3d.md task owns the call and its UI for now: `game/call3d.js`,
  `call/sceneUi.js`, `call/transport*.js`, `shift/shiftScore.js`, `ui/medicalMenu.js`.
  Its open PRs are 14 (bag-mask oxygen) and 17 (radio report); hospital bay is next.
  The bug-hunt PR 18 edits `Sim3dMode.jsx` and `call3d.js`.
- The airway physiology change owns `src/physio/` and `call/patientRuntime.js`.
- So the items that can start now without touching those files: the front door
  (after PR 18), one save for both games, scenario staging (new module beside
  `scenario3d.js`), and the call runtime extraction (in `src/call/` and `App.jsx`).
- Each item is its own draft PR into `3d-game`, unmerged until the owner says so.
  Pushes stay few, since every push rebuilds the Cloudflare preview.

## Open questions for the owner

- Setup wizard: keep level, scope and protocols as menus, or move them into the
  world (a station board, a supervisor)?
- Chapters: show the visual-novel scenes as overlays in the 3D world (fast), or
  stage every beat as a 3D scene (slow, more immersive)?
- When should the home page button switch to 3D?
