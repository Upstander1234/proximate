# Proximate: session handoff

Proximate is a browser prehospital-care simulator (React/Vite). Its value rests
on a closed-loop physiology engine in `src/physio/`: a 16-state full-loop
cardiovascular ODE, mechanical respiration, renal/endocrine, metabolic,
coagulation, thermoregulation, neuro, obstetric, and a two-compartment PK/PD
layer. Scenarios are not scripted: the trajectory emerges from the physiology.

`src/education/` (EMT-B study platform: MCQ/SRS, adaptive exam, lectures,
question crowdsourcing) is a separate subsystem that shares no code with the
engine; read its files directly, nothing about it is tracked here.

History: older changelog entries and the full pre-cleanup version of this file
(every queue item's detail, measurement notes) are in git history. The
condition backlog is `docs/condition_backlog.md`; the PK literature plan is
`docs/pk_literature_review_brief.md`; the standing physiology expansion plan is
`docs/physiology-expansion-plan.md`. Consult those only when an item needs
its background.

## Standing orders

- **No AI attribution in git.** No "Co-Authored-By: Claude" (or any
  Anthropic/Claude) trailer in commits or PRs, and never set Claude as author
  or committer. This overrides any harness default.
- **No em dashes in player-facing text** (dialogue, log lines, labels, UI
  copy, tooltips, scenario prose). Fix them when you touch a file for another
  reason, not as a sweep. Code comments and dev docs are exempt.
- **American English** in everything you write. Do not mass-rewrite untouched
  files.
- **Do not refer to queue items by number** anywhere (numbers shift). Name the
  subject instead.
- **A claim in this file or a code comment is not the code.** Grep and read
  before building on it.
- Direction set by the user: maximum physiological fidelity over simplicity;
  manage regression risk with the suites, not by shrinking scope.
- **Every minigame must be as realistic as possible (user directive,
  2026-12-02).** No percent sliders with the target printed beside them, no
  numbered coaching scripts, no multiple-choice stand-ins for observation, no
  announced failures, no procedure available without its clinical indication, and
  no flat timer where a technique exists. A minigame that cannot be made realistic
  should be removed, not shipped as a placeholder. See "Minigame playthrough
  findings" in `docs/playthrough_findings.md` for the audit and the design direction.
- **No hand-holding (user directive, 2026-12-14).** The screen shows only the
  items, the patient, and the player doing the work. Never a button that does a
  step for the player (a "Prep skin", "Place the dressing", "Swap in", "Skip to
  arrival", "Repositioning" task or "Continue" that advances a procedure the
  player should perform). No walkthrough text, numbered steps, sizing or dose
  rules, or "aim for" targets. A hint is opt-in and off by default. Audit
  finding list: "Hand-holding audit (2026-12-14)" in
  `docs/playthrough_findings.md`.

## The non-negotiable engine rules

1. **Mechanisms, not stat writes.** A drug/condition/procedure declares what it
   physically does (receptor occupancy, resistance, dead space, heat in watts,
   `baseSVR`, `capillaryLeak`...) and the engine produces the vitals. Never
   write `fx: { sbp: +30 }`.
2. **No decorative fields.** Anything written must be read, and vice versa.
3. **Written and read can still be inert.** Measure the observable at the far
   end of the chain, not the field you just wrote.
4. **Identify numbers, do not tune them.** Every coefficient traces to a
   documented observable; write the fact and the measurement in the comment.
   No anchor: say so. Prefer the engine's own existing thresholds to new ones.
5. Assertions are two-sided (fires when it should, silent when it should not).
   Stochastic assertions use repeated trials (`assertMostTrials`).

## Architecture you must know

- **The full-loop ODE is authoritative.** A lumped model computes SV/EDV/ESV,
  then `updateFullLoopODE` overwrites them. A fix applied only to the lumped
  model is invisible; check the publish block in `updateCardiovascular`.
- **Per-substep order** (`Patient.update`, `patient.js`, after
  `applyProcedures`/`updateDrugs`): hemorrhage, hemolysis, fluid shifts, hb/hct,
  inflammation, pain sensitization, autonomic, venous return, cardiovascular,
  ventilation, gas exchange, metabolism, renal/endocrine, electrolytes,
  acid-base, temperature, coagulation, organ injury, cerebral, rhythm,
  mortality. Reading something produced later means a one-tick lag. A
  non-finite result rolls the substep back. `MAX_TICK` is 1 minute.
- **The game ticks `dt = 0.1 * speed` seconds** (`App.jsx`). Every suite steps
  >= 1 s, so tick-size bugs are invisible to them (see bug A history below).
- `pat.atp` is myocardial energy; `pat.energyFailure` is the whole-body
  oxidative deficit. Do not merge them.
- Seizures (`pat.seizing`) are derived in `neuro.js` from drug toxicity plus
  glucose/sodium/eclampsia; conditions run `progress()` before `updateDrugs()`
  resets `seizureDrive`, so a condition cannot write it.
- PK: organ-dependent clearance (`renalFrac`, `flowIndependent`), Gaddum
  competitive antagonism (naloxone), Emax computed once per drug id (or per
  `molecule`) from summed concentration, per-drug `keo`, desensitization
  pools (`gabaDesens`/`opioidDesens`/`beta2Desens`). Doses are in mg; a drawn
  amount (`d.amount`) is authoritative.
- `fio2` cannot drive hypoxia from a script (`pk.js` floors at room air). Use
  `rhythm = "asystole"` or `shuntFraction`.
- **Dialogue is one-way from physiology.** `dialogue/emotionalState.js` is
  computed per dialogue request; physiology must never read it (use the
  physio-native `pat.agitation`). Local LLM (WebGPU web-llm, WASM fallback,
  then template, then deterministic) may never control the simulation.
- **Mortality is a pure observer.** Nothing in `physio/` gates on
  `deathCause`. `outcomeReport(s)` is debrief-only, never exposed in
  `vitals()`/`roster()`.
- Per-patient traits (`baroreflexGain`, `metabolicRate`, `painSensitivity`,
  `vascularReactivity`, `renalReserve`, `pulmonaryReserve`,
  `fluidKinetics`, `hemorrhageVagalSusceptibility`) are drawn at
  construction. Any test comparing two patients must pin them
  (`pinTraitsNeutral()`).
- Front end: `App.jsx` holds game state `g` (`blank()` defaults, `CARRY` for
  fields that survive resets). Preserve save compatibility. Dev hooks:
  `window.__proximateTestSetState`/`__proximateTestGetState`. Career (Zero-To-Hero),
  Story Mode, Co-op and Medical Simulation are all public (the tester gate and
  the Master of Your Scope mode were removed 2026-12-01; old `learningMode:
  "mos"` saves still run the manual setup wizard).
- New art/audio assets get a spec `.md` under `src/assets/<category>/` first.

## Known bugs from the 2026-12-22 click-through (not fixed)

- **3D character: black patches on the chest.** Two dark vertical slivers show
  through the default T-shirt on Body A (character screen, "T-shirt and
  jeans"), seen 2026-12-22 on `3d-game` at `b372fcd`. Likely the charcoal base
  layer poking through the shirt (inferred, not confirmed). Also present before
  `5b7b404`, so the shoulder fix did not cause it; the introducing commit is not
  identified. Repro: home, "3D call (early preview)", look at the torso.

Story Mode and question bank (tester click-through, 2026-12-22, `3d-game` at
`b372fcd`). Each seen once by the tester unless noted.

- **HIGH: Story Mode progress is lost on reload.** Reaching the hub, eating,
  waiting and reloading returns to the school choice, and the save card reads
  "UNNAMED". The code agrees: `App.jsx` writes the save at story creation,
  after calls and shifts, and every 5 minutes, not on hub actions or character
  creation. Fix direction: save after each hub action.
- The day 1 cardiac arrest at the Corner Diner has no CPR or 911 step; the
  scene ends and nothing is logged.
- The clock stays at 07:00 while narration says "By noon".
- On Easy, the Eat card says $12 but charges $8.40 (difficulty cost multiplier
  not applied to the label).
- Money shows one decimal ("$291.6").
- Intro captions are hard to read; the character sprite overlaps dialogue boxes
  and action cards.
- "Submit a Medicdle" reads like a typo and Medicdle is never explained.
- Phone size: the question bank tab row clips the last tab.
- Go out map labels overlap each other and the markers.

Simulator ("Go on shift") and phone layout (same click-through):

- Transport destinations: all four choices, including "Nearest Community
  Hospital, General ED, no specialty team", resolve to the same "Northwood
  Heights Community Hospital, Trauma Level III, Primary Stroke, STEMI", with
  different ETAs for the one hospital (screenshot checked).
- Crew auto-gave olanzapine 10 mg ODT to a confused, barely responsive patient
  with no player order, and the debrief listed it under the player's GIVEN.
  That it lowered the "Within scope" score is inferred. Seen once.
- The call screen reflows as the crew panel grows and shrinks, so buttons move
  under the pointer and clicks land on the wrong control.
- Phone (390x844): the boot/title "PROXIMATE" wordmark is clipped at both edges,
  and the boot "Audio" row overlaps its description.
- Low-contrast grey text (boot tagline, destination descriptions, gear-up
  section labels).
- Em dashes in player-facing text (dispatch, crew task lines, destinations,
  boot rows, debrief).

## Physiology debug console

F12, Console: `proximate.help()`, `proximate.vitals()`, `proximate.watch(5)`,
`proximate.all()`. Works in the 2D game and the 3D call, production builds
included (`src/debug/physioDebug.js`). Read only; it must not call `vitals()`.

## Verification

Suites live in `src/scripts/`. Run them sequentially, in the background,
redirecting to a file (never pipe through `tail`). Diff the failure SET
against the baseline, not the count. A truncated run is not a pass.

| suite | last known result | notes |
|---|---|---|
| `mechanismWiring.mjs` | 779 passed / 8 failed (2026-10-29) | known flakes: BVM trio, `vo2Demand` rounding, secondary hyperkalemia (k~5.9), torsades self-termination, PAC blip stat, tracheostomy vt margin, hypothermia rewarming. Takes 2+ h; finish a partial run with `mwSections.mjs`. |
| `scenarioSweep.mjs` | 188 scenarios, 24.3M checks, **0 failed** (2026-12-01) | the 935 `rvEdv/rvEsv/rvSv/rvEf/pvrWood` failures are GONE: the queue item V2-25 republish from the full-loop ODE fixed them and this table was stale. New `pat.*` fields go in its REQUIRED/NON_NEGATIVE lists. |
| `physiologyValidation.mjs` | 114/115 | the midazolam moderate-seizure row is documented. `--section=NAME`, `--list`, `--stream`, `--fast`. |
| `verifyRestingState.mjs` / `verifyFluidKinetics.mjs` / `verifyHemorrhageReflexes.mjs` | 47/47, 22/22, 19/19 | |
| `renalValidation`, `arrhythmiaEfficacy`, `pkAudit`, `curveDrugAudit`, `pregnancyBenchmark` | 28/28, 3/3, clean, clean, 10-12/16 | `conservationAudit` still fails (known). |
| `verifyScenarioProse.mjs` / `verifyPatientExposure.mjs` | 15/15, 60/60 (2026-12-01) | new. Prose-vs-physiology gate for visible-hypoxia claims; the patient clothing/exposure lock (`src/clothing.js`, previously untested). Both are fast and pure-logic apart from the prose suite's 7 scenario runs. |
| `npx eslint src` / `npx vite build` | **clean** / clean (chunk-size warning) | the 3 `App.jsx` react-refresh errors are fixed: `vnLineChange`/`blank`/`carry` were exported but imported nowhere. |

The 2026-10-20 PK re-anchoring (lidocaine, diltiazem, metoprolol, amiodarone,
naloxone) was probe-verified only; a fresh full run is owed.

Front-end work has no suite: use `vite build`, `eslint`, the Playwright scripts
in `tools/browser/` (`PROXIMATE_CHROMIUM` env var for a preinstalled browser),
and run the dev server with file watching off if anything else writes into the
tree (`vite.nowatch.config.mjs`).

## Hard-won lessons (short form)

- **Never reconstruct what the engine computes.** Instrument the site with a
  temporary `pat._dbgX`, run ~10 ticks, print, strip it. An invalid scenario
  key silently yields a healthy default patient: enumerate real keys
  (`Object.keys(SCEN)`). If your probe disagrees with the suite, the probe is
  wrong until proven otherwise; copy the suite's helpers verbatim.
- If a correct mechanism makes a benchmark worse, keep it and trace upstream.
- A passing suite proves nothing about a path it does not walk; ask which
  suite would catch your change if it were wrong.
- A clamp rail being hit usually reports a defect elsewhere.
- Check a fixture's time horizon before its ranges.
- When two documented constraints cannot both be met by tuning, a mechanism is
  missing.
- Calibrate thresholds against measured engine ranges, not literature units.
- A treatment with the wrong sign may be fighting a shared upstream variable.
- Adding a receptor to a curve drug means adding it to `curveDrugAudit`.
- When you defer something, add it to the queue below. When a condition
  ships, remove it from `docs/condition_backlog.md`.
- **A `--nowatch` dev server serves stale modules.** `vite.nowatch.config.mjs`
  does not invalidate on disk changes, so a long-lived one on :5173 showed a
  "TESTERS ONLY" gate and a bottom-center AI toast that no longer exist in
  `src/`. Start a fresh server before any playthrough or UI verification and
  grep the source for any string you are about to report.

## Open bugs

Fixed 2026-12-01 (A-AB batch); regression checks are
`src/scripts/verifyTickSize.mjs` (dt=0.1 vs dt=1, 182 scenarios) and
`tools/browser/verifyOpenBugsDec2026.mjs` (I, A, C, B, L, P, Q, W). Still open:

- **Supine hypotensive syndrome comes out backwards in the mother.** Found
  2026-12-23 while giving `s.supine` a producer (3D posture, PR 9). The preload
  limb is right: compression raises `venousResistance` 0.11 to 0.24, drops CVP
  5.2 to 2.0 and stroke volume 63 to 58. The reflex then answers with +18 bpm
  and +80 dyn of SVR and more than erases it, so mean pressure RISES 110 to 132
  when a severe preeclamptic is laid flat. The fetal limb is correct and strong
  (fetal DO2 1.05 to 0.27, FHR 140 to 69), so the teaching survives on that
  side. This is the reflex gain and pressor slope already tracked in the queue
  (realism plan step 3; measured reflex HR slope about 4 to 5x under the
  0.9-1.2 bpm/mmHg target), seen from the preload direction. Engine-wide: wants
  its own batch with the full suite behind it, not a coefficient nudge.
- **O.** AI-download pill overlaps other UI; the response-screen "Don PPE"
  button keeps moving. Not yet reproduced in a script.
- **3D street things pop in close.** Trees, lamps, parked cars and facade trim appear about
  150 m ahead (`STREET_ON`, `DETAIL_ON` in `world/buildWorld.js`) while buildings reach the
  render distance. Drawing them farther costs frame rate; measure on a real GPU and a phone first.
- Unrecognized esophageal intubation is scored as a plain failed attempt.
  (Gastric insufflation itself is modeled as of 2026-12-23, `src/physio/gastric.js`:
  over-bagging an unprotected airway fills the stomach, splints the diaphragm and
  comes back up. A tube in the esophagus is still only a failed attempt.)
- **Suite failures from the full run of 2026-12-21 (134 suites, not yet
  investigated; fix later).** `physiologyValidation` 108/8 (was 114/1): lidocaine
  toxic-level seizure, oxygen demand, myocardial depression and conduction block;
  midazolam and magnesium seizure suppression; a drug's SVR and systolic rise.
  `mechanismWiring` 804/11 (was 779/8): new-looking are croup paCO2, severe ICP
  Cushing pressor and vagal responses (FIXED 2026-12-23: the reflex was driven
  by perfusion pressure alone, so raising the pressure cancelled it, and the
  block never pinned its traits; see docs/design/3d.md), midazolam heart rate;
  others partly known
  flakes. Also `verifyTemplateBuckets` (2), `verifyZth2Monitor`,
  `verifyZth2Targets`, `verifyZth2Trace`. `conservationAudit` is the known one.
  `scenarioSweep` 188/0. Engine files changed before these runs
  (`git diff 0e63025 -- src/physio`): check those first.

### 3D bug hunt (2026-12-22): open items

From a cloud test run and a code hunt on `3d-game`. No browser could run in that
environment, so everything below was found by reading code and running the Node suites.
The quick fixes from the same pass are listed after the open items.

- **Missing-file (404) errors from the test run: not reproduced.** The run's scripts did
  not log URLs. Every path the 3D code builds exists in `public/`: the player, patient and
  person models, all 22 hair files, every outfit in `MORE_INDEX` for both bodies, the
  furniture, traffic and ambulance models, the PBR sets, the HDR and sky, the glove hand,
  and all 537 files in `avatars/wardrobe/index.json`; so do the fixed paths in
  `src/assets.js`. Not checked: the 2D paths built from combinations (portraits
  `${role}_${gender}_${v}`, the player layer files). Repro: run any browser check with a
  `page.on("response")` that prints `url` and `status` for each 404. Severity: unknown.
- **Root-relative asset URLs in `src/sim3d/`.** `/models/...`, `/textures/pbr/`,
  `/avatars/...` ignore Vite's `base: "./"`, unlike `src/assets.js` and
  `sim3d/audio/music.js`, which use `import.meta.env.BASE_URL`. Fine at a domain root
  (Cloudflare), every 3D model 404s when the build is served from a subpath (an itch.io
  upload). Touches about a dozen files; do it when the 3D build ships anywhere but a root.
  Severity: high for a subpath release, none today.
- **Browser checks updated but not run.** `tools/browser/verify3dMode.mjs`,
  `verifyBvmScene.mjs`, `verifySliceScene.mjs` and `verifyBpScene.mjs` were rewritten for
  the grouped medical menu and the app's character screen; run them on a machine with a
  browser. Any other browser check that slides straight onto a patient action id is stale
  the same way (the action now sits inside its group, `groupOf()` in
  `src/sim3d/ui/medicalMenu.js`). Severity: medium (the checks, not the game).
- **The ring's redraw-loop fix is unverified in a browser** (`src/sim3d/ui/interact.js`
  `highlight()`, below). Watch for a pinned ring that ignores clicks, or a sub-entry that
  stops lighting up. Severity: medium if it regressed.
- **`verifyFillLots`: a Tokyo lane frontage is 75% built** (125.7 of 167.0 m, the check
  wants 80%). City generation, `src/sim3d/world/maps/fillLots.js`. Repro:
  `node src/scripts/verifyFillLots.mjs`. Severity: low.
- **The walk-up always puts its street door mid +x** and ignores the door `doors.js`
  plans (`interiorLayout` in `src/sim3d/world/interiors.js`). Only the call address is a
  walk-up today and it keeps its door, so nothing breaks; a walk-up placed with a
  neighbor against +x would get a door into that neighbor's wall. Severity: low.
- **Stray files at the repo root:** `CLAUDE.md.bak`, `_tmp_find_sections.mjs`,
  `find_sections.mjs`, `lint_before.txt`, `temp/verify_f8.ps1`. Left for the owner to
  delete. Severity: none.

Fixed in the same pass (draft PR into `3d-game`):
- `verifyHandsMoves.mjs` crashed: it predated the naloxone carton steps (open, out).
- `verifyDoorAccess.mjs` and `verifyFacades.mjs` crashed: the walk-up layout published
  no `layout.streetDoor`, which `buildWorld.js` (signs, shop aprons) reads without a
  fallback. It now publishes `{ side: "px", at: 0 }`.
- `verify3dMode.mjs` timed out after 180 s: it waited for the HUD's "mph" line, which
  `call3d.js` writes only with the dev bridge, and never got past the first-play
  character screen. It now presses Start and waits for the loading line to go.
- The bag-mask, slice and BP browser checks looked for `ox`, `bvm`, `cuff` and the rest on
  the ring itself; since the grouped menu they sit inside their group, and the menu comes
  back on its own after an action, so a new hold must start from Escape.
- Indoors in the walk-up the street was heard twice: `ambient.js` kept the full outdoor
  street bed and traffic while `roomTone.js` played the street through the glass.
  `ambient.update` now takes `indoors` (0 to 1) and drops the outdoor beds by it; the
  room tone also goes through the mixer's ambience bus instead of straight to the output.
- The interaction ring redrew itself every time a fresh pill appeared under a still
  mouse (draw replaces every button, the new one gets its own pointerenter), which can
  swap the button out between press and release and lose a click on a pinned ring.
  `highlight()` now skips the redraw when nothing changed.
- In the app the empty dev HUD box stayed in the bottom-left corner after loading; it is
  hidden once the scene is up.
- `npm run lint` (`eslint .`) failed with 2,638 errors, all in `public/spacedlab`, a synced
  copy of another app; it is now ignored. `npx eslint src` was already clean.
- An empty tracked file named `07:00` at the root is gone (a colon in a file name
  cannot be checked out on Windows).

### Playthrough findings and audits: `docs/playthrough_findings.md`

Read the matching section before touching any of these areas. Sections:

- Physician playthrough (2026-12-01): Crew tab slowdown, modals, unmeasured-vitals leaks, coaching text.
- Minigame findings (2026-12-01): dead manual-BP gate, no indication gating, printed-target sliders, design direction.
- Whole-game bug hunt (2026-12-01): no crash screen, unrounded glucose, gendered lines, local AI quality, crew orders hitting the wrong limb.
- Medical Simulation clickthrough (2026-12-14), eight passes: crew shocks awake patients, minigame interruptions, narrative ahead of state, no chest seal in the physician menu.
- Hand-holding audit (2026-12-14): what to remove and what to keep.
- Zero-To-Hero / life-sim bug reports (2026-12-02): wardrobe, conduct, visual audit.
- Story mode playthrough (2026-12-17): story clock frozen, scripted CPR outcome, inert stamina.

Two engine/front-end notes from this batch. `pat.spo2` is **gone**: it was
assigned once in the `Patient` constructor and never written again, so it read
98 forever (including at `sao2` 3% in respiratory arrest) and had zero readers.
The pulse-oximeter READING is derived in `vitals()` from `sao2` plus the
dyshemoglobin offsets, and that is the only place to get it. Also:
`src/clothing.js` (the patient exposure gate) and `src/campaign/clothing.js`
(the life-sim wardrobe) are different modules, and `verifyClothing.mjs` tests
only the second one, which is why the first had no coverage until now.

Notes from that batch: scenario patient sex comes from `scenarioSex()`
(`gender:`/`sex:`/`pronouns`; before this every scenario patient was male);
Sandbox `scen:"custom"` resolves through `buildCustomScenario`; the full-loop
ODE warms up 10 s at init and seeds its peak window, so tick 1 is on the limit
cycle (without it, MAP read ~50 for 5 s at scene start).

## Delegation pipeline

Claude writes briefs and reviews; workers (Cline free models, Copilot CLI,
local llama) write the code. Primary tool: `tools/delegate/delegate.sh`
(see its README: run/retry/recheck/show/apply, isolated worktrees seeded with
the current tree, recorded checks). `tools/llm/delegate.py --agentic` is a
lighter sandbox variant (diffs land in `tools/llm/drafts/`). Nothing is
applied automatically: read every diff and rerun the checks. llama on port
8081 is shared with other sessions: check RAM/swap first.

## Open work queue (condensed, roughly by priority)

Full background for each is in git history; search it by subject.

**Front end / gameplay**
- QA inventory decisions of 2026-12-15 (statuses, the investigations of the arrest
  banner versus monitor pulse, unmounted code, placeholder strings, the seven
  condition-less scenarios, thrift rack and clothing questions, dispatch caller
  and handoff scoring designs, and the implementation order that accounts for
  the 3D transition) are in `docs/design/qa_decisions_2026-12-15.md`. Read it
  before touching travel, maps, destinations, dispatch or handoff.
- **3D game (current main line of work; 2D is being phased out).** Plan, what is
  left and the owner's tasks: `docs/design/3d.md` (read it first). Code in `src/sim3d/`, shared
  call runtime in `src/call/`, conversation and voice in `src/dialogue/`. Dev page
  `/sim3d-pad.html`. Built and not to be redone: city map with enterable buildings
  and stairs, traffic, pedestrians, dispatch, driving, on-foot player, cot and
  compartment, partner (drive, crew orders, talk and plans), history taking (scripted
  first, optional model; scripted answers never add clinical facts), voice in and out,
  hold-key interaction ring, pause menu and settings, minimap, four scenarios, BVM,
  manual BP, 3D monitor, people and hands animation, transport, handoff, debrief.
  The city is 100 km^2 (2026-12-21): the old core (`world/maps/cityMap.js`, ids unchanged)
  plus `region.js` (districts, geography), `skeleton.js` (roads, bridges, rail),
  `sites.js` (stations, hospitals) and `fillRegion.js` (kit lots), all added after the
  core; `buildWorld` loads it in 240 m chunks round the player. Checks: `verifyRegion`,
  `verifyRoadSkeleton`, `verifySites`, `verifyFacades` (building detail, `world/facades.js`), `verifyDoorAccess` (every building has a street door you can walk to, `world/doors.js`),
  `tools/browser/measureCity3d.mjs`; pictures without a browser: `tools/cityRender/`.
  Art direction: photorealism (owner decided 2026-12-21; we model everything in-house that we can); first pass is lighting and materials
  (`render/photoreal.js`; the cel version is kept at
  `render/toon.cel.js.bak`). ACM-E assets are reference only.
  Traps: physics is stepped only by the page's fixed loop
  (`scene.physicsEnabled = false`); a `--nowatch` server serves stale files after
  edits, so restart it; `verifyBvmScene` is flaky on a busy machine.
  Checks: `src/scripts/verify*.mjs` and `tools/browser/verify*.mjs`.
- **Voice lines: cache a large library of premade lines** (user direction,
  2026-12-14). Kokoro-82M (`src/dialogue/neuralTts.js`) measured in headless
  Chromium on an M4 Pro: single-threaded WASM (today's default) generates at
  about 1.5x real time (a 13 s dispatch takes 20 s); cross-origin isolated
  (multithreaded) about 0.73x (9.5 s), model load 1.1 s from cache. Slower
  machines will be 2-4x worse. So: pre-render every fixed line (dispatch
  phrases, unit ids, numbers, acknowledgments, crew callouts, common patient
  answers) offline in Node and ship them as audio; generate live only the
  variable parts (addresses, names), sentence by sentence, playing each while
  the next renders. Isolation is opt-in (`PROXIMATE_COI=1` in `vite.config.js`)
  because COOP same-origin breaks Firebase `signInWithPopup` in
  `src/education/auth.js`; deciding it for production (itch.io has a
  SharedArrayBuffer option) needs that sign-in moved to a redirect first.
  Radio realism comes mostly from a Web Audio chain (300-3000 Hz band-pass,
  compression, squelch tail, key-up click, static).
- ACM-E-style medical UI (operator's stated target): unified Medical Menu
  (category icons, anatomical figure, Overview, Activity Log, Quick View)
  and full-screen drag-and-drop minigames. Study and gap table:
  `docs/design/3d.md`.
- Local LLM dialogue: shipped through WebGPU/WASM tiers, boot screen,
  caching, settings toggle, ready notice, emotional state, bystanders. Open:
  headless test harness cannot reach WebGPU (`driver.mjs` needs a
  channel/headed option); per-word personality phrasing; voice input path.
- Medical Simulation priorities (operator's list): core loop polish,
  procedure gameplay, assessment depth, dynamic patients, finite dispatch and
  resource simulation (stations, units, travel time on `mapGraph.js`), scene
  composition by incident type, independently arriving crews, audio,
  automated loop tests, replayability, accessibility, performance.
- Procedure gameplay: equipment selection (IV gauge with real flow
  consequence), new procedure minigames only after existing ones are solid;
  minigame physiology hooks (BVM gastric insufflation, tourniquet
  venous/arterial, needle-decompression injury, glucometer technique bias,
  device errors distorting the monitor, pediatric CPR depth/pads).
- Breadth bug-hunt: destructive actions (declare death, AMA, abandon call) and
  the remaining ~139 scenarios are untested.
- Live-physiology exam text: `probes.opqrst/sample/history` never audited;
  `palp/abdo` waits on a per-region pain model.
- Zero-To-Hero campaign: every chapter wired, every line of dialogue is a
  placeholder; moving it into the 3D city is planned and started in
  `docs/design/zth3d.md` (check `verifyLife3d.mjs`); 3D rendering for the solo prologue (render pref is store-only);
  `g.serviceCommitment` has no consumer; exams are stat rolls, not scenario
  batteries; Ch.4 funding-cut windows for Ch.2/3 unbuilt.
- Zero-To-Hero click-test leftovers (`docs/bugreports/zth_clicktest_2026-12-14.md`,
  the rest fixed 2026-12-14, `verifyZth*.mjs`): design work on the opening cardiac
  arrest being a text choice, BP by text choice, First Aid taught only by
  multiple choice, multi-hour activities resolving instantly; small items on
  dispatch address/weather flavor, no leg exam or splint/ice for the ankle, the
  shoe fumble message replacing limb status, VN overlays, map label overlap,
  near-duplicate place names, and debrief SpO2 without an oximeter.
- `tools/delegate/delegate.sh`: concurrent runs can fail `git stash create`
  silently and seed a worktree from HEAD without the uncommitted changes.
- MCI: real multi-unit transport; active-shooter and rectal-FB scenarios.
- Co-op: real simultaneous-edit merging (today last-write-wins).
- Relationships: on-shift micro-interactions, 8 unbuilt relationship ids,
  quiet-moment scene, partner-change morale; crew member quits temporarily;
  reputation consumers.
- Interpreter/language-barrier mechanic; lore/character depth.
- Protocols: port `national.js` baseline monitoring rules to LA County and San
  Diego; verify them in a live call; missing drugs (charcoal, NAC, verapamil,
  procainamide, steroids, pralidoxime, hydromorphone, thiosulfate, KI,
  antipsychotics, labetalol/hydralazine/nifedipine).
- Draw-up/drip: real doses shipped; browser check for wrong-concentration
  vials still missing.

- IM needle angle and nebulizer oxygen flow both reuse the syringe-plunger
  drag (`SyringeDrag`, max 180/15), which is a slider in disguise. The IM step
  needs a drawn needle and skin that the player angles and inserts; the
  nebulizer needs a flowmeter with a knob and a float ball.

**Physiology engine**
- All physiology engine work, including the open defect list, now lives in
  `docs/physiology-expansion-plan.md`. It carries the tiers, the order to build
  them in, the per-mechanism note on what is already in the engine, and the
  sources. Add new physiology items there, not here.
