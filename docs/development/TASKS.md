# Task registry (3d-game)

Base: `3d-game` `06a39c5`. Every task lists the fields the operation requires. Status values:
done (verified on the local integration branch), in_progress, backlog, blocked. Shipped items are
also recorded in FEATURES.md and removed from WISHLIST.md by their owner when merged to 3d-game.

## Wave 1

### QA-101 Node test runner (npm test) - done (local integration; PR #434)
- Feature: plain-node test runner. Team: QA and Integration. Owner: qa-ci-3d, integrated by coordinator.
- Current implementation: no test script; checks run by hand.
- Description / expected behavior: `tools/runNodeTests.mjs` runs an explicit allow-list of pure node checks with per-script timeout, one line each, non-zero exit on failure; `npm test` runs it.
- Files: `tools/runNodeTests.mjs`, `package.json`.
- Dependencies: none.
- Plan: allow-list excludes anything whose relative import graph reaches protected engine paths and flaky random tests.
- Acceptance: `npm test` exits 0; 17 scripts on the integrated branch.
- Testing: `npm test` (17 passed, 0 failed in 10.7 s).
- Risks: new scripts must be vetted before adding. Completion: done locally; PR open.

### QA-102 CI workflow - done (local integration; PR #434)
- Feature: GitHub Actions CI. Team: QA. Owner: qa-ci-3d.
- Current implementation: none. Expected: on push/PR on Node 22 run npm ci, npm test, eslint src, vite build.
- Files: `.github/workflows/ci.yml`. Dependencies: QA-101.
- Plan: strict lint because 3d-game lint is clean. Acceptance: YAML valid; steps match local commands.
- Testing: not run on GitHub Actions; commands run locally (exit 0). Risks: first CI run may need cache tuning. Completion: done locally; PR open.

### CRR-101 Campus schedule crash - done locally, not pushed
- Feature: life-sim study group and office hours. Team: Career. Owner: qa-ci-3d.
- Current implementation: `campus.schedule.length` throws when undefined (`src/campaign/content/campus.js:469,494,1149`); `auditActivityRefs.mjs` crashes.
- Expected: guards use `(campus.schedule || [])`; audit script exits 0.
- Files: `src/campaign/content/campus.js`. Dependencies: none.
- Plan: same guard as lines 291/343/518. Acceptance: audit exits 0; verifyLifeLoop 62/0.
- Testing: `node src/scripts/auditActivityRefs.mjs` exit 0 (5 informational flags); `verifyLifeLoop` 62/0.
- Risks: none. Completion: verified locally; excluded from the pushed PR because of whole-file payload size. Not in npm test until pushed.

### PRF-101 Lazy App and EducationApp - done (local integration; PR #435)
- Feature: entry payload. Team: Performance. Owner: perf-lazy-3d.
- Current implementation: `RootApp` statically imports App.jsx and EducationApp.jsx.
- Expected: both React.lazy behind Suspense; menu loads small entry; embed path unchanged.
- Files: `src/RootApp.jsx`. Dependencies: none.
- Plan: lazy imports plus small Loading component. Acceptance: build passes, entry chunk smaller.
- Testing: eslint clean; `vite build` exit 0; entry 465.60 kB -> 196.55 kB; App 1,987 kB lazy; EducationApp 273.51 kB lazy.
- Risks: not browser-verified. Completion: done locally; PR open.

### DSP-101 Reopen a closed incident - done locally, not pushed
- Feature: dispatch incident lifecycle. Team: Dispatch and CAD. Owner: dispatch-cad-3d.
- Current implementation: only `close()`; closed incidents cannot be reopened.
- Expected: `reopen(id, t)` clears disposition, records `times.reopened` and timeline entry, returns incident to open; Reopen button on closed incident record; survives save/resume.
- Files: `src/incident/domains/dispatch.js`, `src/dispatch/core/dispatch.js`, `src/dispatch/ui/panels.jsx`, `src/scripts/verifyDispatchReopen.mjs`.
- Dependencies: none. Plan: event fact plus core handler plus minimal UI. Acceptance: close, reopen, assign, send, close again; save round trip.
- Testing: `verifyDispatchReopen` 24/0; `verifyDispatchSave` 36/0. Risks: UI not browser-verified. Completion: done locally; not pushed (payload size).

