// patientRuntime.js: runs the physiology engine for the 3D call, on the same fixed
// 0.1 s step as the 2D game (proposal 6.2), from dispatch onward with no phase reset.
// The engine is the only source of patient state; this file only steps it, records
// commands, and publishes presentation values (breath phase, eyes, pupil size) that
// the body renders. Nothing here writes physiology except through giveDose().
import { physio, activePatient, giveDose, critical } from "../../physiology.js";
import { STEP_S, runFixedSteps } from "../../call/gameLoop.js";
import { loadScenario } from "./scenario3d.js";
import { pupilState } from "../../physio/pupils.js";
import { joltStimulus } from "../../physio/movement.js";
import { applyAdjunctAttempt } from "../../physio/airwayAttempt.js";
import { patientSigns } from "./patientSigns.js";
import { bvmFio2 } from "../../call/bvmQuality.js";
import { lateralOf, relievesVenaCava, positionForPosture, TILT_AT } from "../../call/position.js";
import { PROCS } from "../../data/procedures.js";
import { createRefusal } from "./refusal.js";
import { createFamily } from "./family.js";
import { callerRoleForCall } from "./callerRole.js";
import { isLateNightHour, doorAnswerDelayS, nightDoorGreeting } from "./nightDoor.js";
import { traitsFor } from "../people/npcLives.js";
import { createPreArrivalFirstAid } from "./civilianReactions.js";


/** The shared call's state, read and written through its owner (overlay/sharedCall.js). */
const shared = (host) => new Proxy({}, {
  get: (_, k) => host.state()[k],
  set: (_, k, v) => { host.set(k, v); return true; },
  has: (_, k) => k in host.state(),
  ownKeys: () => Reflect.ownKeys(host.state()),
  getOwnPropertyDescriptor: (_, k) => (k in host.state() ? { value: host.state()[k], writable: true, enumerable: true, configurable: true } : undefined),
});

/**
 * `scenario` is a key or an already loaded scenario (scenario3d.js). With `host` (the 2D call under
 * the full controls) the state and the engine's steps belong to it: this reads the same patient, and
 * what the player's hands do is written into it.
 */
