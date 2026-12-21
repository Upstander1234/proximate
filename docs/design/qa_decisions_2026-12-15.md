# QA inventory decisions (2026-12-15)

Source: owner review of `tools/delegate/briefs/zth2_inventory.md` (the dated 2026-12-14 inventory). This file records
the decisions and what was found when the unresolved items were investigated, so a later session does not need the
conversation. Item numbers refer to the inventory rows; do not cite them in code or in CLAUDE.md.

Status words used from now on: **RESOLVED** (design decided, nothing built), **OPEN** (build or investigation remains),
**NEEDS CLARIFICATION** (owner answer needed), **DEFERRED** (waits on the 3D transition or another feature),
**FIXED** (built and verified). A decision is not an implementation.

## Standing rule for every item that touches movement, travel, maps or places

Proximate is moving to a 3D world (`docs/design/3d_transition_proposal.md`, code in `src/sim3d/`) where the player
physically commutes: driving, an AI driver, or public transport. Anything that exists only because of the 2D map,
route-time or menu travel layer is superseded. Before building such an item, check the 3D slice
(`src/sim3d/call/sliceCall.js`, `route`, `traffic`) for the owning interface and build against that. The 3D move must
not discard the medical simulation, physiology or education systems; they are carried into the world.

## Decisions by item

| Item | Subject | Status | Decision and next step |
|---|---|---|---|
| 17 | Hospital destinations | DEFERRED | Destinations should differ in capability and travel distance, but the cost is real driven or AI-driven travel in 3D. Do not build the 2D map card solution. The 3D transport work owns the interface; the data (`data/hospitals.js`: capabilities, specialty) is reusable. |
| 24 | Level-select artwork | OPEN | Approved. Audit which screens print placeholder words ("BACKGROUND", "station office"; reported once on a stale dev server, so re-verify on a fresh build first), write the spec `.md` under `src/assets/<category>/` per the project rule, then generate original art in the established soft anime cel-shaded direction. |
| 37 | Arrest banner vs monitor pulse | OPEN | Investigated, see below. Needs a perfusion predicate, not a display tweak. |
| 50 | Unmounted code | OPEN | Audited, see below. Nothing is deleted yet. |
| 51 | "Placeholder" strings | OPEN | Audited, see below. 102 of 133 matches are player-visible story text in Zero-To-Hero chapters 2 to 9 and need real writing; the rest are fine. |
| 57 | Dispatch information quality | RESOLVED (design); OPEN (build) | See "Dispatch caller model". |
| 58 | Handoff scoring | RESOLVED (design); OPEN (build) | See "Handoff scoring model". |
| 91 | Local AI model | RESOLVED (direction); OPEN (investigation) | Larger download and latency are acceptable for much better dialogue. Evaluate models and the predictive-generation architecture before choosing. Never let generated text invent history or findings. |
| 92 | Local AI setting persistence | OPEN | Verify in a real browser with a persisted profile (headless runs re-download the model and lose storage, so they prove nothing). Code at `dialogue/dialogueManager.js` `saveLocalAiPref` looks right. Fix only if it fails. |
| 93 | Scenarios without an engine condition | OPEN | Investigated, see below. Two of seven are false positives. |
| 99 | Negative clothing stats | RESOLVED | Negative consequences for unsuitable clothing are intended and must stay. Do not clamp `wornStats` totals. Remaining work: confirm each consequence is logical (a dirty piece costs professionalism and style; `warmthMiss` for the season). |
| 100 | Thrift rack | RESOLVED | Owner: no action needed. |
| 101 | Delivery, gowns, locks, shoes | RESOLVED (design); OPEN (build) | Owner answers recorded under item 101. |
| 104 | Dependence tracking | OPEN | Build: use elapsed hours since each use, not calendar days (`campaign/conduct.js` `dependence`, which now counts `Math.floor(use.t / HOURS_PER_DAY)` distinct days). Keep the drink-count and window thresholds. Add a two-sided test: drinking at 23:00 and 01:00 is one session, not two days. |
| 106 | Metro integration | DEFERRED | Public transport becomes a real alternative to driving in the 3D world. The old Metro tab stays as a map view until then. |
| 107 | Travel time from `roadKm` | DEFERRED | Superseded by commuting through the actual environment. Do no work on the 2D route calculation. |
| 109 | Phone apps | OPEN | Investigate what each existing app is meant to be, then build the practical functionality of its real-world counterpart. No decorative filler apps. Start from `campaign/PhoneUI.jsx`. |

## Item 37: arrest banner versus pulse

Where each thing comes from:
- The banner is `arrestWarning` in `src/physiology.js`. It fires on `hr === 0`, `sbp === 0`, or rhythm `VF`, `asystole`
  or `PEA`. It never reads cardiac output.