### DSP-102 Duplicate-call suggestions - done locally, not pushed
- Feature: dispatch call triage. Team: Dispatch and CAD. Owner: dispatch-cad-3d.
- Current implementation: none. Expected: pure `suggestDuplicates(calls, incidents, placeOf, opts)` ranks open incidents by same address/phone/150 m point plus type/time; UI lists up to 3 with Link button; nothing auto-links.
- Files: `src/dispatch/core/duplicates.js`, `src/dispatch/core/index.js`, `src/dispatch/ui/panels.jsx`, `src/scripts/verifyDispatchDuplicates.mjs`.
- Dependencies: none. Plan: pure ranking function with reasons. Acceptance: same-place match ranked, link action works by trace.
- Testing: `verifyDispatchDuplicates` 21/0. Risks: UI not browser-verified. Completion: done locally; not pushed.

### DSP-103 Shift summary - done locally, not pushed
- Feature: end-of-shift report. Team: Dispatch and CAD. Owner: dispatch-cad-3d.
- Current implementation: none. Expected: pure `summarizeShift(dispatch)` reports calls rung/answered/abandoned, incidents opened/closed/reopened, median and p90 first-on-scene time, transports, counts by hour/district/type, unit use incl. mutual aid; Summary overlay in workstation, Escape closes it.
- Files: `src/dispatch/core/summary.js`, `src/dispatch/core/index.js`, `src/dispatch/ui/panels.jsx`, `src/dispatch/ui/DispatchCenter.jsx`, `src/dispatch/ui/dispatch.css`, `src/scripts/verifyDispatchSummary.mjs`.
- Dependencies: none. Plan: pure stats plus overlay. Acceptance: numbers match fixture; build/lint clean.
- Testing: `verifyDispatchSummary` 17/0. Risks: overlay layout/z-index not browser-verified. Completion: done locally; not pushed.

### EQP-101 Multi-route drug stock decrement - done locally, not pushed
- Feature: equipment stock accounting. Team: EMS Equipment. Owner: ems-stock-3d.
- Current implementation: action ids like `fentanyl@IV`; `stockIdForId` rejects them, so player-given multi-route drugs never decrement `supplyStock` (App.jsx:1885,3262; hands.js:12,41).
- Expected: `stockIdForId` strips the `@ROUTE` suffix (now in `src/call/crewTask.js`, re-exported by `hands.js`); completion consumes `ended.stockId ?? stockIdForId(bid)`; App.jsx stores `stockId` on busy as an optional field (additive; old saves fall back).
- Files: `src/call/hands.js`, `src/call/crewTask.js`, `src/App.jsx` (local only). Dependencies: none.
- Plan: central resolver plus fallback. Acceptance: multi-route id resolves to stock key; single-route unchanged.
- Testing: verified by code trace, eslint and build only; runtime tests import the protected engine and were not run here. Risks: needs `verifyHands.mjs` run by the engine owner after merge. Completion: done locally; not pushed (App.jsx change dropped, fallback retained).

### EQP-102 Crew-directed dose stock - done locally, not pushed
- Feature: crew task stock. Team: EMS Equipment. Owner: ems-stock-3d.
- Current implementation: `src/call/crewTask.js` consumes stock for iv and tq only; generic `t.dose` landing path (~245-265) ignores stock.
- Expected: check stock before the max-dose counter, refuse with existing out-of-stock wording, consume one unit after the dose lands.
- Files: `src/call/crewTask.js`. Dependencies: EQP-101 resolver. Plan: mirror iv/tq handling.
- Acceptance: zero stock blocks dose without spending the cap; dose consumes stock. Testing: code trace, eslint, build only.
- Risks: needs engine-side `verifyHands` run. Completion: done locally; not pushed.

