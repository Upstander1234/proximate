// sceneUi.js: the on-scene overlay for the 3D slice. The patient's own actions
// (listed by the held interaction ring, ../ui/interact.js, when the player is
// looking at him within reach), an observation feed of what the player saw or did
// (timestamped, the debrief's source), and the readout of a finger pulse
// oximeter once one is on.
// No live vitals appear anywhere unless a device measured them.

import { onKeysLost } from "../player/keyGuard.js";
import { bvmQuality, VOL_LO, VOL_HI } from "../../call/bvmQuality.js";
import { oximeterOffset, oximeterReading, CUFFS } from "../../call/measurement/biases.js";
import { airwayBlockReason } from "../../orderGates.js";
import { ROLLABLE, ROLL_S, rollBlocked, sideOf } from "../../call/position.js";
import { OPA_KEYS, NPA_KEYS } from "../interact/adjuncts.js";
import { O2_DEVICES } from "../interact/oxygen.js";
import { createLedger } from "../interact/aspirin.js";
import { createMedicinePrep, PREP_MEDS, NEEDLE_LABEL, NO_AIR_MULT } from "./medicinePrep.js";
import { createPackaging, packById, sealedWhy, openSlow } from "./packaging.js";
import { SPRAY_MG } from "../interact/nitro.js";
import { DOSE_MG } from "../interact/epi.js";

// Questions about the erectile dysfunction drugs that drop the pressure with a nitrate.
const ED_DRUG = /viagra|sildenafil|cialis|tadalafil|levitra|vardenafil|avanafil|erectile|\bED (meds?|pills?|drugs?)\b/i;
import { interview } from "./interview.js";
import { reassuresPatient } from "./refusal.js";
import { orientationAsked } from "./refusalForm.js";
import { patientArchetypeFor, shapePatientAnswer, patientCooperation, patientOrientationAnswer, patientPainBehavior } from "../../call/patientPersonality.js";
import { hasPulse } from "../equipment/monitorLogic.js";
import { answersFamily, reassuresFamily, tellsToStandBack } from "./family.js";
import { rollMistake, wrongNumber } from "./npcMistake.js";
import { signsLine } from "./patientSigns.js";
import { createInjuryRepeat } from "./injuryRepeat.js";
import { createExam, BACK_OUT_OF_REACH } from "./exam.js";
import { checkBodyFinding, exposedRegions } from "./bodyFindings.js";
import { smellsFor, nearbySmell } from "./smells.js";
import { createReassessment, fileFinding, recheckList } from "./reassess.js";
import { createEars } from "./auscultate3d.js";
import { NOISE_MUFFLE_GAIN } from "./sceneNoise.js";
import { createCompressions } from "./compressions.js";
import { createMechanicalCpr } from "./mechanicalCpr.js";
import { createReassurance, isScared, ANSWER_CHOICES } from "./patientReassurance.js";
import { flinchFor, areaForAction, hurtAreas } from "./patientFlinch.js";
import { createPatientFear, fearProfileFor } from "./patientFear.js";
import { createStrokeCheck } from "./strokeCheck.js";
import { createToneState, saidAs } from "./micTone.js";
import { createCommunication, communicationPlan } from "./communicationBarriers.js";
import { privateTopic, privateGate, deferredLine } from "./patientComfort.js";
import { WAKE_S, createSleepyPatient, isDrowsy } from "./sleepyPatient.js";
import { createPatientFace } from "../people/patientFace.js";
import { ensureLook, FONT, INK } from "../ui/look.js";
import { bpGaugeSvg, createManualBpHands } from "../interact/manualBpHands.js";

const REACH_M = 1.8;
// The bag fills 0.05 every 80 ms while squeezed, the same as the 2D minigame (0.625 per second).
const SQUEEZE_PER_S = 0.625;
// Finger oximeters need several pulses to lock; about 5-8 s to a stable first
// reading on a perfused finger. [A]
const OXIMETER_ACQUIRE_S = 6;

