# Proximate audit (non-physiology) on 3d-game, 2026-12-30

Basis: `Upstander1234/proximate`, branch `3d-game` at `06a39c5` (1009 commits ahead of `master`
`0e63025`). The first audit in this operation was made against the stale `master` tree (old 2D,
React + Vite + Three.js) and was discarded. Everything below is re-checked against `3d-game`:
Babylon.js 9 (`@babylonjs/core`, `@babylonjs/loaders`, `@babylonjs/havok`), React 19, Vite 8,
Babylon physics, a 3D city (`src/sim3d/`, 345 files), shared call runtime (`src/call/`), a full
dispatch center (`src/dispatch/`, 41 files), shared incident state (`src/incident/`), Cloudflare
Worker (`worker/`), and the study platform (`src/education/`).

Authoritative backlog: `WISHLIST.md` and `FEATURES.md` at the repo root (per CLAUDE.md). This
folder is the coordinator's audit, registry and dashboard; it does not replace those two files.

## 1. Documentation conflicts (reported, not silently dropped)

- The brief asked for `CLAUDE.md`, `features.md` and `wishlist.md`. On `3d-game` the latter two are
  `FEATURES.md` and `WISHLIST.md` (upper case); both exist and were read. `AGENTS.md` does not
  exist on `3d-game`.
- CLAUDE.md says work is tracked only in WISHLIST.md and FEATURES.md. The owner asked for this
  registry to be kept, so `docs/development/` holds audit, boundaries, ownership, registry and
  dashboard; shipped items still belong in FEATURES.md and must leave WISHLIST.md.
- CLAUDE.md's "3 App.jsx react-refresh errors" note is stale: `npx eslint src` is clean on 3d-game.
- Stack changed from the first audit: Babylon.js (not Three.js), `src/physio` has 25 files, the old
  2D App is still present (`src/App.jsx`, 10,184 lines) and still owns several overlays, the
  dispatch center, education, campaign and parts of the call, while the 3D game runs through
  `src/sim3d/`.
- Playwright scripts need `PROXIMATE_CHROMIUM`; no Chromium exists in this container.

## 2. Measured baseline on 3d-game 06a39c5

- `npx vite build`: exit 0 in about 14 s (model compression step: 466 models, 702 MB to 301 MB).
  Entry `index-*.js` 465.60 kB (gzip 122.28 kB); `App-*.js` 6,502.80 kB (gzip 1,679.15 kB);
  `lib-*.js` 6,043.26 kB; `toon-*.js` 4,403.77 kB; `StartMenu3d` 61 kB lazy. `RootApp` statically
  imported `App.jsx` and `EducationApp.jsx`.
- `npx eslint src`: exit 0, 0 errors, 0 warnings.
- No `npm test`, no `.github/` CI. `src/scripts` has 271 files (about 240 verify scripts),
  `tools/browser` 166 Playwright scripts run by hand.
- Plain-node checks (read-only audit, 23 scripts): 21 pass. `auditActivityRefs.mjs` crashes with
  `TypeError` at `src/campaign/content/campus.js:469` (`campus.schedule` undefined; same at :494);
  `verifyTemplateBuckets` is flaky (random sample: 15/0, 14/1, 13/2 on identical code).
- Dispatch node tests pass: `verifyDispatch` 47/0, `verifyDispatchCaller` 81/0,
  `verifyDispatchCalls` 42/0, `verifyDispatchResources` 26/0, `verifyDispatchRadio` 65/0,
  `verifyDispatchSave` 36/0, `verifyDispatchUi` 13/0. Note: several of these transitively import
  physiology modules, so they are excluded from `npm test` and were only run during analysis.

## 3. Audit by owned area (A working, B incomplete, C simplistic, D partial, E missing, F refactor, G new)

### 1 Dispatch and CAD (source: `src/dispatch/**`, `src/incident/domains/dispatch.js`)
- A: incident record; phone ring/answer/hold/hang-up; call linking; dispatch, assign/send, out of
  service, mutual aid, radio, map-graph drive/ETA with closures and weather, recommendations,
  coverage, timeline, save/resume; 3D comms room and workstation UI.
- E: reopen a closed incident (only `close()` existed); duplicate-call suggestions; end-of-shift
  report (response times, workload, shortages); desk notes outside an incident; new-shift options
  (start hour, weather, pace) are accepted by the session but the UI always uses defaults;
  text-to-911 and silent/open-line callers; repeat-caller records across shifts; hospital status
  board and diversion; incident search and closed history; radio channels (agency, mutual aid,
  unit-to-unit, congestion, Mayday); desk-to-3D-call link.
- B: crews request only paramedic unit, engine or police; no extra transport, special equipment,
  new destination or self-initiated findings.
- Wave-1 work done on this branch: reopen, duplicate suggestions, shift summary (DSP-101..103).

### 2 Communications (source: `src/dispatch/caller/**`, `src/dispatch/radio/**`, `src/dialogue/**`)
- A: typed free-text caller interview with relation, temperament, knowledge, misreads, wrong house
  number corrected later, needs-asking-twice, hang-up on hold, callback, prank callers,
  deterioration updates, pre-arrival instructions; radio replies and cloud/local/template/deterministic
  dialogue tiers; 3D call radio reports.