- The monitor's PULSE is `pulseRateFrom(v)` in `src/devices.js`, shown by the pulse oximeter when `v.hr > 0` and
  `sbp >= 60`. `v.hr` is the electrical ventricular rate (`pat.hr`), not a count of perfusing beats.

What the engine does (probed 2026-12-15 on `respArrest` and `monomorphicVT`):
- The engine does carry mechanical state: `pat.co`, `sv`, `_cv.co`. In `respArrest`, VF gives `hr 0`, `co 0`, and the
  pressure falls slowly (`sbp` 102 at 90 s, 33 at 120 s). So for VF the display is mostly consistent.
- Pulseless VT is not represented as a banner state. VT forces `hr` to 150 to 220 (`cardiovascular.js` near line 869)
  and the banner ignores `co`, so a VT patient whose output has collapsed shows no banner and a pulse-ox PR of about
  180 until the pressure falls under 60. Cardioversion does check output (`cardioversionBlock` uses `_cv.co < 0.1`),
  so the engine already distinguishes this elsewhere.
- PEA is the other clinically real case: organized electrical activity at some rate with no pulse. If `pat.hr` keeps
  a nonzero rate in PEA the pulse oximeter reads it.
- The exact state behind the reported "PULSE 196" with the banner was not reproduced. Candidates are PEA or pulseless
  VT while aortic pressure is still decaying.

Neither display is simply wrong. The monitor shows an electrical rate labeled as a pulse, and the banner ignores
mechanical output. Recommendation: add one predicate, for example `perfusing(v)` from stroke volume and pulse pressure,
and use it in four places: the pulse oximeter (no pulsatile signal, no PR), `hasNoPulse` in `traumaRules.js`,
`arrestWarning` (add pulseless VT and PEA by output), and `cardioversionBlock`. The ECG rate stays an electrical rate
on the leads. Add a two-sided probe over VF, PEA, pulseless VT and perfusing VT. This is engine plus display work.

## Item 50: unmounted code

Method: every `src` file (excluding `src/scripts`) whose basename is imported by no other `src` file. A name match is
not proof; dynamic loads and the 3D dev pages may reach some of these.

| File | What it does | Referenced by | Unreachable functionality | Recommendation |
|---|---|---|---|---|
| `campaign/scenePatches.js` | SVG corrections painted over generated scene art. Header says they are now baked into the painting files by `tools/avatar/bakePatches.mjs`. | Nothing in `src` | None: the output lives in the baked images | Retain as the bake source; it is the input to the tool. Do not delete. |
| `components/ui.js` | Small style helpers meant to cut copy-paste drift (header says so). | Nothing | Unused helpers only | Delete only after a grep of `tools/` and `docs/` confirms no plan uses it, or adopt it when touching UI. Low value. |
| `education/EducationDashboard.jsx`, `StudyTab.jsx`, `StatsTab.jsx`, `GlobalStatsTab.jsx`, `LecturesTab.jsx`, `ProviderAssessmentTab.jsx` | The EMT-B study platform's tab UI. | Each other only | Possibly the whole study UI | Do not touch: the education subsystem is separate. Confirm what mounts the study platform before judging. |
| `protocols/_template.js`, `scopes/_template.js` | Templates for adding a protocol or scope. | Nothing | None | Retain. |
| `protocols/laCounty.js`, `protocols/sanDiegoCounty.js`, `scopes/losAngelesCounty.js`, `scopes/sanDiegoCounty.js` | County protocol and scope tables. | Tests and tools only (loaded by name) | The county scopes may be unreachable from the UI | Check how a county is selected; if it cannot be, that is a missing feature, not dead code. |
| `call/callRuntime.js`, `campaign/metro/services.js`, `education/exampleItemTypeQuestions.js`, `sim3d/world/maps/fillLots.js` | Call runtime, metro services, example questions, lot filler. | Tests and tools only | Possibly the call runtime and metro services | The first two belong to the 3D transition and Metro work. Retain. |
| `sim3d/dev/drivePad.js`, `sim3d/dev/mapPreview.jsx` | 3D dev pages. | Loaded by HTML entry points | None | Retain. |

Also noted earlier: a stray untracked `campaign/life.js.orig`, and `conduct.js` is imported now. Nothing here is
confirmed deletable without a further check.

## Item 51: "Placeholder" strings in `src/App.jsx`

133 case-insensitive matches:
- **102 are player-visible story text**, the literal `*Placeholder, ...*` lines in the Zero-To-Hero campaign
  dialogue (chapters 2 to 9, roughly `App.jsx` lines 8278 to 10443). Category: missing feature content. They quote
  design doc sections and read as notes. These need real written dialogue, chapter by chapter, written to the
  characters and beats the note describes. Do not mass-substitute text.
