# Playthrough findings and audits

Moved verbatim from `CLAUDE.md` on 2026-12-20. Search by subject. When an item
is fixed, mark or remove it here and add a `tools/browser/` or suite check.

### Physician playthrough findings (2026-12-01, Unlimited Scope, Medical Education Mode)

Method: real headless-Chromium clicks from the title screen through one full
call to debrief (an ami-type angina call, then a marine-sting call), driven by a
throwaway REPL around `tools/browser/driver.mjs`. The physiology held up: the
patient reacted plausibly to aspirin, SL nitroglycerin and a pressure. The
**delivery layer** is where it fails: it is cluttered, interrupts the player,
leaks information the engine says is unmeasured, and tells the player what to do.
"V" = verified on a fresh dev server; "C" = confirmed in source only; "S" = seen
once, on a stale server, not re-verified. Fix, then add a `tools/browser/` check.

*Bugs / defects*
- **Crew tab slows the simulation.** V. The Crew panel renders the entire task
  menu (~100 buttons) for every responder: 218 buttons with 2 units, 693 with 6.
  Game clock ran 4.0 s per 8.3 s wall on the Crew tab with 2 units and 1.3 s
  per 8.4 s with 6, vs 8.0 per 8.0 on Monitor/Actions. Headless, so absolute
  numbers will differ on a real GPU, but the ratio is the defect. "Take command"
  lands the player on this tab by default (`App.jsx` `newUnit` button sets
  `panel:"crew"`). Virtualize or collapse to the roster plus a per-person drawer.
- **"Take command" modal on every unit arrival**, even with "Always have medical
  authority" on. V/C (`App.jsx` `g.newUnit` screen). It also pauses the clock and
  blocks every other click until dismissed; 3 to 4 per call. With `iCommand`
  true it should be a log line, not a screen.
- **Unrounded glucose** ("105.99036959663191 mg/dL") in the vitals panel, the
  crew read-back line, the radio report and the debrief. V/C: `App.jsx` crew
  `glucoseCheck` branch builds `${v.glu}` straight from `vitals()`. A glucometer
  reads an integer; round at the source (`vitals()`), not at each consumer.