### SCN-101 Body-system map coverage - done locally, not pushed
- Feature: scenario picker grouping. Team: Scenario Authoring. Owner: ems-stock-3d.
- Current implementation: 14 scenarios unmapped in `src/data/bodySystems.js`.
- Expected: all mapped; `verifyBodySystems.mjs` fails on any unmapped scenario except `baseline`.
- Files: `src/data/bodySystems.js`, `src/scripts/verifyBodySystems.mjs`. Dependencies: none.
- Plan: edit map, add text-based test. Acceptance: test passes. Testing: `verifyBodySystems` 751/0. Risks: none. Completion: done locally; not pushed (payload size).

### SCN-102 Scenario static validator - done locally, not pushed
- Feature: scenario integrity. Team: Scenario Authoring. Owner: ems-stock-3d.
- Current implementation: none. Expected: `verifyScenarios.mjs` checks unique ids, required fields, specialty destinations.
- Files: `src/scripts/verifyScenarios.mjs`. Dependencies: none. Plan: text-based parse of scenarios.js.
- Acceptance: passes on current data and fails on duplicate id or bad specialty. Testing: `verifyScenarios` 1521/0. Risks: regex parser must track file format. Completion: done locally; not pushed.

### EDU-101 Education core tests - done locally, not pushed
- Feature: study platform regression tests. Team: Education. Owner: education-3d.
- Current implementation: none for srs, quizSessions, userStats, analytics, medicdleData.
- Expected: `verifyEducationCore.mjs` exercises real behaviors of those modules.
- Files: `src/scripts/verifyEducationCore.mjs`. Dependencies: none. Acceptance: passes in plain node.
- Testing: 76/0. Risks: its import graph reaches `src/ecg.js`, so it is excluded from `npm test` by the runner rule. Completion: done locally; not pushed.

### EDU-102 Lecture coverage - done locally, not pushed
- Feature: course lectures. Team: Education. Owner: education-3d.
- Current implementation: 7 lectures (first aid 5, EMT 2); emr/aemt/paramedic and first-aid session 5 get none.
- Expected: EMR, AEMT and Paramedic each have a general lecture; every course session resolves via `lecturesFor`; `verifyLectures.mjs` guards it.
- Files: `src/education/lectures.js`, `src/scripts/verifyLectures.mjs`. Dependencies: `COURSES` in `src/campaign/life.js`.
- Plan: add three lectures in existing shape; widen first-aid session lists; add test. Acceptance: test passes; no em dashes in player text.
- Testing: `verifyLectures` 102/0. Risks: lecture playback in 3D not browser-verified. Completion: done locally; not pushed (payload size).

### EDU-103 EducationDashboard truth-up - done locally, not pushed
- Feature: dead stale dashboard. Team: Education. Owner: education-3d.
- Current implementation: not imported; still shows "Lectures: WIP." and lacks real tabs.
- Expected: tiles match mounted EducationApp tabs; no WIP label; no em dashes. Files: `src/education/EducationDashboard.jsx`.
- Dependencies: none. Acceptance: text matches EducationApp tabs; build passes. Testing: eslint, build. Risks: still unmounted (wiring is a separate decision). Completion: done locally; not pushed.

## Backlog (WISHLIST.md owns the full list; these are the next slices for this operation)

### DSP-104 Desk notes outside an incident - backlog
- Team: Dispatch. Current: notes exist per incident only. Expected: shift-level notes saved and shown. Files: `src/dispatch/core/dispatch.js`, `src/dispatch/ui/panels.jsx`, `src/dispatch/store.js`. Dependencies: none. Plan: list in session state, persisted by save(). Acceptance: note survives save/resume. Testing: extend `verifyDispatchSave`-style node test (import graph check). Risks: save shape additive only.

### DSP-105 New-shift options - backlog
- Team: Dispatch. Current: session accepts start hour and weather but UI always uses defaults. Expected: New Shift screen picks start hour, weather and pace. Files: `src/dispatch/session.js`, `src/dispatch/ui/DispatchCenter.jsx`, `src/dispatch/generate/clock.js`. Dependencies: none. Plan: pass options through createDispatchSession. Acceptance: chosen values appear in generated shift. Testing: node script over session creation. Risks: UI not browser-verified.

