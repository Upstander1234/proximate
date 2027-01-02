#!/usr/bin/env node
// tools/runNodeTests.mjs -- plain-node test runner for Proximate.
//
// Runs an explicit allow-list of verification scripts from src/scripts/ that:
//   1. load and run under plain `node` (no browser, no dev server, no wall-clock waits),
//   2. do NOT import the proprietary physiology engine, directly or transitively
//      (src/physiology.js, src/physio/**, src/ecg.js, src/twelveLead.js,
//      src/twelveLeadElectrodes.js, src/data/drugs.js, src/data/procedures.js),
//   3. give a stable pass/fail result on every run.
//
// Usage:
//   npm test                      run every script in ALLOW_LIST
//   node tools/runNodeTests.mjs --list
//   node tools/runNodeTests.mjs --only=verifyLifeLoop,mapGraphValidate
//   node tools/runNodeTests.mjs --timeout=180000
//
// To add a script: confirm by hand that (a) `node src/scripts/<name>.mjs` exits 0
// twice in a row, and (b) its import graph (following relative imports) never
// reaches a protected path listed above. Then add its name to ALLOW_LIST.
//
// A script in ALLOW_LIST that is not in this branch yet is skipped with a note,
// so this runner can gate every branch on its own before the other branches land.
//
// Deliberately NOT in this list (checked 2026-12-30 on 3d-game):
//   - Engine and physiology suites (physiologyValidation, mechanismWiring,
//     scenarioSweep, pkAudit, curveDrugAudit, conservationAudit, renalValidation,
//     arrhythmiaEfficacy, pregnancyBenchmark, verifyRestingState,
//     verifyFluidKinetics, verifyHemorrhageReflexes, verifyScenarioProse,
//     verifyPatientExposure, ausculRetimeTest) are proprietary engine work.
//   - Scripts whose relative import graph reaches a protected module, even when
//     the test itself only uses pure logic: verifyItemTypes and
//     verifySubmitQuestionDrafts (-> src/ecg.js), verifyEducationCore (-> src/ecg.js
//     through the study question bank), verifyDialogueNonBrowser
//     (-> src/physio/conditions.js), verifyIncident (-> src/physio/wounds.js),
//     verifyDispatchCaller and verifyDispatchCalls (-> src/physio/patient.js),
//     verifyDispatch, verifyDispatchRadio and verifyDispatchSave
//     (-> src/physiology.js and src/physio/*).
//   - verifyTemplateBuckets: samples template pools at random and passes or
//     fails depending on the draw (observed 15/0, 14/1, 13/2 on identical
//     code), so it cannot gate CI.
//   - verifyHands, verifyCallRuntime: import the engine through call modules.
//   - The Playwright scripts in tools/browser/ (need Chromium and a dev server;
//     set PROXIMATE_CHROMIUM to a browser binary to run them by hand).
//
// Added for UI, accessibility and performance (team 15):
//   - verifyQualityGovernor: pure rule in src/sim3d/render/qualityGovernor.js.
//   - verifyLoadProgress: pure numbers and labels in src/sim3d/ui/loadProgress.js.
//   - verifyCaseSearch: pure search in src/sim3d/call/caseSearch.js, also run over
//     src/data/scenarios.js (content data; its only import is src/nitroCause.js).
//   - verifyCaseBoardText: pure call board text in src/sim3d/ui/caseBoardText.js.
//   - verifyKeyList: the plain data in src/sim3d/ui/keyList.js.
//   - verifyUiWiring: reads source files as text; checks that the loading screens,
//     the lazy start menu pages, the adaptive quality hook, the customizer layout,
//     the case search and the call board stay wired as their tests expect.
//
// Added for mass casualty and major incidents (wishlist W197):
//   - verifyMciTriage: START triage rules in src/mci/triage.js (pure).
//   - verifyMciOrder: loading order, hospital spread and multi-patient scene
//     boards in src/mci/order.js and src/mci/scene.js (pure).
//   - verifyMciBoard: resource board, objectives and after-action report
//     rules in src/mci/board.js, objectives.js and afterAction.js (pure).
//   - verifyMciIncident: the mci and casualty incident domains, controller and
//     resource board over the dispatch core, city map and scenario data.
//   - verifyMciResume: save/resume, old saves without the mci domain, and
//     speed with 150 casualties over the dispatch core and city map.
//   - verifyMciWiring: MCI modules, desk and 3D scene boards stay wired and
//     free of protected imports (source text plus the pure scene board).
//
// Added for the witness and caller retelling (wishlist W237):
//   - verifyTestimony: first telling, same/new/changed/dropped/order comparison,
//     every retelling variation, plain refusals and plain recorded notes in
//     src/incident/testimony/story.js (pure).
//   - verifyTestimonyPanel: the "What people said" panel driven with a fake DOM,
//     plus the call review sentence and the call3d wiring patch and workflow.
//
// Added for the 3D call start crash (a temporal dead zone error in call3d.js):
//   - checkImportCycles: static import graph from src/sim3d/game/call3d.js; lists
//     every cycle and fails on a cycle that reads a cycled import at top level.
//   - verifyCallStartTdz: setup order in buildCall3d (catches a const/let read
//     before its declaration), the sim clock fix, and, when dist is built, loading
//     the built call3d chunk in a Node harness with a stubbed DOM.
//
// Added for the superclass crash ("Class extends value undefined" when the 3D
// station opened):
//   - verifyChunkCycles: when dist is built, static import graph of the built
//     chunks; fails if the Babylon barrel and a 3D chunk import each other, or
//     if the entry chunk statically imports the babylon chunk (iOS Safari tab kill).

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_DIR = join(ROOT, "src", "scripts");