- **Drug-administration modal leaks unmeasured vitals.** V. "Give Ondansetron"
  and "Give Nitroglycerin" show live SpO2/HR/RR/LOC while the vitals panel reads
  "- - -" because nothing is attached (the engine's own measured-only rule).
  The same modal labels an SL tablet and an ODT with a "Syringe" image, and
  giving a pill takes two modals ("Give it..." then "Placed and taken. Continue").
- **12-lead printout header prints "BP 112/81 SpO2 98%"** when the cuff and
  oximeter were never attached. C: `TwelveLeadPrint.jsx:74` reads `info.bp` and
  `info.spo2` from live state, not from the measured record. The header also
  read "03:28 on scene" while the scene clock was 02:36. S.
- **Response screen layout.** V. The "RESPONDING" title collides with the sound
  and Abandon buttons; "DISPATCH - UPDATE" can render as an empty box. The first
  responding unit's arrival (ETA 00:01) ends the response phase and throws the
  player to the scene before their own unit's timer finishes. "Skip to arrival"
  sits 300 px below the fold (y=1201 at a 900 px viewport).
- **Scope screen prints a stray "0"** after the Practice Scenarios checkbox
  (a `{n && <x/>}` rendering a literal 0). V.
- **Disclaimer shown twice** in one new-save path (before the saves list and again
  before the name screen). V.
- **Destination choice is not a choice.** S: all four destination cards
  (nearest, trauma, cardiac, stroke) resolved to the same hospital and ~3 min.
- **Sole-provider transport ignores the crowd.** S: "DRIVER: You, no crew to drive"
  with 11 responders listed "staying on scene", including EMTs who could drive.
- **Pre-assigned "Monitor vitals - continuous" does nothing.** S. It ran as an
  infinite task for the whole call, occupied that paramedic, attached no device
  and produced no data; it then "ends here" at transport and devices read stale.
- **No monitor alarms.** S: HR went 88 to 152 over ~3 minutes after one 0.4 mg SL
  nitroglycerin with no visual or audio alert. The BP cuff reads "ready to cycle"
  and never auto-cycles, so BP was STALE for the whole tachycardic stretch.
- **Debrief text is not derived from state.** S: it said "Nitro on a systolic
  under 100" when the last measured BP was 107/66. It must quote what was
  measured, or say the cause is unknown. The death itself (about 3 min after one
  SL dose in rest-pain ACS) is the already-queued oversized nitro dose.
- **Placeholder art visible** on the level-select screen (the literal words
  "BACKGROUND" and "station office"). S.
- Playwright `click` on the response "Don PPE" and the transport-screen MONITOR
  tab timed out intermittently while `dispatchEvent("click")` worked, and the
  same elements clicked fine on retry. Cause not isolated; it may be the
  existing "Don PPE keeps moving" report. Treat as unresolved, not as fixed.

*Hand-holding to remove or make opt-in (the operator's main complaint)*
- The Medical Menu is a catalog, not a clinician's view. It lists actions with no
  bearing on the patient: "Displace uterus leftward", "Dry and stimulate the
  newborn", "Bag the newborn", "Compressions" and "Apply defib pads" for a
  conscious man; "Declare death on scene" one click away in the General menu on
  a living patient (destructive, no confirm); Direct pressure with no wound.
  Gate on a real prerequisite (a pulse check, a wound, a pregnancy) or on the
  player having discovered the need.
- Pre-arrival unit-task rows offer the same CPR-centric six buttons to every
  responder regardless of the dispatch (CPR/LUCAS for a jellyfish sting).
- Text that coaches: the Ask-box placeholder ("When did this start?"), the
  monitor empty state ("Attach the pulse oximeter, capnography..."), the Transport
  tab ("you will not have to declare an impression until wheels-down..."), the
  radio-report box ("You can only report what you measured..." and "Everything in
  the truck is within reach now, go fill the blanks"), the handoff example report
  with sample vitals, the drug modal prompts, and the free "Pocket mask: the one
  thing that lets a layperson ventilate" kit blurbs.
- Provider-impression choices are pre-narrowed to the right complaint family
  (four chest-pain options) which gives away the category. Offer the full list
  or a free-text field.
- The post-call diagnosis game states how many conditions to find, offers
  autocomplete from the full condition list, and a hint after the first miss.
  Make hints opt-in and default to no autocomplete of the answer set.
- Crew will not apply leads on a covered chest and says "expose it first". That
  is good friction and should stay; the others above are not.

### Minigame playthrough findings (2026-12-01, fresh server, Test Patient)

Opened by real menu clicks on the healthy Test Patient (plus `setState` only to
close them and to add pockets/bags). **Opened and read:** BP cuff attach, manual
BP, IV (through site, drain question, tourniquet drag; stopped before the prep
scrub), head-tilt, jaw-thrust, OPA, NPA, SGA, ETT/laryngoscopy (first screen),
cric (first screen), BVM (started), CPAP and NRB (first screen), stethoscope,
pupils, glucometer (first screen), IM epinephrine, IN naloxone, draw-up, bleeding
control, CPR, LUCAS, cardioversion, defib pads, eFAST (first screens). **Not
opened:** IO, needle decompression, chest seal, tourniquet, splint, hang/infusion,
chest tube, art line, REBOA, PA catheter, ICD magnet, and the back half of every
multi-step flow. Judge the unread ones only after playing them.

*Defects*
- **The manual BP minigame is unreachable.** V/C. `App.jsx` gates it on
  `a.id==="manualBP"`, but the menu actions are now `bpR`/`bpL` (`actions.js`).
  So "Blood pressure - RIGHT/LEFT arm" is a flat 25 s timer that returns a number
  with no cuff, no stethoscope and no technique, while the cuff-attach minigame
  that is supposed to gate it applies a cuff and changes nothing. `BpMinigame.jsx`
  (270 lines) is dead code. The "no cuff" fall-through the comment promises does
  not exist either: a BP with nothing on the arm just works.
- **Uniform items are off by default and do not look like toggles.** V/C. The
  kit-screen stethoscope, penlight and glucometer cards are toggle buttons in
  `g.pockets` (starts `[]`), styled like the informational blurbs beside them.
  Skip them and "Auscultate", "Pupils" and "Blood glucose" do not exist anywhere in
  the menus, with no hint why. Both of my physician calls ran with no stethoscope.
- **Bleeding control opens on an uninjured limb** and talks about "the right leg
  wound" while the exam says "No visible injury". V.
- **A unit arriving mid-procedure wipes the minigame's progress.** V. The "Take
  command" screen replaces the scene; the IV minigame survived but reset to "Choose
  a vein site" with the chosen site and prep lost.
- **No indication gating at all.** V. On an awake, breathing, pulse-ox 98% patient
  with no complaint, these all open and run: head-tilt, jaw-thrust, OPA, NPA, SGA,
  ETT, cricothyrotomy, BVM, CPAP, chest compressions, LUCAS, synchronised
  cardioversion, bleeding control. No consciousness, gag, apnea, rhythm or
  pulse check, no RSI/sedation prerequisite for the tube or the cric. The only
  thing the engine "teaches" is what a physiologically absurd action does after
  the fact.
- IM injection step reads "Pinch a bunch of muscle at the site"; that is the
  subcutaneous technique. IM spreads and stretches the skin. Needs a clinician's eye.
- The ETT screen is headed "(grade 1)": it prints the Cormack-Lehane grade before
  the player has seen anything.

*They are sliders with a number, not skills (the operator's point, confirmed)*
- 26 `type="range"` sliders and 26 literal "(aim for about N)" prompts across the
  minigames (`ProcMinigame` 14, `DeviceMinigame` 5, `GiveMedMinigame` 2,
  `BvmMinigame` 2, bleeding, splint, monitor 1 each). Cuff alignment, sensor seat,
  strap snugness, head extension, traction force, rib position, piston pad centering,
  pelvic binder tightness, flow rate, tidal volume, fan-the-probe: all are "move the
  slider to 50-65 %", with the target printed next to it. Nothing about real
  technique (feel, landmark identification, two-handed seal, patient response)
  is being tested; the answer is on screen.
- Every flow is a numbered coaching script ("1. Pick a cuff size... 2. Line the
  artery mark up... 3. Seat the sensor..."), and wrong choices are explained at once
  ("The artery mark is off the artery. You'll get a poor or no reading."). Sizing
  steps print the answer ("Measure: corner of the mouth to the earlobe matches a
  LARGE airway"). The cardioversion screen explains synchronization and the T-wave
  risk, then asks the player to pick SYNC. CPR and BVM print the target depth and
  rate; BVM draws the green target band on the bar. Multiple-choice quizzes
  stand in for observation: "Which way does this vein drain?", "Is this venous or
  arterial?", pupil category buttons, "Equal and reactive / Pinpoint / ...".
- The art is flat clip art: a capsule for an arm with a red dot for the artery and
  a blue rectangle for the cuff, a circle and rectangle for a BVM mask, a blob for
  an NRB face. Good outliers worth keeping as the template: the stethoscope
  (real recordings, free-text "what do you hear", hidden findings), the ETT
  placement-confirmation step with hidden esophageal placement, and the IV drag-and-
  palpate flow (it is still coached at every step, but the interaction is physical).
- Every minigame header shows live SpO2/HR/RR/LOC (`MinigameVitalsStrip`),
  including for patients with nothing attached: the same unmeasured-vitals leak
  as the drug modal.

*What a real-life version would change (design direction for the next pass)*
- Indication and contraindication gates first: no airway adjunct on a patient who
  gags, no BVM on a breathing patient without an observed reason, no cric before a
  failed airway, no cardioversion without an unstable tachyarrhythmia on the monitor,
  no bleeding control without a bleed.
- Replace the percent sliders with direct manipulation whose success is a physical
  consequence the player must read (cuff on the wrong limb or too loose changes the
  auscultated sounds; a sensor off the nail bed degrades the pleth waveform; a
  mask leak shows as no chest rise and falling EtCO2), and remove every printed
  target. Failures should be discovered from the patient and the monitor, not
  announced.
- Equipment selection with consequences (cuff size, IV gauge, blade size, tube
  size) from the patient's actual body, no "matches a large airway" text.
- Interruption policy: a unit arriving, or any scene event, must never reset a
  procedure in progress; it should be a log line.

### Whole-game bug hunt (2026-12-01): static scans, partial live sweeps, local AI

Honest coverage: the static scans below cover the whole tree. The live action
sweep (every menu item in every region, flagging console errors and `NaN`/
`undefined`/long-decimal text) got through only ~40 of ~150 items before the disk
filled (`ENOSPC`, host at 1.5 GB free; headless Chromium re-downloads the 380 MB
model per launch, so do not launch many browsers). The scenario sweep reached the
scene for only 8 of 188 scenarios because the harness toggled the persisted bag
selection off; its 188 "kit" records are harness artifacts, not findings. No
console error, `NaN`, `undefined` or crash text appeared in what did run. Treat
the rest as unswept. `verifyPatientExposure` 60/60, `verifyScenarioProse` 15/15,
`eslint src` clean at the time.

*Static findings (V = also seen live)*
- **No crash screen.** `ErrorBoundary.jsx` is never imported, and the
  `window.onerror`/`unhandledrejection` listeners its header says `main.jsx` wires
  up do not exist (`main.jsx` is 4 lines). Any render exception white-screens the
  game and loses the call. Mount it in `RootApp` and restore the listeners.
- **Glucose root cause:** `patient.js` `vitals()` returns `glu: this.glucose`
  unrounded (every other vital is rounded). Consumers: `actions.js` glucose actions,
  `App.jsx` crew glucose branch. Also `_map`, `_lactate`, `_ph`, `_cons` are raw.
  Round at the source.
- **Hardcoded kit header** "CROSSING THE BAY" (`App.jsx` kit screen) on every map,
  next to a "SUBURBAN RESPONSE" line. V.
- **Single-hospital maps make destination choice vacuous.** The suburban map
  defines one hospital (`data/maps.js`), so nearest/trauma/cardiac/stroke all
  resolve to it. V.
- **Gendered crew lines.** 7 `readback` strings in `gear.js` hardcode a pronoun
  ("Cooling him down", "Checking her neck veins", "Tilting her left"), and the
  exam text in `actions.js` (anaphylaxis) and `App.jsx` (CPR bolus line) says
  "her". The base-physician hint says "she may be wrong". `App.jsx` maps
  `pronouns==="she"?"f":"m"`, so "they" patients read male. Use `pron()`.
- **Uniform pockets:** selected state is a faint tint, section titled "FREE",
  default none selected. V (see minigame section).
- **Dead/unmounted code:** `components/ErrorBoundary.jsx`, `campaign/conduct.js`,
  `campaign/scenePatches.js`, `components/ui.js`, `BpMinigame.jsx` (gate mismatch).
- **103 literal "Placeholder" strings in `App.jsx`** (campaign dialogue and
  backstory answers); players can read "*Placeholder - her real backstory
  answer...*". Known per the queue, but it ships.
- 30 of 104 action labels contain an em dash (player-facing; rule bans them, fix
  on touch).
- **Scenarios with no engine `condition`:** `testicularTorsion`,
  `rectalForeignBody`, `stabbingPair`, `frequentFlyerIntoxicated`,
  `frequentFlyerCannabis`, `upperRespiratoryInfection`, `mciPileup` (plus
  intentional `baseline`/`prankCall`/`doa`). The first three have only
  hr/sbp/rr overrides, so "severe groin pain" has no pain mechanism behind it.
  Not yet checked live; verify pain and vitals before building on it.
- Pain, anxious and generic fallback dialogue is two lines per mood
  (`dialogueProvider.js`), so "Yeah, it still hurts. I told you that." repeats
  within minutes. The Test Patient ("Nothing is wrong") says "Can you call my
  family? Please." V.

*Local AI dialogue (WASM tier, headless, Qwen 0.5B; 12 free-text questions to the
chest-pain call)*
- **Deterministic matching answers badly.** With AI off, replies came back in 0.6 s
  and were wrong in 8 of 12: "What's your name?" and "Where exactly does it hurt?"
  got "Sorry, it's hard to think past the pain." / "I can't really focus on that";
  "Do you feel like you're going to throw up?" got the onset line; "Do you smoke or
  use drugs?" got the medications line; "Have you ever had this before?", "Is aspirin
  okay?" got filler. Only pain scale, allergies, onset and medications matched.
  The question regex set is too narrow and falls back to a non-answer.
- **With AI on, it is worse, not better.** Each reply took 10 to 13 s and the
  small model free-associated, ignoring the scenario: "I'm fine with that; thanks!
  I'll keep working around the clock until my last breath..." (name), a fiction
  sentence ("Faintly I can barely hear one breath from my poor heart,' she whispered
  ... rushed into his room", for a male patient) for "where does it hurt", "No
  thank-you!", "In Pain." for "who is the president", "What's up? I need an actual
  pill today!" for the aspirin question. The deterministic facts still came back for
  matched topics, but every unmatched question now yields confident nonsense that
  breaks immersion harder than the template filler. 0.5B is below usable for
  free-text patient speech. Needed: a much stronger prompt with patient facts and
  a strict persona, output validation (reject narration, quotes, wrong sex, off-topic),
  fall back to a clinical "I don't know / not sure" line, and a bigger or better
  model if the latency budget allows. Also a typed-question intent classifier so
  the deterministic fact layer answers name/location/nausea/smoking/history/consent.
- **The setting did not stick.** After "USE LOCAL AI" and a reload, localStorage
  `proximate.localAiEnabled` read `0`, and the ready toast still said "Refresh
  Proximate to enable dynamic dialogue". Not isolated (headless, no persisted
  profile, so the model also re-downloads every launch); recheck in a real
  browser.
- **Dev-only tooling note:** driving this headless needs
  `import("/src/dialogue/dialogueManager.js")` then `saveLocalAiPref(true)` and
  `preloadLocalAi()`; `getLocalAiState()` reports `backend:"wasm"`.
- Compound questions get one half answered: "history of heart problems or blood
  thinners?" returned family history; "medications and any allergies?" returned
  medications only. The deterministic layer picks one topic per message.
- The "Local AI is ready. Refresh Proximate to enable dynamic dialogue" toast
  appears mid-call, and Refresh reloads the page. Check the call survives a reload
  (autosave is between calls) before leaving that button in a scene. The download
  pill's percentage also restarts (87% then "loading from cache 0%" then "16%").

*Remaining observations from the playthroughs (V unless marked)*
- **Mode picker** on the fresh tree offers only Medical Education Mode and Co-op;
  Career is absent although this file says Career is public. Confirm intended.
- **Scope tooltip leaks to an Unlimited Scope player:** "National Scope: EtCO2
  monitoring and waveform interpretation is AEMT." appears as a title on the Head
  menu. S/V.
- **Region naming mismatch:** the scene header says CHEST, the menu and figure say
  Torso. The body figure is ~60 px wide with 34 px arm hit areas at 1400x900, so
  limb selection is fiddly.
- **Stale and out-of-order feedback:** the Overview pane keeps showing an old crew
  refusal ("Can't, chest's still covered, expose it first") long after the chest
  was exposed; "Exposed: Chest" is stamped in the Done list while the 12 s task is
  still running; the narrative lists oldest first so the newest line sits below the
  fold; the Ask box shows a coached placeholder.
- **Compound results discard information:** a handoff report that never obtained
  allergies still scored "100% of gathered findings mentioned", which grades the
  report against what the player happened to gather rather than what mattered.
- **Dispatch updates spoil the diagnosis** (e.g. "His pills usually fix it in a few
  minutes. Not today.") and the scenario picker prints full patient descriptions,
  including "yellow halos"-style giveaways, in Medical Education Mode.
- **Persisted bag selection between calls** means a second call's kit screen opens
  with the previous bags already on; clicking them again toggles them off and
  disables Roll with no explanation. (Found because the sweep harness did exactly
  this.)
- **Pre-assigned crew task and monitoring:** see the playthrough list above; the
  "Monitor vitals - continuous" assignment never attaches a device.
- **Physiology to report:** HR 88 to 155 within ~3 min of one 0.4 mg SL nitroglycerin
  and death shortly after in rest-pain ACS (known oversized nitro dose); BP never
  auto-cycles, so the deterioration was invisible without a manual re-check and no
  alarm fired.

*Crew-ordered tasks: wrong target, no trace in the UI (user report, 2026-12-02;
verified on the roof-fall trauma call)*
- **Tourniquet goes on the wrong limb.** V. `App.jsx` `tqAttempt` takes
  `LIMBS.find(l=>!m.done['tq@'+l])`, i.e. the first limb in list order, and the
  order UI offers no limb. The patient had an arterial bleed in the RIGHT THIGH;
  the crew put "high and tight on the left arm, windlass locked" and the thigh kept
  bleeding. The patient arrested about 3 minutes after arrival. Crew orders that
  act on the body need a target (limb/site/side), chosen by the player or derived
  from the actual injury, never "first free".
- **IV goes in the first free limb, always 18g,** and ignored the tourniquet: the
  crew IV landed in the same left arm that already had a tourniquet. V.
  `ivAttempt` has the same first-free logic and no gauge/site choice.
- **Orders leave no visible trace.** V. Manual C-spine ("I have the head") writes no
  `done` entry and nothing on the Head overview; the pre-assigned "Monitor vitals"
  writes nothing; tasks with no `report` (`vitals`, `monitor`, `cspine`, `fetch`,
  `glucoseCheck`, all `newborn*`, all `assess*`) return no completion line from the
  generic path (`App.jsx`, final `t.report?...:null`). Crew-attached pulse ox and
  BP cuff show on the Monitor tab (SpO2 50, pulse 196) while the Vitals panel still
  reads "- - -" for every field, so the two panels disagree about what is measured.
  Audit every task in `gear.js` TASKS (92) for: a log line, a Done/Overview entry,
  a state write the UI reads, and the Vitals panel. Add a regression check that
  orders each task and asserts all four.
- **Both panels disagree about the same patient:** during the arrest the banner said
  "No cardiac output" while the Monitor tab showed PULSE 196 bpm, and the player
  is coached by a "this is the moment CPR/defibrillation matters" banner.
- **Order targeting is by card position in the DOM.** S: an order for an EMT who
  cannot start IVs was executed and announced by a different paramedic. Confirm
  whether the Crew tab silently reassigns, and say so in the log if it does.
- **Bleeding menu entries are one wizard.** V. "Tourniquet", "Wound packing" and
  "Direct pressure" all open the same direct-pressure-first minigame, so a
  hemorrhage that needs a tourniquet in seconds is a 5-step flow that starts with
  a dressing; the hold needs a click-and-hold on the wound that the screen only
  mentions in small orange text; a unit arrival mid-hold resets it; a failed check
  logs its message twice (00:39 and 00:44) and the limb Overview then shows that
  message instead of the limb's status.

*Suggested order of attack*
1. Mount `ErrorBoundary` and restore the global error listeners.
2. Round `glu` (and `_map`/`_lactate`) in `vitals()`.
3. Make unit arrival a log line, never a modal or a minigame reset.
4. Stop rendering every task for every responder in the Crew tab.
5. Gate procedures on indication; fix the dead manual-BP gate; make the uniform
   items visible and default-on for the roles that carry them.
6. Remove leaks of unmeasured vitals (drug modal, minigame strip, 12-lead header).
7. Replace the free-text patient path: broaden the deterministic intent layer, add
   output validation and a safe fallback, and do not ship a 0.5B model for speech.
8. Then the minigame redesign (remove printed targets, direct manipulation).

### Medical Simulation clickthrough (2026-12-14, Unlimited Scope, partial)

Method: Chrome clickthrough on a fresh Vite dev server, as a physician. Path:
title, Go on shift, new save, Medical Education Mode, Unlimited Scope, protocol,
Begin, Get the call (random cardiac, STRS-011B, awake 68F), kit (Code 1, four
bags), Roll, Skip to arrival, size-up, Take command, one crew order. Stopped
there; the call, the Monitor/Transport tabs and the minigames were NOT played.
Everything below is V (seen live) unless marked.

- **Crew will shock an awake patient on an order.** V. "Defibrillate — 200J" was
  offered with no rhythm check, no pads and no monitor, accepted, and the crew
  said "Clear! Shocking." The task gate needs an indication (shockable rhythm on
  the monitor) and the pads prerequisite, same class as the existing
  indication-gating item.
- **Crew menu offers procedures with no indication** for an awake, talking
  patient: direct laryngoscopy with Magill forceps, synchronized cardioversion,
  transcutaneous pacing, needle decompression, norepinephrine, intubation-adjacent
  and RSI-adjacent drugs, and a sedation row (midazolam IM/IN). Ordered tasks show
  "fumble" percentages to the player ("0.87% fumble"), which is a hidden mechanic
  leaking into the UI.
- **Scope label mismatch.** V. After clicking Unlimited Scope, the Scope screen
  still printed "CURRENTLY CONFIGURED: National Model 2019 (default)"; the
  next screen said "Unlimited Scope". Check which value the save actually stores.
- **Dispatch subtitle is hidden behind the sound/voice controls.** V. The
  "Dispatched to 108 Maple Ct..." line is overdrawn by the "sound on" and "voice
  off" pills on the walk-in screen.
- **Walk-in clock reads oddly.** V (single observation). The "ON FOOT" timer read
  00:15, then 00:04 about 8 s later with no action in between. Not isolated.
- **Responding kit: Roll is disabled with no explanation** until a response code
  and at least one bag are chosen. Already partly listed under persisted bag
  selection; the disabled state itself needs a visible reason.
- **Crew roster at dispatch is CPR-centric** for a cardiac call with no arrest
  (Compressions, LUCAS, Ventilate, pocket mask on every responder). Already listed
  under pre-arrival unit tasks; confirmed on this call.
- **Take command modal on arrival** appears again on this call, blocks the screen
  and pauses the clock. Already listed; confirmed.
- **Arrival narrative timestamps all read 00:00** for the scene-in-progress lines
  while the clock ran 00:01 to 00:07. Minor.

Not checked this pass: the IV, airway and monitor flows, the 12-lead, the
transport and handoff screens, the diagnosis step, and every bystander and
family interaction. Finish these before treating the list above as complete.

#### Second pass, minigame focus (2026-12-14, static build on :4173)

Run on `vite build` + `vite preview`, not the dev server. The dev server reset
the call twice: `src/` HMR updates from outside this session (10:53 and
later) reload the page and drop the call. Use the static build for any
playthrough. V = seen live.

*Duration and odds shown to the player (the bug you flagged)*
- **Every task and minigame button prints how long it takes.** V. Medical
  menu items show "25s", "15s", "2s" (`Respirations`, `Blood pressure - RIGHT
  arm`, `Capillary refill`). Crew tasks show "25s · 0.04% fumble" on every
  row. A procedure's duration is game-clock internals; the player should learn
  it from the action running, not from a label. Remove the duration and the
  fumble percentage from the button text. Crew odds belong in the engine only.
- Crew rows that show a fumble value also leak a hidden failure model that can
  be read as a percentage (the 2.75% rows are the physician procedures).

*Minigames (V unless marked)*
- **Synchronized cardioversion fires on a 46-82 year old with a pulse.** V.
  Cardiac monitor modal shows HR 46 to 49 while the Vitals panel reads dashes.
  Three checklist buttons (hands off, oxygen away, "I'm clear") gate the
  shock, and the "Deliver" button appears once they are ticked. No pads are
  required: the shock fires with no pads applied, and the monitor says "waited
  for the R wave and fired cleanly" at 100 J. There is no rhythm indication
  gate (a sinus bradycardia at 46 is not a cardioversion indication).
- **Cardioversion energy slider** starts at 100 J and the helper text prints
  "(about 50-100 J)". Printed target, same class as the "aim for about N" items.
- **Cardiac monitor header labels SpO2 as "SPEED".** V (label on the
  cardioversion modal reads "SPEED 98%"). Check the label source.
- **Cardioversion and monitor modals show live HR and LOC with no leads on the
  patient.** V. Same measured-only leak noted for the drug modal, now on the
  defibrillator.
- **Synchronized cardioversion Overview line is stale.** V. After the shock
  fired, Overview still reads "You call, Clear! Nobody is working on the
  patient. Complete the shock safety check before delivery."
- **Sternal IO: a percent slider and an arbitrary "Drive" press.** V. Printed
  "Advance with steady pressure until you feel a give (0%)" and a single "Drive"
  click returns "No pop yet, still in the periosteum." Driving is one click, not
  held pressure. IO on an awake, talking, tachycardic 63-year-old with no
  indication is offered and runs.
- **IO "Difficulty: routine" label** is shown on the minigame header. V.
- **A failed IO attempt starts a "Repositioning..." task** on the player's own
  hands for 5 s ("Your hands are full"). The player did not choose it. V.
- **Manual BP has no cuff gate.** V (already listed; this pass confirmed it).
  "Blood pressure - RIGHT arm" with no cuff and no stethoscope returns 116/89
  after 25 s of flat timer. With the BP cuff applied (see next item) it returns
  118/63. The cuff does nothing for the reading in the timer path.
- **BP cuff minigame is reachable** through "Apply the BP cuff" (earlier note
  said `BpMinigame.jsx` was dead code; the cuff flow exists under a different
  entry point). It prints "2. Line the artery mark up over the brachial artery:
  15%. (aim for about 50)" over a percent slider. Same printed-target defect.
  Cuff size buttons are child/adult/large with the "about 80%" rule printed.
- **Duplicate Overview lines.** V, repeatable. Every completed or failed
  minigame writes its outcome to the Overview twice ("They gag on it..." x2,
  "Too short..." x2, "No pop yet..." x2, "Not enough blood..." x2). Likely two
  writers (action log and Overview) both appending. Affects every flow.
- **Airway minigame fails by the coaching text, post hoc.** V. OPA on an awake
  patient with a gag: "They gag on it. An awake patient with a gag reflex needs
  an NPA, not an OPA." The gag check is never a step the player performs; the
  correct answer is announced after the attempt. NPA size "small" then "Too
  short. It doesn't hold the tongue off the pharynx." (The failure is correct;
  it is announced in the Overview and the Quick View, with the answer.)
- **Airway category offers the whole list on an awake patient.** V. Head-tilt,
  jaw-thrust, OPA, NPA, SGA, ETT, cricothyrotomy, direct laryngoscopy, BVM,
  pocket mask, CPAP, transport ventilator, NRB and C-spine are all live on a
  breathing, talking 59-year-old with no complaint or gate.
- **Endotracheal intubation first screen prints the grade.** V. "Adjust blade
  lift to bring the cords into view (grade 1)." Also no RSI or sedation gate.
- **BVM first screen gives the technique with the answer.** V. "Get a seal with
  the C-E grip: thumb and finger make a C over the mask, the other three fingers
  lift the jaw." BVM on a breathing patient has no observed reason.
- **OPA and NPA size pickers are select dropdowns** with the sizing rule printed
  ("Measure: corner of the mouth to the earlobe matches a small airway."). V.
- **Glucometer is a numbered coaching script, and failure is announced.** V.
  Steps 2 to 4 print "Clean the side of a fingertip... Wet alcohol skews the
  reading", "Lance the side of the fingertip, not the pad. It hurts less and
  bleeds better", "Press and hold... not so hard you dilute it with tissue
  fluid". The meter then reads "Not enough blood. The meter throws an error,
  start again with a fresh strip." The strip-prep sequence is a checklist, not
  a skill check.
- **Bleeding control shows a wound on an uninjured arm.** V. "Right arm: No
  visible injury" in the Overview, while the bleeding control minigame draws a
  red wound on the arm and says "Get a barrier between you and the right arm
  wound before you touch it." Same defect as the earlier leg example. The
  dressing choice is a select dropdown ("Choose what you press with...").
- **Dressing placement is a button with no choice to make.** V. "Place the
  dressing" is enabled before any dressing is picked from the select.
- **IV on the crew, with no site or gauge chosen.** V. "Establish IV access"
  started for Paramedic Nakamura with no site prompt; it finished as "Eighteen
  in the left arm, flushes clean." The site and gauge were picked by the game.
  The medical menu has no IV minigame on the arm (left arm offers glucose, BP and
  pulse only), so the crew path is the only IV path found this pass.
- **Layout jumps 70 px** when the "Repositioning..." or "Right-arm pressure..."
  task bar appears above the medical menu. V. The Patient figure and the menu
  move under the cursor during a click.
- **Auto-started "Repositioning" tasks** follow failed or finished minigames
  (after the IO attempt and after the glucometer failure) with no player order.
  V. They lock the hands and block the next action for 3 to 6 s.
- **Local AI "ready" toast** sits over the Notification area and the kit screen.
  V, on a fresh origin after the model finished downloading. It has a "Refresh
  Now" button that reloads the page and drops the call (already listed as a
  reload risk).
- **Cardioversion, IO and BP all keep vitals on the modal but the Vitals panel
  reads dashes** until the monitor is attached: the measured-only rule holds for
  the panel and not for the minigames.

*Third pass, short (same static build, same call)*
- **Palpation is a 25 s timer with no interaction.** V. "Palpating abdomen...
  25s" then a single result line ("Soft. Non-tender.") with no hand movement,
  no quadrant choice and no tenderness probe. Same class as the flat BP timer.
- **Monitor header reads "1 ATTACHED" while the body says "Nothing is on the
  patient."** V. The count and the empty-state text disagree.
- **Pulse oximeter arrives as PR and SpO2 but HR stays dashes.** V after a crew
  order. The Vitals panel then shows PR 53 and SpO2 98% with HR "- - -", so the
  panel splits one pulse reading into two rows.
- **Stale BP is labeled honestly** ("STALE · 03:38 OLD") once the reading ages;
  noted as working, not a bug.
- **Crew order target is unclear.** Not verified: the "Attach pulse oximeter"
  order was issued from a button I could not map to a named crew member. Confirm
  which responder executes a crew order and whether the log names them.

*Design changes needed (general, from the three passes)*
- **Too many buttons on screen.** Measured 2026-12-14 on the Crew tab with six
  responders: 391 `<button>` elements, because every responder gets the full
  task menu (about 65 rows each, plus Bystander). The Crew tab is the default
  landing tab after "Take command", so the first thing the player sees is that
  wall. Change: show the roster and a per-person drawer, and list only the tasks
  that person can do now (licence and indication), with a search or category
  filter.
- **Medical Menu is a catalog.** The region views list every action in the
  category whether or not it applies to the body or the patient (14 buttons on
  the torso for an awake patient with no complaint). Change: show only actions
  with an indication, and collapse the rest behind "More".
- **Duplicate rows for one action.** The same task appears in the Medical Menu,
  in the Crew list, and in the pre-arrival assignments. Change: one source of
  truth per action, with the Crew list as an order screen only.
- **Printed help on every step.** Numbered scripts, printed targets, and sizing
  rules sit on screen during each minigame (see the minigame sections above).
  Change: a hint button, off by default.
- **Odds and durations on every row.** Remove them from the player UI (see the
  duration item above).
- **Overlapping and shifting chrome.** The toast, the Notification Center, the
  task bar, and the sound pills cover or move the play area. Change: one fixed
  status strip, and no layout change on task start.

*Fourth pass: crush trauma (CRUSH-001, both legs under a girder, awake)*
- **Tourniquet opens the direct-pressure wizard.** V. "Tourniquet" on the right
  leg opens "Bleeding control — right leg": "Choose what you press with...",
  "Place the dressing". Already listed; confirmed on a real limb. A tourniquet
  for a pinned, bleeding leg should not start with a dressing.
- **Crush leg is examined before it is exposed.** V. The right leg actions
  include tourniquet, splint, packing and traction splint while the pant leg is
  still on; "Remove pant leg", "Cut pant leg (shears)" and "Remove shoe" are
  listed as separate 5 to 15 s tasks with durations printed.
- **Transport is available while the patient is still pinned.** V on screen:
  "Doors shut — transport" is enabled with the right leg DONE but no extrication
  step recorded. The game does not show a girder or extrication gate. Not clicked
  through to the hospital.
- **Destination cards collapse to two hospitals.** V. Nearest, Regional Trauma,
  Cardiac and Stroke resolve to Ridgeline or Northwood Heights, and each card
  says "~3 min". The choice has no time tradeoff, so it is still a label choice
  (partly fixed from the earlier single-hospital map).
- **"Regional Trauma Center" lists "Trauma Level III."** V. The label promises a
  trauma center, and the hospital underneath is Level III; the card does not
  explain what that means for the patient.
- **Driver line:** "You — no crew to drive, took the wheel yourself" with four
  responders staying on scene, two of them paramedics. Already listed; confirmed.
- **Narrative lines are good and should be kept.** V. "He looks — and this is
  the problem — fine." Written as a physician-facing cue, not a score.

*Fifth pass: collapse call (CARD-046, 64M, repeatedly losing and regaining a
pulse; the scenario picker's Cardiac dropdown, set by value)*
- **Narrative says the monitor was attached; it was not.** V. "He gasps and
  starts moving as the monitor is attached — pulse back" while every Vitals row
  reads dashes and the Monitor tab is empty. The scripted narrative runs ahead
  of the state it describes. Narrative lines that report a device or a reading
  must be gated on that device or reading existing.
- **A crew order for leads gives no visible response.** V (partly). "Apply
  leads / acquire 12-lead" ordered to Paramedic Mensah: no CREW WORKING bar, no
  activity line and no change in the Vitals panel after 40 s. The order may have
  been accepted and not shown; not confirmed either way. Same class as the
  "orders leave no visible trace" item.
- **Scene dispatch and arrival are consistent with the call.** The dispatch line
  "collapsed a third time as you arrive" matched the arrival. Kept as good.
- **Picker needs a tooltip or label for the case set.** The Cardiac case list is
  a dropdown per system with a "Go" button and no preview; a player cannot tell
  which case they are picking without opening it. Change: show the dispatch
  summary before "Go".

*Sixth pass: chest compressions on CARD-046 (same call, static build on :4173)*
- **Compressions run with no pulse check.** V. The narrative has the patient
  "pulse back" at 00:00, the Vitals panel has no pulse, and "Chest
  compressions" starts from the menu with no indication gate. Same class as
  the indication-gating item: compressions need a pulseless patient on the
  monitor or a palpated absent pulse.
- **Rate and depth are read from three presses.** V. Three clicks on the chest
  reported "3 compressions at an average 4.0 cm ... about 114/min". A per-minute
  rate cannot be derived from three events. Compute it over a sliding window, or
  show "too few to judge" until enough presses exist.
- **Depth is a slider with the target printed beside it.** V. "Depth you are
  actually delivering 4.0 cm" next to a depth slider, and "Aim for 5 to 6 cm at
  100 to 120 a minute." The depth the player delivers should come from how they
  press (force, point, release), not a slider. Same class as the percent sliders
  in the minigame section.
- **Unit arrivals interrupt the minigame and reset it.** V, twice. PD 755 and
  Engine 48 each opened a "Take command" modal mid-compression, and the minigame
  reopened at Compressions 0. This is the existing interruption-policy item,
  confirmed on compressions, which is the most time-sensitive procedure in the
  game.
- **Hand-off target does nothing until a target is chosen.** V. "Swap in" with
  the "Hand off compressions to..." select left blank gave no result and no log
  line. Disable it with a reason, or name the first valid responder.
- **Crew menu offers drugs with no indication.** V on the arrest-adjacent
  roster. Naloxone, ketamine ("severe agitation"), olanzapine ODT ("agitation"),
  midazolam IM/IN ("severe agitation"), nitrous oxide and a full set of pediatric
  and newborn rows are all offered to every responder on a 64-year-old male with
  no opioid, agitation or pediatric complaint. Gate drugs on the indication and
  the patient's weight and age, the same way the medical menu should.
- **Newborn and obstetric rows on a male patient.** V. "Dry & stimulate the
  newborn", "Bag the newborn (PPV)", "Newborn chest compressions (3:1)",
  "Displace uterus leftward" and "Fundal massage" are offered to each responder.
  Already listed under the CPR-centric roster; confirmed on this call, and the
  newborn rows should not appear for an adult male at all.
- **Fumble odds differ per responder for one drug.** V. "Defibrillate — 200J" is
  0.09% for Paramedic Mensah and 2.50% for Paramedic Kristensen, and "Epinephrine
  1mg IV/IO" is 0.79% for Kristensen and 1.02% for AEMT Srisuk. The odds are an engine-side model that
  the UI exposes. Remove them from the player UI (already listed).
- **Narrative says "pulse back" before anything could show it.** V. The arrival
  line "He gasps and starts moving as the monitor is attached" runs at 00:00,
  before any device is on the patient. Listed under the fifth pass; confirmed
  again here with compressions running.
- **Stale Overview entry.** V. "Can't, chest's still covered, expose it first"
  stays in the narrative at 00:23 after the chest was exposed. Already listed;
  confirmed again.
- **Good, keep:** the crew refusal to start compressions through a covered chest
  is friction the design wants. The compressions stop line names the depth, rate
  and target fraction, which is the right kind of feedback once the inputs are
  real.

*Seventh pass: penetrating chest wound (TRMA-028, 32M, stab wound to the left
chest with tension physiology; the scenario picker's Trauma dropdown, "Stab wound
to the chest", static build on :4173)*
- **The physician menu offers no chest seal or needle decompression.** V. After
  "Remove shirt — chest" the torso menu lists chest compressions, LUCAS, cardioversion,
  12-lead, monitor leads, defib pads, eFAST, warming and a PA catheter, but neither "Apply
  vented chest seal" nor "Needle decompression". The crew menu offers both. The
  player can only do the indicated procedure by delegating it, so the most
  time-critical trauma intervention is missing from the player's own hands. Gate
  on the wound and the exposed chest, and list it in the physician menu too.
- **The injury is labeled minor.** V. The chest region reads "Puncture/
  penetration — minor: Small penetrating wound, actively bleeding," while the
  exam in the Overview says breath sounds absent on the left, hyperresonant to
  percussion, trachea shifting, neck veins distending. The label should come from
  the same state that drives the exam, or the player is told the wound is minor
  for a tension pneumothorax.
- **Needle decompression works and is worth keeping.** V. Crew order to Paramedic
  Shevchenko: "CREW WORKING", then "In. Air rushed out — pressure is off." The
  narrative reports the effect the mechanism should produce. Vitals stay
  dashes because no monitor is attached, so the player cannot see the change
  without first attaching a monitor. That is the measured-only rule working.
- **The AMA refusal is offered to a gurgling, semi-conscious patient.** V. The
  Transport tab lists "Patient refuses transport (AMA): Assess capacity..." for a
  patient who is supine, semi-conscious and gurgling. Capacity cannot be assessed
  in that state. Hide the option when the patient's level of consciousness rules
  it out.
- **"Load and go" is enabled with nothing measured.** V. Transport is available
  with no vitals, no monitor, no IV, no pads and no BP on a patient in tension
  physiology. The copy says the impression need not be declared until wheels-down,
  which is the coaching line already listed; the transport gate itself is missing.
- **Pre-assigned crew rows offer compressions and LUCAS to a breathing man.**
  V. The dispatch-time roster for Squad 3, Squad 7 and Medic 3 offers
  "Compressions" and "Apply mechanical CPR device (LUCAS)" on a patient with
  gurgling respirations and a pulse. Already listed under the CPR-centric roster;
  confirmed on a trauma call.
- **Narrative lines repeat on arrival.** V, minor. "Squad 3 is already on scene"
  is logged at 00:00 and again at 00:16. The same line should not re-log.
- **Scope label mismatch, confirmed again.** V. "CURRENTLY CONFIGURED: National
  Model 2019 (default)" still shows after picking Unlimited Scope.
- **Good, keep:** the scene narrative for this case ("bubbles with each breath,
  breath sounds are gone on the left, the trachea is drifting") is the right kind
  of clinical cue, and the crew refusal and "Hands full" wait on a second task are
  consistent with the one-task-per-person rule.

*Eighth pass: ECG leads on a healthy patient (TEST-000, the Test Patient, Unlimited
Scope; static build on :4173)*
- **The leads minigame is physical and works.** V. Prep the skin, then drag four
  electrode stickers onto the body. Each drag lands where it is dropped, and the
  stack counter updates. Keep it, and build the 12-lead on the same pattern.
- **The misplacement message names the electrodes and the fix.** V. "Leads
  misplaced (RL, LL). Reversed limb leads invert the tracing and can mimic a
  rhythm change. Redo it." The consequence is taught, but "(RL, LL)" names the
  exact error. Give the consequence and the location of the stickers that are
  wrong on the figure, and let the player find the rest.
- **A failed leads attempt starts a "Repositioning…" task on the player's hands.**
  V. "Repositioning… 5s" begins with "Your hands are full" after the message,
  with no order from the player. Same defect as after the failed IO. Do not
  start a task the player did not choose.
- **Torso menu on a healthy, alert, 35-year-old lists arrest and device items.**
  V. Chest compressions, LUCAS, synchronized cardioversion, magnet to suspend ICD
  therapy, Valsalva, a pulmonary artery catheter, defib pads, and eFAST are all
  offered. None has an indication on this patient. Same catalog defect as the
  medical menu item, confirmed on a patient with nothing wrong.
- **Scope label mismatch, confirmed a third time.** V. "National Model 2019
  (default)" still shows after Unlimited Scope.

*Not reached this pass*: the 12-lead acquisition itself, LUCAS on an arrest, pads
and a shock on a real arrest, splint, chest tube, tourniquet on a real limb,
draw-up, IM and IN drugs, the handoff and diagnosis steps, and the Declare-death
path (deliberately not clicked: it ends the call with no confirm, already listed).
The chest seal was not placed by anyone, because it is not in the physician menu.

#### Hand-holding audit (2026-12-14)

Collected from the passes above. Each item is a place where the game does the
player's work, narrates the steps, or shows the answer. Remove or make opt-in.

*Buttons that act for the player*
- "Prep skin" (ECG leads) and "Done" after each electrode stack: the player should
  scrub the skin and place the stickers without an advance control.
- "Place the dressing" enabled before any dressing is chosen (bleeding control).
- "Swap in" / hand-off buttons that move a responder's job (compressions) without
  the player doing the handoff.
- "Skip to arrival" (response screen) and "Roll — Code 3" with the kit already
  chosen: the player should not need a pre-arrival skip button.
- "Drive" on the sternal IO: one click instead of sustained pressure.
- "Stop compressions" and the depth slider: the player should decide rate and depth
  by how they press, not by a control.
- "Repositioning…" tasks that start on the player's hands after a failed IO or
  leads attempt. The game moves the player without an order.
- "Take command" modals on every arrival.
- The crew IV picks site and gauge itself. The tourniquet picks the first free
  limb, not the player.
- "Attach the BP cuff" and cuff sizing, which pick the size from a printed rule.

*Walkthrough and coaching text*
- Numbered step scripts in the glucometer, IV and BP flows ("1. Pick a cuff size...
  2. Line the artery mark up...").
- Sizing answers printed on the screen ("corner of the mouth to the earlobe matches
  a LARGE airway"; OPA and NPA size pickers with the rule beside them).
- The BVM first screen gives the grip ("C-E grip...").
- The ETT screen prints "(grade 1)" before anything is seen.
- The cardioversion screen explains synchronization and T-wave risk, then asks for
  SYNC.
- "Aim for about N" and "about 50-100 J" printed beside every slider.
- The IO and CPR flows print target depth and rate; BVM draws the target band.
- "Your hands are full — but you can still ask..." and other pop-up explanations of
  what the player is about to do.
- Transport copy that explains when the impression is declared.
- Ask-box placeholders ("When did this start?") and the monitor empty state.

*Answers revealed before or after the attempt*
- "They gag on it. An awake patient with a gag reflex needs an NPA, not an OPA."
  The gag check is never performed by the player.
- "Leads misplaced (RL, LL)" names the exact electrodes.
- "Too shallow" or "Too short" announces the failure with the fix.
- Duplicate outcome lines in the Overview.
- The stab wound labeled "minor" while the exam describes an open pneumothorax.
- Drug and procedure menus that list the indication in the label.

*What to keep (not hand-holding)*
- The leads, IV drag-and-palpate and ETT placement steps are physical: the player
  moves the object and the result follows.
- Needle decompression's "Air rushed out — pressure is off" is a consequence the
  player causes and reads from the patient.
- Stethoscope recordings with free-text "what do you hear".

*Principle.* If the player could not do this step on a real patient, the game
should not do it either. If the player can do it, the game should show the result
of their hands, not the instruction.

### Zero-To-Hero / life-sim bug reports (`docs/bugreports/`, 2026-12-02; originals of the fixed ones are in `docs/archive/bugreports_fixed_originals_2026-12-20.tar.gz`)

The reports `access`, `clock`, `hubui`, `shifts`, `events`, `chapters`, `saves`,
`transport` and most of `conduct` are fixed with regression tests
(`verifyLifeAccess`, `verifyLifeLoop`, `verifyLifeCalls`); the per-bug record is
in the `FIXED_*.md` files there. Still open below; items marked "Confirmed in
source" were re-read 2026-12-14, the rest are as the reports state them:

*Wardrobe (`src/campaign/clothing.js`; a delegated fix was rejected because it
broke the 2-day online delivery check, retuned `loosetee` with no anchor, and
regressed `verifyPatientExposure`)*
- `soil()` accepts a negative amount, so it can clean clothes for free (no
  clamp at 0). Confirmed in source.
- `buy()` does not validate `source`: an unknown source is charged mall price and
  goes straight into the closet. Confirmed in source.
- `launder(null)` returns `{}` instead of preserving the missing closet.
  Confirmed in source.
- Putting on a dress does not clear the outer layer (it clears top and bottom only).
- `previewWarmth()` on an unknown item reports a negative delta.
- `wornStats()` gives -1 pro/style per dirty piece, so totals go negative and feed
  `life.js` social/reputation math. Confirmed in source; decide whether negative
  is intended before clamping.
- `thriftRack()` returns fewer than `THRIFT_STOCK` sets when the catalog is small;
  its seed wraps at 2^32 on very large day numbers (low impact).
- Needs a design call: same-day online delivery in `receiveDeliveries()`; patient
  clothing for unknown outfit types (e.g. `gown`), empty outfit `{}`, missing
  `head`/`neck` lock regions, `initialShoes()` ignoring clothing. Do not "fix" the
  patient locks so a top alone exposes the torso; that is wrong and regresses the
  60/60 exposure suite.

*Conduct (`src/campaign/conduct.js`)*
- `drugTest()` takes `rng` and discards it (`void rng`). Dead parameter.
- `hungover()` resets `peak` to 0 when BAC decays; not reproduced, but fragile
  with overlapping sessions.
- Alcohol `dependence()` counts calendar days, so drinking at 23:00 and 01:00
  counts as two days (design note, gameable).

*Zero-To-Hero visual audit (`ZTH_visual_audit.md`)*
- Life path and campaign letter screens overflow a 720 px viewport by ~6 px.
- Metro tab is the generated regional map, not linked to travel or hub places.
- Street routes are drawn on the plan grid but travel time still uses `roadKm`
  (1.25 x straight-line).
- Pack panels never re-audited; `auditZthScreens.mjs` crashes on navigation.
- Phone apps other than Messages, Phone, Settings and the store are mostly
  "Nothing here yet" placeholders.
- `LifeHub` panel toggles do not close other open panels (UI only, from `hubui`).

Closed 2026-12-01 (second batch), all three with new regression suites:

- OD-003's "cyanotic" prose. The ENGINE was right and the prose was wrong:
  visible cyanosis needs a monitor reading in the 80s, and the untreated
  patient sits at 92-93% all call. Title/update/impression now describe slow
  shallow breathing and pinpoint pupils. The opioid Emax ceiling in the queue
  is a separate, still-open item; it was not the cause of this one. Pinned by
  `verifyScenarioProse.mjs`, which gates every scenario claiming visible
  hypoxia against its own measured monitor nadir.
- Physician tibial IO was never hidden. It is correctly gated by the clothing
  lock and reachable the moment the leg is exposed; no new site needed.
  Answered and pinned by `verifyPatientExposure.mjs`.
- **Defib pads could be applied through a shirt**, by the player AND by crew:
  `DEVICES.pads` carries `region:"torso"` exactly like `DEVICES.leads`, but
  the earlier leads fix listed only its own id in `CLOTH_LOCK.torso`. Found by
  enumerating `DEVICES` against `CLOTH_LOCK` while checking the tibial IO item.
  One added entry closes both paths, since the player gate and crew
  `deviceRegionLocked` both key off that list. The crew refusal line also
  hardcoded "the leads" and "his"; it now names the real device and uses
  `pron()`.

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

### Story mode playthrough (2026-12-17, static build on :4173)

Method: Chrome clickthrough of Story Mode (Zero-To-Hero), New Story, community
college path, character creation, four self-reflection questions, Normal
difficulty, the moving-day apartment, then the Corner Diner cardiac arrest
(Dana Reyes, CPR taken over and stopped after two presses). Stopped there.
Everything below is V (seen live) unless marked.

- **Story clock does not advance through a scene.** V. The header reads
  07:00 Monday throughout the diner. The narration says "You end up at the
  Corner Diner for dinner", "a couple of minutes in", and "Eight minutes later the
  ambulance crew takes over", and the clock never moves. The scene also jumps from
  the apartment to the diner with no travel time.
- **The CPR outcome is scripted, not derived from the presses.** V. Two presses
  on "Chest compressions", then "Stop compressions", produced "She keeps counting
  and keeps correcting you... Eight minutes later... he has a pulse when they wheel
  him out", then Dana says "You did good. Most people freeze." The player did two
  compressions. The outcome must come from the compressions delivered (depth,
  rate, continuity) and the patient's state, not from a Stop button. Same class as
  the narrative-gating rule for devices and readings.
- **Compression stamina does not move.** V. The Stamina bar stays at 100% after
  two presses. Either it is not wired to the minigame or the fatigue model is
  inert (measure the effect at the far end, as with `pat.spo2`).
- **Compressions give no quality feedback before the outcome.** V. "Rate: too few
  to judge" is the only readout after two presses; depth is not shown. Feedback
  should come from how the player presses.
- **Top-right icons collide during the minigame.** V. A tooltip "S" overlaps the
  settings button while the compressions modal is open, and a new unlabeled
  heart icon appears after the arrest.
- **Intro caption is hard to read over the window.** V. The italic line under the
  dorm room image ("Looking out at the campus quad...") sits on the bright window
  and has poor contrast.
- **Character sprite is clipped by the dialogue box.** V. The sprite's lower body
  runs under the bottom dialogue panel and overlaps the bed and table in the room.
- **Dev server (`npm run dev`, :5173) resets to the title screen.** V. Repeated
  reloads dropped the call during setup and returned to the main menu, with no
  source edit in between. The static build on :4173 did not reproduce it. Use the
  static build for playthroughs, as the 2026-12-14 note already says.
- **Community college path says "Welcome to Northwood".** V (single observation).
  The choice is labeled community college; the welcome line names Northwood. Confirm
  whether Northwood is the town or the college the player just chose.