export function createPatientRuntime(scenario = "od", { host = null, callerPast = null, callerRole = null, hour = 12, callerLife = null, callerRecord = null, reputation = null } = {}) {
  const sc = typeof scenario === "string" ? loadScenario(scenario) : scenario;
  const { S, pr, Subj, Poss } = sc;
  const s = host ? shared(host) : { scen: sc.custom ? "custom" : sc.key, customParams: sc.custom, t: 0, doses: [], given: {}, done: {}, activePatientId: null, phase: "scene",
    patientName: sc.name, onSceneAt: null, fired: {}, ...(S.seed?.() ?? {}) };
  const latest = () => activePatient(s)?._lastVitals ?? v;
  let acc = 0, v = host ? activePatient(s)._lastVitals : physio(s), breath = 0, atSide = false;
  // Where they were found. Everything the game stages today works out to flat on the back or sitting
  // up, which is pat.lateral's own default, so this changes nothing yet; it is here so that the day
  // something is staged on its side the engine hears about it, rather than the chain being
  // accidentally right. It belongs to the runtime and not to the scene's menu because staging is the
  // runtime's own knowledge, and because a menu that wrote to the patient as it was built would make
  // every caller with a partial runtime a trap.
  let position = positionForPosture(sc.staging?.posture);
  { const pat0 = activePatient(s); if (pat0) pat0.lateral = lateralOf(position); }
  const happened = []; // the scenario's own scripted events, waiting to be told
  const pres = { breathPhase: 0, chest: 0, eyesOpen: false, pupilMm: 3.5, pupilReact: 1, signs: null, retch: 0,
    flinch: 0, flinchPart: null, flinchReact: null, fear: 0, fearKind: null, comfort: null };
  // A6. The patient's own position on going or staying, and the person who called it in. Both read
  // the engine (through patientSigns) and neither writes to it.
  // a patient group's standing moves how open they are to the crew and to staying for care.
  const patientOpen = Math.max(-1, Math.min(1, Number(reputation?.patientOpen) || 0));
  const refusal = createRefusal({ openness: patientOpen });
  // Who called 911 beyond their label (call/callerRole.js): drawn from the scenario key and how
  // often this caller has been met, unless a role is passed in. Mostly laypeople, sometimes first
  // aid trained, a nurse or an off-duty medic.
  const hasCaller = !!sc.staging.bystander;
  const roleId = callerRole ?? callerRoleForCall(sc.key ?? "call", callerPast?.met ?? 0);
  const callerTraits = callerLife ? traitsFor(callerLife, callerRecord ?? callerPast) : null;
  if (callerTraits && patientOpen) {
    callerTraits.trust = { ...callerTraits.trust, ems: Math.max(0, Math.min(1, (callerTraits.trust?.ems ?? 0.5) + patientOpen * 0.2)) };
  }
  const family = createFamily({ label: sc.staging.bystander?.label ?? "caller", pr, fears: sc.staging.fears, past: callerPast,
    traits: callerTraits, role: roleId });
  // first aid a civilian with first-aid knowledge starts from dispatch, before the crew arrive.
  const preFirstAid = callerTraits?.firstAid ?? (roleId === "layperson" ? 0.2 : roleId === "firstAid" ? 0.65 : 0.8);
  const preArrival = hasCaller ? createPreArrivalFirstAid({ role: roleId, firstAid: preFirstAid, now: () => s.t }) : null;
  // What the scene has not been told yet: vomiting, waking, going back under, refusing.
  const changes = [];
  let seenVomits = 0, wasAwake = null, refusalState = "quiet";
  // Whether a hand or a device is holding the airway open: the one thing patientSigns needs that
  // the engine cannot answer (airwayFix is a latch), set by the scene through holdingAirway().
  let airwayHeld = false;
  // Whether the crew are close enough to the caller to be asked something and answer it. The scene
  // knows; with no scene they are, once they have arrived.
  let crewNear = true;
  // W139: how many people are around and whether the scene looks safe, set by the scene when it knows.
  let sceneContext = { people: 1, safe: true };
  let lastCivilianAction = null;
  // At the door late at night the person gets there and answers more slowly. This is greeting
  // behaviour only: no patient state is read for it and none is written.
  let doorAt = null, doorAnswered = false;
  const doorTraits = callerTraits ? { trust: callerTraits.trust?.ems ?? null, familiar: !!callerTraits.familiar, riskTolerance: callerTraits.riskTolerance } : null;

  // Call speed: how many seconds the patient lives for each second on the player's clock.
  // What is seen (breathing, retching) and the hands keep real time.
  let speed = 1, sinceSqueeze = Infinity;
  function setSpeed(x) {
    const next = Number.isFinite(x) && x > 0 ? x : 1;
    if (next === speed) return;
    speed = next;
    host?.set("speed", speed); // the 2D call steps this patient, at its own call speed
  }

  function update(dt) {
    if (host) v = latest(); // the 2D call steps the engine and fires the scenario's events
    else if (sc.staging.startsAtArrival && s.onSceneAt == null) acc = 0;
    else acc += dt * speed;
    // The engine lets a squeeze of the bag lapse after 12 s of the patient's time. At a faster
    // call speed that is less than 12 s of the player's, so it is held for their 12.
    sinceSqueeze += dt;
    if (speed > 1 && sinceSqueeze < 12) { const p = activePatient(s); if (p) p._bvmQualityAt = s.t; }
    acc = runFixedSteps(acc, STEP_S, () => {
      s.t = +(s.t + STEP_S).toFixed(3);
      v = physio(s);
      // The scenario's events, timed from arrival, as in the 2D tick.
      (S.events || []).forEach((e, i) => {
        if (s.onSceneAt == null || s.fired[i] || s.t - s.onSceneAt < e.at) return;
        s.fired[i] = 1;
        const r = e.fire(s);
        if (r) { happened.push(r.text); if (r.set) Object.assign(s, r.set); }
      });
    });
    // Presentation: breath cycle at the engine's rate; chest excursion scales with
    // tidal volume relative to a 0.5 L adult breath. Inspiration about 40% of the
    // cycle (I:E about 1:1.5 at rest). [A]
    const pat = activePatient(s);
    const rr = Math.max(0, v.rr ?? 0);
    breath = (breath + (rr / 60) * dt) % 1;
    const insp = 0.4;
    const shape = breath < insp ? Math.sin((breath / insp) * Math.PI / 2) : Math.cos(((breath - insp) / (1 - insp)) * Math.PI / 2);
    pres.breathPhase = breath;
    pres.cons = v._cons;
    pres.chest = rr > 0 ? shape * Math.min(1.5, (v.tv ?? 0) / 0.5) : 0;
    // Eyes: open when awake; closed when drowsy or worse unless roused (a stimulus
    // opens them briefly, see rouse()).
    pres.eyesOpen = v._cons === "awake" || (pres._rousedUntil ?? -1) > s.t;
    const pu = pupilState(pat, v);
    pres.pupilMm = pu.L.mm; pres.pupilReact = pu.L.react;

    // A6: everything the body SHOWS, worked out from engine fields only (patientSigns.js).
    const signs = patientSigns(v, pat, { airwayHeld });
    pres.signs = signs;
    // before the crew arrive, the person with first-aid knowledge starts what they know.
    if (preArrival && s.onSceneAt == null) {
      const started = preArrival.update(signs, s.t, { bleeding: !!pat.bleeding, arrest: signs.breathing === "none" || v.rr === 0, seizing: !!pat.seizing });
      if (started) pres.firstAid = started;
    }
    // Retching: a short pulse the animation decays, started by the engine's own stomach emptying.
    pres.retch = Math.max(0, pres.retch - dt / 4);
    pres.jerk = Math.max(0, (pres.jerk ?? 0) - dt * 3); // the jump of a shock (call/cardiac.js)
    // A flinch fades in about half a second; the fear pose eases over a few seconds (call/patientFlinch.js, patientFear.js).
    pres.flinch = Math.max(0, (pres.flinch ?? 0) - dt * 2.2);
    pres.fear = Math.max(0, (pres.fear ?? 0) - dt * 0.9);
    if (signs.vomits > seenVomits) {
      const fromWithdrawal = signs.withdrawalEmesis > (pres._wdEmesisSeen ?? 0);
      pres._wdEmesisSeen = signs.withdrawalEmesis;
      seenVomits = signs.vomits;
      pres.retch = 1;
      // An adjunct or a laryngoscopy gag reports itself where it happens (sceneUi.adjunctPlaced), so
      // only a vomit nothing else is going to mention is handed over here.
      if (fromWithdrawal) changes.push({ kind: "vomit", cause: "withdrawal", airwayFluid: pat.airwayFluid ?? 0 });
    }
    // Awake or under is compared from what the crew find. A new patient reads as awake until the
    // engine's first step, so a baseline taken from that told of him going under as they arrived.
    if (s.onSceneAt == null || !(s.t > 0)) wasAwake = null;
    else if (wasAwake !== signs.awake) {
      if (wasAwake !== null) changes.push({ kind: signs.awake ? "woke" : "wentUnder", withdrawal: signs.withdrawal });
      wasAwake = signs.awake;
    }
    // Going or staying. Only a change is handed over; the state itself is readable at any time.
    const r = refusal.update(v, pat, s.t);
    if (r.state !== refusalState && (r.changed || r.state === "quiet")) {
      refusalState = r.state;
      if (r.state !== "quiet") changes.push({ kind: "refusal", state: r.state, capacity: r.capacity, drive: +r.drive.toFixed(2) });
    }
    // The person who called it in, reacting to what they can see. Late at night they are asleep
    // at the door: they take a few seconds to answer and do not react before they have.
    const near = s.onSceneAt != null && crewNear;
    if (!near) doorAt = null;
    else if (doorAt == null) doorAt = s.t;
    const late = isLateNightHour(hour);
    const answering = late && !doorAnswered;
    const waited = near ? s.t - doorAt : 0;
    const answerNow = answering && near && waited >= doorAnswerDelayS(hour, () => 0.5, doorTraits);
    const f = hasCaller ? family.update(signs, s.t, { crewWorking: !!(pat.assistedVent || pat.cprActive || airwayHeld),
      canHear: near && !(late && !doorAnswered), seizing: !!pat.seizing,
      arrest: signs.breathing === "none" || v.rr === 0, cprActive: !!pat.cprActive,
      bleeding: !!pat.bleeding, hasAed: !!sceneContext.hasAed, pressureHeld: !!sceneContext.pressureHeld,
      people: sceneContext.people, safe: sceneContext.safe, policeHere: !!sceneContext.policeHere,
      shielded: !!sceneContext.shielded, backedOut: !!sceneContext.backedOut }) : null;
    const pre = preArrival?.active;
    const preAction = pre && !preArrival.taken && pre.kind !== "call" && s.onSceneAt != null
      ? { kind: pre.kind, movement: pre.movement, target: pre.target, quality: pre.quality, line: pre.line, fromPreArrival: true } : null;
    pres.family = f ? { panic: f.panic, wantDistance: preAction && ["compress", "holdPressure"].includes(preAction.kind) ? 0.8 : f.wantDistance, interfering: f.interfering,
      reaction: f.reaction, action: preAction ?? f.action, line: preAction ? null : f.actionLine,
      shielded: !!sceneContext.shielded, backedOut: !!sceneContext.backedOut } : null;
    // Movement and action first, then the short line: the scene reads this as an action before speech.
    const shownAction = pres.family?.action ?? f?.action;
    const actionKey = shownAction ? `${pres.family?.reaction ?? f?.reaction}:${shownAction.kind}` : null;
    if (near && actionKey && actionKey !== lastCivilianAction) {
      lastCivilianAction = actionKey;
      changes.push({ kind: "civilianAction", who: family.label, reaction: pres.family?.reaction ?? f.reaction, action: shownAction, line: preAction ? null : f.actionLine });
    } else if (!near) lastCivilianAction = null;
    // The first time the crew are there to be told, what they missed; it stands in for any reaction.
    const missed = hasCaller && near && (!answering || answerNow)
      ? family.recap(answering ? { greeting: nightDoorGreeting(hour, (sc.key ?? "").length + family.label.length) } : {})
      : null;
    if (answerNow) doorAnswered = true;
    const say = hasCaller ? (missed ?? f.say) : null;
    if (say) changes.push({ kind: "bystanderSays", say: `${family.label.toUpperCase()}: ${say}` });
  }

  /** Tap and shout. Returns what the player sees, derived from consciousness. */
  function rouse(holdS = 2.5) {
    const c = v._cons;
    const es = pr.plural ? "" : "s";
    if (c === "awake") return `${Subj} look${es} at you.`;
    if (c === "drowsy" || c === "confused") { pres._rousedUntil = s.t + Math.max(0.5, Number(holdS) || 2.5); return `${Subj} groan${es}. ${Poss} eyes flutter open, then drift shut.`; }
    return "No response.";
  }

  /** Penlight exam: size and reaction described, not numbers. */
  function pupils() {
    const mm = pres.pupilMm, r = pres.pupilReact;
    const size = mm < 2.0 ? "pinpoint" : mm < 3.0 ? "small" : mm < 5.5 ? "midsize" : "dilated";
    const react = r > 0.8 ? "brisk" : r > 0.4 ? "sluggish" : "barely reactive";
    return `Pupils ${size}, equal, ${react} to light.`;
  }

  /**
   * Hands-on bag-valve-mask ventilation. The player's own squeezes set the volume and rate factors
   * (bvmQuality.js, the rule the 2D minigame uses); the engine scales its assisted ventilation by
   * them and lets them lapse 12 s after the last update. The first push starts the dose.
   */
  let bvmDose = null;
  function bvm(volQ, rateQ, seal = 1) {
    const pat = activePatient(s);
    pat.bvmVolQ = volQ; pat.bvmRateQ = rateQ; pat._bvmQualityAt = s.t;
    sinceSqueeze = 0;
    s.bvm = 1; s.done.bvm = 1;
    // The seal decides the oxygen fraction as well as the volume: what the mask is delivering now,
    // not what the bag holds. Handed over on the dose record, the way the hands-on oxygen
    // interaction hands over its own flow (pk.js reads `fio2` there in place of the nominal value).
    const fio2 = bvmFio2(PROCS.bvm?.fx?.fio2 ?? 1, seal);
    if (!bvmDose || !s.doses.includes(bvmDose)) bvmDose = s.doses.find((d) => d.id === "bvm") ?? null;
    if (bvmDose) bvmDose.fio2 = fio2;
    else bvmDose = giveDose(s, { id: "bvm", at: s.t, fio2 });
  }
  function stopBvm() { sinceSqueeze = Infinity; dropDose((d) => d.id === "bvm"); bvmDose = null; }

  /**
   * Take a dose back off the patient. `s.doses` is only the record of what was given: pk.js builds
   * a DrugInstance from each one and then keeps that instance alive on its own terms, so for a
   * curve procedure with `dur: 9999` (every device here, and the bvm) filtering `s.doses` alone
   * leaves the instance running and the device still acting on the patient. The instance carries
   * `doseRef`, the record it was built from, so both go together. The PK ledger key is cleared too
   * so the same dose can be given again later; curve procedures do not use it, but a caller should
   * not have to know which kind it is dropping.
   */
  function dropDose(pred) {
    const gone = s.doses.filter(pred);
    if (!gone.length) return 0;
    s.doses = s.doses.filter((d) => !pred(d));
    const pat = activePatient(s);
    if (pat?.drugInstances) pat.drugInstances = pat.drugInstances.filter((dr) => !gone.includes(dr.doseRef));
    if (pat?._dosesAdministered) gone.forEach((d) => pat._dosesAdministered.delete(`${d.id}|${d.at}|${d.amount ?? ""}`));
    return gone.length;
  }

  /** Dragged out of the sun: the engine stops the solar heat gain (the Move to shade procedure). */
  function moveToShade() { giveDose(s, { id: "moveToShade", at: s.t }); s.done.moveToShade = 1; }

  // ---- airway adjuncts, suction and oxygen (A5) ---------------------------
  // All three hand the engine the PHYSICAL RESULT of what the player did and nothing else. The
  // rules that work that result out are in sim3d/interact/{adjuncts,suction,oxygen}.js; what the
  // patient does about it is the engine's (physio/airwayAttempt.js, pk.js, respiratory.js).

  /**
   * An adjunct goes in. `obstruction` (0-1) is how much of the pharynx it blocks when it does not
   * fit or went in badly; it rides on the dose record and is read live, so pulling the device out
   * ends it at once. A device that does not open the airway is still given as the same procedure,
   * because it is physically in the patient: it just is not helping.
   */
  function adjunctIn(kind, { obstruction = 0, opensAirway = true } = {}) {
    adjunctOut();
    const d = giveDose(s, { id: kind, at: s.t, obstruction });
    s.given[kind] = (s.given[kind] ?? 0) + 1;
    s.done[kind] = 1;
    // airwayFix is an idempotent set in pk.js, so a device that does NOT open the airway must not
    // be given as one: the dose stays (it is in the patient) but the procedure's airwayFix is the
    // one thing it should not get. pk.js reads the flag off the dose.
    if (!opensAirway) d.noAirwayFix = 1;
    return d;
  }
  /** Taken out again: the dose goes, and with it the obstruction and the airway it was holding. */
  function adjunctOut() { return dropDose((d) => d.id === "opa" || d.id === "npa"); }

  /** One completed suction pass (sim3d/interact/suction.js `pass`). */
  function suctionPass({ cleared = 0, pushedShunt = 0, traumaFluid = 0 } = {}) {
    giveDose(s, { id: "suction", at: s.t, cleared, pushedShunt, traumaFluid });
    s.given.suction = (s.given.suction ?? 0) + 1;
    s.done.suction = 1;
  }
  /**
   * How hard the back of the pharynx is being stimulated right now, while the catheter is in.
   * Written every tick, exactly as bvm() writes its quality factors, and lapsing as soon as the
   * session stops writing it; the engine decides what reflex this patient can mount.
   */
  /**
   * A jolt lands on the body. Wire it from whatever is carrying the patient, which already says
   * when one happens: `on: (ev, d) => { if (ev === "jolt") runtime.jolted(d.hard); }` on the stair
   * chair or the bed transfer. physio/movement.js turns it into pain through the mechanisms that
   * were already there; what it does not reach is written down there.
   */
  function jolted(hard = false) {
    const pat = activePatient(s);
    pat.moveStim = Math.max(pat.moveStim || 0, joltStimulus(hard));
  }

  function suctionStimulus(level) { activePatient(s).suctionStim = Math.max(0, Math.min(1, level || 0)); }

  /** A mask or cannula goes on the face. One dose per device, updated in place while it is on. */
  let o2Dose = null;
  function oxygenOn(proc, fio2, rebreathedL) {
    if (o2Dose?.id !== proc) {
      oxygenOff();
      o2Dose = giveDose(s, { id: proc, at: s.t, fio2, rebreathedL });
      s.given[proc] = (s.given[proc] ?? 0) + 1;
      s.done[proc] = 1;
      return o2Dose;
    }
    // The same device, still on the face: the flow or the bag changed, not the device. Updating
    // the record rather than giving a second dose keeps the engine's own onset ramp running.
    o2Dose.fio2 = fio2; o2Dose.rebreathedL = rebreathedL;
    return o2Dose;
  }
  function oxygenOff() {
    if (!o2Dose) return;
    const id = o2Dose.id;
    dropDose((d) => d === o2Dose);
    o2Dose = null;
    return id;
  }

  /** The player's impression judged by the scenario's own resolve, for the debrief only. */
  function conclude(pi) {
    const now = host ? latest() : physio(s);
    return S.resolve({ findings: [], evidence: [], ...s, pi, patient: activePatient(s) }, now, critical(now, s));
  }

  /** The case's own base hospital order (medicalControl.js), or null when it wrote none. */
  const baseOrder = () => S.micn?.({ ...s, patient: activePatient(s) }, host ? latest() : physio(s)) ?? null;

  return {
    scenario: sc, hour, conclude, baseOrder,
    /** The crew is at the patient's side: scripted events start their clocks. */
    arrive() {
      if (!host) { s.onSceneAt ??= s.t; return; }
      if (!atSide) { atSide = true; host.arrive(); }
    },
    /** Scripted events that have happened since the last call. */
    takeEvents: () => happened.splice(0),
    /**
     * A6: what the patient and the bystander have done since the last call.
     *
     * Nothing is handed over until the crew are at the patient's side. Physiology runs from
     * dispatch and the transitions are still tracked, so a patient who goes under on the drive is
     * found under; what is dropped is the TELLING of it, because the crew were in the truck and saw
     * none of it. Scripted scenario events already wait for arrival the same way (see the event
     * loop above). Measured before this: the daughter's "Oh my god. She's awake" reached the
     * observation feed at 0.0 s, and the overdose caller's three pleas at 20 s, 65 s and 110 s,
     * all while the ambulance was still driving.
     */
    takeChanges: () => { if (s.onSceneAt == null) { changes.length = 0; return []; } return changes.splice(0); },
    /** The player's hands or a device are holding the airway open (patientSigns.js reads it). */
    holdingAirway: (on) => { airwayHeld = !!on; },
    /** The player is, or is not, within earshot of the caller (family.js). */
    hearingCaller: (on) => { crewNear = !!on; },
    /** what the civilian did before arrival, ready for the handover action once on scene. */
    firstAidHandover: () => (s.onSceneAt == null ? null : preArrival?.handover() ?? null),
    takeFirstAidHandover: (t = s.t) => preArrival?.take(t) ?? null,
    /** W139: how many people are around and whether the scene looks safe. */
    setSceneContext: (o = {}) => { sceneContext = { ...sceneContext, ...o }; },
    /**
     * Which way up the body is lying. Two consumers, both of them already in the engine and neither
     * of them reachable from 3D before this: pat.lateral, where respiratory.js lets gravity drain
     * the upper airway, and s.leftLateralTilt, which obstetric.js reads as pat._pregnancy.tilted and
     * which only the 2D crew task could set. src/call/position.js owns the vocabulary.
     */
    get position() { return position; },
    setPosition: (name, progress = 1) => {
      const p = Math.max(0, Math.min(1, progress));
      if (p >= 1) position = name;
      const pat = activePatient(s);
      // Part way over drains part as fast: the drain reads pat.lateral continuously, so letting go
      // half way through a roll is a real half-measure rather than nothing at all.
      if (pat) pat.lateral = lateralOf(name) * p;
      s.leftLateralTilt = relievesVenaCava(name) && p >= TILT_AT ? 1 : 0;
      return name;
    },
    refusal, family,
    /** The player's existing standing with patients (-1 to 1), for the fear and comfort rules. */
    get patientOpen() { return patientOpen; },
    state: s,
    get vitals() { return v; },
    get patient() { return activePatient(s); },
    pres, update, setSpeed, rouse, pupils, bvm, stopBvm,
    /** Take a running procedure off the patient again (the pacer switched off). */
    dropProc: (id) => dropDose((d) => d.id === id),
    moveToShade, adjunctIn, adjunctOut, suctionPass, suctionStimulus, jolted, oxygenOn, oxygenOff,
    /** Whether this patient tolerates the adjunct that just went in. The engine's call. */
    adjunctAttempt: (kind, detail) => applyAdjunctAttempt(activePatient(s), kind, detail),
    give: (id, amount) => { const d = giveDose(s, { id, at: s.t, ...(amount != null ? { amount } : {}) }); s.given[id] = (s.given[id] ?? 0) + 1; return d; },
  };
}