export function createSceneUi({ runtime, log, now, events = [], signal, takes = null, volume = () => 1, where = () => null, seesColor = () => true, maxLevel = 1, burns = null, rng = Math.random, seed = 7, bodyFindings = null, smellDistance = () => Infinity, caption = null, walking = () => false, onPackOpen = null, noise = null }) {
  const { pr } = runtime.scenario;
  const toneState = createToneState();
  const comm = createCommunication({
    plan: communicationPlan({ key: runtime.scenario.key, seed, hasBystander: !!runtime.scenario.staging?.bystander }),
    key: `${runtime.scenario.key}:${seed}`, now: () => now(),
  });
  const sleepy = createSleepyPatient({ rng });
  const patientStyle = patientArchetypeFor(runtime.scenario.key, seed);
  let comfortCoop = 0;   // raised by handled comfort needs, read by the existing cooperation scale
  const face = createPatientFace();
  const poss = pr.poss;
  const Subj = runtime.scenario.Subj;
  const Poss = runtime.scenario.Poss;
  const be = pr.plural ? "are" : "is";
  ensureLook();
  const css = `position:fixed;font:14px ${FONT.body};color:${INK.text};z-index:10;`;
  // The running notes: a strip of the call's own log, fading out toward the scene.
  const feed = document.createElement("div");
  feed.dataset.sceneFeed = "1";
  feed.style.cssText = css + "left:12px;bottom:56px;max-width:46vw;background:linear-gradient(90deg,#0e100ed8,#0e100e70);border-radius:3px;padding:6px 12px 7px;line-height:1.5;text-shadow:0 1px 2px #000";
  const ox = document.createElement("div");
  ox.dataset.sceneOx = "1";
  ox.style.cssText = css + "right:14px;bottom:56px;background:#05090b;border:2px solid #2d3a40;border-radius:10px;padding:8px 14px;font:600 22px ui-monospace,monospace;color:#7CFFB2;display:none";
  // The aneroid gauge in your hand: graduations and a needle, nothing else.
  const dial = document.createElement("div");
  dial.dataset.bpGauge = "1";
  dial.style.cssText = css + "right:14px;bottom:130px;width:170px;display:none";
  dial.innerHTML = bpGaugeSvg();
  document.body.append(feed, ox, dial);

  const fmt = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  function note(text) {
    log.push({ t: now(), text });
    const lines = log.slice(-6).map((e) => `<div><span style="font:500 12px ${FONT.mono};color:${INK.dim};margin-right:6px">${fmt(e.t)}</span> ${e.text}</div>`);
    feed.innerHTML = lines.join("");
  }
  // The same moments, kept as records rather than prose: this is what the handoff
  // and the debrief are allowed to draw on, so what the player never saw, never
  // measured and never gave cannot appear in either.
  //
  // A finding the crew has made before goes through the reassessment ledger (./reassess.js):
  // it is filed with what it was last time, and when it changed, a reassessment line is filed
  // and shown beside it. The first time any check is made, nothing extra is recorded.
  const reassess = createReassessment();
  const record = (kind, extra) => {
    const t = now();
    if (kind === "finding") {
      const filed = fileFinding(reassess, extra, t);
      for (const e of filed) events.push({ t, ...e });
      if (filed.length > 1) note(filed[1].text);
      return;
    }
    events.push({ t, kind, ...extra });
  };
  const measured = {};   // vital -> { value, at }, written only by a device

  const oxState = { on: false, at: 0, last: 0, offset: 0 };
  // Bagging: the mask is held on his face and the bag is squeezed with the B key. How long a squeeze
  // is held is the volume; the gap between squeezes is the rate (both in the call's own clock, so a
  // sped-up or paused call bags at the same pace as the patient breathes). Nothing tells the player the target:
  // the chest, the oximeter and the capnograph are the feedback.
  // With the hands-on mask (../interact/bvmSession.js) `seal` reports the fraction of each squeeze
  // that gets past the cushion; without it (the old ring-only path) the seal is taken as perfect.
  // `helper`: the partner squeezes the bag while the player seals the mask with both hands.
  const bag = { on: false, down: null, breaths: [], lastPush: 0, seal: null, helper: false, helperUp: null, helperNext: 0 };
  const bagBreath = () => {
    if (bag.down == null) return;
    const squeezed = Math.min(1, (now() - bag.down) * SQUEEZE_PER_S);
    const seal = bag.seal ? bag.seal() : 1;
    const v = squeezed * seal; // what reaches the airway; the rest leaks round the cushion
    bag.down = null; bag.helperUp = null;
    bag.breaths.push({ t: now() * 1000, v });
    record("bvm", { volume: Math.round(v * 100) / 100, squeezed: Math.round(squeezed * 100) / 100, by: bag.helper ? "partner" : "you" });
    const leak = squeezed >= VOL_LO && seal < 0.5 ? "Air hisses out around the mask. " : "";
    note(leak + (v > VOL_HI ? `The chest rises high and ${poss} belly swells.` : v < VOL_LO ? "The chest barely moves." : "The chest rises."));
  };
  if (typeof addEventListener === "function") {
    addEventListener("keydown", (e) => { if (e.code === "KeyB" && bag.on && !bag.helper && bag.down == null && !e.repeat) bag.down = now(); }, { signal });
    addEventListener("keyup", (e) => { if (e.code === "KeyB") bagBreath(); }, { signal });
  }
  // Your own compressions (./compressions.js): Space pushes while your hands are on the chest.
  const cpr = createCompressions({ runtime, now, record, note });
  // Mechanical CPR (./mechanicalCpr.js): set up step by step, then steady compressions through the
  // engine's own "lucas" procedure while your hands are free.
  const mechanical = createMechanicalCpr({ runtime, now, record, note, canStart: () => cpr.refusal() });
  mechanical.onStart = () => { cpr.stop({ quiet: true }); };
  // A scared patient's own question and the manner they keep for the rest of the call (./patientReassurance.js).
  const reassurance = createReassurance();
  if (typeof addEventListener === "function") {
    const typing = (e) => /^(INPUT|TEXTAREA)$/.test(e.target?.tagName ?? "");
    addEventListener("keydown", (e) => { if (e.code === "Space" && cpr.on && !e.repeat && !typing(e)) { e.preventDefault(); cpr.down(); } }, { signal });
    addEventListener("keyup", (e) => { if (e.code === "Space" && cpr.on) cpr.up(); }, { signal });
  }
  // Manual blood pressure: a cuff of the size you picked, a bulb (hold H), a valve (hold V, with Shift
  // wide open), a stethoscope you listen through, and M to note the number under the needle. The
  // same interaction lives in ../interact/manualBpHands.js, which the skills room uses too.
  const bpHands = createManualBpHands({
    signal, now, dial, poss, getVitals: () => runtime.vitals,
    say: (text) => note(text),
    record: (kind, extra) => record(kind, extra),
    onReading: (r) => { measured.bp = { value: r, at: now() }; note(`Blood pressure ${r} by cuff and stethoscope.`); },
  });
  const { put: putCuff, remove: removeCuff, update: updateBp } = bpHands;
  if (typeof addEventListener === "function") {
    // A release that will never arrive: let the bulb and valve go, and drop a half-made squeeze.
    onKeysLost(() => { if (!bag.helper) bag.down = null; }, { signal });
  }

  // The hands-on assessment. Every finding is the 2D exam library's, run through
  // the same composition the 2D game uses, so there is one set of findings in the
  // project rather than two (./exam.js).
  const ears = createEars({ runtime, note, volume, where, signal,
    muffle: () => (noise?.muffled() ? NOISE_MUFFLE_GAIN : 1) });
  const exam = createExam({ runtime, note, record, takes, maxLevel, hear: (id) => ears.listen(id), seesColor, burns,
    quietGate: () => {
      if (!noise?.present) return null;
      noise.quietExam();
      return noise.muffled() ? { source: noise.label } : null;
    },
    extraSweep: (region) => bodyNodes(region) });
  const stroke = createStrokeCheck({ runtime, note, record, takes, speak: (line) => speak(line) });

  // BODY FINDINGS: the small marks on the body that a crew looks for (call/bodyFindings.js).
  // Only the findings this case's own data supports are offered, on the right body region.
  const bodyDefs = bodyFindings?.defs ?? [];
  const bodyView = bodyFindings?.view ?? null;
  const bodyDone = new Set();
  const bodyClothing = runtime.scenario?.S?.clothing ?? null;
  function bodyNodes(region) {
    return bodyDefs.filter((f) => f.region === region).map((f) => ({
      id: `sweep_body_${f.id}`,
      label: () => `${f.checkLabel}${bodyDone.has(f.id) ? " (done)" : ""}`,
      run: () => slow(`sweep_body_${f.id}`, () => checkBody(f)),
    }));
  }
  function checkBody(f) {
    const res = checkBodyFinding(f, { clothing: bodyClothing, state: runtime.state });
    if (res.status !== "found") {
      if (res.text) note(res.text);
      return null;
    }
    bodyDone.add(f.id);
    runtime.state.done = { ...(runtime.state.done ?? {}), [`body_${f.id}`]: 1 };
    bodyView?.reveal(f.id);
    note(res.caption);
    record("finding", { what: res.what, text: res.caption, find: res.caption });
    record("finding", { what: `history:${res.history}`, text: res.history, found: true });
    return { say: res.caption };
  }

  // SMELLS: captions shown only when the eye is close to the patient (call/smells.js).
  const smellList = smellsFor(runtime.scenario, runtime.patient);
  const smellShown = new Set();
  function smellTick() {
    if (!smellList.length) return;
    const near = nearbySmell(smellList, smellDistance());
    if (!near || smellShown.has(near.id)) return;
    smellShown.add(near.id);
    caption?.("Smell", near.caption);
    note(`Smell: ${near.caption}`);
    runtime.state.smelled = { ...(runtime.state.smelled ?? {}), [near.id]: now() };
    record("finding", { what: `scene:smell:${near.id}`, text: near.caption });
  }
  /**
   * An assessment the scene declares itself. The act holds the hands for its own seconds
   * (call/examTime.js) and the finding arrives at the end of it, the way the partner's reading
   * arrives at the end of theirs. Refused means the hands are already on something, so nothing
   * happens; with no timer at all the act is instant, which is what every act was before.
   */
  const slow = (id, fn, slowBy = 1) => (!takes || takes(id, fn, slowBy) === "now" ? fn() : null);

  // W261: preparing an injectable medicine properly, and W277: opening sealed packs.
  const prep = createMedicinePrep();
  const packaging = createPackaging();
  const prepFault = (id, fault, text) => {
    record("medFault", { id, fault, text });
    return fault;
  };
  /** The give action still runs when the syringe is unlabelled; the fault goes on the shift score. */
  function noteGivePrep(id) {
    const g = prep.give(id);
    if (g.ok && !g.labelled) {
      prepFault(id, g.fault, `You give the ${id === "epiIM" ? "epinephrine" : "glucagon"} from an unlabelled syringe.`);
      note(`You give the ${id === "epiIM" ? "epinephrine" : "glucagon"} from an unlabelled syringe.`);
    }
    return g;
  }
  /** The equipment-ring entries for preparing the injectables. */
  function prepActions() {
    return PREP_MEDS.map((m) => ({
      id: `prep_${m.id}`, label: `${m.name} preparation`,
      children: () => {
        const st = prep.state[m.id];
        const out = [];
        const act = (id, label, run, disabled) => out.push({ id: `prep_${m.id}_${id}`, label,
          ...(disabled ? { disabled: true, reason: disabled } : {}), run });
        if (m.container === "ampule") {
          act("break", st.broken ? "Ampule open" : "Break the ampule",
            () => slow("prep_break", () => { const r = prep.breakAmpule(m.id); note(r.text ?? r.why);
              if (r.ok) record("medPrep", { id: m.id, action: "break", text: r.text }); }),
            st.broken ? "The ampule is already open." : null);
        } else {
          act("air", st.air ? "Vial primed with air" : "Inject air into the vial",
            () => slow("prep_air", () => { const r = prep.injectAir(m.id); note(r.text ?? r.why);
              if (r.ok) record("medPrep", { id: m.id, action: "air", text: r.text }); }),
            st.air ? "The vial already has air in it." : null);
        }
        for (const needle of m.container === "ampule" ? [m.needle, "regular"] : [m.needle, "regular"]) {
          const slowBy = m.container === "vial" && !st.air ? NO_AIR_MULT : 1;
          act(`draw_${needle}`, `Draw up with the ${NEEDLE_LABEL[needle]}`,
            () => slow("prep_draw", () => {
              const r = prep.draw(m.id, { needle });
              if (!r.ok) { note(r.why); return; }
              note(r.text);
              record("medPrep", { id: m.id, action: "draw", needle, slow: r.slow, text: r.text });
              if (r.fault) prepFault(m.id, r.fault, r.text);
            }, slowBy), st.drawn ? "The syringe is already drawn." : null);
        }
        act("label", st.label ? `Syringe labelled ${st.label}` : `Label the syringe: ${m.short}`,
          () => slow("prep_label", () => { const r = prep.label(m.id, m.short); note(r.text ?? r.why);
            if (r.ok) record("medPrep", { id: m.id, action: "label", text: r.text }); }),
          st.label ? "The syringe is already labelled." : (!st.drawn ? "There is nothing in the syringe to label." : null));
        if (st.drawn || st.label) act("reset", "Start the preparation over",
          () => { prep.reset(m.id); note(`You set out a fresh ${m.short} syringe.`); });
        return out;
      },
    }));
  }
  /** The equipment-ring entries for opening sealed packs, by pack id. */
  function packActions(ids = []) {
    return ids.map((id) => packById(id)).filter(Boolean).map((p) => ({
      id: `pack_open_${p.id}`, label: packaging.isOpen(p.id) ? `${p.label} (open)` : `Open the ${p.label.toLowerCase()}`,
      ...(packaging.isOpen(p.id) ? { disabled: true, reason: "It is already open." } : {}),
      run: () => {
        const slowBy = openSlow({ gloves: ppe.gloves, walking: walking() });
        return slow("pack_open", () => {
          const r = packaging.open(p.id, { gloves: ppe.gloves, walking: walking() });
          if (!r.ok) { note(r.why); return null; }
          note(r.text);
          record("packOpen", { id: p.id, wrapper: r.wrapper, spent: r.spent, text: r.text });
          onPackOpen?.(r);
          return r;
        }, slowBy);
      },
    }));
  }

  // ---- W231: a hurt part touched or moved, and W232: a fear of needles or masks --------
  // Both read the patient's existing state and case data only. The rules are pure
  // (patientFlinch.js, patientFear.js); this turns them into what the player sees and what the
  // call record keeps, and sets the presentation values the body animates from.
  const awakeNow = () => {
    const c = runtime.vitals?._cons;
    return c === "awake" || c === "confused";
  };
  const caseHurt = () => hurtAreas({
    painAt: runtime.scenario.staging?.painAt ?? null,
    complaint: runtime.scenario.staging?.complaint ?? "",
    title: runtime.scenario.name ?? runtime.scenario.S?.title ?? "",
    impression: runtime.scenario.S?.impression ?? "",
    wounds: runtime.patient?.woundBleedByLocation ?? {},
  });
  /** The patient reacts to a hurt area being touched or moved. Returns the rule's result. */
  /** A cot tip at a curb: the patient flinches and braces through the existing face and flinch record. */
  function cotTip() {
    runtime.pres.flinch = 0.7; runtime.pres.flinchPart = "chest"; runtime.pres.flinchReact = "flinch";
    face.trigger("pain", now());
    note(`${Subj} flinches and braces as the cot tips.`);
    record("patientFlinch", { area: "whole body", react: "flinch", strength: 0.7, from: "cot" });
  }
  function flinchAt(area) {
    const pat = runtime.patient ?? {};
    const r = flinchFor({ area, hurt: caseHurt(), pain: runtime.vitals?.pain ?? pat.pain ?? 0,
      sensitivity: pat.painSensitivity ?? 1, awake: awakeNow() });
    if (r.react === "none") return r;
    runtime.pres.flinch = r.strength; runtime.pres.flinchPart = r.part; runtime.pres.flinchReact = r.react;
    face.trigger("pain", now());
    note(r.action);
    if (r.line) speak(`PATIENT: "${r.line}"`);
    record("patientFlinch", { area: r.part, react: r.react, strength: r.strength });
    return r;
  }
  /** The act id from the exam or a procedure, mapped to the body area it works on. */
  function flinchAct(id) {
    const area = areaForAction(id);
    return area ? flinchAt(area) : null;
  }
  /** A procedure that needs the part still: true when the patient lets it go ahead. */
  function flinchAllows(area) {
    const r = flinchAt(area);
    return !r.interrupt;
  }
  const fear = createPatientFear({ profile: fearProfileFor({ key: runtime.scenario.key, seed }) });
  const fearCtx = () => ({
    relationship: Math.max(0, runtime.patientOpen ?? 0),
    cooperation: patientCooperation(patientStyle, { action: "still", reassured: runtime.refusal?.track?.reassured ?? 0 }).score,
  });
  /** Bring a needle or mask near. False means the patient pulled away or refused, so it stops. */
  function fearGate(kind) {
    const r = fear.attempt(kind, { awake: awakeNow() });
    if (r.allowed) return true;
    runtime.pres.fear = 1; runtime.pres.fearKind = kind;
    face.trigger("fear", now());
    note(r.action.replace(/^They /, `${Subj} `));
    if (r.line) speak(`PATIENT: "${r.line}"`);
    record("patientFear", { kind, reaction: r.reaction, level: fear.levels[kind], blocked: true });
    return false;
  }
  /** The player's short reassurance or explanation action. Drops the fear one level. */
  function reassureFearAction(kind) {
    return slow(`fear_${kind}`, () => {
      const r = fear.reassure(kind, fearCtx());
      if (!r.action) return null;
      note(r.action);
      if (r.line) speak(`PATIENT: "${r.line}"`);
      if (r.allowed) face.trigger("relief", now());
      record("reassure", { who: "patient", what: "fear", kind });
      record("patientFear", { kind, reaction: r.allowed ? "calmed" : "waiting", level: r.level, resolved: r.allowed });
      return r;
    });
  }

  /** Waking a drowsy patient by name or touch: opens a short window, records the waking. */
  function wakePatient(how) {
    if (!isDrowsy(runtime.vitals)) { note(`${Subj} ${be} awake.`); return null; }
    const w = sleepy.wake(now(), how);
    if (!w) return null;
    runtime.rouse?.(WAKE_S);
    const text = how === "name"
      ? `You say ${poss} name clearly. ${Subj} wake${pr.plural ? "" : "s"} enough to look at you.`
      : `You touch ${poss} shoulder. ${Subj} wake${pr.plural ? "" : "s"} enough to look at you.`;
    note(text);
    record("finding", { what: "response", by: "player", key: `wake_${how}`, wokeBy: how, text: `Woke by ${how}.` });
    return w;
  }

  const ACTIONS = [
    { id: "rouse", label: "Tap shoulders and shout", run: () => slow("rouse", () => { const s = runtime.rouse(); note(s); record("finding", { what: "response", by: "player", key: "rouse", text: s }); }) },
    { id: "wake_name", label: "Wake by name", run: () => slow("wake_name", () => wakePatient("name")) },
    { id: "wake_touch", label: "Touch their shoulder", run: () => slow("wake_touch", () => wakePatient("touch")) },
    { id: "pupils", label: "Penlight: pupils", run: () => slow("pupils", () => { const s = runtime.pupils(); note(s); record("finding", { what: "pupils", text: s }); }) },
    // Looking at him: breathing, airway noise, color, skin, posture — every one of them read off
    // the engine (patientSigns.js), none of them a number and none of them a measurement.
    { id: "look", label: `Look at ${poss} breathing and color`, run: () => slow("look", () => {
      const line = signsLine(runtime.pres.signs ?? {}, poss, { color: seesColor() });
      if (!line) return;
      note(line); record("finding", { what: "appearance", text: line });
      exam.lookAtSkin();
    }) },
    // Fingers on the neck for ten seconds: whether there is one, and no number.
    { id: "carotid", label: `Feel for a carotid pulse`, run: () => slow("carotid", () => {
      const present = hasPulse(runtime.vitals);
      const text = present ? "You feel a carotid pulse." : "You feel no carotid pulse.";
      note(text); record("finding", { what: "pulse", present, text });
    }) },
    { id: "ox", label: () => (oxState.on ? "Remove finger pulse oximeter" : "Finger pulse oximeter on"), run: () => {
      oxState.on = !oxState.on; oxState.at = now();
      if (oxState.on) oxState.offset = oximeterOffset(Math.random);   // the sensor's own error, drawn once per attachment
      ox.style.display = oxState.on ? "block" : "none";
      note(oxState.on ? `Pulse oximeter on ${poss} right index finger.` : "Pulse oximeter off.");
      record(oxState.on ? "attach" : "detach", { id: "pulseox" });
    } },
    { id: "cuff", label: () => (bpHands.cuffed ? "Take the cuff off" : `Blood pressure cuff on ${poss} arm`),
      // Which size is the player's call, from the arm in front of them.
      children: () => (bpHands.cuffed ? [{ id: "cuff_off", label: "Take it off", run: removeCuff }]
        : Object.keys(CUFFS).map((k) => ({ id: `cuff_${k}`, label: `${k === "small" ? "Small adult" : k === "large" ? "Large adult" : "Adult"} cuff`, run: () => putCuff(k) }))) },
    { id: "steth", label: () => (bpHands.steth ? `Stethoscope off ${poss} arm` : `Stethoscope to the crook of ${poss} elbow`), run: () => bpHands.toggleSteth() },
    { id: "bvm", label: () => (bag.on ? "Take the mask off" : `Bag-valve-mask on ${poss} face`), run: () => {
      // Somebody awake and breathing well enough will not take a mask: the 2D game's own gate.
      const why = bag.on ? null : airwayBlockReason("bvm", { v: runtime.vitals, measuredSpo2: measured.spo2?.value });
      if (why) { note(why); return; }
      if (bag.on) { maskOff(); return; }
      if (!fearGate("mask")) return;
      bag.on = true; bag.down = null; bag.breaths = []; bag.helper = false;
      note(`You bring the mask to ${poss} face with the bag in your other hand.`); record("attach", { id: "bvm" });
      face.trigger("fear", now());
      // Hands-on in the 3D scene: placing and pressing the mask is the player's own work.
      api.bvm3d?.start();
    } },
    { id: "narcan", label: "Naloxone 4 mg intranasal", run: () => {
      // The carton goes into the player's hands (../interact/session.js); nothing is given
      // until a plunger is pressed with the nozzle in a nostril.
      api.onPick?.("naloxone");
      api.hands3d?.start();
    } },
    { id: "aspirin", label: "Aspirin", run: () => {
      // The blister pack is sealed until the player opens it (call/packaging.js).
      if (packaging.isSealed("tablets")) { note(sealedWhy("tablets")); return; }
      // The drug box's bottles go in front of the player (../interact/aspirinSession.js); nothing is
      // given until the tablets are in the patient's mouth.
      api.onPick?.("aspirin");
      api.pills3d?.start();
    } },
    { id: "nitro", label: "Nitroglycerin spray", run: () => {
      // The canister goes into the player's hands (../interact/nitroSession.js); nothing is given
      // until a primed spray lands in an open mouth.
      api.onPick?.("nitro");
      api.nitro3d?.start();
    } },
    { id: "epiAuto", label: "Epinephrine auto-injector", run: () => {
      // The injector goes into the player's hands (../interact/epiSession.js).
      if (!fearGate("needle")) return;
      if (!flinchAllows("legR")) return;
      api.onPick?.("epiAuto");
      api.epi3d?.start();
    } },
    // Intramuscular drugs: the syringe is aimed and pushed in the player's own hands
    // (../interact/imSession.js), and the angle the needle actually enters at decides the result.
    { id: "epiIM", label: "Epinephrine 0.5 mg IM", run: () => {
      if (!fearGate("needle")) return;
      if (!flinchAllows("legR")) return;
      noteGivePrep("epiIM");
      api.onPick?.("epiIM");
      api.im3d?.start({ actionId: "epiIM", drugId: "epiIM", doseId: "epiIM", drugName: "Epinephrine 0.5 mg" });
    } },
    { id: "glucagonIM", label: "Glucagon 1 mg IM", run: () => {
      if (!fearGate("needle")) return;
      if (!flinchAllows("legR")) return;
      noteGivePrep("glucagonIM");
      api.onPick?.("glucagonIM");
      api.im3d?.start({ actionId: "glucagonIM", drugId: "glucagon", doseId: "glucagon", drugName: "Glucagon 1 mg" });
    } },
    // Nebulized drugs: the mask and the flow dial are handled on the device itself
    // (../interact/nebSession.js), and the dialed flow decides the result.
    { id: "albuterolNeb", label: "Albuterol 5 mg neb", run: () => {
      if (!fearGate("mask")) return;
      api.onPick?.("albuterolNeb");
      api.neb3d?.start({ actionId: "albuterolNeb", drugId: "albuterol", doseId: "albuterol", drugName: "Albuterol 5 mg" });
    } },
    { id: "nebEpiTask", label: "Nebulized epinephrine", run: () => {
      if (!fearGate("mask")) return;
      api.onPick?.("nebEpiTask");
      api.neb3d?.start({ actionId: "nebEpiTask", drugId: "nebEpi", doseId: "nebEpi", drugName: "Nebulized epinephrine" });
    } },
    { id: "ipratropiumNeb", label: "Ipratropium 0.5 mg neb", run: () => {
      if (!fearGate("mask")) return;
      api.onPick?.("ipratropiumNeb");
      api.neb3d?.start({ actionId: "ipratropiumNeb", drugId: "ipratropium", doseId: "ipratropium", drugName: "Ipratropium 0.5 mg" });
    } },
    // Gloves start off: nothing puts them on but the player.
    { id: "gloves", label: () => (ppe.gloves ? "Take your gloves off" : "Put on gloves"), run: () => {
      ppe.gloves = !ppe.gloves;
      note(ppe.gloves ? "You pull on a pair of nitrile gloves." : "You peel your gloves off inside out.");
      record("ppe", { id: "gloves", on: ppe.gloves });
    } },
    { id: "cpr", label: () => (cpr.on ? "Stop compressions" : "Start chest compressions"), run: () => {
      if (cpr.on) { cpr.stop({ end: true }); return; }
      if (cpr.refusal()) { cpr.start(); return; }
      letGo(true); maskOff(); mechanical.stop({ quiet: true }); cpr.start();
    } },
    // Held with both hands until let go. The engine's own procedures (headTilt, jawThrust) open the airway.
    { id: "airway", label: () => (airwayHold ? "Let go of the head" : "Open the airway"),
      children: () => (airwayHold ? [{ id: "airway_off", label: "Let go", run: () => letGo(true) }]
        : [{ id: "headTilt", label: "Head tilt, chin lift", run: () => holdHead("headTilt") },
          { id: "jawThrust", label: "Jaw thrust", run: () => holdHead("jawThrust") }]) },
    // Rolling someone is a treatment, not a tidy-up: with the mouth below the pharynx, what is in
    // the pharynx leaves. Both hands are on them for the whole roll, which is why it sits in the
    // same let-go-first group as the head hold below.
    { id: "roll", label: () => (roll ? `Keep rolling ${pr.obj}` : `Move ${pr.obj}`),
      children: () => (sideOf(runtime.position)
        ? [{ id: "roll_supine", label: `Onto ${poss} back`, run: () => startRoll("supine") }]
        : ROLLABLE.map((t) => ({ id: `roll_${t}`, label: `Onto ${poss} ${t} side`, run: () => startRoll(t) }))) },
    // AIRWAY ADJUNCTS. No refusal here on purpose: an oral airway in a patient who still has a
    // gag is not blocked, it is gagged back out, which is the finding. Sizes are what is marked
    // on the devices; which one fits this patient is the player's own measurement to take.
    { id: "adjunct", label: () => (api.adjunct3d?.placed ? "Take the airway adjunct out" : "Airway adjunct"),
      children: () => (api.adjunct3d?.placed
        ? [{ id: "adjunct_out", label: "Take it out", run: pullAdjunct }]
        : [
          ...OPA_KEYS.map((n) => ({ id: `opa_${n}`, label: `Oral airway, size ${n}`, run: () => api.adjunct3d?.start("opa", n) })),
          ...NPA_KEYS.map((n) => ({ id: `npa_${n}`, label: `Nasal airway, ${n} Fr`, run: () => api.adjunct3d?.start("npa", n) })),
        ]) },
    // SUCTION. The mask comes off and the oxygen comes off the face to get the catheter in, which
    // is where the cost of a long pass comes from: nothing is reaching the lungs while it is in.
    { id: "suction", label: "Suction the airway", run: () => {
      maskOff();
      const was = api.oxygen3d?.onFace ? api.oxygen3d.device : null;
      if (was) { api.oxygen3d.takeOff(); note("You lift the oxygen off to get the catheter in."); record("detach", { id: O2_DEVICES[was].proc }); }
      api.suction3d?.start();
    } },
    // OXYGEN. Device, cylinder and flow are all the player's.
    { id: "oxygen", label: () => (api.oxygen3d?.onFace ? "Take the oxygen off" : "Oxygen"),
      children: () => (api.oxygen3d?.onFace
        ? [{ id: "o2_off", label: "Take it off", run: () => { const id = api.oxygen3d.takeOff(); note("You take the oxygen off."); if (id) record("detach", { id }); } }]
        : Object.entries(O2_DEVICES).map(([k, d]) => ({ id: `o2_${k}`, label: d.name, run: () => {
          if (d.proc !== "o2nc" && packaging.isSealed("oxygenMask")) { note(sealedWhy("oxygenMask")); return; }
          if (d.proc !== "o2nc" && !fearGate("mask")) return;
          api.oxygen3d?.start(k);
        } }))) },
    // BLOOD SUGAR. The meter is the one assessment tool that can be wrong: it reads the blood
    // that reached the fingertip, and in shock that is not the blood that is circulating. Which
    // finger, where on it, how deep, how hard to squeeze and which drop to use are all the
    // player's, and none of them is labelled.
    { id: "gluc", label: "Blood glucose", run: () => { if (!fearGate("needle")) return; if (!flinchAllows("armR")) return; api.fingerstick3d?.start(); } },
    // AVPU. Graded: a tap and a shout is the rouse above, and this is the scale it
    // puts the patient on, down to a painful stimulus for somebody who does not
    // answer to voice.
    { id: "avpu", label: "Grade responsiveness (AVPU)", run: () => slow("avpu", () => exam.avpu()) },
    // One look and one touch: the back of a hand to the forehead, a glance at the lips.
    { id: "skin", label: `Skin and lips: color, temperature, moisture`, run: () => slow("skin", () => exam.skin()) },
    // THE STROKE CHECK: they do it, you watch (./strokeCheck.js).
    { id: "fast", label: "Stroke check: face, arms, speech", children: () => stroke.steps() },
    // LISTENING TO THE CHEST, heard through the stethoscope. Breath sounds, field by field rather than one verdict per lung, because the
    // gradient is the finding: an effusion is dull at the base and clear at the apex,
    // and a player who only hears "dull on both sides" never learns to find the line.
    { id: "listen", label: `Listen to ${poss} chest`, children: () => {
      // The moves come after the fields, where the missing ones would have been: a player who
      // cannot hear the bases is told why and then shown what it would take to get there.
      const fields = exam.fields();
      const moves = exam.moves();
      const spots = exam.heartSpots();
      const heart = spots.length ? [{ id: "heart_sounds", label: "Heart sounds", children: () => spots }] : [];
      return exam.backReachable() ? [...fields, ...heart, ...moves]
        : [...fields, { id: "lung_back", label: "Behind, at the bases", run: () => note(BACK_OUT_OF_REACH) }, ...heart, ...moves];
    } },
    // HEAD-TO-TOE. The regions in survey order, each holding whatever the library
    // declares for it; a region with nothing to do on this patient is not offered.
    { id: "sweep", label: "Head-to-toe survey", children: () => exam.sweep() },
  ];
  // REASSESSMENT. Any check the crew has already done can be run again from one entry, and the
  // repeat is filed beside its last result (./reassess.js). The act is the same action the menu
  // already offers, with its own seconds and the same patient, so nothing new happens here.
  const RECHECK_ACTION = { rouse: "rouse", loc: "avpu", pupils: "pupils", skin: "skin", cyan: "skin",
    appearance: "look", pulse: "carotid" };
  function recheckLookup(key) {
    const act = RECHECK_ACTION[key];
    if (act) {
      const a = ACTIONS.find((x) => x.id === act);
      return a ? { id: a.id, run: () => { letGo(true); a.run(); } } : null;
    }
    if (key.startsWith("lung:")) {
      const f = exam.fields().find((x) => x.id === `lung_${key.slice(5)}`);
      return f ? { id: f.id, run: () => { letGo(true); f.run(); } } : null;
    }
    if (key.startsWith("heart:")) {
      const h = exam.heartSpots().find((x) => x.id === `heart_${key.slice(6)}`);
      return h ? { id: h.id, run: () => { letGo(true); h.run(); } } : null;
    }
    return null;
  }
  const recheckEntries = () => recheckList(reassess, recheckLookup);
  function maskOff(by = null) {
    if (!bag.on) return;
    bag.on = false; bag.down = null; bag.helper = false; bag.helperUp = null;
    runtime.stopBvm(); note(by === "patient" ? "The mask comes away in the patient's hand." : "You take the mask off.");
    record("detach", { id: "bvm", breaths: bag.breaths.length, ...(by ? { by } : {}) });
    api.bvm3d?.end();
  }
  const ppe = { gloves: false };
  const injuryRepeat = createInjuryRepeat();
  let airwayHold = null;
  // THE ROLL IN PROGRESS. Which way up they are belongs to the runtime, which is the one that knows
  // the staging; this is only the roll itself. Both hands are on the far shoulder and the far hip and
  // the body comes over while they stay there, so letting go part way leaves them part way over,
  // which the engine reads as a part-sized drain rather than as nothing. src/call/position.js owns
  // the vocabulary and the honest reading of ILCOR's own evidence for any of it.
  let roll = null; // { target, done } with done 0-1

  // ---- airway adjuncts, suction and oxygen (A5) --------------------------
  // The sessions do the physical work and the rules work out what it came to; this is where it
  // turns into what the player reads and into the record the handoff and the debrief draw on.
  /** The adjunct session has let go of a device. It is in the patient, or it never went in. */
  function adjunctPlaced({ kind, size, result }) {
    const oral = kind === "opa";
    const name = oral ? `size ${size} oral airway` : `${size} Fr nasal airway`;
    if (!result.seated) {
      if (result.fault === "turbinate") { note(`The tube will not pass. ${poss} nose starts to bleed.`); record("procedure", { id: kind, size, seated: false, fault: result.fault }); }
      else note(`The ${name} does not go in.`);
      if (result.traumaFluid > 0) runtime.adjunctAttempt(kind, { stimulus: result.gagStimulus, traumaFluid: result.traumaFluid });
      return;
    }
    runtime.adjunctIn(kind, { obstruction: result.obstruction, opensAirway: result.opensAirway });
    record("procedure", { id: kind, size, fit: result.fit, opens: result.opensAirway, fault: result.fault });
    if (result.opensAirway) { note(oral ? `The ${name} seats at the teeth. The snoring stops.` : `The ${name} slides back along the floor of the nose and seats at the nostril.`); face.trigger("relief", now()); }
    else if (result.fault === "long") note(`The ${name} is in, but it goes a long way back and the breathing has not changed.`);
    else if (result.fault === "short") note(`The ${name} is in, but the snoring is no better.`);
    else if (result.fault === "tongueBack") note(`The ${name} is in. The snoring is worse than it was.`);
    else if (result.fault === "palate") note(`The ${name} is in, and there is blood at the back of the mouth.`);
    else note(`The ${name} is in.`);
    // The patient's own answer to having it there: the engine's call, not the scene's.
    const reflex = runtime.adjunctAttempt(kind, { stimulus: result.gagStimulus, traumaFluid: result.traumaFluid });
    for (const line of reflex.events) note(line);
    if (reflex.expelled) {
      runtime.adjunctOut();
      api.adjunct3d?.remove();
      note(`${Subj} spits the airway out.`);
      record("detach", { id: kind, reason: "gagged" });
    }
    if (reflex.vomited) record("finding", { what: "vomit", text: "Vomit in the airway." });
  }
  function pullAdjunct() {
    const had = api.adjunct3d?.remove();
    runtime.adjunctOut();
    if (had) { note("You pull the airway adjunct back out."); record("detach", { id: had.kind }); }
  }
  /** One suction pass is over. */
  function suctioned(r) {
    const bits = [];
    if (r.cleared > 0.05) { bits.push("Fluid comes up the tube."); face.trigger("relief", now()); }
    else bits.push("Almost nothing comes up.");
    if (r.pushedShunt > 0.005) bits.push("Some of it goes the other way.");
    if (r.tooDeep) bits.push(`The catheter went past where you could see.`);
    if (r.overBy > 0) bits.push(`That pass ran ${Math.round(r.seconds)} seconds.`);
    note(bits.join(" "));
    record("procedure", { id: "suction", cleared: Math.round(r.cleared * 100) / 100,
      seconds: Math.round(r.seconds * 10) / 10, tooDeep: r.tooDeep, pushed: Math.round(r.pushedShunt * 1000) / 1000 });
  }
  function suctionOff() { note("You take the catheter out of the mouth."); }
  /** The lancet has fired. What the player sees is the finger, not a score. */
  function lanced(r) {
    if (!r.struck) { note(r.why); return; }
    if (r.pain > 0.5 || r.flinch > 0.45) face.trigger("pain", now());
    const bits = [`The lancet goes into ${poss} ${r.finger} finger${r.onSide ? ", on the side of the ball" : ", in the middle of the pad"}.`];
    if (!r.broke) bits.push(r.why);
    if (!r.cleaned) bits.push("That tip was never wiped.");
    if (r.wet) bits.push("The alcohol is still wet.");
    if (r.flinch > 0.45) bits.push(`${Subj} pull${pr.plural ? "" : "s"} ${poss} hand back.`);
    else if (r.pain > 0.5) bits.push(`${Subj} wince${pr.plural ? "" : "s"}.`);
    if (r.pain > 0.2 || r.flinch > 0.2) bits.push(`${Subj} ${patientPainBehavior(patientStyle)}`);
    note(bits.join(" "));
  }
  /** The meter has finished counting. This is the one place a glucose gets charted in 3D. */
  function fingerstickRead(r) {
    if (r.error) { note(`The meter shows an error. ${r.why}`); record("procedure", { id: "gluc", error: r.error }); return; }
    measured.glu = { value: r.mgdl, at: now() };
    note(`The meter reads ${r.mgdl} milligrams per deciliter.`);
    record("procedure", { id: "gluc", mgdl: r.mgdl,
      finger: r.site?.finger ?? null, onSide: !!r.site?.onSide,
      depthMm: r.site ? Math.round(r.site.depthMm * 10) / 10 : null,
      milked: !!r.technique?.milked, wet: !!r.technique?.wet, firstDrop: !!r.technique?.firstDrop });
  }
  function fingerstickOff(r) { note(r?.shown ? "You put the meter down." : "You put the meter down without a reading."); }
  function oxygenPlaced({ device, flowLpm, by }) {
    const d = O2_DEVICES[device];
    if (!by) note(`${d.name} on ${poss} face at ${flowLpm} liters a minute.`); // the partner says their own
    face.trigger("fear", now());
    face.trigger("relief", now());
    record("attach", { id: d.proc, flowLpm, ...(by && { by }) });
  }
  function oxygenRemoved({ device, id }) {
    note(`You take the ${O2_DEVICES[device].name.toLowerCase()} off.`);
    if (id) record("detach", { id });
  }
  function holdHead(id) {
    cpr.stop();
    airwayHold = id;
    face.trigger("fear", now());
    runtime.give(id);
    note(id === "headTilt" ? `One hand on ${poss} forehead, two fingers under the chin, and you tip the head back.`
      : `Fingers behind the angles of ${poss} jaw, thumbs on the cheekbones, and you lift the jaw forward.`);
    record("procedure", { id });
  }
  function letGo(said) {
    cpr.stop({ quiet: !said });
    if (roll) {
      // Stopping part way through is a real outcome, not a cancel: the body stays where it was let
      // go of, and the engine keeps draining it at that reduced rate.
      record("release", { id: "roll", to: roll.target, done: +roll.done.toFixed(2) });
      if (said && roll.done < 1) note(`You let go with ${pr.obj} part way over.`);
      roll = null;
    }
    if (!airwayHold) return;
    record("release", { id: airwayHold });
    airwayHold = null;
    if (said) note("You let go of the head.");
  }

  /**
   * Start rolling them. The scene decides the two things position.js asks about: whether this
   * patient needs to stay flat for compressions, and whether the mechanism was traumatic, which is
   * exactly the population ILCOR's own review excluded.
   */
  function startRoll(target) {
    const why = rollBlocked({ position: runtime.position, target,
      arrest: !(runtime.vitals.hr > 0), trauma: runtime.scenario.cat === "trauma" });
    if (why === "arrest") { note(`${Subj} ${be} in cardiac arrest. ${Subj} ${be} staying flat.`); return; }
    if (why === "trauma") { note(`Not with this mechanism. Rolling ${pr.obj} single-handed would take the spine with it.`); return; }
    if (why) return;
    roll = { target, done: 0 };
    face.trigger("fear", now());
    note(target === "supine" ? `You take ${poss} shoulder and hip and bring ${pr.obj} back down.`
      : `${Poss} far arm across the chest, far knee up, and you pull the shoulder and the hip toward you.`);
  }

  /**
   * Drive the roll. Called every frame by game/call3d.js while the hands are on them. The engine is
   * told the progress, not just the end state, so half a roll is half a drain.
   */
  function rollTick(dt) {
    if (!roll) return;
    const was = runtime.position;
    roll.done = Math.min(1, roll.done + dt / ROLL_S);
    runtime.setPosition(roll.target, roll.done);
    if (roll.done < 1) return;
    const landed = roll.target;
    roll = null;
    note(target_note(was, landed));
    record("procedure", { id: "position", to: landed, from: was });
    // The engine's own `recovery` procedure is the latch that holds the airway open (procedures.js
    // airwayFix), the same one a head tilt sets. Rolling someone is the hands-free way to hold it.
    if (sideOf(runtime.position)) runtime.give("recovery");
  }

  const target_note = (was, now) => (sideOf(now)
    ? `${Subj} ${be} on ${poss} ${sideOf(now)} side, head down, mouth the lowest point of the airway.`
    : `${Subj} ${be} flat on ${poss} back again${sideOf(was) ? ", off the recovery position" : ""}.`);
  // Both hands are on the head while it is held: any other job takes them off it.
  for (const a of ACTIONS) {
    if (a.id === "airway" || a.id === "gloves" || a.id === "cpr") continue;
    const take = (run) => () => { letGo(true); run(); };
    if (a.run) { a.raw = a.run; a.run = take(a.run); }
    if (a.children) { const kids = a.children; a.children = () => kids().map((c) => ({ ...c, run: take(c.run) })); }
  }

  // The mechanical CPR device, worked step by step from the patient's own ring.
  ACTIONS.push({ id: "mech_cpr", label: () => (mechanical.running ? "Mechanical CPR device (running)" : "Mechanical CPR device"),
    children: () => mechanical.actions() });

  /** Actions a separate kit brings (./vascularKit.js): starting one takes the hands off the head too. */
  function add(list) {
    const take = (node) => ({ ...node,
      ...(node.run ? { run: () => {
        letGo(true);
        const id = String(node.id ?? "");
        const limb = /^(?:iv|io)_(armR|armL|legR|legL)/.exec(id);
        if (/^(?:iv|io)_/.test(id) && !fearGate("needle")) return;
        if (limb && !flinchAllows(limb[1])) return;
        node.run();
      } } : {}),
      ...(node.children ? { children: () => node.children().map(take) } : {}) });
    ACTIONS.push(...list.map(take));
  }

  // ---- what the patient and the bystander did (A6) ----------------------
  /** A line somebody says out loud: into the feed, and out of their own mouth if a voice is up. */
  function speak(line, toBystander = false, manner = null) {
    note(line.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
    talk?.say([{ say: line, ...(manner ? { manner } : {}) }], { toBystander });
  }

  // The runtime works these out from engine state; this turns them into what the player reads and
  // into the record the handoff and the debrief draw on. Nothing here decides any of it.
  function drainChanges() {
    for (const c of runtime.takeChanges?.() ?? []) {
      if (c.kind === "vomit") {
        note(`${Subj} turns ${poss} head and vomits.`);
        record("finding", { what: "vomit", text: `Vomited (${c.cause}). Airway fluid ${c.airwayFluid.toFixed(2)}.` });
      } else if (c.kind === "woke") {
        note(c.withdrawal > 0.45
          ? `${Subj} comes round all at once, eyes wide, soaked, swearing at you.`
          : `${Subj} opens ${poss} eyes and looks at you.`);
        record("finding", { what: "response", text: `Woke${c.withdrawal > 0.45 ? " agitated, in withdrawal" : ""}.` });
      } else if (c.kind === "wentUnder") {
        note(`${Subj} stops answering you. ${Poss} eyes close again.`);
        record("finding", { what: "response", text: "Went back under." });
      } else if (c.kind === "refusal") {
        if (c.state === "refusing") {
          note(`${Subj} pushes your hands away.`);
          speak(`PATIENT: "Get off me. I'm not going anywhere with you."`);
          record("refusal", { id: "patient refuses care", capacity: c.capacity.has, blockers: c.capacity.blockers, drive: c.drive });
        } else {
          note(`${Subj} stops fighting you and sits back.`);
          speak(`PATIENT: "All right. All right."`);
          record("refusal", { id: "patient agrees to go", capacity: c.capacity.has, drive: c.drive });
        }
      } else if (c.kind === "civilianAction") {
        // W139: the action is shown first, then the short line that follows it.
        const who = String(c.who ?? "caller");
        note(`The ${who} ${c.action?.movement ?? "moves"}.`);
        if (c.line) speak(`${who.toUpperCase()}: "${c.line}"`, true);
      } else if (c.kind === "bystanderSays") {
        speak(c.say, true);
      }
    }
  }

  function update() {
    bodyView?.update(exposedRegions(bodyClothing, runtime.state));
    smellTick();
    cpr.update();
    mechanical.update();
    updateBp();
    ears.update();
    stroke.update();
    if (isDrowsy(runtime.vitals)) {
      const faded = sleepy.fade(now());
      if (faded) { note(faded.note); record("finding", { what: "response", key: "drowsy", text: "Faded again while drowsy." }); }
    }
    runtime.pres.expression = face.at({ now: now(), cons: runtime.vitals._cons, signs: runtime.pres.signs ?? {}, vitals: runtime.vitals });
    // A6. The one thing patientSigns cannot read off the engine: whether anything is physically
    // holding the airway open right now (a hand, or a device that is actually in and working).
    runtime.holdingAirway?.(!!airwayHold || !!api.adjunct3d?.placed);
    drainChanges();
    // A head-injured patient who is awake asks the same short question again, in their own voice.
    const repeated = injuryRepeat.update({ now: now(), atSide: runtime.state.onSceneAt != null,
      awake: runtime.vitals._cons === "awake", patient: runtime.patient,
      quiet: !runtime.refusal?.refusing && !bag.on && !talk?.open });
    if (repeated) speak(`PATIENT: "${repeated}"`);
    // A scared, awake patient sometimes asks whether they will be okay (W233).
    const askedLine = reassurance.update({ now: now(), atSide: runtime.state.onSceneAt != null,
      awake: runtime.vitals._cons === "awake", scared: isScared({ signs: runtime.pres?.signs ?? {}, patient: runtime.patient ?? {} }),
      quiet: !runtime.refusal?.refusing && !bag.on && !talk?.open });
    if (askedLine) {
      speak(`PATIENT: "${askedLine}"`);
      api.onPatientAsk?.(askedLine, ANSWER_CHOICES);
    }
    // Once a second the bagging so far is judged and handed to the patient.
    // The partner squeezing: one breath every 6 s held for 1 s (0.625 of the bag), the AHA adult
    // rate with a pulse. Their technique is not yet a partner trait, so every squeeze is the same.
    if (bag.on && bag.helper) {
      const t = now();
      if (bag.down == null && t >= bag.helperNext) { bag.down = t; bag.helperUp = t + 1; bag.helperNext = t + 6; }
      else if (bag.helperUp != null && t >= bag.helperUp) bagBreath();
    }
    if (bag.on && bag.breaths.length && now() - bag.lastPush >= 1) {
      bag.lastPush = now();
      const q = bvmQuality(bag.breaths, now() * 1000, { floor: bag.seal ? 0 : 0.2 });
      // The seal as it is right now, not as it was at the last squeeze: a mask lifted between
      // breaths stops delivering oxygen at once, and the engine should hear about it within the
      // second. Without the hands-on mask there is no seal to read and the ring path keeps 1.
      if (q) runtime.bvm(q.volQ, q.rateQ, bag.seal ? bag.seal() : 1);
    }
    if (!oxState.on) return;
    const t = now();
    if (t - oxState.at < OXIMETER_ACQUIRE_S) { ox.textContent = "SpO2 --  PR --"; return; }
    if (t - oxState.last < 1) return; // the display refreshes about once a second
    oxState.last = t;
    const v = runtime.vitals;
    const shown = v.spo2 == null ? null : oximeterReading(v.spo2, oxState.offset);
    ox.textContent = `SpO2 ${shown ?? "--"}%  PR ${v.hr ?? "--"}`;
    // The reading on the screen is the reading on the record: same number, same time.
    if (shown != null) measured.spo2 = { value: shown, at: t };
    if (v.hr != null) measured.pr = { value: v.hr, at: t };
  }

  /** A typed or spoken question to the patient or to whoever is with them, calm or shouted. */
  function ask(text, { toBystander = false, tone = null } = {}) {
    const q = text.trim();
    if (!q) return [];
    const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const who = toBystander ? "bystander" : "patient";
    const whoLabel = toBystander ? (runtime.scenario.staging.bystander?.label ?? "caller").toUpperCase() : "PATIENT";
    // W310: the caller is not in the room. Nothing reaches them and they do not answer.
    if (toBystander && runtime.family?.state?.away) {
      const out = `The ${whoLabel.toLowerCase()} is out of the room.`;
      note(out);
      return [{ say: out, outOfRoom: true }];
    }
    const saidTone = toneState.hear(who, tone ?? toneState.tone);
    talk?.setManner?.(who, saidTone.manner);
    const canReact = toBystander ? !!runtime.scenario.staging.bystander : runtime.vitals._cons === "awake";
    const reaction = canReact && saidTone.reaction ? [{ say: `${whoLabel}: "${saidTone.reaction}"` }] : [];
    note(saidAs(saidTone.tone, esc(q)));
    record("tone", { who, tone: saidTone.tone, manner: saidTone.mannerName, reaction: saidTone.reaction });
    const otherLabel = who === "bystander" ? "the patient" : (runtime.scenario.staging?.bystander?.label ?? "family member");
    const hasOther = who === "bystander"
      ? runtime.vitals._cons === "awake"
      : !!runtime.scenario.staging?.bystander && !runtime.family?.state?.away;
    const commGate = comm.gate(who, { text: q, now: now(), hasOther, otherLabel });
    if (!commGate.allow) {
      const line = commGate.spoken ? `${whoLabel}: "${commGate.line}"` : commGate.line;
      note(esc(line));
      record("communication", { who, barrier: commGate.barrier, why: commGate.why, needs: commGate.needs,
        ...(commGate.notLinedUp ? { notLinedUp: true } : {}) });
      const heard = [{ say: line, communication: commGate.why, needs: commGate.needs }];
      talk?.say(heard, { toBystander });
      return heard;
    }
    const commVia = commGate.via ?? null;
    const commNote = comm.noteFor(who, commGate, { otherLabel });
    if (commVia) record("communication", { who, barrier: commGate.barrier, via: commVia, exact: commGate.exact !== false });
    // A drowsy patient fades between questions: wake them by name or touch to ask, and if they
    // fade again without a wake window their question waits.
    if (!toBystander && isDrowsy(runtime.vitals) && !sleepy.awake(now())) {
      const line = `${Subj} ${be} drowsy and does not answer. Wake ${pr.obj} by name or touch first.`;
      note(line);
      record("finding", { what: "response", key: "drowsy", text: "Drowsy and did not answer until woken." });
      return [{ say: line, drowsy: true, needsWake: ["name", "touch"] }];
    }
    if (/allerg/i.test(q)) askedAllergies = true;
    // Before nitroglycerin: the drugs that must not meet it. No call's history names one, so an
    // awake patient asked outright says no.
    if (ED_DRUG.test(q) && !toBystander) {
      askedEdDrugs = true;
      if (runtime.vitals._cons === "awake") {
        const heard = [{ say: `PATIENT: "No, nothing like that."` }, ...reaction];
        for (const h of heard) note(esc(h.say));
        talk?.say(heard, { toBystander });
        return heard;
      }
    }
    // A6. The crew's own words are the only thing that settles either of them: no prompt says so,
    // no entry in the ring offers it, and nothing on screen shows how settled they are. Saying it
    // twice adds nothing, because each is already at its ceiling.
    let ack = null;
    if (toBystander) {
      // Whatever they asked is answered by any line that is not a question back (family.js).
      if (answersFamily(q) && runtime.family?.answer()) ack = `"Okay. Okay."`;
      // reassuresFamily returns WHICH of their fears the line spoke to, and an empty list is
      // "nothing landed" — tested by length, because every array is truthy.
      const eased = reassuresFamily(q);
      if (eased.length && runtime.family?.reassure(eased)) record("reassure", { who: "bystander", eased: eased.join(",") });
      if (eased.length) ack ??= `"Okay. Okay."`;
      // W139: talking them round resolves a refusal or interference; care is never blocked by it.
      if ((eased.length || answersFamily(q)) && runtime.family?.talkRound) runtime.family.talkRound(q);
      if (tellsToStandBack(q)) {
        if (runtime.family?.standBack()) record("direct", { who: "bystander", what: "stand back" });
        ack ??= `"Okay. Sorry."`;
      }
    } else if (reassuresPatient(q) && runtime.refusal?.reassure(1)) {
      record("reassure", { who: "patient" });
    }
    // Orientation questions are kept: the refusal form is audited against what was really asked.
    const oriented = !toBystander && runtime.vitals._cons === "awake" ? orientationAsked(q) : [];
    for (const id of oriented) record("orientation", { id });
    const facts = { name: runtime.state.patientName, hour: runtime.hour };
    const placeOrTime = oriented.filter((id) => id === "place" || id === "time");
    // Private answers wait until bystanders or family are out of the room or have stepped away.
    const privateAsk = !toBystander && runtime.vitals._cons === "awake" ? privateTopic(q) : null;
    if (privateAsk) {
      const fam = runtime.family;
      const gate = privateGate({ topic: privateAsk, bystanderPresent: !!runtime.scenario.staging?.bystander,
        away: !!fam?.state?.away, steppedBack: !!fam?.state?.toldToStandBack });
      if (gate.blocked) {
        const line = `PATIENT: "${deferredLine(privateAsk)}"`;
        const held = [{ say: line }, ...reaction];
        for (const h of held) if (h.say) note(esc(h.say));
        record("privateDeferred", { topic: privateAsk, text: deferredLine(privateAsk) });
        talk?.say(held, { toBystander });
        return held;
      }
      record("privateAnswer", { topic: privateAsk });
    }
    let heard = placeOrTime.length && placeOrTime.length === oriented.length
      ? placeOrTime.map((id) => ({ say: `PATIENT: ${patientOrientationAnswer(id, facts, patientStyle)}` }))
      : interview(runtime.state, runtime.vitals, q, runtime.scenario,
        { toBystander, reassured: runtime.family ? runtime.family.reassured : 1 });
    // W144: a caller can repeat the patient's age wrongly. It is a wrong number from the age they
    // already gave, never a new reading or a new history. Asking again gets a correction.
    if (toBystander && /\b(age|how old)\b/i.test(q) && runtime.scenario.age != null) {
      const age = runtime.scenario.age;
      if (ageWrong != null) {
        heard = heard.map((h) => {
          const fix = (s) => s?.replace(String(ageWrong), String(age)).replace(/: "/, ': "Sorry, I misspoke. ');
          return { ...h, ...(h.say ? { say: fix(h.say) } : {}), ...(h.find ? { find: fix(h.find) } : {}) };
        });
        ageWrong = null;
      } else if (heard.length) {
        const mis = rollMistake({ role: "family", panic: runtime.family?.panic ?? 0, mood: "steady", near: true,
          hearing: 1, running: false, languageMismatch: 0 }, rng);
        if (mis?.kind === "wrongNumber") {
          const bad = wrongNumber(age);
          if (bad !== age) {
            ageWrong = bad;
            heard = heard.map((h) => ({ ...h, ...(h.say ? { say: h.say.replace(String(age), String(bad)) } : {}),
              ...(h.find ? { find: h.find.replace(String(age), String(bad)) } : {}) }));
          }
        }
      }
    }
    // Nothing the patient themselves said (the script had no line for it): they answer the plain question.
    if (oriented.length && !heard.some((h) => h.say?.startsWith("PATIENT:"))) heard = oriented.map((id) => ({ say: `PATIENT: ${patientOrientationAnswer(id, facts, patientStyle)}` }));
    if (!toBystander) heard = heard.map((h) => (h.say?.startsWith("PATIENT:")
      ? { ...h, say: shapePatientAnswer(h.say, patientStyle, { pain: /\b(pain|hurt|sore)\b/i.test(q) }) } : h));
    // A line that was not a history question gets taken in, not met with "I don't know".
    if (ack && heard.every((h) => h.unmatched)) heard = [{ say: `${(runtime.scenario.staging.bystander?.label ?? "caller").toUpperCase()}: ${ack}` }];
    // Within a wake window a drowsy patient can lose the rest of an answer. The full line is kept
    // and recovered after they are woken again; the notes say both what happened and that they woke.
    if (!toBystander && isDrowsy(runtime.vitals)) {
      const patientLine = heard.find((h) => h.say?.startsWith("PATIENT:"));
      const full = patientLine?.say ?? "";
      const r = sleepy.answer(now(), full);
      if (r.status === "lost") {
        const short = r.partial ? `PATIENT: "${r.partial}"` : null;
        if (short && patientLine) heard = heard.map((h) => (h === patientLine ? { ...h, say: short } : h));
        note(r.partial ? `${Subj} murmur${pr.plural ? "" : "s"} a few words, then ${poss} eyes close. You lose the rest of the answer.` : r.note);
        record("finding", { what: "response", key: "answer_lost", partial: r.partial, text: "Faded part way through an answer." });
      } else if (r.status === "recovered") {
        if (patientLine) heard = heard.map((h) => (h === patientLine ? { ...h, say: r.say } : h));
        else heard = [...heard, { say: r.say }];
        note(r.note);
        record("finding", { what: "response", key: "answer_recovered", text: "Recovered the rest of the answer after waking." });
      }
    }
    const deliver = (list) => {
      if (commNote) note(esc(commNote));
      const all = [...list, ...reaction];
      for (const h of all) {
        if (/allerg/i.test(`${h.say ?? ""} ${h.find ?? ""}`)) askedAllergies = true;
        if (h.say) note(esc(h.say)); // a model's words are text, never markup
        if (h.find) record("finding", { what: `history:${h.find}`, text: h.find });
      }
      talk?.say(all, { toBystander });
    };
    const better = talk?.improve(q, heard, { toBystander });
    if (better) heard.pending = better.then(deliver);
    else deliver(heard);
    return heard;
  }
  let talk = null;
  let askedAllergies = false, askedEdDrugs = false, ageWrong = null;
  /** Nitroglycerin spray (../interact/nitroSession.js): asked to open up, then what each press did. */
  /** The auto-injector (../interact/epiSession.js): fired, a dud, into the thumb, taken out. */
  function epiFired() { face.trigger("pain", now()); face.trigger("fear", now()); note(runtime.vitals._cons === "awake" ? `It clicks against ${poss} thigh. ${Subj} flinch${pr.plural ? "" : "es"}.` : `It clicks against ${poss} thigh.`); }
  function epiDud(what) { note(what === "spent" ? "It has already fired. Nothing happens." : "You push, and nothing happens."); }
  function epiThumb() { note("It clicks, and the needle goes into your own thumb."); record("wasted", { id: "epiAuto", how: "thumb" }); }
  function epiOut({ held, mg }) {
    // What went in is what was held in, which the engine scales for itself.
    runtime.give("epiAuto", mg);
    face.trigger("relief", now());
    note("You draw the injector out.");
    record("dose", { id: "epiAuto", injector: true, held: Math.round(held * 10) / 10, early: mg < DOSE_MG });
  }
  /** The intramuscular syringe (../interact/imSession.js): the site, the angle and the push. */
  function imResult(r) {
    const deg = Number.isFinite(r.angle) ? Math.round(r.angle) : null;
    if (!r.ok) {
      note(r.why);
      if (r.fast) face.trigger("pain", now());
      record("wasted", { id: r.doseId, drug: r.drugId, route: "IM", how: r.how || "entry", angle: deg, taut: !!r.taut });
      return;
    }
    runtime.give(r.doseId);
    face.trigger("relief", now());
    note(`You inject ${r.drugName} into ${poss} thigh and press the site.`);
    record("dose", { id: r.doseId, drug: r.drugId, route: "IM", angle: deg, taut: true });
  }
  /** The nebulizer (../interact/nebSession.js): the mask on the face and the flow dialed on the device. */
  function nebResult(r) {
    if (!r.ok) {
      note(r.why);
      record("wasted", { id: r.doseId, drug: r.drugId, route: "NEB", how: "flow", flowLpm: r.flow });
      return;
    }
    runtime.give(r.doseId);
    face.trigger("relief", now());
    note(`${r.drugName} is running on the nebulizer at ${r.flow} liters a minute.`);
    record("dose", { id: r.doseId, drug: r.drugId, route: "NEB", flowLpm: r.flow });
  }
  function toldToOpen(awake) {
    note(`YOU: "Open your mouth and lift your tongue for me."`);
    if (!awake) { note(`${Subj} do${pr.plural ? "" : "es"} not respond.`); return; }
    const coop = patientCooperation(patientStyle, { action: "open", reassured: comfortCoop });
    note(`${Subj} ${coop.line}`);
  }
  function nitroSprayed({ what, mg, shaken }) {
    if (what === "dry") { note("The button goes down and nothing comes out."); return; }
    if (what === "air") { note("A spray goes into the air."); return; }
    if (what !== "mouth") {
      note(what === "self" ? "The spray comes back at you." : what === "lips" ? `The spray wets ${poss} closed lips.` : `The spray drifts past ${poss} face.`);
      record("wasted", { id: "nitro", how: what });
      return;
    }
    const sbp = measured.bp?.value?.sys ?? measured.bp?.value?.sbp ?? null;
    // Part of a spray is part of a dose, which the engine scales for itself.
    runtime.give("nitro", mg);
    face.trigger("relief", now());
    note(`${mg < SPRAY_MG ? "A thin puff" : "A spray"} lands under ${poss} tongue.`);
    record("dose", { id: "nitro", sprayed: true, part: mg < SPRAY_MG, shaken: !!shaken, sbp, askedEdDrugs, askedAllergies });
  }
  /** Tablets from the drug box (../interact/aspirinSession.js): into the mouth, then down or not. */
  const tablets = createLedger();
  function tabletsInMouth(t, awake) {
    const what = t.count === 1 ? "tablet" : `${t.count} tablets`;
    if (awake) { face.trigger("relief", now()); note(`${Subj} ${patientCooperation(patientStyle, { action: "tablets", reassured: comfortCoop }).line}`); return; }
    // Not awake: nothing is swallowed, so nothing is given.
    note(`The ${what} sit${t.count === 1 ? "s" : ""} in ${poss} mouth. ${Subj} do${pr.plural ? "" : "es"} not swallow.`);
    for (const [drug, mg] of Object.entries(t.mg)) record("dose", { id: "tablets", name: drug, mg, count: t.count, held: true });
  }
  function tabletsSpilled() { note("Tablets scatter on the floor."); }
  function toldToChew() { note(`YOU: "Chew these up. Don't swallow them whole."`); }
  function tabletsTaken(t) {
    note(t.chewed ? `${Subj} chew${pr.plural ? "" : "s"} them up and swallow${pr.plural ? "" : "s"}.` : `${Subj} swallow${pr.plural ? "" : "s"} them whole.`);
    const doses = tablets.swallow(t);
    for (const id of doses) runtime.give(id);
    for (const [drug, mg] of Object.entries(t.mg)) {
      const id = drug === "aspirin" ? "aspirin" : "otcAnalgesic";
      record("dose", { id: doses.includes(id) ? id : "tablets", name: drug, mg, count: t.count, chewed: t.chewed, askedAllergies });
    }
  }
  /** The end of a hands-on naloxone device: what reached the nose, if anything.
   *  One 4 mg/0.1 mL device per dose; repeat every 2-3 min as needed (nasal spray label). [A] */
  function sprayed({ mg, target, where }) {
    if (!mg) {
      note(where === "air" ? "You press the plunger. The spray goes into the air." : "You press the plunger. The spray runs down the face.");
      record("wasted", { id: "naloxone_in", how: where });
      return;
    }
    runtime.give("naloxone_in", mg);
    face.trigger("relief", now());
    note(`Naloxone ${mg} mg into the ${target} nostril.`);
    record("dose", { id: "naloxone_in", amount: mg, route: "IN" });
  }

  /** Radio traffic reached an awake patient because the crew radio was out loud. */
  function hearRadio(text) {
    const line = String(text ?? "").trim();
    if (!line || runtime.vitals._cons !== "awake") return false;
    speak(`PATIENT: "I heard that on your radio."`);
    record("radioHeard", { who: "patient", text: line.slice(0, 140) });
    return true;
  }

  /** The player's short answer to the patient's own question (W233). It is recorded and kept. */
  function answerPatient(id) {
    const a = reassurance.answer(id);
    if (!a) return null;
    if (a.said) note(`YOU: "${a.said}"`);
    if (a.id === "reassure" || a.id === "comfort") face.trigger("relief", now());
    talk?.setPatientManner?.(a.manner);
    speak(`PATIENT: "${a.reaction}"`);
    record("reassure", { who: "patient", answer: a.id, said: a.said, reaction: a.reaction, manner: a.mannerName });
    return a;
  }
  const api = { ask, update, note, record, add, freeHands: () => letGo(true), events, setTalk: (t) => { talk = t; }, sprayed, hands3d: null, onPick: null, run: (id) => ACTIONS.find((a) => a.id === id)?.run(), faceEvent: (kind) => face.trigger(kind, now()),
    // W261 and W277: preparation and sealed packs, for the equipment ring and the other actions.
    prepActions, packActions, packLitter: () => packaging.litter(), packagingOpen: (id) => packaging.isOpen(id),
    sealedWhy: (use) => sealedWhy(use),
    onPatientAsk: null, answerPatient, hearRadio, mechanical, reassurance,
    // The hands-on airway sessions (../interact/), set by the scene, and what they report back.
    adjunct3d: null, suction3d: null, oxygen3d: null, fingerstick3d: null, pills3d: null, nitro3d: null, epi3d: null,
    im3d: null, neb3d: null,
    epiFired, epiDud, epiThumb, epiOut, imResult, nebResult,
    toldToOpen, nitroSprayed,
    tabletsInMouth, tabletsSpilled, toldToChew, tabletsTaken,
    adjunctPlaced, suctioned, suctionOff, lanced, fingerstickRead, fingerstickOff, oxygenPlaced, oxygenRemoved,
    /** Both hands off the patient at once: "Clear!" (call/cardiac.js). */
    handsOff() { letGo(true); maskOff(); mechanical.stop({ quiet: true }); },
    /** Only your compressions end: you reach for something else, or somebody takes over. */
    offChest(opts) { return cpr.stop(opts); },
    /** Your compressions, for the scene, the monitor and the touch button. */
    cpr,
    /** The patient's own actions, for the interaction ring to list. Reassess once any check is done. */
    actions: () => {
      const repeat = recheckEntries();
      return repeat.length ? [...ACTIONS, { id: "reassess", label: "Reassess", children: () => recheckEntries() }] : ACTIONS;
    },
    /** A handled comfort need raises cooperation on the existing patientCooperation scale. */
    setComfortCooperation(v) { comfortCoop = Math.max(0, Math.min(1, Number(v) || 0)); },
    /** Ways to get a question through when hearing, language or confusion gets in the way. */
    communicationActions: (who, { hasOther = true } = {}) => {
      const barrier = comm.barrierFor(who);
      if (!barrier) return [];
      const named = who === "bystander" ? (runtime.scenario.staging?.bystander?.label ?? "caller") : "the patient";
      const other = who === "bystander" ? "the patient" : (runtime.scenario.staging?.bystander?.label ?? "family member");
      return comm.methodsFor(who, { hasOther }).map((m) => ({
        id: `comm_${who}_${m.method}`,
        label: m.label.replace("{who}", named).replace("{other}", other),
        run: () => {
          const r = comm.prepare(who, m.method, { now: now(), hasOther, otherLabel: other });
          if (r.line) note(r.line);
          record("communicationMethod", { who, barrier, method: m.method, ok: r.ok });
          return r;
        },
      }));
    },
    communicationBarrier: (who) => comm.barrierFor(who),
    /** How close the player's hands have to be for those actions. */
    reach: REACH_M,
    /** What a device measured, newest value per vital, for the handoff. */
    observed: () => measured,
    /** A partner put a device on: it is the same device, with the same error and delay. */
    deviceOn(id) {
      if (id === "pulseox" && !oxState.on) ACTIONS.find((a) => a.id === "ox").raw(); // the partner's hands, not the player's
      if (id === "bpcuff" && !bpHands.cuffed) { flinchAt("armR"); putCuff("adult"); }
    },
    /** W231: the partner or the scene touches a hurt area. Returns the flinch rule's result. */
    flinch: flinchAt,
    /** W231: an exam or procedure id about to start; the scene's timer holds or refuses it. */
    flinchArea: flinchAct,
    /** W232: kinds the patient is still refusing until reassured, for the ring. */
    fearPending: () => fear.pending,
    /** W232: the player's short reassurance or explanation action. */
    reassureFear: reassureFearAction,
    /** W232: what stayed refused for the care-point rule. */
    fearSummary: () => fear.summary,
    /** W229: the patient's existing cooperation score, for asking them to lie flat. */
    cooperationScore: () => patientCooperation(patientStyle, { action: "still", reassured: runtime.refusal?.track?.reassured ?? 0 }).score,
    /** A reading the partner called out goes on the same record as the player's own. */
    heard(readings) { for (const [k, value] of Object.entries(readings)) measured[k] = { value, at: now() }; },
    /** Pausing holds the stethoscope's sound with everything else. */
    pauseSound(v) { ears.pause(v); },
    squeeze: { down() { if (bag.on && !bag.helper && bag.down == null) bag.down = now(); }, up() { if (!bag.helper) bagBreath(); } },
    get bagging() { return bag.on; },
    /** The hands-on mask: how the squeezes are sealed, who squeezes, and taking it off. */
    mask: {
      setSeal(fn) { bag.seal = fn; },
      /** The partner takes the bag (true) or hands it back (false). Returns whether it changed. */
      helper(on) {
        if (!bag.on || bag.helper === !!on) return false;
        if (bag.down != null) bagBreath();          // a squeeze in progress ends where it is
        bag.helper = !!on; bag.helperNext = now() + 1; bag.helperUp = null;
        note(on ? "Your partner takes the bag. Both your hands go to the mask." : "You take the bag back in your other hand.");
        record(on ? "attach" : "detach", { id: "bvmHelper" });
        return true;
      },
      get helping() { return bag.helper; },
      off: (by) => maskOff(by),
    },
    bvm3d: null,
    /** What the hands are doing right now, for the animation. */
    get hands() { return { ox: oxState.on, ...bpHands.hands, squeezing: bag.on && bag.down != null, bagHelper: bag.on && bag.helper, gloves: ppe.gloves, compressing: cpr.on, push: cpr.push, airway: airwayHold, rolling: roll && roll.target, rollSide: roll && (sideOf(roll.target) ?? sideOf(runtime.position)) }; },
    /**
     * Which way up the body is, and how far through a roll. people/peopleAnim.js turns the body by
     * `lean`; nothing else needs to know. `rollTick` is driven by game/call3d.js each frame.
     */
    get posture() {
      const position = runtime.position;
      const from = sideOf(position) ? 1 : 0;
      const to = roll ? (sideOf(roll.target) ? 1 : 0) : from;
      const examSide = exam.rolled ? exam.rollSide : null;
      const lean = roll ? from + (to - from) * roll.done : (examSide ? 1 : from);
      const side = (roll ? sideOf(roll.target) : null) ?? sideOf(position) ?? examSide;
      return {
        position, rolling: roll && roll.target, done: roll ? roll.done : 0,
        // 0 flat on the back, 1 fully over. Rolling away from a side counts down, toward one counts up.
        lean,
        // Which side is involved: the one being rolled onto, the one already down, or the
        // side the exam's two-rescuer logroll is holding them on.
        side,
      };
    },
    rollTick, cotTip,
    /** Where the exam has them sat forward, or null; game/call3d.js sits the body up to match. */
    get satForward() { return exam.satForward; },
    /** For checks: cuff pressure, what has been marked, and how many sounds have played. */
    get bp() { return bpHands.value; },
    dispose() { feed.remove(); ox.remove(); dial.remove(); bpHands.dispose(); } };
  return api;
}