- **10 are `placeholder=` input attributes** (name entry, "Ask the patient"). Intentional empty-state hints. Keep. The
  "Ask the patient" hint is already short; the earlier coaching complaint is a separate item.
- **6 are code comments** and **15 are comment prose** that mention placeholder dialogue or rolls. Not player-facing.
  The comments that promise "we'll come back" are the record of the owner's instruction to leave them for now.
- Nothing found that is a rendering bug. The shared exam-roll placeholders (`rollExamFieldScore`,
  `rollWrittenQuiz`) are a design stub (exams are stat rolls, not scenario batteries), already in the queue.

## Item 93: the seven scenarios with no engine condition

Probed 2026-12-15 by running each for 60 s.

| Scenario | Physiological basis today | Gap | Recommendation |
|---|---|---|---|
| `testicularTorsion` | hr, sbp overrides only (hr 108, pain 0) | No pain mechanism. The chart says severe groin pain but `pat.pain` stays 0. | Add a torsion condition (ischemic pain rising with time, nausea, a time-to-salvage clock). Add a mechanism. `ovarianTorsion` exists in `physio/conditions.js` and is the model. |
| `rectalForeignBody` | overrides only (hr 96, pain 0) | No pain or injury mechanism. | A small condition (local pain, a perforation risk that grows with time and attempts). Lower priority; a mild scenario. |
| `stabbingPair` | Not condition-less: per-patient conditions drive it (pain 9.7, hr 139, sbp 88) | None | False positive. Retain. |
| `mciPileup` | Per-patient conditions drive it (pain 18.6, hr 166, sbp 96) | None | False positive. Retain. |
| `frequentFlyerIntoxicated` | overrides only (hr 96) | The engine has no ethanol model (only `alcoholicKetoacidosis`). Unsteady and slurred has no mechanism. | Add ethanol PK/PD (CNS depression, vasodilation, glucose), reusing the existing GABA-like sedation path where honest. Real mechanism needed. |
| `frequentFlyerCannabis` | overrides (hr 111) | Anxiety and tachycardia are scripted. | Prefer to derive from `pat.agitation` and sympathetic drive rather than a new condition; revisit once ethanol exists. Retain for now. |
| `upperRespiratoryInfection` | temp 37.5 override | Low-acuity by design. | Retain. If fever is kept, route it through the existing inflammation/pyrogen path instead of a stat write. |

## Item 100: thrift rack (explanation, no change made)

`thriftRack(sets, day)` in `campaign/clothing.js` returns the store's weekly rack: it shuffles the catalog with a
generator seeded from the week number (`Math.floor((day - 1) / 7)`) and keeps the first `THRIFT_STOCK` (10). So the
rack changes every seven days and is identical all week.
- **Short rack:** if the catalog passed in has fewer than 10 sets, the rack has fewer than 10. In the shipped game the
  thrift store's stock is the fixed 10-entry `STORE_STOCK.thrift` list, so it is exactly 10 and this cannot happen.
- **Seed wrap:** the seed is `week * 2654435761 >>> 0`, a 32-bit unsigned value, and the generator keeps its state
  with `>>> 0` too. Wrapping at 2^32 is how this kind of generator works and is intended. The only theoretical
  concern is the product exceeding 2^53 before the shift, which needs a week number in the millions.
- Neither is a bug in play. Also note `thriftRack` is only called from tests today; the store UI uses `storeStock`.
  Recommendation: change nothing. If the owner wants a rotating rack in the UI, that is a feature, not a fix.

## Item 101: four separate questions (current behavior, then options)

1. **Same-day delivery.** `buy(..., "online")` queues a delivery for `day + ONLINE_DAYS` (2). `receiveDeliveries`
   moves anything with `d.day <= life.day` into the closet. So today nothing arrives same day; the question is only
   whether a later "next day" or "same day" option should exist. A rejected earlier fix broke the 2-day check.
   Question for the owner: is a shipping tier wanted, or is 2 days final?
2. **Gown and unknown outfits (patient clothing).** `lockedRegions` in `src/clothing.js` knows `dress`, `top`, `bottom`.
   An outfit like `{ gown: true }` or `{}` falls to the else branch: the torso counts as covered ("shirt") and nothing
   else is locked, which is wrong for a hospital gown (open back, legs bare). Question: should scenarios be allowed a
   gown, and what should it expose?
3. **Head and neck locks.** `CLOTH_LOCK` has arm, leg and torso only. Nothing covers the head or neck, so a hood,
   scarf, collar or cervical collar never blocks airway, cric or carotid access. Question: is neck clothing in scope?
4. **Initial shoes.** `initialShoes` reads only `clothing.shoes` (boolean) and returns on or off. It ignores footwear
   type (boots take longer than sandals) and the scene (a patient in bed is rarely shod). Question: is shoe type in
   scope?
