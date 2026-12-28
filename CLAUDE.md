# Proximate: session handoff

Proximate is a browser prehospital-care simulator (React/Vite). Its value rests
on a closed-loop physiology engine in `src/physio/`: a 16-state full-loop
cardiovascular ODE, mechanical respiration, renal/endocrine, metabolic,
coagulation, thermoregulation, neuro, obstetric, and a two-compartment PK/PD
layer. Scenarios are not scripted: the trajectory emerges from the physiology.

`src/education/` (EMT-B study platform: MCQ/SRS, adaptive exam, lectures,
question crowdsourcing) is a separate subsystem that shares no code with the
engine; read its files directly, nothing about it is tracked here.

**Work is tracked in two files at the repo root: `WISHLIST.md` (everything still to
do) and `FEATURES.md` (what is built).** Do not start other to-do or status files.
When something ships, move its line from the first to the second. The user adds ideas
under "New ideas" in `WISHLIST.md`; keep them.

History: older changelogs, bug reports and queue details are in git history.
Background: `docs/design/3d.md` (3D rules and owner decisions; read before 3D work),
`docs/physiology-expansion-plan.md` and `docs/pk_literature_review_brief.md`.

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
  should be removed, not shipped as a placeholder.
- **No hand-holding (user directive, 2026-12-14).** The screen shows only the
  items, the patient, and the player doing the work. Never a button that does a
  step for the player (a "Prep skin", "Place the dressing", "Swap in", "Skip to
  arrival", "Repositioning" task or "Continue" that advances a procedure the
  player should perform). No walkthrough text, numbered steps, sizing or dose
  rules, or "aim for" targets. A hint is opt-in and off by default.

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
- When you defer something, add it to `WISHLIST.md`. When a condition
  ships, remove it from the list at the bottom of that file.
- **A `--nowatch` dev server serves stale modules.** `vite.nowatch.config.mjs`
  does not invalidate on disk changes, so a long-lived one on :5173 showed a
  "TESTERS ONLY" gate and a bottom-center AI toast that no longer exist in
  `src/`. Start a fresh server before any playthrough or UI verification and
  grep the source for any string you are about to report.

## Notes for the next change

- Suites with failures from the full run of 2026-12-21 (134 suites, not investigated):
  `physiologyValidation` 108/8, `mechanismWiring` 804/11, `verifyTemplateBuckets` (2),
  `verifyZth2Monitor`, `verifyZth2Targets`, `verifyZth2Trace`. Engine files changed
  before those runs (`git diff 0e63025 -- src/physio`): check those first.
- `pat.spo2` is gone. The pulse oximeter reading is derived in `vitals()` from `sao2`
  plus the dyshemoglobin offsets.
- `src/clothing.js` (patient exposure gate) and `src/campaign/clothing.js` (life-sim
  wardrobe) are different modules; `verifyClothing.mjs` tests only the second.
- Scenario patient sex comes from `scenarioSex()`. Sandbox `scen:"custom"` resolves
  through `buildCustomScenario`. The full-loop ODE warms up 10 s at init.
- 3D: code in `src/sim3d/`, shared call runtime in `src/call/`, dialogue and voice in
  `src/dialogue/`, dev page `/sim3d-pad.html`. Physics is stepped only by the page's
  fixed loop (`scene.physicsEnabled = false`). `verifyBvmScene` is flaky on a busy
  machine. The old cel look is kept at `render/toon.cel.js.bak`.