### DSP-106 Text-to-911 caller profile - backlog
- Team: Communications. Current: every caller speaks. Expected: terse typed-only caller (no voice fillers; answers only key questions) with generator support. Files: `src/dispatch/caller/profile.js`, `src/dispatch/caller/caller.js`, `src/dispatch/generate/calls.js`, `src/scripts/verifyDispatchCaller.mjs`. Dependencies: none. Plan: profile flag plus answer style. Acceptance: text caller answers key questions, fewer details. Testing: node caller test. Risks: caller tests import physiology transitively; run only where allowed.

### DSP-107 Radio channel tag and filter - backlog
- Team: Communications. Current: radio entries carry no channel. Expected: channel (dispatch/agency/mutual) on entries, channel switch in RadioPanel and tone. Files: `src/dispatch/core/dispatch.js`, `src/dispatch/radio/*`, `src/dispatch/ui/panels.jsx`. Dependencies: none. Plan: additive field with default. Acceptance: filtering by channel; old saves default to dispatch. Testing: node radio test. Risks: UI unverified.

### DSP-108 Incident search and closed history - backlog
- Team: Dispatch. Current: list shows open incidents only. Expected: pure filter by query and status toggle. Files: `src/dispatch/ui/view.js`, `src/dispatch/ui/panels.jsx`. Dependencies: none. Plan: pure filter function plus list controls. Acceptance: filter unit-tested. Testing: extend UI node test. Risks: UI unverified.

### DSP-109 Crew requests beyond three types - backlog
- Team: Dispatch. Current: crews request only als/engine/police. Expected: extra transport, special equipment, new destination, self-forwarded findings. Files: `src/dispatch/radio/*`, `src/dispatch/core/dispatch.js`. Dependencies: none. Plan: request types plus radio phrasing. Acceptance: each request changes incident state. Testing: node radio test. Risks: avoid overlap with sibling fire/police/unit work.

### COM-110 Dispatch persona tone (calm vs shouting) - backlog
- Team: Communications. Current: caller replies ignore dispatcher tone. Expected: tone parameter changes caller calm and reply length. Files: `src/dispatch/caller/caller.js`, `src/dispatch/caller/phrases.js`. Dependencies: DSP-106. Testing: node caller test. Risks: none.

### EQP-103 Stock expiry metadata slice - backlog
- Team: EMS Equipment. Current: no expiry field. Expected: optional `expiresDays` per STOCK_ITEMS entry and pure `stockExpired(item, day)` helper. Files: `src/data/loadout.js`, new node test. Dependencies: none. Testing: pure node test. Risks: none (data-only slice).

### CAR-111 Education lecture score persistence - backlog
- Team: Education / Career. Current: lecture scores in component state only. Expected: saved per lecture with course progress. Files: `src/education/LecturesTab.jsx`, `src/education/store.js`. Dependencies: EDU-102. Testing: node test over store helper. Risks: lectures tab is currently unmounted; decide wiring first.

### QA-103 Include verifyEducationCore in CI safely - backlog
- Team: QA. Current: excluded because its import graph reaches `src/ecg.js`. Expected: decide with owner whether transitive loads of protected presentation modules are allowed in CI, or decouple the question bank data. Files: `tools/runNodeTests.mjs`. Dependencies: owner decision. Testing: npm test.

### CRR-102 Reputation consumer in exam/promotion flow - backlog
- Team: Career. Current: reputation has no real consumer beyond warnings. Expected: exam failure, remedial training and job offers use reputation. Files: `src/campaign/core.js`, `src/campaign/life.js`. Dependencies: course exam flow. Testing: node life-loop test. Risks: balance changes need owner review.

### COM-112 Relationship ids for existing roster members - backlog
- Team: Career/Communications. Current: 8 relationship ids have no NPC. Expected: radio_crew, fire_partner, ift_partner created on first meeting via createRelationship. Files: `src/relationships.js`, campaign content. Dependencies: none. Testing: node story/life checks. Risks: content-heavy.
