// patientRuntime.js: runs the physiology engine for the 3D call, on the same fixed
// 0.1 s step as the 2D game (proposal 6.2), from dispatch onward with no phase reset.
// The engine is the only source of patient state; this file only steps it, records
// commands, and publishes presentation values (breath phase, eyes, pupil size) that
// the body renders. Nothing here writes physiology except through giveDose().
import { physio, activePatient, giveDose, critical } from "../../physiology.js";
import { loadScenario } from "./scenario3d.js";
import { pupilState } from "../../physio/pupils.js";
import { applyAdjunctAttempt } from "../../physio/airwayAttempt.js";

const STEP = 0.1;

/** `scenario` is a key or an already loaded scenario (scenario3d.js). */
export function createPatientRuntime(scenario = "od") {
  const sc = typeof scenario === "string" ? loadScenario(scenario) : scenario;
  const { S, pr, Subj, Poss } = sc;
  const s = { scen: sc.key, t: 0, doses: [], given: {}, done: {}, activePatientId: null, phase: "scene",
    patientName: sc.name, onSceneAt: null, fired: {}, ...(S.seed?.() ?? {}) };
  let acc = 0, v = physio(s), breath = 0;
  const happened = []; // the scenario's own scripted events, waiting to be told
  const pres = { breathPhase: 0, chest: 0, eyesOpen: false, pupilMm: 3.5, pupilReact: 1 };

  function update(dt) {
    if (sc.staging.startsAtArrival && s.onSceneAt == null) acc = 0;
    else acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      s.t = +(s.t + STEP).toFixed(3);
      v = physio(s);
      // The scenario's events, timed from arrival, as in the 2D tick.
      (S.events || []).forEach((e, i) => {
        if (s.onSceneAt == null || s.fired[i] || s.t - s.onSceneAt < e.at) return;
        s.fired[i] = 1;
        const r = e.fire(s);
        if (r) { happened.push(r.text); if (r.set) Object.assign(s, r.set); }
      });
    }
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
  }

  /** Tap and shout. Returns what the player sees, derived from consciousness. */
  function rouse() {
    const c = v._cons;
    const es = pr.plural ? "" : "s";
    if (c === "awake") return `${Subj} look${es} at you.`;
    if (c === "drowsy" || c === "confused") { pres._rousedUntil = s.t + 2.5; return `${Subj} groan${es}. ${Poss} eyes flutter open, then drift shut.`; }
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
  function bvm(volQ, rateQ) {
    const pat = activePatient(s);
    pat.bvmVolQ = volQ; pat.bvmRateQ = rateQ; pat._bvmQualityAt = s.t;
    s.bvm = 1; s.done.bvm = 1;
    if (!s.doses.some((d) => d.id === "bvm")) giveDose(s, { id: "bvm", at: s.t });
  }
  function stopBvm() { dropDose((d) => d.id === "bvm"); }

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
    const now = physio(s);
    return S.resolve({ ...s, pi, patient: activePatient(s) }, now, critical(now, s));
  }

  return {
    scenario: sc, conclude,
    /** The crew is at the patient's side: scripted events start their clocks. */
    arrive() { s.onSceneAt ??= s.t; },
    /** Scripted events that have happened since the last call. */
    takeEvents: () => happened.splice(0),
    state: s,
    get vitals() { return v; },
    get patient() { return activePatient(s); },
    pres, update, rouse, pupils, bvm, stopBvm,
    adjunctIn, adjunctOut, suctionPass, suctionStimulus, oxygenOn, oxygenOff,
    /** Whether this patient tolerates the adjunct that just went in. The engine's call. */
    adjunctAttempt: (kind, detail) => applyAdjunctAttempt(activePatient(s), kind, detail),
    give: (id, amount) => { const d = giveDose(s, { id, at: s.t, ...(amount != null ? { amount } : {}) }); s.given[id] = (s.given[id] ?? 0) + 1; return d; },
  };
}