**Owner answers (2026-12-15):**
1. Offer both next-day and same-day delivery.
2. Gowns only in scenarios where they are relevant (a hospital gown exposes the torso front via the open back and the legs).
3. Restrict head and neck access for clothing and equipment that obstructs it.
4. Model real footwear types (boots, sandals, barefoot) with effects on access and procedure time.
Build notes: items 2 to 4 extend `src/clothing.js` and `CLOTH_LOCK`; keep `verifyPatientExposure` green and add two-sided cases. Shoe removal time per type needs an anchor or an explicit "no anchor" comment.

These are independent; the elapsed-time decision for dependence (item 104) does not resolve any of them.

## Dispatch caller model (item 57, design)

Dispatch text comes from who is calling and what they could perceive. Model a caller as a point on a spectrum with
two drawn properties: **observation** (how carefully they looked, including panic) and **medical knowledge** (none,
first-aid, EMT, nurse or physician). Rules:
- The report is built from observations the caller could really make (position, color, breathing seen, responsiveness
  attempted, mechanism witnessed), never from `SC.condition`.
- Knowledge shapes vocabulary and inference: a lay caller says "he collapsed"; an observant one adds "not responding";
  an EMT adds absent breathing or a checked pulse; a nurse or physician adds specifics they could assess in seconds,
  and may be wrong.
- Quality is probabilistic and seeded per call, so one scenario yields different dispatch text across playthroughs.
- A trained caller does not know everything; they only know what they checked.
- Scenario titles and dispatch updates must stop naming the diagnosis (inventory items on spoilers), so this becomes
  the single source of dispatch prose. Gate any trained-caller finding on something the scenario physiology makes
  observable, and check it with the same prose-versus-physiology approach as `verifyScenarioProse.mjs`.

## Handoff scoring model (item 58, design)

The test is: would a receiving nurse or physician be satisfied, with enough accurate information to continue care
safely. So the score is per scenario, against what mattered for that patient, not against what the player gathered.
- Build a per-scenario "must convey" set from the engine truth (working problem, critical positives and negatives that
  change care, interventions done and the response, trajectory, allergies, medications, last known well when time
  critical). Weights differ by condition.
- Reward accuracy first: a stated finding that contradicts the measured record is penalized more than an omission.
- Penalize important omissions; give no credit for length or for irrelevant detail.
- Include clarity and order as a minor term.
- Report back what the receiver would have asked for, without a numeric target on screen during the call.
Open design question: who authors the must-convey sets (derive from each condition's definition where possible).

## Dependencies and batches

Safe to run in parallel (no `App.jsx`, no 3D overlap): item 104 (conduct), item 99 follow-up (clothing math), item 109
investigation, item 92 browser check, item 91 model investigation, the item 50 and item 51 audits (already done),
item 93 engine conditions (physiology files only, with their suites), item 24 art specs.

Touches `App.jsx`, run one at a time: item 51 content (campaign dialogue in `App.jsx`), item 57 dispatch (and
`data/scenarios.js`), item 58 handoff (`App.jsx` around the handoff screen), item 37 display side.

Waits on the 3D transition: items 17, 106, 107 and the travel parts of Zero-To-Hero. Coordinate through the 3D
slice interfaces; do not build the 2D versions.

## Recommended implementation order

1. Item 37 predicate (engine plus tests); smallest, unblocks honest monitor behavior.
2. Item 104 elapsed-time dependence (self-contained, owner approved).
3. Item 92 real-browser persistence check, then item 91 model and architecture investigation (no commitment yet).
4. Item 93 conditions, starting with testicular torsion and ethanol; run the engine suites after each.
5. Item 57 dispatch caller model, then item 58 handoff scoring; both need per-scenario content design.
6. Item 109 phone app investigation, then build the apps that have a real counterpart.
7. Item 24 art, in parallel with 5 and 6.
8. Item 51 dialogue writing, chapter by chapter, last because it is the largest and needs the owner's voice.
9. Items 17, 106, 107 with the 3D transport work, when its interfaces exist.
Item 100: no change. Item 101: build per the owner answers above (extends the clothing lock; schedule after item 104).

## Remaining questions for the owner

- Item 58 is decided: hybrid. The engine supplies objective truth, scenario definitions supply context and key findings, a hand-authored rubric says what a receiving clinician needs, and automated validation checks the rubric against the scenario.
- Airway scope (owner, 2026-12-15): intubation, laryngoscopy, supraglottic airway and cric for unconscious patients only for now. Drowsy is blocked, which is what the gate does today.
- Item 37: confirm the target representation (an electrical rate on the leads, no pulse reading when output is gone).