// name -> why it is safe to run here (kept short; the header has the rules).
export const ALLOW_LIST = [
  "mapGraphValidate",            // street graph integrity over src/data/maps.js
  "verifyAdaptiveBlueprint",     // education adaptive exam blueprint
  "verifyStoryEvents",           // career story event schema and text
  "verifyLifeLoop",              // life-sim loop: calendar, courses, needs, jobs
  "voiceCommandMatcherTest",     // pure voice command matcher
  "verifyJotPad",                // call notes formatting
  "verifyRoughRide",             // rough-driving review logic
  "verifyMicTone",               // calm or shout tone with the patient and family (W072)
  "verifyStationBayDoors",       // every station's bay opens on open ground (W091)
  "verifySimClock",              // simulation clock
  "verifyShiftScore",            // shift score aggregation
  "verifySyntheticDifficultyCalibration", // education difficulty checks
  "verifyDispatchResources",     // dispatch roster and resource planning
  "verifyBodySystems",           // every scenario maps to a body system
  "verifyScenarios",             // scenario ids, required fields, specialty destinations
  "verifyLectures",              // lecture coverage for every course session
  "verifyDispatchReopen",        // dispatch: close and reopen an incident, save/resume
  "verifyDispatchDuplicates",    // dispatch: duplicate-call suggestions
  "verifyDispatchSummary",       // dispatch: end-of-shift summary statistics
  "verifyHospitalStatus",        // hospital capability profiles and the live status board
  "verifyHospitalAccept",        // need from the call, accepting or refusing a destination
  "verifyHospitalReceiving",     // receiving desk: activation, bay, nurse, offload, belongings, release
  "verifyDispatchHospitalBoard", // dispatch: hospital status, diversion and destination advice
  "verifyQualityGovernor",       // adaptive graphics: frame-rate governor rule
  "verifyGraphicsAutoLower",     // adaptive graphics: notice and automatic-lowering off switch (W394)
  "verifyDeskTimers",            // dispatch: status timers and quiet-crew welfare check (W312)
  "verifyFirstCallMenu",         // start menu: direct first-call button and WIP labels (W001)
  "verifyLoadProgress",          // loading bar numbers and labels
  "verifyCallLoadStages",        // 3D call loading stages and real progress shares
  "verifySirenEcho",             // siren echo rule between tall buildings
  "verifyCrumple",               // vehicle crumple zone rule and limit
  "verifyAnkleCall",             // ankle call leg exam and ice pack rules
  "verifySeasons",               // world seasons: palette, bare trees, sidewalk dressing
  "verifyMapLabels",             // map unit labels: overlap hiding on the zoomed-out map (W148)
  "verifyWallSounds",            // muffled sounds through walls near walls, doors and pipes (W343)
  "verifyResponseMode",          // per-call lights and siren or quiet response choice (W311)
  "verifyCaseSearch",            // Medical Education Mode case search
  "verifyFullControls3d",        // picked cases run in 3D; legacy switch only for choking cases
  "verifyGameLoop",              // shared 2D/3D game loop tick and fixed step
  "verifyCaseBoardText",         // station call board text
  "verifyKeyList",               // pause menu key list data
  "verifyCabNotes",              // caller notes on the cab MDT and the phone-width card
  "verifyBankUnified",           // credit union checking is spending money; transfers show in both balances
  "verifyDay1Call",              // day 1 diner cardiac arrest: first evening, 911 then CPR, clock runs
  "verifyOpenersActivities",      // W101: hands-on openers and real-time long activities
  "verifyTransitTravel",          // W106: bus, metro and train linked to travel on real routes
  "verifyRelationships3d",        // W110: eight relationships, on-shift moments, partner morale
  "verifyCabNeedles",             // Type III cab fuel and temperature needles with fuel and engine temperature
  "verifyFlashlight",            // player light cone, crew headlamp and key/touch wiring
  "verifyInjuryRepeat",          // awake head-injured patient repeats their own question
  "verifyCallCrewSeat",          // who drives and who rides in the patient compartment
  "verifyHalfAsleep",            // late-night door answer, slower speech and sleepy greeting
  "verifyTourniquetTime",        // marker time on a tourniquet and elapsed-time readout
  "verifyUiWiring",              // UI wiring: loading screens, menu split, customizer, governor
  "verifyCareerRanks",           // career ladder: ranks, promotion, duties (careers content pack)
  "verifyCareerScreen",          // 3D career and roster screen data, and its start menu wiring
  "verifyCoopShared",            // co-op: host call state shared with the guest (shared.js, seat.js)
  "verifyFreeHands",             // crew task and free-hands rows on the 3D HUD
  "verifyScenarioObjectives",    // scenario objectives and end-of-call learning points
  "verifySceneVariation",        // scene variation, case codes, dynamic events
  "verifyTraining",              // guided training cases and the education training tab
  // Buildings, stations and scene detail (wishlist W168, W169):
  "verifyHydrantSupply",         // kerb hydrants (sim3d/world/hydrants.js) and fireground supply from them
  "verifyRoadBlocks",            // barricades on closed roads, fire closures, roadBlockView on NullEngine
  "verifyReadiness",             // station readiness board text and wall board (W168)
  "verifyVehicle",               // 3D ambulance raycast vehicle (Havok): rest, braking, turning, reverse
  "verifyVehicleDynamics",       // vehicle grip by weather (ice, snow, rain), load, skids, braking (Havok)
  "verifyVehicleCondition",      // kerb damage, repair and fuel for the vehicle (Havok)
  "verifyVehicleReadiness",      // before-shift ambulance walk-around, pure rules
  "verifyReadinessState",        // vehicle checklist, bay and locker assignments, go-available gate (W168)
  "verifyPatientActions",        // patient pulls at mask and leads, tries to stand or leave cot (W235)
  "verifyPatientComfort",         // patient positions and private answers, cover, blanket and water needs
  "verifyPatientFlinch",          // flinch, groan and pull away when a hurt part is touched or moved
  "verifyPatientFear",            // fear of needles or masks; reassurance drops it a level; care points
  "verifyReferenceCards",         // read-only protocol and drug cards built from stored files
  "verifyGearKit",                // usable field gear: pickup, carry, place, use, return to own slot
  "verifyScenarioHeadless",      // sampled scenario pool through the patient runtime and resolve (W115)
  // Police patrol and public order (wishlist W191):
  "verifyPolicePatrol",          // police: patrol call types, fields, outcomes, stream
  "verifyTrafficStop",           // police: officer-initiated stops, records check, outcomes, flee
  "verifyMissingPerson",         // police: missing-person search area and sector sweeps
  "verifyCrowdLine",             // police: crowd growth, police line, hostile turn
  "verifyPursuitPolicy",         // police: pursuit policy limits, approval, terminations
  "verifyPolicePatrolW191",       // police patrol W191: beats, shifts, vehicle checks, community, flows, crowd order, 3D actions

  // Mass casualty and major incidents (wishlist W197):
  "verifyMciTriage",              // mass casualty: START triage rules (pure)
  "verifyMciOrder",               // mass casualty: loading order, hospital spread, scene boards (pure)
  "verifyMciBoard",               // mass casualty: pure board, objectives and after-action report
  "verifyMciIncident",            // mass casualty: incident state, controller and resource board
  "verifyMciResume",              // mass casualty: save, resume, old saves, many casualties
  "verifyMciWiring",              // mass casualty: console desk, shift session and 3D scene boards
  // Air ambulance (wishlist W201 and W146):
  "verifyAirAmbulance",           // air unit roster, fuel, maintenance, weather limits, flight and landing zone
  // Special apparatus and special units (wishlist W190):
  "verifyApparatusRoles",         // apparatus roles: role, seats, capacity and jobs per kind
  "verifyApparatusWork",          // apparatus work: pump, tank, hose, supply, ladder, hazmat entry
  "verifyApparatusInspections",   // station inspections, pump tests and readiness
  "verifyApparatusWiring",        // apparatus wired into fireground, session, radio and UI
  "verifyExtrication",            // scoop, board, head blocks, straps, vacuum mattress and KED rules
  "verifyExtricationPanel",       // extrication panel, review sentence and call3d wiring patch
  "verifyFluids",                 // IV fluid bags, tubing, priming, drip, pressure bag and reset rules
  "verifyFluidsPanel",            // IV fluid panel, review sentence and call3d wiring patch
  "verifyTestimony",               // witness and caller retelling rules, comparison and refusals (W237)
  "verifyTestimonyPanel",          // testimony panel, review sentence and call3d wiring patch (W237)
  "verifyCivilianReactions",       // civilian help, panic, interference and refusal from call state (W139)
  "verifyBystanderJobs",           // bystander jobs: light, fire crew, fluid bag, medicines (W301)
  "verifySceneWork",               // scene work: perimeter, roads, crowd, witness, building order, escorts, access route
  "verifyAccessCode",              // buzzer/gate and lockbox codes from the caller, small elevator cot rule
  "verifyDoorOptions",             // locked door: knock, wait, lockbox code, fire force with time and damage
  "verifyDialogueFactGuard",       // dialogue guard: no invented history, diagnosis, readings, family or findings (W073)
  "verifySmallFixes",              // small first-call fixes: speed readout, home address, partner drive (W007, W018, W019)
  "verifySmallFixes2",             // small first-call fixes: menu close, mouse recapture, patient aim, bins, floor (W005, W004, W003, W015, W016)
  "verifySmallFixes3",             // small first-call fixes: stutter, kit bags, first-call hints (W006, W017, W008)
  "verifySmallFixes4",             // small first-call fixes: station dispatch wait, unused files, station frame rate (W011, W096, W014)
  "verifyQuickWins1",              // quick wins 1: key times, soft objectives, CPR readout on the monitor (W032, W033, W030)
  "checkImportCycles",             // 3D call import graph: cycles from the call entry, risky ones fail
  "verifyCallStartTdz",            // 3D call start: no setup read before a later const/let, built chunk loads
  "verifyChunkCycles",             // built chunks: no circular static imports and no eager babylon chunk at entry
  "verifyWalkUpProps",             // walk-up furniture models measured against the plan, including the hall bins
  "verifyWeatherHazards",          // extreme weather hazards: state, effects, calls, fires, air limits, risk panel
  "verifyFiregroundCommand",       // fireground command, crews, staging, PAR, Mayday, RIT, evacuation, rehab, safety, transfer
  // Doors, graphic content and privacy sheet (W048, W051, W298):
  "verifyDoorWedge",               // trauma bag door wedge: hold a door open, refuse closing while wedged, free it again
  "verifyGraphicContent",          // Graphic content setting: full or reduced look, saved, live, wired to drawn blood
  "verifyPrivacySheet",            // privacy sheet on public place calls: raise, screen, put away, trauma bag gate
  // Airway labels/grip, visible rolling and patient exposure (W040, W077, W065):
  "verifyAirwayLabelsGrip",        // airway labels upright and not mirrored; BVM grip ribs irregular and deterministic
  "verifyPatientRoll",             // lying patient rolls about the spine, smoothly, left/right as decided, logroll visible
  "verifyCallExposure",            // shoes off, clothes cut or removed in 3D, cut refused over a treated wound
  // Apartment variety, beach call and Chapter 1 coaching (W043, W055, W084):
  "verifyApartmentVariety",        // who is in the flat and what they know on the first apartment call
  "verifyBeachCall",               // reachable coastal beach call, sand access path and walking distance
  "verifyCh1Coaching",             // Chapter 1 coaching cards and senior crew takeover line in 3D
  // Stair chair in the call, pileup's other patients and child bodies (W042, W054, W053):
  "verifyStairChairCall",           // stair chair call flow: seat, straps, tracks, carry down flights
  "verifyPileupPatients",           // pileup other two as full patients and the second ambulance taking them
  "verifyChildBody",                // child body size and proportions in 3D calls
  "verifyChildBodiesEverywhere",    // child bodies on the cot, chair, ground, hands-on sites and carry grip (W066)
  "verifyTwoRuns",                  // compare two runs of the same case in the call review (W386)
  // Elderly bodies and saving a 3D call (W070, W044):
  "verifyElderlyBody",               // elderly body proportions, stoop, grey hair and skin in 3D calls
  "verifyCallSave",                  // save and resume a 3D call in progress
  // Skills room and daily call:
  "verifySkillsRoom",                // quiet practice room: notes and shared hands-on interaction wiring
  "verifyDailyCall",                 // date-picked daily call, key times, share text and wiring
  // Scope editor and station lore (W068, W111):
  "verifyScopeEditor3d",             // 3D scope editor saved choices, pure scope gate and wiring
  "verifyStationLore",               // recurring station people, station lore and career screen wiring
  // W393, W354, W302: held-key latch and one-handed layout, rig handover, ride-along choice.
  "verifyHoldKeys",                  // hold or latch every held key, one-handed layout and true labels
  "verifyRigHandover",               // off-going crew handover from real truck condition and stock
  "verifyRideAlong",                 // ride-along offer, front seat, no care role and review note
  // W358, W239, W288: supervisor evaluation, single-treatment refusal, rig cleaning.
  "verifySupervisor",                 // supervisor ride-along, signed evaluation and shift screens
  "verifyTreatmentRefusal",           // one refused treatment while the rest proceed normally
  "verifyRigCleaning",                // real used and missing stock, cleaning gate and dirty note
  // W334, W251, W363: unfinished chart, impaled object, known patient.
  "verifyUnfinishedChart",             // unfinished chart draft follows to the next call
  "verifyImpaledObject",               // steady and pad around an impaled object, never pull it out
  "verifyKnownPatient",                // patient recognises the player from class, work or the street
  // W254, W233, W279: mechanical CPR, patient reassurance, loose kit.
  "verifyMechanicalCpr",               // mechanical CPR setup steps, pause counting and steady compressions
  "verifyPatientReassurance",          // scared patient asks and reacts to the player's answer
  "verifyLooseKit",                    // loose kit slides and lifts; strapped kit stays put
  // W314, W151, W138: partner fatigue on compressions, AI crew assess/transport guard, NPC memory.
  "verifyPartnerFatigue",              // partner tires on compressions, asks to swap at two minutes (W314)
  "verifyAiCrewGuard",                 // AI crews assess and transport only, treatment verbs refused (W151)
  "verifyNpcMemory",                   // partner, ED staff, patient and neighbor memory saved with the run (W138)
  // W319, W144, W310: partner habits and mood, NPC mistakes, caller leaving the patient.
  "verifyPartnerMoods",                 // partner habits, pet peeves, mood drift and between-call talk (W319)
  "verifyNpcMistake",                   // NPC mistake chance and kinds, recoverable, no invented facts (W144)
  "verifyCallerLeave",                  // caller leaves the patient, is out of the room, and returns (W310)
  // 3D call start: no setup read before a later declaration, no risky import cycle at setup.
  "verifyCall3dSetupNoDeadZone",
  "verifyKeepSceneExit",
  "verifyLiftCount",
  "verifyFloorLift",              // two-person floor lift state machine, one-rescuer drag, hand grip phases
  "verifyCameraModes",            // third-person player view removed; first-person body and foot camera stay
  "verifyDelegateJobs",           // two delegate jobs keep separate worktrees, branches and changes
  "verifyMonitorSelfTest",        // monitor self-test timeline, result and skip
  "verifyPrinterPaper",           // printer paper count, low warning, empty refusal and restock
  "verifyUnitStatus",             // cab unit status transitions in order, radio and times
  "verifyFireCrewJobs",        // call3d and setup modules read no const/let before its declaration
  "verifyNpcLives",             // NPC lives: routines, seeded determinism, trust changing choices, familiar responder (W140)
  "verifyCallSources",          // dispatch call sources: pendant, alarm company, care home nurse, clinic receptionist
  "verifyReputationGroups",     // player reputation per group and its effects on patients, coworkers, supervisors, hospitals, community
  "verifyFirstAidHandover",     // first aid before EMS arrives and the handover action
  "verifyAddressConfirm",       // address read-back, cross street, unit, gate code, landmark and wrong-address cost
  "verifyFirstResponderHandover", // police or fire before EMS: protocol care and handover
  "verifyThirdPartyHistory",    // neighbour, coworker or carer account on scene beside the family's
  "verifyCommunicationBarriers", // hearing, language and confusion barriers and ways round them
  "verifyVoiceQuality",         // breathless, slurred, hoarse, faint and weak voices from call state
  "verifyShortPhrases",         // two or three words between breaths, longer as the patient improves
  "verifySleepyPatient",        // drowsy patients wake by name or touch, fade, lose and recover an answer
  "verifyPatientFaces",         // pain, fear, confusion, relief and eyes that follow the responder
  "verifyPlacesWithHours",      // homes and shops keep hours, school pickup crowds
  // Station life, radio volume and student ride-along.
  "verifyServiceTones",          // service alert tones, station lights, bunk rest and meal cooling
  "verifyRadioVolume",           // radio earpiece or out loud, nearby listeners and the call note
  "verifyStudentRide",           // riding along as a student, bags and watched call before patient contact
  "verifyEmergencyLights",       // roof red/blue flashers and headlights lighting the road and walls
  "verifyLifeOvertime",          // a late call past shift end, overtime and the pay stub
  "verifyProbation",             // probation skill sign-offs, blocked tasks and career display
  "verifySittingLeaning",         // sitting on seats, getting up and leaning with feet planted
  "verifyLimpUnresponsive",       // limp arms, head and legs when an unresponsive body is moved
  "verifyBodycamWeather",        // lens rain and fog, clearing, and windshield wipers in rain
  "verifyPersonalGear",          // own badge, stethoscope and shears: leave, lose, pick up, gate
  "verifyWearGrime",             // bloody gloves and wet, dirty, creased clothes on the model
  "verifyGearSounds",            // synthesized cot, bag, packet, printer and door sounds
  "verifyShiftTexts",             // friends and family shift texts from call and shift outcomes (W364)
  "verifyDeskCall3d",             // desk call handed to a 3D AI-crew call and outcome back (W149)
  "verifyEmergencyTraffic",       // background emergency crews on city roads and Route 9 interchange
  "verifyStoryBeat3d",            // open-week story beats staged in 3D with skip and fallback
  "verifyStoryStaging",           // staged beats, fixed cast looks, line actions and 3D story minigames
  "verifyStory3dSurfaces",        // hub, week and town over the city, 3D town map, pack/lecture/metro/offshore, one 2D fallback switch
  "verifyMedHands3d",              // IM needle angle and nebulizer flow as hands-on 3D steps with the existing rules
  "verifyDimensions",             // real-world sizes in one module, cross-checked against modules and GLBs
  "verifyRoomDressing",           // bare story rooms have fit-out, warm light and clear walk paths
  "verifyCrewOrders",             // crew rank order, commander orders and own-hands role/rank scope
  "verifyCallVariety",            // dispatch-time seeded call parts and no repeated recipe on a shift
  "verifyFirstCallReplay",        // first call dispatch to chart replay and problem list
  "verifyPhysicalAbilityTest",    // physical ability test in turnout gear: events, clock, pass/fail (W365)
  // W141, W143, W071: patient personalities, responder profiles, caller skill and panic.
  "verifyPatientPersonalities",    // six patient personalities in answers, cooperation, orientation and pain
  "verifyResponderProfiles",       // responder stress, competence, certs, specialties, friendship
  "verifyCallerSkillPanic",        // caller skill levels and panic bands, fragments and calm questions
  // W081, W069, W095: dispatch-driven 3D shift calls, grounded radio claims and one body placement rule.
  "verifyShiftCalls",               // 3D shift calls reuse dispatch population, hour, place and weather rules
  "verifyRadioClaims",               // crew radio claims read the words and check scene state through W073
  "verifyBodyPlacement",             // walk-up and generic call house share one body placement rule
  // Phone content, visible story travel and the heat stroke PATROL officer and drag.
  "verifyPhoneContent",              // phone contacts, crew thread, notes, mail, video, backup, fitness, camera and maps
  "verifyTravelTransition",          // visible walking or driving move between story places, with a skip
  "verifyPatrolDrag",                // PATROL walks up and kneels; drag grips with hands and slides the patient
  "verifyCareerExamCalls",           // career exams as real calls, service commitment, Chapter 2 and 3 funding cuts
  "verifyStoryDepth",                // moral compass, leaking secrets, early callbacks and relationship measures
  "verifyMciUnits",                  // multi-unit mass casualty transport order, active shooter and rectal foreign body
  // Scene and vehicle housekeeping: road parking, shore power, last look and gathering lines.
  "verifyRoadShield",                // road scene parking, wheels turned away, hi-vis vest and its score
  "verifyShorePower",                // station shore power cord, unplug before pulling out, pull-away mark
  "verifyLastLook",                  // last look for loose gear, sharps and the patient's belongings
  "verifyGatherLines",               // gathering wires, oxygen tubing and lines before a patient move
  // Scene realism: pets underfoot, radio habits and fresh linen with restock.
  "verifyPetScene",                  // pet derived from scene data, pathing, reactions, family put-away
  "verifyRadioHabits",               // radio habits scored: arrival, report, resource reason, sign-off and faults
  "verifyRigSupply",                 // stretcher linen, truck stock, restock, faults and persistence
  // Body findings, smells and negative findings (W225, W226, W331):
  "verifyBodyFindings",              // body marks from existing case data, covered until opened
  "verifySmells",                    // smell captions from existing scenario or patient data, close range only
  "verifyNegativeFindings",          // clear assessment checks recorded apart from positives
  // Realism items in the call and the station (W261, W277, W328):
  "verifyMedicinePrep",              // ampule break, filter/blunt needle, syringe label, vial air
  "verifyPackaging",                 // sealed packs, opening time and hands, wrappers as litter
  "verifyEmsDesk",                   // EMS room desk pieces, writing places, chart bonus and time
  // Controlled medicine box, kit bag pockets and separate crew reports:
  "verifyControlledMedications",     // sealed box, shift count with partner, witnessed waste, discrepancy report
  "verifyKitPockets",                // named bag pockets, opening, per-bag session layout, ring gate
  "verifyCrewReports",               // bump, equipment and complaint forms filed apart from the chart
  // Scene realism: hazards, room noise, clutter and cot ground.
  "verifySceneRealism",              // hazards to notice, loud room noise, blocked paths and cot ground rules
  // Rechecks without reminders, trauma team waiting on scene, and the monitor log beside notes.
  "verifyRecheckTraumaLog",          // opt-in recheck reminders, trauma wait status, visible-only monitor log
];