- E: skill and panic levels already partly modeled but no text-only caller; how the dispatcher
  speaks (calm vs shouting) does not change responses; radio claims judged by keywords only.
- B: callers exist per shift only (no records across shifts).

### 6 EMS equipment (source: `src/call/hands.js`, `src/call/crewTask.js`, `src/data/loadout.js`, `src/sim3d/equipment/**`)
- A: hands-on 3D procedures, kit bags and weight, finite stock (`CONSUMES_STOCK`), loadout and
  restock, monitor, cot, stair chair model.
- B defects verified in code: multi-route drug actions (`fentanyl@IV`) never decrement stock
  (`App.jsx:1885`, `:3262`, `hands.js:12,41`); crew-directed `t.dose` tasks never check or consume
  stock (`crewTask.js` ~245-265).
- D/E (WISHLIST): expiry dates, checks, faults, station supply orders, restock/clean before clear.

### 7 Patient care workflows (source: `src/sim3d/call/**`, `src/call/**`, `src/components/**Minigame.jsx`, `src/scopes/**`, `src/protocols/**`)
- A: 3D hands-on care, partner autonomy and offers, exam, auscultation, monitor, 12-lead, handoff
  score, care report, refusal and death forms, medical control, minigames.
- C: many 2D-era minigames remain in the 2D frame over the 3D city; hands-free voice and cloud AI
  options exist; scope editor only in 2D settings.
- Wave-1 work: crew dose stock gate (EQP-102).

### 8 EMS operations (source: `src/sim3d/call/**`, `src/call/unitArrivals.js`, `src/data/hospitals.js`)
- A: transport, ED bay, handoff, destination picker, skip transport implemented (`App.jsx:2643`),
  urgent care retyped to a community hospital (`maps.js:379`), body systems moved to
  `src/data/bodySystems.js`.
- C: hospital capacity/diversion not modeled (WISHLIST).
- Old master-era defects (urgent-care ED, dead skip transport, handoff order) are gone on 3d-game.

### 9 Scenario authoring (source: `src/data/scenarios.js`, `bodySystems.js`, `customScenario.js`)
- A: 188 scenarios, case builder, MedEd 3D picker, multi-patient support in places.
- B: `bodySystems.js` missed 14 scenarios (septic shock pair, toxic shock, valve/cardiac cases,
  allergy, dystonia, copperhead bite, hyperkalemia, amiodarone and norepinephrine overdose,
  organophosphate) so they fell into Other; no scenario validator existed.
- Wave-1 work: SCN-101 coverage, SCN-102 validator.

### 10 EMS education (source: `src/education/**`)
- A: 5,958 questions across four levels, adaptive exam, flashcards/SRS, daily challenge,
  auscultation practice, Medicdle, submissions, cloud or guest auth.
- B: lectures exist only for first aid and EMT (`lecturesFor` returns empty for emr, aemt,
  paramedic and first-aid session 5); `EducationDashboard.jsx` is not mounted and still said WIP;
  no node tests for `srs.js`, `quizSessions.js`, `userStats.js`, `analytics.js`, `medicdleData.js`.
- Wave-1 work: EDU-101 core tests, EDU-102 lectures, EDU-103 dashboard truth-up.

### 16 Career and agency (source: `src/campaign/**`, `src/campaign/content/campus.js`)
- A: life sim passes node checks (62/0), 703 story events validated, chapters 2-10 written in 3D.
- B defect: `campus.schedule` guard missing at `campus.js:469,494,1149` crashes
  `auditActivityRefs.mjs`; 8 relationship ids still unwired (WISHLIST); lecture gaps above affect
  course sessions.
- Wave-1 work: CRR-101 fix exists on local branch (not pushed).

### 17 Co-op (not an owned area here) and 18-20 UI/QA/performance
- QA: no npm test, no CI; 12 pure node scripts stable (15 after wave-1 additions); one real crash
  script; flaky template test.
- Performance: `RootApp` loaded the 6.5 MB 2D App and EducationApp at the front door; wave-1
  PRF-101 made both lazy (entry 465.60 kB -> 196.55 kB; App 1,987 kB lazy chunk, EducationApp
  273.51 kB lazy chunk).

## 4. Cross-system integration gaps relevant to this operation

1. Dispatch crews ask only for three resource types and never forward new findings (WISHLIST next
   dispatch step).
2. Equipment stock and documentation disagree for multi-route drugs and crew doses (fixed locally).
3. Scenario metadata and pickers disagree for 14 scenarios (fixed locally).
4. Course sessions silently skip lectures for three courses (fixed locally).
5. Shift reports and duplicate-call awareness were missing at the dispatch desk (fixed locally).

## 5. New opportunities (G)

- Dispatch desk: text-to-911 caller profile, channel-tagged radio with filter, shift-level notes,
  new-shift options, closed-incident search.
- Equipment: expiry and inspection metadata as a pure data slice first.
- Integrate sibling branches (`feat/world-traffic-ai`, `feat/fire-police-units`) through the
  integration branch when they are pushed.
