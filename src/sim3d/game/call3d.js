// call3d.js: the 3D call, as a module the app can mount and unmount. It is the
// drive pad's scene (world, ambulance, traffic, dispatch, the on-foot player and
// the patient) with the page taken out of it: the canvas, the HUD element and the
// options come from the caller, every listener hangs off one AbortController, and
// dispose() gives the GPU and the audio context back.
//
// Options (the dev page passes its query string straight through): world=lot gives
// the old flat test lot, type=I|II|III picks the ambulance, model=0 shows the bare
// physics box, cam=chase|back picks the starting view, interior=0 leaves the
// patient compartment out, plus seed, cars, dispatch, gpsline, timescale and yaw;
// unit=patrol plays the call as a PATROL volunteer on foot (call/patrolCall.js).
// Controls: W drive, S brake then reverse, Space brake, A/D steer, C cycles the vehicle view
// (driver's seat, attendant seat in the back, chase), F out of the cab and back in,
// P dispatch now, O hands the wheel to the partner. On foot at the back of the
// ambulance the cot answers U (out of the mount, and back in once it is ready),
// [ and ] for its height, R for the side rails, T for the straps and G to move
// the patient onto it. Click the view to take the mouse: it turns you on foot and
// steers at the wheel. Hold Alt/Option to look around without turning. Q is
// HELD, not tapped: holding it opens the interaction ring for whatever is under
// the crosshair, Tab opens the self-interaction ring (the seat you are in), and
// letting go does the entry the mouse is on. That is how the warning lights and
// the siren are worked. Browser shortcuts are held back (player/keyGuard.js).
// A game controller works all of it (ui/gamepad.js): right trigger throttle, left trigger
// brake then reverse, left stick steers or walks, right stick looks.
import { createSettings, sirenGain, ambientGain, monitorGain, chaseLerp, scaleText, applyViewSettings } from "../ui/settings.js";
import { bindHeldKeys } from "../ui/heldKeys.js";
import { rideAlongOffer, rideAlongAsk, rideAlongNote, partnerSeatSlot, rideAlongSeat } from "../call/rideAlongChoice.js";
import { rateCall } from "../shift/shiftScore.js";
import { supervisorOffer, supervisorIntro, supervisorEvaluation } from "../call/supervisor.js";
import { refusalForSeed, refusalFor, refusalEvent, guardActions } from "../call/treatmentRefusal.js";
import { createTreatmentRefusalPrompt } from "../ui/refusalPrompt.js";
import { createPatientAnswerPrompt } from "../ui/patientAnswerPrompt.js";
import { createScopeChoice } from "../scope/scopeChoice.js";
import { getScope } from "../../scopes/index.js";
import { createCallLoadProgress } from "../ui/loadStages.js";
import { sirenEchoPlan } from "../audio/sirenEcho.js";
import { WALK_CYCLE_M } from "../people/clipPose.js";
import { standIdle } from "../people/standIdle.js";
import { createAmbient } from "../audio/ambient.js";
import { createRoomTone } from "../audio/roomTone.js";
import { installInteriorLight, lampForRoom } from "../render/interiorLight.js";
import { createScenePpe, SPLASH_CLOSE_M } from "../call/scenePpe.js";
import { createRoadShield, isRoadPlace } from "../call/roadShield.js";
import { createLastLook, lastLookList, PERSONAL_IDS } from "../call/lastLook.js";
import { createGatherLines, linesOnPatient } from "../call/gatherLines.js";
import { createShorePower, cordPoints } from "../shift/shorePower.js";
import { createPatientLight, signsInLight, SEE_COLOR_LUX } from "../call/patientLight.js";
import { switchFloorOfY } from "../world/walkUpPlan.js";
import { createApartmentSearch } from "../life/apartmentSearch.js";
import { bodyRoot, BODY_HALF, STATURE } from "../world/walkUpPosture.js";
import { seatedRootY, statureFor } from "../people/childBody.js";
import { lyingQuat, rollLift } from "../people/rollPose.js";
import { dressWalkUp, createClueProps } from "../world/walkUpProps.js";
import { createPauseMenu } from "../ui/pauseMenu.js";
import { bindCleanView } from "../ui/cleanView.js";
import { buildBugReport, recentLines } from "../ui/bugReport.js";
import { createTutorial } from "../ui/tutorial.js";
import { createFirstHints } from "../ui/firstHints.js";
import { createMinimap } from "../ui/minimap.js";
import { createPartner, PARTNER_TASKS } from "../../call/partner.js";
import { partnerStats } from "../../call/partnerTraits.js";
import { withResponderTraits } from "../../call/responderProfile.js";
import { createPartnerMood, createPartnerChatter, moodEventsForCall, moodObeyDelay, moodOf, applyMoodEvents, driftMood, notePeeve } from "../../call/partnerMoods.js";
import { rollMistake, wrongTaskFor } from "../call/npcMistake.js";
import { callerLeavePlan, createCallerLeave } from "../call/callerLeave.js";
import { partnerById } from "../../call/partnerRoster.js";
import { startSeatPlan } from "../../call/crewRole.js";
import { createPartnerMover } from "../people/partnerMover.js";
import "../meshopt.js";
import HavokPhysics from "@babylonjs/havok";
import havokWasmUrl from "@babylonjs/havok/lib/esm/HavokPhysics.wasm?url";
import { Engine, Scene, Vector3, Matrix, HavokPlugin, MeshBuilder, PhysicsAggregate, PhysicsShapeType, UniversalCamera, StandardMaterial, Color3, Ray, Quaternion } from "@babylonjs/core";
import { createRaycastVehicle, AMBULANCE_TYPES } from "../vehicle/raycastVehicle.js";
import { attachVehicleModel, attachVehicleInterior, applyVehicleImpact } from "../vehicle/vehicleModel.js";
import { createEmergencyControls, controlNameOf, SIREN_KEYS, SIREN_LABELS } from "../vehicle/emergencyControls.js";
import { createTouchControls, isTouchDevice } from "../ui/touchControls.js";
import { createGamepadControls } from "../ui/gamepad.js";
import { bindFreeLook } from "../player/freeLook.js";
import { installKeyGuard, bindRingKeys, onKeysLost } from "../player/keyGuard.js";
import { createRideAlong } from "../interact/rideAlong.js";
import { createMouseSteer } from "../vehicle/mouseSteer.js";
import { createInteraction } from "../ui/interact.js";
import { createCaseBoard, BOARD_REACH } from "../ui/caseBoard.js";
import { createMedicalMenu } from "../ui/medicalMenu.js";
import { createExamTimer } from "../call/examTime.js";
import { createNaloxoneSession } from "../interact/session.js";
import { createAspirinSession } from "../interact/aspirinSession.js";
import { createNitroSession } from "../interact/nitroSession.js";
import { createEpiSession } from "../interact/epiSession.js";
import { createImSession } from "../interact/imSession.js";
import { createNebSession } from "../interact/nebSession.js";
import { createBvmSession } from "../interact/bvmSession.js";
import { createAdjunctSession } from "../interact/adjunctSession.js";
import { createSuctionSession } from "../interact/suctionSession.js";
import { createFingerstickSession } from "../interact/fingerstickSession.js";
import { createTrauma } from "../trauma/index.js";
import { createOxygenSession } from "../interact/oxygenSession.js";
import { createTwelveLead } from "../interact/twelveLeadCall.js";
import { createVascularKit } from "../call/vascularKit.js";
import { spawnPerson, randomLook, EMS_UNIFORM } from "../people/person.js";
import { mulberry32 } from "../../mapGraph.js";
import { createSimClock } from "../../call/simClock.js";
import { buildWorld } from "../world/buildWorld.js";
import { seasonOf } from "../world/seasons.js";
import { gameMap } from "../world/maps/gameMap.js";
import { createTraffic, buildRoadGraph, route, tripPolyline } from "../traffic/traffic.js";
import { createAutoDriver, roadUnder, trimStart } from "../vehicle/autoDriver.js";
import { createTransport, extendToBay } from "../call/transport.js";
import { createTrafficView } from "../traffic/trafficView.js";
import { createEmergencyTraffic } from "../traffic/emergencyTraffic.js";
import { createEmergencyView } from "../traffic/emergencyView.js";
import { createParkedCars } from "../world/parkedCars.js";
import { createRail3d } from "../rail/rail3d.js";
import { createCrowd } from "../people/crowd.js";
import { createPlacePeople } from "../people/placePeople.js";
import { createLife, createLives, traitsFor, homeReason } from "../people/npcLives.js";
import { createSliceCall } from "../call/sliceCall.js";
import { keepCallSave, dropCallSave, makeCallSave, validCallSave, snapshotPileup, restorePileup, restoreCallState, restoreCot, restoreStairChair, restoreKitState } from "../call/callSave.js";
import { savePatientSession, restorePatientSession } from "../call/callPatientSession.js";
import { speedMphText } from "../call/hudText.js";
import { partnerDriveOffered } from "../call/partnerDrive.js";
import { rayBoxT, pointOnRay, PATIENT_AIM_MARGIN, PATIENT_AIM_RANGE } from "../call/aimAssist.js";
import { linkCall } from "../call/incidentLink.js";
import { createCallRadio } from "../../dispatch/radio/callRadio.js";
import { radioScene } from "../call/radioScene.js";
import { createCallNotesPanel } from "../call/callNotesPanel.js";
import { createMonitorLog, monitorLogLines } from "../call/monitorLog.js";
import { createPatientCard } from "../ui/patientCard.js";
import { knownPatientFor } from "../call/knownPatient.js";
import { loadDrafts, draftNotice } from "../call/unfinishedChart.js";
import { createPlayerLight } from "../call/playerLight.js";
import { FLASHLIGHT_KEY, darknessAt } from "../call/flashlight.js";
import { createEmergencyLightsView } from "../vehicle/emergencyLightsView.js";
import { gateProbationActions, probationDoneSkills, probationWitnessPresent } from "../../campaign/probation.js";
import { createRadioPanel } from "../../dispatch/radio/radioPanel.js";
import { createPeopleMemory, rememberIncident, linkCaller, nearMissed, TOWN, WARY } from "../people/memory.js";
import { createRunMemory, recordMemory, readRunMemory, greetingFor, obeyDelay, memoryPast, outcomeOf, RUN_MEMORY_FIELD, reputationEffects, reputationDeltaForCall, recordReputation, reputationSummary, seedReputation } from "../people/runMemory.js";
import { reactTo, TEMPERS } from "../people/reactions.js";
import { createIncident } from "../../incident/incident.js";
import { createFireView } from "../world/fire.js";
import { createPoliceResponse } from "../call/police.js";
import { officerRoutes, hallRoutes } from "../people/policeRoute.js";
import { createPoliceView, RESPONDERS } from "../people/policeView.js";
import { createStairChair } from "../equipment/stairChair.js";
import { createStairChairView } from "../equipment/stairChairView.js";
import { createStairChairCall, CARRY_RATE } from "../equipment/stairChairCall.js";
import { createPileupPatients, PILEUP_IDS } from "../call/pileupPatients.js";
import { descent, carryHands } from "../people/stairCarry.js";
import { setActivePatient } from "../../physiology.js";
import { createBackup } from "../call/backup.js";
import { createSceneExit, BACK_OUT_LABEL } from "../call/sceneExit.js";
import { createLiftCount } from "../call/liftCount.js";
import { createFloorLift, phaseDuration } from "../call/floorLift.js";
import { createUnitStatus, UNIT_STATUSES, STATUS_LABELS, NEXT_STATUS, refusal as unitStatusRefusal } from "../call/unitStatus.js";
import { createFireCrewJob, chooseFireJob } from "../call/fireCrewJobs.js";
import { createFirstResponderHandover } from "../call/firstResponderHandover.js";
import { createThirdPartyHistory, thirdPartyPlan } from "../call/thirdPartyHistory.js";
import { crowdCountFor, nearSchoolAt, SCHOOL_NEAR_M } from "../world/placesWithHours.js";
import { createMedicalControl } from "../call/medicalControl.js";
import { knownContext } from "../call/partnerProtocol.js";
import { closedEdges } from "../../incident/domains/roads.js";
import { loadScenario, PLAYABLE } from "../call/scenario3d.js";
import { spawnCallScene, ANIM_POSTURE } from "../call/callStage.js";
import { attachBurns } from "../people/burns.js";
import { spawnPlaceScene } from "../world/places/placeScene.js";
import { PLACES, placeFrame } from "../world/places/registry.js";
import { createCh1Cards } from "../ui/ch1Cards.js";
import { installPhotoreal } from "../render/photoreal.js";
import { createBodycam } from "../render/bodycam.js";
import { createTalkVoice } from "../call/talkVoice.js";
import { createPartnerTalk } from "../call/partnerTalk.js";
import { freeHands, freeHandsText, radioHandsBusy } from "../call/freeHands.js";
import { createCrewNotice } from "../call/crewNotice.js";
import { createRideWatch } from "../call/roughRide.js";
import { playHand } from "../audio/handSounds.js";
import { voiceFor, spokenPart } from "../../dialogue/voice/lines.js";
import { createAiConfig } from "../../dialogue/conversation/aiConfig.js";
import { createMic } from "../../dialogue/voice/mic.js";
import { createTalkBox } from "../ui/talkBox.js";
import { toneLabel } from "../call/micTone.js";
import { createJotPad } from "../ui/jotPad.js";
import { createVoiceCommands, createListener, answerTo } from "../call/voiceCommands.js";
import { PI } from "../../gear.js";
import { registerPatientSource } from "../../debug/physioDebug.js";
import { createThirdPerson } from "../player/thirdPerson.js";
import { createPersonalGear, PERSONAL_ITEMS } from "../equipment/personalGear.js";
import { createWear, isWetWeather } from "../people/wearGrime.js";
import { createGearDropView } from "../player/gearView.js";
import { createImmersion } from "./immersion.js";
import { createOnFoot } from "../player/onFoot.js";
import { hangAwardsBoard } from "../shift/awardsBoard.js";
import { createDoors } from "../vehicle/doors.js";
import { createKitBag, clearSpot, BAG_LOOK } from "../equipment/kitBag.js";
import { createBagPanel } from "../equipment/bagPanel.js";
import { pocketBlock } from "../equipment/kitPockets.js";
import { createKeepOut } from "../player/keepOut.js";
import { createWorldPhysics } from "../world/physics.js";
import { createSpentItems } from "../world/spentItems.js";
import { createPrivacySheet } from "../call/privacySheet.js";
import { bagForAction, bagName, canCarry, missingBagFor } from "../../call/loadCarry.js";
import { CREW_REPORT_KINDS, CREW_REPORT_TITLES } from "../call/crewReports.js";
import { createMonitor } from "../equipment/monitor.js";
import { createMonitorSelfTest } from "../equipment/monitorSelfTest.js";
import { createPrinterPaper } from "../equipment/printerPaper.js";
import { COT_MATTRESS_TOP_M } from "../world/dimensions.js";
import { createMechanicalCprView } from "../equipment/mechanicalCprView.js";
import { createExtricationKit } from "../../ems/extrication/kit.js";
import { createExtricationPanel } from "../../ems/extrication/panel.js";
import { createExtricationViews } from "../equipment/extricationView.js";
import { createFluidKit } from "../../ems/fluids/kit.js";
import { createFluidPanel } from "../../ems/fluids/panel.js";
import { createFluidViews } from "../equipment/fluidsView.js";
import { createTestimony, callerStory } from "../../incident/testimony/story.js";
import { createTestimonyPanel } from "../../incident/testimony/panel.js";
import { createRiskPanel } from "../../weather/riskPanel.js";
import { weatherReviewLine } from "../../weather/hazards.js";
import { createPatrolActions } from "../../dispatch/police/patrolActions.js";
import { createPatrolActionsPanel } from "../call/patrolPanel.js";
import { createCardiac } from "../call/cardiac.js";
import { createLooseKit, looseHitText } from "../call/looseKit.js";
import { createPatientRuntime } from "../call/patientRuntime.js";
import { createSceneUi } from "../call/sceneUi.js";
import { bodyFindingsFor } from "../call/bodyFindings.js";
import { createBodyFindingView } from "../people/bodyFindingView.js";
import { createShiftSetup, gateByScope, scopeBlock, gateByStock, spendItem, topUp, itemUsed } from "../shift/shiftSetup.js";
import { createShelfPanel } from "../shift/shelfPanel.js";
import { createStationSignOn } from "../shift/stationSignOn.js";
import { normalizeControlledBox, breakSeal, countWithPartner, dispense as dispenseControlled, waste as wasteControlled,
  fileDiscrepancy, checkDiscrepancy, controlledLines, DISCREPANCY_REASONS, CONTROLLED_MEDS, EVENT_MED } from "../shift/controlledBox.js";
import { createStationLife, foodStageLabel } from "../shift/stationLife.js";
import { createStationLifeView } from "../world/stationLifeView.js";
import { serviceForScenario, SERVICE_LABELS } from "../audio/serviceTone.js";
import { normalizeRadioMode, nextRadioMode, radioModeLabel, radioNote, radioReach, radioInRange } from "../call/radioMode.js";
import { studentState, studentRefusal, studentBagPatch, studentCallPatch, studentClearPatch, gateStudentActions } from "../call/studentRole.js";
import { orderDecision, dispatchOrder, ownHandsDecision, playerCrewMember, partnerLevelFor } from "../call/crewOrders.js";
import { hangReadinessBoard } from "../shift/readinessBoard.js";
import { stationReadiness } from "../shift/stationReadiness.js";
import { createReadinessPanel } from "../shift/readinessPanel.js";
import { readinessGate } from "../shift/readinessState.js";
import { createPatientActions, ACTION_TEXT, ACTION_LINE, responseLine } from "../call/patientActions.js";
import { createPatientComfort, selfPosition, positionStart, positionLine, COMFORT_POSITIONS,
  COMFORT_ACTION, COMFORT_LINE, COMFORT_TEXT, COMFORT_HANDLED } from "../call/patientComfort.js";
import { slowFactor } from "../call/patientFlinch.js";
import { createReferencePanel } from "../reference/referencePanel.js";
import { createGearKit, GEAR_ITEMS, RADIO_STATUSES, RADIO_REPORTS } from "../gear/gearKit.js";
import { createPet, petForCall, PET_WALK_PACE } from "../call/petScene.js";
import { createPetView } from "../world/petView.js";
import { createRadioHabits } from "../call/radioHabits.js";
import { createRigSupply, usesFromEvents } from "../shift/rigSupply.js";
import { createSupplyShelfView } from "../world/supplyShelfView.js";
import { createGearBoardPanel } from "../gear/gearPanel.js";
import { DRUGS } from "../../data/drugs.js";
import { PROTOCOLS, PROTOCOL_ORDER, getProtocol } from "../../protocols/index.js";
import { abandonPatch, abandonNote, outcomeSummary } from "../call/abandonCall.js";
import { createHospitalBoard } from "../../hospital/status.js";
import { needFromCall } from "../../hospital/accept.js";
import { createRoadBlockView } from "../world/roadBlockView.js";
import { createSceneWorkView } from "../world/sceneWorkView.js";
import { watchFireClosures, frontEdges, buildingPlace } from "../world/roadBlocks.js";
import { vehicleStart, normalizeCondition } from "../vehicle/readiness.js";
import { fuelFrac, fuelIsEmpty, fuelIsLow } from "../vehicle/fuel.js";
import { LEVELS } from "../../scope.js";
import { createTransportUi } from "../call/transportUi.js";
import { softStateFrom } from "../call/softObjectives.js";
import { capacity } from "../call/refusal.js";
import { deathIndicated } from "../call/deathForm.js";
import { clockHM } from "../call/callClock.js";
import { hasPulse } from "../equipment/monitorLogic.js";
import { chartScore } from "../call/careReport.js";
import { writePlace as deskWritePlace, emsDeskCentre, emsSeat } from "../call/emsDesk.js";
import { judgeWithLocalAi } from "../../dialogue/dialogueManager.js";
import { createStretcher, FLOOR_H } from "../equipment/stretcher.js";
import { createStretcherView } from "../equipment/stretcherView.js";
import { createCotPush, COT_LEN, COT_WID, cotPace, footprintSegments, gripSpots, helperSpots, offCot, overlapsBox, roundCot } from "../equipment/cotPush.js";
import { basePose, reach, LYING_POSES } from "../people/pose.js";
import { createBayScene } from "../people/bayScene.js";
import { createBayMove } from "../call/bayMove.js";
import { crewAtBed } from "../call/edBay.js";
import { createBystander, PATROL_ETA_S } from "../call/bystander.js";
import { patrolPlan, patrolOfficerState, patrolPlace, patrolOfficerPose } from "../call/patrolWalkUp.js";
import { dragHandSites } from "../call/dragPose.js";
import { bodySites } from "../people/handsOn.js";
import { createBystanderJobs, JOBS, JOB_IDS } from "../call/bystanderJobs.js";
import { createSceneWork, crowdResponse, CROWD_RADIUS_M } from "../call/sceneWork.js";
import { hazardsFor, createSceneHazards, SPOT_RANGE_M } from "../call/sceneHazards.js";
import { noiseFor, createSceneNoise } from "../call/sceneNoise.js";
import { clutterFor, createSceneClutter } from "../call/sceneClutter.js";
import { groundType, createCotGround } from "../equipment/cotGround.js";
import { createSceneClutterView } from "../world/sceneClutterView.js";
import { accessPlan, createAccessState, accessReviewLine, SIT_UP_DEG } from "../call/sceneAccess.js";
import { createDoorGate } from "../call/doorOptions.js";
import { PATROL_KIT, patrolStart, createPatrolResponse, createStuckWatch, emsEtaS, curbStop, endAtCurb } from "../call/patrolCall.js";
import { atPatrolSite } from "../call/patrolSites.js";
import { curbEdge, pathToCurb, edPlace, edDoorway, workDoors } from "../call/erArrival.js";
import { publicUrl } from "../../publicUrl.js";
import { OUTDOOR_PROPS } from "../world/places/outdoorProps.js";
import { createCoopSeat } from "../coop/seat.js";
import { decodeModelImagesOffThread } from "../render/offThreadImages.js";
import { onSceneSpots, parkedPose } from "../call/onScene.js";
import { firstContact } from "../call/reportFields.js";
import { GRAVITY } from "../../world/units.js";

/**
 * Start the call. `params` takes the same keys the dev page reads from its query
 * string (world, type, cam, model, seed, cars, dispatch, gpsline, timescale, yaw).
 * devBridge publishes window.__proximate3d for the automated checks.
 */
export async function startCall3d(opts) {
  // A start that fails partway (a model that will not load, say) must not leave
  // the engine running and the window listeners attached behind the error.
  const started = {};
  try {
    return await buildCall3d(opts, started);
  } catch (err) {
    try { started.ac?.abort(); } catch { /* already gone */ }
    try { started.engine?.stopRenderLoop(); started.engine?.dispose(); } catch { /* already gone */ }
    throw err;
  }
}

async function buildCall3d({ canvas, hud = null, onLeave = null, params = {}, devBridge = false, look: playerLook = null, patientHost = null, shiftSetup = null, coop = null, onBoard = null, onLoad = null, saveCall = false, savedCall = null }, started) {

  // A phone or tablet: on-screen controls, a list for the menu, and a lighter street.
  const touch = isTouchDevice();
  const settings = createSettings();
  const scopeChoice = createScopeChoice();
  const ai = createAiConfig();
  // Every listener carries this signal, so dispose() takes them all off at once.
  const ac = new AbortController();
  const on = (type, fn, opts) => addEventListener(type, fn, { ...(opts ?? {}), signal: ac.signal });
  const guard = installKeyGuard({ signal: ac.signal }); // first, so it sees every key before the game does
  bindCleanView({ signal: ac.signal });
  // While paused, game keys stay with the pause menu: only Escape and keys typed
  // into a field or on a button get through. Registered first, so it runs first.
  let paused = () => false;
  on("keydown", (e) => {
    if (!paused() || e.code === "Escape") return;
    if (e.target?.closest?.("input, textarea, select, button, [contenteditable]")) return;
    e.stopImmediatePropagation();
  }, { capture: true });
  // The hold or latch setting for every held key (ui/heldKeys.js); sees keys before the game does.
  bindHeldKeys({ settings, enabled: () => !paused(), signal: ac.signal });
  // Two players (../coop/): the guest sits in the partner's seat and follows the host's call.
  const coopSeat = coop ? createCoopSeat(coop) : null;
  const GUEST = coop?.role === "guest";
  coopSeat?.blockKeys(ac.signal);
  let padLast = null, nextEchoAt = 0;
  const engine = new Engine(canvas, true);
  decodeModelImagesOffThread(engine);
  Object.assign(started, { ac, engine });
  const scene = new Scene(engine);
  scene.clearColor.set(0.55, 0.62, 0.68, 1);
  const hk = await HavokPhysics({ locateFile: () => havokWasmUrl });
  scene.enablePhysics(new Vector3(0, -GRAVITY, 0), new HavokPlugin(false, hk));
  const pe = scene.getPhysicsEngine();
  // The render loop steps physics itself at a fixed 1/60 (veh.step then pe._step).
  // Left on, scene.render() ran one more Havok step per frame with no tire forces,
  // after the camera was placed: the eye trailed the cab by a frame at speed.
  scene.physicsEnabled = false;

  const look = installPhotoreal(scene, { quality: settings.get().graphicsQuality, autoLower: settings.get().autoLowerGraphics });
  const mat = (r, g, b) => { const m = new StandardMaterial("m", scene); m.diffuseColor = new Color3(r, g, b); return m; };

  const qs = new Map(Object.entries(params));   // same .get() shape as the page query
  // Local clock time the call happens at: the first call is by day (owner, 2026-12-21); a shift or the
  // dev page (?hour=) can set another. It places the sun and draws the drivers on the road.
  const hourAsked = qs.get("hour") == null || qs.get("hour") === "" ? NaN : Number(qs.get("hour"));
  const CALL_HOUR = Number.isFinite(hourAsked) ? ((hourAsked % 24) + 24) % 24 : 10.5;
  // ?unit=patrol: a PATROL volunteer on foot, and this ambulance is the county unit that takes
  // over (call/patrolCall.js). Otherwise the player is this ambulance's crew.
  // ?unit=bystander: the story's first collapse. The player is a passer-by already beside them, with
  // empty hands and a phone; PATROL takes over a minute after 911 (call/bystander.js).
  const BYSTANDER = qs.get("unit") === "bystander";
  const PATROL = qs.get("unit") === "patrol" || BYSTANDER;
  // Probation view handed in by StoryMode3d for a paged life call, or null on other calls.
  const probation = (() => { try { return JSON.parse(qs.get("probation") || "null"); } catch { return null; } })();
  // Partner morale handed in from the life save: 0..100, moved by how this call treats the partner.
  const partnerMoraleAsked = qs.get("partnerMorale") == null || qs.get("partnerMorale") === "" ? NaN : Number(qs.get("partnerMorale"));
  const partnerMoraleBase = Number.isFinite(partnerMoraleAsked) ? Math.max(0, Math.min(100, partnerMoraleAsked)) : 60;
  // ?onscene: a test shortcut that starts the call already on scene (call/onScene.js).
  const ON_SCENE = qs.has("onscene") && !PATROL;
  // Dev only: ?timescale=N runs the whole sim N times faster (for automated checks).
  const TIME_SCALE = Math.max(0.1, Math.min(20, Number(qs.get("timescale") ?? 1)));
  // The sim clock is made here, before the setup code below can read it (the weather log
  // runs while the call is built), so reading it during setup never hits a dead zone.
  const clock = createSimClock({ step: 1 / 60, maxCatchUp: 0.25 * TIME_SCALE });
  const SCEN_KEY = qs.get("scen") ?? (PLAYABLE.includes(qs.get("onscene")) ? qs.get("onscene") : "od");
  const variantCode = savedCall?.variantCode ?? qs.get("case") ?? null;
  const sc = variantCode
    ? loadScenario(SCEN_KEY, { ...(SCEN_KEY === "od" ? { varyApartment: true } : {}), code: variantCode })
    : loadScenario(SCEN_KEY, SCEN_KEY === "od" ? { varyApartment: true } : undefined);
  if (coop?.patientName) sc.name = coop.patientName; // a name drawn at random has to be the host's
  // Sometimes this patient is someone the player knows from class, work or their street. Picked
  // from the call's own existing data; it changes no condition, vital or way the case plays.
  const knownPerson = knownPatientFor({ key: sc.key, age: sc.age, sex: sc.sex, bystander: sc.staging?.bystander, name: sc.name });
  // The city is the default; ?map=slice is the small test map, ?world=lot the flat test lot.
  // A case staged somewhere other than the flat is called to that place (../world/places/).
  // ?site=N: a PATROL call's address, one of the campus houses (call/patrolSites.js).
  const CITY = gameMap(qs.get("map") ?? "city", sc.staging.place);
  const MAP = PATROL && qs.get("site") != null && !CITY.callPlace ? atPatrolSite(CITY, Number(qs.get("site"))) : CITY;
  // Loading stages for Sim3dMode's bar (ui/loadStages.js): city, models, props, lights, first draw.
  const progress = createCallLoadProgress(onLoad);
  progress.begin("city");
  const season = seasonOf(qs.get("season"));
  const world = qs.get("world") !== "lot" ? buildWorld(scene, MAP, { lightDir: new Vector3(-0.4, -1, 0.3), parked: true, defer: true, season, hour: CALL_HOUR }) : null;
  await world?.prime((done, total) => progress.part(total ? done / total : 1));
  if (!world) {
    const ground = MeshBuilder.CreateBox("ground", { width: 600, height: 1, depth: 600 }, scene);
    ground.position.y = -0.5; ground.material = mat(0.32, 0.34, 0.33);
    new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0 }, scene).shape.filterMembershipMask = 1;
    // Lane stripes every 20 m and a few cones/blocks to judge speed and turns.
    for (let z = -280; z <= 280; z += 20) {
      const s = MeshBuilder.CreateBox("stripe", { width: 0.15, height: 0.01, depth: 6 }, scene);
      s.position.set(0, 0.005, z); s.material = mat(0.9, 0.85, 0.4);
    }
    for (let i = 0; i < 12; i++) {
      const b = MeshBuilder.CreateBox("block", { width: 2, height: 1.5, depth: 2 }, scene);
      b.position.set(((i * 37) % 60) - 30, 0.75, 40 + i * 25); b.material = mat(0.7, 0.3, 0.2);
      new PhysicsAggregate(b, PhysicsShapeType.BOX, { mass: 0 }, scene).shape.filterMembershipMask = 1;
    }
  }

  progress.finish("city");

  // Start 25 m down the first road leaving the station node, in the right-hand lane, facing along it.
  function spawnOnRoad(w, map) {
    const st = w.station, e = map.edges.find((x) => x.from === st.id || x.to === st.id);
    const o = w.nodeById.get(e.from === st.id ? e.to : e.from);
    const dx = o.x - st.x, dz = o.y - st.y, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    return { position: { x: st.x + ux * 25 + uz * 1.8, z: st.y + uz * 25 - ux * 1.8 }, yaw: Math.atan2(ux, uz) };
  }
  // Whatever is put down or left without support falls (world/physics.js).
  const physics = createWorldPhysics(scene);
  // A shift starts in quarters (world/maps/gameMap.js picks the station): the truck stands in the
  // bay facing the open door and the player is on foot in the day room. ?start=road puts them in the
  // cab out on the road instead, which the dev pages and checks do by default.
  const atStation = world && !PATROL && !ON_SCENE && MAP.homeStation && (qs.get("start") ?? (devBridge ? "road" : "station")) === "station";
  const home = atStation ? world.rooms.get(MAP.homeStation) : null;
  // Out of the bay door (the plan's -x), in world terms.
  const outYaw = home ? Math.atan2(home.toW(-1, 0).x - home.toW(0, 0).x, home.toW(-1, 0).y - home.toW(0, 0).y) : 0;
  if (home) {
    world.interiors.keep(MAP.homeStation);
    world.interiors.streamTo(home.rig.x, home.rig.y);
    hangAwardsBoard(scene, home, { signal: ac.signal });
  }
  const chassis = MeshBuilder.CreateBox("chassis", { width: 2.4, height: 2.6, depth: 7.4 }, scene);
  chassis.material = mat(0.92, 0.92, 0.9);
  const TYPE = AMBULANCE_TYPES[qs.get("type")] ? qs.get("type") : "III";
  // A copy, because the weather changes this truck's grip (settings below).
  const veh = createRaycastVehicle(scene, chassis, { ...AMBULANCE_TYPES[TYPE] },
    home ? { position: { x: home.rig.x, z: home.rig.y }, yaw: outYaw }
      : world ? (ON_SCENE ? parkedPose(MAP, MAP.callAddress) : spawnOnRoad(world, MAP)) : { yaw: Number(qs.get("yaw") ?? 0) });
  // Driver's eye in chassis space: left seat, behind the windshield top, eye
  // height from the ground (~1.85-2.0 m in these cabs) minus the box center height.
  const EYE = { I: [-0.45, 1.78, 1.12], II: [-0.45, 1.85, 1.12], III: [-0.45, 1.92, 1.15] }[TYPE];
  const centerY = veh.restHeight - (veh.params.mass * GRAVITY) / 4 / veh.params.springRate;
  // A co-op guest rides on the passenger side, by their own door.
  const SIDE = GUEST ? -1 : 1, MY_DOOR = GUEST ? "passenger" : "driver";
  const eyeLocal = new Vector3(EYE[0] * SIDE, EYE[1] - centerY, EYE[2]);
  progress.begin("models");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const model = qs.get("model") === "0" ? null
    : await attachVehicleModel(scene, veh, publicUrl(`/models/ambulance_type${{ I: 1, II: 2, III: 3 }[TYPE]}.glb`), { lightDir: new Vector3(-0.4, -1, 0.3) });

  // Crumple on a solid front hit: Havok reports collision starts on the chassis body. Only solid
  // world or scenery bodies count, and only a hit near the front; applyVehicleImpact does the rest.
  // Nothing runs per frame for a vehicle that has not been hit.
  let collisionPlugin = null, collisionObserver = null, lastCrumpleMs = -1e9;
  const colPlugin = scene.getPhysicsEngine?.()?.getPhysicsPlugin?.();
  if (model && colPlugin?.onCollisionObservable) {
    collisionPlugin = colPlugin;
    collisionObserver = colPlugin.onCollisionObservable.add((ev) => {
      if (ev?.type !== "COLLISION_STARTED" || ev.point == null) return;
      const body = veh.body;
      if (ev.collider !== body && ev.collidedAgainst !== body) return;
      const other = ev.collider === body ? ev.collidedAgainst : ev.collider;
      const mask = other?.shape?.filterMembershipMask;
      if (mask != null && (mask & (1 | 4)) === 0) return;
      const normal = ev.normal;
      if (normal && Math.hypot(normal.x, normal.z) < 0.2) return;
      const chassisWorld = chassis.computeWorldMatrix(true);
      const local = Vector3.TransformCoordinates(ev.point, chassisWorld.clone().invert());
      if (local.z < 1.2 || local.y < -0.85) return;
      const fwd = Vector3.TransformNormal(new Vector3(0, 0, 1), chassisWorld);
      fwd.normalize();
      const v = veh.state.lastVel;
      const speed = Math.max(0, v.x * fwd.x + v.z * fwd.z);
      const nowMs = performance.now();
      if (nowMs - lastCrumpleMs < 250) return;
      const hit = applyVehicleImpact(model, { speed, point: ev.point.clone(), direction: fwd });
      if (hit) lastCrumpleMs = nowMs;
    });
  }

  // The patient compartment, inside the module shell. Only the Type III has one
  // modeled; ?interior=0 leaves it out.
  const interior = model && TYPE === "III" && qs.get("interior") !== "0"
    ? await attachVehicleInterior(scene, model.host, publicUrl("/models/ambulance_type3_interior.glb"), { lightDir: new Vector3(-0.4, -1, 0.3) })
    : null;
  // The start menu's crew choice (call/crewRole.js): either the player drives or the partner does
  // and the player rides in the patient compartment. Patrol, co-op, on-scene tests and story calls
  // stay as they were. The partner's own driving rules are reused below, not rebuilt.
  const seatPlan = startSeatPlan({ preference: qs.get("crewRole") ?? qs.get("seat"), interior: !!interior,
    patrol: PATROL, onScene: ON_SCENE, bystander: BYSTANDER, coop: !!coop });
  const START_BACK = seatPlan.partnerDrives;
  // Attendant's eye in chassis space: the CPR seat at the head of the cot, facing
  // the rear. Model frame x 0.15-0.75 and pan top 1.50 m (the asset spec), mapped
  // to Babylon (x negated, Blender y negated), plus a 0.75 m seated eye height
  // (sitting eye height above the seat is about 0.79 m for a 1.75 m adult). [A]
  const backEyeLocal = new Vector3(-0.45, 1.50 + 0.75 - centerY, 0.40);

  // The cot. A truck in quarters carries it locked in the mount, so that is where
  // it starts; on scene the player rolls it out, puts the patient on it and loads
  // them back in. The rules live in stretcher.js, the model only shows them.
  const cot = model ? createStretcher({ site: "mount" }) : null;
  let bayScene = null, bayBusy = false, bayAnchored = false, bayMove = null, onBay = false;
  let cotDeckH = FLOOR_H;   // the cot deck's height, for the body lying on it (cotView.sync)
  let floorLift = null, floorLiftStartPose = null, floorLiftCompleted = false;
  const cotView = cot ? await createStretcherView(scene, { lightDir: new Vector3(-0.4, -1, 0.3) }) : null;
  // Mounted: on the box floor, on the compartment's own cot rails, head end
  // toward the cab. The rails put the cot's centerline at Blender x 0.43, which
  // is Babylon x -0.43 (the interior spec), and its head meets the floor bracket
  // just behind the attendant's seat.
  const COT_MOUNT = { x: -0.43, y: FLOOR_H, z: -1.35 };
  if (cotView) cotView.stow(model.host, COT_MOUNT);

  const cam = new UniversalCamera("cam", new Vector3(0, 5, -15), scene);
  cam.minZ = 0.1; cam.fov = 1.0;
  const controls = model ? createEmergencyControls(model.materials) : null;
  // Roof flashers and headlights that light the road, walls and people; levels follow the control head and weather.
  const emergencyLights = model ? createEmergencyLightsView(scene, model.host) : null;
  // Partner in the passenger seat (curb side, +x in Babylon). Seat cushion top and
  // seat-back front edge per model, in the model's own frame (Blender y negated).
  const SEAT = { I: { top: 0.66 + 0.45, back: 0.92 }, II: { top: 0.55 + 0.45, back: 0.95 }, III: { top: 0.78 + 0.45, back: 0.98 } }[TYPE];
  const SEED = Number(qs.get("seed") ?? 7);
  const rng = mulberry32(SEED);
  let partnerPerson = null, seatPartner = null;
  let partnerAtWheel = START_BACK;
  let rideGuest = null; // { id, label } after the player says yes at the station
  let supervisorGuest = null; // { id, label } while a supervisor rides along to evaluate the shift
  const partnerSeatX = () => (partnerAtWheel ? -0.46 : 0.46);
  // Who the player picked on the start menu (call/partnerRoster.js). Story and test calls pick
  // nobody, and get the partner drawn off the seed below.
  const crewmate = partnerById(qs.get("partner"));
  if (model) {
    const partner = await spawnPerson(scene, { ...randomLook(rng), ...EMS_UNIFORM, build: "b", hairStyle: "Hair_Pony", ...crewmate?.look }, { name: "partner" });
    partner.root.parent = model.host;
    // Thigh underside rests on the cushion: the hip joint sits 0.849 m above the feet
    // for build b (0.90 * 1.65/1.75), minus the 0.085 m thigh radius: 0.76 m. Build a: 0.815 m.
    const seatDrop = partner.seatDrop ?? (crewmate?.look.build === "a" ? 0.815 : 0.76);
    partner.root.position.set(partnerSeatX(), SEAT.top - seatDrop, SEAT.back + 0.12);
    partner.setPose("sit");
    seatPartner = () => {
      partner.root.parent = model.host;
      partner.root.rotationQuaternion = null;
      const slot = supervisorGuest && !partnerAtWheel ? "back" : partnerSeatSlot({ partnerAtWheel, hasGuest: !!rideGuest });
      if (slot === "back") {
        // The ride-along has the front passenger seat; the partner sits in the back of the cab.
        partner.root.rotation.set(0, Math.PI, 0);
        partner.root.position.set(-0.45, FLOOR_H + 0.37, 0.40);
      } else {
        partner.root.rotation.set(0, 0, 0);
        partner.root.position.set(partnerSeatX(), SEAT.top - seatDrop, SEAT.back + 0.12);
      }
      partner.setPose("sit");
    };
    partnerPerson = partner;
  }
  // The player's own light (K, or the touch Light button), and the crew headlamp.
  const playerLight = createPlayerLight(scene, { hour: CALL_HOUR });
  if (partnerPerson?.joints?.Head) playerLight.addHeadlamp(partnerPerson.joints.Head);
  // Civilian traffic (?cars=N, default 24; 0 turns it off).
  const nCars = Number(qs.get("cars") ?? (MAP.id === "slice" ? 24 : touch ? 36 : 90)); // [G] the city is four times the area
  const traffic = world && nCars > 0 ? createTraffic(MAP, world, { rng, count: nCars, hour: CALL_HOUR, avoid: [MAP.station], focus: () => ({ x: chassis.position.x, y: chassis.position.z }) }) : null;
  const trafficView = traffic ? await createTrafficView(scene, traffic) : null;
  // Background crews working other calls on the same roads. Capped, and skipped when far away.
  const emergency = world ? createEmergencyTraffic(MAP, { rng: mulberry32(SEED + 977), count: 4 }) : null;
  const emergencyView = emergency ? await createEmergencyView(scene, emergency.units) : null;
  const parkedCars = world ? await createParkedCars(scene, world) : null;
  // Trains and the level crossings they close (null on a map with no rail).
  const rail = world ? createRail3d(scene, { map: MAP, hour: CALL_HOUR, seed: SEED }) : null;
  traffic?.setCrossingClosed(rail?.closed);
  // The call, loaded as data above (?scen=, default `od`), at the map's call address: dispatched 15 s in, or
  // from quarters a few seconds after the station is ready, so there is time to look round (?dispatch=, or press P).
  const { pr, Subj, Poss, staging } = sc;
  const be = pr.plural ? "are" : "is";
  // What this incident's world, medical and agency sides all know (src/incident/).
  const incident = createIncident();
  traffic?.setClosed(() => closedEdges(incident));
  // Who on this call already knows the player, unless the setting is off (people/memory.js).
  const peopleMemory = settings.get().peopleRemember ? createPeopleMemory() : null;
  if (peopleMemory) rememberIncident(incident, peopleMemory);
  const casualtyId = `${SCEN_KEY}@${MAP.callAddress}`;
  // What people other than the caller remember from earlier calls, saved with the run's call state.
  const runMemory = createRunMemory(savedCall?.patient?.[RUN_MEMORY_FIELD] ?? null);
  // the player's group reputation is kept on this browser between calls. A resumed call
  // keeps the copy saved with it; a fresh call starts from the browser's profile.
  const REPUTATION_KEY = "proximate.reputation.v1";
  const savedReputation = () => { try { return JSON.parse(localStorage.getItem(REPUTATION_KEY) ?? "null"); } catch { return null; } };
  const keepReputation = (rep) => { try { localStorage.setItem(REPUTATION_KEY, JSON.stringify(rep)); } catch { /* private window or full */ } };
  if (!savedCall?.patient?.[RUN_MEMORY_FIELD]?.reputation) seedReputation(runMemory.state, savedReputation());
  const repStart = reputationEffects(runMemory.state);
  // The partner's habits, pet peeves and mood, carried with the run beside the relation memory.
  let partnerMood = createPartnerMood({ seed: SEED + 101, saved: savedCall?.patient?.partnerMood ?? null });
  const partnerMoodStart = partnerMood.score ?? 0;
  const moraleNow = () => Math.max(0, Math.min(100, Math.round(partnerMoraleBase + ((partnerMood.score ?? 0) - partnerMoodStart) * 8)));
  const moraleBadge = document.createElement("div");
  moraleBadge.dataset.partnerMorale = "1";
  moraleBadge.style.cssText = "position:fixed;right:12px;top:78px;z-index:30;padding:5px 9px;border-radius:6px;background:#0f1c24d9;border:1px solid #3b5562;color:#dfe9ec;font:12px system-ui,sans-serif;pointer-events:none";
  moraleBadge.textContent = `Partner morale ${moraleNow()}`;
  document.body.append(moraleBadge);
  const partnerMistakeRng = mulberry32(SEED + 307);
  const bystanderMistakeRng = mulberry32(SEED + 311);
  const callerLabel = sc.staging?.bystander?.label ?? "caller";
  const callerMemId = sc.staging?.bystander?.label === "neighbor" ? `neighbor:${casualtyId}` : `caller:${casualtyId}`;
  // The caller's own life (../people/npcLives.js): job, home, routine, relationships and traits.
  // They are home at this hour because their routine puts them there, and their trait numbers are
  // the same on every load from the run seed.
  const callerRecord = readRunMemory(runMemory.state, callerMemId);
  const callerRelation = callerLabel === "friend" ? "friend" : callerLabel === "roommate" ? "roommate" : callerLabel === "neighbor" ? "neighbor" : "partner";
  const callerLife = createLife({ id: callerMemId, role: callerLabel, label: callerLabel,
    name: sc.staging?.bystander?.name ?? null, mustBeHome: true, hour: CALL_HOUR, homeBuilding: MAP.callAddress,
    related: [{ id: `patient:${sc.key}`, name: sc.name, relation: callerRelation }] }, { seed: SEED, hour: CALL_HOUR });
  const callerPerson = traitsFor(callerLife, callerRecord);
  let callerGreeted = false, homeReasonTold = false;
  const pastFor = (id) => {
    const old = peopleMemory?.about(id) ?? {};
    const felt = memoryPast(readRunMemory(runMemory.state, id));
    if (!felt) return old;
    return { ...old, met: (old.met ?? 0) + felt.met, trust: Math.max(old.trust ?? 0, felt.trust),
      frustration: Math.max(old.frustration ?? 0, felt.frustration), attitude: felt.attitude === "frustrated" ? "frustrated" : (old.attitude ?? felt.attitude) };
  };
  let fieldRadio = null;
  // Access details for this call's building (call/sceneAccess.js) and the two door gates
  // (call/doorOptions.js): the street entry, and the flat door when the caller has a lockbox.
  const callAccessPlan = accessPlan(SCEN_KEY);
  const callAccess = createAccessState({ plan: callAccessPlan, now: () => clock.simTime });
  const extraCallNotes = [];
  // The call notes carry where the radio was set (radioMode.js); the line follows every change.
  const radioNoteAt = extraCallNotes.push(radioNote(settings.get().radioMode)) - 1;
  let accessCodesGiven = false;
  const entryGate = createDoorGate({ id: "entry", locked: !!callAccessPlan.entry, code: callAccessPlan.entry?.code,
    codeKind: callAccessPlan.entry?.kind, knownCode: () => callAccess.knownCode("entry"), occupant: false, now: () => clock.simTime });
  const flatGate = createDoorGate({ id: "apt2a", locked: !!callAccessPlan.flat, code: callAccessPlan.flat?.code,
    codeKind: callAccessPlan.flat?.kind, knownCode: () => callAccess.knownCode("flat"), occupant: true, now: () => clock.simTime });
  const callService = serviceForScenario(sc, qs.get("service"));
  let unitStatus = null;
  const call = world ? createSliceCall(scene, {
    startHour: CALL_HOUR, service: callService,
    map: MAP, scenario: sc.S, address: MAP.callAddress,
    mdtMesh: model ? scene.meshes.find((m) => /Int_Screen/.test(m.material?.name ?? "")) ?? null : null,
    // From the station the player gets time to look round before the tones drop [G], timed from
    // when the station is ready (below), not from page load. With nothing up on the call board
    // yet (?board=wait), they wait until it is used, and ?dispatch= sets the time by hand.
    dispatchAt: PATROL ? 0 : Number(qs.get("dispatch") ?? (home ? Infinity : 15)), audio: () => controls?.audioCtx ?? null, radio: () => senses.radio, roadLine: qs.get("gpsline") === "1", closed: () => closedEdges(incident),
    notes: () => fieldRadio?.callerNotes() ?? [], unitStatus: () => unitStatus?.status() ?? null,
  }) : null;
  // Keep the MDT caller notes callback shape above, and add any code the caller later gives.
  const callNotesBase = call?.notes?.bind(call) ?? null;
  if (call) call.notes = () => [...(callNotesBase?.() ?? []), ...extraCallNotes];
  on("keydown", (e) => {
    if (e.code !== "KeyP" || e.repeat) return;
    if (shift && home && call?.state.phase === "available") {
      const gate = readinessGate(shift.get());
      if (!gate.ready) { say(gate.reason); return; }
    }
    call?.dispatchNow();
  });
  // The call address: furnished, with the patient and whoever is with them where the scenario puts them.
  const scenePeople = {};
  // The call address is pinned: its rooms stay built however far the player drives,
  // because the patient is in one of them. Every other building is furnished
  // when the player comes near it and dropped again behind them.
  if (MAP.callAddress) world?.interiors.pin(MAP.callAddress);
  const house = MAP.callAddress ? world?.rooms.get(MAP.callAddress) : null;
  const place = MAP.callPlace ? PLACES[MAP.callPlace] : null;
  let callFrame = null, callLocal = null;
  const localFromFrame = (frame) => {
    const o = frame.toW(0, 0), cos = Math.cos(frame.rotY), sin = Math.sin(frame.rotY);
    return (x, z) => ({ x: (x - o.x) * cos - (z - o.y) * sin, z: (x - o.x) * sin + (z - o.y) * cos });
  };
  if (place) {
    // A place with an inside uses the built rooms' frame; a ground place its own; otherwise the street.
    const frame = place.layout && house ? { X: house.local.X, Z: house.local.Z, rotY: house.rotY, toW: house.toW }
      : placeFrame(MAP, place, MAP.buildings.find((b) => b.id === MAP.callAddress));
    callFrame = frame; callLocal = localFromFrame(frame);
    const door = frame.toW(0, 0);
    world?.chunks.settle(door.x, door.y); // the sidewalk is only known once its chunk is built
    Object.assign(scenePeople, await spawnPlaceScene(scene, place, frame, sc, { rng, floorAt: (x, z) => world?.pavementAt(x, z) ?? 0 }));
    if (scenePeople.raisedAt) world?.addGround(scenePeople.raisedAt);
  } else if (house) {
    const frame = { X: house.local.X, Z: house.local.Z, rotY: house.rotY, toW: house.toW };
    callFrame = frame; callLocal = localFromFrame(frame);
    Object.assign(scenePeople, await spawnCallScene(scene, house, sc, { rng }));
  }
  // A privacy sheet from the trauma bag is offered on calls in public or outdoor places, not in the flat.
  const privacy = place ? createPrivacySheet({
    place,
    patient: () => scenePeople.patient?.root.getAbsolutePosition() ?? null,
    bystander: () => scenePeople.bystander?.root.getAbsolutePosition() ?? null,
    facing: () => scenePeople.facing ?? null,
  }) : null;
  let privacyView = null;
  if (privacy?.available) {
    const sheetMat = new StandardMaterial("privacy_sheet_mat", scene);
    sheetMat.diffuseColor = Color3.FromHexString("#DCE3E8"); sheetMat.specularColor = new Color3(0.05, 0.05, 0.05); sheetMat.backFaceCulling = false;
    privacyView = MeshBuilder.CreatePlane("privacy_sheet", { width: 1.8, height: 1.35 }, scene);
    privacyView.material = sheetMat; privacyView.isPickable = false; privacyView.setEnabled(false);
  }
  // A built burn case shows on the body.
  const burns = scenePeople.patient && sc.S.patient?.burnTbsaFraction
    ? attachBurns(scenePeople.patient, sc.S.patient.burnTbsaFraction) : null;
  // Small body findings this case's own data supports: a device scar, a dialysis fistula.
  const bodyFindingDefs = bodyFindingsFor(sc);
  const bodyFindingView = scenePeople.patient && bodyFindingDefs.length
    ? createBodyFindingView({ scene, patient: scenePeople.patient, findings: bodyFindingDefs }) : null;
  progress.finish("models");
  progress.begin("props");
  await new Promise((resolve) => setTimeout(resolve, 0));
  // Physiology for the call's patient: stepped from dispatch onward, never reset.
  const patientRt = call ? createPatientRuntime(sc, { host: patientHost, callerPast: pastFor(callerMemId), callerRecord, callerLife, hour: CALL_HOUR, reputation: repStart }) : null;
  if (patientRt) patientRt.hour = CALL_HOUR; // what the patient says when asked the time
  if (patientRt) patientRt.state[RUN_MEMORY_FIELD] = runMemory.state; // saved with the call inside the run
  if (patientRt) patientRt.state.partnerMood = partnerMood;
  // F12 console: proximate.help().
  if (patientRt) ac.signal.addEventListener("abort", registerPatientSource("3D", () => ({ patient: patientRt.patient })));
  // The call's record: what the player measured, gave or saw, in order. The scene UI
  // writes it, the handoff and the debrief read it, and nothing else may.
  const callEvents = [];
  // A Medical Education shift's certification and unit (../shift/shiftSetup.js). A story chapter's
  // call passes its certification alone (params.level); life, test and dev calls pass neither and are
  // gated by nothing. ?setup=1 gives the dev pages one.
  const shift = shiftSetup ?? (devBridge && qs.has("setup") ? createShiftSetup() : null);
  // The truck starts with the fuel and tire condition the walk-around left on the shift setup
  // (vehicle/readiness.js, shift/stationSignOn.js); raycastVehicle.js runs the tank and the tires.
  if (shift) {
    const start = vehicleStart(shift.get().vehicle);
    if (veh.state?.fuel) veh.state.fuel.litres = Math.max(0, Math.min(1, start.fuelFrac)) * veh.state.fuel.tankL;
    for (const wh of veh.state?.wheels ?? []) {
      const d = start.tires?.[wh.name];
      if (Number.isFinite(d)) wh.damage.tire = Math.max(0, Math.min(1, d));
    }
  }
  // The station readiness board on the day room wall (shift/readinessBoard.js): what was signed on
  // and whether the bags and truck are stocked. Redraws when the shift setup changes.
  const stationName = MAP.buildings?.find((b) => b.id === MAP.homeStation)?.name ?? "EMS Station 1";
  const boardReport = () => stationReadiness(shift?.get() ?? null, { station: stationName });
  if (home) hangReadinessBoard(scene, home, { signal: ac.signal, report: boardReport });
  const readinessPanel = home && shift ? createReadinessPanel({ signal: ac.signal, report: boardReport }) : null;
  const storyLevel = LEVELS[params.level] ? params.level : null;
  const signedLevel = () => shift?.get().level ?? storyLevel;
  const activeScope = () => {
    const choice = scopeChoice.get();
    return { ...getScope(choice.profile), off: choice.off, override: choice.override };
  };
  // The shared call under the full controls grades and stocks at the same certification.
  if (signedLevel() && patientRt) patientRt.state.level = signedLevel();
  // W293: the call's pet, derived only from the scene and history data the call already has.
  const petPlan = call && !PATROL && patientRt ? petForCall({ staging: sc.staging, variety: sc.variety, key: SCEN_KEY, place: MAP.callPlace }) : null;
  const pet = petPlan ? createPet({ pet: petPlan, familyPresent: !!staging.bystander, now: () => clock.simTime,
    note: (t) => call?.log?.push({ t: clock.simTime, text: t }),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  const petView = pet && scenePeople.patient && scene
    ? createPetView(scene, pet.state, { at: scenePeople.patient.root.getAbsolutePosition() ?? { x: 0, y: 0, z: 0 } }) : null;
  // W313: radio habits, scored on the existing shift score axes.
  const radioHabits = call && !PATROL ? createRadioHabits({ now: () => clock.simTime }) : null;
  // W327: the stretcher linen and the truck stock, saved through the shift setup.
  const rigSupply = createRigSupply({ setup: shift });
  let rigStart = null, rigStartCaptured = false, rigSupplySettled = false;
  let habitEventPushed = false;
  // An assessment takes the time it takes (../call/examTime.js). On the sim clock, so it is priced
  // in the same seconds the patient is deteriorating in, and inside fineWork() below, so the player
  // cannot walk off or start a second act with their hands on the first.
  const examHands = createExamTimer({ now: () => clock.simTime });
  let noteOut = (text) => { call?.log?.push({ t: clock.simTime, text }); };
  const sceneNoise = call && !PATROL && patientRt ? createSceneNoise({
    spec: noiseFor({ key: SCEN_KEY, scenario: sc, staging, placeId: MAP.callPlace,
      placeName: place?.name ?? "", hasTv: !!house || MAP.callPlace === "careHome",
      hasRadio: ["restaurant", "office"].includes(MAP.callPlace), hasMusic: MAP.callPlace === "restaurant", seed: SEED }),
    now: () => clock.simTime, note: (text) => noteOut(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  const sceneHazards = call && !PATROL ? createSceneHazards({
    hazards: hazardsFor({ key: SCEN_KEY, scenario: sc, staging, placeId: MAP.callPlace,
      placeName: place?.name ?? "", sceneText: house?.local?.unitFloor != null ? "old gas range kitchen" : "" }),
    now: () => clock.simTime, note: (text) => noteOut(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  const sceneCotGround = cot && call && !PATROL ? createCotGround({
    now: () => clock.simTime, note: (text) => noteOut(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  function shortAct(id, fn) {
    const how = examHands.takes(id, fn);
    if (how === "refused") say("Your hands are busy.");
    return how;
  }
  const sceneUi = patientRt ? createSceneUi({ runtime: patientRt, log: call.log, now: () => clock.simTime, events: callEvents, signal: ac.signal, rng: mulberry32(SEED + 404), seed: SEED, noise: sceneNoise,
    // W231: a hurt part touched or moved by the player either interrupts the act or slows it.
    // W293: a pet underfoot can step into the act and slow it with the same act timing.
    takes: (id, fn, slowBy = 1) => {
      const f = sceneUi?.flinchArea?.(id);
      if (f?.interrupt) return "refused";
      const petSlow = pet && foot.active ? pet.actionSlow(foot.position) : 1;
      return examHands.takes(id, fn, null, (f ? slowFactor(f) : 1) * slowBy * petSlow);
    }, seesColor: () => seesColor(), burns,
    // W277: opening a sealed pack is slower while walking, and with gloves off.
    walking: () => footMoving,
    onPackOpen: (r) => { onSpent(r.spent); },
    ...(bodyFindingView ? { bodyFindings: { defs: bodyFindingDefs, view: bodyFindingView } } : {}),
    // Smells: the distance from the existing 3D camera or player eye to the patient's body.
    smellDistance: () => {
      const pt = scenePeople.patient?.root.getAbsolutePosition?.();
      const eye = scene.activeCamera?.globalPosition ?? foot?.position ?? null;
      return pt && eye ? Vector3.Distance(eye, pt) : Infinity;
    },
    caption: (who, text) => senses.captions.show(who, text),
    ...(signedLevel() ? { maxLevel: () => LEVELS[signedLevel()].n } : {}),
    // The stethoscope's sound (../call/auscultate3d.js): as loud as the game, and lifted on walking off.
    volume: () => settings.get().masterVolume, where: () => (foot.active ? [foot.position.x, foot.position.z] : null) }) : null;
  const patientActions = patientRt ? createPatientActions() : null;
  const patientComfort = patientRt ? createPatientComfort({ now: () => clock.simTime }) : null;
  let abandonInfo = null, behaviorPosture = null, comfortBasePosture = null;
  // A line in the call's feed. `call.log` is the array sliceCall.js keeps, so it is pushed to, never called.
  const say = (text) => { call?.log?.push({ t: clock.simTime, text }); };
  noteOut = (text) => { if (sceneUi) sceneUi.note(text); else say(text); };
  const noteScene = (text) => { if (text) { if (sceneUi) sceneUi.note(text); else say(text); } };
  const recordCall = (kind, extra) => { if (sceneUi) sceneUi.record(kind, extra); else callEvents.push({ t: clock.simTime, kind, ...extra }); };
  /** Change the radio setting in the call, keep the notes in step, and record the moment. */
  function setRadioMode(mode, announce = true) {
    const next = normalizeRadioMode(mode);
    if (next === settings.get().radioMode) return false;
    if (!settings.set("radioMode", next)) return false;
    extraCallNotes[radioNoteAt] = radioNote(next);
    const text = radioNote(next);
    callEvents.push({ t: clock.simTime, kind: "radioMode", mode: next, text });
    if (announce) say(text);
    return true;
  }
  function toggleRadioMode() { return setRadioMode(nextRadioMode(settings.get().radioMode)); }
  /** The radio is out loud: nearby people hear the line and answer with their own reactions. */
  function radioHeard(text) {
    if (normalizeRadioMode(settings.get().radioMode) !== "speaker" || !foot.active) return false;
    const line = String(text ?? "").trim();
    if (!line) return false;
    const speaker = { x: foot.position.x, y: foot.position.y - foot.eyeM, z: foot.position.z };
    const point = (node) => {
      const p = node?.root?.getAbsolutePosition?.() ?? node?.getAbsolutePosition?.() ?? null;
      return p ? { x: p.x, y: p.y, z: p.z, present: true } : null;
    };
    const patient = point(scenePeople.patient), family = point(scenePeople.bystander), third = point(scenePeople.thirdParty);
    const crowdPoints = (crowd?.walkers ?? []).map((w) => ({ x: w.x, y: speaker.y, z: w.z, present: true }));
    const reach = radioReach({ mode: "speaker", speaker, people: {
      patient: patient && { ...patient, present: patientRt?.vitals?._cons === "awake" },
      family: family && { ...family, present: !callerAway() },
      bystanders: [...(third ? [third] : []), ...crowdPoints],
    } });
    let heard = 0;
    if (reach.patient && sceneUi?.hearRadio && sceneUi.hearRadio(line)) heard += 1;
    if (reach.family && patientRt?.family?.hearRadio && patientRt.family.hearRadio(line, clock.simTime)) heard += 1;
    if (reach.bystanders > 0) {
      if (third && radioInRange(speaker, third)) third.heardRadio = { text: line, at: clock.simTime };
      for (const w of crowd?.walkers ?? []) if (radioInRange(speaker, { x: w.x, y: speaker.y, z: w.z })) w.heardRadio = { text: line, at: clock.simTime };
      noteScene(reach.bystanders === 1 ? "A bystander nearby hears the radio traffic." : `${reach.bystanders} bystanders nearby hear the radio traffic.`);
      heard += 1;
    }
    if (heard) callEvents.push({ t: clock.simTime, kind: "radioHeard", text: "Radio traffic was heard by people nearby.",
      patient: !!reach.patient, family: !!reach.family, bystanders: reach.bystanders });
    return heard > 0;
  }
  function studentNow() {
    return shift ? studentState(shift.get()) : { riding: false, bags: 0, calls: 0, cleared: false };
  }
  function studentLocked() { return !!studentRefusal(studentNow()); }
  function playerMemberNow() {
    const student = studentNow();
    return playerCrewMember({ level: signedLevel() ?? "paramedic", student: student.riding });
  }
  // Own hands: the student role and the signed rank both apply, together with the scope gate.
  function gateOwnHandsTree(list) {
    if (!Array.isArray(list)) return list;
    const student = studentNow();
    const member = playerMemberNow();
    const level = signedLevel();
    const walk = (items) => items.map((a) => {
      const scopeWhy = level ? scopeBlock(a.id, level, activeScope()) : null;
      const d = ownHandsDecision({ member, studentRefusal: studentRefusal(student), scopeRefusal: scopeWhy });
      const kids = a.children;
      return {
        ...a,
        ...(kids ? { children: (...args) => walk(typeof kids === "function" ? kids(...args) : kids) } : {}),
        ...(d.allowed ? {} : { disabled: true, reason: d.reason }),
      };
    });
    return walk(list);
  }
  function gateForStudent(list) { return gateOwnHandsTree(list); }
  function probationWitness() {
    return probationWitnessPresent({ partner: !!partnerPerson, supervisor: !!supervisorGuest, patrol: PATROL });
  }
  function clearStudent() {
    if (!shift || !studentNow().riding) return false;
    shift.set(studentClearPatch());
    const who = partner?.name;
    say(who ? `${who} says, "You're cleared. You can touch the patient now."` : "Your partner clears you for patient contact.");
    callEvents.push({ t: clock.simTime, kind: "studentClear", text: "Your partner cleared you for patient contact." });
    return true;
  }
  // W192: the scene jobs around the patient, on the street the call building fronts.
  const sceneWork = call && incident && !PATROL ? createSceneWork({ incident,
    edges: MAP.callAddress ? frontEdges(MAP, buildingPlace(MAP, MAP.callAddress)) : [],
    now: () => clock.simTime, note: (text) => say(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  // W287: road-scene safety: where the rig is parked, wheels turned away and hi-vis vest on.
  const roadShield = world && call && !PATROL ? createRoadShield({
    road: isRoadPlace(MAP.callPlace),
    now: () => clock.simTime, note: (text) => say(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  let vestShown = false;
  // W285: the shore power cord at the station. The truck cannot roll while it is plugged in.
  const shore = home && !PATROL && !ON_SCENE ? createShorePower({
    now: () => clock.simTime, note: (text) => say(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  // W300: the last look round the scene for loose gear, sharps and the patient's own things.
  const lastLook = call && !PATROL ? createLastLook({
    now: () => clock.simTime, note: (text) => say(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  let lastLookSettled = false;
  let petPace = false;
  // W322: gathering the lines on the patient before a move, so nothing snags.
  const lineGather = call && !PATROL ? createGatherLines({
    now: () => clock.simTime, note: (text) => say(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  // The lines on the patient right now, read from the existing oxygen, access and monitor state.
  function patientLines() {
    const access = patientRt?.state?.accessTypes ?? {};
    const types = Object.values(access).flat();
    const iv = types.filter((t) => t === "IV").length;
    const io = types.filter((t) => t === "IO").length;
    let monitorLeads = 0;
    if (monitor?.logic) for (const s of ["ecg", "spo2", "capno"]) if (monitor.logic.isAttached(s)) monitorLeads += 1;
    return linesOnPatient({ oxygen: !!oxygen?.onFace, iv, io, monitor: monitorLeads, fluid: !!fluids?.state?.attached });
  }
  // What is still out at the scene for the last look, from the kit bags' and monitor's own where-state.
  const litterPicked = new Set();
  function lastLookPresent() {
    const gear = [...kits].filter(([, b]) => b.where === "down").map(([k]) => ({ id: k, label: bagName(k) }));
    const monitorDown = !!monitor && monitor.where === "down";
    const sharps = callEvents.some((e) => e.kind === "dose" || (e.kind === "procedure" && ["iv", "io", "gluc"].includes(e.id)));
    // W277: wrappers from opened packs are litter the last look picks up.
    const litter = (sceneUi?.packLitter?.() ?? []).filter((w) => !litterPicked.has(w.id))
      .map((w) => ({ id: w.id, label: w.label }));
    return lastLookList({ gear, monitor: monitorDown, sharps, personal: PERSONAL_IDS, litter });
  }
  function doLastLook() {
    const list = lastLookPresent();
    const r = lastLook.walk(list);
    if (!r.ok) { say(r.text); return r; }
    for (const bag of kits.values()) if (bag.where === "down") bag.stow();
    if (monitor && monitor.where === "down") monitor.stow();
    for (const w of sceneUi?.packLitter?.() ?? []) litterPicked.add(w.id);
    return r;
  }
  // W322: a move starts with the lines checked. A stopped snag (oxygen tubing) holds the move;
  // a dragging line slows the cot while it is pushed.
  function moveBlockedByLines() {
    if (!lineGather) return false;
    const m = lineGather.beginMove();
    return !m.clean && m.factor <= 0;
  }
  // W285: the visible cord between the bay wall and the truck inlet, while it is plugged in.
  let shoreCord = null, shoreCordKey = "";
  const shoreCordMat = mat(0.92, 0.76, 0.12);
  function shoreCordUpdate() {
    if (!shore || !home) return;
    if (!shore.plugged) {
      if (shoreCord) { shoreCord.setEnabled(false); }
      shoreCordKey = "";
      return;
    }
    const wall = home.toW(home.local.X - 8 - 0.05, 0);
    const inlet = Vector3.TransformCoordinates(new Vector3(veh.params.halfExtents.x * 0.55, 0.55, -veh.params.halfExtents.z * 0.6), chassis.getWorldMatrix());
    const from = { x: wall.x, y: 1.2, z: wall.y }, to = { x: inlet.x, y: inlet.y, z: inlet.z };
    const key = [from.x, from.y, from.z, to.x, to.y, to.z].map((v) => Math.round(v * 10)).join(",");
    if (key === shoreCordKey) return;
    shoreCordKey = key;
    const pts = cordPoints(from, to).map((p) => new Vector3(p.x, p.y, p.z));
    if (shoreCord) shoreCord.dispose();
    shoreCord = MeshBuilder.CreateTube("shore_power_cord", { path: pts, radius: 0.035, tessellation: 8 }, scene);
    shoreCord.material = shoreCordMat; shoreCord.isPickable = false;
  }
  // W291: the caller gives the building code while the crew are on the way, and it goes on the call notes.
  function giveAccessCodes() {
    if (accessCodesGiven || !call || call.state.phase === "available" || call.state.dispatchedAt == null) return;
    accessCodesGiven = true;
    for (const [kind, spec] of [["entry", callAccessPlan.entry], ["flat", callAccessPlan.flat]]) {
      if (!spec?.code || callAccess.known(kind)) continue;
      const g = callAccess.callerGives(kind);
      if (!g.ok) continue;
      extraCallNotes.push(g.line);
      if (sceneUi) sceneUi.note(`Caller: "${g.line}"`); else say(`Caller: "${g.line}"`);
      callEvents.push({ t: clock.simTime, kind: "sceneAccess", action: "code", door: kind, text: accessReviewLine(g) });
    }
  }
  // W290: the ring entries for a locked door. Each action is one of the door options, and the
  // door lets the player through only after one of them has opened it.
  function doorGateEntries(gate, kind) {
    const spec = kind === "flat" ? callAccessPlan.flat : callAccessPlan.entry;
    const word = spec?.kind === "buzzer" ? "buzzer" : spec?.kind === "gate" ? "gate" : "lockbox";
    const st = gate.status();
    const run = (r, action, extra = {}) => {
      if (r?.text) noteScene(r.text);
      if (r && r.ok !== false) recordCall("doorAccess", { action, door: kind, text: r.text, ...extra });
      return r;
    };
    return [
      { id: `door_${kind}_knock`, label: "Knock and announce", run: () => run(gate.knock(), "knock") },
      { id: `door_${kind}_wait`, label: "Wait and listen for movement inside",
        ...(st.knocked ? {} : { disabled: true, reason: "Knock and announce first." }),
        run: () => {
          const w = gate.wait();
          if (w?.text) noteScene(w.text);
          if (w?.ok !== false) recordCall("doorAccess", { action: "waitStart", door: kind, text: w.text });
          return w;
        } },
      { id: `door_${kind}_code`, label: `Use the ${word} code`,
        ...(callAccess.knownCode(kind) ? {} : { disabled: true, reason: "The caller did not give you a code." }),
        run: () => run(gate.useCode(callAccess.knownCode(kind)), "code") },
      { id: `door_${kind}_fire`, label: "Have fire force the door",
        disabled: () => gate.status().fire === "forcing", reason: "Fire is already working on the door.",
        run: () => fireAtDoor(gate, kind) },
    ];
  }
  function fireAtDoor(gate, kind) {
    const ready = backup.engine?.state.phase === "here";
    if (!ready && backup.engine?.state.phase === "none") backup.engine.request(clock.simTime);
    const r = gate.callFire(clock.simTime, { ready });
    if (r?.text) noteScene(r.text);
    if (r?.ok !== false) recordCall("doorAccess", { action: r?.waiting ? "fireCalled" : "fire", door: kind, text: r?.text });
    return r;
  }
  let entryDoorReleased = !callAccessPlan.entry, flatDoorReleased = !callAccessPlan.flat;
  function stepDoorGates() {
    const fireReady = backup.engine?.state.phase === "here";
    for (const [gate, kind] of [[entryGate, "entry"], [flatGate, "flat"]]) {
      const ev = gate.update(clock.simTime, { fireReady });
      if (!ev) continue;
      noteScene(ev.text);
      recordCall("doorAccess", { action: ev.kind, door: kind, text: ev.text, ...(ev.damaged ? { damaged: true } : {}) });
    }
    if (!entryDoorReleased && entryGate.isOpen()) {
      entryDoorReleased = true;
      if (MAP.callAddress) world?.doors.openBuilding(MAP.callAddress);
    }
    if (!flatDoorReleased && flatGate.isOpen()) {
      flatDoorReleased = true;
      if (walkUp) { walkUp.setDoor("apt2a", true, null); apartment?.setDoor?.("apt2a", true); }
    }
  }
  const sceneExit = createSceneExit({ now: () => clock.simTime, note: say,
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) });
  // W317: police or fire who reach the patient first follow their own protocol with their own kit.
  // They act through the same dose/procedure path as the crew, then hand over what they did and
  // what changed since. Nothing here writes patient state directly.
  const firstResponder = patientRt && call && !PATROL ? createFirstResponderHandover({
    key: SCEN_KEY, seed: SEED, playerEtaS: 240,
    note: (text) => say(text),
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }),
    treat: (id) => patientRt.give(id),
    observe: () => { const s = patientRt.pres?.signs; return s ? { breathing: s.breathing, rate: s.rate, awake: s.awake, cyanosis: s.cyanosis } : null; },
    arrestNow: () => { const s = patientRt.pres?.signs; return !!(s && s.breathing === "none" && !hasPulse(patientRt.vitals)); },
  }) : null;
  const refusalPrompt = sceneUi ? createTreatmentRefusalPrompt({ signal: ac.signal, mount: document.body }) : null;
  // The patient's own question when they are scared, with four short answers (W233).
  const patientAnswerPrompt = sceneUi ? createPatientAnswerPrompt({ signal: ac.signal, mount: document.body }) : null;
  if (sceneUi) sceneUi.onPatientAsk = (line, choices) => patientAnswerPrompt?.ask({ line, choices, onAnswer: (id) => sceneUi.answerPatient(id) });
  // The mechanical CPR device drawn on the patient, once any of it is set up (W254).
  const mechView = sceneUi && scenePeople.patient
    ? createMechanicalCprView(scene, scenePeople.patient.joints?.Spine ?? scenePeople.patient.root) : null;
  const refusedTreatments = new Set();
  const refusalCategory = refusalForSeed(SEED + 239);
  const guardTreatmentRefusal = (action, run) => {
    if (!sceneUi || !refusalCategory) return run();
    const hit = refusalFor(refusalCategory, action.id, refusedTreatments);
    if (!hit) return run();
    if (hit.already) { say(`PATIENT: ${hit.text}`); return; }
    menu.close();
    refusalPrompt?.ask({ line: hit.text, label: hit.label, onConfirm: () => {
      refusedTreatments.add(refusalCategory.id);
      const ev = refusalEvent(action.id, refusalCategory);
      sceneUi.record(ev.kind, { id: ev.id, action: ev.action, label: ev.label, text: ev.text });
      sceneUi.note(`PATIENT: ${ev.text}`);
      sceneUi.note(`You confirmed ${pr.poss} refusal of ${ev.label}.`);
    } });
    return undefined;
  };
  const isUnder = (m, root) => { for (let p = m; p; p = p.parent) if (p === root) return true; return false; };
  // --- the walk-up (src/sim3d/world/walkUp.js, src/sim3d/life/apartmentSearch.js) ----------------
  // The call address is a three-storey walk-up: its stair is the flight the stair chair's rules were
  // written against, and the flat at the top of it is cramped and full of somebody's things. The
  // search layer owns what the crew do in there (look, open, go through, shove, move the patient);
  // this module only tells it where the player is and hands its answers to the ring.
  const walkUp = MAP.callAddress ? world?.walkUp?.(MAP.callAddress) ?? null : null;
  // The furniture is drawn as boxes by walkUp.js and then dressed in real models (CC0 Kenney
  // kit) by world/walkUpProps.js. The boxes stay as the colliders; only the look changes.
  if (walkUp) await dressWalkUp(scene, walkUp);
  const toLocal = (() => {
    if (!walkUp || !house) return null;
    const cos = Math.cos(house.rotY), sin = Math.sin(house.rotY);
    const o = house.toW(0, 0);
    return (x, z) => ({ x: (x - o.x) * cos - (z - o.y) * sin, z: (x - o.x) * sin + (z - o.y) * cos });
  })();
  // What the crew have on, and what is on the floor waiting for a bare hand (call/scenePpe.js).
  // `interiorLights` is built a few lines below this, so the light is read when it is asked for,
  // not now: the flat arrives with one lamp on in the living room and every other fixture off.
  const roomLux = (room) => {
    if (!interiorLights || !room) return 0;
    // A lamp is the room's own ceiling fixture, plus the floor lamp for the room it stands in.
    let lx = interiorLights.isOn(room) ? interiorLights.lux(room) : 0;
    if (room === "living" && interiorLights.isOn("floorLamp")) lx += interiorLights.lux("floorLamp");
    return lx;
  };
  const ppe = createScenePpe({
    lux: roomLux, rng, now: () => clock.simTime,
    note: (t) => { if (t) say(t); },
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }),
    glovesOff: () => spent.drop("gloves"),
  });
  // Gloves, cartons and sharps leave the hands for the floor or the sharps container, not into
  // nothing (world/spentItems.js). On foot that is the ground beside the player, the hospital's bay
  // included. In the ambulance it is the floor of the box, in the aisle beside the cot, or of the
  // cab, about 1.15 m under the driver's eye.
  const spent = createSpentItems({ scene, physics, where: () => {
    if (foot.active) return { eye: foot.position, eyeM: foot.eyeM, forward: foot.camera.getDirection(Vector3.Forward()) };
    if (!model) return null;
    return { host: model.host, spot: view === "back" ? [0.2, FLOOR_H, -0.05] : [EYE[0] * SIDE * 0.6, EYE[1] - 1.15, EYE[2] + 0.2] };
  }, graphicContent: settings.get().graphicContent });
  const onSpent = (kind) => {
    if (kind === "wrapper" || kind === "pouch") playHand("tear");
    return spent.drop(kind);
  };
  let eventsSeen = 0;
  /** Gloves peeled off from the ring: they are let go once the hands have them off (people/handsOn.js). */
  function shedGloves(dt) {
    for (; eventsSeen < callEvents.length; eventsSeen++) {
      const e = callEvents[eventsSeen];
      if (e.kind === "ppe" && e.id === "gloves" && e.on === false) spent.dropAfter("gloves", 2.5);
    }
    spent.update(dt);
  }
  // From the player's eyes to the patient's mouth. A close-up has its own camera kneeling at the face;
  // holding the airway or squeezing the bag from the standing view is done from there too.
  const eyesToMouth = () => {
    const pt = scenePeople.patient;
    if (!pt?.root.isEnabled() || (!foot.active && view === "chase")) return Infinity;
    const eye = foot.active && !fineWork() ? foot.position : scene.activeCamera?.globalPosition;
    const d = eye ? Vector3.Distance(eye, pt.joints.Head.getAbsolutePosition()) : Infinity;
    const h = sceneUi?.hands;
    return h && (h.airway || h.squeezing) ? Math.min(d, SPLASH_CLOSE_M) : d;
  };
  const apartment = walkUp ? createApartmentSearch({
    plan: walkUp.plan,
    // Only the overdose call has clues written for this flat; another scenario gets the room and
    // the furniture with nothing in the drawers, which is honest rather than wrong.
    scenarioKey: SCEN_KEY,
    // Where this call stages its patient, so they are found in the room the scenario names rather
    // than always on the bathroom floor (world/walkUpPosture.js works out the point and facing).
    staging: sc.staging,
    build: sc.sex === "female" ? "b" : "a",
    profile: scenePeople.patient?.profile ?? null,
    note: (t) => { if (t) say(t); },
    // A find reaches the call's own record the same way everything the scene UI writes does: by
    // being pushed onto the one array the handoff and the debrief read (see call/sceneUi.js).
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }),
    crew: () => 1 + (partnerPerson ? 1 : 0),
    // sceneUi.hands is a getter returning an object of what the hands are doing, not a function
    // and not a list, so the old `sceneUi?.hands?.()` threw on every call and took searching,
    // shoving and dragging with it (PR 58). A hand is spoken for by the cuff bulb, the stethoscope
    // head, the bag, an airway being held or a roll in progress; gloves and a clipped-on probe leave
    // it free, and the bag the partner is squeezing is not this player's hand.
    handsFree: () => {
      const h = sceneUi?.hands;
      return !(h && (h.cuff || h.steth || h.pumping || h.releasing || h.squeezing || h.airway || h.rolling));
    },
    // Whether a needle is there, and what it does to a hand, is call/scenePpe.js's business: it reads
    // the light in the room and the gloves (PR 31). This layer only reports that the hands went in.
    onHandsInto: (what) => ppe.handsInto(what),
  }) : null;
  // The things the crew are looking for, where the clue lines say they are. Built after the search
  // layer so it can be asked what is open and what has been gone through; see world/walkUpProps.js.
  const clueProps = walkUp ? await createClueProps(scene, walkUp) : null;
  clueProps?.update(apartment);
  progress.finish("props");
  progress.begin("lights");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const interiorLights = walkUp
    ? installInteriorLight(scene, walkUp.plan, (lx, lz, f) => walkUp.worldAt(lx, lz, f),
      // The floor lamp by the couch is on when the crew arrive; the stair core is not. The hall light
      // is on when that is where the patient is.
      { on: apartment?.patient.floor === 0 ? ["floorLamp", "entry"] : ["floorLamp"] })
    : null;
  // The light on the patient where they are lying now; the hospital's bay is always lit.
  const patientLight = apartment ? createPatientLight({ plan: walkUp.plan, hour: CALL_HOUR, lamps: () => interiorLights.lit(), doorOpen: apartment.doorOpen }) : null;
  const litByFlashlight = () => {
    if (!apartment || !walkUp || !playerLight.on) return false;
    const p = apartment.patient.local, w = walkUp.worldAt(p.x, p.z, apartment.patient.floor);
    return playerLight.luxAt({ x: w.x, y: w.y + 0.25, z: w.z }) >= SEE_COLOR_LUX;
  };
  const seesColor = () => !patientLight || onBay || patientLight.seesColor(apartment.patient.local, apartment.patient.floor) || litByFlashlight();
  let roomTone = null;
  // The patient is one storey up, in the room and the posture the scenario staged them in, which
  // the ground-level placement in call/callStage.js cannot know. `up` is how high the body's own
  // root sits above that storey's floor, worked out from the same hip and seat figures callStage
  // uses, so a sitter is on the cushion and not through it.
  let stairChair = null;   // the stair chair model/state on the top landing, once the chair block below builds it
  const placePatient = () => {
    if (onBay || cot?.state.patient || stairChair?.state.patient || (floorLift && floorLift.state.active)) return;   // on the cot, the stair chair, being lifted or on the hospital's bed: that carries the body now
    const q = apartment.patient;
    const build = sc.sex === "female" ? "b" : "a";
    const profile = scenePeople.patient.profile;
    const at = bodyRoot(q, build, profile);
    const w = walkUp.worldAt(at.x, at.z, q.floor);
    // walkUpPosture and the search layer already place the root for this profile, child or older.
    scenePeople.patient.root.position.set(w.x, w.y + (q.up ?? 0), w.z);
    const anim = scenePeople.body?.anim;
    if (anim) anim.hostRolls = true;   // this places the root every frame, so the roll is added here and not written by the body
    const root = scenePeople.patient.root;
    if (q.lying) {
      const rollAngle = anim?.rollAngle ?? 0;
      // Roll about the body's own long axis, before the lying pitch: head and limbs follow the root.
      const lq = lyingQuat(walkUp.rotY + at.yaw, rollAngle);
      root.rotationQuaternion = new Quaternion(lq[0], lq[1], lq[2], lq[3]);
      root.position.y += rollLift(rollAngle, profile?.bodyHalf ?? BODY_HALF, 0.2);
    } else {
      root.rotationQuaternion = null;
      root.rotation.set(0, walkUp.rotY + at.yaw, 0);
    }
  };
  if (apartment && walkUp && scenePeople.patient) placePatient();
  // W299: clutter and furniture blocking the way. The pieces come from the call's own staging,
  // place and room data; moving one is a short scene action with a visible shift, and a heavy
  // piece needs the partner called over first.
  let sceneClutter = null, sceneClutterView = null;
  if (call && !PATROL) {
    const specs = clutterFor({ placeId: MAP.callPlace, room: sc.staging?.room ?? "", staging, walkUp: !!walkUp });
    const pt = scenePeople.patient?.root.getAbsolutePosition?.() ?? null;
    const door = callFrame ? callFrame.toW(callFrame.X, 0) : null;
    const items = specs.map((q) => {
      if (q.where === "stairs" && walkUp) {
        const prop = walkUp.plan.props.find((p) => p.id === "landingBoxes") ?? walkUp.plan.rooms.stairHead;
        const w = walkUp.worldAt(prop.x, prop.z, prop.floor ?? 1);
        return { ...q, x: w.x, z: w.z, y: w.y, yaw: walkUp.rotY, movedX: w.x + 1.1 * Math.cos(walkUp.rotY), movedZ: w.z - 1.1 * Math.sin(walkUp.rotY) };
      }
      const base = pt ? { x: pt.x, z: pt.z } : door ? { x: door.x, z: door.y } : { x: 0, z: 0 };
      const target = door ? { x: door.x, z: door.y } : { x: base.x + 2, z: base.z };
      const dx = target.x - base.x, dz = target.z - base.z, len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len, step = Math.min(1.4, len * 0.4);
      const x = base.x + ux * step, z = base.z + uz * step;
      const y = Math.max(0, world?.pavementAt?.(x, z) ?? 0);
      return { ...q, x, z, y, yaw: Math.atan2(ux, uz) + (q.kind === "sofa" ? 0.65 : 0), movedX: x + uz * 1.2, movedZ: z - ux * 1.2 };
    });
    sceneClutter = createSceneClutter({ items, partnerName: "your partner", now: () => clock.simTime,
      note: (text) => noteOut(text), record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) });
    sceneClutterView = createSceneClutterView(scene);
    sceneClutterView.sync(sceneClutter.state);
  }
  // ---- the stair chair on the top landing (W042) -------------------------------------------------
  // The chair stands open at the head of the unit's flight when the call is upstairs. The patient's
  // ring seats them in it, does the straps and swings the tracks out; the carry walks the chair
  // and the carrier body down each of the storey's two flights to the street floor.
  let stairChairView = null, stairChairCall = null;
  let chairFloor = apartment?.patient.floor ?? 1;
  let chairLeg = 0;
  const chairFlight = () => {
    const id = chairLeg === 0 ? `f${chairFloor - 1}b` : `f${chairFloor - 1}a`;
    return walkUp?.plan.flights.find((f) => f.id === id) ?? walkUp?.plan.flights[0] ?? null;
  };
  const chairYawFor = (leg) => (house?.rotY ?? 0) + (leg === 0 ? -Math.PI / 2 : Math.PI / 2);
  const chairLocalPoint = (leg, p) => {
    const plan = walkUp?.plan;
    if (!plan) return { x: 0, y: 0, z: 0 };
    const f = chairFlight();
    if (leg === 0) {
      const slot = plan.slotB, zc = (slot[0] + slot[1]) / 2;
      const topX = plan.core.x1, botX = plan.half.x1;
      const x = p <= 0.15 ? plan.rooms.stairHead.x + (topX - plan.rooms.stairHead.x) * (p / 0.15)
        : topX + (botX - topX) * ((p - 0.15) / 0.85);
      const y = p <= 0.15 ? f.base + plan.stairs.stepsPerFlight * plan.stairs.rise
        : f.base + plan.stairs.stepsPerFlight * plan.stairs.rise * (1 - (p - 0.15) / 0.85);
      return { x, y, z: zc };
    }
    const slot = plan.slotA, zc = (slot[0] + slot[1]) / 2;
    const topX = plan.half.x1, botX = plan.core.x1;
    const u = Math.max(0, Math.min(1, p));
    const x = topX + (botX - topX) * u;
    const y = f.base + plan.stairs.stepsPerFlight * plan.stairs.rise * (1 - u);
    return { x, y, z: zc };
  };
  const placeChairAt = (leg, p) => {
    if (!walkUp || !stairChairView) return;
    const q = chairLocalPoint(leg, p);
    const w = walkUp.worldAt(q.x, q.z, 0);
    stairChairView.place(w.x, w.z, chairYawFor(leg), w.y + q.y);
  };
  const chairCarry = () => {
    if (!stairChairCall || stairChairCall.phase !== "descending" || !walkUp) return null;
    const plan = walkUp.plan, f = chairFlight();
    if (!f) return null;
    const q = chairLocalPoint(chairLeg, 0.02);
    const w = walkUp.worldAt(q.x, q.z, 0);
    const yaw = chairYawFor(chairLeg);
    const steps = Math.max(0, Math.min(plan.stairs.stepsPerFlight, stairChair.state.step + stairChair.state.progress));
    const origin = { x: w.x, y: w.y + q.y, z: w.z };
    const d = descent(steps, { rise: plan.stairs.rise, run: plan.stairs.run });
    const rx = origin.x + Math.sin(yaw) * d.root.fwd, rz = origin.z + Math.cos(yaw) * d.root.fwd, ry = origin.y + d.root.up;
    const hands = carryHands().map(([x, y, z]) => ({
      x: rx + x * Math.cos(yaw) + z * Math.sin(yaw), y: ry + y, z: rz - x * Math.sin(yaw) + z * Math.cos(yaw),
    }));
    return { origin, yaw, steps, rise: plan.stairs.rise, run: plan.stairs.run, hands };
  };
  if (walkUp && apartment && scenePeople.patient && chairFloor > 0) {
    stairChair = createStairChair({ rise: walkUp.plan.stairs.rise, run: walkUp.plan.stairs.run });
    Object.assign(stairChair.state, { open: true });
    stairChairView = await createStairChairView(scene, { lightDir: new Vector3(-0.4, -1, 0.3) });
    stairChairCall = createStairChairCall({ chair: stairChair, steps: walkUp.plan.stairs.stepsPerFlight,
      rise: walkUp.plan.stairs.rise, run: walkUp.plan.stairs.run, rate: CARRY_RATE,
      onEvent: (ev) => { if (ev.type === "jolt" && stairChair.state.patient) { patientRt?.jolted(ev.hard); sceneUi?.faceEvent?.("pain"); sceneUi?.faceEvent?.("fear"); } },
      onLeg: (leg) => { if (leg === 0) { chairLeg = 1; say("The chair reaches the half landing."); } else say("The chair is down on the street floor."); } });
    placeChairAt(0, 0);
  }
  function seatInStairChair() {
    if (!stairChair || !stairChairCall || !scenePeople.patient) return;
    if (stairChair.state.patient) { say("Somebody is already in the stair chair."); return; }
    const pt = scenePeople.patient;
    const cons = patientRt?.pres?.cons ?? patientRt?.vitals?._cons ?? "awake";
    const r = stairChairCall.seat({ massKg: patientRt?.state?.weight ?? 75, cons });
    if (!r.ok) { say(r.why); return; }
    pt.root.parent = stairChairView.host;
    pt.root.rotationQuaternion = null;
    pt.root.rotation.set(0, Math.PI, 0);
    pt.root.position.set(0, seatedRootY(0.48, 0.9, pt.profile), -0.06);
    pt.setPose("sit");
    scenePeople.body?.anim?.setPosture("bedSit");
    say(`You seat the patient in the stair chair.`);
    callEvents.push({ t: clock.simTime, kind: "stairChair", id: "seated" });
  }
  function stairClutterItem() {
    return sceneClutter?.items.find((q) => q.where === "stairs" && !q.cleared) ?? null;
  }
  function beginChairCarry() {
    if (!stairChairCall) return;
    if (stairClutterItem()) { say("The boxes at the head of the stair are in the way. Clear them first."); return; }
    // W315: carrying down the flight starts with a spoken count.
    if (!liftCount.isArmed("chair", clock.simTime)) { liftCount.wobble("chair", clock.simTime); return; }
    const r = stairChairCall.start();
    if (!r.ok) { say(r.why); return; }
    liftCount.consume("chair", clock.simTime);
    placeChairAt(chairLeg, 0);
    say("You tip the chair back on its tracks and start down the flight.");
    callEvents.push({ t: clock.simTime, kind: "stairChair", id: "descend", leg: chairLeg });
  }
  function stepStairChair(dt) {
    if (!stairChair) return;
    if (!stairChairCall) return;
    if (stairChairCall.phase === "descending") {
      stairChairCall.update(dt);
      const f = chairFlight();
      const frac = f ? Math.max(0, Math.min(1, stairChair.state.step / f.steps)) : 0;
      placeChairAt(chairLeg, frac);
    } else {
      stairChair.update(dt, { tilt: stairChair.state.tilt, rate: 0 });
    }
    stairChairView?.sync(stairChair);
  }
  let satAs = null;   // the posture the exam has them sat forward in, as last put on the body
  // The person who called is on the landing outside the door, not in the room. With the patient down
  // in the front hall, they wait just inside the street door.
  if (walkUp && scenePeople.bystander) {
    const b = walkUp.plan.rooms[apartment?.patient.floor === 0 ? "entry" : "landing"], w0 = walkUp.worldAt(b.x, b.z, b.floor);
    scenePeople.bystander.root.position.set(w0.x, w0.y, w0.z);
  }
  // W304: a neighbour, coworker or carer on scene. Their willingness comes from the W140 traits
  // (personality and service trust); their account is kept apart from the family's and the player
  // chooses which to believe. They never add a finding or measurement.
  const thirdPlan = patientRt && call && !PATROL ? thirdPartyPlan({ key: SCEN_KEY, place: MAP.callPlace ?? sc.staging?.place ?? null, seed: SEED }) : null;
  const thirdParty = thirdPlan ? (() => {
    const id = `third:${casualtyId}`;
    const life = createLife({ id, role: thirdPlan.role, label: thirdPlan.role, mustBeHome: true, hour: CALL_HOUR, homeBuilding: MAP.callAddress }, { seed: SEED + 304, hour: CALL_HOUR });
    return createThirdPartyHistory({ role: thirdPlan.role, traits: traitsFor(life, readRunMemory(runMemory.state, id)), callKey: SCEN_KEY, seed: SEED, pr, now: () => clock.simTime });
  })() : null;
  if (thirdParty && scenePeople.bystander) {
    const tp = await spawnPerson(scene, { ...randomLook(mulberry32(SEED + 304)), build: "a" }, { name: "thirdParty" });
    tp.setPose("stand"); tp.root.rotationQuaternion = null;
    const b = scenePeople.bystander.root.position, pt = scenePeople.patient?.root.getAbsolutePosition();
    let ox = 0.85, oz = -0.25;
    if (pt) { const dx = pt.x - b.x, dz = pt.z - b.z, d = Math.hypot(dx, dz) || 1; ox = (-dz / d) * 0.85; oz = (dx / d) * 0.85; }
    tp.root.position.set(b.x + ox, b.y, b.z + oz);
    tp.root.rotation.y = scenePeople.bystander.root.rotation.y;
    scenePeople.thirdParty = tp;
  }
  // Passers-by: on the sidewalks round the player in the city (?peds=N, default 24), walking
  // loops on the test lot. A school pickup near a school fills the street.
  const basePeds = Math.max(0, Math.min(60, Number(qs.get("peds") ?? (touch ? 12 : 24)))); // [G]
  const callAddr = MAP.buildings?.find((b) => b.id === MAP.callAddress) ?? null;
  const callPoint = callAddr?.pos ? { x: callAddr.pos.x, y: callAddr.pos.y }
    : MAP.callAddress?.pos ? { x: MAP.callAddress.pos.x, y: MAP.callAddress.pos.y } : null;
  const nearSchool = world && nearSchoolAt(MAP.buildings ?? [], callPoint, SCHOOL_NEAR_M);
  const nPeds = world ? Math.min(60, crowdCountFor(basePeds, { hour: CALL_HOUR, nearSchool }).count) : 8;
  const crowdRng = mulberry32(SEED + 101);
  const peds = [];
  for (let i = 0; i < nPeds; i++) {
    const p = await spawnPerson(scene, randomLook(crowdRng), { name: `ped${i}` });
    const r = 8 + crowdRng() * 14, a0 = crowdRng() * Math.PI * 2, cx = (crowdRng() - 0.5) * 30, cz = 20 + crowdRng() * 40;
    peds.push({ p, r, a: a0, cx, cz, v: 1.1 + crowdRng() * 0.4, dir: crowdRng() < 0.5 ? 1 : -1, phase: 0 });
  }
  const pedLives = world ? createLives({ seed: SEED, hour: CALL_HOUR, records: Array.from({ length: nPeds }, (_, i) => ({
    id: `ped:${i}`, role: "passerby", label: "passerby", mustBeOut: true,
  })) }).list() : null;
  const crowd = world ? createCrowd({ roads: world.roads, rng: crowdRng, count: nPeds, focus: { x: chassis.position.x, z: chassis.position.z }, inBuilding: world.inBuilding, lives: pedLives, hour: CALL_HOUR }) : null;
  progress.finish("lights");
  progress.begin("first draw");
  /** Loose things, after the engine's own steps: the ambulance and passing cars can set them moving. */
  function stepWeight(dt) {
    const v = veh.body.getLinearVelocity();
    const truck = { x: chassis.position.x, y: chassis.position.y, z: chassis.position.z, yaw: chassisYaw(), vx: v.x, vz: v.z,
      halfLen: veh.params.halfExtents.z, halfWid: veh.params.halfExtents.x, mass: veh.params.mass };
    // Signs, bins and racks in the truck's way go over instead of stopping it (world/buildWorld.js).
    for (const fallen of world?.knock(truck) ?? []) {
      const thing = physics.item(fallen.root, fallen.spec);
      thing.drop();
      thing.strike(truck);
    }
    const movers = [truck];
    for (const car of traffic?.cars ?? []) movers.push({ x: car.x, y: 1, z: car.y, yaw: Math.atan2(car.hx, car.hy), vx: car.hx * car.v, vz: car.hy * car.v, halfLen: car.len / 2, halfWid: 0.95, mass: 1600 });
    physics.step(dt, { near: foot.active ? foot.position : chassis.position, movers });
    shedGloves(dt);
  }
  // What passers-by make of the player (../people/reactions.js): the truck, and an emergency it is
  // standing at. A town that has been nearly run down keeps its distance.
  const townWary = (peopleMemory?.about(TOWN).fear ?? 0) >= WARY;
  let nearMisses = 0;
  function whatPedsSee() {
    const v = veh.body.getLinearVelocity(), speed = Math.hypot(v.x, v.z);
    const truck = { x: chassis.position.x, z: chassis.position.z, speed, siren: !!controls && controls.state.siren !== "OFF" };
    const onScene = call?.state.arrivedAt != null && transport?.state.phase === "scene";
    const out = cot?.state.patient && cot.state.site === "ground" ? cotView?.host.position : null;
    const at = out ?? (onScene && speed < 0.5 ? chassis.position : null);
    return { truck, emergency: at ? { x: at.x, z: at.z } : null, wary: townWary };
  }
  function stepPeds(dt) {
    if (crowd) {
      const eye = scene.activeCamera?.globalPosition;
      const what = whatPedsSee();
      crowd.step(dt, eye ?? chassis.position, scene.activeCamera?.getForwardRay(1).direction, (w, i, s) => {
        let r = reactTo(w, i, what, s);
        // W192: an order to keep back changes what a nearby bystander does, using their own
        // temper, service trust and risk tolerance. They move, argue, refuse, or help.
        const order = sceneWork?.state.crowdOrder;
        if (order && what?.emergency) {
          const dist = Math.hypot(w.x - what.emergency.x, w.z - what.emergency.z);
          const response = crowdResponse({ temper: TEMPERS[i % TEMPERS.length], wary: what.wary,
            trust: w.life?.trust?.ems ?? 0.5, risk: w.life?.riskTolerance ?? 0.5, distance: dist,
            radius: order === "move" ? CROWD_RADIUS_M + 2 : CROWD_RADIUS_M });
          if (response === "move") r = { stance: "walk", face: what.emergency, from: what.emergency, nearMiss: false, shout: null, gather: false };
          else if (response === "argue" || response === "refuse" || response === "help") r = { ...r, stance: "watch", face: what.emergency, gather: false };
        }
        if (r.nearMiss) {
          nearMissed(incident, ++nearMisses, clock.simTime);
          if (r.shout) sceneUi?.note(`A passerby shouts, "${r.shout}"`);
        }
        return r;
      });
      crowd.walkers.forEach((w, i) => {
        const q = peds[i];
        q.p.root.setEnabled(!!w.road);
        showPhone(q, !!w.road && w.stance === "film", w.yaw);
        if (!w.road) return;
        // Sidewalk top is the curb height (0.15 m).
        q.p.root.position.set(w.x, 0.15, w.z);
        q.p.root.rotationQuaternion = null;
        q.p.root.rotation.set(0, w.yaw + Math.PI, 0);
        const walking = w.stance === "walk";
        if (walking) q.p.setPose("walk", w.phase);
        else if (w.stance === "watch") {
          // Stopped to look: breathing and shifting their weight, the arms at the sides. Each starts at its own
          // point in the cycle so a crowd does not sway together.
          q.idle = (q.idle ?? i * 4.7) + dt;
          q.p.drive(standIdle(q.idle, { arms: "side" }), Math.min(1, 8 * dt));
        } else q.p.drive(w.stance === "film" ? filmPose() : basePose("stand"), Math.min(1, 8 * dt));
      });
      return;
    }
    for (const q of peds) {
      q.a += (q.dir * q.v * dt) / q.r;
      q.phase += (q.v * dt) / WALK_CYCLE_M; // one gait cycle per WALK_CYCLE_M (two steps)
      const x = q.cx + q.r * Math.cos(q.a), z = q.cz + q.r * Math.sin(q.a);
      q.p.root.position.set(x, 0, z);
      // Face the direction of travel (tangent of the circle).
      q.p.root.rotationQuaternion = null;
      q.p.root.rotation.set(0, Math.atan2(-Math.sin(q.a) * q.dir, Math.cos(q.a) * q.dir) + Math.PI, 0);
      q.p.setPose("walk", q.phase);
    }
  }
  // A phone held up at chest height: the right arm solved to it, and a handset-sized slab in the hand.
  let filming = null, phoneMat = null;
  function filmPose() {
    if (filming) return filming;
    filming = basePose("stand");
    const arm = reach("R", [0.08, 0.36, 0.34]);
    filming.a.UpperArm_R = arm.upper; filming.a.LowerArm_R = arm.lower;
    return filming;
  }
  function showPhone(q, on, yaw) {
    if (!on) { q.phone?.setEnabled(false); return; }
    if (!q.phone) {
      if (!phoneMat) { phoneMat = new StandardMaterial("pedPhone", scene); phoneMat.diffuseColor = new Color3(0.02, 0.02, 0.03); }
      q.phone = MeshBuilder.CreateBox("pedPhone", { width: 0.075, height: 0.15, depth: 0.009 }, scene);
      q.phone.material = phoneMat;
      q.phone.isPickable = false;
    }
    q.phone.setEnabled(true);
    const hand = q.p.joints.Hand_R.getAbsolutePosition();
    q.phone.position.set(hand.x, hand.y + 0.05, hand.z);
    q.phone.rotation.set(0, yaw, 0);
  }
  // Views, cycled by C: the driver's seat (the default), the attendant seat in the
  // back when there is a compartment to sit in, then an outside chase view.
  const VIEWS = interior ? ["cab", "back", "chase"] : ["cab", "chase"];
  let view = qs.get("cam") === "chase" ? "chase"
    : (START_BACK || (qs.get("cam") === "back" && interior) ? "back" : "cab");

  const keys = new Set();
  // On foot: F gets out at the driver's door, and back in when standing at it.
  const foot = createOnFoot(scene, canvas, { signal: ac.signal, sensitivity: () => settings.get().mouseSensitivity,
    invertY: () => settings.get().invertLook, tapToHurry: () => settings.get().tapToHurry,
    freePointer: () => settings.get().oneHanded !== "off" });
  if (world) foot.setGround((x, z, feetY) => scenePeople.groundAt?.(x, z, feetY) ?? world.groundAt(x, z, feetY) ?? world.pavementAt(x, z));
  let footMoving = false, footPrev = null; // W277: whether the player is walking right now
  let emsSeated = false, emsSpot = null;    // W328: sitting at the hospital EMS room desk
  // The player's own body in first person (player/thirdPerson.js).
  // look: the player body to show (a life save's own, in its work clothes); by default the browser's, on duty.
  const playerName = (() => { try { return localStorage.getItem("proximate.playerName") || "Alex Morgan"; } catch { return "Alex Morgan"; } })();
  const personal = createPersonalGear({ name: playerName, service: SERVICE_LABELS[callService] ?? "EMS" });
  const wear = createWear();
  const third = createThirdPerson(scene, foot, { ...(playerLook ? { look: () => playerLook } : {}) });
  third.setPersonalGear({ name: personal.owner.name, service: personal.owner.service, state: () => personal.locations() });
  third.setWear(wear);
  const gearDrops = createGearDropView(scene);
  settings.subscribe((v) => applyViewSettings(v, scene, [[cam, 1.0], [foot.camera, 1.05]]));
  chassis.checkCollisions = true;
  const doorPoint = () => Vector3.TransformCoordinates(new Vector3(-(veh.params.halfExtents.x + 0.7) * SIDE, 0, EYE[2]), chassis.getWorldMatrix());
  const vehYaw = () => { const f = Vector3.TransformNormal(new Vector3(0, 0, 1), chassis.getWorldMatrix()); return Math.atan2(f.x, f.z); };
  const doors = model ? createDoors(scene) : null;
  // The senses round the player: the light for the hour, the room's sound, music and captions.
  const senses = createImmersion({ scene, look, world, third, settings, hour: CALL_HOUR, lite: touch });
  // First person filmed as a chest-worn camera sees it (render/bodycam.js).
  const bodycam = createBodycam(scene, { settings });
  third.setChestView(() => bodycam.active);
  // Read-only protocol and drug cards, opened on purpose from the player's own ring.
  const referencePanel = createReferencePanel({ protocols: PROTOCOLS, drugs: DRUGS, protocolOrder: PROTOCOL_ORDER,
    signal: ac.signal, mount: document.body });
  // Usable field gear for this call, and the car computer board it can show.
  const gearK = createGearKit({ unit: call ? (call.unit ?? "MEDIC 1") : "MEDIC 1", now: () => clock.simTime });
  const gearBoard = createGearBoardPanel({ signal: ac.signal, mount: document.body });
  // In first person the body's own arms fold away while the hands-on arms are out.
  third.setHandsShown(() => !!(scenePeople.handsOn?.props.L.n.isEnabled() || scenePeople.handsOn?.props.R.n.isEnabled()));
  const atDriverDoor = () => { const d = doorPoint(), p = foot.position; return Math.hypot(p.x - d.x, p.z - d.z) <= 2.0; };
  function stepOut() {
    const d = doorPoint();
    foot.enter({ x: d.x, z: d.z }, vehYaw() - (Math.PI / 2) * SIDE);
  }
  function stepIn() {
    foot.exit({ keepLock: true });
    scene.activeCamera = cam;
    doors?.set(MY_DOOR, false); // pulled shut behind you
  }
  // Getting in or out waits for the door to swing clear.
  let throughDoor = null;
  function toggleFoot() {
    if (throughDoor || PATROL) return; // a volunteer does not drive the county's ambulance
    if (!foot.active) {
      if (veh.speed() > 1.0) return; // not while rolling
    } else if (!atDriverDoor()) return;
    const step = foot.active ? stepIn : stepOut;
    if (!doors || doors.angle(MY_DOOR) > 55) { step(); return; }
    doors.set(MY_DOOR, true);
    throughDoor = step;
  }
  // The module's curb-side door: across from the driver's side, behind the cab.
  const sidePoint = () => Vector3.TransformCoordinates(new Vector3(veh.params.halfExtents.x + 0.7, 0, 0.3), chassis.getWorldMatrix());
  const atSideDoor = () => { if (!doors?.has("side")) return false; const d = sidePoint(), p = foot.position; return Math.hypot(p.x - d.x, p.z - d.z) <= 1.6; };
  const toggleRearDoors = () => {
    // A cot rolling in or out is in the doorway.
    if (cot && doors?.isOpen("rearDriver") && cot.state.loadProgress > 0 && cot.state.loadProgress < 1) { say("The cot is in the doorway."); return; }
    doors?.set(["rearDriver", "rearCurb"], !doors.isOpen("rearDriver"));
  };
  // A door is not shut on whoever is standing in it (world/doorway.js).
  const inTheWay = () => say("You are standing in the doorway.");
  const toggleStreetDoor = (name, door = null) => {
    const d = door ?? world?.doors.nearest(foot.position?.x ?? 0, foot.position?.z ?? 0);
    if (callAccessPlan.entry && d?.building === MAP.callAddress && !entryGate.isOpen()) {
      say("The building entry is locked. Use the code the caller gave, or have fire force it.");
      return;
    }
    if (!world.doors.set(name, !world.doors.isOpen(name), foot.active ? foot.position : null)) inTheWay();
  };
  on("keydown", (e) => {
    if (e.code === "KeyF" && !e.repeat) {
      // Behind the module the same hand works the rear doors.
      const street = foot.active && !atDriverDoor() ? world?.doors.nearest(foot.position.x, foot.position.z) : null;
      if (foot.active && !atDriverDoor() && atRear(2.2)) toggleRearDoors();
      else if (foot.active && !atDriverDoor() && atSideDoor()) doors.set("side", !doors.isOpen("side"));
      else if (street) toggleStreetDoor(street.name, street);
      else toggleFoot();
      return;
    }
    if (foot.active) return; // driving keys do nothing while on foot
    keys.add(e.code);
    if (e.code === "KeyC" && !e.repeat) view = VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length];
  });
  on("keyup", (e) => keys.delete(e.code));
  onKeysLost(() => keys.clear(), { signal: ac.signal });
  // The mouse turns: the body on foot (player/onFoot.js), the wheel in the cab
  // (vehicle/mouseSteer.js). Free look (player/freeLook.js) holds Alt, Option on
  // a Mac, to move only the head. Select: Q picks whatever sits under the screen
  // center, Tab your own ring (player/keyGuard.js).
  let lookYaw = 0, lookPitch = 0, freeLook = false, selected = "", hover = null;
  let lookView = view;
  const SEAT_DOWN = -0.6, rideAlong = createRideAlong();
  let lockedBeforeMenu = false;
  const panelOpen = () => pause.open || !!shelves?.open || !!bagPanel?.open || !!extricationPanel?.open || !!fluidPanel?.open || !!testimonyPanel?.open || !!riskPanel?.open || !!patrolActionsPanel?.open || !!board?.open;
  function recaptureMouse() {
    if (!lockedBeforeMenu) return;
    if (touch || document.pointerLockElement === canvas || panelOpen() || fineWork() || talk?.open || transportUi?.screen || fieldPanel?.open) return;
    lockedBeforeMenu = false;
    canvas.requestPointerLock?.()?.catch?.(() => {});
  }
  const menu = createInteraction({ signal: ac.signal, list: touch, onClosed: () => recaptureMouse() });
  coopSeat?.limitMenu(menu);
  let board = null; // the station's call board (../ui/caseBoard.js), hung once the crew are in quarters
  let nasal = null; // naloxone in the player's hands
  let mask = null;  // the bag-valve-mask in the player's hands
  let adjunct = null, suction = null, oxygen = null, stick = null; // the airway adjuncts, the catheter, the cylinder, the glucose meter
  let pills = null, nitro = null, epi = null; // the drug box's tablets, spray and auto-injector
  let im = null, neb = null; // the intramuscular syringe and the nebulizer
  let vascular = null; // IV and IO lines (../call/vascularKit.js)
  let trauma = null; // bleeding control and the other trauma items (../trauma/)
  /** Any hands-on session that has the player kneeling at the face. */
  let ecg12 = null; // the 12-lead: electrodes in the player's hands, then the printout (interact/twelveLeadCall.js)
  const fineWork = () => !!(nasal?.active || mask?.active || adjunct?.active || suction?.active || oxygen?.active || stick?.active || pills?.active || nitro?.active || epi?.active || trauma?.active || ecg12?.active || vascular?.active || examHands.active);
  const pickCenter = () => scene.pick(engine.getRenderWidth() / 2, engine.getRenderHeight() / 2, (m) => m.isVisible && m.isPickable && m.isEnabled() && m.name !== "ground");
  on("keydown", () => controls?.audioStart(), { once: true });
  let drive = { x: 0, y: 0 }; // the touch stick while seated: x steers, y up is the throttle
  const wheel = createMouseSteer();
  bindFreeLook(canvas, {
    signal: ac.signal,
    onChange: (held) => {
      freeLook = held;
      foot.setFreeLook(held);
      // In the attendant seat the head stays where the mouse left it.
      if (!held && view !== "back") { lookYaw = 0; lookPitch = 0; }
    },
  });
  // In the cab a click takes the mouse for steering, in the back for looking about (on foot,
  // onFoot.js does this).
  canvas.addEventListener("click", (e) => {
    if (touch || e.pointerType === "touch" || foot.active || settings.get().oneHanded !== "off") return;
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
  }, { signal: ac.signal });
  bindRingKeys({ signal: ac.signal, menu, open: (self) => openInteraction(self), blocked: panelOpen });
  // Mouse deltas: movementX/Y under pointer lock; otherwise the change in cursor
  // position (movementX is zero for some synthetic and unlocked events).
  let lastMX = null, lastMY = null;
  on("mousemove", (e) => {
    const locked = document.pointerLockElement === canvas;
    const dx = locked ? e.movementX : (lastMX === null ? 0 : e.clientX - lastMX);
    const dy = locked ? e.movementY : (lastMY === null ? 0 : e.clientY - lastMY);
    lastMX = e.clientX; lastMY = e.clientY;
    if (foot.active) return; // on foot the mouse is onFoot.js's
    if (!freeLook) {
      if (!locked) return;
      // Nothing to steer in the back, so the mouse turns the head.
      if (view !== "back") { wheel.move(e.movementX, settings.get().mouseSensitivity); return; }
      if (menu.isOpen) return;
    }
    // Head range: about 140 degrees either side and 70 degrees down, enough to
    // read the console control head and check the mirrors.
    // Without pointer lock the cursor stops at the window edge, so the unlocked
    // sensitivity is doubled to reach the full head range within the window.
    const k = (locked ? 0.0025 : 0.005) * settings.get().mouseSensitivity;
    lookYaw = Math.max(-2.4, Math.min(2.4, lookYaw + dx * k));
    lookPitch = Math.max(-1.25, Math.min(0.6, lookPitch - dy * k * (settings.get().invertLook ? -1 : 1)));
  });

  // The partner drives. O hands the wheel over along the road route to the
  // hospital and takes the player's keys out of the loop; O again takes it back.
  // The same controller is the accessibility option for a player who would rather
  // not drive at all.
  // The city's hospital status board (hospital/status.js) and what this patient needs (accept.js):
  // the transport's receiving desk refuses the wrong destination from these. The need is refreshed
  // from the radio patch while the truck rolls.
  const hospitalBoard = world && !PATROL && MAP.id !== "slice" ? createHospitalBoard(MAP, { startHour: CALL_HOUR }) : null;
  const burnPercent = (sc.S.patient?.burnTbsaFraction ?? 0) * 100;
  const patientNeed = needFromCall({ age: sc.age, reported: { burnPercent } });
  const transport = world && !PATROL ? createTransport({ map: MAP, hospitalId: MAP.hospitalId, log: call?.log ?? [], now: () => clock.simTime,
    board: hospitalBoard, need: patientNeed, startHour: CALL_HOUR }) : null;
  const incidentStatus = (s) => ({ available: "available", responding: "enroute", onScene: "onscene", transporting: "transporting", atHospital: "atHospital" }[s] ?? "available");
  unitStatus = createUnitStatus({
    unit: "MEDIC 1", now: () => clock.simTime,
    onChange: (snap, entry) => {
      // The unit board and the dispatch view read the same shared incident fact.
      incident.post("unit.status", { id: "medic1", agency: "ems", status: incidentStatus(entry.to), at: MAP.callAddress }, entry.at);
    },
    onRadio: (text) => { senses.radio?.chirp?.(); say(`RADIO: ${text}`); },
    onRecord: (entry) => {
      callEvents.push({ t: entry.at, kind: "unitStatus", status: entry.to, from: entry.from, label: entry.label, radioText: entry.radioText, text: `Unit status: ${entry.label}.` });
    },
  });
  const unitOrder = { responding: 1, onScene: 2, transporting: 3, atHospital: 4 };
  const advanceUnitStatus = (target, t) => {
    let guard = 0;
    while (unitStatus.current !== target && guard++ < 5) {
      if (target === "available") {
        if (unitStatus.current === "atHospital") unitStatus.press("available", t);
        break;
      }
      const cur = unitStatus.current === "available" ? 0 : unitOrder[unitStatus.current] ?? 0;
      if (cur > (unitOrder[target] ?? 0)) break;
      const next = NEXT_STATUS[unitStatus.current];
      if (!next) break;
      if (!unitStatus.press(next, t).ok) break;
    }
  };
  function pressUnitStatus(to, t = clock.simTime) {
    if (to === "responding" && call && call.state.phase === "available" && shift) {
      const gate = readinessGate(shift.get());
      if (!gate.ready) { say(gate.reason); return false; }
    }
    const r = unitStatus.press(to, t);
    if (!r.ok) { say(r.reason); return false; }
    if (to === "responding" && call && call.state.phase === "available") call.dispatchNow(t);
    else if (to === "onScene" && call && call.state.phase === "enroute") call.arriveNow(t);
    else if (to === "transporting" && transport && transport.state.phase === "loading") transport.depart(t);
    return true;
  }
  let lastUnitPhaseKey = "";
  function syncUnitStatus(t) {
    if (!call || !unitStatus) return;
    const key = `${call.state.phase}|${transport?.state.phase ?? ""}`;
    if (key === lastUnitPhaseKey) return;
    lastUnitPhaseKey = key;
    let desired = null;
    if (transport?.state.phase === "cleared") desired = "available";
    else if (call.state.phase === "enroute") desired = "responding";
    else if (call.state.phase === "onScene") {
      const tp = transport?.state.phase;
      if (tp === "transporting" || tp === "diverted") desired = "transporting";
      else if (tp === "atHospital" || tp === "handoff") desired = "atHospital";
      else desired = "onScene";
    } else if (call.state.phase === "available") desired = "available";
    if (desired) advanceUnitStatus(desired, t);
  }
  let partnerDriver = null, partnerDest = null, roadGraph = null;
  /** The partner at the wheel, slower and gentler in the corners when the weather calls for it. */
  const createPartnerDriver = (poly) => {
    const w = senses.conditions();
    return createAutoDriver(veh, { poly, speedLimitMps: 13.4 * w.drive, maxLateralMps2: 2.5 * w.drive });
  };
  function routeToHospital() {
    const hospitalNode = MAP.buildings.find((b) => b.id === MAP.hospitalId)?.node;
    // Where a street runs past the bay the truck pulls up at that curb (call/erArrival.js).
    const curb = transport && curbEdge(roadGraph ??= buildRoadGraph(MAP), transport.hospital.bay);
    if (curb) { const poly = routeTo(curb.a.id, null, curb); if (poly) return endAtCurb(poly, transport.hospital.bay); }
    // The road route ends at the junction; the bay is off it by the building's offset.
    return routeTo(hospitalNode, transport ? { ...transport.hospital.bay, stopShort: 0 } : null);
  }
  /** The road route from where the truck is to a node, then on to `end` ({x, y, stopShort}) off the road.
   * `curb` is a road to finish along instead (call/erArrival.js). */
  function routeTo(node, end, curb = null) {
    const g = (roadGraph ??= buildRoadGraph(MAP));
    const x = chassis.position.x, y = chassis.position.z;
    const f = Vector3.TransformNormal(new Vector3(0, 0, 1), chassis.getWorldMatrix());
    const here = roadUnder(g, x, y, f.x, f.z);
    const closed = closedEdges(incident);
    const rest = here && node && !curb ? route(g, here.b.id, node, closed) : null;
    const path = curb ? here && pathToCurb(g, here, curb, closed) : rest && [here, ...rest];
    if (!path) return null;
    // lane 1: the right-hand lane
    const poly = trimStart(tripPolyline(g, path, 1), x, y, Math.hypot(here.b.x - here.a.x, here.b.y - here.a.y));
    return end ? extendToBay(poly, end.x, end.y, { stopShort: end.stopShort }) : poly;
  }
  function togglePartnerDriving() {
    if (partnerDriver) {
      partnerDriver = null; partnerDest = null;
      partnerAtWheel = false;
      if (mover?.mode === "seat") seatPartner();
      return false;
    }
    // Your partner drives with you aboard, not off and away while you stand in the street.
    if (foot.active) { say("You are not in the ambulance."); return false; }
    const poly = routeToHospital();
    if (!poly) return false;
    partnerDriver = createPartnerDriver(poly);
    partnerDest = "hospital";
    if (transport?.state.phase === "scene" || transport?.state.phase === "loading") {
      // The patient leaves the scene on the cot, in the mount, or not at all.
      if (cot && !(cot.state.site === "mount" && cot.state.patient)) {
        say("The patient is not loaded yet.");
        partnerDriver = null; partnerDest = null;
        return false;
      }
      if (!transport.state.patientAboard) transport.loadPatient(clock.simTime);
      transport.depart(clock.simTime);
    }
    partnerAtWheel = true;
    if (mover?.mode === "seat") seatPartner();
    doors?.set(["driver", "passenger", "rearDriver", "rearCurb", "side"], false); // nobody pulls away with a door swinging
    return true;
  }
  /** The road from where the truck is to the curb at this call. */
  function sceneRoutePoly() {
    const stop = curbStop(MAP, MAP.callAddress);
    const poly = routeTo(stop.node, null);
    return poly ? endAtCurb(poly, stop) : null;
  }
  /** When the player chose to ride in the back, the partner drives to the call with the existing driver. */
  function startPartnerToScene() {
    if (partnerDriver || !START_BACK || foot.active || view !== "back") return false;
    const poly = sceneRoutePoly();
    if (!poly) return false;
    partnerDriver = createPartnerDriver(poly);
    partnerDest = "scene";
    partnerAtWheel = true;
    if (mover?.mode === "seat") seatPartner();
    return true;
  }
  // The cot's own steps, done on foot. Nothing here does a step for the player,
  // and a refusal comes back as the cot's own reason in the call log.
  /** The point behind the module where the cot comes off and goes back on. */
  const rearPoint = () => Vector3.TransformCoordinates(new Vector3(0, 0, -(veh.params.halfExtents.z + 1.4)), chassis.getWorldMatrix());
  const atRear = (m = 3) => {
    if (!foot.active) return false;     // the cot is worked on foot, not from the cab
    const r = rearPoint();
    return Math.hypot(foot.position.x - r.x, foot.position.z - r.z) < m;
  };
  /** Put the cot on the ground behind the ambulance, where it comes off the mount. */
  function groundTheCot() {
    const rear = rearPoint();
    cotView.unstow();
    cotView.place(rear.x, rear.z, vehYaw() + Math.PI);
    cotView.host.rotation.x = 0;
  }
  function cotAction(code) {
    if (!cot) return false;
    const st = cot.state;
    // The cot is worked by hand: standing at it, or at the back of the truck when it is in the mount.
    const atCot = foot.active && (st.site === "mount" ? atRear(3) : cotNear(foot.position, 2.5));
    if (code !== "KeyU" && !atCot) { say("You are not at the cot."); return false; }
    if (code === "KeyU" && doors && !doors.isOpen("rearDriver")) { say("The rear doors are shut."); return false; }
    if (code === "KeyU") {
      if (st.site === "mount") {
        if (!atRear()) { say("You are not at the back of the ambulance."); return false; }
        if (!liftCount.consume("cot", clock.simTime)) { liftCount.wobble("cot", clock.simTime); return false; }
        if (!cot.startUnload()) return false;
        say("You pull the cot out and its legs drop.");
        return true;
      }
      const why = cot.canLoad();
      if (!why.ok) { say(why.why); return false; }
      if (moveBlockedByLines()) return false;
      if (!atRear() || flat(cotView.host.position, rearPoint()) > 2) { say("The cot is not at the back of the ambulance."); return false; }
      if (!liftCount.consume("cot", clock.simTime)) { liftCount.wobble("cot", clock.simTime); return false; }
      releaseCot();
      cot.startLoad();
      cotView.stow(model.host, COT_MOUNT);   // so the roll in is seen from inside too
      say("The cot rolls into the mount.");
      return true;
    }
    if (code === "BracketRight") return cot.raise() || (say(cot.describe()), false);
    if (code === "BracketLeft") return cot.lower() || (say(cot.describe()), false);
    if (code === "KeyR") { const up = st.railL === "up"; cot.rail("L", up ? "down" : "up"); cot.rail("R", up ? "down" : "up"); say(cot.describe()); return true; }
    if (code === "KeyT") {
      if (!st.patient && !st.strapped) { say("There is nobody on the cot to strap."); return false; }
      cot.strap(!st.strapped); say(cot.describe()); return true;
    }
    if (code === "KeyG") {
      if (st.patient) { say("Somebody is already on the cot."); return false; }
      if (st.site === "mount") { say("The cot is still in the ambulance."); return false; }
      if (floorLift?.state.active) { say("You are already moving the patient."); return false; }
      const pt = scenePeople.patient?.root.getAbsolutePosition();
      // [G] two people lift the patient the last few meters; any farther and the cot comes to them.
      if (pt && !cotNear(pt, 6)) { say(`Bring the cot to ${pr.obj} first.`); return false; }
      if (!floorLift || !pt) { say("There is nobody to move."); return false; }
      if (moveBlockedByLines()) return false;
      const dist = Math.hypot(pt.x - cotView.host.position.x, pt.z - cotView.host.position.z) || 0;
      floorLiftStartPose = { x: pt.x, y: pt.y, z: pt.z };
      floorLiftCompleted = false;
      const started = floorLift.start({ two: canTwoRescue(), distance: Math.min(4, dist) });
      if (!started.ok) { say(started.reason); return false; }
      return true;
    }
    return false;
  }
  /** The body rides the cot: parented to it, so it rolls, loads and drives with it. */
  function lieOnCot() {
    const pt = scenePeople.patient;
    if (!pt) return;
    scenePeople.facing = null;
    const anim = scenePeople.body?.anim;
    if (anim) { anim.hostRolls = true; anim.setPosture("supine"); }
    pt.root.parent = cotView.host;
    setOnCot(pt);
  }
  /** Feet toward the foot end, head at +z (the model's head end), on whatever height the deck is at. */
  function setOnCot(pt) {
    const rollAngle = scenePeople.body?.anim?.rollAngle ?? 0;
    const ch = pt.profile ?? pt.child, bh = ch?.bodyHalf ?? BODY_HALF;
    const stat = statureFor(STATURE[sc.sex === "female" ? "b" : "a"], ch);
    pt.root.position.set(0, cotDeckH + bh + rollLift(rollAngle, bh, 0.2), -stat / 2);
    // A turn onto a side is about the body's own long axis, so it goes on before the lying-down pitch.
    const lq = lyingQuat(0, rollAngle);
    pt.root.rotationQuaternion = new Quaternion(lq[0], lq[1], lq[2], lq[3]);
  }
  function sitPatientUpForElevator() {
    if (!cot?.state.patient) { say("There is nobody on the cot."); return; }
    if (!cot.backrest(SIT_UP_DEG + 10)) return;
    const text = "You raise the backrest and sit the patient up on the cot.";
    noteScene(text);
    recordCall("sceneAccess", { action: "sitUp", text });
  }
  function takeCotThroughSmallElevator() {
    const rule = callAccess.elevatorRule({ onCot: !!cot?.state.patient, backrestDeg: cot?.state.backrestDeg ?? 0, floor: apartment?.patient.floor ?? 1 });
    if (!rule.canFlat) { noteScene(rule.why); return rule; }
    const text = cot?.state.backrestDeg >= SIT_UP_DEG
      ? "You roll the cot through the small elevator with the patient sitting up."
      : "You roll the cot through the elevator.";
    noteScene(text);
    recordCall("sceneAccess", { action: "elevator", text });
    return { ok: true, text };
  }
  const COT_KEYS = new Set(["KeyU", "BracketLeft", "BracketRight", "KeyR", "KeyT", "KeyG"]);
  on("keydown", (e) => { if (COT_KEYS.has(e.code) && !e.repeat) cotAction(e.code); });
  on("keydown", (e) => { if (e.code === "KeyO" && !e.repeat) togglePartnerDriving(); });

  // The interaction ring (../ui/interact.js). Every provider answers the same
  // question: with the player where they are and the crosshair where it is, what
  // can their hands reach and do? An action that cannot be done now stays on the
  // ring with its reason, and runs through the same code the keys run, so there
  // is one implementation per action and not two.
  const underCot = (m) => !!(m && cotView && isUnder(m, cotView.host));
  const isConsole = (m) => !!(m && (controlNameOf(m) || /^(Btn|Int_Dash|Int_Label|Int_Gauge)/.test(m.material?.name?.replace(/^toon_/, "") ?? "")));
  /** What the ring says it is pointed at. */
  function labelOfMesh(m) {
    if (!m) return "";
    if (isConsole(m)) return "Light and siren head";
    if (monitor && isUnder(m, monitor.root)) return "The monitor";
    if (scenePeople.patient && isUnder(m, scenePeople.patient.root)) return "The patient";
    const other = scenePeople.casualties?.of(m);
    if (other) return other.name[0].toUpperCase() + other.name.slice(1);
    if (m === board?.mesh) return "The call board";
    if (underCot(m)) return "The cot";
    if (partnerPerson && isUnder(m, partnerPerson.root)) return PATROL ? "The county crew" : "Your partner";
    if (scenePeople.bystander && isUnder(m, scenePeople.bystander.root)) return callerAway() ? `${Poss} ${staging.bystander.label} (out of the room)` : `${Poss} ${staging.bystander.label}`;
    if (scenePeople.thirdParty && isUnder(m, scenePeople.thirdParty.root)) return `The ${thirdParty?.label ?? "neighbor"}`;
    const inside = walkUp?.labelOf(m);
    if (inside?.kind === "prop") return apartment ? apartment.label(inside.id) : inside.id;
    if (inside?.kind === "door") return inside.locked ? "A locked door" : "The door";
    return m.name.replace(/_primitive\d+$/, "");
  }
  function interactionCtx(self) {
    const hit = self ? null : pickCenter();
    let mesh = hit?.pickedMesh ?? null;
    let point = hit?.pickedPoint ?? null;
    // Aiming slightly off the patient still offers the patient's own actions: the aim ray is
    // tested against the patient's bounding box grown by a small margin (call/aimAssist.js).
    if (!self && scenePeople.patient && !(mesh && isUnder(mesh, scenePeople.patient.root))) {
      const ray = scene.activeCamera?.getForwardRay(1);
      if (ray) {
        const b = scenePeople.patient.root.getHierarchyBoundingVectors(true);
        const t = rayBoxT(ray.origin, ray.direction, b.min, b.max, PATIENT_AIM_MARGIN);
        const pickedAt = hit && point ? Vector3.Distance(point, ray.origin) : Infinity;
        if (t !== null && t <= PATIENT_AIM_RANGE && t <= pickedAt) {
          const meshes = scenePeople.patient.root.getChildMeshes?.(false) ?? [];
          mesh = meshes.find((m) => m.isPickable) ?? meshes[0] ?? scenePeople.patient.root;
          const at = pointOnRay(ray.origin, ray.direction, t);
          point = new Vector3(at.x, at.y, at.z);
        }
      }
    }
    // Where the player's hands are: their own shoulders on foot, the seat they
    // are sitting in otherwise.
    // Shoulder height above the floor the player stands on (foot.position is the eye), so a patient upstairs is in reach.
    const hands = foot.active ? new Vector3(foot.position.x, foot.position.y - foot.eyeM + 1.4, foot.position.z) : cam.position;
    return { self: !!self, mesh, point, onFoot: foot.active, view,
      distance: point ? Vector3.Distance(point, hands) : Infinity };
  }
  function openInteraction(self, opts) {
    if (!menu.isOpen) lockedBeforeMenu = document.pointerLockElement === canvas;
    const ctx = interactionCtx(self);
    selected = ctx.self ? "self" : (ctx.mesh ? (controlNameOf(ctx.mesh) ?? ctx.mesh.name) : "nothing");
    return menu.open(ctx, ctx.self ? "Yourself" : (signOn?.labelFor(ctx) ?? labelOfMesh(ctx.mesh)), opts);
  }
  // The patient's own actions are grouped the way a provider works a patient, and
  // the menu comes back where it was once the hands are free again (../ui/medicalMenu.js).
  const medical = createMedicalMenu({ menu, busy: () => fineWork() || pause.open, signal: ac.signal,
    open: (opts) => openInteraction(false, opts) });

  // The light and siren head. From a seat it is within arm's reach, so the self
  // ring carries it; from anywhere else the player has to be looking at it.
  if (controls) menu.addProvider((ctx) => {
    const reach = ctx.self ? !ctx.onFoot : (isConsole(ctx.mesh) && ctx.distance < 2.5);
    if (!reach) return [];
    const s = controls.state;
    const sirenOff = () => { if (s.siren !== "OFF") controls.press(s.siren); };
    return [
      { id: "lights", label: () => (s.lights ? "Warning lights off" : "Warning lights on"), run: () => controls.press("LIGHTS") },
      { id: "siren", label: () => `Siren: ${SIREN_LABELS[s.siren] ?? "off"}`,
        children: () => [
          ...SIREN_KEYS.map((k) => ({ id: `siren_${k}`, label: SIREN_LABELS[k], run: () => controls.press(k) })),
          { id: "siren_OFF", label: "Off", disabled: () => s.siren === "OFF", reason: "The siren is already off.", run: sirenOff },
        ] },
      { id: "rumbler", label: () => (s.rumbler ? "Rumbler off" : "Rumbler on"),
        disabled: () => s.siren === "OFF",
        reason: "The rumbler speaker runs the siren's own tone, so it needs a siren mode first.",
        run: () => controls.press("RUMBLER") },
      { id: "horn", label: "Sound the air horn", run: () => controls.blast() },
      { id: "alloff", label: "Lights and siren off", disabled: () => !s.lights && s.siren === "OFF" && !s.rumbler,
        reason: "Nothing is on.", run: () => controls.press("OFF") },
    ];
  });

  // Signing on for the shift at the station: lockers and the ambulance (../shift/stationSignOn.js).
  // The supply shelves' panel, and what the call takes out of the bags (../shift/shelfPanel.js).
  const printerPaper = createPrinterPaper();
  const shelves = shift ? createShelfPanel({ setup: shift, signal: ac.signal, paper: printerPaper, supply: rigSupply }) : null;
  // W327: the truck stock on the station's supply shelves follows the same stock count.
  const supplyShelfView = home && rigSupply ? createSupplyShelfView(scene, home, () => rigSupply.get()) : null;
  // Looking inside a bag: what it holds, and how much of each counted supply is left (../equipment/bagPanel.js).
  // W274: the bag panel is available in every call, not only on a shift, so sealed pockets can be
  // opened and arranged wherever the bags are.
  const bagPanel = model ? createBagPanel({ setup: shift, signal: ac.signal }) : null;
  // W182: the controlled medicine box in the ambulance cabinet. Its state rides on the shift setup
  // when there is one, and stays in the call otherwise (shift/controlledBox.js).
  let controlledLocal = normalizeControlledBox(null);
  const getBox = () => normalizeControlledBox(shift ? shift.get().controlledBox : controlledLocal);
  const setBox = (next) => { controlledLocal = next; if (shift) shift.set({ controlledBox: next }); };
  let stockSeen = 0;
  const useSupplies = () => {
    for (; stockSeen < callEvents.length; stockSeen++) {
      const ev = callEvents[stockSeen];
      const id = itemUsed(ev), used = id && shift ? spendItem(shift.get(), id) : null;
      if (used) shift.set(used);
      // A controlled medicine given while the box is open comes off its count.
      const med = ev.kind === "dose" ? EVENT_MED[ev.id] : null;
      if (med) { const d = dispenseControlled(getBox(), med, { at: ev.t }); if (d.ok) setBox(d.box); }
    }
  };
  const signOn = shift && home ? createStationSignOn({ home, setup: shift, say, openShelves: () => shelves.show(),
    openBoard: () => readinessPanel?.show(),
    eye: () => { const d = scene.activeCamera.getForwardRay(1).direction, p = foot.position;
      return { x: p.x, z: p.z, up: foot.eyeM, dir: d }; },
    open: () => (patientRt?.state.onSceneAt ?? null) == null && flat(chassis.position, { x: home.rig.x, z: home.rig.y }) < 3,
    isTruck: (m) => !!m && isUnder(m, chassis) }) : null;
  if (signOn) menu.addProvider((ctx) => signOn.actions(ctx));
  if (readinessPanel) menu.addProvider((ctx) => (ctx.self && ctx.onFoot && home && flat(foot.position, { x: home.rig.x, z: home.rig.y }) < 6
    ? [{ id: "readiness_board", label: "Readiness board", run: () => readinessPanel.show() }] : []));

  // The station between calls: bunks to rest on, a meal on the day room table, and the ceiling
  // lamps that a service alert tone switches on. Rules in shift/stationLife.js.
  const stationLife = home ? createStationLife({ now: () => clock.simTime }) : null;
  const stationLifeView = home && stationLife ? createStationLifeView(scene, home, stationLife) : null;
  const stationBunks = (() => {
    if (!home) return [];
    const { X, Z } = home.local, q = X - 8, out = [];
    let id = 0;
    for (let x = q + 1.3; x < X - 1.2; x += 2.4) { const w = home.toW(x, -Z + 1.1); out.push({ id: id++, lx: x, lz: -Z + 1.1, x: w.x, z: w.y }); }
    return out;
  })();
  let restSpot = null;
  function standFromBunk(silent = false) {
    const spot = restSpot;
    restSpot = null;
    foot.setPace(null);
    if (spot) foot.enter(spot, spot.yaw);
    if (!silent) say("You get up from the bunk.");
    return !!spot;
  }
  function lieOnBunk(bunk) {
    if (!stationLife || !bunk || restSpot) return false;
    restSpot = { x: foot.position.x, y: foot.position.y - foot.eyeM, z: foot.position.z, yaw: foot.yaw };
    stationLife.rest(bunk.id);
    foot.setPace(0);
    const head = home.toW(bunk.lx, bunk.lz - 0.55);
    foot.camera.position.set(head.x, 0.82, head.y);
    foot.pitch = 0.45; foot.aim();
    say("You lie down on the bunk to rest.");
    return true;
  }
  function getUpFromBunk(silent = false) {
    if (!stationLife?.resting()) return false;
    stationLife.getUp();
    return standFromBunk(silent);
  }
  function stationAlert(service) {
    if (!stationLife) return;
    const wasResting = stationLife.resting();
    const result = stationLife.alert(service, clock.simTime);
    if (wasResting || result.woke) standFromBunk(true);
    say(`Station alert: ${SERVICE_LABELS[result.service] ?? "EMS"} tone. The station lights come on.${wasResting ? " You get up from the bunk." : ""}`);
  }

  // Someone at the station sometimes asks to ride along. Your answer decides whether they are
  // in the front passenger seat in the cab, and the call review notes they were aboard.
  const supervisorRole = home && !PATROL && !ON_SCENE && !coop ? supervisorOffer(SEED) : null;
  const rideOffer = home && !PATROL && !ON_SCENE && !coop ? rideAlongOffer(SEED) : null;
  let rideGuestDecided = false, rideGuestPerson = null, supervisorPerson = null;
  const placeSupervisor = () => {
    if (!model || !supervisorPerson) return;
    const s = rideAlongSeat();
    supervisorPerson.root.parent = model.host;
    supervisorPerson.root.rotationQuaternion = null;
    supervisorPerson.root.rotation.set(0, 0, 0);
    supervisorPerson.root.position.set(s.x, SEAT.top - (supervisorPerson.seatDrop ?? 0.76), SEAT.back + 0.12);
    supervisorPerson.setPose("sit");
  };
  async function seatSupervisor(role) {
    supervisorGuest = role;
    if (!model) return;
    try {
      const p = await spawnPerson(scene, { ...randomLook(mulberry32(SEED + 503)), ...EMS_UNIFORM }, { name: "supervisor" });
      if (ac.signal.aborted) { p.dispose(); return; }
      supervisorPerson = p;
      placeSupervisor();
      if (mover?.mode === "seat") seatPartner();
    } catch (err) { console.warn("[3d] supervisor", err); }
  }
  const placeRideGuest = () => {
    if (!model || !rideGuestPerson) return;
    const s = rideAlongSeat();
    rideGuestPerson.root.parent = model.host;
    rideGuestPerson.root.rotationQuaternion = null;
    rideGuestPerson.root.rotation.set(0, 0, 0);
    rideGuestPerson.root.position.set(s.x, SEAT.top - (rideGuestPerson.seatDrop ?? 0.76), SEAT.back + 0.12);
    rideGuestPerson.setPose("sit");
  };
  async function acceptRideAlong(role) {
    rideGuestDecided = true; rideGuest = role;
    say(`You tell ${role.label} they can ride along.`);
    if (!model) return;
    try {
      const p = await spawnPerson(scene, randomLook(mulberry32(SEED + 303)), { name: "ride_along" });
      if (ac.signal.aborted) { p.dispose(); return; }
      rideGuestPerson = p;
      placeRideGuest();
      if (mover?.mode === "seat") seatPartner();
    } catch (err) { console.warn("[3d] ride along", err); }
  }
  function declineRideAlong(role) {
    rideGuestDecided = true; rideGuest = null;
    say(`You tell ${role.label} they cannot ride along today.`);
  }
  if (rideOffer) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || rideGuestDecided || (patientRt?.state.onSceneAt ?? null) != null) return [];
    return [
      { id: "ride_yes", label: `Let ${rideOffer.label} ride along`, run: () => { acceptRideAlong(rideOffer); } },
      { id: "ride_no", label: `Tell ${rideOffer.label} no`, run: () => declineRideAlong(rideOffer) },
    ];
  });

  // Short in the bags, with spares on the truck: top up at an open door.
  if (shift) menu.addProvider((ctx) => (ctx.self && ctx.onFoot && throughOpenDoor() && topUp(shift.get())
    ? [{ id: "topup", label: "Top up your bags from the truck", run: () => { const t = topUp(shift.get()); if (t) { shift.set(t); say("You top the bags up from the truck."); } } }] : []));

  // Yourself and the seat you are in.
  menu.addProvider((ctx) => {
    if (!ctx.self) return [];
    const out = [{ id: "watch", label: "Check your watch", run: () => say(`Your watch reads ${clockHM(CALL_HOUR, clock.simTime)}.`) },
      { id: "radio_mode", label: () => `Radio: ${radioModeLabel(settings.get().radioMode)} (switch to ${radioModeLabel(nextRadioMode(settings.get().radioMode)).toLowerCase()})`,
        run: () => toggleRadioMode() }];
    if (ctx.onFoot) {
      if (stationLife) {
        const nearBunk = stationBunks.find((b) => Math.hypot(foot.position.x - b.x, foot.position.z - b.z) < 2.0);
        if (stationLife.resting()) out.push({ id: "bunk_getup", label: "Get up from the bunk", run: () => getUpFromBunk() });
        else if (nearBunk) out.push({ id: "bunk_rest", label: "Lie down on the bunk to rest", run: () => lieOnBunk(nearBunk) });
        const table = home.toW((home.local.X - 8) + 3.5, 9);
        if (Math.hypot(foot.position.x - table.x, foot.position.z - table.y) < 2.4) {
          const stage = stationLife.foodStage(clock.simTime);
          if (stage) out.push({ id: "meal_eat", label: `Eat the meal (${foodStageLabel(stage)})`,
            run: () => { stationLife.eatFood(); say(`You eat the ${foodStageLabel(stage)} meal.`); } });
          else out.push({ id: "meal_place", label: "Put a hot meal on the table",
            run: () => { stationLife.placeFood(clock.simTime); say("You set a hot meal on the day room table."); } });
        }
        out.push({ id: "station_lights", label: () => `${stationLife.lightsOn() ? "Switch off" : "Switch on"} the station lights`,
          run: () => { const on = stationLife.setLights(!stationLife.lightsOn()); say(on ? "You switch the station lights on." : "You switch the station lights off."); } });
      }
      const d = doorPoint(), p = foot.position;
      if (!BYSTANDER) out.push({ id: "getin", label: START_BACK ? "Get in the ambulance" : `Get in the ${MY_DOOR}'s seat`,
        disabled: Math.hypot(p.x - d.x, p.z - d.z) > 2.0, reason: `You are not at the ${MY_DOOR}'s door.`,
        run: () => toggleFoot() });
    } else {
      out.push({ id: "getout", label: "Get out", disabled: veh.speed() > 1.0,
        reason: "Not while the ambulance is rolling.", run: () => toggleFoot() });
      if (interior && view === "cab") out.push({ id: "seatback", label: "Move to the attendant seat", run: () => { view = "back"; } });
      if (interior && view === "back") out.push({ id: "seatcab",
        label: partnerDriver ? "Take the wheel from your partner" : "Move to the driver's seat",
        run: () => { partnerDriver = null; partnerDest = null; partnerAtWheel = false; if (mover?.mode === "seat") seatPartner(); view = "cab"; } });
      if (transport && partnerDriveOffered({ partnerDriving: !!partnerDriver, patientAboard: transport.state.patientAboard,
        transportPhase: transport.state.phase, cotHasPatient: !!cot?.state.patient, cotSite: cot?.state.site ?? null }))
        out.push({ id: "partner", label: () => (partnerDriver ? "Take the wheel back" : "Have your partner drive to the hospital"),
          run: () => togglePartnerDriving() });
      // The only way to talk to them from a seat; on foot the player looks at them.
      if (talk && partnerTalk && !PATROL) out.push({ id: "talk_partner", label: `Talk to ${partner.name}`, run: () => talk.show(mate()) });
    }
    return out;
  });

  // Police (call/police.js): sent with a call where somebody may hurt the crew, or asked for on the
  // radio. The car pulls up behind where the ambulance parks and the officers walk up.
  const police = call ? createPoliceResponse({ key: SCEN_KEY, S: sc.S, rng: mulberry32(SEED + 202), note: say,
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) }) : null;
  let policeView = null, policeViewAsked = false;
  // Where each arrival stops: in line behind where the ambulance parks, in the order they come,
  // so a later one never has to drive through an earlier one.
  let curbTail = 6.45; // [G] m behind the ambulance's middle, clear of its rear doors and the cot
  function curbSpot(len) {
    const park = parkedPose(MAP, MAP.callAddress), back = curbTail + len / 2;
    curbTail = back + len / 2 + 1.5;
    return { x: park.position.x - Math.sin(park.yaw) * back, z: park.position.z - Math.cos(park.yaw) * back, yaw: park.yaw };
  }
  function loadPoliceView() {
    policeViewAsked = true;
    const spot = curbSpot(RESPONDERS.police.size.len);
    const routes = officerRoutes(walkUp.plan).map((path, i) => [
      { x: spot.x + i * 0.5, y: 0, z: spot.z },
      ...path.map((q) => { const w = walkUp.worldAt(q.x, q.z, 0); return { x: w.x, y: q.y, z: w.z }; }),
    ]);
    createPoliceView(scene, { spot, routes, rng: mulberry32(SEED + 203),
      enter: () => {
        if (MAP.callAddress) world.doors.openBuilding(MAP.callAddress);
        if (walkUp.setDoor("apt2a", true, foot.active ? foot.position : null)) apartment.setDoor?.("apt2a", true);
      },
      arrived: () => police.secure(),
      blocked: (x, z) => foot.active && Math.hypot(foot.position.x - x, foot.position.z - z) < 3,
    }).then((v) => { if (!ac.signal.aborted) policeView = v; }, (e) => console.warn("police view", e));
  }
  /** W295: where the player stands on a tense or crowded call, and the way out. */
  function exitPoint() {
    if (walkUp) { const w = walkUp.worldAt(walkUp.plan.X + 1.8, 0, 0); return { x: w.x, z: w.z }; }
    const d = doorPoint(); return { x: d.x, z: d.z };
  }
  function backOutPoint() {
    const pt = scenePeople.patient?.root.getAbsolutePosition();
    if (walkUp) { const w = walkUp.worldAt(walkUp.plan.X + 2.4, 0, 0); return { x: w.x, y: 0, z: w.z }; }
    if (!pt || !foot.active) return null;
    const p = foot.position, dx = p.x - pt.x, dz = p.z - pt.z, d = Math.hypot(dx, dz) || 1;
    return { x: pt.x + (dx / d) * 4, y: p.y - foot.eyeM, z: pt.z + (dz / d) * 4 };
  }
  function stepSceneExit(dt) {
    if (!patientRt || !scenePeople.patient) return null;
    const pt = scenePeople.patient.root.getAbsolutePosition();
    const by = scenePeople.bystander && !callerAway() ? scenePeople.bystander.root.getAbsolutePosition() : null;
    const p = foot.active ? { x: foot.position.x, z: foot.position.z } : null;
    if (p && pt && sceneExit.backedOut && Math.hypot(p.x - pt.x, p.z - pt.z) < 3) sceneExit.returnToScene();
    const hostile = !!police?.unsafe;
    const family = patientRt.pres?.family;
    const crowded = !!by && (hostile || !!family?.interfering || (family?.panic ?? 0) > 0.6);
    const s = sceneExit.update({ player: p, patient: { x: pt.x, z: pt.z }, exit: exitPoint(),
      crowd: by ? { x: by.x, z: by.z } : null, hostile, crowded,
      partnerPresent: !!partner && mover?.mode !== "seat", dt });
    patientRt.setSceneContext({ shielded: s.shielded && !s.backedOut, backedOut: s.backedOut,
      policeHere: police?.state.phase === "here" || police?.state.phase === "secure",
      people: 2 + (by ? 1 : 0) + (police?.state.phase === "here" ? 2 : 0),
      safe: !hostile || police?.state.phase === "secure" });
    return s;
  }
  function backOutNow() {
    if (holdingCot) { say("Set the cot down first."); return; }
    const r = sceneExit.backOut({ partnerName: partner?.name, partnerPresent: !!partner && mover?.mode !== "seat",
      family: patientRt?.family });
    if (!r.ok) { say(r.why); return; }
    const at = backOutPoint();
    if (at) foot.enter(at, Math.atan2((scenePeople.patient?.root.getAbsolutePosition().x ?? at.x) - at.x,
      (scenePeople.patient?.root.getAbsolutePosition().z ?? at.z) - at.z));
  }
  function stepPolice(dt) {
    if (!police) return;
    const arrived = call.state.arrivedAt != null;
    const pt = scenePeople.patient?.root.getAbsolutePosition();
    const atPatient = !!pt && foot.active && Vector3.Distance(foot.position, pt) < 3;
    const drawn = !!walkUp && !!world;
    const sx = sceneExit.state;
    const what = police.update(clock.simTime, { onScene: arrived, atPatient, drawn,
      guard: { hazardRate: sx.hazardRate || 1, backedOut: sx.backedOut } });
    if (what === "interrupt") examHands.cancel();
    if (drawn && !policeViewAsked && (police.state.phase === "here" || police.state.phase === "secure")) loadPoliceView();
    policeView?.update(dt);
    const phase = police.state.phase;
    if (phase !== "none" && call.state.phase !== "available") incident.post("unit.status", { id: "pd1", agency: "police", at: MAP.callAddress,
      status: phase === "enroute" ? "enroute" : "onscene" }, clock.simTime);
  }
  // A second ambulance or an engine (call/backup.js), asked for on the radio. They pull up the same
  // way; in the walk-up their crews come in and stand by in the entry hall.
  const backup = call ? Object.fromEntries(["ambulance", "engine"].map((kind, i) => [kind, createBackup(kind, {
    rng: mulberry32(SEED + 204 + i), note: say,
    record: (k, extra) => callEvents.push({ t: clock.simTime, kind: k, ...extra }),
  })])) : {};
  const backupViews = {};
  function loadBackupView(kind, i) {
    backupViews[kind] = null;
    const routes = walkUp ? hallRoutes(walkUp.plan, i ? -1 : 1).map((path) =>
      path.map((q) => { const w = walkUp.worldAt(q.x, q.z, 0); return { x: w.x, y: q.y, z: w.z }; })) : [];
    const spot = curbSpot(RESPONDERS[kind].size.len);
    createPoliceView(scene, { kind, spot, routes, rng: mulberry32(SEED + 206 + i),
      enter: () => { if (MAP.callAddress) world.doors.openBuilding(MAP.callAddress); },
      blocked: (x, z) => foot.active && Math.hypot(foot.position.x - x, foot.position.z - z) < RESPONDERS[kind].size.len / 2 + 0.5,
    }).then((v) => { if (!ac.signal.aborted) backupViews[kind] = v; }, (e) => console.warn(`${kind} view`, e));
  }
  function stepBackup(dt) {
    Object.values(backup).forEach((b, i) => {
      b.update(clock.simTime);
      const { phase } = b.state;
      if (phase === "none") return;
      if (phase === "here" && world && !(b.kind in backupViews)) loadBackupView(b.kind, i);
      backupViews[b.kind]?.update(dt);
      if (call.state.phase !== "available") incident.post("unit.status", { id: b.spec.unit, agency: b.spec.agency, at: MAP.callAddress,
        status: phase === "enroute" ? "enroute" : "onscene" }, clock.simTime);
    });
  }
  // W295/W315: the way out, and the spoken count. Both sit on the self ring while on foot.
  menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !call || call.state.phase === "available" || PATROL) return [];
    const out = [];
    if (sceneExit.shouldOffer()) out.push({ id: "scene_back_out", label: BACK_OUT_LABEL,
      ...(holdingCot ? { disabled: true, reason: "Set the cot down first." } : {}), run: backOutNow });
    if (sceneExit.backedOut) out.push({ id: "scene_return", label: "Walk back in", run: () => { sceneExit.returnToScene(); say("You walk back in."); } });
    const need = countNeed();
    out.push({ id: "lift_count_lift", label: `Say "Ready, set, lift" (${need})`, run: () => sayCount("lift") });
    out.push({ id: "lift_count_three", label: `Count "On three" (${need})`, run: () => sayCount("three") });
    return out;
  });
  // W316: the engine crew picks a job from the scene state, does it on their own timing, and
  // reports one line on the radio. Protocol picks the job; no drug, airway, IV, shock or splint.
  let fireCrew = null, fireJobTried = false, fireCprAt = -Infinity;
  function fireJobPoint(job) {
    const pt = scenePeople.patient?.root.getAbsolutePosition();
    if (job === "compressions" && pt) return { x: pt.x, y: pt.y, z: pt.z };
    if (job === "head" && pt) { const h = scenePeople.patient.joints.Head.getAbsolutePosition(); return { x: h.x, y: h.y - 0.5, z: h.z }; }
    if (job === "door" && walkUp) { const d = walkUp.plan.doors.find((q) => q.id === "apt2a");
      const w = d ? walkUp.worldAt(d.fixed - 0.6, d.at, d.floor ?? walkUp.plan.unitFloor) : null; return w ? { x: w.x, y: w.y, z: w.z } : pt ? { x: pt.x, y: pt.y, z: pt.z } : null; }
    if (job === "lift" && cot) { const c = cotView.host.getAbsolutePosition(); return { x: c.x, y: c.y, z: c.z }; }
    const by = scenePeople.bystander?.root.getAbsolutePosition();
    if (by) return { x: by.x, y: by.y, z: by.z };
    return pt ? { x: pt.x, y: pt.y, z: pt.z } : null;
  }
  if (backup.engine && !PATROL && !coop) {
    fireCrew = createFireCrewJob({ now: () => clock.simTime, note: say, rng: mulberry32(SEED + 208),
      record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }),
      onStart: (job) => {
        if (job === "compressions") {
          patientRt?.give("cpr"); sceneUi?.record("procedure", { id: "cpr", by: "fire" });
          sceneUi?.note("A fire crew member kneels at the chest and takes over compressions.");
          fireCprAt = clock.simTime;
        } else if (job === "head") {
          patientRt?.give("cspine"); if (patientRt) patientRt.state.done.cspine = 1;
          sceneUi?.record("procedure", { id: "cspine", by: "fire" });
          sceneUi?.note("A fire crew member kneels at the head and holds it steady.");
        } else if (job === "door" && walkUp) {
          const r = walkUp.setDoor("apt2a", true, null); apartment?.setDoor?.("apt2a", true);
          sceneUi?.note(r || !walkUp.doors().some((d) => d.id === "apt2a" && !d.open)
            ? "The fire crew forces the flat door open." : "The fire crew works on the flat door.");
        } else if (job === "lift") {
          sceneUi?.note("A fire crew member takes the far end of the cot.");
        } else if (job === "gear") {
          sceneUi?.note("A fire crew member brings the gear in from the engine.");
        }
      },
      onDone: (job) => {
        if (job === "head") sceneUi?.note("The fire crew member is still holding the head.");
      } });
  }
  function stepFireCrew() {
    if (!fireCrew) return;
    const here = backup.engine?.state.phase === "here";
    if (here && !fireJobTried && (patientRt?.state.onSceneAt != null || call?.state.arrivedAt != null)) {
      fireJobTried = true;
      const pt = scenePeople.patient?.root.getAbsolutePosition();
      const family = patientRt?.pres?.family;
      const arrest = patientRt?.pres?.signs?.breathing === "none" && !hasPulse(patientRt.vitals);
      const partnerThere = !!partner && mover?.mode !== "seat" && !partnerAway();
      const playerAlone = !partner?.compressing && (!partnerThere || !!sceneUi?.cpr?.on);
      const headHeld = !!headHolder?.holding() || !!patientRt?.state.done?.cspine;
      const cspineNeeded = !!trauma && !!pt && !headHeld && !!family;
      const doorBlocked = !!walkUp && !!apartment && call?.state.arrivedAt != null
        && walkUp.doors().some((d) => d.id === "apt2a" && !d.open) && !(callAccessPlan.flat && flatGate.isLocked());
      const patientNeedsLift = !!cot?.state.patient && cot.state.site === "ground" && !transport?.state.patientAboard;
      const job = chooseFireJob({ cardiacArrest: arrest, playerCompressing: !!sceneUi?.cpr?.on,
        partnerCompressing: !!partner?.compressing, playerAlone, cspineNeeded, headHeld, doorBlocked,
        patientNeedsLift, gearWaiting: true });
      if (job) fireCrew.start(job, { serviceTrust: callerPerson?.trust?.fire, familiar: !!callerPerson?.familiar, label: callerLabel });
    }
    if (fireCrew.phase === "working") {
      if (fireCrew.job === "compressions" && patientRt && clock.simTime - fireCprAt >= 4) {
        fireCprAt = clock.simTime; patientRt.give("cpr");
      }
      const at = fireJobPoint(fireCrew.job);
      backupViews.engine?.work?.(fireCrew.job, at);
      fireCrew.update(clock.simTime);
    } else if (fireCrew.phase === "done") {
      backupViews.engine?.work?.(fireCrew.job === "head" ? "head" : null, fireJobPoint("head"));
    }
  }
  menu.addProvider((ctx) => {
    if (BYSTANDER || !police || !ctx.self || call.state.phase === "available" || police.state.phase !== "none") return [];
    return [{ id: "police_ask", label: "Ask dispatch for police", run: () => { if (!fieldRadio?.send("police")) police.request(clock.simTime); } }];
  });
  // Privacy: ask the bystander or family to step away from the patient, so a private answer can be given.
  menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !staging.bystander || patientRt?.family?.state?.away) return [];
    const fam = patientRt?.family;
    if (!fam || fam.state?.toldToStandBack) return [];
    const who = staging.bystander.label;
    return [{ id: "bystander_step_away", label: `Ask the ${who} to step away`, run: () => {
      const ok = fam.standBack?.();
      say(ok ? `You ask the ${who} to step away.` : `The ${who} stays where they are.`);
      if (ok) sceneUi?.record("direct", { who: "bystander", what: "stand back" });
    } }];
  });

  // Gloves, and the switch on the wall of whichever room you are standing in. Both take a moment,
  // counted by call/scenePpe.js, so the ring reports what the hands are doing while it runs. The
  // switch is here and not on a mesh because there is no switch plate modelled to click: you feel
  // along the wall by the door, which is what the hunt's own seconds are.
  if (walkUp && toLocal) menu.addProvider((ctx) => {
    if (!ctx.self) return [];
    if (ppe.busy) return [{ id: "ppe_busy", label: () => ppe.busyLabel, disabled: () => true, reason: "Your hands are busy." }];
    const out = [{ id: "ppe_radio", label: "Radio your supervisor", run: () => { const r = ppe.radioSupervisor(); if (r.why) say(r.why); } }];
    if (!ctx.onFoot) return out;
    if (!ppe.gloved) out.push({ id: "ppe_don", label: "Pull on gloves and eye protection",
      run: () => { const r = ppe.donPpe(); if (r.why) say(r.why); } });
    const l = toLocal(foot.position.x, foot.position.z);
    const floor = switchFloorOfY(foot.position.y - foot.eyeM);
    const room = apartment ? apartment.nameOfPoint(l, floor) : null;
    const lamp = lampForRoom(room, floor);
    if (lamp && interiorLights?.ids().includes(lamp)) {
      const on = interiorLights.isOn(lamp);
      out.push({ id: "light_switch", label: () => `${on ? "Switch off" : "Switch on"} the light`,
        run: () => { ppe.findSwitch(room, () => interiorLights.set(lamp, !interiorLights.isOn(lamp))); } });
    }
    return out;
  });

  // The doors, from whichever one the player is standing at.
  if (doors) menu.addProvider((ctx) => {
    const door = (id, what, run) => ({ id, label: () => `${doors.isOpen(what[0]) ? "Close" : "Open"} ${what[1]}`, run });
    const driver = () => door("door_driver", [MY_DOOR, "your door"], () => doors.set(MY_DOOR, !doors.isOpen(MY_DOOR)));
    if (!ctx.onFoot) return ctx.self && doors.angle(MY_DOOR) > 0 ? [driver()] : [];
    if (ctx.self) return [];
    if (atDriverDoor()) return [driver()];
    if (atSideDoor()) return [door("door_side", ["side", "the side door"], () => doors.set("side", !doors.isOpen("side")))];
    return atRear(3) ? [door("door_rear", ["rearDriver", "the rear doors"], toggleRearDoors)] : [];
  });

  // The bags. There used to be one, holding everything; gear.js has described four all along, each
  // with its own contents and its own carry slot, and call/loadCarry.js decides what fits on one
  // person. The monitor is the fourth and is its own object (equipment/monitor.js), so it is not
  // built here, only counted against the same two hands.
  const KIT_KINDS = ["trauma", "airway", "drug"];
  const kits = model ? new Map(KIT_KINDS.map((k) => [k, createKitBag(scene, model.host, k, { physics })])) : new Map();
  // Extrication equipment (ems/extrication/kit.js): scoop, board, head blocks, straps, vacuum
  // mattress and KED. The views show the kit's state; the panel is opened from the self ring.
  const extrication = model ? createExtricationKit({
    record: (kind, extra) => sceneUi?.record(kind, extra),
    note: (t) => say(t),
    now: () => clock.simTime,
  }) : null;
  const extricationViews = model && extrication ? createExtricationViews(scene, model.host, { physics }) : new Map();
  const extricationPanel = extrication ? createExtricationPanel({ kit: extrication, signal: ac.signal }) : null;
  const syncExtrication = () => {
    if (!extrication) return;
    const at = scenePeople.patient ? scenePeople.patient.root.getAbsolutePosition() : null;
    for (const [id, view] of extricationViews) {
      const on = extrication.onPatient(id) && id !== "headBlocks" && id !== "straps";
      view.sync(extrication.state[id], on && at ? { x: at.x, y: at.y + 0.05, z: at.z, yaw: 0 } : null);
    }
  };
  // IV fluids (ems/fluids/kit.js): bag, tubing and pressure bag. The views show the kit's
  // state; the panel is opened from the self ring.
  const fluids = model ? createFluidKit({
    record: (kind, extra) => sceneUi?.record(kind, extra),
    note: (t) => say(t),
    now: () => clock.simTime,
  }) : null;
  const fluidViews = model && fluids ? createFluidViews(scene, model.host, { physics }) : new Map();
  const fluidPanel = fluids ? createFluidPanel({ kit: fluids, signal: ac.signal }) : null;
  const syncFluids = () => {
    if (!fluids) return;
    const at = scenePeople.patient ? scenePeople.patient.root.getAbsolutePosition() : null;
    for (const [, view] of fluidViews) view.sync(fluids.state, at ? { x: at.x, y: at.y + 0.05, z: at.z, yaw: 0 } : null);
  };
  // What people said (incident/testimony/): the caller's first account at dispatch, and a later
  // telling when they are there to ask again. Notes only: nothing here touches the patient.
  const testimony = model && sceneUi ? createTestimony({
    record: (kind, extra) => sceneUi.record(kind, extra),
    note: (t) => say(t),
    now: () => clock.simTime,
  }) : null;
  const callerStoryData = testimony ? callerStory({ label: staging.bystander?.label ?? "caller", role: "family", dispatch: sc.dispatch ?? [] }) : null;
  if (testimony && callerStoryData) testimony.addPerson(callerStoryData.person);
  const testimonyPanel = testimony ? createTestimonyPanel({
    testimony, signal: ac.signal,
    present: () => !!scenePeople.bystander && !callerAway() && foot.active && !!scene.activeCamera
      && Vector3.Distance(scene.activeCamera.globalPosition, scenePeople.bystander.root.getAbsolutePosition()) <= 4,
    step: () => transport?.state.phase ?? "scene",
  }) : null;
  let testimonyFirst = false;
  const syncTestimony = () => {
    if (!testimony || testimonyFirst || !callerStoryData || !call) return;
    if (call.state.phase === "available" || call.state.dispatchedAt == null) return;
    testimonyFirst = true;
    testimony.tell("caller", { at: call.state.dispatchedAt, step: "dispatch", details: callerStoryData.first });
  };
  // Scene risk (src/weather/): the live weather hazard, what it does to the ground and crews,
  // and the calls it brings. Read only: nothing here changes the weather or the patient.
  const riskPanel = sceneUi ? createRiskPanel({
    state: () => senses.hazardState(), nextKind: () => senses.nextWeatherKind(),
    elapsedS: () => (call?.state.arrivedAt != null ? Math.max(0, clock.simTime - call.state.arrivedAt) : 0),
    sheltered: () => !foot.active, signal: ac.signal,
  }) : null;
  let weatherLogged = false, weatherLast = null;
  const logWeather = () => {
    if (!riskPanel || !senses.hazardState) return;
    const st = senses.hazardState();
    if (weatherLogged && st.kind === weatherLast) return;
    weatherLogged = true; weatherLast = st.kind;
    const text = weatherReviewLine(st, call?.state.arrivedAt != null ? Math.max(0, clock.simTime - call.state.arrivedAt) : 0);
    callEvents.push({ t: clock.simTime, kind: "weather", text, weather: st.kind, risk: st.level });
    say(`Weather risk: ${text}`);
    riskPanel?.refresh?.();
  };
  logWeather();
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  /** Standing at an open module door: the side door, or the rear doors. Not through a wall. */
  const throughOpenDoor = () => !!doors && foot.active
    && ((doors.isOpen("side") && atSideDoor()) || (doors.isOpen("rearDriver") && atRear(2.2)));
  const bagInReach = (bag) => {
    if (!bag) return false;
    if (bag.where === "down") return flat(bag.position(), foot.position) < 2.2;
    // Stowed just inside the module: reached through an open curb-side or rear door.
    return bag.where === "stowed" && throughOpenDoor();
  };
  /** Sitting in the back with them: what is stowed there is at the attendant's elbow. */
  const inBackSeat = () => !foot.active && view === "back";
  /** What is in a bag can be used when it is in your hand, at the patient's side, or stowed beside the attendant's seat. */
  const bagUsable = (bag) => !!bag && (bag.where === "carried" || (bag.where === "stowed" && inBackSeat())
    || (bag.where === "down" && !!scenePeople.patient && flat(bag.position(), scenePeople.patient.root.getAbsolutePosition()) < 3));
  /** The bags on you right now, for the two hands and one back loadCarry.js counts. */
  const bagsOnMe = () => [...[...kits].filter(([, b]) => b.where === "carried").map(([k]) => k),
    ...(monitor && monitor.where === "carried" && !partnerHasMonitor ? ["monitor"] : [])];
  /** The bags whose contents are within reach: carried, or set down beside the patient. */
  const bagsHere = () => [...[...kits].filter(([, b]) => bagUsable(b)).map(([k]) => k),
    ...(monitor && (monitor.where === "carried" || (monitor.where === "stowed" && inBackSeat()) || monitorAtPatient()) ? ["monitor"] : [])];
  /** W274: an action that takes a thing out of a bag needs the pocket that thing sits in to be open. */
  function gatePocketActions(list) {
    return list.map((a) => {
      const block = pocketBlock(a.id);
      if (block) return { ...a, children: undefined, disabled: true, reason: block.reason };
      if (!a.children) return a;
      return { ...a, children: typeof a.children === "function" ? (...args) => gatePocketActions(a.children(...args)) : gatePocketActions(a.children) };
    });
  }
  function kitAction(key) {
    const bag = kits.get(key);
    if (!bag || !foot.active) return false;
    if (bag.where === "carried") {
      const f = foot.yaw, p = foot.position;
      const floor = world ? world.groundAt(p.x, p.z, p.y - foot.eyeM) ?? 0 : 0;
      const want = besideCot({ x: p.x + Math.sin(f) * 0.8, z: p.z + Math.cos(f) * 0.8 }, p);
      const at = clearSpot(scene, p, want.x, want.z, floor);
      bag.setDown(at.x, at.z, floor, f); // long side across the way you face
      handsOnBag(bag, false);
      say(`You set the ${bagName(key).toLowerCase()} down.`);
      return true;
    }
    if (!bagInReach(bag)) return false;
    if (!canCarry(bagsOnMe(), key)) { say("Your hands are full."); return false; }
    handsOnBag(bag, true);
    bag.carry(); say(`You pick up the ${bagName(key).toLowerCase()}.`);
    const student = studentNow();
    if (student.riding) { const patch = studentBagPatch(student); if (patch) shift?.set(patch); }
    return true;
  }
  /** Your hands on the bag's handle, called while the bag stands where the hands meet it. */
  const handsOnBag = (bag, lifting) => scenePeople.handsOn?.lift(bag.position().add(new Vector3(0, BAG_LOOK[bag.kind].body.height + 0.03, 0)), lifting);
  /** Every bag down at one spot, spread a bag's width apart. For the dev pages and the checks. */
  function bagsDown(x, z, y = 0) {
    let i = 0;
    for (const bag of kits.values()) { bag.setDown(x + (i % 2 ? 0.6 : 0), z + (i > 1 ? 0.6 : 0), y); i += 1; }
  }
  // J still works, on whatever single bag is nearest to hand: carried first, else in reach.
  on("keydown", (e) => { if (e.code !== "KeyJ" || e.repeat) return;
    const held = [...kits].find(([, b]) => b.where === "carried");
    const near = [...kits].find(([, b]) => bagInReach(b));
    const pick = held ?? near;
    if (pick) kitAction(pick[0]);
  });
  // The radio, on the way in. Only while the truck is rolling with the patient aboard, which is when
  // there is a hospital to call. The player opens it; nothing opens it for them.
  // With a cuff on, H is the bulb (call/sceneUi.js), and the radio is on your own ring.
  // Keying a radio takes a free hand. What the hands are on is filled in once all of it exists.
  let radioBusy = () => null;
  const handForRadio = () => {
    const what = radioBusy();
    if (what) say(`No free hand for the radio: you are ${what}.`);
    return !what;
  };
  const radioHospital = () => (transport?.state.phase === "transporting" && handForRadio() ? transportUi?.openRadio() : false);
  on("keydown", (e) => { if (e.code === "KeyH" && !e.repeat && !sceneUi?.hands.cuff) radioHospital(); });
  menu.addProvider((ctx) => (ctx.self && sceneUi?.hands.cuff && transport?.state.phase === "transporting"
    ? [{ id: "radio", label: "Radio the hospital", run: radioHospital }] : []));
  if (privacy?.available) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot) return [];
    if (privacy.up) return [{ id: "privacy_sheet_down", label: "Put the privacy sheet away",
      run: () => { privacy.putAway(); say("You fold the sheet and put it away."); } }];
    const pt = scenePeople.patient?.root.getAbsolutePosition();
    if (!pt || Math.hypot(foot.position.x - pt.x, foot.position.z - pt.z) > 4) return [];
    const miss = missingBagFor("sheet", bagsHere());
    return [{ id: "privacy_sheet_up", label: "Hold up the privacy sheet",
      ...(miss ? { disabled: true, reason: `That is in the ${bagName(miss).toLowerCase()}.` } : {}),
      run: () => { if (privacy.raise()) say("You hold the sheet up between the patient and the bystander."); } }];
  });
  if (kits.size) menu.addProvider((ctx) => {
    if (!ctx.onFoot) return [];
    const held = bagsOnMe();
    // Look inside a bag on a shift: its gear, and what is left of each counted supply (bagPanel.js).
    const open = (k) => (bagPanel ? [{ id: `kit_open_${k}`, label: `Open the ${bagName(k).toLowerCase()}`, run: () => bagPanel.show(k) }] : []);
    if (ctx.self) return [...kits].filter(([, b]) => b.where === "carried")
      .flatMap(([k]) => [...open(k), { id: `kit_down_${k}`, label: `Set the ${bagName(k).toLowerCase()} down`, run: () => kitAction(k) }]);
    return [...kits].filter(([, b]) => b.where !== "carried" && bagInReach(b)).flatMap(([k]) => [...open(k), {
      id: `kit_up_${k}`, label: `Pick up the ${bagName(k).toLowerCase()}`,
      ...(canCarry(held, k) ? {} : { disabled: true, reason: "Your hands are full." }),
      run: () => kitAction(k) }]);
  });

  // Your own badge, stethoscope and shears: leave them in the rig, put them down where you are,
  // or take them back where they were left. Items left on scene and abandoned become lost.
  menu.addProvider((ctx) => {
    if (!ctx.self) return [];
    const out = [], p = foot.position;
    const nearRig = !foot.active || flat(p, chassis.position) < 7;
    const onCall = (call?.state.phase ?? "onScene") !== "available";
    for (const id of PERSONAL_ITEMS) {
      const label = personal.label(id).toLowerCase(), loc = personal.location(id), item = personal.items().find((i) => i.id === id);
      if (loc === "on") {
        if (nearRig) out.push({ id: `personal_rig_${id}`, label: `Leave the ${label} in the rig`,
          run: () => { const r = personal.leave(id, "rig"); if (r.ok) say(r.text); } });
        if (ctx.onFoot && onCall) out.push({ id: `personal_down_${id}`, label: `Put the ${label} down here`,
          run: () => { const r = personal.leave(id, "scene", { x: p.x, y: p.y - foot.eyeM, z: p.z }); if (r.ok) say(r.text); } });
      } else if (loc === "rig") {
        if (nearRig) out.push({ id: `personal_take_${id}`, label: `Take the ${label} from the rig`,
          run: () => { const r = personal.pickup(id); if (r.ok) say(r.text); } });
      } else if (loc === "scene") {
        if (ctx.onFoot && item?.at && flat(item.at, p) < 2.2) out.push({ id: `personal_take_${id}`, label: `Pick up the ${label}`,
          run: () => { const r = personal.pickup(id); if (r.ok) say(r.text); } });
      }
    }
    return out;
  });

  // Extrication equipment: carry it from the self ring, apply and remove it from the patient ring,
  // or open the workstation panel for all of it.
  if (extrication) menu.addProvider((ctx) => {
    if (ctx.self) return [
      { id: "extrication_panel", label: "Extrication equipment", run: () => extricationPanel?.show() },
      ...extrication.carryActions().filter((a) => !a.disabled && a.id.startsWith("ext_down_"))
        .map((a) => ({ ...a, run: () => { const r = a.run(); syncExtrication(); return r; } })),
    ];
    return [];
  });
  // IV fluids: open the workstation panel from the self ring.
  if (kits.size && sceneUi) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot) return [];
    const here = bagsHere(), out = [];
    if (!PATROL && here.includes("drug")) out.push(...sceneUi.prepActions());
    const packs = [];
    if (here.includes("trauma")) packs.push("dressing", "tourniquet");
    if (here.includes("drug")) packs.push("tablets");
    if (here.includes("airway")) packs.push("oxygenMask");
    if (fluids || here.includes("airway")) packs.push("saline");
    if (packs.length) out.push(...gatePocketActions(sceneUi.packActions(packs)));
    return out;
  });
  // IV fluids: the saline bag outer wrap must be opened first (W277), then the panel opens from the self ring.
  if (fluids) menu.addProvider((ctx) => {
    if (!ctx.self) return [];
    const sealed = sceneUi && !sceneUi.packagingOpen("saline");
    return [{ id: "fluids_panel", label: "IV fluids",
      ...(sealed ? { disabled: true, reason: sceneUi.sealedWhy("saline") } : {}),
      run: () => fluidPanel?.show() },
      ...(sealed && sceneUi ? sceneUi.packActions(["saline"]) : [])];
  });
  // What people said: open the panel from the self ring.
  if (testimony) menu.addProvider((ctx) => {
    if (ctx.self) return [{ id: "testimony_panel", label: "What people said", run: () => testimonyPanel?.show() }];
    return [];
  });
  // Police actions (W191): approach, question, warn, cite, arrest, release on a police contact.
  const patrolActions = model && sceneUi ? createPatrolActions({
    rng: mulberry32(SEED + 240), record: (kind, extra) => sceneUi.record(kind, extra),
    note: (t) => say(t), now: () => clock.simTime,
  }) : null;
  const patrolActionsPanel = patrolActions ? createPatrolActionsPanel({
    actions: patrolActions, signal: ac.signal, mount: document.body,
  }) : null;
  // Police actions: open the panel from the self ring.
  if (patrolActions) menu.addProvider((ctx) => {
    if (ctx.self) return [{ id: "police_actions_panel", label: "Police actions", run: () => patrolActionsPanel?.show() }];
    return [];
  });
  // Protocol and drug cards, opened on purpose from your own ring. Never automatic.
  menu.addProvider((ctx) => (ctx.self
    ? [{ id: "reference_cards", label: "Protocol and drug cards", run: () => referencePanel.show() }] : []));
  // Scene risk: open the live weather hazard panel from the self ring.
  if (riskPanel) menu.addProvider((ctx) => {
    if (ctx.self) return [{ id: "weather_risk_panel", label: "Scene risk", run: () => riskPanel?.show() }];
    return [];
  });

  // The monitor/defibrillator: carried apart from the jump bag, set down at the patient's side,
  // and only what its own sensors pick up reaches its screen (equipment/monitor.js).
  const monitor = model ? createMonitor(scene, model.host, {
    physics, audio: { getCtx: () => audioOn(), gain: () => monitorGain(settings.get()) * (monitor?.distanceGain() ?? 1) } }) : null;
  const monitorTest = monitor ? createMonitorSelfTest({ rng: mulberry32(SEED + 812) }) : null;
  let monitorTestDone = false;
  if (monitor && monitorTest && home) {
    monitorTest.start(clock.simTime);
    say("The monitor runs its self-test at the rig.");
    callEvents.push({ t: clock.simTime, kind: "monitorSelfTest", event: "start" });
  }
  function finishMonitorTest(st) {
    if (monitorTestDone || !st || st.phase !== "done") return;
    monitorTestDone = true;
    if (st.skipped) say("You skip the monitor self-test.");
    else {
      say("The monitor self-test " + (st.passed ? "passed" : "failed") + ".");
      say(st.label || (st.passed ? "SELF-TEST PASS" : "SELF-TEST FAIL"));
    }
    callEvents.push({ t: clock.simTime, kind: "monitorSelfTest", event: "done", passed: st.passed, result: st.result, label: st.label, skipped: !!st.skipped });
  }
  function skipMonitorTest() {
    if (!monitorTest?.active) return false;
    monitorTest.skip(clock.simTime);
    finishMonitorTest(monitorTest.state);
    return true;
  }
  // Loose kit in the box and cab (W279): slides under hard braking and sharp turns, lifts and lands
  // when light. The rules are pure (call/looseKit.js); the existing kit and monitor roots are moved.
  const loose = model ? createLooseKit() : null;
  let cabBottle = null;
  if (loose && model) {
    const bottleMat = (hex) => { const m = new StandardMaterial("cab_bottle", scene); m.diffuseColor = Color3.FromHexString(hex); return m; };
    cabBottle = OUTDOOR_PROPS.waterBottle(scene, bottleMat, model.host);
    loose.syncRoot(cabBottle, "bottle");
  }
  const looseRoots = loose ? new Map([
    ...[...kits].map(([k, b]) => [k, b.root]),
    ...(monitor ? [["monitor", monitor.root]] : []),
    ...(cabBottle ? [["bottle", cabBottle]] : []),
  ]) : null;
  if (loose) menu.addProvider((ctx) => {
    if (!ctx.self || PATROL || (ctx.onFoot && !throughOpenDoor())) return [];
    return loose.items().filter((i) => i.present).map((i) => ({
      id: `loose_strap_${i.id}`, label: `${i.strapped ? "Unstrap" : "Strap down"} the ${i.name}`,
      run: () => {
        const was = i.strapped;
        if (!loose.toggleStrap(i.id)) return;
        say(was ? `You unstrap the ${i.name}.` : `You strap the ${i.name} down.`);
        if (was) partnerPeeve("looseKit");
      },
    }));
  });
  /** Move the loose props in the moving body's own frame (W279). */
  function stepLoose(dt) {
    if (!loose || !model) return;
    for (const [k, b] of kits) loose.setPresent(k, b.where === "stowed");
    if (monitor) loose.setPresent("monitor", monitor.where === "stowed");
    loose.setPresent("bottle", true);
    const inv = Matrix.Invert(model.host.computeWorldMatrix(true));
    const a = Vector3.TransformNormal(veh.state.accel, inv);
    const obstacles = [];
    const pt = scenePeople.patient;
    if (pt && (transport?.state.patientAboard || cot?.state.patient)) {
      const p = Vector3.TransformCoordinates(pt.root.getAbsolutePosition(), inv);
      obstacles.push({ id: "patient", x: p.x, z: p.z, r: 0.4 });
    }
    if (!foot.active && view !== "chase") {
      const p = view === "back" ? { x: -0.45, z: 0.4 } : { x: EYE[0] * SIDE, z: EYE[2] };
      obstacles.push({ id: "player", x: p.x, z: p.z, r: 0.3 });
    }
    const r = loose.step(dt, { ax: a.x, az: a.z, ay: a.y, obstacles });
    for (const hit of r.hits) {
      const text = looseHitText(hit);
      say(text);
      callEvents.push({ t: clock.simTime, kind: "looseHit", item: hit.item, who: hit.who, text });
    }
    for (const [id, root] of looseRoots) loose.syncRoot(root, id);
  }
  const floorUnder = (p) => (world ? world.groundAt(p.x, p.z, p.y - foot.eyeM) ?? 0 : 0);
  const monitorInReach = () => {
    if (!monitor) return false;
    if (monitor.where === "down") return flat(monitor.position(), foot.position) < 2.2;
    return monitor.where === "stowed" && throughOpenDoor();
  };
  /** The sensors reach the patient only from a monitor on the floor beside them. */
  const monitorAtPatient = () => !!monitor && monitor.where === "down" && !!scenePeople.patient
    && flat(monitor.position(), scenePeople.patient.root.getAbsolutePosition()) < 2.5;
  let partnerHasMonitor = false, cardiac = null, padsShown = null;
  function monitorAction() {
    if (!monitor || !foot.active) return false;
    if (monitor.where === "carried" && !partnerHasMonitor) {
      const f = foot.yaw, p = foot.position, floor = floorUnder(p);
      const want = besideCot({ x: p.x + Math.sin(f) * 0.7, z: p.z + Math.cos(f) * 0.7 }, p);
      const at = clearSpot(scene, p, want.x, want.z, floor);
      monitor.setDown(at.x, at.z, floor, p);
      scenePeople.handsOn?.lift(monitor.handlePoint(), false);
      say("You set the monitor down.");
      return true;
    }
    if (monitor.where === "carried" || !monitorInReach()) return false;
    const leads = pullLeads();
    ecg12?.clear();
    scenePeople.handsOn?.lift(monitor.handlePoint(), true);
    monitor.carry(); say(leads ? "You take the leads off and pick up the monitor." : "You pick up the monitor.");
    return true;
  }
  if (monitor) {
    monitor.setListener(() => (foot.active ? foot.position : cam.position));
    const joint = (name, up = 0) => () => { const j = scenePeople.patient?.joints[name]; if (!j) return null; const q = j.getAbsolutePosition().clone(); q.y += up; return q; };
    monitor.setTarget("ecg", joint("Spine", 0.12));
    monitor.setTarget("spo2", joint("LowerArm_R"));
    monitor.setTarget("nibp", joint("UpperArm_L"));
    monitor.setTarget("pads", joint("Spine", 0.1));
    monitor.setTarget("capno", joint("Head", 0.02));
  }
  const SENSOR = {
    ecg: { on: "Apply the ECG electrodes", off: "Take the ECG electrodes off", did: "You stick the electrodes on and snap the leads to them.", undid: "You peel the electrodes off." },
    spo2: { on: "Clip the monitor's SpO2 probe on", off: "Take the monitor's SpO2 probe off", did: "You clip the probe on a fingertip.", undid: "You take the probe off." },
    nibp: { on: "Wrap the monitor's BP cuff", off: "Take the monitor's BP cuff off", did: "You wrap the cuff on the upper arm and connect the hose.", undid: "You unwrap the cuff." },
  };
  /** Every sensor off the patient, as a pick-up does: a lead does not stretch to the truck. */
  function pullLeads() {
    let n = 0;
    for (const id of Object.keys(SENSOR)) {
      if (!monitor.logic.isAttached(id)) continue;
      monitor.logic.detach(id); n++;
      callEvents.push({ t: clock.simTime, kind: "detach", id: `monitor_${id}` });
    }
    n += cardiac?.unhook() ?? 0;
    if (n && patientRt) patientRt.state.devices.leads = 0;
    return n;
  }
  function sensorToggle(id, by = null) {
    if (!monitorAtPatient()) return false;
    const L = monitor.logic;
    if (L.isAttached(id)) { L.detach(id); say(SENSOR[id].undid); callEvents.push({ t: clock.simTime, kind: "detach", id: `monitor_${id}` }); }
    else { L.attach(id, clock.simTime); if (!by) say(SENSOR[id].did); callEvents.push({ t: clock.simTime, kind: "attach", id: `monitor_${id}`, ...(by && { by }) }); }
    if (id === "ecg" && patientRt) patientRt.state.devices.leads = L.isAttached("ecg") || L.isAttached("pads") ? 1 : 0;
    if (id === "ecg") ecg12?.leadsToggled(L.isAttached("ecg"));
    return true;
  }
  /** Why the partner cannot put the monitor's leads or pads, or the oxygen, on now, or null. */
  function sceneJobRefusal(id) {
    if (id === "o2") {
      if (!oxygen) return "The oxygen is not set up yet.";
      if (oxygen.active) return "You have the oxygen in your hands.";
      if (oxygen.onFace) return "The oxygen is already on.";
      if (sceneUi.bagging || patientRt.state.doses.some((d) => d.id === "bvm")) return "Somebody is already bagging.";
      return oxygen.cylinder.psi > oxygen.cylinder.residual && !oxygen.cylinder.changing ? null : "The oxygen cylinder needs changing.";
    }
    const sensor = { leads: "ecg", applyPads: "pads" }[id];
    if (!sensor) return null;
    if (!monitorAtPatient()) return "The monitor is not beside the patient.";
    if (monitor.logic.isAttached(sensor)) return sensor === "pads" ? "The pads are already on." : "The leads are already on.";
    return null;
  }
  /** The partner's finished job, through the same steps as the player's own: the screen comes on with the leads. */
  function partnerSceneJob(id) {
    if (id === "o2") return oxygen.place("nrb", 15);
    if (id === "applyPads") return cardiac?.padsOn("al", "partner");
    if (!monitor.logic.on) monitor.logic.power(true);
    return sensorToggle("ecg", "partner");
  }
  const monitorEntries = () => [...(["ecg", "spo2", "nibp"]).map((id) => ({ id: `mon_${id}`,
    label: () => (monitor.logic.isAttached(id) ? SENSOR[id].off : SENSOR[id].on),
    disabled: () => !monitorAtPatient(), reason: "The monitor is not beside the patient.", run: () => sensorToggle(id) })),
    ...(cardiac?.sensorEntries() ?? []), ...(ecg12?.patientEntries() ?? [])];
  if (monitor && patientRt) ecg12 = createTwelveLead({ scene, canvas, monitor, patientRt, patient: () => scenePeople.patient, scenario: sc, onSpent,
    events: callEvents, say, paper: printerPaper, now: () => clock.simTime, atPatient: monitorAtPatient, signal: ac.signal,
    hospital: () => transport?.hospital?.name ?? null,
    // The physician at base, over the same radio as the receiving nurse.
    speak: (line) => {
      senses.radio?.chirp();
      voice?.speaker.say(line, voiceFor(sc.key, "physician", "male"), { who: `${transport.hospital.name}, physician`, through: () => senses.radio?.transmission() ?? null });
    },
    blocked: () => !foot.active || fineWork() || menu.isOpen || pause.open || !!board?.open || !!talk?.open || !!transportUi?.screen });
  function monitorPress(what) {
    const L = monitor.logic, t = clock.simTime;
    if (what === "power") { L.power(!L.on); say(L.on ? "The monitor powers up." : "The monitor goes dark."); return true; }
    if (!L.on) { say("The screen is dark."); return false; }
    if (what === "silence") { L.silence(t, lastMonitorFrame?.alarms ?? []); return true; }
    if (what === "nibp") { const why = L.startNibp(t); if (why) say(why); return !why; }
    if (what === "cycle") { L.setCycle(L.state.nibp.every ? 0 : 5); return true; }
    return false;
  }
  let lastMonitorFrame = null;
  const monitorLog = monitor && patientRt ? createMonitorLog() : null;
  if (monitorTest) menu.addProvider((ctx) => {
    if (!monitorTest.active) return [];
    const atRig = ctx.self && !!home;
    const byMonitor = !ctx.self && monitor && monitor.where === "stowed" && ctx.mesh && isUnder(ctx.mesh, monitor.root);
    if (!atRig && !byMonitor) return [];
    return [{ id: "mon_selftest_skip", label: "Skip the monitor self-test", run: skipMonitorTest }];
  });
  if (monitor) menu.addProvider((ctx) => {
    if (!ctx.onFoot) return [];
    if (ctx.self) return monitor.where === "carried" && !partnerHasMonitor ? [{ id: "mon_down", label: "Set the monitor down", run: monitorAction }] : [];
    if (!ctx.mesh || !isUnder(ctx.mesh, monitor.root)) return [];
    if (monitor.where === "stowed") return monitorInReach() ? [{ id: "mon_up", label: "Take the monitor", run: monitorAction }] : [];
    if (monitor.where !== "down" || ctx.distance > 2.2) return [];
    const L = monitor.logic;
    const keys = [
      { id: "mon_up", label: "Pick up the monitor", run: monitorAction },
      { id: "mon_power", label: () => (L.on ? "Press the power key off" : "Press the power key"), run: () => monitorPress("power") },
      { id: "mon_silence", label: "Press the alarm silence key", disabled: () => !L.on, reason: "The screen is dark.", run: () => monitorPress("silence") },
      { id: "mon_nibp", label: "Press the NIBP start key", disabled: () => !L.on, reason: "The screen is dark.", run: () => monitorPress("nibp") },
      { id: "mon_cycle", label: () => (L.state.nibp.every ? "Turn the cuff interval off" : "Set the cuff interval to 5 minutes"),
        disabled: () => !L.on, reason: "The screen is dark.", run: () => monitorPress("cycle") },
      ...(cardiac?.keyEntries() ?? []),
      ...(ecg12?.entries() ?? []),
    ];
    return gateOwnHandsTree(shift ? gateByScope(keys, signedLevel(), activeScope()) : keys);
  });

  // Pushing the cot: it goes where you walk, ahead of your hands (equipment/cotPush.js).
  let holdingCot = false, lastFoot = null, solidNear = [], cotFloor = 0, cotTip = 0;
  // W323: the ground under the cot, read from the existing scene surface, floor, zone and curb data.
  function cotGroundTypeAt(x, z) {
    const l = callLocal ? callLocal(x, z) : null;
    let nearCurb = false;
    if (place?.id === "curbside" && l && callFrame) {
      const S = callFrame.X + (callFrame.curb ?? 0);
      nearCurb = Math.abs(l.x - S) < 0.75;
    }
    let doorway = false;
    if (callFrame && l && !place?.ground && house) {
      const doorW = callFrame.toW(callFrame.X, 0);
      doorway = Math.hypot(x - doorW.x, z - doorW.y) < 0.9;
    }
    const zone = world?.soundZoneAt?.(x, z) ?? null;
    const surface = place?.id === "beach" ? "sand" : null;
    const floorMat = house && !place ? "wood" : null;
    return groundType({ surface, floorMat, doorway, nearCurb, zone, placeId: place?.id ?? null });
  }
  // Out of the ambulance the cot's wheels stay on whatever is under them, and it falls off an edge.
  const cotWheels = physics.follower();
  function settleCot(dt) {
    if (!cot || cot.state.site !== "ground" || cotView.host.parent) return;
    const at = cotView.host.position, yaw = cotView.host.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw);
    const points = [[0.22, 0.8], [-0.22, 0.8], [0.22, -0.8], [-0.22, -0.8]].map(([x, z]) => [at.x + x * c + z * s, at.z - x * s + z * c]);
    at.y = cotWheels.step(at.y, points, dt, world ? (x, z, y) => world.groundAt(x, z, y) ?? world.pavementAt(x, z) : null);
    // The lifted cot leans visibly over the edge; a tipped cot leans further and settles back.
    if (cotTip > 0) cotTip = Math.max(0, cotTip - dt * 0.7);
    cotView.host.rotation.x = -(sceneCotGround?.tilt ?? 0) - cotTip;
  }
  const cotNear = (p, m) => !!cotView && flat(cotView.host.position, p) < m;
  const chassisYaw = () => { const f = Vector3.TransformNormal(new Vector3(0, 0, 1), chassis.getWorldMatrix()); return Math.atan2(f.x, f.z); };
  // The chassis box rides above knee height, so rays along the floor miss it: it is tested as a flat box.
  const truckBox = () => ({ x: chassis.position.x, z: chassis.position.z, yaw: chassisYaw(),
    halfLen: veh.params.halfExtents.z, halfWid: veh.params.halfExtents.x });
  /** What could be in the way within reach of `p`: kept for the rays this frame. */
  function lookAround(p) {
    cotFloor = p.y - foot.eyeM;
    solidNear = scene.meshes.filter((m) => {
      if (!m.checkCollisions || m === chassis || !m.isEnabled()) return false;
      const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
      return lo.x < p.x + 4 && hi.x > p.x - 4 && lo.z < p.z + 4 && hi.z > p.z - 4;
    });
  }
  /** Is there a wall or a piece of furniture between two points, at height h off the floor? */
  function solidBetween(a, b, h, among = solidNear) {
    const from = new Vector3(a.x, cotFloor + h, a.z), to = new Vector3(b.x - a.x, 0, b.z - a.z), len = to.length();
    const ray = new Ray(from, to.scaleInPlace(1 / len), len);
    return among.some((m) => ray.intersectsMesh(m, false).hit);
  }
  /** Anything solid in the cot's footprint: the street's and the rooms' colliders, and the ambulance. */
  function cotBlocked(pose) {
    if (overlapsBox(pose, truckBox())) return true;
    const clutterHit = sceneClutter?.blocks({ ...pose, halfLen: COT_LEN / 2, halfWid: COT_WID / 2 });
    if (clutterHit && Math.abs((clutterHit.y ?? 0) - cotFloor) < 1.2) { sceneClutter.touchBlocked(clutterHit.id); return true; }
    // Only what overlaps the footprint's box at those heights is worth casting against.
    const segs = footprintSegments(pose), xs = segs.map(([a]) => a.x), zs = segs.map(([a]) => a.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const hit = solidNear.filter((m) => {
      const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
      return lo.x <= x1 && hi.x >= x0 && lo.z <= z1 && hi.z >= z0 && lo.y <= cotFloor + 0.75 && hi.y >= cotFloor + 0.3;
    });
    return hit.length > 0 && segs.some(([a, b]) => [0.3, 0.75].some((h) => solidBetween(a, b, h, hit)));
  }
  const cotPush = cot ? createCotPush({ blocked: cotBlocked }) : null;
  function holdCot() {
    if (holdingCot) { releaseCot(); say("You let go of the cot and set the brake."); return true; }
    if (!cot || !foot.active || cot.state.site !== "ground" || !cotNear(foot.position, 2.2)) return false;
    const at = cotView.host.position;
    holdingCot = true; lastFoot = { x: foot.position.x, z: foot.position.z }; cot.setBrake(false);
    cotPush.grab({ x: at.x, z: at.z, yaw: cotView.host.rotation.y }, { x: foot.position.x, z: foot.position.z, yaw: foot.yaw });
    say("You take hold of the cot.");
    return true;
  }
  function releaseCot() { holdingCot = false; cot.setBrake(true); foot.setPace(null); liftCount.disarm("cot"); }

  // The partner on the other end. Their end is worked out from where the cot is each frame.
  let cotHelp = false, helpEnd = 1;
  const cotPose = () => { const c = cotView.host.getAbsolutePosition(); return { x: c.x, z: c.z, yaw: cotView.host.rotation.y }; };
  const onCot = () => cotHelp && mover.mode === "holding";
  /** Why the partner cannot take the other end now, or null. */
  function helpRefusal() {
    if (!cot || !mover) return "Nobody to take the other end.";
    if (cot.state.site !== "ground") return "The cot is still in the ambulance.";
    if (!foot.active || mover.mode === "seat") return `${partner.name} is still in the ambulance.`;
    if (partner.job) return `${partner.name} is busy: ${partner.job.task.name.toLowerCase()}.`;
    if (sceneUi?.hands.bagHelper) return `${partner.name} is squeezing the bag.`;
    const q = mover.position;
    if (!cotNear(q, 6) || !cotNear(foot.position, 6)) return `${partner.name} is too far from the cot.`;
    return null;
  }
  /** Ask them onto the other end, or off it. Returns their line, as a task order does. */
  function cotEnd(want = !cotHelp) {
    const name = partner?.name.toUpperCase();
    if (!want) {
      const had = cotHelp; cotHelp = false;
      return had ? { say: `${name}: "Letting go."`, kind: "obs" } : null;
    }
    if (cotHelp) return { say: `${name}: "I've got it."`, kind: "obs" };
    const why = helpRefusal();
    if (why) return { say: why, kind: "warn" };
    cotHelp = true;
    return { say: `${name}: "${liftCount.isArmed("cot", clock.simTime) ? "Got the other end." : "Waiting on your count."}"`, kind: "good" };
  }
  const helpEntry = () => (partner && !PATROL ? [{ id: "cot_partner", label: cotHelp ? `Have ${partner.name} let go` : `Have ${partner.name} take the other end`,
    ...(!cotHelp && helpRefusal() ? { disabled: true, reason: helpRefusal() } : {}), run: () => partnerSays(cotEnd()) }] : []);
  /** The partner's work while they are on the cot, or null once something has taken them off it. */
  function helpWork() {
    const fl = floorLiftWork();
    if (fl) return fl;
    if (!cotHelp) return null;
    // A job, the cab, the cot going into the mount, or the player leaving it behind all end it.
    if (partner.job || !foot.active || cot.state.site !== "ground" || (!holdingCot && !cotNear(foot.position, 5))) { cotHelp = false; return null; }
    // W315: the partner waits for the spoken count before taking the weight.
    if (!liftCount.isArmed("cot", clock.simTime)) return null;
    const pose = cotPose(), along = { x: Math.sin(pose.yaw), z: Math.cos(pose.yaw) };
    // The end away from the player. Kept while they stand level with its middle, so it does not flip.
    const side = (foot.position.x - pose.x) * along.x + (foot.position.z - pose.z) * along.z;
    if (Math.abs(side) > 0.4) helpEnd = side > 0 ? -1 : 1;
    const spots = helperSpots(pose, { x: pose.x - along.x * helpEnd, z: pose.z - along.z * helpEnd });
    lookAround(foot.position);
    const spot = spots.find((s) => !overlapsBox({ x: s.x, z: s.z, yaw: pose.yaw }, truckBox(), 0.2, 0.2) && !solidBetween(pose, s, 0.75)) ?? spots[0];
    const q = mover.position, to = roundCot(pose, q, spot), h = cotFloor + cot.height();
    const v = (s, y) => new Vector3(s.x, y, s.z);
    return { hold: true, at: v(to, cotFloor), face: v(pose, cotFloor), hands: spot.hands.map((s) => v(s, h)) };
  }
  on("keydown", (e) => { if (e.code === "KeyE" && !e.repeat) holdCot(); });
  // The cot and the kit on the floor cannot be walked through (player/keepOut.js). The cot in your
  // hands moves ahead of you, so it is left out; bags and the monitor can be stepped over.
  const keepOut = createKeepOut();
  const footprint = (key, node, width, depth, step) => {
    node.computeWorldMatrix(true);
    const x = Vector3.TransformNormal(new Vector3(1, 0, 0), node.getWorldMatrix()), at = node.getAbsolutePosition();
    return { key, x: at.x, y: at.y, z: at.z, yaw: Math.atan2(-x.z, x.x), halfLen: depth / 2, halfWid: width / 2, step };
  };
  function floorSolids() {
    const out = [];
    if (cot && !holdingCot && cot.state.site === "ground" && !cotView.host.parent) out.push(footprint("cot", cotView.host, COT_WID, COT_LEN, false));
    for (const [k, b] of kits) if (b.where === "down") out.push(footprint(k, b.root, BAG_LOOK[k].body.width, BAG_LOOK[k].body.depth, true));
    if (monitor?.where === "down") out.push(footprint("monitor", monitor.root, 0.35, 0.24, true)); // the case's foot ring (equipment/monitor.js)
    const feet = foot.position.y - foot.eyeM; // another storey's kit is not in the way
    return out.filter((b) => Math.abs(b.y - feet) < 0.8);
  }
  foot.setKeepOut((from, to, dt) => keepOut(from, to, floorSolids(), dt));
  /** Call after the player has moved: a wall in front of the cot stops both. */
  let cotWobbleAt = -Infinity;
  function pushCot(dt) {
    if (!holdingCot) return;
    // Getting into the cab lets go of it, and it is not left free to roll.
    if (!foot.active || cot.state.site !== "ground") { releaseCot(); return; }
    const p = foot.position, moved = Math.hypot(p.x - lastFoot.x, p.z - lastFoot.z) > 0.015;
    // W315: rolling without the count wobbles the load and stops it for a moment, then recovers.
    if (moved && !liftCount.isArmed("cot", clock.simTime)) {
      if (clock.simTime - cotWobbleAt > 1.5) { cotWobbleAt = clock.simTime; liftCount.wobble("cot", clock.simTime); }
      return;
    }
    // W322: a snagged line slows or stops the cot until it is freed.
    const lineFactor = lineGather ? lineGather.moveFactor() : 1;
    if (lineFactor <= 0) { foot.setPace(0); return; }
    const basePace = cotPace({ loaded: !!cot.state.patient, helper: onCot() || fireCrew?.job === "lift" });
    let groundFactor = 1;
    if (sceneCotGround && moved) {
      const gtype = cotGroundTypeAt(cotView.host.position.x, cotView.host.position.z);
      const cross = sceneCotGround.cross(gtype, { lifted: sceneCotGround.lifted, hard: onCot() || basePace.mps > 1.2, moving: true });
      if (cross.tipped) {
        cotTip = 0.65;
        sceneCotGround.setLifted(false);
        sceneUi?.cotTip?.();
        foot.setPace(0);
        releaseCot();
        return;
      }
      if (cross.blocked) { foot.setPace(0); return; }
      groundFactor = cross.factor ?? 1;
    }
    const pace = { ...basePace, mps: basePace.mps * lineFactor * groundFactor, turn: basePace.turn * lineFactor * Math.max(0.6, groundFactor) };
    foot.setPace(pace.mps);
    lookAround(p);
    const r = cotPush.step(dt, { x: p.x, z: p.z, yaw: foot.yaw }, lastFoot, pace);
    p.x = r.player.x; p.z = r.player.z;
    lastFoot = r.player;
    cotView.place(r.cot.x, r.cot.z, r.cot.yaw, cotView.host.position.y);
  }
  if (cot) menu.addProvider((ctx) => {
    if (!ctx.onFoot) return [];
    // With the cot in hand, setting it down is offered wherever the player looks, on both rings.
    if (holdingCot) return [{ id: "cot_hold", label: "Let go of the cot", run: holdCot }, ...helpEntry()];
    return !ctx.self && cot.state.site === "ground" && cotNear(foot.position, 2.2) ? [{ id: "cot_hold", label: "Take hold of the cot", run: holdCot }, ...helpEntry()] : [];
  });

  // Street doors of buildings.
  if (world) menu.addProvider((ctx) => {
    if (ctx.self || !ctx.onFoot) return [];
    const d = world.doors.nearest(foot.position.x, foot.position.z);
    if (!d) return [];
    if (callAccessPlan.entry && d.building === MAP.callAddress && !entryGate.isOpen()) return doorGateEntries(entryGate, "entry");
    if (world.doors.isWedged(d.name)) return [{ id: "door_street_free", label: "Pull the wedge free",
      run: () => { if (world.doors.free(d.name)) say("You pull the wedge free."); } }];
    const open = world.doors.isOpen(d.name);
    const miss = missingBagFor("wedge", bagsHere());
    return [
      { id: "door_street", label: open ? "Close the door" : "Open the door", run: () => toggleStreetDoor(d.name, d) },
      ...(open ? [{ id: "door_street_wedge", label: "Wedge the door open",
        ...(miss ? { disabled: true, reason: `That is in the ${bagName(miss).toLowerCase()}.` } : {}),
        run: () => { if (world.doors.wedge(d.name)) say("You drive the wedge under the door."); } }] : []),
    ];
  });

  // Inside the walk-up: the furniture and the flat's own doors. What a piece offers (open it, go
  // through it, take hold of it and push) and every refusal come from the search layer, so the ring
  // and the check are looking at the same rules. Nothing is highlighted: the player finds a thing by
  // looking at it and then pointing at it.
  if (apartment && walkUp) menu.addProvider((ctx) => {
    if (ctx.self || !ctx.onFoot || !ctx.mesh) return [];
    const what = walkUp.labelOf(ctx.mesh);
    if (!what) return [];
    const at = toLocal ? toLocal(foot.position.x, foot.position.z) : null;
    if (what.kind === "door") {
      if (what.id === "apt2a" && callAccessPlan.flat && !flatGate.isOpen()) return doorGateEntries(flatGate, "flat");
      if (what.locked) return [{ id: `apt_door_${what.id}`, label: "Try the handle", disabled: () => true, reason: "It is locked." }];
      if (walkUp.isWedged(what.id)) return [{ id: `apt_door_${what.id}_free`, label: "Pull the wedge free",
        run: () => { if (walkUp.freeWedge(what.id)) say("You pull the wedge free."); } }];
      const open = !!walkUp.doors().find((d) => d.id === what.id)?.open;
      const miss = missingBagFor("wedge", bagsHere());
      return [
        { id: `apt_door_${what.id}`, label: open ? "Close it" : "Open it",
          run: () => { const next = !open; if (!walkUp.setDoor(what.id, next, foot.position)) { inTheWay(); return; } apartment.setDoor?.(what.id, next); } },
        ...(open ? [{ id: `apt_door_${what.id}_wedge`, label: "Wedge the door open",
          ...(miss ? { disabled: true, reason: `That is in the ${bagName(miss).toLowerCase()}.` } : {}),
          run: () => { if (walkUp.wedge(what.id)) say("You drive the wedge under the door."); } }] : []),
      ];
    }
    // The basin and the kitchen tap run water. Washing takes both hands, and lasts as long as the
    // player stays at it.
    const q = apartment.piece(what.id);
    const atIt = () => {
      const l = foot.active && toLocal ? toLocal(foot.position.x, foot.position.z) : null, h = sceneUi?.hands;
      return !!l && Math.hypot(l.x - q.x, l.z - q.z) <= 1.5 && !fineWork()
        && !(h && (h.cuff || h.steth || h.squeezing || h.airway || h.rolling));
    };
    return [...apartment.entriesFor(what.id, at), ...(q && atIt() ? ppe.tapEntries(what.id, atIt) : [])];
  });
  // Getting the patient off that bathroom floor and onto somewhere there is room to work. The
  // places offered are scanned off the floor as it stands, so shoving the coffee table out of the
  // way changes what the ring says, and a route a body will not go down is refused with its reason.
  if (apartment && walkUp) menu.addProvider((ctx) => {
    // The work spots are the flat's, so there is nothing to offer from the front hall.
    if (ctx.self || !ctx.onFoot || cot?.state.patient || onBay || apartment.patient.floor !== walkUp.plan.unitFloor) return [];
    const p = scenePeople.patient;
    if (!p || !ctx.mesh || !isUnder(ctx.mesh, p.root) || ctx.distance > 2.2) return [];
    if (apartment.dragging) return [{ id: "apt_drag_busy", label: "Moving them", disabled: () => true, reason: "You are already moving them." }];
    // Someone sitting on a sofa or lying on a bed has to come off it before anything can be
    // dragged anywhere, and whether there is floor beside them to lay them on is the floor's
    // answer, not a given: the coffee table in front of the sofa is often in the way.
    if (!apartment.patient.onFloor) {
      return [{ id: "apt_lower", label: () => apartment.lowerLabel(),
        disabled: () => !!apartment.lowerOk().why,
        reason: () => apartment.lowerOk().why,
        run: () => { const r = apartment.lower(); if (r.why) say(r.why); } }];
    }
    const spots = apartment.workSpots();
    if (!spots.length) return [{ id: "apt_drag_none", label: "Move them somewhere you can work", disabled: () => true, reason: "There is nowhere in here with room." }];
    return [{ id: "apt_drag", label: "Move them somewhere you can work",
      children: () => spots.map((sp) => ({ id: `apt_drag_${sp.room}`, label: `Onto the ${sp.room} floor`,
        disabled: () => !!apartment.startDragOk(sp, walkUp.plan.unitFloor, sp.yaw).why,
        reason: () => apartment.startDragOk(sp, walkUp.plan.unitFloor, sp.yaw).why,
        run: () => { const r = apartment.startDrag(sp, walkUp.plan.unitFloor, sp.yaw); if (r.why) say(r.why); } })) }];
  });

  // The cot, worked on foot at the back of the ambulance or standing at the cot
  // itself. Each entry runs the same cotAction the keys run, so a refusal comes
  // back as the cot's own reason in the call log either way.
  if (cot) menu.addProvider((ctx) => {
    if (ctx.self || !ctx.onFoot) return [];
    if (!(atRear(3) || (underCot(ctx.mesh) && ctx.distance < 2.5))) return [];
    const st = cot.state;
    return gateForStudent([
      { id: "cot_move", label: () => (st.site === "mount" ? "Pull the cot out of the mount" : "Load the cot into the mount"),
        run: () => cotAction("KeyU") },
      { id: "cot_up", label: "Raise the cot", run: () => cotAction("BracketRight") },
      { id: "cot_down", label: "Lower the cot", run: () => cotAction("BracketLeft") },
      { id: "cot_rails", label: () => (st.railL === "up" ? "Drop the side rails" : "Put the side rails up"), run: () => cotAction("KeyR") },
      { id: "cot_straps", label: () => (st.strapped ? "Undo the straps" : "Do the straps up"),
        disabled: () => !st.patient, reason: "There is nobody on the cot to strap.", run: () => cotAction("KeyT") },
      { id: "cot_patient", label: "Move the patient onto the cot",
        disabled: () => !!st.patient || st.site === "mount",
        reason: () => (st.patient ? "Somebody is already on the cot." : "The cot is still in the ambulance."),
        run: () => cotAction("KeyG") },
      ...(callAccess.elevatorRule({ onCot: !!st.patient, backrestDeg: st.backrestDeg, floor: apartment?.patient.floor ?? 1 }).required ? [
        { id: "cot_elevator_sit", label: "Sit the patient up on the cot",
          disabled: () => !st.patient || st.backrestDeg >= SIT_UP_DEG,
          reason: () => (st.patient ? "The patient is already sitting up." : "There is nobody on the cot."),
          run: () => sitPatientUpForElevator() },
        { id: "cot_elevator_ride", label: "Take the cot through the small elevator",
          run: () => takeCotThroughSmallElevator() },
      ] : []),
    ]);
  });

  // The receiving bay's bed: raise, lower, rails and the slide across. call/bayMove.js holds the glue, edBay.js the rules.
  const bedMove = () => {
    if (bayMove || !transport?.bay || !bayScene || !cotView) return bayMove;
    const bedHost = bayScene.bedView.host;
    bayMove = createBayMove({
      transport, cot,
      cotPos: () => cotView.host.position, bedPos: () => bedHost.position,
      crew: () => crewAtBed({ partner: partner ?? null, crew: 2 }).length,
      say, now: () => clock.simTime, weightKg: () => patientRt?.state?.weight ?? 80,
      onBed: () => {
        // Across: the body shows again, lying on the bed's mattress, and stays there.
        onBay = true;
        const p = scenePeople.patient?.root;
        if (!p) return;
        p.parent = null;
        p.rotationQuaternion = null;
        p.position.set(bedHost.position.x, transport.bay.bed.height + 0.09, bedHost.position.z);
        p.rotation.set(Math.PI / 2, bedHost.rotation.y, 0);
      },
    });
    return bayMove;
  };
  menu.addProvider((ctx) => {
    if (ctx.self || !ctx.onFoot || !transport?.bay || !bayScene || onBay) return [];
    const b = bayScene.bedView.host.position, p = foot.position;
    if (!p || Math.hypot(p.x - b.x, p.z - b.z) > 3) return [];
    return bedMove()?.entries() ?? [];
  });

  // A hospital with a resuscitation room (world/edRoom.js): the bed and the team wait in it.
  const erRoom = () => {
    const r = transport && world?.rooms.get(MAP.hospitalId);
    return r?.local.ed ? r : null;
  };
  // W328: the EMS room across the corridor from it, with the desk to write the report at.
  const hospitalEms = () => {
    const r = world?.rooms.get(MAP.hospitalId);
    return r?.local.ems ? r : null;
  };

  // What an action needs is in one particular bag (call/loadCarry.js), read off that bag's own
  // contents in gear.js. Anything that needs no gear, or that the table has never heard of, goes
  // through: a new action must not be silently locked away in a bag nobody packed.
  /** Your badge, stethoscope and shears must be on you: listening needs the scope, cutting needs the shears. */
  function gatePersonal(list) {
    const wrap = (a) => {
      const why = personal.blockReason(a.id);
      const base = why ? { ...a, children: undefined, disabled: true, reason: why } : { ...a };
      if (!why && a.children) base.children = (...args) => {
        const kids = typeof a.children === "function" ? a.children(...args) : a.children;
        return (Array.isArray(kids) ? kids : []).map(wrap);
      };
      return base;
    };
    return list.map(wrap);
  }
  function patientOwn() {
    const here = bagsHere();
    const own = [
      ...gatePocketActions(sceneUi.actions().filter((a) => !PATROL || PATROL_KIT.has(a.id)).map((a) => {
        const miss = missingBagFor(a.id, here);
        return miss ? { ...a, children: undefined, disabled: true, reason: `That is in the ${bagName(miss).toLowerCase()}.` } : a;
      })),
      ...(!PATROL && trauma ? gatePocketActions(trauma.actions()) : []),
    ];
    // Your own gear first, then what is above the certification signed on with, or used up.
    // The trauma bag's own list is in here too, so its seal, collar and splint run out like the rest.
    const mine = gatePersonal(own);
    const gated = shift ? gateByStock(gateByScope(mine, signedLevel(), activeScope()), shift.get()) : mine;
    return guardPatientActions(gated);
  }
  function guardPatientActions(gated) {
    // A probationary crew member may not do a blocked task alone; with a witness it is allowed and signed off after.
    gated = gateProbationActions(gated, probation, { witness: probationWitness() });
    gated = gateOwnHandsTree(gated);
    const block = studentRefusal(studentNow());
    if (!block) return guardActions(gated, guardTreatmentRefusal);
    return gateStudentActions(guardActions(gated, guardTreatmentRefusal), block);
  }
  // The monitor's own sensors, once it is on the floor: each goes where it sticks on the body.
  const monitorSensors = () => {
    if (!monitor || monitor.where !== "down") return [];
    const list = shift ? gateByScope(monitorEntries(), signedLevel(), activeScope()) : monitorEntries();
    return gateForStudent(list);
  };
  const monitorGroup = () => (monitor && monitor.where === "down" ? [{ id: "monitor", label: "Monitor", children: monitorSensors }] : []);
  // Extrication devices on the patient, with plain labels and their live state.
  const extricationGroup = () => {
    if (!extrication || PATROL || !extrication.actions().length) return [];
    return gateForStudent([{
      id: "extrication", label: "Extrication devices",
      children: () => extrication.actions().map((a) => ({ ...a, run: () => { const r = a.run(); syncExtrication(); return r; } })),
    }]);
  };
  // A device on a patient blocks the moves that need the patient free (ems/extrication/kit.js).
  function gateExtrication(list) {
    if (!extrication || extrication.patientFree()) return list;
    const why = extrication.blockedMoves()[0]?.why ?? "";
    const blocked = new Set(["roll", "sit_forward", "lay_back", "logroll", "roll_back"]);
    const wrap = (a) => (blocked.has(a.id) ? { ...a, children: undefined, disabled: true, reason: why }
      : a.children ? { ...a, children: (...args) => {
        const kids = typeof a.children === "function" ? a.children(...args) : a.children;
        return kids.map(wrap);
      } } : a);
    return list.map(wrap);
  }
  // IV line actions on the patient, with plain labels and their live state.
  const fluidsGroup = () => {
    if (!fluids || PATROL || !fluids.actions().length) return [];
    return gateForStudent([{
      id: "fluids", label: "IV fluids",
      children: () => fluids.actions().map((a) => ({ ...a, run: () => { const r = a.run(); syncFluids(); return r; } })),
    }]);
  };
  // Where each body part is on screen, for the dot the ring puts on it. A joint and a point in
  // its own frame (x to the patient's left, z out of the front), meters. [A]
  const AREA_POINTS = {
    head: ["Head", [0, 0.15, 0.08]], airway: ["Head", [0, -0.03, 0.12]], neck: ["Neck", [0, 0.02, 0.07]],
    torso: ["Spine", [0, 0.24, 0.12]], abdo: ["Spine", [0, 0.01, 0.12]],
    armR: ["LowerArm_R"], armL: ["LowerArm_L"], legR: ["Shin_R"], legL: ["Shin_L"],
  };
  function areaOnScreen(area) {
    const [joint, offset] = AREA_POINTS[area];
    const node = scenePeople.patient?.joints[joint], eye = scene.activeCamera;
    if (!node || !eye) return null;
    node.computeWorldMatrix(true);
    const at = offset ? Vector3.TransformCoordinates(new Vector3(...offset), node.getWorldMatrix()) : node.getAbsolutePosition();
    const rect = canvas.getBoundingClientRect();
    const seen = Vector3.TransformCoordinates(at, eye.getViewMatrix());
    // Behind the player: far off the window on the side it is on, and the ring holds it at the edge.
    if (seen.z <= 0.05) return { x: seen.x < 0 ? -1e5 : 1e5, y: seen.y < 0 ? 1e5 : -1e5 };
    const on = Vector3.TransformCoordinates(seen, eye.getProjectionMatrix());
    return { x: rect.left + ((on.x + 1) / 2) * rect.width, y: rect.top + ((1 - on.y) / 2) * rect.height };
  }
  // W229: the position the patient takes and holds on their own, from existing state and case data.
  // W238: and the comfort needs their state and the protocol rule order give them.
  function comfortInput() {
    const pat = patientRt?.patient ?? {};
    const st = patientRt?.state ?? {};
    const exposed = !!(st.exposed && Object.keys(st.exposed).length > 0);
    return { painAt: sc.staging?.painAt ?? null, complaint: staging.complaint ?? "", title: sc.name ?? sc.S?.title ?? "",
      impression: sc.S?.impression ?? "", posture: scenePeople.body?.anim?.posture ?? null,
      conscious: patientRt?.vitals?._cons, wounds: pat.woundBleedByLocation ?? {},
      v: patientRt?.vitals ?? {}, signs: patientRt?.pres?.signs ?? {}, pat,
      exposed, protocolRules: protocolNow()?.rules ?? [], protocolCtx: { v: patientRt?.vitals ?? {}, s: st } };
  }
  function applyComfortPosition() {
    if (!patientComfort || patientComfort.applied || !patientRt?.pres) return false;
    const c = patientRt.vitals?._cons;
    if (c !== "awake" && c !== "confused") return false;
    const id = selfPosition(comfortInput());
    if (!id) return false;
    const pos = COMFORT_POSITIONS[id];
    patientComfort.apply(id, clock.simTime);
    comfortBasePosture = scenePeople.body?.anim?.posture ?? null;
    if (pos.pose) patientRt.pres.comfort = pos.pose;
    if (pos.posture) scenePeople.body?.anim?.setPosture?.(pos.posture);
    if (pos.position) patientRt.setPosition?.(pos.position, 1);
    sceneUi?.note(positionStart(id));
    const line = positionLine(id);
    if (line) sceneUi?.note(`PATIENT: "${line}"`);
    callEvents.push({ t: clock.simTime, kind: "patientPosition", id, phase: "start" });
    return true;
  }
  function askComfortFlat() {
    if (!patientComfort?.active) return null;
    const r = patientComfort.askFlat({ cooperation: sceneUi?.cooperationScore?.() ?? 0.5,
      relationship: patientRt.patientOpen ?? 0, reassured: patientRt.refusal?.track?.reassured ?? 0,
      pain: (patientRt.vitals?.pain ?? 0) > 2 }, clock.simTime);
    if (!r) return null;
    sceneUi?.note(r.action.replace(/^They /, `${Subj} `));
    if (r.line) sceneUi?.note(`PATIENT: "${r.line}"`);
    if (r.ok) {
      patientRt.pres.comfort = null;
      if (comfortBasePosture) scenePeople.body?.anim?.setPosture?.(comfortBasePosture);
      if (patientRt.position !== "supine") patientRt.setPosition?.("supine", 1);
      callEvents.push({ t: clock.simTime, kind: "patientPosition", id: r.id, phase: "complied" });
    } else {
      callEvents.push({ t: clock.simTime, kind: "patientPosition", id: r.id, phase: "refused" });
    }
    return r;
  }
  function workWithComfort() {
    if (!patientComfort?.active) return null;
    const r = patientComfort.workWith(clock.simTime);
    if (!r) return null;
    sceneUi?.note(r.action);
    if (r.line) sceneUi?.note(`PATIENT: "${r.line}"`);
    patientRt.refusal?.reassure?.(r.cooperation ?? 0.25);
    callEvents.push({ t: clock.simTime, kind: "reassure", who: "patient", what: "position", id: patientComfort.id });
    callEvents.push({ t: clock.simTime, kind: "patientPosition", id: patientComfort.id, phase: "workedWith" });
    return r;
  }
  // W235: physical patient behaviour driven by the patient's existing state. The action is shown
  // first, then the patient's short line. The player answers through the patient ring.
  function behaviorInput() {
    return {
      v: patientRt?.vitals ?? {}, signs: patientRt?.pres?.signs ?? {}, pat: patientRt?.patient ?? {},
      contacts: { maskOn: !!sceneUi?.bagging,
        monitorLead: !!(monitor?.logic?.isAttached("ecg") || monitor?.logic?.isAttached("spo2") || monitor?.logic?.isAttached("capno")) },
      onCot: !!cot?.state?.patient,
    };
  }
  function patientActionNote(ev) {
    const t = clock.simTime;
    if (ev.phase === "start") {
      behaviorPosture ??= scenePeople.body?.anim?.posture ?? null;
      sceneUi?.note(ACTION_TEXT[ev.action] ?? "The patient moves against your care.");
      if (ACTION_LINE[ev.action]) sceneUi?.note(`PATIENT: "${ACTION_LINE[ev.action]}"`);
      if (ev.action === "tryStand" || ev.action === "leaveCot") scenePeople.body?.anim?.setPosture?.("bedSit");
      callEvents.push({ t, kind: "patientAction", action: ev.action, phase: "start" });
      return;
    }
    callEvents.push({ t, kind: "patientAction", action: ev.action, phase: "complete" });
    if (ev.action === "pullMask") {
      sceneUi?.mask?.off("patient");
    } else if (ev.action === "pullLead") {
      const L = monitor?.logic, id = ["ecg", "spo2", "capno"].find((k) => L?.isAttached(k));
      if (L && id) {
        L.detach(id);
        if (id === "ecg") { if (patientRt) patientRt.state.devices.leads = 0; ecg12?.leadsToggled(false); }
        callEvents.push({ t, kind: "detach", id: `monitor_${id}`, by: "patient" });
        sceneUi?.note("The lead comes off in the patient's hand. The monitor loses that trace.");
      }
    } else if (ev.action === "tryStand" || ev.action === "leaveCot") {
      const pt = scenePeople.patient;
      if (pt && !apartment?.patient) {
        const yaw = foot.yaw ?? 0;
        pt.root.position.x += Math.sin(yaw) * 0.6;
        pt.root.position.z += Math.cos(yaw) * 0.6;
      }
      sceneUi?.note(ev.action === "leaveCot" ? "They get off the cot and start to move away." : "They make it to their feet and start to step away.");
    }
  }
  function respondPatient(kind) {
    const r = patientActions?.respond(kind, clock.simTime);
    if (!r) return null;
    sceneUi?.note(responseLine(kind));
    if (kind === "reassure") sceneUi?.note('YOU: "You are safe. Stay with me."');
    if (behaviorPosture && scenePeople.body?.anim) { scenePeople.body.anim.setPosture(behaviorPosture); behaviorPosture = null; }
    sceneUi?.record(kind === "reassure" ? "reassure" : "patientBehaviorResponse", { who: "patient", response: kind, action: r.action, prevented: r.prevented });
    callEvents.push({ t: clock.simTime, kind: "patientAction", action: r.action, phase: "prevented", response: kind });
    return r;
  }

  // W238: comfort needs from patient state and the existing protocol rule order. The action is
  // on the patient ring, with the patient's short line secondary in the call feed.
  function protocolNow() {
    try { return getProtocol(settings.get().protocol ?? "northwood"); } catch { return null; }
  }
  function comfortNote(ev) {
    const t = clock.simTime;
    if (ev.phase === "start") {
      sceneUi?.note(COMFORT_TEXT[ev.need] ?? "The patient asks for something.");
      sceneUi?.note(`PATIENT: "${COMFORT_LINE[ev.need] ?? "Please."}"`);
      callEvents.push({ t, kind: "patientComfort", need: ev.need, phase: "start" });
    } else if (ev.phase === "ignored") {
      sceneUi?.note("The patient is still waiting.");
      callEvents.push({ t, kind: "patientComfort", need: ev.need, phase: "ignored" });
    }
  }
  function handleComfort(need) {
    const r = patientComfort?.handle(need, clock.simTime);
    if (!r) return null;
    sceneUi?.note(COMFORT_HANDLED[need] ?? "You see to the patient.");
    sceneUi?.setComfortCooperation?.(patientComfort.cooperation);
    sceneUi?.record("patientComfort", { need, handled: true, cooperation: r.cooperation });
    callEvents.push({ t: clock.simTime, kind: "patientComfort", need, phase: "handled", cooperation: r.cooperation });
    return r;
  }
  function comfortRingActions() {
    if (!patientComfort) return [];
    return patientComfort.activeNeeds().map((need) => ({ id: `comfort_${need}`, label: COMFORT_ACTION[need] ?? "Comfort the patient",
      run: () => handleComfort(need) }));
  }

  // W194: usable field gear. Each item is picked up from the vehicle or the station locker, carried,
  // placed, used from its own action and returned to its own slot when the call ends.
  const gearMeshes = new Map();
  const gearColors = { cone: "#E8621A", flare: "#D42A1E", barricade: "#E8B21A", sign: "#F2F2E8", carComputer: "#27313A", radio: "#1E2428", sceneLight: "#F5E7A8", evidenceKit: "#5A3D22", firstAid: "#2E7A46", aed: "#E8B21A" };
  function clearGearMesh(id) {
    const m = gearMeshes.get(id);
    if (m) { m.dispose(); gearMeshes.delete(id); }
  }
  function drawGearMesh(id, at) {
    clearGearMesh(id);
    if (!at || !scene) return;
    const shape = id === "cone" ? MeshBuilder.CreateCylinder(`gear_shape_${id}`, { diameterTop: 0.06, diameterBottom: 0.34, height: 0.55, tessellation: 10 }, scene)
      : id === "flare" ? MeshBuilder.CreateCylinder(`gear_shape_${id}`, { diameter: 0.06, height: 0.28, tessellation: 8 }, scene)
        : MeshBuilder.CreateBox(`gear_shape_${id}`, { width: id === "barricade" ? 1.2 : id === "sign" ? 0.6 : 0.35,
          height: id === "barricade" ? 0.5 : id === "sign" ? 0.75 : 0.25, depth: 0.18 }, scene);
    const mat = new StandardMaterial(`gear_mat_${id}`, scene);
    mat.diffuseColor = Color3.FromHexString(gearColors[id] ?? "#7A8086");
    shape.material = mat;
    const h = id === "cone" ? 0.275 : id === "flare" ? 0.14 : id === "barricade" ? 0.25 : id === "sign" ? 0.375 : 0.125;
    shape.position.set(at.x, (at.y ?? 0) + h, at.z);
    shape.rotation.y = at.yaw ?? 0;
    gearMeshes.set(id, shape);
  }
  const gearSourceNow = () => {
    if (!foot.active) return "vehicle";
    if (home && Math.hypot(foot.position.x - home.rig.x, foot.position.z - home.rig.y) < 18) return "locker";
    if (flat(foot.position, chassis.position) < 7) return "vehicle";
    return null;
  };
  const gearCall = () => ({ address: MAP.callAddress, complaint: staging.complaint, phase: call?.state?.phase ?? "available", time: clock.simTime });
  function gearUnits() {
    const rows = [];
    try {
      const st = unitStatus?.status?.();
      if (st) rows.push({ unit: st.unit ?? "MEDIC 1", status: st.current ?? st.status ?? "available" });
    } catch { /* no unit status yet */ }
    if (police?.state?.phase && police.state.phase !== "none") rows.push({ unit: "PD 1", status: police.state.phase === "secure" ? "on scene" : police.state.phase });
    if (!rows.length) rows.push({ unit: call?.unit ?? "MEDIC 1", status: call?.state?.phase ?? "available" });
    return rows;
  }
  function gearRecord(id, action, extra = {}) {
    const text = extra.text ?? "";
    if (text) { say(text); sceneUi?.record("gear", { id, action, text }); }
    callEvents.push({ t: clock.simTime, kind: "gear", id, action, ...extra });
  }
  function placeGear(id, at) {
    const r = gearK.place(id, at);
    if (!r.ok) { say(r.reason); return r; }
    drawGearMesh(id, r.at);
    gearRecord(id, "place", { text: r.text, at: r.at });
    return r;
  }
  function markerUse(id, mode) {
    const r = gearK.use(id, { mode });
    if (!r.ok) { say(r.reason); return r; }
    gearRecord(id, r.action, { text: r.text });
    return r;
  }
  function sendGearRadio(kind, choice) {
    const r = gearK.use("radio", { kind, choice });
    if (!r.ok) { say(r.reason); return r; }
    gearRecord("radio", "radio", { text: r.text, kind, choice, sent: r.sent, outcome: r.outcome });
    radioHabits?.record({ source: "gear", kind, choice, text: r.sent, t: clock.simTime });
    return r;
  }
  function applyGearToPatient(id) {
    const r = gearK.use(id, { atPatient: true });
    if (!r.ok) { say(r.reason); return r; }
    gearRecord(id, "atPatient", { text: r.text });
    if (id === "firstAid") sceneUi?.faceEvent?.("relief");
    return r;
  }
  function gearActionsFor(id) {
    const def = GEAR_ITEMS.find((g) => g.id === id);
    if (!def) return [];
    if (def.kind === "computer") return [{ id: `gear_use_${id}`, label: "Open the car computer",
      run: () => { const r = gearK.use(id, { call: gearCall(), units: gearUnits() }); if (!r.ok) { say(r.reason); return; } gearRecord(id, "board", { text: r.text }); gearBoard.show(r.board); } }];
    if (def.kind === "radio") return [
      { id: `gear_radio_status_${id}`, label: "Radio a status", children: () => Object.entries(RADIO_STATUSES).map(([choice, e]) => ({ id: `gear_radio_status_${id}_${choice}`, label: e.label, run: () => sendGearRadio("status", choice) })) },
      { id: `gear_radio_report_${id}`, label: "Radio a report", children: () => Object.entries(RADIO_REPORTS).map(([choice, e]) => ({ id: `gear_radio_report_${id}_${choice}`, label: e.label, run: () => sendGearRadio("report", choice) })) },
    ];
    if (def.kind === "camera") return [{ id: `gear_cam_${id}`, label: gearK.get(id)?.on ? "Switch the camera off" : "Switch the camera on",
      run: () => { const r = gearK.use(id); if (!r.ok) { say(r.reason); return; } const text = r.text; say(text); sceneUi?.record("camera", { id, on: r.on, text }); callEvents.push({ t: clock.simTime, kind: "camera", id, on: r.on, text }); } }];
    if (def.kind === "marker") return [
      { id: `gear_lane_${id}`, label: `Use the ${def.name.toLowerCase()} to close the lane`, run: () => markerUse(id, "closeLane") },
      { id: `gear_mark_${id}`, label: `Use the ${def.name.toLowerCase()} to mark the scene`, run: () => markerUse(id, "markScene") },
    ];
    if (def.kind === "light") return [{ id: `gear_light_${id}`, label: gearK.get(id)?.on ? "Switch the scene light off" : "Switch the scene light on",
      run: () => { const r = gearK.use(id); if (!r.ok) { say(r.reason); return; } gearRecord(id, "light", { text: r.text, on: r.on }); } }];
    if (def.kind === "evidence") return [{ id: `gear_evidence_${id}`, label: "Collect the evidence",
      run: () => { const r = gearK.use(id); if (!r.ok) { say(r.reason); return; } gearRecord(id, "evidence", { text: r.text }); } }];
    if (def.kind === "medical") return [{ id: `gear_med_${id}`, label: id === "aed" ? "Bring the AED to the patient" : "Use the first aid kit on the patient", run: () => applyGearToPatient(id) }];
    return [];
  }
  function gearPatientEntries() {
    const pt = scenePeople.patient?.root.getAbsolutePosition();
    const out = [];
    for (const id of ["firstAid", "aed"]) {
      const it = gearK.get(id);
      if (!it || it.where === "stowed") continue;
      if (it.at && pt && Math.hypot(it.at.x - pt.x, it.at.z - pt.z) > 3) continue;
      out.push(...gearActionsFor(id));
    }
    return out;
  }
  let callWasLive = false, gearReturned = false;
  // W327: at call end, used linen is marked and the truck stock this call used is taken off.
  function settleRigSupply() {
    if (rigSupplySettled || !rigSupply) return;
    rigSupplySettled = true;
    if (patientRt?.state?.onSceneAt != null || transport?.state?.patientAboard) rigSupply.markUsed();
    rigSupply.spend(usesFromEvents(callEvents));
  }
  function returnGearAtCallEnd() {
    settleRigSupply();
    if (gearReturned) return;
    const out = gearK.returnAll();
    for (const id of [...gearMeshes.keys()]) clearGearMesh(id);
    if (!out.length) { gearReturned = true; return; }
    gearReturned = true;
    for (const r of out) callEvents.push({ t: clock.simTime, kind: "gear", id: r.id, action: "return", slot: r.slot, text: r.text });
    say("You put the gear back in its slots on the vehicle.");
  }
  menu.addProvider((ctx) => {
    const out = [];
    if (ctx.self) {
      const src = gearSourceNow();
      if (src) for (const g of GEAR_ITEMS) {
        if (gearK.get(g.id)?.where !== "stowed" || !g.sources.includes(src)) continue;
        out.push({ id: `gear_take_${g.id}`, label: `Take the ${g.name.toLowerCase()} from the ${src}`, run: () => {
          const r = gearK.pickup(g.id, src); if (!r.ok) { say(r.reason); return; }
          gearRecord(g.id, "pickup", { text: r.text, source: src });
        } });
      }
      for (const id of gearK.carried()) {
        const def = GEAR_ITEMS.find((g) => g.id === id);
        out.push(...gearActionsFor(id));
        if (def.placeable && ctx.onFoot) out.push({ id: `gear_place_${id}`, label: `Set the ${def.name.toLowerCase()} down here`, run: () => {
          const p = foot.position;
          placeGear(id, { x: p.x, y: p.y - foot.eyeM, z: p.z, yaw: foot.yaw ?? 0 });
        } });
        out.push({ id: `gear_stow_${id}`, label: `Put the ${def.name.toLowerCase()} back in the vehicle`, run: () => {
          const r = gearK.stow(id, "vehicle"); if (!r.ok) { say(r.reason); return; }
          clearGearMesh(id);
          say(r.text);
          callEvents.push({ t: clock.simTime, kind: "gear", id, action: "return", slot: r.slot, text: r.text });
        } });
      }
    }
    if (ctx.onFoot) for (const id of gearK.placed()) {
      const it = gearK.get(id), def = GEAR_ITEMS.find((g) => g.id === id);
      if (!it?.at || flat(it.at, foot.position) > 2.4) continue;
      out.push(...gearActionsFor(id), { id: `gear_recover_${id}`, label: `Pick up the ${def.name.toLowerCase()}`, run: () => {
        const r = gearK.recover(id); if (!r.ok) { say(r.reason); return; }
        clearGearMesh(id);
        gearRecord(id, "recover", { text: r.text });
      } });
    }
    return out;
  });

  // The patient. The actions are the scene UI's own, so what the player did and
  // measured still goes on the one record the handoff and the debrief read.
  if (sceneUi) menu.addProvider((ctx) => {
    const pt = scenePeople.patient;
    // On foot beside them, or from the attendant's seat once they are on the cot.
    const seated = !ctx.onFoot && ctx.view === "back" && !!cot?.state.patient && !onBay;
    if (ctx.self || !(ctx.onFoot || seated) || !pt || !ctx.mesh || !isUnder(ctx.mesh, pt.root)) return [];
    const talk = talkEntries({ id: "patient", name: "the patient" }, ctx.distance);
    // The attendant leans over the cot, so the whole of them is in reach from that seat.
    if (ctx.distance > sceneUi.reach && !seated) return [{ id: "reach", label: `${Subj} ${be} out of reach`, disabled: true, reason: `Step up to ${pr.obj} first.` }, ...talk];
    const own = [...gateExtrication(patientOwn()), ...monitorSensors(), ...extricationGroup(), ...fluidsGroup()];
    // The form is only there while they are actually refusing, and nobody has driven off.
    // The death record needs a pulse check that found none.
    const open = transportUi && !transportUi.disposition && (transport.state.phase === "scene" || transport.state.phase === "loading");
    const paper = [
      ...(open && patientRt.refusal?.refusing ? [{ id: "refusalForm", label: "Refusal of care form", run: () => transportUi.openRefusal() }] : []),
      ...(open && deathIndicated(callEvents, patientRt.vitals._cons) ? [{ id: "deathForm", label: "Record the death", run: () => transportUi.openDeath() }] : []),
    ];
    const hand = firstResponder?.handoverReady ? firstResponder.peek() : null;
    const handover = hand ? [{ id: "first_responder_handover", label: `Take the handover from the ${hand.who}`,
      run: () => { const h = firstResponder.take(clock.simTime); if (!h) return; sceneUi?.note(h.line); } }] : [];
    // Dots on the body first; talk, the paperwork and your partner go in the row under them.
    const behavior = patientActions && patientActions.canRespond(behaviorInput(), clock.simTime) ? [
      { id: "patient_steady", label: "Steady the patient", run: () => respondPatient("steady") },
      { id: "patient_reassure", label: "Reassure the patient", run: () => respondPatient("reassure") },
      { id: "patient_restrain", label: "Restrain the patient", run: () => respondPatient("restrain") },
    ] : [];
    // W229: work around the patient's own position, or ask them to lie flat. W232: reassure a fear
    // of the needle or mask once the patient has pulled away or refused. W238: cover, blanket and
    // water comfort needs, and the gear that can help the patient.
    const position = patientComfort?.active ? [
      { id: "patient_work_position", label: "Work around their position", run: () => workWithComfort() },
      ...(patientComfort.refusesFlat || LYING_POSES.has(comfortBasePosture ?? "")
        ? [{ id: "patient_lie_flat", label: `Ask ${pr.obj} to lie flat`, run: () => askComfortFlat() }] : []),
    ] : [];
    const fears = (sceneUi?.fearPending?.() ?? []).map((f) => ({
      id: `fear_${f.kind}`, label: f.kind === "needle" ? "Reassure them about the needle" : "Explain the mask",
      run: () => sceneUi.reassureFear(f.kind),
    }));
    const comfort = comfortRingActions();
    const gearCare = gearPatientEntries();
    return [...medical.group(own, areaOnScreen), ...behavior, ...position, ...fears, ...comfort, ...gearCare, ...talk, ...handover, ...paper, ...(partner && !PATROL && !coop && !(seated && partnerDriver) ? [{ id: "partner", label: "Ask your partner",
      children: studentLocked() ? () => [{ id: "partner_clear", label: "Ask your partner to clear you for patient contact", run: clearStudent }] : partnerEntries }] : [])];
  });
  const bystanding = BYSTANDER && sceneUi && scenePeople.patient ? createBystander({
    patient: scenePeople.patient, shade: scenePeople.shade, you: () => foot.position, pronouns: pr, note: (text) => sceneUi.note(text), moved: () => patientRt.moveToShade(),
  }) : null;
  if (bystanding) menu.addProvider((ctx) => bystanding.entries(ctx.self, !!ctx.mesh && isUnder(ctx.mesh, scenePeople.patient.root) && ctx.distance <= sceneUi.reach));
  // The two real PATROL volunteers who walk up and kneel on the heat stroke collapse.
  const patrolOfficers = [];
  let dragHolding = false;
  if (BYSTANDER && scenePeople.patient) {
    const pp = scenePeople.patient.root.getAbsolutePosition();
    const from = scenePeople.shade ? { x: pp.x - scenePeople.shade.x, z: pp.z - scenePeople.shade.z } : { x: 1, z: 0 };
    const plans = patrolPlan({ patient: { x: pp.x, z: pp.z }, from });
    const patrolRng = mulberry32(SEED + 707);
    const groundY = scenePeople.floorY ?? pp.y;
    for (const plan of plans) {
      const person = await spawnPerson(scene, { ...randomLook(patrolRng), build: plan.index ? "b" : "a", hairStyle: plan.index ? "Hair_Pony" : "Hair_Short",
        top: "#2E6B63", bottom: "#26343E", shoes: "#1C1C20" }, { name: `patrol${plan.index}` });
      person.root.rotationQuaternion = null;
      person.root.position.set(plan.start.x, groundY, plan.start.z);
      person.root.rotation.y = plan.yaw;
      person.root.setEnabled(false);
      patrolOfficers.push({ person, plan });
    }
    scenePeople.patrol = patrolOfficers;
  }
  function updatePatrolOfficers(dt) {
    if (!patrolOfficers.length) return;
    const calledAt = bystanding?.calledAt ?? null;
    for (const { person, plan } of patrolOfficers) {
      const state = patrolOfficerState(clock.simTime, calledAt, { eta: PATROL_ETA_S, approachS: plan.approachS });
      if (!state.visible) { person.root.setEnabled(false); continue; }
      const place = patrolPlace(plan, state);
      person.root.setEnabled(true);
      person.root.position.x = place.x; person.root.position.z = place.z;
      person.root.position.y = scenePeople.groundAt?.(place.x, place.z, person.root.position.y) ?? person.root.position.y;
      person.root.rotation.y = place.yaw;
      person.drive(patrolOfficerPose(clock.simTime, state, plan), 1 - Math.exp(-(state.phase === "walking" ? 18 : 10) * dt));
    }
  }
  // Talking: a typed line to the patient or to whoever is with them, from across the room at most.
  const HEARING_M = 4; // [G] an ordinary indoor conversation
  // How a line to the patient or family is said (W072), shared by the talk box and the microphone.
  let micTone = "calm", talk = null;
  const setMicTone = (id) => { micTone = id === "shout" ? "shout" : "calm"; talk?.setTone?.(micTone); };
  talk = sceneUi ? createTalkBox({ canvas, tone: micTone, onTone: setMicTone,
    onSay: (text, to, tone) => {
      setMicTone(tone);
      return to.id === "partner" ? tellPartner(text) : sceneUi.ask(text, { toBystander: to.id === "bystander", tone });
    } }) : null;
  const talkEntries = (to, distance) => {
    const away = to.id === "bystander" && callerAway();
    const hasOther = to.id === "bystander" ? patientRt?.vitals?._cons === "awake" : !!staging.bystander && !callerAway();
    return [{ id: `talk_${to.id}`, label: `Talk to ${to.name}`,
      ...(away ? { disabled: true, reason: callerLeave.ringLabel() }
        : distance > HEARING_M ? { disabled: true, reason: "Too far to talk." } : {}), run: () => talk.show(to) },
      ...(sceneUi && !away && distance <= HEARING_M ? sceneUi.communicationActions(to.id, { hasOther }) : [])];
  };
  const bystander = staging.bystander ? { id: "bystander", name: `the ${staging.bystander.label}` } : null;
  // W301: jobs the player can give the bystander. They walk to the place, do the job, and say what
  // they are doing; a job they cannot do gets a short refusal, and clearing the call or taking the
  // item back ends it.
  // the community's standing makes a bystander quicker to help or slower to move.
  const repSpeed = Math.max(0, Math.min(1, 0.5 + 0.5 * repStart.bystanderSpeed));
  const bystanderJobs = createBystanderJobs({
    spareHands: () => !["compress", "holdPressure"].includes(patientRt?.pres?.family?.action?.kind),
    atDoor: () => call?.state.phase !== "available",
    itemAvailable: () => true, medsAvailable: () => true, now: () => clock.simTime,
    // Trust in EMS, the community standing and the person's own obedience set whether they will help, and how soon.
    willing: () => repSpeed >= 0.65 || !callerPerson || callerPerson.familiar || (callerPerson.trust?.ems ?? 0.5) >= 0.22,
    obeyDelay: () => Math.max(0, (!callerPerson ? 0 : (callerPerson.familiar ? callerPerson.obeyDelay : 0)
      + Math.max(0, (0.6 - (callerPerson.obey ?? 0.6)) * 3 + (0.5 - (callerPerson.trust?.ems ?? 0.5)) * 2))
      + (0.5 - repSpeed) * 3),
    rng: bystanderMistakeRng,
    mistake: (jobId, st) => rollMistake({ role: "bystander", panic: patientRt?.family?.panic ?? 0,
      mood: moodOf(partnerMood), near: st.near ?? true, hearing: 1, running: false, languageMismatch: 0 }, bystanderMistakeRng),
  });
  let lastJobPhase = null;
  const bystanderLabel = staging.bystander?.label ?? "caller";
  // W310: the caller may have to leave the patient for a short time, from the call's own staging.
  const leavePlan = callerLeavePlan(staging);
  const callerLeave = leavePlan ? createCallerLeave(leavePlan, { now: () => clock.simTime }) : null;
  const callerAway = () => !!callerLeave?.away;
  let callerHome = null, callerTarget = null;
  const callerExitPoint = () => {
    const by = scenePeople.bystander?.root.position, pt = scenePeople.patient?.root.getAbsolutePosition();
    if (!by || !pt) return null;
    const dx = by.x - pt.x, dz = by.z - pt.z, d = Math.hypot(dx, dz) || 1;
    const reach = Math.max(6, d + 1);
    return new Vector3(pt.x + (dx / d) * reach, by.y, pt.z + (dz / d) * reach);
  };
  // ---- the stair chair on the top landing: seat, straps, tracks and the carry down a flight ----
  if (stairChair && stairChairCall) menu.addProvider((ctx) => {
    if (ctx.self || !ctx.onFoot || !scenePeople.patient) return [];
    if (!ctx.mesh || !isUnder(ctx.mesh, scenePeople.patient.root)) return [];
    if ((apartment?.patient.floor ?? 1) > 0 && chairFloor > 0) {
      const s = stairChair.state, moving = stairChairCall.phase === "descending";
      const near = ctx.distance > (sceneUi?.reach ?? 1.8) ? { disabled: true, reason: "Step up to them first." } : {};
      if (!s.patient) return gateForStudent([{ id: "stair_seat", label: "Seat the patient in the stair chair", ...near,
        disabled: !s.open, reason: "The chair is folded.", run: () => seatInStairChair() }]);
      const out = [];
      const act = (part, value, onLabel, offLabel) => ({ id: `stair_${part}`, label: s[part] === value ? offLabel : onLabel,
        disabled: moving, reason: "Not while it is moving.",
        run: () => { const before = s[part]; const r = stairChair.set(part, before === value ? (part === "footrest" ? "up" : part === "topHandle" ? "stowed" : part === "liftBar" ? "in" : "stowed") : value); if (r.why) say(r.why); } });
      out.push({ id: "stair_chest", label: s.straps.chest ? "Unbuckle the chest straps" : "Do the chest straps",
        disabled: moving, reason: "Not while it is moving.",
        run: () => { const r = stairChairCall.strap("chest", !s.straps.chest); if (r.why) say(r.why); else { say(s.straps.chest ? "You buckle the chest straps." : "You undo the chest straps."); callEvents.push({ t: clock.simTime, kind: "stairChair", id: "straps", chest: s.straps.chest, legs: s.straps.legs }); } } });
      out.push({ id: "stair_legs", label: s.straps.legs ? "Unbuckle the leg straps" : "Do the leg straps",
        disabled: moving, reason: "Not while it is moving.",
        run: () => { const r = stairChairCall.strap("legs", !s.straps.legs); if (r.why) say(r.why); else { say(s.straps.legs ? "You buckle the leg straps." : "You undo the leg straps."); callEvents.push({ t: clock.simTime, kind: "stairChair", id: "straps", chest: s.straps.chest, legs: s.straps.legs }); } } });
      if (s.footrest !== "down") out.push(act("footrest", "down", "Put the footrest down", "Stow the footrest"));
      if (s.topHandle !== "extended") out.push(act("topHandle", "extended", "Extend the top handle", "Stow the top handle"));
      if (s.tracks !== "deployed") out.push(act("tracks", "deployed", "Swing the tracks out", "Fold the tracks back"));
      const clutterBlock = stairClutterItem();
      if (moving) out.push({ id: "stair_carry", label: "Carrying down the flight", disabled: true, reason: "The chair is moving." });
      else if (stairChairCall.phase === "landed") out.push({ id: "stair_carry", label: "Carry it down the next flight",
        disabled: stairChairCall.state.leg >= 1 || !!clutterBlock,
        reason: clutterBlock ? "Clear the boxes at the head of the stair first." : "The chair is down on the street floor.",
        run: () => { const r = stairChairCall.nextLeg(); if (!r.ok) { say(r.why); return; } beginChairCarry(); } });
      else out.push({ id: "stair_carry", label: "Carry the patient down the flight",
        disabled: !(s.straps.chest && s.straps.legs && s.topHandle === "extended" && s.tracks === "deployed") || !!clutterBlock,
        reason: clutterBlock ? "Clear the boxes at the head of the stair first." : "Do the straps, extend the top handle and swing the tracks out first.",
        run: () => beginChairCarry() });
      return gateForStudent(out);
    }
    return [];
  });

  // ---- the pileup's other two patients as full patients, and the second ambulance that takes them ----
  // Their own readings, notes, treatment (by switching the engine's active patient) and moves onto a
  // backboard, cot and the second unit; the unit is drawn at the curb with policeView.js.
  let pileup = null, pileupView = null, pileupSpot = null;
  const pileupCas = [];
  const pileupSupports = new Map();
  const pileupViews = [];
  const pileupSpots = [];
  if (scenePeople.casualties && patientRt && sc.S.patients) {
    const roster = patientRt.state._roster ?? [];
    const want = PILEUP_IDS.filter((id) => sc.S.patients.some((p) => p.id === id));
    for (const c of scenePeople.casualties.list) if (want.includes(c.id)) pileupCas.push(c);
    if (want.length >= 2 && pileupCas.length === want.length) {
      pileupSpot = curbSpot(RESPONDERS.ambulance.size.len);
      pileupSpots.push(pileupSpot, curbSpot(RESPONDERS.ambulance.size.len));
      pileup = createPileupPatients({
        ids: want, order: want, unitCount: 2, names: Object.fromEntries(pileupCas.map((c) => [c.id, c.name])),
        now: () => clock.simTime,
        activate: (id) => setActivePatient(patientRt.state, id),
        readingOf: (id) => roster.find((e) => e.id === id)?.patient?.vitals() ?? null,
        record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }),
        note: say,
      });
    }
  }
  function ensurePileupView(i) {
    if (pileupViews[i]) return;
    const spot = pileupSpots[i] || pileupSpot;
    createPoliceView(scene, { kind: "ambulance", spot, routes: [], rng: mulberry32(SEED + 211 + i),
      blocked: (x, z) => foot.active && Math.hypot(foot.position.x - x, foot.position.z - z) < RESPONDERS.ambulance.size.len / 2 + 0.5,
    }).then((v) => { if (!ac.signal.aborted) { pileupViews[i] = v; if (i === 0) pileupView = v; } }, (e) => console.warn("second ambulance view", e));
  }
  function pileupBase(x, z) { return world?.pavementAt?.(x, z) ?? 0; }
  function placePileupCasualty(cas, kind) {
    const sp = pileupSpot ?? { x: 0, z: 0, yaw: 0 };
    const side = cas.id === "yellow" ? 0 : 1;
    const rx = sp.x + Math.cos(sp.yaw) * (1.7 + side * 0.9) - Math.sin(sp.yaw) * (side * 2.1);
    const rz = sp.z - Math.sin(sp.yaw) * (1.7 + side * 0.9) - Math.cos(sp.yaw) * (side * 2.1);
    const base = pileupBase(rx, rz), board = kind === "board";
    let mesh = pileupSupports.get(cas.id);
    if (!mesh) {
      mesh = MeshBuilder.CreateBox(`pileup_${cas.id}_${kind}`, { width: board ? 0.48 : 0.58, height: board ? 0.05 : 0.5, depth: board ? 1.85 : 1.9 }, scene);
      const mat = new StandardMaterial(`pileup_${cas.id}_${kind}_mat`, scene);
      mat.diffuseColor = Color3.FromHexString(board ? "#C9A44C" : "#2A3B52");
      mesh.material = mat; mesh.isPickable = false;
      pileupSupports.set(cas.id, mesh);
    }
    mesh.setEnabled(true);
    mesh.position.set(rx, base + (board ? 0.03 : 0.25), rz);
    mesh.rotation.y = sp.yaw;
    cas.detached = true; cas.lying = true;
    const root = cas.root;
    root.parent = null;
    root.position.set(rx - Math.sin(sp.yaw) * 0.05, base + (board ? 0.06 + BODY_HALF : 0.5 + BODY_HALF), rz - Math.cos(sp.yaw) * 0.05);
    const lq = lyingQuat(sp.yaw, 0);
    root.rotationQuaternion = new Quaternion(lq[0], lq[1], lq[2], lq[3]);
    cas.person.setPose("stand");
  }
  function stepPileup(dt) {
    if (!pileup) return;
    pileup.update(clock.simTime);
    pileup.units.forEach((u, i) => { if (u.phase !== "none") ensurePileupView(i); });
    for (const v of pileupViews) v?.update(dt);
  }
  if (sceneUi) menu.addProvider((ctx) => {
    if (!pileup || !ctx.onFoot || !pileup.nextUnit()) return [];
    const u = pileup.nextUnit();
    return [{ id: "mci_request_transport", label: `Request transport unit ${u.number}`,
      run: () => { const ok = pileup.requestUnit(clock.simTime); say(ok ? `You request transport unit ${u.number}.` : "Every transport unit is already on the way."); } }];
  });
  if (sceneUi) menu.addProvider((ctx) => {
    const who = !ctx.self && ctx.onFoot && ctx.mesh ? scenePeople.casualties?.of(ctx.mesh) : null;
    if (!who) return [];
    const Who = who.name[0].toUpperCase() + who.name.slice(1);
    const care = pileup?.has(who.id) ? pileup.get(who.id) : null;
    const ask = (id, probe) => {
      const heard = sc.S.probes?.[probe]?.({ ...patientRt.state, activePatientId: who.id });
      if (!heard?.say) return;
      say(`${Who}: ${heard.say}`);
      callEvents.push({ t: clock.simTime, kind: "casualty", id, who: who.name, text: heard.say });
      if (care) pileup.note(who.id, heard.say);
    };
    const near = (distance, reason) => (ctx.distance > distance ? { disabled: true, reason } : {});
    const out = [
      { id: `casualty_talk_${who.id}`, label: `Talk to ${who.name}`, ...near(HEARING_M, "Too far to talk."), run: () => ask("talk", "history") },
      { id: `casualty_history_${who.id}`, label: "Ask about allergies and medicines", ...near(HEARING_M, "Too far to talk."), run: () => ask("history", "sample") },
      { id: `casualty_look_${who.id}`, label: `Look ${who.name} over`, ...near(sceneUi.reach, "Step up to them first."), run: () => ask("look", "skin") },
    ];
    if (care) {
      const wrapActions = (list) => list.map((a) => {
        const b = { ...a };
        if (typeof a.run === "function") b.run = () => { const r = pileup.activate(who.id); if (!r.ok) { say(r.why); return; } a.run(); };
        if (a.children) {
          const kids = () => (typeof a.children === "function" ? a.children() : a.children) ?? [];
          b.children = () => wrapActions(kids());
        }
        return b;
      });
      out.push({ id: `casualty_treat_${who.id}`, label: `Treat ${who.name}`, ...near(sceneUi.reach, "Step up to them first."),
        children: () => wrapActions(sceneUi.actions()) });
      out.push({ id: `casualty_vitals_${who.id}`, label: `Take ${who.name}'s vitals`, ...near(sceneUi.reach, "Step up to them first."),
        run: () => { const r = pileup.read(who.id); if (!r.ok && r.why) say(r.why); } });
      const st = care.status;
      if (st === "scene" || st === "board" || st === "cot") {
        out.push({ id: `casualty_board_${who.id}`, label: st === "board" ? "Already on the backboard" : `Move ${who.name} onto a backboard`,
          ...near(sceneUi.reach, "Step up to them first."), disabled: st === "board", reason: "They are already on the backboard.",
          run: () => { const r = pileup.move(who.id, "board"); if (!r.ok) { say(r.why); return; } placePileupCasualty(who, "board"); } });
        out.push({ id: `casualty_cot_${who.id}`, label: st === "cot" ? "Already on the cot" : `Move ${who.name} onto a cot`,
          ...near(sceneUi.reach, "Step up to them first."), disabled: st === "cot", reason: "They are already on the cot.",
          run: () => { const r = pileup.move(who.id, "cot"); if (!r.ok) { say(r.why); return; } placePileupCasualty(who, "cot"); } });
      }
      const freeUnit = pileup.units.find((u) => u.phase === "here" && u.aboard.length === 0) || null;
      const unitHere = !!freeUnit;
      const next = pileup.nextToLoad?.();
      const orderOk = !next || next.id === who.id;
      const multi = pileup.unitCount > 1;
      const loadLabel = multi ? `Load ${who.name} into transport unit ${freeUnit?.number ?? 1}` : `Load ${who.name} into the second ambulance`;
      out.push({ id: `casualty_load_${who.id}`, label: loadLabel,
        ...near(sceneUi.reach, "Step up to them first."),
        disabled: !(unitHere && (st === "board" || st === "cot") && orderOk),
        reason: !unitHere ? "No transport unit is here yet." : st !== "board" && st !== "cot" ? "Move them onto a board or cot first." : !orderOk ? `Load ${next?.label ?? "the next casualty"} first.` : "",
        run: () => { const r = pileup.load(who.id, clock.simTime); if (!r.ok) { say(r.why); return; } who.root.setEnabled(false); const sup = pileupSupports.get(who.id); if (sup) sup.setEnabled(false);
          if (r.departed) { const i = Math.max(0, (Number(String(r.unitId || "").split("_")[1]) || 1) - 1); pileupViews[i]?.depart(); if (i === 0) pileupView?.depart(); }
          if (r.leaves && !multi) pileupView?.depart(); } });
    }
    const watchOnly = /^casualty_(talk|history|look)_/;
    return [...out.filter((a) => watchOnly.test(a.id)),
      ...gateOwnHandsTree(out.filter((a) => !watchOnly.test(a.id)))];
  });
  menu.addProvider((ctx) => {
    const by = scenePeople.bystander;
    return ctx.self || !talk || !ctx.onFoot || !by || !ctx.mesh || !isUnder(ctx.mesh, by.root) ? [] : talkEntries(bystander, ctx.distance);
  });
  // W301: ask the bystander to hold the light, meet the fire crew, hold the fluid bag or gather
  // medicines. The action is the walk, then the line; the same ring takes the item back.
  menu.addProvider((ctx) => {
    const by = scenePeople.bystander;
    if (ctx.self || !ctx.onFoot || !by || !ctx.mesh || !isUnder(ctx.mesh, by.root)) return [];
    if (callerAway()) return [{ id: "bystander_jobs_out", label: callerLeave.ringLabel(), disabled: true, reason: callerLeave.ringLabel() }];
    if (ctx.distance > HEARING_M) return [{ id: "bystander_jobs_far", label: "Ask them for a hand", disabled: true, reason: "Get closer to talk." }];
    const who = bystanderLabel;
    const out = [];
    // the civilian hands over what they did and what they saw before the crew arrived.
    const firstAid = patientRt?.firstAidHandover?.();
    if (firstAid) out.push({ id: "bystander_first_aid", label: "Take the first-aid handover",
      run: () => {
        const h = patientRt.takeFirstAidHandover(clock.simTime);
        if (!h) return;
        sceneUi?.note(`The ${who} stands up. ${who.toUpperCase()}: "${h.line}"`);
        sceneUi?.record?.("firstAid", { who: "bystander", action: h.action, quality: h.quality?.level ?? null });
        callEvents.push({ t: clock.simTime, kind: "firstAidHandover", who, action: h.action, what: h.whatTheyDid, saw: h.whatTheySaw, quality: h.quality?.level ?? null, line: h.line });
      } });
    if (bystanderJobs.active) out.push({ id: "bystander_job_end",
      label: bystanderJobs.active.item ? "Take the item back" : "Tell them that is enough",
      run: () => { const r = bystanderJobs.takeBack(); lastJobPhase = null;
        sceneUi?.note(`You take the job back from the ${who}.`);
        if (r.line) sceneUi?.note(`${who.toUpperCase()}: "${r.line}"`); return r; } });
    for (const id of JOB_IDS) {
      const job = JOBS[id];
      out.push({ id: `bystander_job_${id}`, label: `Ask them to ${job.label}`,
        ...(bystanderJobs.active ? { disabled: true, reason: "They are already doing a job." } : {}),
        run: () => {
          const r = bystanderJobs.ask(id, { callCleared: call?.state.phase === "available", near: ctx.distance <= HEARING_M });
          if (!r.ok) { sceneUi?.note(`${who.toUpperCase()}: "${r.line}"`); return r; }
          lastJobPhase = r.phase;
          sceneUi?.note(`The ${who} ${r.movement}.`);
          sceneUi?.note(`${who.toUpperCase()}: "${r.line}"`);
          sceneUi?.record?.("direct", { who: "bystander", what: job.label, ...(r.mistaken ? { mistake: r.mistaken.kind } : {}) });
          if (r.mistaken) callEvents.push({ t: clock.simTime, kind: "npcMistake", who: "bystander", ...r.mistaken });
          return r;
        } });
    }
    return out;
  });
  // Why the caller is home at this hour, from their own routine. Asked once, from close by.
  menu.addProvider((ctx) => {
    const by = scenePeople.bystander;
    if (ctx.self || !ctx.onFoot || !by || !ctx.mesh || !isUnder(ctx.mesh, by.root) || ctx.distance > HEARING_M || callerAway() || homeReasonTold) return [];
    const reason = homeReason(callerLife, CALL_HOUR);
    if (!reason) return [];
    return [{ id: "bystander_home", label: `Ask why the ${bystanderLabel} is home`,
      run: () => { homeReasonTold = true; sceneUi?.note(`${bystanderLabel.toUpperCase()}: "${reason.text}"`); } }];
  });
  // W304: a neighbour, coworker or carer on scene adds their own account. Their willingness uses
  // W140 personality and trust. Their account stays beside the family's; the player picks one.
  if (thirdParty) menu.addProvider((ctx) => {
    const tp = scenePeople.thirdParty;
    if (ctx.self || !ctx.onFoot || !tp || !ctx.mesh || !isUnder(ctx.mesh, tp.root)) return [];
    const label = thirdParty.label;
    if (ctx.distance > HEARING_M) return [{ id: "third_far", label: `Move closer to the ${label}`, disabled: true, reason: "Get closer to talk." }];
    const out = [];
    const gentle = thirdParty.refused && !thirdParty.softened;
    out.push({ id: "third_ask", label: gentle ? `Ask the ${label} again, gently` : `Ask the ${label} about the patient`, run: () => {
      if (gentle) thirdParty.soften();
      const r = thirdParty.ask();
      sceneUi?.note(`${label.toUpperCase()}: "${r.line}"`);
      if (!r.ok) {
        callEvents.push({ t: clock.simTime, kind: "thirdParty", role: label, ok: false, why: r.why, line: r.line });
        return r;
      }
      if (r.conflict) sceneUi?.note(`That differs from the family's account. ${r.conflictLine}`);
      sceneUi?.record?.("thirdPartyHistory", { role: label, detail: r.detail.id, text: r.line, conflict: r.conflict ?? null, account: "thirdParty" });
      callEvents.push({ t: clock.simTime, kind: "thirdParty", role: label, ok: true, detail: r.detail.id, conflict: r.conflict, line: r.line });
      return r;
    } });
    const conflict = thirdParty.pendingConflict;
    if (conflict) {
      const detail = conflict;
      out.push({ id: "third_believe_them", label: `Take the ${label}'s account`, run: () => {
        const r = thirdParty.believe("thirdParty", detail); if (!r.ok) return r;
        sceneUi?.note(`You take the ${label}'s account.`);
        sceneUi?.record?.("accountChoice", { role: label, detail, side: "thirdParty" });
        callEvents.push({ t: clock.simTime, kind: "accountChoice", role: label, detail, side: "thirdParty" });
        return r;
      } });
      out.push({ id: "third_believe_family", label: "Keep the family's account", run: () => {
        const r = thirdParty.believe("family", detail); if (!r.ok) return r;
        sceneUi?.note("You keep the family's account.");
        sceneUi?.record?.("accountChoice", { role: label, detail, side: "family" });
        callEvents.push({ t: clock.simTime, kind: "accountChoice", role: label, detail, side: "family" });
        return r;
      } });
    }
    return out;
  });
  // Ask the person on scene for their story again when the player is close enough (W237).
  if (testimony) menu.addProvider((ctx) => {
    const by = scenePeople.bystander;
    if (ctx.self || !ctx.onFoot || !by || !ctx.mesh || !isUnder(ctx.mesh, by.root)) return [];
    if (callerAway()) return [{ id: "testimony_out", label: callerLeave.ringLabel(), disabled: true, reason: callerLeave.ringLabel() }];
    const near = ctx.distance <= HEARING_M;
    const who = testimony.person("caller")?.label ?? "them";
    const stepNow = transport?.state.phase ?? "scene";
    const can = testimony.canAskAgain("caller", { present: near, step: stepNow });
    return [{
      id: "testimony_retell",
      label: can.ok ? `Ask ${who} to tell it again` : `Ask ${who} to tell it again (${can.why})`,
      ...(can.ok ? {} : { disabled: true, reason: can.why }),
      run: () => {
        const r = testimony.askAgain("caller", { present: near, step: stepNow });
        if (r.ok) testimonyPanel?.refresh();
        return r;
      },
    }];
  });
  on("keydown", (e) => {
    if (!talk || e.repeat || (e.code !== "Enter" && e.code !== "NumpadEnter") || !foot.active || pause.open) return;
    const ctx = interactionCtx(false);
    if (!ctx.mesh || ctx.distance > HEARING_M) return;
    const to = scenePeople.patient && isUnder(ctx.mesh, scenePeople.patient.root) ? { id: "patient", name: "the patient" }
      : scenePeople.bystander && isUnder(ctx.mesh, scenePeople.bystander.root) ? bystander : null;
    const who = to ?? (partnerLooked(ctx) ? mate() : null);
    if (who) { e.preventDefault(); talk.show(who); }
  });
  // Voices, and holding V (the talk button on touch) to speak to whoever is being looked at.
  const distanceTo = (who) => {
    const p = scenePeople[who];
    return p && scene.activeCamera ? Vector3.Distance(scene.activeCamera.globalPosition, p.root.getAbsolutePosition()) : Infinity;
  };
  const voice = sceneUi ? createTalkVoice({ scenario: sc, runtime: patientRt, config: ai, distanceTo, hour: CALL_HOUR,
    output: senses.voiceOutput, onLine: senses.onLine, onSpeak: senses.onSpeak }) : null;
  if (voice) { sceneUi.setTalk(voice); voice.prefetch(); }
  const offAi = ai.subscribe((_, k) => { if (k === "provider" || k === "browserModel" || k === "backupModel" || k === "voice") voice?.prefetch(); });
  const mic = sceneUi && globalThis.navigator?.mediaDevices ? createMic() : null;
  const micSign = document.createElement("div");
  micSign.dataset.micSign = "1";
  micSign.className = "px-glass px-label";
  micSign.style.cssText = "position:fixed;left:50%;bottom:170px;transform:translateX(-50%);z-index:20;display:none;padding:7px 12px;color:#E8E6DD";
  document.body.append(micSign);
  const sign = (text) => { micSign.textContent = text; micSign.style.display = text ? "block" : "none"; };
  // Who has a hand free, on screen only while somebody is being moved or examined (call/freeHands.js).
  const handsList = document.createElement("div");
  handsList.dataset.freeHands = "1";
  handsList.className = "px-glass px-label";
  handsList.style.cssText = "position:fixed;left:12px;top:42%;z-index:10;display:none;padding:7px 12px;color:#E8E6DD;white-space:pre;line-height:1.5;pointer-events:none";
  document.body.append(handsList);
  function showFreeHands() {
    if (!sceneUi || !partner || PATROL) return;
    const text = freeHandsText(freeHands({ partnerName: partner.name, pr: sc.pr, hands: sceneUi.hands, examining: examHands.active,
      dragging: !!apartment?.dragging, sliding: !!bayMove?.moving, job: partner.job?.task.name ?? null, away: partnerAway() }));
    if (handsList.textContent !== text) { handsList.textContent = text; handsList.style.display = text ? "block" : "none"; }
  }
  let speakingTo = null, micFailed = false;
  /** Who a spoken line is for: the person looked at, else the nearer one in earshot. */
  function listener() {
    const ctx = interactionCtx(false);
    if (partnerLooked(ctx)) return "partner";
    if (ctx.mesh && scenePeople.bystander && !callerAway() && isUnder(ctx.mesh, scenePeople.bystander.root) && ctx.distance <= HEARING_M) return "bystander";
    if (ctx.mesh && scenePeople.patient && isUnder(ctx.mesh, scenePeople.patient.root) && ctx.distance <= HEARING_M) return "patient";
    const [who, d] = ["patient", "bystander"].map((w) => [w, distanceTo(w)]).sort((a, b) => a[1] - b[1])[0];
    if (d <= HEARING_M) return who;
    return partnerNear() ? "partner" : null;
  }
  const partnerNear = () => !!(!PATROL && !coop && partner && partnerPerson && scene.activeCamera
    && Vector3.Distance(scene.activeCamera.globalPosition, partnerPerson.root.getAbsolutePosition()) <= HEARING_M);
  /** Whether the touch talk button is up. It stays while held, so walking off does not drop it. */
  const canTalk = () => !!speakingTo || !!(mic && ai.get().mic && foot.active
    && (distanceTo("patient") <= HEARING_M || (!callerAway() && distanceTo("bystander") <= HEARING_M) || partnerNear()));
  on("keydown", (e) => {
    if (e.code !== "KeyV" || e.repeat || !mic || !ai.get().mic || !foot.active || pause.open || talk?.open) return;
    if (sceneUi?.hands.cuff) return; // with a cuff on, V is the valve (sceneUi.js), not the microphone
    speakingTo = listener();
    if (!speakingTo) return;
    voice.speaker.stop();
    sign(`Listening - 1 calm, 2 shout (${toneLabel(micTone)})`);
    micFailed = false;
    mic.start().catch(() => { micFailed = true; speakingTo = null; sign("The microphone could not be opened"); setTimeout(() => sign(""), 3000); });
  });
  // While the talk key is held, 1 and 2 pick calm or shout for the line being spoken.
  on("keydown", (e) => {
    if (!speakingTo || e.repeat) return;
    if (e.code === "Digit1" || e.code === "Numpad1") setMicTone("calm");
    else if (e.code === "Digit2" || e.code === "Numpad2") setMicTone("shout");
    else return;
    sign(`Listening - 1 calm, 2 shout (${toneLabel(micTone)})`);
  });
  const endTalk = async () => {
    if (!speakingTo) return;
    const to = speakingTo; speakingTo = null;
    sign("...");
    try {
      const text = await mic.stop();
      sign("");
      if (text && !ac.signal.aborted && !voiceCmd?.heard(text)) { if (to === "partner") tellPartner(text); else sceneUi.ask(text, { toBystander: to === "bystander", tone: micTone }); }
    } catch (err) {
      console.warn("speech to text failed:", err.message);
      // A finger can lift before the permission prompt is answered; say what actually went wrong.
      sign(micFailed ? "The microphone could not be opened" : "That could not be made out"); setTimeout(() => sign(""), 3000);
    }
  };
  on("keyup", (e) => { if (e.code === "KeyV") endTalk(); });
  onKeysLost(endTalk, { signal: ac.signal }); // or the microphone stays open
  // The partner: gets out when you do, follows your path, and does what you ask with their hands.
  // Who turns up today. Drawn off the seed on its own stream, not the shared one, so the same
  // seed is the same partner whatever else in the scene has asked for a random number since.
  const partnerLevel = partnerLevelFor(signedLevel() ?? "paramedic");
  const partner = patientRt
    ? createPartner({ state: patientRt.state, name: coop?.session.peer?.name ?? crewmate?.name, level: partnerLevel,
      person: withResponderTraits(crewmate?.person ?? partnerStats(mulberry32(SEED + 101)),
        { seed: SEED + 101, name: coop?.session.peer?.name ?? crewmate?.name ?? "partner" }),
      backup: 0.5 + 0.5 * repStart.coworkerBackup })
    : null;
  // Rank order and commander for this two-person crew (call/crewOrders.js). A plain call with
  // no crew still reads the old allow path.
  const crewNow = () => [playerMemberNow(),
    ...(partner ? [{ id: "partner", name: partner.name, level: partnerLevel, role: "provider", ai: true, order: 1 }] : [])];
  const playerOrderRule = () => (partner ? orderDecision({ crew: crewNow(), fromId: "player", toId: "partner" })
    : { allowed: true, reason: null, ignored: false });
  // Pads, shocks, pacing and capnography (../call/cardiac.js).
  cardiac = monitor && patientRt && sceneUi ? createCardiac({
    monitor, runtime: patientRt, sceneUi, partner, events: callEvents, say, now: () => clock.simTime,
    atPatient: monitorAtPatient,
  }) : null;
  const passengerPoint = () => Vector3.TransformCoordinates(new Vector3(veh.params.halfExtents.x + 0.7, 0, EYE[2]), chassis.getWorldMatrix());
  // On a PATROL call the figure in the truck is the county's crew, not the player's partner:
  // it stays at the wheel, and nothing on the rings or in the talk box reaches it.
  // In co-op the second seat is a person (coopSeat moves the figure), so no AI walks or talks in it.
  const mover = partner && partnerPerson && world && !PATROL && !coop ? createPartnerMover({ person: partnerPerson, seat: seatPartner, door: passengerPoint,
    ground: (x, z, from) => scenePeople.groundAt?.(x, z, from) ?? world.groundAt(x, z, from) ?? 0 }) : null;
  // W315: a spoken count before every lift and move, and a partner who waits for it.
  const liftCount = createLiftCount({ now: () => clock.simTime, note: say, partnerName: partner?.name ?? "Partner",
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }) });
  if (scenePeople.patient && cot) floorLift = createFloorLift({
    now: () => clock.simTime, note: say, partnerName: partner?.name ?? "Partner",
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }),
  });
  function canTwoRescue() {
    return !!(partner && mover && !PATROL && mover.mode !== "seat" && !partner.job && !sceneUi?.hands.bagHelper);
  }
  function animateFloorLift(st) {
    const pt = scenePeople.patient;
    if (!pt || !floorLiftStartPose || st.phase === "done" || st.phase === "idle") return;
    const from = floorLiftStartPose, cotAt = cotView?.host.getAbsolutePosition();
    if (!cotAt) return;
    const dur = Math.max(0.001, phaseDuration(st.mode, st.phase, st.distance));
    const progress = st.phase === "count" ? 0 : Math.min(1, Math.max(0, st.phaseT / dur));
    if (st.mode === "drag") {
      pt.root.position.set(from.x + (cotAt.x - from.x) * progress, from.y, from.z + (cotAt.z - from.z) * progress);
      return;
    }
    const liftY = from.y + COT_MATTRESS_TOP_M * 0.8;
    if (st.phase === "bend" || st.phase === "grip" || st.phase === "count") pt.root.position.set(from.x, from.y, from.z);
    else if (st.phase === "lift") pt.root.position.set(from.x, from.y + (liftY - from.y) * progress, from.z);
    else if (st.phase === "carry") pt.root.position.set(from.x + (cotAt.x - from.x) * progress, liftY, from.z + (cotAt.z - from.z) * progress);
    else if (st.phase === "set") pt.root.position.set(cotAt.x, liftY + (from.y + COT_MATTRESS_TOP_M * 0.45 - liftY) * progress, cotAt.z);
  }
  function updateFloorLift(dt) {
    if (!floorLift || floorLift.state.phase === "idle" || floorLift.state.phase === "done") return;
    const wasActive = floorLift.state.active;
    const r = floorLift.update(dt, clock.simTime, {
      countReady: liftCount.isArmed("lift", clock.simTime),
      consume: () => liftCount.consume("lift", clock.simTime),
    });
    animateFloorLift(r.state);
    if (wasActive && !r.active && r.done && !floorLiftCompleted) {
      floorLiftCompleted = true;
      if (scenePeople.patient && cot && !cot.state.patient && cot.loadPatient({ id: "patient" })) lieOnCot();
      floorLiftStartPose = null;
    }
  }
  function floorLiftWork() {
    if (!floorLift || !scenePeople.patient) return null;
    const st = floorLift.state;
    if (!st.active || st.mode !== "two") return null;
    const s = bodySites(scenePeople.patient), pt = scenePeople.patient.root.getAbsolutePosition();
    const floor = scenePeople.floorY ?? pt.y;
    const at = new Vector3(pt.x, floor, pt.z), head = scenePeople.patient.joints.Head.getAbsolutePosition();
    const along = new Vector3(head.x - pt.x, 0, head.z - pt.z);
    if (along.length() < 1e-4) along.set(1, 0, 0); else along.normalize();
    return { at, along, off: scenePeople.kneelOff, hands: [s.underR, s.kneeL], key: "floorLift", prefer: s.kneeL };
  }
  const countNeed = () => liftCount.pending
    ?? (floorLift?.state.active && floorLift.state.mode === "two" ? "lift"
      : stairChairCall && ["strapped", "landed"].includes(stairChairCall.phase) && foot.active
        && stairChairCall.state.leg <= 1 ? "chair"
        : holdingCot || (cot && cot.state.site === "ground" && foot.active && cotNear(foot.position, 3)) ? "cot" : "lift");
  function sayCount(style) {
    const need = countNeed();
    const r = liftCount.speak(style, need, clock.simTime);
    if (need === "cot" && cotHelp && partner) say(`${partner.name.toUpperCase()}: "Got it. Taking the other end."`);
    return r;
  }
  // In Medical Education Mode the day room has the call board (../ui/caseBoard.js).
  board = home && onBoard ? createCaseBoard({ scene, home, signal: ac.signal, onPick: onBoard,
    next: qs.get("board") === "wait" ? null : sc,
    onToggle: (v) => { keys.clear(); if (v) menu.close(); } }) : null;
  if (board) menu.addProvider((ctx) => {
    if (ctx.mesh !== board.mesh || !ctx.onFoot || ctx.distance > BOARD_REACH || !board.inFront(foot.position)) return [];
    const busy = call?.state.phase !== "available", gate = shift ? readinessGate(shift.get()) : { ready: true, reason: "" };
    return [{ id: "callboard", label: "Use the call board", disabled: () => busy || !gate.ready,
      reason: busy ? "You are already on a call." : gate.reason, run: () => board.set(true) }];
  });
  // In quarters the two of you are on your feet in the day room, facing the door to the bay; after
  // a pick at the board, you are still standing at it.
  if (home) {
    const at = board && qs.get("at") === "board" ? board.stand : null;
    const mine = GUEST ? home.crew : home.dayRoom;
    foot.enter(at ?? { x: mine.x, z: mine.y }, at?.yaw ?? outYaw);
    mover?.place(home.crew.x, home.crew.y, outYaw);
    if (signOn) say(signOn.handover());
    if (supervisorRole) { say(supervisorIntro(supervisorRole)); seatSupervisor(supervisorRole); }
    if (rideOffer) say(rideAlongAsk(rideOffer));
  }
  const patientSpine = () => scenePeople.patient?.joints.Spine.getAbsolutePosition();
  // The seated partner gestures for as long as their line takes to say (partnerMover.js `speaking`).
  // Timed here, not from the people at the scene, so it also works before anyone is on scene.
  let partnerTalksUntil = 0, partnerOrders = 0, partnerGreeted = false, memoryRecorded = false, reputationRecorded = false;
  let partnerPending = [];
  const partnerSays = (r) => {
    if (!r?.say) return;
    sceneUi.note(r.say);
    // Only their own lines ("SAM: ..."), not a refusal the game words about them.
    if (r.say.startsWith(`${partner.name.toUpperCase()}: `)) partnerTalksUntil = clock.simTime + Math.min(8, Math.max(3, r.say.length / 15)); // [G] about 15 characters a second
  };
  // W144: a free partner can mishear a simple assessment order and start the wrong assessment.
  // Treatment orders are never swapped. They say what they did, and the player can order again.
  const SAFE_PARTNER_TASKS = ["vitals", "attachPulseOx", "attachBpCuff", "assessPupils", "glucoseCheck", "attachThermo"];
  function partnerWrongTask(id) {
    if (!SAFE_PARTNER_TASKS.includes(id) || partner.job || partnerPending.length) return null;
    const mis = rollMistake({ role: "partner", panic: 0, mood: moodOf(partnerMood), near: true, hearing: 1,
      running: false, languageMismatch: 0 }, partnerMistakeRng);
    if (mis?.kind !== "wrongTask") return null;
    const wrong = wrongTaskFor(id, SAFE_PARTNER_TASKS, partnerMistakeRng);
    return wrong ? { wrong, mis } : null;
  }
  function applyPartnerOrder(id) {
    partnerOrders += 1;
    const rule = playerOrderRule();
    if (!rule.allowed) {
      const r = dispatchOrder({ crew: crewNow(), fromId: "player", toId: "partner", taskId: id,
        refuse: (d) => ({ say: d.reason, kind: "warn" }),
        onIgnored: (d) => ({ say: `${partner.name.toUpperCase()}: "${d.reason}"`, kind: "warn" }) }).result;
      partnerSpeaks([r]); return r;
    }
    const why = partnerRefusal(PARTNER_TASKS.find((t) => t.id === id) ?? { id });
    if (why) { const r = { say: why, kind: "warn" }; partnerSpeaks([r]); return r; }
    const slip = partnerWrongTask(id);
    if (slip) {
      const label = PARTNER_TASKS.find((t) => t.id === slip.wrong)?.label?.toLowerCase() ?? slip.wrong;
      const out = dispatchOrder({ crew: crewNow(), fromId: "player", toId: "partner", taskId: slip.wrong,
        follow: (taskId) => partner.order(taskId),
        refuse: (d) => ({ say: d.reason, kind: "warn" }),
        onIgnored: (d) => ({ say: `${partner.name.toUpperCase()}: "${d.reason}"`, kind: "warn" }) });
      const r = out.result;
      partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "I started to ${label} instead. Did I hear you right?"`, kind: "warn", mistake: slip.mis }, r]);
      return r;
    }
    const out = dispatchOrder({ crew: crewNow(), fromId: "player", toId: "partner", taskId: id,
      follow: (taskId) => partner.order(taskId),
      refuse: (d) => ({ say: d.reason, kind: "warn" }),
      onIgnored: (d) => ({ say: `${partner.name.toUpperCase()}: "${d.reason}"`, kind: "warn" }) });
    const r = out.result;
    partnerSpeaks([r]); // the readback is heard, as it is when the order is typed or spoken
    return r;
  }
  function orderPartner(id) {
    const rec = readRunMemory(runMemory.state, "partner");
    // Somebody who remembers a cool last call takes a moment longer; a friendly one is quicker.
    // A bad mood adds a little, within the existing delay, and a good mood takes a little off.
    const base = rec.met ? obeyDelay(rec) : 0;
    const wait = moodObeyDelay(base, partnerMood);
    const why = partnerRefusal(PARTNER_TASKS.find((t) => t.id === id) ?? { id });
    if (why) return applyPartnerOrder(id);
    if (partner.job || partnerPending.length) partnerPeeve("rushed");
    if (wait > 0) {
      partnerPending.push({ id, due: clock.simTime + wait });
      const r = { say: `${partner.name.toUpperCase()}: "Copy. Give me a second."`, kind: "obs", delayed: true };
      partnerSpeaks([r]);
      return r;
    }
    return applyPartnerOrder(id);
  }
  // The partner holding the head for a neck collar (trauma/): a job with no end until told to stop.
  let partnerHandsOn = false;
  const holdingHead = () => partner?.job?.task.id === "cspine";
  const headHolder = partner && !coop && !PATROL ? {
    name: partner.name,
    busy: holdingHead,
    holding: () => holdingHead() && partnerHandsOn,
    hold: () => { orderPartner("cspine"); return holdingHead(); },
    release: () => { if (holdingHead()) { partner.cancel(); partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "Letting go of the head."` }]); } },
  } : null;
  // Talking with the partner: orders, questions, ideas both ways and a shared plan.
  const mate = () => ({ id: "partner", name: partner.name });
  const partnerLooked = (ctx) => !!(!PATROL && !coop && partner && partnerPerson && ctx.mesh && ctx.distance <= HEARING_M && isUnder(ctx.mesh, partnerPerson.root));
  const partnerTalk =
    partner && !coop ? createPartnerTalk({ partner, state: patientRt.state, config: ai, observed: () => sceneUi.observed(),
    reminders: () => !!settings.get().recheckReminders,
    // What the partner can see of the patient, which is what the family sees: call/patientSigns.js.
    // Nothing before the crew is on scene: they have not seen the patient.
    signs: () => (patientRt.state.onSceneAt == null ? null : signsInLight(patientRt.pres.signs, seesColor())), pr: sc.pr,
    pulse: () => sceneUi.events.findLast((e) => e.kind === "finding" && e.what === "pulse"), seated: () => mover?.mode === "seat", away: () => partnerAway(), cotEnd: (want) => cotEnd(want),
    can: (id) => !sceneJobRefusal(id),
    order: (id) => {
      const rule = playerOrderRule();
      if (!rule.allowed) return { say: `${partner.name.toUpperCase()}: "${rule.reason}"`, kind: "warn" };
      const why = partnerRefusal(PARTNER_TASKS.find((t) => t.id === id) ?? { id });
      return why ? { say: why, kind: "warn" } : partner.order(id);
    } }) : null;
  // Rough driving with the patient aboard, while you are the one at the wheel (call/roughRide.js).
  const ride = createRideWatch();
  const EASY = [`Easy up there. I've got ${sc.pr.obj} back here.`, "Smoother, please. I can't work like this.", "Hey! Watch it."];
  let rides = 0, rideSaidAt = -Infinity;
  function feelRide(dt) {
    if (!transport?.state.patientAboard || partnerDriver || foot.active) { ride.reset(); return; }
    const felt = ride.step(dt, veh.state.accel, veh.state.lastVel);
    if (felt.growl) playHand("growl");
    if (!felt.hard) return;
    callEvents.push({ t: clock.simTime, kind: "ride", id: felt.hard });
    if (partner && !coop && !PATROL && clock.simTime - rideSaidAt > 15) {
      rideSaidAt = clock.simTime;
      partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "${EASY[rides++ % EASY.length]}"`, kind: "warn" }]);
    }
  }
  function partnerSpeaks(lines) {
    for (const l of lines) {
      partnerSays(l);
      const words = spokenPart(l.say);
      if (words) voice?.speaker.say(words, voiceFor("crew", "partner", crewmate?.voice ?? "male"), { who: "Partner" });
    }
  }
  // A pet peeve the player keeps setting off gets a sharper line, in the partner's own words.
  function partnerPeeve(trigger) {
    if (!partner || PATROL || coop) return;
    const n = notePeeve(partnerMood, trigger);
    partnerMood = n.state;
    if (n.line) partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "${n.line}"`, kind: "obs", peeve: n.trigger, sharp: n.sharp }]);
  }
  // Between-call and on-the-way-in talk. The chatter only runs while at the station or in the cab
  // before anyone is with the patient, never over the patient in the middle of care.
  const partnerChatter = partner && !coop && !PATROL && sceneUi
    ? createPartnerChatter({ mood: partnerMood, rng: mulberry32(SEED + 219), firstDelayS: 5 }) : null;
  function tellPartner(text) {
    sceneUi.note(`YOU: "${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}"`);
    voice?.speaker.stop();
    partnerTalk.hear(text).then((lines) => { if (!ac.signal.aborted) partnerSpeaks(lines.map((l) => ({ ...l, say: l.say.replace(/</g, "&lt;") }))); });
  }
  // Voice commands: an order to the partner by name, or a command for your own hands.
  const voiceCmd = sceneUi ? createVoiceCommands({
    signal: ac.signal, note: (text) => sceneUi.note(text),
    partner: () => (PATROL || !partner || !partnerTalk ? null : {
      name: partner.name, orderable: mover?.mode !== "seat", offering: partnerTalk.offering,
      hear: tellPartner,
      order: (id) => { sceneUi.note(`YOU: "${partner.name}, ${PARTNER_TASKS.find((t) => t.id === id).label.toLowerCase()}."`); orderPartner(id); },
      say: (words) => partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "${words}"` }]),
      stopBagging: () => {
        if (!patientRt.state.doses.some((d) => d.id === "bvm") || sceneUi.bagging) return false;
        partnerSpeaks([partner.stopBagging()]); return true;
      },
    }),
    actions: () => gateForStudent([...gateExtrication(patientOwn()), ...monitorGroup(), ...extricationGroup(), ...fluidsGroup()]),
    // The same things that keep the ring from reaching the patient.
    blocked: () => {
      const studentWhy = studentRefusal(studentNow());
      if (studentWhy) return studentWhy;
      const at = patientSpine(), p = foot.position;
      // From the attendant's seat the whole of them on the cot is in reach, as it is on the ring.
      const seated = !foot.active && view === "back" && !!cot?.state.patient && !onBay;
      if (!seated && (!foot.active || !at || Math.hypot(at.x - p.x, at.z - p.z) > sceneUi.reach || Math.abs(at.y - (p.y - foot.eyeM)) > 2)) return "You are not beside the patient.";
      return fineWork() ? "Your hands are busy." : null;
    },
  }) : null;
  // Hands-free: the same commands off an open microphone, when the player has turned it on. It is
  // shut while anything else is listening or typing, and while the game is paused or out of sight.
  const handsFree = voiceCmd ? createListener({ onText: (text) => {
    if (senses.mixer?.talking && answerTo(text)) return; // a "yes" out of the speakers is not the player's
    voiceCmd.heard(text, { handsFree: true });
  } }) : null;
  const listen = () => handsFree?.set(!!settings.get().handsFreeVoice && !document.hidden && !pause.open && !board?.open
    && !talk?.open && !transportUi?.screen && !mic?.recording && !callOver);
  addEventListener("visibilitychange", () => { if (document.hidden) handsFree?.set(false); }, { signal: ac.signal });
  function partnerAway() {
    const at = patientSpine();
    return !mover || mover.mode === "seat" || !at || Vector3.Distance(mover.position, at) > 6;
  }
  function partnerRefusal(t) {
    const rule = playerOrderRule();
    if (!rule.allowed) return rule.reason;
    if (partnerAway()) return "Your partner is not with the patient.";
    if (sceneUi?.hands.bagHelper) return `${partner.name} is squeezing the bag.`;
    const miss = bagForAction(t.id);
    if (miss && !bagsHere().includes(miss)) return `That is in the ${bagName(miss).toLowerCase()}.`;
    const pocket = pocketBlock(t.id);
    if (pocket) return pocket.reason;
    if (t.id === "fetchMonitor" && (!monitor || monitor.where !== "stowed")) return "The monitor is not in the ambulance.";
    return sceneJobRefusal(t.id) ?? partner.refusal(t.id);
  }
  // What the player picks goes past the partner, who may say something about it (partnerTalk.js).
  const partnerWeighsIn = (action) => {
    if (partnerTalk) partnerSpeaks(partnerTalk.picked(action, { ventilating: sceneUi.bagging }));
  };
  if (sceneUi) sceneUi.onPick = partnerWeighsIn;
  // Your own compressions take the chest over from the partner.
  if (sceneUi) sceneUi.cpr.onStart = () => {
    if (partner?.job?.task.id !== "cpr") { partnerWeighsIn("cpr"); return; }
    partner.swapOut?.();
    partner.cancel();
    partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "Your chest."` }]);
  };
  // The mechanical device takes the chest over from the partner too (W254).
  if (sceneUi) {
    const mechStarted = sceneUi.mechanical.onStart;
    sceneUi.mechanical.onStart = () => {
      mechStarted?.();
      if (partner?.job?.task.id === "cpr") {
        partner.cancel();
        partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "The device has it. My hands are free."` }]);
      }
    };
  }
  const partnerEntries = () => [
    ...(partner.job?.task.id === "cpr" ? [{ id: "partner_cpr_stop", label: "Stop compressions",
      run: () => { partner.cancel(); partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "Stopping compressions."` }]); } }] : []),
    ...(talk && partnerTalk ? [{ id: "talk_partner", label: `Talk to ${partner.name}`, run: () => talk.show(mate()) }] : []),
    ...(cot?.state.site === "ground" ? helpEntry() : []),
    ...PARTNER_TASKS.map((t) => { const why = partnerRefusal(t); return { id: `partner_${t.id}`, label: t.id === "bvm" ? `Bag ${pr.obj}` : t.label,
      ...(why ? { disabled: true, reason: why } : {}), run: () => orderPartner(t.id) }; }),
    ...(patientRt.state.doses.some((d) => d.id === "bvm") && !sceneUi.bagging
      ? [{ id: "partner_stop", label: "Stop bagging", run: () => partnerSays(partner.stopBagging()) }] : []),
  ];
  // Fetching the monitor: back along the partner's own footsteps to the truck, then the same way in.
  const crumbs = [];
  let fetch = null;
  function fetchWork() {
    if (!fetch) return null;
    const wp = fetch.path[fetch.i];
    return wp ? { at: new Vector3(wp.x, 0, wp.z), walk: true } : null;
  }
  function fetchArrived() {
    if (++fetch.i < fetch.path.length) return;
    if (fetch.leg === "out") {
      if (doors && !doors.isOpen("side")) doors.set("side", true);
      monitor.carryBy(partnerPerson.root); partnerHasMonitor = true; mover.hold(() => monitor.handlePoint());
      fetch = { leg: "in", path: [...crumbs], i: 0 };
      return;
    }
    fetch = { leg: "last", path: [], i: 0 };
  }
  /** The player's two hand places on the cot, left then right: on the frame, or on the top of a raised side rail. */
  function cotHandle() {
    if (!cot || !cotView || !foot.position) return null;
    const g = gripSpots(cotPose(), { x: foot.position.x, z: foot.position.z, yaw: foot.yaw });
    if (!g) return null;
    const railUp = g.rail && cot.state[`rail${g.rail}`] === "up";
    const y = cotView.host.getAbsolutePosition().y + cot.height() + (railUp ? 0.37 : 0.06);
    return g.hands.map((h) => new Vector3(h.x, y, h.z));
  }
  /** Gear put down where the cot stands goes beside it, not inside it. */
  const besideCot = (at, from) => (cot && cot.state.site === "ground" ? offCot(cotPose(), at, from) : at);
  // The partner remarks on a patient left on their side or on the floor (call/crewNotice.js).
  const crewNotice = partner && !coop ? createCrewNotice({ name: partner.name, pr: sc.pr }) : null;
  function noticePosition() {
    if (!sceneUi || patientRt.state.onSceneAt == null) return;
    const at = scenePeople.patient?.root.getAbsolutePosition(), signs = patientRt.pres.signs;
    const said = crewNotice({ t: clock.simTime, position: patientRt.position, rolling: !!sceneUi.hands.rolling,
      breathing: signs?.breathing, gurgle: signs?.noise === "gurgle", onFloor: !!apartment?.patient.onFloor,
      onCot: !!(cot?.state.patient || transport?.state.patientAboard),
      cotHere: !!(cot && at && cot.state.site === "ground" && cotNear(at, 6)),
      bagging: patientRt.state.doses.some((d) => d.id === "bvm"), refusing: patientRt.refusal.refusing,
      canSpeak: !partnerAway() && clock.simTime >= partnerTalksUntil });
    if (said) partnerSpeaks([said]);
  }
  let knelt = false;
  function kneelToCompress() {
    if (!sceneUi?.cpr.on) { if (knelt) foot.stand(); knelt = false; return; }
    if (knelt) { if (!foot.kneeling) { knelt = false; sceneUi.offChest(); } return; }
    const at = patientSpine(), head = scenePeople.patient?.joints.Head.getAbsolutePosition();
    if (!at || !foot.active) return;
    const chest = Vector3.Lerp(at, head, 0.35); chest.y += 0.12;
    foot.kneel(chest); knelt = true;
  }
  function stepPartner(dt) {
    // You kneel to do compressions. Walk away from the chest and they are over.
    kneelToCompress();
    if (sceneUi?.cpr.on) {
      const at = patientSpine(), p = foot.position;
      const seated = !foot.active && view === "back" && !!cot?.state.patient && !onBay;
      if (!seated && (!foot.active || !at || Math.hypot(at.x - p.x, at.z - p.z) > sceneUi.reach)) sceneUi.offChest();
    }
    if (partnerTalk && mover && mover.mode !== "seat") partnerSpeaks(partnerTalk.tick());
    if (crewNotice && mover && mover.mode !== "seat") noticePosition();
    if (!partner) return;
    const at = patientSpine();
    let handsOn = true;
    if (mover && mover.mode !== "seat" && !fetch) {
      const q = mover.position, c = crumbs[crumbs.length - 1];
      if (!c || Math.hypot(q.x - c.x, q.z - c.z) > 0.6) crumbs.push({ x: q.x, z: q.z });
    }
    if (partner.job?.task.fetch && !fetch && mover) {
      const back = [...crumbs].reverse(), d = passengerPoint();
      fetch = { leg: "out", path: [...back, { x: d.x, z: d.z }], i: 0 };
    }
    if (fetch && (!partner.job || !foot.active)) {
      // Called off, or the player got back in: the monitor goes back on its shelf.
      if (partnerHasMonitor) { monitor.stow(); partnerHasMonitor = false; mover?.hold(null); }
      fetch = null; if (partner.job?.task.fetch) partner.cancel();
    }
    if (mover && fetch && fetch.leg !== "last") {
      if (mover.update(dt, { player: foot.position, work: fetchWork() })) fetchArrived();
      return;
    }
    if (!nasal && scenePeople.handsOn && sceneUi) {
      nasal = createNaloxoneSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn,
        signal: ac.signal, onFired: (f) => sceneUi.sprayed(f), onSpent });
      sceneUi.hands3d = nasal;
    }
    nasal?.update(dt);
    if (!mask && scenePeople.handsOn && sceneUi) {
      // The partner can take the bag only from beside the patient with their hands free.
      const helperReason = () => {
        const at = patientSpine();
        if (!mover || mover.mode === "seat" || !at || Vector3.Distance(mover.position, at) > 6) return "Your partner is not with the patient.";
        if (partner.job || fetch) return `${partner.name} is busy: ${(partner.job?.task.name ?? "fetching").toLowerCase()}.`;
        return null;
      };
      mask = createBvmSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, sceneUi, helperReason, signal: ac.signal });
      sceneUi.bvm3d = mask;
    }
    mask?.update(dt);
    // A5: the adjuncts, the suction catheter and the oxygen. The oxygen session is stepped every
    // frame whether or not the player is looking at it, because a cylinder keeps emptying and a
    // mask stays on a face after they walk away from it.
    if (!adjunct && scenePeople.handsOn && sceneUi) {
      adjunct = createAdjunctSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, sceneUi, signal: ac.signal, onSpent });
      sceneUi.adjunct3d = adjunct;
    }
    adjunct?.update(dt);
    if (!suction && scenePeople.handsOn && sceneUi) {
      suction = createSuctionSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, runtime: patientRt, sceneUi, signal: ac.signal, onSpent });
      sceneUi.suction3d = suction;
    }
    suction?.update(dt);
    if (!oxygen && scenePeople.handsOn && sceneUi) {
      oxygen = createOxygenSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, runtime: patientRt, sceneUi, signal: ac.signal, onSpent,
        // The onboard cylinder is in the back of the ambulance, so it is only there to change to
        // once the patient is.
        aboard: () => !!transport?.state.patientAboard });
      sceneUi.oxygen3d = oxygen;
    }
    oxygen?.update(dt);
    if (!stick && scenePeople.handsOn && sceneUi) {
      stick = createFingerstickSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, runtime: patientRt, sceneUi, signal: ac.signal, onSpent });
      sceneUi.fingerstick3d = stick;
    }
    stick?.update(dt);
    if (!pills && scenePeople.handsOn && sceneUi) {
      pills = createAspirinSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, runtime: patientRt, sceneUi, signal: ac.signal });
      sceneUi.pills3d = pills;
    }
    pills?.update(dt);
    if (!nitro && scenePeople.handsOn && sceneUi) {
      nitro = createNitroSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, runtime: patientRt, sceneUi, signal: ac.signal });
      sceneUi.nitro3d = nitro;
    }
    nitro?.update(dt);
    if (!epi && scenePeople.handsOn && sceneUi) {
      epi = createEpiSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, sceneUi, signal: ac.signal });
      sceneUi.epi3d = epi;
    }
    epi?.update(dt);
    if (!im && scenePeople.handsOn && sceneUi) {
      im = createImSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, sceneUi, signal: ac.signal });
      sceneUi.im3d = im;
    }
    im?.update(dt);
    if (!neb && scenePeople.handsOn && sceneUi) {
      neb = createNebSession({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, sceneUi, signal: ac.signal });
      sceneUi.neb3d = neb;
    }
    neb?.update(dt);
    if (!trauma && scenePeople.handsOn && sceneUi) {
      trauma = createTrauma({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, runtime: patientRt, sceneUi, signal: ac.signal, crew: headHolder,
        onSpent, graphicContent: settings.get().graphicContent, gate: (item) => { const miss = missingBagFor(item, bagsHere()); return miss ? `That is in the ${bagName(miss).toLowerCase()}.` : null; },
        sealed: (use) => (sceneUi?.packagingOpen && !sceneUi.packagingOpen(use) ? sceneUi.sealedWhy(use) : null) });
    }
    trauma?.update(dt);
    if (privacy) {
      const p = privacy.placement();
      if (p && privacyView) { privacyView.position.set(p.x, p.y + p.height / 2, p.z); privacyView.rotation.y = p.yaw; }
      privacyView?.setEnabled(!!p);
    }
    syncExtrication();
    syncFluids();
    syncTestimony();
    ecg12?.update(dt);
    if (!vascular && scenePeople.handsOn && sceneUi) {
      vascular = createVascularKit({ scene, canvas, patient: scenePeople.patient, handsOn: scenePeople.handsOn, runtime: patientRt, sceneUi, signal: ac.signal, onSpent });
      sceneUi.add(vascular.actions);
      sceneUi.vascular3d = vascular;
    }
    vascular?.update(dt);
    // The roll runs while both hands stay on them: letting go part way leaves them part way over,
    // and the engine keeps draining the airway at that reduced rate (call/sceneUi.js rollTick).
    sceneUi?.rollTick(dt);
    // What hands are on what: the player's own are drawn here, the partner's work comes back.
    const fg = floorLift?.state.active ? floorLift.handGrip() : null;
    const onPatient = at ? scenePeople.handsOn?.update(dt, { rt: patientRt, sceneUi, events: callEvents, partner, mover, foot, camera: scene.activeCamera,
      cot, holdingCot, cotHandle, wear, carryGrip: apartment?.dragging ? { two: !!partnerPerson } : (fg?.active ? { two: fg.mode === "two", grip: fg.grip, handPhase: fg.handPhase } : null),
      cotLoading: !!cot && cot.state.loadProgress > 0 && cot.state.loadProgress < 1 }) : null;
    if (mover) {
      let work = null;
      if (onPatient && at) {
        const head = scenePeople.patient.joints.Head.getAbsolutePosition();
        const { facing, kneelOff } = scenePeople;
        // Kneel level with the part being worked on, hands on it.
        const along = (facing ?? head.subtract(at)).multiplyByFloats(1, 0, 1).normalize();
        const up = facing ? 0 : Vector3.Dot(onPatient.at.subtract(at), along);
        work = { at: new Vector3(at.x, scenePeople.floorY, at.z).addInPlace(along.scale(up)), along, off: kneelOff,
          hands: onPatient.hands, key: onPatient.key, prefer: onPatient.prefer, compress: onPatient.compress, near: onPatient.near, turn: onPatient.turn };
      }
      const p = foot.active ? foot.position : null;
      work = chairCarry() ?? helpWork() ?? work;
      handsOn = mover.update(dt, { player: p, work, speaking: clock.simTime < partnerTalksUntil });
      partnerHandsOn = !!handsOn;
      if (!p && partner.job) partner.cancel();
    }
    if (fetch?.leg === "last" && handsOn) {
      const q = mover.position, floor = scenePeople.floorY ?? q.y;
      partnerHasMonitor = false; fetch = null; mover.hold(null);
      const spot = clearSpot(scene, new Vector3(q.x, floor + 1, q.z), q.x + (q.x - at.x) * 0.35, q.z + (q.z - at.z) * 0.35, floor);
      monitor.setDown(spot.x, spot.z, floor, at);
      partnerSays(partner.fetched());
      return;
    }
    const r = partner.tick(dt, handsOn);
    // They are pushing now, so your hands come off without a break in the compressions.
    if (partner.compressing && handsOn) sceneUi?.offChest({ quiet: true });
    if (r?.started) callEvents.push({ t: clock.simTime, kind: "procedure", id: "cpr", by: "partner" });
    if (!r) return;
    // The monitor can be moved, or the player can beat them to it, while they work.
    const late = r.failed ? null : sceneJobRefusal(r.taskId);
    if (late) { partnerSays({ say: `${partner.name.toUpperCase()}: "${late}"`, kind: "warn" }); return; }
    partnerSays(r);
    if (r.failed) return;
    const s = patientRt.state;
    if (r.taskId === "attachPulseOx" && s.devices.pulseox) sceneUi.deviceOn("pulseox");
    if (r.taskId === "attachBpCuff" && s.devices.bpcuff) sceneUi.deviceOn("bpcuff");
    if (["leads", "applyPads", "o2"].includes(r.taskId)) partnerSceneJob(r.taskId);
    if (r.taskId === "attachThermo" && s.vitals.Temp) {
      callEvents.push({ t: clock.simTime, kind: "attach", id: "thermometer", by: "partner" });
      sceneUi.heard({ temp: s.vitals.Temp.value });
    }
    if (r.taskId === "vitals") {
      const heard = {};
      for (const [k, key] of [["HR", "pr"], ["RR", "rr"], ["SpO₂", "spo2"], ["BP (R)", "bp"]]) if (s.vitals[k]) heard[key] = s.vitals[k].value;
      sceneUi.heard(heard);
    }
    // The meter's own reading, which crewTask.js wrote into the call's vitals. Without this the
    // partner takes a sugar, says the number out loud, and then cannot answer for it when asked.
    if (r.taskId === "glucoseCheck" && s.vitals.Glu) sceneUi.heard({ glu: s.vitals.Glu.value });
  }
  menu.addProvider((ctx) => {
    if (PATROL || coop || !partner || ctx.self || !ctx.onFoot || !partnerPerson || !ctx.mesh || !isUnder(ctx.mesh, partnerPerson.root)) return [];
    return ctx.distance > 3 ? [{ id: "partner_far", label: "Partner", disabled: true, reason: "Get closer to talk." }] : partnerEntries();
  });
  // At the bay: the report, then the call's own record.
  // Your own notes: N, or "Notes" on your own ring. The screens you report from show them.
  const jot = sceneUi ? createJotPad({ canvas, time: () => clockHM(CALL_HOUR, clock.simTime),
    log: () => monitorLogLines(callEvents, { startHour: CALL_HOUR }) }) : null;
  let jotShownAt = -1;
  ac.signal.addEventListener("abort", () => jot?.dispose());
  on("keydown", (e) => { if (e.code !== "KeyN" || e.repeat || pause.open || talk?.open || transportUi?.screen || voiceCmd?.pending) return; e.preventDefault(); jot?.toggle(); });
  menu.addProvider((ctx) => (jot && ctx.self ? [{ id: "notes", label: "Notes", run: () => jot.show() }] : []));
  menu.addProvider((ctx) => {
    if (!call || !unitStatus || ctx.onFoot || ctx.view !== "cab") return [];
    return [{ id: "cab_unit_status", label: () => `Unit status: ${STATUS_LABELS[unitStatus.current]}`,
      children: () => UNIT_STATUSES.map((id) => ({
        id: `cab_status_${id}`, label: STATUS_LABELS[id],
        ...(NEXT_STATUS[unitStatus.current] === id ? {} : { disabled: true, reason: unitStatusRefusal(unitStatus.current, id) }),
        run: () => pressUnitStatus(id),
      })) }];
  });
  const transportUi = transport && sceneUi ? createTransportUi({
    notes: () => { jot?.close(); return jot?.notes ?? ""; },
    transport, observed: sceneUi.observed, events: callEvents, now: () => clock.simTime,
    // W328: the report is faster at the EMS room desk and scores best there (call/emsDesk.js).
    writePlace: () => deskWritePlace({ seatedAtDesk: emsSeated, inCab: !foot.active }),
    // In a room of its own the report is given at the bedside, once the patient is across.
    ready: () => !cotView || !erRoom() || !transport.state.patientAboard,
    patient: { scen: sc.key, name: sc.name, age: sc.age, sex: sc.sex === "female" ? "woman" : "man", pr: sc.pr, chiefComplaint: staging.complaint },
    impressions: (sc.S.imps ?? []).map((code) => ({ code, label: PI[code].n })), conclude: patientRt.conclude,
    refusalNow: () => ({ capacity: capacity(patientRt.vitals, patientRt.patient), refusing: !!patientRt.refusal?.refusing }),
    note: (text) => sceneUi.note(text.replace(/&/g, "&amp;").replace(/</g, "&lt;")),
    startHour: CALL_HOUR, cad: () => tripLog, partnerName: partnerPerson ? partner?.name ?? null : null,
    greeting: () => greetingFor(readRunMemory(runMemory.state, `ed:${transport?.hospital?.id ?? "hospital"}`), { role: "ed", warmth: repStart.edWarmth }),
    rideAlong: () => rideGuest,
    supervisor: () => (supervisorGuest ? callResult()?.supervisor ?? null : null),
    reputation: () => callResult()?.reputation ?? null,
    // W032 key times, W030 hands-off time, W033 soft objectives: read at the debrief from the
    // call's own record, the protocol file's targets and the state the scene already has.
    onSceneAt: () => patientRt?.state.onSceneAt ?? call?.state.arrivedAt ?? null,
    unitStatus: () => unitStatus?.status() ?? null,
    handsOffS: () => (cardiac?.cpr?.seen ? cardiac.cpr.handsOffS : null),
    softState: () => softStateFrom({
      events: callEvents, report: transport.report ?? "",
      doorsClosed: doors ? ["driver", "passenger", "rearDriver", "rearCurb", "side"].every((id) => !doors.isOpen(id)) : null,
      dependent: staging.dependent ?? null,
    }),
    lifeNow: () => {
      const v = patientRt.vitals;
      return { pulse: hasPulse(v), breathing: (v.rr ?? 0) > 0, reactive: patientRt.pres.pupilReact > 0.1 };
    },
    // The in-browser model grades the radio patch, where the player has one and has it switched on.
    // No state is passed: isLocalAiEnabled falls back to the saved preference, which is the player's
    // own setting, and with no model at all the grade falls back to its deterministic rule.
    judge: (prompt) => judgeWithLocalAi(prompt, null),
    settings, // which way the player looks back over a call (ui/settings.js callReview)
    // The call's grade for the compare view and the locally saved run (call/runHistory.js).
    getGrade: () => { const r = callResult(); return r ? rateCall(r) : null; },
    onSaid: (text) => ppe.said(text), exposures: () => ppe.exposures(),
    // The receiving nurse's voice on the radio, saying the patch back. The squelch of the player's own
    // key letting go is heard whether or not voices are on.
    speak: (line) => {
      senses.radio?.chirp();
      voice?.speaker.say(line, voiceFor(sc.key, "hospital", "female"),
        { who: transport.hospital?.name ?? "Hospital", through: () => senses.radio?.transmission() ?? null });
      radioHeard(line);
    },
  }) : null;

  // W328: the EMS room desk at the hospital. The player walks there on foot, sits down and uses the
  // existing report actions and review. Writing there is faster and scores better (call/emsDesk.js).
  function emsSeatPose() {
    const r = hospitalEms();
    if (!r) return null;
    const s = emsSeat(r.local.ems), d = emsDeskCentre(r.local.ems);
    const seat = r.toW(s.x, s.z), desk = r.toW(d.x, d.z);
    const floor = world.groundAt(seat.x, seat.y, 0) ?? 0;
    return { x: seat.x, y: floor + 1.18, z: seat.y, yaw: Math.atan2(desk.x - seat.x, desk.z - seat.y) };
  }
  function sitAtEmsDesk() {
    const pose = emsSeatPose();
    if (!pose || !foot.active || emsSeated) return false;
    emsSpot = { x: foot.position.x, y: foot.position.y - foot.eyeM, z: foot.position.z, yaw: foot.yaw };
    emsSeated = true;
    foot.setPace(0);
    foot.camera.position.set(pose.x, pose.y, pose.z);
    foot.yaw = pose.yaw; foot.pitch = 0.12; foot.aim();
    say("You sit at the EMS room desk and log in.");
    return true;
  }
  function getUpFromEmsDesk(silent = false) {
    if (!emsSeated) return false;
    emsSeated = false;
    foot.setPace(null);
    const spot = emsSpot; emsSpot = null;
    if (spot) foot.enter(spot, spot.yaw);
    if (!silent) say("You get up from the EMS room desk.");
    return true;
  }
  menu.addProvider((ctx) => {
    if (!hospitalEms()) return [];
    if (emsSeated) {
      if (!ctx.self) return [];
      return [
        ...(transportUi ? [
          { id: "ems_desk_chart", label: "Write the patient care report", run: () => { if (!transportUi.screen) transportUi.openChart(); } },
          { id: "ems_desk_review", label: "Read the call review", run: () => { if (!transportUi.screen) transportUi.openDebrief(); } },
        ] : []),
        { id: "ems_desk_getup", label: "Get up from the desk", run: () => getUpFromEmsDesk() },
      ];
    }
    if (!ctx.self || !ctx.onFoot) return [];
    const r = hospitalEms(), d = emsDeskCentre(r.local.ems), w = r.toW(d.x, d.z);
    if (Math.hypot(foot.position.x - w.x, foot.position.z - w.y) > 2.4) return [];
    return [{ id: "ems_desk_sit", label: "Sit at the EMS room desk", run: sitAtEmsDesk }];
  });

  // W182: the controlled medicine box in the ambulance cabinet: break the seal, count with the
  // partner, waste with a witness, check the sheet, and file a discrepancy report to the supervisor.
  function controlledBoxAction() {
    const witnessName = () => partner?.name ?? "";
    const follow = (r) => {
      if (!r.ok) { say(r.why); return r; }
      setBox(r.box); say(r.text);
      sceneUi?.record("controlledBox", { action: r.action ?? "update", med: r.waste?.med, witness: r.waste?.witness, text: r.text });
      return r;
    };
    return {
      id: "controlled_box", label: () => `Controlled medicine box (${getBox().sealed ? "sealed" : "open"})`,
      children: () => {
        const cur = getBox(), out = [];
        if (cur.sealed) out.push({ id: "controlled_break_seal", label: "Break the seal on the controlled box",
          run: () => follow(breakSeal(getBox())) });
        out.push({ id: "controlled_count", label: witnessName() ? `Count the box with ${witnessName()}` : "Count the box with your partner",
          run: () => follow(countWithPartner(getBox(), { partner: witnessName() })) });
        out.push({ id: "controlled_waste", label: witnessName() ? `Waste a medicine with ${witnessName()} as witness` : "Waste a medicine",
          children: () => CONTROLLED_MEDS.map((m) => ({ id: `controlled_waste_${m.id}`, label: `Waste one ${m.name}`,
            disabled: () => { const now = getBox(); return now.sealed || (now.counts[m.id] ?? 0) <= 0 || !witnessName(); },
            reason: () => { const now = getBox(); return !witnessName() ? "Wasting a controlled medicine needs a witness."
              : now.sealed ? "Break the seal on the controlled box first."
                : `There is no ${m.name.toLowerCase()} left in the controlled box.`; },
            run: () => { const r = wasteControlled(getBox(), m.id, { witness: witnessName() });
              if (r.ok) r.action = "waste"; return follow(r); } })) });
        out.push({ id: "controlled_check", label: "Check the count against the sheet",
          run: () => { const r = checkDiscrepancy(getBox()); if (r.ok) { r.action = "discrepancy"; return follow(r); } say(r.why); return r; } });
        out.push({ id: "controlled_discrepancy", label: "File a discrepancy report to your supervisor",
          children: () => DISCREPANCY_REASONS.map((why, i) => ({ id: `controlled_discrepancy_${i}`, label: why,
            run: () => { const r = fileDiscrepancy(getBox(), { text: why }); if (r.ok) r.action = "discrepancy"; return follow(r); } })) });
        out.push({ id: "controlled_read", label: "Read the controlled medicine record",
          run: () => { const text = controlledLines(getBox()).join(" "); say(text); return text; } });
        return out;
      },
    };
  }
  menu.addProvider((ctx) => {
    if (!ctx.self) return [];
    const nearTruck = !ctx.onFoot || flat(foot.position, chassis.position) < 7;
    return nearTruck ? [controlledBoxAction()] : [];
  });

  // W333: separate short reports filed apart from the patient care report (call/crewReports.js).
  menu.addProvider((ctx) => {
    if (!ctx.self || !transportUi) return [];
    return [{ id: "crew_reports", label: "File a crew report",
      children: () => CREW_REPORT_KINDS.map((k) => ({ id: `crew_report_${k}`, label: CREW_REPORT_TITLES[k],
        run: () => { if (!transportUi.screen) transportUi.openCrewReport(k); } })) }];
  });

  // The dispatch radio (../../dispatch/radio/): the page, the crew's own transmissions and what
  // dispatch says back, all filed with the call's incident. X, or "Radio dispatch" on your own ring.
  // Medical control on the same radio (../call/medicalControl.js): the case's base hospital order,
  // and requests the Northwood protocol and scope files judge.
  const medcon = sceneUi ? createMedicalControl({
    level: () => LEVELS[signedLevel() ?? "paramedic"].n, scope: activeScope, order: patientRt.baseOrder,
    context: () => knownContext({ state: patientRt.state, observed: sceneUi.observed(), now: clock.simTime,
      signs: patientRt.state.onSceneAt == null ? null : signsInLight(patientRt.pres.signs, seesColor()),
      pulse: sceneUi.events.findLast((e) => e.kind === "finding" && e.what === "pulse") }),
    // As in 2D, only the case's own findings count: its probes' evidence lines and its history.
    evidence: () => callEvents.filter((e) => e.kind === "finding").flatMap((e) => {
      if (String(e.what).startsWith("history:")) return [e.text];
      const out = sc.S.probes?.[e.what]?.(patientRt.state);
      return out?.evid ? [out.evid] : [];
    }),
    flag: (name) => { patientRt.state[name] = 1; },
    record: (kind, extra) => callEvents.push({ t: clock.simTime, kind, ...extra }),
    onLine: (line) => {
      say(`Medical control: "${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}"`);
      voice?.speaker.say(line, voiceFor(sc.key, "hospital", "female"), { who: "Medical control", through: () => senses.radio?.transmission() ?? null });
      radioHeard(line);
    },
  }) : null;
  fieldRadio = call && transport && !PATROL ? createCallRadio({
    map: MAP, incident, scen: SCEN_KEY, scenario: sc.S, address: MAP.callAddress, police, backup, medcon, startHour: CALL_HOUR,
    traumaAlert: {
      available: () => transport.canCallTraumaAlert(clock.simTime),
      call: (t) => {
        const alert = transport.callTraumaAlert(t);
        if (!alert) return false;
        const text = `Trauma alert called at ${transport.hospital.name}.`;
        callEvents.push({ t, kind: "traumaAlert", hospital: transport.hospital.name, label: alert.label, text });
        say(text);
        return true;
      },
    },
    state: () => ({ call: call.state.phase, transport: transport.state.phase }),
    scene: () => radioScene({
      events: sceneUi?.events, observed: sceneUi?.observed(), signs: patientRt?.pres?.signs,
      vitals: patientRt?.vitals, state: patientRt?.state, pulse: patientRt ? hasPulse(patientRt.vitals) : null,
    }),
    onLine: (line) => {
      say(`Dispatch: "${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}"`);
      voice?.speaker.say(line, voiceFor(sc.key, "dispatch", "female"), { who: "Dispatch", through: () => senses.radio?.transmission() ?? null });
      radioHabits?.record({ source: "dispatch", kind: "dispatchLine", text: line, t: clock.simTime });
      radioHeard(line);
    },
  }) : null;
  // A partner who hates having their radio answered for them notices when the player keys it.
  if (fieldRadio) {
    const radioSay = fieldRadio.say.bind(fieldRadio), radioSend = fieldRadio.send.bind(fieldRadio);
    fieldRadio.say = (text) => { const ok = radioSay(text); if (ok) { partnerPeeve("answerRadio"); radioHabits?.record({ source: "dispatchRadio", kind: "say", text, t: clock.simTime }); } return ok; };
    fieldRadio.send = (id) => {
      const opt = fieldRadio.options?.().find((o) => o.id === id);
      const ok = radioSend(id);
      if (ok) { partnerPeeve("answerRadio"); radioHabits?.record({ source: "dispatchRadio", kind: "send", choice: id, text: opt?.label ?? id, t: clock.simTime }); }
      return ok;
    };
  }
  const fieldPanel = fieldRadio ? createRadioPanel({ radio: fieldRadio, mic, micOn: () => ai.get().mic, canvas, clock: (t) => clockHM(CALL_HOUR, t) }) : null;
  // Putting the radio away never needs a hand.
  on("keydown", (e) => { if (e.code === "KeyX" && !e.repeat && !pause.open && !talk?.open && !transportUi?.screen && fieldPanel && (fieldPanel.open || handForRadio())) fieldPanel.toggle(); });
  menu.addProvider((ctx) => (fieldPanel && ctx.self && fieldRadio.incidentId
    ? [{ id: "dispatch_radio", label: "Radio dispatch", run: () => { if (handForRadio()) fieldPanel.show(); } }] : []));

  // A PATROL call: the volunteer starts on foot a short walk out with the backpack on, and
  // the county unit leaves quarters so it pulls up the drawn time after they reach the patient.
  const patrol = PATROL && !BYSTANDER && call ? createPatrolResponse({ log: call.log }) : null;
  if (patrol) {
    const start = patrolStart(MAP, MAP.callAddress);
    foot.enter({ x: start.x, z: start.z }, start.yaw);
    // A patrol responder walks in with what one person can carry: the airway bag on the back and
    // the drug box in a hand. The trauma bag stays with the truck, which is the choice this makes
    // for them because they never had the truck to choose from.
    for (const k of ["airway", "drug"]) kits.get(k)?.carry();
    // The county crew drives with the player out of the cab: the seated figure moves to the wheel.
    if (partnerPerson) partnerPerson.root.position.x = -0.46;
  }
  const curb = patrol ? curbStop(MAP, MAP.callAddress) : null;
  // Chapter 1's coaching cards over a 3D PATROL call. The layer hides itself while the ring or
  // another panel is up, and sits at the top-left, away from the patient and the ring.
  const ch1Cards = call && PATROL && !BYSTANDER ? createCh1Cards() : null;
  const emsRoute = () => { const poly = routeTo(curb.node, null); return poly ? endAtCurb(poly, curb) : null; };
  const emsStuck = createStuckWatch(); // the crew walk the rest if the truck cannot get there
  const patrolHooks = patrol && {
    onScene: () => call.state.phase === "onScene",
    etaS: () => { const poly = emsRoute(); return poly ? emsEtaS(poly.len) : null; },
    roll: () => {
      const poly = emsRoute();
      if (!poly) return;
      if (controls && !controls.state.lights) controls.press("LIGHTS");
      if (controls && controls.state.siren === "OFF") controls.press("WAIL");
      partnerDriver = createPartnerDriver(poly); partnerDest = "scene";
    },
    arrived: () => {
      if (!partnerDriver) return false;
      const done = partnerDriver.isDone()
        || emsStuck(clock.simTime, veh.forwardSpeed(), Math.hypot(chassis.position.x - curb.x, chassis.position.z - curb.y));
      if (done) { partnerDriver = null; partnerDest = null; if (controls && controls.state.siren !== "OFF") controls.press(controls.state.siren); }
      return done;
    },
  };

  // ?onscene: dispatched and arrived, the crew in the flat with their bags, the truck at the curb.
  // A bystander starts the same way, with no dispatch in the log and no kit set down.
  if ((ON_SCENE || BYSTANDER) && call) {
    call.dispatchNow(0);
    call.arriveNow(0);
    if (BYSTANDER) call.log.splice(0, call.log.length, { t: 0, text: sc.S.bystanders });
    const q = apartment?.patient;
    const spots = q ? onSceneSpots(walkUp.plan, q.floor, q.local, sc.staging.room) : null;
    if (spots) {
      const at = (p) => walkUp.worldAt(p.x, p.z, q.floor);
      const pt = at(q.local), me = at(spots.player);
      // The front door, the patient's room and the street door stand open, as the crew left them.
      for (const d of walkUp.doors()) {
        const def = walkUp.plan.doors.find((x) => x.id === d.id);
        if (d.id !== "apt2a" && def?.room !== sc.staging.room) continue;
        walkUp.setDoor(d.id, true); apartment.setDoor?.(d.id, true);
      }
      if (MAP.callAddress) world.doors.openBuilding(MAP.callAddress);
      // On foot, facing the patient and looking down at them.
      foot.enter({ x: me.x, y: me.y, z: me.z }, Math.atan2(pt.x - me.x, pt.z - me.z));
      foot.pitch = -Math.atan2(1.4, Math.hypot(pt.x - me.x, pt.z - me.z));
      foot.aim();
      const mine = at(spots.monitor);
      monitor?.setDown(mine.x, mine.z, mine.y, pt);
      let i = 0;
      for (const bag of kits.values()) { const b = at(spots.bags[i++]); bag.setDown(b.x, b.z, b.y); }
      mover?.join(at(spots.partner), pt);
    } else if (scenePeople.crew) {
      // A call somewhere else: the place says where the crew stand.
      const { patient: pt, player: me, partner: mate, monitor: mine, bags, lookY } = scenePeople.crew;
      if (MAP.callAddress) world.doors.openBuilding(MAP.callAddress);
      foot.enter({ x: me.x, y: me.y, z: me.z }, Math.atan2(pt.x - me.x, pt.z - me.z));
      foot.pitch = -Math.atan2(me.y + foot.eyeM - lookY, Math.hypot(pt.x - me.x, pt.z - me.z));
      foot.aim();
      if (!BYSTANDER) {
        monitor?.setDown(mine.x, mine.z, mine.y, pt);
        let i = 0;
        for (const bag of kits.values()) { const b = bags[i++]; bag.setDown(b.x, b.z, b.y); }
        mover?.join(mate, pt);
      }
    }
  }

  // People at places: shop clerks, hospital staff, station crews, somebody at home (../people/placePeople.js).
  const places = world ? createPlacePeople(scene, world, { skip: [MAP.callAddress], hour: CALL_HOUR, seed: SEED }) : null;
  // W192: the scene ring. Every job uses the existing road, crowd and bystander systems, and
  // each result goes to the scene feed and the call's own record for the handoff and review.
  let sceneWorkView = null;
  if (sceneWork) {
    sceneWorkView = createSceneWorkView(scene);
    const scenePoint = () => {
      const pt = scenePeople.patient?.root.getAbsolutePosition();
      return pt ? { x: pt.x, y: pt.y, z: pt.z } : { x: chassis.position.x, y: chassis.position.y, z: chassis.position.z };
    };
    const crowdPeople = () => (crowd?.walkers ?? []).map((w, i) => {
      const p = scenePoint();
      return { id: `p${i}`, who: "A bystander", temper: TEMPERS[i % TEMPERS.length], wary: townWary,
        trust: w.life?.trust?.ems ?? 0.5, risk: w.life?.riskTolerance ?? 0.5, distance: Math.hypot(w.x - p.x, w.z - p.z) };
    });
    const runSW = (r) => {
      if (!r?.ok && r?.text) say(r.text);
      sceneWorkView?.sync(sceneWork.state, scenePoint(), { x: chassis.position.x, z: chassis.position.z });
      return r;
    };
    menu.addProvider((ctx) => {
      if (!ctx.self || !ctx.onFoot || !call || call.state.phase === "available" || PATROL) return [];
      return [
        { id: "scene_perimeter", label: sceneWork.state.perimeter ? "Take the perimeter down" : "Set up a perimeter",
          run: () => runSW(sceneWork.setPerimeter(!sceneWork.state.perimeter)) },
        { id: "scene_divert", label: "Divert traffic around the block", run: () => runSW(sceneWork.divertTraffic()) },
        { id: "scene_roadblock", label: "Set a roadblock on the street", run: () => runSW(sceneWork.setRoadblock()) },
        { id: "scene_crowd_back", label: "Keep the crowd back", run: () => runSW(sceneWork.orderCrowd(crowdPeople(), "back")) },
        { id: "scene_crowd_move", label: "Move the crowd back from the patient", run: () => runSW(sceneWork.orderCrowd(crowdPeople(), "move")) },
        { id: "scene_witness", label: "Ask a witness what they saw",
          run: () => {
            const who = thirdParty?.label ?? staging.bystander?.label ?? "witness";
            const sighting = String(sc.S?.bystanders ?? "They went down before we got here.").replace(/\s+/g, " ").trim();
            return runSW(sceneWork.interviewWitness({ who, sighting }));
          } },
        { id: "scene_evacuate", label: "Have the building evacuated",
          run: () => runSW(sceneWork.orderBuilding("evacuate", { people: Array.isArray(places?.people) ? places.people.length : 0 })) },
        { id: "scene_shelter", label: "Have the building sheltered in place",
          run: () => runSW(sceneWork.orderBuilding("shelter", { people: Array.isArray(places?.people) ? places.people.length : 0 })) },
        { id: "scene_escort_in", label: "Escort another ambulance in",
          run: () => { if (backup.ambulance && backup.ambulance.state.phase === "none") backup.ambulance.request(clock.simTime); return runSW(sceneWork.escort("in")); } },
        { id: "scene_escort_out", label: "Escort the ambulance out", run: () => runSW(sceneWork.escort("out")) },
        { id: "scene_access_route", label: "Point out the access route", run: () => runSW(sceneWork.pointAccessRoute()) },
        { id: "scene_reopen_road", label: "Reopen the road", run: () => runSW(sceneWork.reopenRoad()) },
      ];
    });
  }

  // W285/W287/W300/W322: station and scene housekeeping actions on the ring.
  if (shore) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !shore.plugged) return [];
    return [{ id: "shore_unplug", label: "Unplug the shore power cord",
      run: () => { const r = shore.unplug(); if (r.text) say(r.text); } }];
  });
  if (roadShield) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !call || call.state.phase === "available" || PATROL || !roadShield.state.road) return [];
    const st = roadShield.state, out = [];
    if (st.position !== "shield") out.push({ id: "scene_park_shield", label: "Park the rig between the traffic and the patient",
      run: () => { const r = roadShield.park("shield"); if (!r.ok && r.text) say(r.text); } });
    if (st.position !== "kerb") out.push({ id: "scene_park_kerb", label: "Park the rig tight to the kerb beside the scene",
      run: () => { const r = roadShield.park("kerb"); if (!r.ok && r.text) say(r.text); } });
    if (!st.wheelsTurned) out.push({ id: "scene_wheels_away", label: "Turn the front wheels away from traffic",
      run: () => { const r = roadShield.turnWheels(); if (!r.ok && r.text) say(r.text); } });
    if (!st.vestOn) out.push({ id: "scene_vis_vest", label: "Put on the hi-vis vest",
      run: () => { const r = roadShield.putOnVest(); if (!r.ok && r.text) say(r.text); } });
    return out;
  });
  if (lastLook) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !call || call.state.phase === "available" || PATROL) return [];
    if (!lastLookPresent().length) return [];
    return [{ id: "scene_last_look", label: "Walk the scene for a last look", run: doLastLook }];
  });
  if (lineGather) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !call || call.state.phase === "available" || PATROL) return [];
    if (lineGather.snag) return [{ id: "lines_free", label: "Free the snagged line",
      run: () => { const r = lineGather.freeSnag(); if (!r.ok) say(r.text); } }];
    const lines = patientLines();
    if (!lines.length || lines.every((l) => lineGather.gatheredIds.includes(l.id))) return [];
    return [{ id: "lines_gather", label: "Gather the lines before moving",
      run: () => { const r = lineGather.gather(lines); if (!r.ok) say(r.text); } }];
  });
  // W294/W296/W299/W323: hazards once noticed, room noise, blocked paths and lifting the cot.
  if (sceneHazards || sceneNoise || sceneClutter || sceneCotGround) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !call || call.state.phase === "available" || PATROL) return [];
    const out = [];
    if (sceneHazards) for (const h of sceneHazards.hazards) {
      if (!h.spotted || h.fixed) continue;
      out.push({ id: `scene_fix_${h.id}`, label: h.label,
        run: () => shortAct(`scene_fix_${h.id}`, () => { const r = sceneHazards.fix(h.id); if (!r.ok) say(r.text); }) });
    }
    if (sceneNoise?.present) {
      const st = sceneNoise.state;
      if (st.on) out.push({ id: "scene_noise_off", label: sceneNoise.source.off,
        run: () => shortAct("scene_noise_off", () => { const r = sceneNoise.turnOff(); if (!r.ok) say(r.text); }) });
      if (sceneNoise.family && !st.toldOff) out.push({ id: "scene_noise_told", label: "Tell them to leave it off",
        run: () => shortAct("scene_noise_told", () => { const r = sceneNoise.tellLeaveOff(); if (!r.ok) say(r.text); }) });
    }
    if (sceneClutter) for (const q of sceneClutter.items) {
      if (q.cleared) continue;
      if (q.needsTwo && !q.helperCalled) {
        out.push({ id: `clutter_call_${q.id}`, label: `Call your partner over to help with ${q.label}`,
          run: () => shortAct(`clutter_call_${q.id}`, () => { const r = sceneClutter.callPartner(q.id); if (!r.ok) say(r.text); }) });
      } else {
        out.push({ id: `clutter_move_${q.id}`, label: q.actionLabel,
          run: () => shortAct(`clutter_move_${q.id}`, () => {
            const r = sceneClutter.move(q.id, { partner: q.helperCalled });
            if (!r.ok) say(r.text); else sceneClutterView?.sync(sceneClutter.state);
          }) });
      }
    }
    if (sceneCotGround && cot?.state.site === "ground" && !cotView?.host.parent
      && (sceneCotGround.lifted || cotNear(foot.position, 3))) {
      out.push({ id: "cot_lift_ground", label: sceneCotGround.lifted ? "Set the cot back down" : "Lift the cot over the curb",
        run: () => shortAct("cot_lift_ground", () => {
          const on = sceneCotGround.setLifted(!sceneCotGround.lifted);
          say(on ? "You lift and lean the cot over the edge." : "You set the cot back down on its wheels.");
        }) });
    }
    return out;
  });
  // W293: ask the family to put the pet in another room so it is out from underfoot.
  if (pet) menu.addProvider((ctx) => {
    if (!ctx.self || !ctx.onFoot || !call || call.state.phase === "available" || PATROL) return [];
    if (!pet.canAskFamily()) return [];
    return [{ id: "pet_put_away", label: `Ask the family to put the ${pet.state.kind} in another room`,
      run: () => { const r = pet.askFamily(); if (!r.ok) say(r.text); } }];
  });
  function stepSceneRealism() {
    if (sceneNoise) sceneNoise.update(clock.simTime);
    if (!call || call.state.phase === "available" || PATROL || !foot.active) return;
    const pt = scenePeople.patient?.root.getAbsolutePosition?.() ?? null;
    if (sceneHazards && pt) {
      sceneHazards.hazards.forEach((h, i) => {
        if (h.spotted || h.fixed) return;
        const p = { x: pt.x + (i ? -0.9 : 0.9), z: pt.z + (i ? 0.4 : -0.3) };
        if (Math.hypot(foot.position.x - p.x, foot.position.z - p.z) <= SPOT_RANGE_M) sceneHazards.spot(h.id);
      });
    }
    if (sceneClutter) for (const q of sceneClutter.items) {
      if (q.discovered || q.cleared) continue;
      if (Math.hypot(foot.position.x - q.x, foot.position.z - q.z) <= 4.5) sceneClutter.discover(q.id);
    }
  }

  // Escape pauses; render distance is how far out the city is drawn.
  let ambient = null, ownAudio = null;
  const audioOn = () => controls?.audioCtx ?? ownAudio;
  let soundOn = false;
  function startSound() {
    if (soundOn) return;
    soundOn = true;
    controls?.audioStart();
    const ctx = controls?.audioCtx ?? (ownAudio = new AudioContext());
    senses.start(ctx);
    ambient = createAmbient(ctx, ...senses.ambientOut());
    ambient.setVolume(ambientGain(settings.get()));
    rail?.startSound(ctx, senses.ambientOut()[0]); rail?.setVolume(ambientGain(settings.get()));
    // Through the mixer's ambience bus, like the street bed, so it dips under speech with it.
    if (walkUp) { roomTone = createRoomTone(ctx, senses.ambientOut()[0] ?? ctx.destination); roomTone.setVolume(ambientGain(settings.get())); }
  }
  on("keydown", startSound, { once: true });
  let quality = settings.get().graphicsQuality, autoLower = settings.get().autoLowerGraphics;
  let graphicContent = settings.get().graphicContent;
  settings.subscribe((v) => {
    if (v.graphicsQuality !== quality) look.setQuality((quality = v.graphicsQuality));
    if (v.autoLowerGraphics !== autoLower) look.setAutoLower((autoLower = v.autoLowerGraphics));
    if (v.graphicContent !== graphicContent) {
      graphicContent = v.graphicContent;
      spent.setGraphicContent(graphicContent);
      trauma?.setGraphicContent(graphicContent);
    }
  });
  // The weather's grip and the call speed (the look and sound of the weather are immersion.js's).
  settings.subscribe((v) => { patientRt?.setSpeed(v.callSpeed); });
  settings.subscribe((v) => { controls?.setVolume(sirenGain(v)); ambient?.setVolume(ambientGain(v)); rail?.setVolume(ambientGain(v)); roomTone?.setVolume(ambientGain(v)); if (hud) scaleText(hud, v); });
  controls?.setVolume(sirenGain(settings.get()));
  // Any page's HUD box, the dev pages' included, so the touch layout (../ui/touchControls.js) can
  // lift it off the stick and buttons.
  if (hud) { hud.dataset.callHud = ""; scaleText(hud, settings.get()); }
  // What the call knows when it ends, for the shift's score (shift/shiftScore.js) or a life shift's
  // QA review. The leave from the pause menu passes nothing: that call was not finished.
  function callResult() {
    if (!patientRt) return null;
    const verdict = transportUi?.verdict ?? patientRt.conclude(transportUi?.impression ?? null);
    const kinds = (k) => callEvents.filter((e) => e.kind === k);
    const disp = kinds("disposition");
    // What the partner, ED staff, the patient and any neighbor remember from this call. Only what
    // happened in their sight is passed in; the record is plain state and rides with the call save.
    if (!memoryRecorded) {
      memoryRecorded = true;
      const student = studentNow();
      if (student.riding) { const patch = studentCallPatch(student); if (patch) shift?.set(patch); }
      const outcome = outcomeOf({ abandoned: !!abandonInfo, died: !!verdict?.died || transportUi?.disposition === "deceased",
        refusal: !!(transport?.state?.refusal?.refusal || patientRt.refusal?.refusing), saved: !!verdict?.correct, rough: kinds("safety").length > 0 });
      const at = clock.simTime, asked = transportUi?.bayAsked ?? [];
      const answered = asked.filter((q) => q.answer && String(q.answer).trim()).length;
      // W319: what happened on this call drifts the partner's mood, and the mood is kept with the run.
      const moodEvents = moodEventsForCall({ outcome, rough: kinds("safety").length > 0, ignored: asked.length > 0 && answered === 0 });
      partnerMood = driftMood(applyMoodEvents(partnerMood, moodEvents), 0);
      partnerMood.calls = (partnerMood.calls ?? 0) + 1;
      partnerMood.lastCallOutcome = outcome;
      patientRt.state.partnerMood = partnerMood;
      const detail = call ? `The call at ${MAP.callAddress ?? "the address"}.` : null;
      // Each record is gated on that person being there to see it: no NPC recalls what happened
      // out of their sight. A patient who was not awake and a neighbor who was not present are skipped.
      if (partner) recordMemory(runMemory.state, "partner", { role: "partner", outcome,
        listened: partnerOrders > 0, detail, at });
      if (knownPerson || patientRt.vitals?._cons === "awake") recordMemory(runMemory.state, `patient:${sc.key}`, { role: "patient", outcome,
        listened: answered > 0, detail: "I remember the crew from my call.", at });
      // Whoever called remembers this crew. Per-service entries show which service treated them how.
      recordMemory(runMemory.state, callerMemId, { role: callerLabel, outcome, service: "ems",
        listened: answered > 0, brushed: asked.length > 0 && answered === 0,
        detail: callerLabel === "neighbor" ? "I saw the crew at my neighbor's place." : "I called the crew.", at });
      if (kinds("fireJob").some((e) => e.phase === "start")) recordMemory(runMemory.state, callerMemId, { role: callerLabel, outcome, service: "fire",
        listened: answered > 0, brushed: asked.length > 0 && answered === 0, at });
      if (police?.state?.phase === "here" || police?.state?.phase === "secure") recordMemory(runMemory.state, callerMemId, { role: callerLabel,
        outcome: police?.unsafe ? "rough" : outcome, service: "police", at });
      if (transport?.hospital?.id && (transport.report || transport.state?.onBedAt != null)) recordMemory(runMemory.state, `ed:${transport.hospital.id}`, { role: "ed", outcome,
        listened: answered > 0, brushed: asked.length > 0 && answered === 0,
        detail: transport.report ? String(transport.report).slice(0, 80) : null, at });
      patientRt.state[RUN_MEMORY_FIELD] = runMemory.state;
    }
    const dispositionAt = disp.length ? Math.max(...disp.map((e) => e.t ?? 0)) : null;
    // W300: gear still down at the scene when the crew leaves goes on the record, and the patient's
    // collected belongings go with them to the hospital. Settled once per call.
    let leftBehind = [];
    let belongings = [];
    if (lastLook && !lastLookSettled) {
      lastLookSettled = true;
      const ll = lastLook.assess(lastLookPresent());
      leftBehind = ll.leftGear;
      if (leftBehind.length) {
        const names = leftBehind.map((id) => (id === "monitor" ? "the monitor" : bagName(id).toLowerCase()));
        callEvents.push({ t: clock.simTime, kind: "equipmentLeft", items: leftBehind,
          text: `Left at the scene: ${names.join(", ")}.` });
      }
      const transported = !!(transport?.state?.patientAboard || transport?.state?.departedAt != null);
      if (transported) belongings = lastLook.carriedPersonal();
    }
    const roadSafety = roadShield ? roadShield.finalize() : null;
    const hazardReview = sceneHazards ? sceneHazards.finalize() : null;
    const noiseReview = sceneNoise ? sceneNoise.review() : null;
    const clutterReview = sceneClutter ? sceneClutter.finalize() : null;
    const groundReview = sceneCotGround ? sceneCotGround.review() : null;
    // W313: the radio habits of this call, scored on the same record as the radio report.
    const attended = call?.state?.arrivedAt != null || patientRt?.state?.onSceneAt != null;
    const habitReview = radioHabits ? radioHabits.review({ attended }) : null;
    if (habitReview && !habitEventPushed) {
      habitEventPushed = true;
      if (habitReview.faults.length) callEvents.push({ t: clock.simTime, kind: "radioHabits",
        score: habitReview.score, faults: habitReview.faults, gaps: habitReview.gaps,
        text: `Radio habits: ${habitReview.gaps.join("; ")}.` });
    }
    // W327: the linen and stock state the call started with.
    const supplyStart = rigStart ?? rigSupply.startFaults();
    if (patientComfort) for (const ev of patientComfort.finish(clock.simTime)) comfortNote(ev);
    const baseResult = {
      scen: sc.key, title: sc.name, complaint: staging.complaint, kind: patrol ? "patrol" : "ems",
      highAcuity: (sc.S.imps ?? []).some((code) => PI[code]?.base), // as the 2D game marks a call
      impression: transportUi?.impression ?? null, correct: !!verdict?.correct, died: !!verdict?.died || transportUi?.disposition === "deceased", truth: verdict?.truth ?? null,
      vitals: { ...patientRt.vitals }, measured: Object.keys(sceneUi?.observed() ?? {}),
      handoff: !!transport?.report, findings: kinds("finding").length,
      testimony: testimony?.report() ?? null,
      rideAlong: rideGuest ? { id: rideGuest.id, label: rideGuest.label, line: rideAlongNote(rideGuest) } : null,
      // The weather hazard while the call ran, its world effects and its plain review sentence.
      weather: riskPanel ? { ...senses.hazardState(), next: senses.nextWeatherKind(),
        review: weatherReviewLine(senses.hazardState(), call?.state.arrivedAt != null ? Math.max(0, clock.simTime - call.state.arrivedAt) : 0) } : null,
      probation: probation?.active ? { jobId: probation.jobId, witness: probationWitness(), done: probationDoneSkills(callEvents) } : null,
      partnerMorale: moraleNow(),
      handoffScore: transportUi?.handoffScore ?? null,   // against what mattered (call/handoffScore.js)
      disposition: transportUi?.disposition ?? null,     // ended on scene, with nobody transported
      sceneForm: transportUi?.sceneReview ? { score: transportUi.sceneReview.score, alive: !!transportUi.sceneReview.alive } : null,
      // What the receiving team asked back and how much of it got no answer (call/transportUi.js).
      bayAsked: transportUi?.bayAsked ?? null,
      // W333: separate crew reports filed apart from the patient care report.
      crewReports: transportUi?.crewReports ?? [],
      // W182: the controlled medicine box as the crew review and supervisor report read it.
      controlledBox: getBox(),
      // Somebody got hurt on this scene. The score reads it as a safety failure, and whether the
      // hands were gloved changes how hard (shift/shiftScore.js). The sticks are call/scenePpe.js's,
      // the one place anything gets through to the crew.
      stuck: ppe.exposures().map((x) => ({ what: x.what, gloved: !!x.gloved, washed: x.washedAt != null, reported: x.reportedAt != null })),
      // W287: the road scene's parking, wheels and vest review, read by the shift score.
      sceneSafety: roadSafety,
      // W294/W296/W299/W323: hazards noticed and fixed, room noise and the quiet exam, blocked
      // paths moved, and each cot ground problem with whether the cot was lifted.
      sceneHazards: hazardReview, sceneNoise: noiseReview, sceneClutter: clutterReview, cotGround: groundReview,
      // W300: gear left at the scene and the patient's belongings that went with them.
      leftBehind, belongings,
      // W293: the pet on the scene and whether it was moved to another room.
      pet: pet ? pet.summary() : null,
      // W313: the radio habits review; W327: the linen and stock the call started with.
      radioHabits: habitReview,
      rigSupply: supplyStart,
      // The radio patch and its grade, which the shift score weighs (shift/shiftScore.js). Null when
      // nothing was called ahead, which is what the score marks.
      radio: transportUi?.radioGrade ?? null,
      // The chart's own score, from the audit of it against the record, so the shift score can
      // weigh the written record beside the spoken patch (call/careReport.js).
      chart: transportUi?.chartReview ? { score: chartScore(transportUi.chartReview, transportUi.chartPlace),
        place: transportUi.chartPlace ?? "hallway", seconds: transportUi.chartSeconds ?? null } : null,
      // W261: a regular needle from an ampule, or an unlabelled syringe given (call/medicinePrep.js).
      medFaults: [...new Set(kinds("medFault").map((e) => e.fault).filter(Boolean))],
      treatments: [...kinds("dose"), ...kinds("procedure")].map((e) => e.id),
      known: knownPerson ? { relation: knownPerson.id, label: knownPerson.label, tone: knownPerson.tone, line: knownPerson.review } : null,
      usedStock: [...new Set(callEvents.map(itemUsed).filter(Boolean))],
      treatmentRefusals: kinds("treatmentRefusal").map((e) => e.label ?? e.action ?? e.id),
      patientBehavior: patientActions?.summary ?? null,
      patientComfort: patientComfort?.summary ?? null,
      patientFear: sceneUi?.fearSummary?.() ?? null,
      gear: gearK.summary(),
      times: transport?.times() ?? {}, minutes: Math.round(clock.simTime / 60), unitStatus: unitStatus?.status() ?? null,
      // The daily call's key times (call/dailyCall.js): dispatch, first contact, scene and hospital.
      dispatchedAt: call?.state.dispatchedAt ?? null,
      firstContactAt: firstContact(callEvents),
      arrivedAt: call?.state.arrivedAt ?? patientRt?.state.onSceneAt ?? null,
      leftAt: transport?.state.departedAt ?? dispositionAt ?? null,
      hospitalAt: transport?.state.arrivedAt ?? null,
      // A player who reviews calls as a story is not shown a grade between them (shift/shiftPanel.js).
      review: transportUi?.reviewStyle ?? settings.get().callReview,
    };
    const result = abandonInfo
      ? abandonPatch(baseResult, { at: abandonInfo.at, phase: abandonInfo.phase })
      : baseResult;
    result.outcomeText = outcomeSummary(result);
    if (!reputationRecorded) {
      reputationRecorded = true;
      recordReputation(runMemory.state, reputationDeltaForCall(result, rateCall(result)));
      keepReputation(runMemory.state.reputation);
      patientRt.state[RUN_MEMORY_FIELD] = runMemory.state;
    }
    result.reputation = reputationSummary(runMemory.state);
    result.supervisorStrict = repStart.supervisorStrict;
    if (supervisorGuest) result.supervisor = supervisorEvaluation(result);
    return result;
  }
  // W115: leaving before the call is closed is an explicit abandon with its own confirmation.
  // It writes the dispatch note, records the result and lets the rating and reputation follow.
  function abandonCall() {
    if (!call || !patientRt || callOver || transport?.state.phase === "cleared") return null;
    returnGearAtCallEnd();
    abandonInfo = { at: clock.simTime, phase: call.state.phase };
    const noteText = abandonNote();
    call.log.push({ t: clock.simTime, text: noteText });
    callEvents.push({ t: clock.simTime, kind: "abandon", phase: call.state.phase, text: noteText });
    recordCall("abandon", { phase: call.state.phase });
    callOver = true;
    const result = callResult();
    guard.release();
    (onLeave ?? (() => location.assign("/")))(result);
    return result;
  }
  const pause = createPauseMenu({ settings, ai, signal: ac.signal, showKeys: true,
    report: () => buildBugReport({ where: sc ? `Call: ${sc.name} (${sc.key}), ${Math.round(clock.simTime / 60)} min in` : "3D, no call",
      lines: recentLines(call?.log, callEvents), engine, settings: settings.get() }),
    onLeave: (...args) => { guard.release(); (onLeave ?? (() => location.assign("/")))(...args); },
    onAbandon: call && patientRt ? abandonCall : null,
    abandonNote: "This call will be recorded as abandoned. Dispatch gets a note, the call scores as unfinished, and your reputation drops.",
    onPause: (v) => { keys.clear(); const a = audioOn(); if (v) { a?.suspend(); voice?.suspend(); } else { a?.resume(); voice?.resume(); } sceneUi?.pauseSound(v); },
    onDistance: () => { streamAcc = 1; } });
  paused = () => pause.open || !!readinessPanel?.open || !!shelves?.open || !!bagPanel?.open || !!extricationPanel?.open || !!fluidPanel?.open || !!testimonyPanel?.open || !!riskPanel?.open || !!patrolActionsPanel?.open || !!referencePanel?.open || !!gearBoard?.open || !!board?.open || !!refusalPrompt?.open || !!patientAnswerPrompt?.open;
  on("keydown", (e) => { if (e.code === FLASHLIGHT_KEY && !e.repeat && !pause.open && !talk?.open && !transportUi?.screen && !menu.isOpen) playerLight.toggle(); });
  const minimap = world ? createMinimap(world.roads) : null;
  const callNotesPanel = createCallNotesPanel({ signal: ac.signal });
  const patientCard = patientRt && sc.name ? createPatientCard({ signal: ac.signal }) : null;
  // The first-call tutorial card (../ui/tutorial.js): keyboard only, and not for a volunteer's walk-in.
  const tutorial = call && !PATROL && !touch && !GUEST ? createTutorial({ settings }) : null;
  // Hints for a new player on the first call (../ui/firstHints.js): click the view to look around,
  // and P to answer the call. Each goes away once used and neither takes the pointer.
  const firstHints = createFirstHints({ canvas });
  // Phones and tablets (../ui/touchControls.js). The buttons send the keys above; only the
  // stick, the look drag and the menu are wired here.
  const HANDS = { naloxone: () => nasal, bvm: () => mask, adjunct: () => adjunct, suction: () => suction, oxygen: () => oxygen, fingerstick: () => stick, aspirin: () => pills, nitro: () => nitro, epi: () => epi, trauma: () => trauma, ecg12: () => ecg12?.hands, vascular: () => vascular };
  radioBusy = () => radioHandsBusy({ hands: sceneUi?.hands, bagging: !!sceneUi?.bagging, dragging: !!apartment?.dragging, sliding: !!bayMove?.moving,
    holdingCot, examining: examHands.active, session: Object.values(HANDS).some((get) => get()?.active) });
  const openMenu = (self) => {
    if (menu.isOpen) { menu.close(); return; }
    if (!openInteraction(self, { held: false })) say(self ? "Nothing to do from here." : "Nothing there to use.");
  };
  /** What the player is doing, which decides the touch and controller buttons (../ui/touchMap.js). */
  const inputContext = () => {
    const h = sceneUi?.hands;
    return {
      blocked: pause.open || !!readinessPanel?.open || !!shelves?.open || !!bagPanel?.open || !!extricationPanel?.open || !!fluidPanel?.open || !!testimonyPanel?.open || !!riskPanel?.open || !!patrolActionsPanel?.open || !!referencePanel?.open || !!gearBoard?.open || !!board?.open || !!talk?.open || !!transportUi?.screen || !!ecg12?.paperOpen || !!refusalPrompt?.open || !!patientAnswerPrompt?.open,
      ring: menu.isOpen,
      session: Object.keys(HANDS).find((k) => HANDS[k]()?.active) ?? null,
      onFoot: foot.active,
      holdingCot,
      cuff: !!h?.cuff,
      compressing: !!sceneUi?.cpr.on,
      bag: !!sceneUi?.bagging && !h?.bagHelper,
      radio: !!transportUi && transport.state.phase === "transporting",
      talk: canTalk(),
      holdToggle: settings.get().holdKeys === "toggle",
      flashOn: playerLight.on,
    };
  };
  const inputActions = { use: () => openMenu(false), self: () => openMenu(true), radio: radioHospital };
  // A game controller (../ui/gamepad.js). Head range in the cab matches the mouse's free look.
  const padUi = createGamepadControls({
    context: inputContext, actions: inputActions, ring: menu,
    move: (v) => foot.setStick(v),
    look: (dx, dy) => foot.look(dx, dy),
    cabLook: ({ x, y }) => {
      if (settings.get().invertLook) y = -y;
      lookYaw = x * 2.4;
      lookPitch = y < 0 ? -y * 0.6 : -y * 1.25;
    },
  });
  ac.signal.addEventListener("abort", () => padUi.dispose());
  const touchUi = createTouchControls({
    canvas,
    touchDevice: touch,
    // The 12-lead close-up has its own strip to tap, so no touch buttons over it.
    // A computer keeps them hidden unless the one-handed layout is turned on.
    context: () => {
      if (!touch && settings.get().oneHanded === "off") return { blocked: true };
      return ecg12?.hands?.active ? { ...inputContext(), blocked: true } : inputContext();
    },
    move: (v) => {
      foot.setStick(foot.active ? v : { x: 0, y: 0 });
      drive = foot.active ? { x: 0, y: 0 } : v;
    },
    look: (dx, dy) => {
      if (foot.active) { foot.look(dx, dy); return; }
      const k = 0.0025 * settings.get().mouseSensitivity;
      lookYaw = Math.max(-2.4, Math.min(2.4, lookYaw + dx * k));
      lookPitch = Math.max(-1.25, Math.min(0.6, lookPitch - dy * k * (settings.get().invertLook ? -1 : 1)));
    },
    // At the wheel and rolling, lifting the finger brings the eyes back to the road.
    lookEnd: () => { if (!foot.active && view === "cab" && veh.speed() > 1.0) { lookYaw = 0; lookPitch = 0; } },
    actions: inputActions,
    // A phone lets sound start, or start again, only from a finger.
    onGesture: () => { startSound(); if (!pause.open) { controls?.audioCtx?.resume?.(); ownAudio?.resume?.(); } },
  });
  // With the patient aboard the way is to the hospital; before that it is the call's own route.
  let toHospital = null, toHospitalAt = -Infinity;
  const carrying = () => transport && (transport.state.phase === "loading" || transport.state.phase === "transporting");
  const routePath = () => {
    if (carrying()) {
      // Routed once, and again only when the truck has left the line (a wrong turn), at most every 5 s.
      const x = chassis.position.x, y = chassis.position.z;
      const off = toHospital ? toHospital.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.y - y)), Infinity) : Infinity;
      if (off > 60 && clock.simTime - toHospitalAt > 5) { toHospitalAt = clock.simTime; toHospital = routeToHospital()?.pts ?? toHospital; }
      return toHospital ?? [];
    }
    return call && (call.state.phase === "enroute" || call.state.phase === "onScene")
      ? (call.state.routeNodes ?? []).map((id) => world.nodeById.get(id)).filter(Boolean) : [];
  };
  const syncIncident = call && transport ? linkCall(incident, { call, transport, address: MAP.callAddress, scen: SCEN_KEY, statusFor: () => incidentStatus(unitStatus?.current ?? "available") }) : null;
  const syncCaller = patientRt && peopleMemory ? linkCaller(incident, { family: patientRt.family, casualty: casualtyId, at: MAP.callAddress }) : null;
  // A road closed or opened while driving: the way to the hospital is found again, for the
  // minimap and for a partner who is taking you there.
  incident.on("road", () => {
    toHospital = null; toHospitalAt = -Infinity;
    if (!partnerDriver || patrol) return;
    const poly = partnerDest === "scene" ? sceneRoutePoly() : routeToHospital();
    if (poly) partnerDriver = createPartnerDriver(poly);
  });
  // Building fires (world/fire.js draws the incident's). ?fire starts one a short way off, already
  // two minutes old; ?fire=<building id> picks the building.
  // A fire closes its street while it burns (world/roadBlocks.js); the closed roads show up as
  // barricade rows with ROAD CLOSED boards (world/roadBlockView.js).
  const fireClosures = world ? watchFireClosures(incident, MAP) : null;
  const roadBlocks = world ? createRoadBlockView(scene, MAP, incident, { hour: CALL_HOUR }) : null;
  const fireView = world ? createFireView(scene, world, incident, { lite: !!touch, range: () => pause.distance }) : null;
  if (qs.has("fire")) fireView?.start(qs.get("fire"), { near: { x: chassis.position.x, y: chassis.position.z }, avoid: [MAP.callAddress], t: -120 });
  let padAt = performance.now();
  // The dispatch record: when each status happened and what the odometer read. [G] The truck's
  // reading when the shift starts.
  const METERS_PER_MILE = 1609.34;
  let odometer = 48210;
  const tripLog = { times: {}, miles: {} };
  function logTrip() {
    for (const [id, t] of [["dispatched", call?.state.dispatchedAt], ["onScene", call?.state.arrivedAt],
      ["departed", transport?.state.departedAt], ["arrived", transport?.state.arrivedAt]]) {
      if (t != null && tripLog.times[id] == null) { tripLog.times[id] = t; tripLog.miles[id] = odometer; }
    }
  }
  let last = performance.now(), streamAcc = 1, monitorHeardAcc = 0, callOver = false, fedLen = call?.log.length ?? 0, stationAlerted = false;
  let knownTold = false, chartNoticeShown = false;
  let loadKey = "", fuelWarned = false, lastHospital = transport?.hospital?.id ?? null, lastRadio = null;
  const wheelNames = { FL: "left front", FR: "right front", RL: "left rear", RR: "right rear" };
  coopSeat?.attach({ veh, chassis, foot, eyeM: foot.eyeM, partnerPerson, seatPartner, doors, walkUp, apartment, world, call, patientRt });
  ac.signal.addEventListener("abort", () => coopSeat?.dispose());
  if (board && qs.get("board") === "wait") say("No call yet. The next one goes up on the call board.");
  // Reused each fixed step of the partner's steering, so driving does not allocate per step.
  const partnerAxis = new Vector3(0, 0, 1), partnerDir = new Vector3();
  // The station is ready now: its models, rooms and people are all in and the first frame is about
  // to draw. The call comes a few seconds from here, not after a fixed wait from page load.
  const STATION_READY_WAIT_S = 6;
  if (!PATROL && home && call && qs.get("dispatch") == null && !(onBoard && qs.get("board") === "wait")) call.setDispatchAt(clock.simTime + STATION_READY_WAIT_S);
  progress.finish("first draw");
  // ---- saving and resuming a call in progress (W044) -----------------------------------------
  const SAVE_PARAMS = {};
  for (const k of ["scen", "partner", "crewRole", "seed", "hour", "fire", "season", "map", "type", "start"]) {
    const v = qs.get(k);
    if (v != null && v !== "") SAVE_PARAMS[k] = v;
  }
  SAVE_PARAMS.scen = SCEN_KEY;
  if (SAVE_PARAMS.start == null) SAVE_PARAMS.start = atStation ? "station" : "road";
  function captureCallSave() {
    if (!saveCall || devBridge || callOver || !call || call.state.phase === "available") return null;
    const pt = scenePeople.patient;
    const parentKind = pt && cotView && pt.root.parent === cotView.host ? "cot"
      : pt && stairChairView && pt.root.parent === stairChairView.host ? "chair" : "scene";
    const q = pt?.root.rotationQuaternion;
    const bagStates = {};
    for (const [kind, bag] of kits) {
      const p = bag.root.position;
      bagStates[kind] = { where: bag.where, x: p.x, y: p.y, z: p.z, yaw: bag.root.rotation.y };
    }
    return makeCallSave({
      scen: SCEN_KEY, title: sc.name, variantCode: sc.variant?.code ?? null, params: SAVE_PARAMS,
      clock: clock.simTime,
      call: { state: JSON.parse(JSON.stringify(call.state)), log: JSON.parse(JSON.stringify(call.log)) },
      patient: patientRt ? savePatientSession(patientRt.state) : null,
      patientWorld: pt ? { parent: parentKind, x: pt.root.position.x, y: pt.root.position.y, z: pt.root.position.z,
        q: q ? [q.x, q.y, q.z, q.w] : null, ry: pt.root.rotation.y, enabled: pt.root.isEnabled(),
        posture: scenePeople.body?.anim?.posture ?? null } : null,
      events: JSON.parse(JSON.stringify(callEvents)),
      apartmentPatient: apartment ? JSON.parse(JSON.stringify(apartment.patient)) : null,
      apartmentDoors: apartment ? [...apartment.openDoorIds()] : null,
      pileup: snapshotPileup(pileup),
      chair: stairChair ? { state: JSON.parse(JSON.stringify(stairChair.state)),
        call: stairChairCall ? JSON.parse(JSON.stringify(stairChairCall.state)) : null, leg: chairLeg, floor: chairFloor } : null,
      cot: cot ? JSON.parse(JSON.stringify(cot.state)) : null,
      cotWorld: cotView && cot?.state.site === "ground" ? { x: cotView.host.position.x, y: cotView.host.position.y, z: cotView.host.position.z, ry: cotView.host.rotation.y } : null,
      bags: bagStates,
      personal: personal.snapshot(),
      wear: wear.snapshot(),
      monitor: monitor ? { where: monitor.where, x: monitor.root.position.x, y: monitor.root.position.y, z: monitor.root.position.z,
        yaw: monitor.root.rotation.y, partner: partnerHasMonitor } : null,
      extrication: extrication ? JSON.parse(JSON.stringify(extrication.state)) : null,
      fluids: fluids ? JSON.parse(JSON.stringify(fluids.state)) : null,
      transport: transport ? { state: JSON.parse(JSON.stringify(transport.state)), hospitalId: transport.hospital?.id ?? null,
        radio: transport.radio ? JSON.parse(JSON.stringify(transport.radio)) : null, report: transport.report ? JSON.parse(JSON.stringify(transport.report)) : null } : null,
      police: police ? JSON.parse(JSON.stringify(police.state)) : null,
      backup: Object.fromEntries(Object.entries(backup).map(([k, b]) => [k, JSON.parse(JSON.stringify(b.state))])),
      unit: { x: chassis.position.x, y: chassis.position.y, z: chassis.position.z,
        q: chassis.rotationQuaternion ? [chassis.rotationQuaternion.x, chassis.rotationQuaternion.y, chassis.rotationQuaternion.z, chassis.rotationQuaternion.w] : null,
        fuel: veh.state?.fuel ? { ...veh.state.fuel } : null,
        wheels: (veh.state?.wheels ?? []).map((w) => ({ name: w.name, damage: JSON.parse(JSON.stringify(w.damage)) })),
        steerAngle: veh.state?.steerAngle ?? 0, odometer, tripLog: JSON.parse(JSON.stringify(tripLog)), view,
        foot: foot.active ? { x: foot.position.x, y: foot.position.y, z: foot.position.z, yaw: foot.yaw, pitch: foot.pitch } : null,
        look: { lookYaw, lookPitch } },
    });
  }
  function restoreCallSave(s) {
    if (!s || !validCallSave(s)) return false;
    const savedShape = savedCall; savedCall = null;
    try {
      if (patientRt?.state && s.patient && !restorePatientSession(patientRt.state, s.patient)) return false;
      if (apartment && s.apartmentPatient) {
        Object.assign(apartment.patient, s.apartmentPatient);
        for (const id of s.apartmentDoors ?? []) { walkUp?.setDoor(id, true, null); apartment.setDoor?.(id, true); }
      }
      if (call && s.call) restoreCallState(call, s.call);
      callEvents.splice(0, callEvents.length, ...JSON.parse(JSON.stringify(s.events ?? [])));
      stockSeen = callEvents.length; fedLen = call?.log.length ?? 0;
      if (s.personal) personal.restore(s.personal);
      if (s.wear) wear.restore(s.wear);
      if (cot && s.cot) {
        restoreCot(cot, s.cot);
        if (cot.state.site === "ground") {
          cotView.unstow();
          if (s.cotWorld) cotView.place(s.cotWorld.x, s.cotWorld.z, s.cotWorld.ry, s.cotWorld.y ?? 0);
          else groundTheCot();
        } else cotView.stow(model.host, COT_MOUNT);
        cotDeckH = cotView.sync(cot.state, rigSupply?.get().linen ?? "clean").h;
      }
      if (stairChair && s.chair) {
        restoreStairChair(stairChair, stairChairCall, { chair: s.chair.state, call: s.chair.call });
        chairLeg = s.chair.leg ?? 0; chairFloor = s.chair.floor ?? chairFloor;
        const f = chairFlight();
        placeChairAt(chairLeg, f ? Math.min(1, stairChair.state.step / f.steps) : 0);
        stairChairView?.sync(stairChair);
      }
      if (pileup && s.pileup) {
        restorePileup(pileup, s.pileup);
        for (const cas of pileupCas) {
          const p = pileup.get(cas.id);
          if (!p) continue;
          if (p.status === "board" || p.status === "cot") placePileupCasualty(cas, p.status);
          else if (p.status === "loaded") { cas.root.setEnabled(false); const sup = pileupSupports.get(cas.id); if (sup) sup.setEnabled(false); }
        }
        if (pileup.unit.phase === "leaving") pileupView?.depart?.();
      }
      if (transport && s.transport) transport.restore?.(s.transport);
      for (const [kind, bag] of kits) {
        const b = s.bags?.[kind];
        if (!b) continue;
        if (b.where === "carried") bag.carry();
        else if (b.where === "down") { bag.setDown(b.x, b.z, b.y, b.yaw); bag.root.position.set(b.x, b.y, b.z); bag.root.rotation.y = b.yaw; }
        else bag.stow();
      }
      if (monitor && s.monitor) {
        const m = s.monitor;
        if (m.where === "carried") {
          if (m.partner && partnerPerson) { monitor.carryBy(partnerPerson.root); partnerHasMonitor = true; mover?.hold?.(() => monitor.handlePoint()); }
          else monitor.carry();
        } else if (m.where === "down") {
          monitor.setDown(m.x, m.z, m.y); monitor.root.position.set(m.x, m.y, m.z); monitor.root.rotation.set(0, m.yaw, 0);
        } else monitor.stow();
      }
      if (extrication && s.extrication) { restoreKitState(extrication, s.extrication); syncExtrication(); }
      if (fluids && s.fluids) { restoreKitState(fluids, s.fluids); syncFluids(); }
      if (police && s.police) Object.assign(police.state, s.police);
      for (const [kind, b] of Object.entries(backup)) if (s.backup?.[kind]) Object.assign(b.state, s.backup[kind]);
      const pt = scenePeople.patient, loc = s.patientWorld;
      if (pt) {
        if (loc?.parent === "cot" && cot?.state.patient && cotView) { pt.root.parent = cotView.host; setOnCot(pt); }
        else if (loc?.parent === "chair" && stairChair?.state.patient && stairChairView) {
          pt.root.parent = stairChairView.host; pt.root.rotationQuaternion = null; pt.root.rotation.set(0, Math.PI, 0);
          pt.root.position.set(0, seatedRootY(0.48, 0.9, pt.profile), -0.06);
          pt.setPose("sit"); scenePeople.body?.anim?.setPosture("bedSit");
        } else if (apartment && walkUp) {
          placePatient();
          if (loc?.posture) scenePeople.body?.anim?.setPosture(loc.posture);
        } else if (loc) {
          pt.root.parent = null; pt.root.position.set(loc.x, loc.y, loc.z);
          if (loc.q) pt.root.rotationQuaternion = new Quaternion(loc.q[0], loc.q[1], loc.q[2], loc.q[3]);
          else { pt.root.rotationQuaternion = null; pt.root.rotation.set(0, loc.ry ?? 0, 0); }
          if (loc.posture) scenePeople.body?.anim?.setPosture(loc.posture);
        }
        pt.root.setEnabled(loc?.enabled !== false);
      }
      const u = s.unit;
      if (u) {
        chassis.position.set(u.x, u.y, u.z);
        const q = u.q ? new Quaternion(u.q[0], u.q[1], u.q[2], u.q[3]) : (chassis.rotationQuaternion ?? Quaternion.Identity());
        chassis.rotationQuaternion = q;
        chassis.computeWorldMatrix(true);
        veh.body.setTargetTransform(chassis.position, q);
        veh.body.setLinearVelocity(Vector3.Zero()); veh.body.setAngularVelocity(Vector3.Zero());
        if (veh.state) {
          veh.state.steerAngle = u.steerAngle ?? 0;
          if (u.fuel && veh.state.fuel) Object.assign(veh.state.fuel, u.fuel);
          for (const w of veh.state.wheels ?? []) {
            const sw = u.wheels?.find((x) => x.name === w.name);
            if (sw?.damage) Object.assign(w.damage, sw.damage);
          }
        }
        odometer = u.odometer ?? odometer;
        if (u.tripLog) { Object.assign(tripLog.times, u.tripLog.times ?? {}); Object.assign(tripLog.miles, u.tripLog.miles ?? {}); }
        if (VIEWS.includes(u.view)) view = u.view;
        if (u.foot) {
          foot.enter({ x: u.foot.x, y: u.foot.y - foot.eyeM - 0.05, z: u.foot.z }, u.foot.yaw);
          foot.pitch = u.foot.pitch ?? 0; foot.camera.position.set(u.foot.x, u.foot.y, u.foot.z); foot.aim();
        } else if (foot.active) foot.exit({ keepLock: true });
        if (u.look) { lookYaw = u.look.lookYaw ?? 0; lookPitch = u.look.lookPitch ?? 0; lookView = view; }
      }
      clock.setTime(s.clock);
      last = performance.now();
      return true;
    } catch (e) {
      console.warn("call save: could not resume", e);
      savedCall = savedShape;
      return false;
    }
  }
  function saveCallNow() {
    const save = captureCallSave();
    if (save) keepCallSave(save);
    return save;
  }
  let saveEvery = null;
  if (saveCall && !devBridge) {
    if (savedCall) {
      if (restoreCallSave(savedCall)) savedCall = null;
      else dropCallSave();
    }
    saveEvery = setInterval(saveCallNow, 5000);
    on("pagehide", saveCallNow);
  }
  engine.runRenderLoop(() => {
    const now = performance.now();
    const pad = padUi.update(Math.min(0.1, (now - padAt) / 1000)); padAt = now; // real seconds, paused or not
    listen();
    // The game holds while the menu or the call board is up.
    if (pause.open || board?.open) { last = now; touchUi?.update(); fireView?.freeze(); scene.render(); return; }
    const n = clock.advance(((now - last) / 1000) * TIME_SCALE); last = now;
    const dtS = n / 60;   // simulated seconds this frame, the same unit the cot and the peds take
    // W285: the shore cord strains while the truck pulls, then lets go after its delay.
    if (shore) { shore.tick(dtS); shoreCordUpdate(); }
    supplyShelfView?.sync();
    // W287: the hi-vis vest shows on the player while it is worn.
    if (roadShield && roadShield.state.vestOn !== vestShown) { vestShown = roadShield.state.vestOn; third.setVest(vestShown); }
    // W293: the pet moves near the patient and reacts to the player. Underfoot it slows the walk.
    if (pet && scenePeople.patient && call && call.state.phase !== "available") {
      const pt = scenePeople.patient.root.getAbsolutePosition();
      const pp = foot.active ? foot.position : null;
      pet.update(dtS, { patient: { x: pt.x, z: pt.z }, player: pp ? { x: pp.x, z: pp.z } : null });
      petView?.sync(pet.state, scenePeople.floorY ?? pt.y);
      if (foot.active && !holdingCot) {
        if (pet.blocksPath(foot.position)) { foot.setPace(PET_WALK_PACE); petPace = true; }
        else if (petPace) { foot.setPace(null); petPace = false; }
      }
    }
    touchUi?.update();
    // Riding in the patient compartment: once the call drops, the partner drives to the scene.
    if (START_BACK && !patrol && call && call.state.phase === "enroute" && call.state.arrivedAt == null
      && !partnerDriver && !foot.active && view === "back") startPartnerToScene();
    if (!patrol && partnerDest === "scene" && partnerDriver) {
      const stop = curbStop(MAP, MAP.callAddress);
      const done = partnerDriver.isDone()
        || emsStuck(clock.simTime, veh.forwardSpeed(), Math.hypot(chassis.position.x - stop.x, chassis.position.z - stop.y));
      if (done) { partnerDriver = null; partnerDest = null; }
    }
    veh.input.analogSteer = false;
    veh.input.steer = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    // The mouse's wheel steers when neither key is down; a key takes over from straight.
    const turned = wheel.update(n / 60, veh.forwardSpeed());
    if (keys.has("KeyA") || keys.has("KeyD") || view === "back") wheel.reset(); else veh.input.steer = turned;
    // The stick's sideways travel steers; past a third of the way up or down it is a pedal.
    if (drive.x) veh.input.steer = drive.x;
    if (pad.steer) { veh.input.analogSteer = true; veh.input.steer = pad.steer; wheel.reset(); }
    // W and S (or the controller's triggers, by how far they are pulled): each brakes while the
    // vehicle rolls the other way, and once it is nearly stopped, drives in its own direction
    // (S = reverse). Space brakes.
    const v = veh.forwardSpeed();
    const gas = keys.has("KeyW") || drive.y < -0.35 ? 1 : pad.gas, back = keys.has("KeyS") || drive.y > 0.35 ? 1 : pad.brake;
    veh.input.throttle = 0; veh.input.brake = keys.has("Space") ? 1 : 0;
    if (gas && !back) {
      if (v < -0.5) veh.input.brake = gas; else { veh.input.reverse = false; veh.input.throttle = gas; }
    } else if (back && !gas) {
      if (v > 0.5) veh.input.brake = back; else { veh.input.reverse = true; veh.input.throttle = 0.35 * back; }
    }
    if (foot.active) keys.clear();
    // On foot, climbing in or out while the door swings, or riding in the back with the partner
    // driving: the player's keys do not drive the truck.
    if (foot.active || throughDoor || (START_BACK && view === "back")) { veh.input.throttle = 0; veh.input.brake = 1; veh.input.steer = 0; wheel.reset(); }
    // W285: the truck cannot leave the station while the shore power cord is plugged in.
    if (shore && shore.plugged) {
      if (((gas && !back) || (back && !gas)) && !foot.active && !throughDoor && !(START_BACK && view === "back")) shore.attemptMove();
      veh.input.throttle = 0; veh.input.brake = 1; veh.input.steer = 0; wheel.reset();
    }
    // W287: parked to shield the patient, the front wheels stay turned away from traffic.
    if (roadShield && roadShield.state.road && roadShield.wheelSteer && !foot.active && !partnerDriver && veh.speed() < 0.5) {
      veh.input.steer = roadShield.wheelSteer; veh.input.analogSteer = true;
    }
    // The partner overwrites the inputs the keys just wrote, so the two can never
    // fight over the wheel. They look at the road again before every physics step: steering
    // once a frame from one old position drove the truck off the road on a slow device.
    if (partnerDriver) wheel.reset();
    for (let i = 0; i < n; i++) {
      if (partnerDriver) {
        const f = Vector3.TransformNormalToRef(partnerAxis, chassis.computeWorldMatrix(true), partnerDir);
        partnerDriver.update(1 / 60, { x: chassis.position.x, z: chassis.position.z, yaw: Math.atan2(f.x, f.z) },
          rail ? [...(traffic?.cars ?? []), ...rail.blockers(chassis.position.x, chassis.position.z, f.x, f.z, veh.forwardSpeed(), clock.simTime)] : traffic?.cars);
      }
      veh.step(1 / 60); pe._step(1 / 60);
      stepLoose(1 / 60);
      feelRide(1 / 60);
    }
    // A kerb strike is felt and noted (vehicle/damage.js); the truck's tank has its own warning.
    for (const strike of veh.takeEvents()) say(`The ${wheelNames[strike.wheel] ?? strike.wheel} tire hits the kerb.`);
    if (!fuelWarned && veh.state?.fuel && (fuelIsLow(veh.state.fuel) || fuelIsEmpty(veh.state.fuel))) {
      fuelWarned = true;
      say(fuelIsEmpty(veh.state.fuel) ? "The engine stops: the tank is empty." : "The low fuel light comes on.");
    }
    if (!fineWork()) foot.update(n / 60); else foot.aim(); // hands busy: the feet stay put, the eyes still move
    {
      const fp = foot.position;
      footMoving = foot.active && !!footPrev && Math.hypot(fp.x - footPrev.x, fp.z - footPrev.z) > 0.0015;
      footPrev = { x: fp.x, z: fp.z };
    }
    if (emsSeated) { const p = emsSeatPose(); if (p) { foot.camera.position.set(p.x, p.y, p.z); foot.aim(); } }
    if (stationLife?.resting()) {
      const bunk = stationBunks.find((b) => b.id === stationLife.bunk());
      if (bunk && home) { const head = home.toW(bunk.lx, bunk.lz - 0.55); foot.camera.position.set(head.x, 0.82, head.y); foot.aim(); }
    }
    third.update(n / 60);
    pushCot(n / 60);
    settleCot(n / 60);
    if (n) stepWeight(n / 60);
    if (scene.activeCamera) places?.update(scene.activeCamera.globalPosition, n / 60);
    doors?.update(n / 60);
    world?.doors.update(n / 60);
    // Walking off while the door swings leaves it open: nobody is pulled into the cab from there.
    if (throughDoor && doors.angle(MY_DOOR) > 55) { const step = throughDoor; throughDoor = null; if (step !== stepIn || atDriverDoor()) step(); }
    else if (throughDoor && !doors.isOpen(MY_DOOR)) throughDoor = null; // shut again before it swung clear
    model?.sync(n / 60, { driven: !!partnerDriver || (!foot.active && view !== "back"), handbrake: keys.has("Space"), isDown: controls?.isDown });
    if (cot) {
      const wasGround = cot.state.site === "ground";
      cot.update(n / 60);
      if (wasGround && cot.state.site === "mount") {
        cotView.stow(model.host, COT_MOUNT);
        // The patient is aboard the moment the cot locks in, not when the truck rolls.
        if (cot.state.patient && transport?.state.phase === "scene") transport.loadPatient(clock.simTime);
      }
      else if (!wasGround && cot.state.site === "ground") groundTheCot();
      cotDeckH = cotView.sync(cot.state, rigSupply?.get().linen ?? "clean").h;
      if (cot.state.patient && !onBay && scenePeople.patient) setOnCot(scenePeople.patient);
    }
    // What the box carries changes the body the physics drives (vehicle/load.js).
    const loadNow = {
      cot: !!cot && (cot.state.site === "mount" || !!transport?.state.patientAboard),
      patient: !!transport?.state.patientAboard || (!!cot?.state.patient && cot.state.site === "mount"),
      attendant: !foot.active && view === "back", bags: false,
    };
    const keyNow = `${+loadNow.cot}${+loadNow.patient}${+loadNow.attendant}`;
    if (keyNow !== loadKey) { loadKey = keyNow; veh.setLoad(loadNow); }
    const carried = !!cot?.state.patient && !onBay && !!scenePeople.patient;
    rideAlong(carried ? cotView.host : null, scenePeople.patient?.root, fineWork() && !examHands.active ? scene.activeCamera : null);
    // After the truck and the cot have moved, so hands and tools land where the patient is now.
    updateFloorLift(n / 60);
    stepPartner(n / 60);
    coopSeat?.step();
    stepPeds(n / 60);
    world?.update(clock.simTime);
    fireView?.update(clock.simTime, dtS);
    roadBlocks?.update(clock.simTime);
    // Buildings near the player get their rooms; ones well behind give them back.
    // Twice a second is often enough: at 25 m/s the truck covers 12 m between
    // passes, well inside the 35 m between the build radius and the drop radius.
    streamAcc += n / 60;
    if (world && streamAcc >= 0.5) {
      streamAcc = 0;
      const p = foot.active ? foot.position : chassis.position;
      // On a call only the call address has an inside.
      world.interiors.streamTo(p.x, p.z, { insides: !call || call.state.phase === "available", far: pause.farProps });
      world.setVisible(p.x, p.z, pause.distance);
      for (const c of scene.cameras) c.maxZ = pause.distance + 100;
    }
    if (traffic) {
      const lv = veh.body.getLinearVelocity();
      const amb = { x: chassis.position.x, y: chassis.position.z, vx: lv.x, vy: lv.z, len: 2 * veh.params.halfExtents.z,
        sirenOn: !!controls && controls.state.siren !== "OFF" };
      for (let i = 0; i < n; i++) traffic.step(1 / 60, clock.simTime - (n - 1 - i) / 60, amb);
      trafficView.sync();
    }
    if (emergency) {
      const focus = { x: chassis.position.x, y: chassis.position.z };
      for (let i = 0; i < n; i++) emergency.step(1 / 60, clock.simTime - (n - 1 - i) / 60, focus);
      emergencyView.sync(clock.simTime);
    }
    parkedCars?.sync();
    stepStairChair(n / 60);
    stepPileup(n / 60);
    // W301: a job ends when the player clears the call.
    if (call && bystanderJobs.active && call.state.phase === "available") {
      const done = bystanderJobs.clear();
      lastJobPhase = null;
      if (patientRt) patientRt.pres.job = null;
      if (done?.line) sceneUi?.note(`${bystanderLabel.toUpperCase()}: "${done.line}"`);
    }
    if (patientRt && call.state.phase !== "available") {
      // The caller only asks a crew who could answer (call/family.js).
      const caller = scenePeople.bystander?.root.getAbsolutePosition();
      const inEarshot = !!caller && foot.active && Vector3.Distance(foot.position, caller) <= HEARING_M;
      if (partner && !partnerGreeted && patientRt.state.onSceneAt != null && mover?.mode !== "seat") {
        partnerGreeted = true;
        const line = greetingFor(readRunMemory(runMemory.state, "partner"), { name: partner.name, role: "partner" });
        if (line) partnerSays({ say: `${partner.name.toUpperCase()}: "${line}"` });
      }
      if (partnerPending.length) {
        const due = partnerPending.filter((p) => clock.simTime >= p.due);
        partnerPending = partnerPending.filter((p) => clock.simTime < p.due);
        for (const p of due) applyPartnerOrder(p.id);
      }
      // W310: the caller leaves the patient on some calls, is out of earshot, and comes back.
      if (callerLeave && patientRt.state.onSceneAt != null) {
        if (callerLeave.phase === "present") {
          callerHome ??= scenePeople.bystander?.root.position.clone() ?? null;
          callerTarget = callerExitPoint();
          const ev = callerLeave.start(clock.simTime);
          if (ev) {
            patientRt.family.state.away = true;
            sceneUi?.note(ev.actionText);
            sceneUi?.note(`${bystanderLabel.toUpperCase()}: "${ev.line}"`);
            callEvents.push({ t: clock.simTime, kind: "callerLeave", who: bystanderLabel, reason: callerLeave.plan.reason, line: ev.line });
          }
        }
        if (callerLeave.phase === "away" && scenePeople.bystander && callerTarget) {
          const p = scenePeople.bystander.root.position;
          const dx = callerTarget.x - p.x, dz = callerTarget.z - p.z, d = Math.hypot(dx, dz);
          if (d > 0.05) { const step = Math.min(d, 1.4 * (n / 60)); p.x += (dx / d) * step; p.z += (dz / d) * step; }
        }
        const back = callerLeave.update(clock.simTime);
        if (back) {
          patientRt.family.state.away = false;
          if (callerHome && scenePeople.bystander) scenePeople.bystander.root.position.copyFrom(callerHome);
          sceneUi?.note(back.actionText);
          sceneUi?.note(`${bystanderLabel.toUpperCase()}: "${back.line}"`);
          callEvents.push({ t: clock.simTime, kind: "callerReturn", who: bystanderLabel, line: back.line });
        }
      }
      if (callerPerson?.familiar && !callerGreeted && patientRt.state.onSceneAt != null && inEarshot && callerPerson.greeting) {
        callerGreeted = true;
        sceneUi?.note(`${callerLabel.toUpperCase()}: "${callerPerson.greeting}"`);
      }
      patientRt.hearingCaller(inEarshot && !callerAway());
      syncCaller?.(clock.simTime, inEarshot && !callerAway());
      stepSceneExit(n / 60);
      patientRt.update(n / 60);
      if (patientActions) for (const ev of patientActions.step(behaviorInput(), clock.simTime)) patientActionNote(ev);
      if (patientRt.state.onSceneAt != null) applyComfortPosition();
      if (patientComfort) for (const ev of patientComfort.step(comfortInput(), clock.simTime)) comfortNote(ev);
      const jobNow = bystanderJobs.update(clock.simTime);
      patientRt.pres.job = jobNow ? bystanderJobs.doing() : null;
      if (jobNow && jobNow.phase !== lastJobPhase) {
        lastJobPhase = jobNow.phase;
        sceneUi?.note(`The ${bystanderLabel} ${jobNow.movement}.`);
        if (jobNow.phase === "working" && jobNow.line) sceneUi?.note(`${bystanderLabel.toUpperCase()}: "${jobNow.line}"`);
      }
      scenePeople.body?.update(patientRt.pres, n / 60, { rt: patientRt, foot, mover, sceneUi,
        drag: bystanding?.dragActive ? { active: true, effort: bystanding.dragEffort ?? 1 } : null });
      // The truck parked outside, or somebody walking up to the patient however they got there.
      const pt = scenePeople.patient?.root.getAbsolutePosition();
      if (call.state.arrivedAt != null || (pt && foot.active && Math.hypot(foot.position.x - pt.x, foot.position.z - pt.z) < 8)) patientRt.arrive();
      for (const text of patientRt.takeEvents()) sceneUi.note(text);
      if (knownPerson && !knownTold && patientRt.state.onSceneAt != null) {
        knownTold = true;
        const awake = patientRt.vitals?._cons === "awake";
        sceneUi.record("known", { relation: knownPerson.id, label: knownPerson.label, tone: knownPerson.tone, text: knownPerson.review });
        sceneUi.note(knownPerson.seen);
        if (awake) {
          const remembered = greetingFor(readRunMemory(runMemory.state, `patient:${sc.key}`), { name: sc.name, role: "patient" });
          if (remembered) sceneUi.note(`PATIENT: "${remembered}"`);
          sceneUi.note(`PATIENT: "${knownPerson.greet}"`);
          sceneUi.note(`PATIENT: "${knownPerson.follow}"`);
        } else {
          sceneUi.note(knownPerson.followNarr);
        }
      }
      // The act the player's hands are on finishes here, after the patient has moved on in the
      // seconds it took, so the finding is of the patient as they are now and not as they were.
      examHands.update();
      sceneUi.update();
      stepSceneRealism();
      mechView?.sync({ step: sceneUi.mechanical.step, running: sceneUi.mechanical.running,
        visible: sceneUi.mechanical.step > 0 || sceneUi.mechanical.running, t: clock.simTime });
      useSupplies();
    }
    if (monitor && patientRt) {
      const extra = cardiac?.update() ?? {};
      if (monitorTest) {
        const was = monitorTest.state.phase;
        monitorTest.update(clock.simTime);
        if (monitorTest.state.phase === "done" && was !== "done") finishMonitorTest(monitorTest.state);
        extra.selfTest = monitorTest.state;
      }
      if (cardiac && cardiac.padPlace !== padsShown) monitor.showPads(scenePeople.patient?.joints.Spine, (padsShown = cardiac.padPlace));
      lastMonitorFrame = monitor.update(clock.simTime, call.state.phase !== "available" ? patientRt.vitals : null, extra);
      if (monitorLog && call.state.phase !== "available") {
        const addedLog = monitorLog.see(clock.simTime, { frame: lastMonitorFrame, rhythm: patientRt.vitals?.rhythm ?? null });
        for (const e of addedLog) callEvents.push(e);
      }
      const heard = monitor.logic.heardRecord();
      if (Object.keys(heard).length && sceneUi && (monitorHeardAcc += n) >= 60) { monitorHeardAcc = 0; sceneUi.heard(heard); }
    }
    if (call) {
      const lv = veh.body.getLinearVelocity();
      const amb = { x: chassis.position.x, y: chassis.position.z, vx: lv.x, vy: lv.z };
      // A volunteer's response is their own walk: the call tracks the player, not the truck.
      call.update(n / 60, clock.simTime, patrol ? { x: foot.position.x, y: foot.position.z, vx: 0, vy: 0 } : amb);
      if (call.state.phase !== "available") callWasLive = true;
      if (callWasLive && (call.state.phase === "available" || transport?.state.phase === "cleared")) returnGearAtCallEnd();
      if (stationLife && !stationAlerted && call.state.phase !== "available") { stationAlerted = true; stationAlert(callService); }
      // W327: a call starts with the linen and stock the rig was left with. Faults are recorded.
      if (!rigStartCaptured && call.state.phase !== "available") {
        rigStartCaptured = true;
        rigStart = rigSupply.startFaults();
        if (rigStart.texts.length) {
          callEvents.push({ t: clock.simTime, kind: "rigSupply", linen: rigStart.linen, low: rigStart.low,
            gaps: rigStart.gaps, text: rigStart.texts.join(" ") });
        }
      }
      giveAccessCodes();
      if (!chartNoticeShown && call.state.phase !== "available" && sceneUi) {
        chartNoticeShown = true;
        const openCharts = loadDrafts();
        if (openCharts.length) sceneUi.note(draftNotice(openCharts));
      }
      // W319: the partner talks at the station and in the cab on the way in, at most two lines
      // per lull, then goes quiet. Never on scene once anyone is with the patient.
      if (partnerChatter && sceneUi && !callOver) {
        const ph = call.state.phase;
        const lull = ph === "available" ? "station"
          : ph === "enroute" && patientRt?.state.onSceneAt == null && !foot.active ? "cab" : null;
        if (lull) {
          partnerChatter.begin(lull, clock.simTime);
          const busy = !!talk?.open || !!transportUi?.screen || !!fieldPanel?.open || fineWork();
          const said = partnerChatter.tick({ t: clock.simTime, busy, state: partnerMood });
          if (said) partnerSpeaks([{ say: `${partner.name.toUpperCase()}: "${said.line}"`, kind: "obs", lull: said.kind }]);
        } else partnerChatter.end();
      }
      if (bystanding) {
        bystanding.update(clock.simTime);
        if (scenePeople.handsOn && scenePeople.patient) {
          if (bystanding.dragActive) {
            const w = dragHandSites(bodySites(scenePeople.patient), { t: clock.simTime, effort: bystanding.dragEffort ?? 1 });
            scenePeople.handsOn.hold({ L: new Vector3(w.L.x, w.L.y, w.L.z), R: new Vector3(w.R.x, w.R.y, w.R.z), pose: w.pose, poseL: w.poseL, grip: w.grip });
            dragHolding = true;
          } else if (dragHolding) { scenePeople.handsOn.hold(null); dragHolding = false; }
        }
        if (bystanding.over && !callOver && onLeave && !devBridge) { callOver = true; onLeave({ ...callResult(), bystander: bystanding.outcome }); }
      }
      updatePatrolOfficers(n / 60);
      if (patrol) {
        patrol.update(clock.simTime, patrolHooks);
        if (patrol.state.phase === "over" && !callOver && onLeave && !devBridge) { callOver = true; onLeave(callResult()); }
      }
      transport?.update(n / 60, clock.simTime, amb);
      // The radio patch sharpens what the patient needs (hospital/accept.js), and a refusal that
      // sends the crew to another hospital (transport.divertTo) re-routes them at once.
      const radioNow = transport?.radio ?? null;
      if (radioNow !== lastRadio) {
        lastRadio = radioNow;
        Object.assign(patientNeed, needFromCall({ age: radioNow?.age ?? sc.age, tags: radioNow?.tags ?? [], reported: { burnPercent } }));
      }
      if (transport && transport.hospital?.id !== lastHospital) {
        lastHospital = transport.hospital.id;
        toHospital = null; toHospitalAt = -Infinity;
        if (partnerDriver && !patrol) { const poly = routeToHospital(); if (poly) partnerDriver = createPartnerDriver(poly); }
      }
      odometer += (Math.abs(veh.forwardSpeed()) * n) / 60 / METERS_PER_MILE;
      logTrip();
      fieldRadio?.step(clock.simTime);
      fieldPanel?.update();
      syncUnitStatus(clock.simTime);
      syncIncident?.(clock.simTime);
      stepPolice(n / 60);
      stepBackup(n / 60);
      stepDoorGates();
      stepFireCrew();
      firstResponder?.update(clock.simTime);
      // The receiving bay: the hospital's stretcher beside where our cot comes off, and whoever is standing there.
      if (transport?.bay && !bayBusy && !callOver) {
        bayBusy = true;
        (async () => {
          try {
            bayScene ??= await createBayScene(scene, { lightDir: new Vector3(-0.4, -1, 0.3), rng });
            if (!bayAnchored) {
              const er = erRoom(), r = rearPoint();
              bayScene.place(er ? edPlace(er) : { x: r.x, z: r.z, yaw: vehYaw() + Math.PI });
              // The room is built and kept, though a call otherwise builds only the call address inside.
              if (er) { world.interiors.pin(MAP.hospitalId); say("Nurse: Bring them in through the ambulance doors."); }
              bayAnchored = true;
            }
            await bayScene.update(transport.bay.bed.state, transport.staffNow(clock.simTime));
          } finally { bayBusy = false; }
        })();
      }
      bayMove?.update(n / 60);
      if (transport?.bay) {
        const er = erRoom();
        if (er) workDoors(world.doors, edDoorway(er), [foot.active ? foot.position : null, cotView?.host.position]);
      }
      transportUi?.update();
      showFreeHands();
      voiceCmd?.tick(n / 60);
      // The debrief closed and the chart is filed: the call is over, and there is no next call yet, so
      // the player goes back to the menu. Closing the debrief clears the call and opens the patient care
      // report, so this waits for that screen too. The dev pad stays put for the automated checks.
      if (transport?.state.phase === "cleared" && !transportUi?.screen && !callOver && onLeave && !devBridge) { callOver = true; onLeave(callResult()); }
      // Lines pushed straight to the log (the cot, the transport, dispatch) go through the
      // scene feed's own note, so they show when they happen and not at the next patient line.
      if (sceneUi && call.log.length > fedLen) { for (const e of call.log.splice(fedLen)) sceneUi.note(e.text); }
      fedLen = call.log.length;
    }
    // The siren is on the roof: it is far louder standing on the street than it is
    // in the cab, so the mix follows where the player's ears are.
    const earsIn = !foot.active && view !== "chase";
    if (controls && earsIn !== controls.state.inCab) controls.setListener({ inCab: earsIn });
    const frameS = (now - (padLast ?? now)) / 1000;
    controls?.update(frameS); padLast = now;
    // Siren echo between nearby tall buildings (audio/sirenEcho.js). The plan is refreshed a
    // few times a second only while the siren is on; with no tall building near it is dry only.
    if (controls) {
      const sirenOn = controls.state.siren !== "OFF" || controls.state.horn;
      if (sirenOn) {
        if (nextEchoAt === Infinity) nextEchoAt = 0;
        if (now >= nextEchoAt) {
          nextEchoAt = now + 180;
          controls.setEcho(sirenEchoPlan({ x: chassis.position.x, z: chassis.position.z }, world?.buildings ?? []));
        }
      } else if (nextEchoAt !== Infinity) {
        nextEchoAt = Infinity;
        controls.setEcho(null);
      }
    }
    const eyes = scene.activeCamera;
    const heard = senses.update(frameS, foot.active ? foot.position : eyes?.globalPosition,
      { feet: foot.active ? foot.position.y - foot.eyeM : null, vehicle: earsIn ? (view === "back" ? "box" : "cab") : null, forward: eyes?.getDirection(Vector3.Forward()) });
    // Wear from the call: rain or a wet scene soaks clothes and boots, open ground dirties them,
    // a carry creases them. The station clears everything. Own gear left far behind is lost.
    const cond = senses.conditions(), mePos = foot.active ? foot.position : chassis.position;
    if (home && Math.hypot(mePos.x - home.rig.x, mePos.z - home.rig.y) < 30) wear.clear();
    else wear.step(frameS, {
      rain: isWetWeather(cond.kind) && cond.kind !== "snow" && cond.kind !== "flood",
      snow: cond.kind === "snow", wetScene: cond.kind === "flood",
      ground: foot.active && (heard.room === "open" || heard.room === "street"),
      carry: !!apartment?.dragging || stairChairCall?.phase === "descending",
    });
    for (const id of personal.sweep(mePos, 18)) say(`You left your ${personal.label(id).toLowerCase()} behind. It is lost.`);
    gearDrops.sync(personal.items());
    // The truck's grip follows the live settled road, not the static settings pick.
    veh.params.mu = AMBULANCE_TYPES[TYPE].mu * cond.grip;
    logWeather();
    // Other units on the air. Held off while the player is on the radio or the mic, or anyone is speaking.
    senses.radio?.update(frameS, { quiet: !!transportUi?.screen || !!mic?.recording || !!senses.mixer?.talking,
      near: !foot.active, level: settings.get().ambientVolume });
    if (apartment && walkUp) {
      // Shoving is held, not pressed: while the player holds the push the piece slides the way they
      // are facing, against real collision, and stops when it hits something.
      if (apartment.shoving) {
        const f = scene.activeCamera.getForwardRay(1).direction;
        const l = toLocal ? toLocal(foot.position.x + f.x, foot.position.z + f.z) : null;
        const me = toLocal ? toLocal(foot.position.x, foot.position.z) : null;
        if (l && me) apartment.shove(dtS, l.x - me.x, l.z - me.z);
      }
      apartment.update(dtS);
      ppe.update(dtS);
      if (patientRt?.pres.signs) ppe.vomitNear(patientRt.pres.signs.vomits, eyesToMouth());
      clueProps?.update(apartment);
      walkUp.update(dtS, apartment.props());
      if (scenePeople.patient && apartment.patient) {
        // Sat forward or laid back by the exam: move the body, or the move only happens on paper.
        const sat = sceneUi?.satForward ?? null;
        if (sat !== satAs) {
          satAs = sat;
          if (sat) apartment.sitUp(sat); else apartment.layBack();
          const p = apartment.patient.posture;
          scenePeople.body?.anim?.setPosture(ANIM_POSTURE[p] ?? p);
        }
        placePatient();
        // Laid flat off a sofa or a bed, the joints have to follow the root: a body still folded
        // into a seat that is no longer under it reads as a bug, and it is one.
        const nowPose = scenePeople.body?.anim?.posture;
        // Off the bed onto the floor, a propped or side-lying patient is flat on their back, as any other is.
        if (apartment.patient.lying && (!LYING_POSES.has(nowPose) || (apartment.patient.onFloor && nowPose !== "supine" && nowPose !== "bed"))) {
          scenePeople.body.anim.setPosture("supine");
          scenePeople.facing = null;
        }
      }
    }
    if (rail) {
      const f = chassis.getDirection(Vector3.Forward()), h = veh.params.halfExtents;
      rail.update(clock.simTime, { eye: foot.active ? foot.position : eyes?.globalPosition ?? chassis.position, dist: pause.distance, inCab: earsIn,
        truck: { x: chassis.position.x, y: chassis.position.z, hx: f.x, hy: f.z, hl: h.z, hw: h.x },
        shelter: heard.room === "open" || heard.room === "street" || earsIn ? 0 : 1 });
    }
    interiorLights?.update(dtS);
    stationLifeView?.update(dtS, clock.simTime);
    let indoors = 0;
    if (roomTone) {
      // How far inside the player is: the building's own walls are what quiet the street, so this is
      // simply whether they are standing in it, with an open street door letting some of it back in.
      const l = toLocal && foot.active ? toLocal(foot.position.x, foot.position.z) : null;
      const inside = l && Math.abs(l.x) < (walkUp?.plan.X ?? 0) && Math.abs(l.z) < (walkUp?.plan.Z ?? 0) ? 1 : 0;
      const kit = walkUp && l ? Math.max(0, 1 - Math.hypot(l.x - walkUp.plan.rooms.kitchen.x, l.z - walkUp.plan.rooms.kitchen.z) / 6) : 0;
      const floor = foot.active ? switchFloorOfY(foot.position.y - foot.eyeM) : 0;
      roomTone.setInside(inside); indoors = inside;
      roomTone.update(dtS, { kitchen: kit, local: l, plan: walkUp?.plan, floor });
    }
    if (ambient) {
      const d = world?.doors.nearest(foot.position.x, foot.position.z), at = foot.active ? foot.position : chassis.position;
      ambient.update({ speed: veh.forwardSpeed(), throttle: veh.input.throttle, inCab: earsIn, onFoot: foot.active, indoors,
        hour: CALL_HOUR, shelter: heard.room === "open" || heard.room === "street" || earsIn ? 0 : 1,
        zone: world && (() => world.soundZoneAt(at.x, at.z)),
        at: { x: at.x, z: at.z }, surface: heard.surface, cars: traffic?.cars,
        doors: { ...(doors && { driver: doors.isOpen("driver"), side: doors.isOpen("side"), rearDriver: doors.isOpen("rearDriver") }),
          ...(d && { [d.name]: world.doors.isOpen(d.name) }) } });
    }
    // Havok wrote the new pose this frame; the cached world matrix is still last
    // frame's, which put the eye a frame behind the cab (0.27 m at 16 m/s, sliding
    // back into the bulkhead while accelerating).
    const M = chassis.computeWorldMatrix(true);
    // A new seat starts facing its own way; from the attendant's, down at whoever is on the cot.
    if (view !== lookView) { lookView = view; lookYaw = 0; lookPitch = view === "back" && cot?.state.patient ? SEAT_DOWN : 0; }
    if (window.__freezeCam || foot.active) {
      // Dev inspection: a script placed the camera; leave it.
    } else if (view === "cab" || view === "back") {
      const seat = view === "cab" ? eyeLocal : backEyeLocal;
      // The attendant sits at the head of the cot facing the rear, so their free
      // look swings around half a turn from the driver's.
      const yaw = lookYaw + (view === "back" ? Math.PI : 0);
      cam.position = Vector3.TransformCoordinates(seat, M);
      const look = new Vector3(Math.sin(yaw) * Math.cos(lookPitch), Math.sin(lookPitch) - 0.015, Math.cos(yaw) * Math.cos(lookPitch));
      cam.setTarget(Vector3.TransformCoordinates(seat.add(look.scale(10)), M));
    } else {
      const want = Vector3.TransformCoordinates(new Vector3(0, 4.5, -14), M);
      cam.position = Vector3.Lerp(cam.position, want, chaseLerp(settings.get()));
      cam.setTarget(chassis.position.add(new Vector3(0, 1, 0)));
    }
    {
      const active = scene.activeCamera;
      const mode = foot.active ? (active === foot.camera ? "foot" : "close")
        : view === "chase" ? (active === cam ? null : "close") : (active === cam ? "cab" : "close");
      bodycam.update(frameS, { camera: active, mode, base: mode === "foot" ? 1.05 : mode === "cab" ? 1.0 : null,
        x: foot.active ? foot.position.x : 0, z: foot.active ? foot.position.z : 0,
        yaw: foot.active ? foot.viewYaw : vehYaw() + lookYaw, busy: fineWork(), vehicleMps: foot.active ? 0 : veh.forwardSpeed(),
        seconds: CALL_HOUR * 3600 + clock.simTime });
    }
    // After the camera moves, so the hover name matches what a press would pick.
    cam.computeWorldMatrix(true);
    playerLight.update({ camera: scene.activeCamera, hour: CALL_HOUR,
      partnerHead: partnerPerson?.joints?.Head ?? null, insideVehicle: !foot.active });
    emergencyLights?.update({ t: controls?.state.t ?? clock.simTime, lightsOn: !!controls?.state.lights,
      darkness: darknessAt(CALL_HOUR, new Date()), conditions: cond });
    hover = view === "cab" ? controlNameOf(pickCenter()?.pickedMesh ?? null) : null;
    if (apartment && walkUp && foot.active) {
      const look = walkUp.labelOf(pickCenter()?.pickedMesh ?? null);
      apartment.gaze(look?.kind === "prop" ? look.id : null, dtS);
    }
    // The instrument panel: what the driver can read without taking their hands off the wheel. On
    // foot there is nothing to read, so the box goes away rather than sitting there empty.
    //
    // This used to be written only when devBridge was on, so in the app the element the React mount
    // hands over (Sim3dMode.jsx) stayed in the page with no text in it for the whole call: present
    // in the DOM, nothing on screen. The developer line is still developer-only; the driving part
    // below is the player's.
    if (hud) {
      const driving = !foot.active;
      const player = driving
        ? `${speedMphText(veh.forwardSpeed())}  ${odometer.toFixed(1)} mi  ${veh.input.reverse ? "R" : "D"}${controls ? `  lights ${controls.state.lights ? "on" : "off"}  siren ${controls.state.siren}` : ""}`
        : "";
      const dev = devBridge
        ? `${call ? `  [${call.state.phase}]` : ""}  Type ${TYPE}  contacts ${veh.state.contacts}  ${view}${freeLook ? "  look" : ""}${hover ? "  [hold] " + hover : ""}${menu.isOpen ? "  ring " + (menu.highlighted ?? "open") : selected ? "  at " + selected : ""}  fps ${engine.getFps().toFixed(0)}`
        : "";
      const line = (player + dev).trim();
      hud.textContent = line;
      hud.style.display = line ? "" : "none";
    }
    moraleBadge.textContent = `Partner morale ${moraleNow()}`;
    moraleBadge.style.display = call?.state.phase === "available" ? "none" : "";
    const traumaWait = transport?.traumaWait?.(clock.simTime) ?? null;
    callNotesPanel.update({ show: !!call && !foot.active,
      address: call?.state.phase === "available" ? "MEDIC 1" : call?.address ?? "", lines: call?.notes?.() ?? [],
      status: unitStatus?.status() ?? null, onStatus: (to) => pressUnitStatus(to),
      destination: traumaWait?.active ? { active: true, title: `${traumaWait.hospitalName} destination`, lines: traumaWait.lines } : null });
    if (jot?.open && clock.simTime - jotShownAt >= 0.5) { jotShownAt = clock.simTime; jot.update(); }
    patientCard?.update({ show: !!call && call.state.phase !== "available",
      name: patientRt?.state.patientName ?? sc.name, age: sc.age, sex: sc.sex === "female" ? "woman" : "man",
      relation: knownPerson?.card ?? "" });
    ch1Cards?.update({
      show: !!call && call.state.phase === "onScene",
      busy: pause.open || !!board?.open || menu.isOpen || !!talk?.open || !!transportUi?.screen || fineWork(),
    });
    tutorial?.update({
      call: call.state.phase, transport: transport?.state.phase ?? null, onFoot: foot.active,
      hasBag: bagsOnMe().length > 0, cot: cot?.state.site ?? null, cotHasPatient: !!cot?.state.patient, partnerDriving: !!partnerDriver,
      beside: foot.active && !!scenePeople.patient && foot.position.y > scenePeople.patient.root.getAbsolutePosition().y && Vector3.Distance(foot.position, scenePeople.patient.root.getAbsolutePosition()) < 3,
      busy: menu.isOpen || !!talk?.open || !!transportUi?.screen || fineWork(),
    });
    firstHints.update({
      touch: !!touch, answered: !call || call.state.phase !== "available",
      busy: pause.open || !!board?.open || menu.isOpen || !!talk?.open || !!transportUi?.screen || fineWork(),
    });
    if (minimap) {
      const p = foot.active ? foot.position : chassis.position, f = scene.activeCamera.getForwardRay(1).direction;
      const me = { x: p.x, y: p.z, heading: Math.atan2(f.x, f.z) };
      const path = routePath();
      const target = carrying() ? transport.hospital.bay : call && call.state.phase !== "available" ? call.target : null;
      // W328: the hospital EMS room desk is marked on the corner map so it can be found on foot.
      const markers = [];
      const er = hospitalEms();
      if (er) { const c = emsDeskCentre(er.local.ems), w = er.toW(c.x, c.z); markers.push({ x: w.x, y: w.y }); }
      minimap.draw(now, me, path.length > 1 ? [me, ...path] : [], target, markers);
    }
    scene.render();
  });
  on("resize", () => engine.resize());
  // Dev bridge stub for automated checks (dev server only; this page is not in the production build inputs).
  if (devBridge) window.__proximate3d = { loose, looseRoots, patientAnswerPrompt, mechView, seatPlan, get partnerAtWheel() { return partnerAtWheel; }, get partnerDest() { return partnerDest; }, spent, fieldRadio, playerLight, callNotesPanel, patientCard, knownPerson, backup, backupViews, bodycam, voiceCmd, settings, physics, apartment, fireView, incident, crowd, touchUi, patrol, pause, talk, voice, ai, scenario: sc, world, traffic, call, transport, cot, cotView, cotAction, partner, partnerMover: mover, partnerPerson, orderPartner, rearPoint, cotEnd, doors, kits, kit: kits.get("trauma") ?? null, kitAction, bagsDown, bagsHere, bagsOnMe, monitor, monitorAction, monitorPress, sensorToggle, extrication, extricationPanel, extricationViews, fluids, fluidPanel, fluidViews, testimony, testimonyPanel, riskPanel, patrolActions, patrolActionsPanel, ecg12, get lastMonitorFrame() { return lastMonitorFrame; }, holdCot, bedMove, get bayScene() { return bayScene; }, residents: places?.people, transportUi, callEvents, interior, get view() { return view; }, setView: (v) => { if (VIEWS.includes(v)) view = v; return view; }, togglePartnerDriving, get partnerDriver() { return partnerDriver; }, scenePeople, sceneExit, liftCount, floorLift, monitorTest, printerPaper, unitStatus, pressUnitStatus, fireCrew, foot, third, toggleFoot, menu, medical, openInteraction, patientRt, sceneUi, get trauma() { return trauma; }, vehicle: veh, scene, clock, model, controls, look: (y, p) => { lookYaw = y; lookPitch = p; }, getLook: () => ({ lookYaw, lookPitch, freeLook }), callerLife, callerPerson };
  if (devBridge) Object.assign(window.__proximate3d, { shift, signOn, homeStation: MAP.homeStation, stationLife, stationLifeView, setRadioMode, toggleRadioMode, radioHeard, clearStudent, studentNow });
  if (devBridge) Object.assign(window.__proximate3d, { personal, wear });
  if (devBridge) window.__proximate3d.rail = rail;
  if (devBridge) window.__proximate3d.ch1Cards = ch1Cards;

  function dispose() {
    if (saveCall && !devBridge) { try { saveCallNow(); } catch { /* the call is going away */ } }
    clearInterval(saveEvery);
    ac.abort();
    engine.stopRenderLoop();
    // Leave the truck as the player left it: fuel and tire damage carry to the next call's
    // walk-around (vehicle/readiness.js, shift/stationSignOn.js).
    if (shift) {
      const prev = normalizeCondition(shift.get().vehicle), tires = { ...prev.tires };
      for (const wh of veh.state?.wheels ?? []) tires[wh.name] = Math.round(wh.damage.tire * 100) / 100;
      shift.set({ vehicle: { ...prev, fuelFrac: Math.round(fuelFrac(veh.state.fuel) * 100) / 100, tires } });
    }
    try { rail?.dispose(); } catch { /* already gone */ }
    for (const off of [offAi, () => moraleBadge?.remove(), () => voice?.dispose(), () => mic?.dispose(), () => voiceCmd?.dispose(), () => handsFree?.dispose(), () => micSign.remove(), () => handsList.remove(), () => talk?.dispose(), () => pause.dispose(),
      () => roadBlocks?.dispose(), () => fireClosures?.dispose(),
      () => ambient?.dispose(), () => stationLifeView?.dispose?.(), () => sceneWorkView?.dispose?.(), () => sceneClutterView?.dispose?.(), () => roomTone?.dispose?.(), () => ownAudio?.close(), () => minimap?.dispose(), () => callNotesPanel?.dispose(), () => patientCard?.dispose(), () => playerLight?.dispose(), () => ch1Cards?.dispose(), () => tutorial?.dispose(), () => firstHints.dispose(), () => medical.dispose(), () => shelves?.dispose(), () => bagPanel?.dispose(), () => extricationPanel?.dispose(), () => fluidPanel?.dispose(), () => testimonyPanel?.dispose(), () => riskPanel?.dispose(), () => patrolActionsPanel?.dispose(), () => referencePanel?.dispose(), () => gearBoard?.dispose(),
      () => menu.dispose(), () => touchUi?.dispose(), () => refusalPrompt?.dispose?.(), () => patientAnswerPrompt?.dispose?.(), () => mechView?.dispose?.(), () => sceneUi?.dispose?.(), () => transportUi?.dispose?.(), () => fieldPanel?.dispose(), () => fieldRadio?.dispose(), () => cotView?.dispose?.(), () => bayScene?.dispose?.(), () => places?.dispose(), () => fireView?.dispose(), () => monitor?.dispose(), () => physics.dispose(),
      () => nasal?.dispose?.(), () => mask?.dispose?.(), () => adjunct?.dispose?.(), () => suction?.dispose?.(), () => oxygen?.dispose?.(),
      () => emergencyLights?.dispose(), () => emergencyView?.dispose(), () => stick?.dispose?.(), () => pills?.dispose(), () => nitro?.dispose(), () => epi?.dispose(), () => trauma?.dispose?.(), () => ecg12?.dispose(),
      () => third.dispose?.(), () => gearDrops?.dispose(), () => foot.dispose?.(), () => bodycam.dispose(), () => bodyFindingView?.dispose?.(), () => petView?.dispose(), () => supplyShelfView?.dispose(), () => senses.dispose()]) {
      try { off(); } catch { /* already gone */ }
    }
    try { collisionPlugin?.onCollisionObservable?.remove?.(collisionObserver); } catch { /* already gone */ }
    try { controls?.audioCtx?.close?.(); } catch { /* no audio context was opened */ }
    scene.dispose();
    engine.dispose();
    if (devBridge) delete window.__proximate3d;
  }

  return { engine, scene, dispose, callResult };
}