function parseArgs(argv) {
  const opts = { list: false, only: null, timeoutMs: 120000 };
  for (const arg of argv) {
    if (arg === "--list") opts.list = true;
    else if (arg.startsWith("--only=")) opts.only = arg.slice(7).split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg.startsWith("--timeout=")) {
      const n = Number(arg.slice(10));
      if (Number.isFinite(n) && n > 0) opts.timeoutMs = n;
    } else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node tools/runNodeTests.mjs [--list] [--only=a,b] [--timeout=ms]");
      process.exit(0);
    }
  }
  return opts;
}

function lastLine(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // Prefer the final summary-looking line (contains passed/failed/error/checks), else the last line.
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/passed|failed|error|warning|checks|flagged|ok\b/i.test(lines[i])) return lines[i];
  }
  return lines[lines.length - 1] || "";
}

function runOne(name, timeoutMs) {
  const file = join(SCRIPT_DIR, `${name}.mjs`);
  // A listed script may arrive from another branch that is not merged yet.
  // Skip it with a clear note so this runner can gate every branch on its own.
  if (!existsSync(file)) return { name, ok: true, skipped: true, seconds: 0, detail: "not in this branch yet (skipped)", status: null };
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [file], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
  });
  const seconds = (Date.now() - t0) / 1000;
  if (res.error && res.error.code === "ETIMEDOUT") {
    return { name, ok: false, seconds, detail: `timed out after ${timeoutMs} ms`, status: null };
  }
  if (res.error) {
    return { name, ok: false, seconds, detail: `spawn error: ${res.error.message}`, status: null };
  }
  const ok = res.status === 0;
  const detail = lastLine(res.stdout) || lastLine(res.stderr) || (ok ? "exit 0" : "exit " + res.status);
  return { name, ok, seconds, detail, status: res.status };
}

const opts = parseArgs(process.argv.slice(2));
const names = opts.only ? opts.only : ALLOW_LIST;

if (opts.list) {
  for (const n of names) console.log(n);
  process.exit(0);
}

console.log(`Proximate node tests (${names.length} script${names.length === 1 ? "" : "s"})`);
const results = [];
for (const name of names) {
  const r = runOne(name, opts.timeoutMs);
  results.push(r);
  const tag = r.skipped ? "SKIP" : r.ok ? "PASS" : "FAIL";
  console.log(`${tag}  ${name.padEnd(40)} ${r.seconds.toFixed(1).padStart(6)}s  ${r.detail}`);
}

const skipped = results.filter((r) => r.skipped).length;
const passed = results.filter((r) => r.ok && !r.skipped).length;
const failed = results.length - passed - skipped;
const total = results.reduce((s, r) => s + r.seconds, 0);
console.log(`\n${passed} passed, ${skipped} skipped, ${failed} failed in ${total.toFixed(1)}s`);
if (failed > 0) {
  console.log("Failed: " + results.filter((r) => !r.ok).map((r) => r.name).join(", "));
  process.exit(1);
}
