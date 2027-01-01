// cardiac.js: the hands-on cardiac work in a 3D call: defibrillation pads, the AED and manual
// defibrillator keys, synchronized cardioversion, the pacer, the capnography line and calling
// "Clear!". Stopping a resuscitation is the record of death (deathForm.js). No Babylon here, so src/scripts/verifyCardiac3d.mjs runs it in Node.
//
// Nothing here writes physiology. A delivered shock is the 2D game's own aedShock, defib or
// cardiovert procedure, pacing is its own pacing procedure (given while the current captures on
// pads placed front and back, taken back when it stops). The engine decides what any of it does to
// the patient.
import { shockResultLine } from "../../displayRules.js";
import { createCardiacLogic, ENERGIES, PACE_CAPTURE_MA, PACE_RATE, PACE_STEPS_MA } from "../equipment/cardiacLogic.js";
import { createCprFeedback } from "./cprFeedback.js";

/** How long the partner waits after "Clear!" with nothing charged. [A] AHA: pauses under 10 s. */
const CLEAR_S = 8;

export const PAD_PLACES = {
  al: "right chest and left side",
  ap: "front and back",
};
/**
 * monitor: equipment/monitor.js (only its `logic` is used). runtime: patientRuntime.js.
 * sceneUi: call/sceneUi.js. partner: src/call/partner.js or null. events: the call's record.
 * atPatient(): is the monitor beside the patient.
 */
export function createCardiac({ monitor, runtime, sceneUi, partner = null, events, say, now,
  atPatient = () => true }) {
  const device = createCardiacLogic();
  const feedback = createCprFeedback();
  const { pr, Subj, Poss } = runtime.scenario;
  const L = monitor?.logic ?? null;
  const t = () => now();
  const es = pr.plural ? "" : "s";
  const record = (kind, extra) => events.push({ t: t(), kind, ...extra });
  const has = (id) => !!L && L.isAttached(id);
  let padPlace = null;

  const touching = () => {
    const h = sceneUi?.hands ?? {};
    const who = [];
    if (h.airway || h.rolling || (sceneUi?.bagging && !h.bagHelper) || h.bagHelper) who.push("you");
    const theirs = partner?.job && !partner.job.task.fetch && (partner.job.task.id !== "cpr" || partner.compressing);
    if (theirs || h.bagHelper) who.push(partner?.name ?? "your partner");
    return who;
  };
  // Compressions and rolling are motion an analysis cannot read through.
  const moving = () => !!partner?.compressing || !!sceneUi?.cpr?.moving || !!sceneUi?.mechanical?.running || !!sceneUi?.hands?.rolling;
  // The partner stands clear for an analysis, an AED charge and "Clear!", and goes back on the
  // chest by themselves after the shock, the "no shock advised", or CLEAR_S with nothing charged.
  let clearedAt = null;
  function partnerStands() {
    const charge = device.state.charge;
    if (clearedAt != null && !charge && !device.state.analysis && t() - clearedAt >= CLEAR_S) clearedAt = null;
    const line = partner?.standClear?.(!!device.state.analysis || charge?.source === "aed" || clearedAt != null);
    if (line) say(line.say);
  }
  /** Your hand is on the monitor, so it is not on their chest. */
  const reach = () => sceneUi?.offChest?.();

  function syncDevices() {
    const d = runtime.state.devices ?? (runtime.state.devices = {});
    d.leads = has("ecg") || has("pads") ? 1 : 0;
    for (const id of ["pads", "capno"]) {
      if (has(id)) d[id] ??= { at: runtime.state.t }; else delete d[id];
    }
  }

  // ---- sensors ------------------------------------------------------------------------------
  /** `by` is the partner when it is their hands: yours stay where they are, and they say so. */
  function padsOn(place, by = null) {
    if (!L || !atPatient() || has("pads") || !PAD_PLACES[place]) return false;
    if (!by) reach();
    L.attach("pads", t()); padPlace = place; syncDevices();
    runtime.state.done && (runtime.state.done.pads = 1);
    if (!by) say(`You peel the backing off and press the pads on, ${PAD_PLACES[place]}.`);
    record("attach", { id: "monitor_pads", place, ...(by && { by }) });
    return true;
  }
  function padsOff() {
    if (!has("pads")) return false;
    L.detach("pads"); padPlace = null; syncDevices(); reconcilePacing();
    say("You peel the pads off."); record("detach", { id: "monitor_pads" });
    return true;
  }
  function capnoToggle() {
    if (!L || !atPatient()) return false;
    if (has("capno")) { L.detach("capno"); say("You disconnect the capnography line."); record("detach", { id: "monitor_capno" }); }
    else { L.attach("capno", t()); say("You connect the capnography line at the nose and mouth."); record("attach", { id: "monitor_capno" }); }
    syncDevices();
    return true;
  }
  /** The monitor is being picked up: pads and line come off with the other leads. */
  function unhook() {
    let n = 0;
    for (const id of ["pads", "capno"]) if (has(id)) { L.detach(id); record("detach", { id: `monitor_${id}` }); n++; }
    if (n) { padPlace = null; syncDevices(); reconcilePacing(); }
    return n;
  }

  // ---- keys ---------------------------------------------------------------------------------
  const dark = () => { if (L?.on) return false; say("The screen is dark."); return true; };
  function analyze() {
    reach();
    if (dark()) return false;
    const why = device.analyze(t(), { pads: has("pads") });
    if (why) { say(`MONITOR: "${why}."`); return false; }
    say(`MONITOR: "Analyzing. Do not touch the patient."`);
    partnerStands();
    return true;
  }
  function energy(j) {
    reach();
    if (dark()) return false;
    device.setEnergy(j); say(`You turn the energy selector to ${j} joules.`);
    return true;
  }
  function charge() {
    reach();
    if (dark()) return false;
    const why = device.charge(t());
    if (why) { say(`The monitor beeps. The screen reads ${why}.`); return false; }
    say("You press charge. The capacitor whines.");
    return true;
  }
  function sync() {
    reach();
    if (dark()) return false;
    say(device.toggleSync() ? "You press sync." : "You switch sync off.");
    return true;
  }
  function shock() {
    reach();
    if (dark()) return false;
    const v = runtime.vitals;
    const r = device.shock({ pads: has("pads"), rhythm: v.rhythm });
    if (!r.fired) { say(`You press shock. Nothing is delivered. The screen reads ${r.why}.`); return false; }
    const hands = touching();
    const oxygen = !!sceneUi?.oxygen3d?.onFace;
    const felt = v._cons === "awake" || v._cons === "confused";
    if (r.proc) { runtime.give(r.proc); record("dose", { id: r.proc, ...(r.energy ? { energy: r.energy } : {}) }); }
    else record("procedure", { id: "shock", energy: r.energy });
    runtime.state.done && (runtime.state.done.shocked = 1);
    say(shockResultLine(r.proc ?? "cardiovert", r.energy) ?? "Shock delivered.");
    say(`${Poss} whole body jumps.${felt ? ` ${Subj} cr${pr.plural ? "y" : "ies"} out.` : ""}`);
    if (runtime.pres) runtime.pres.jerk = 1;
    if (hands.length) {
      const others = hands.filter((w) => w !== "you");
      say(hands.includes("you") ? "The shock runs up your own arms. Your hands jump off." : `${others[0]} snatches their hands back with a shout.`);
      record("safety", { id: `shock delivered while ${hands.join(" and ")} touched the patient` });
      if (partner?.job && !partner.job.task.fetch && partner.job.task.id !== "cpr") partner.cancel();
      sceneUi?.handsOff?.();
    }
    clearedAt = null;
    partnerStands();
    if (oxygen) record("safety", { id: "shock delivered with oxygen flowing on the face" });
    return true;
  }
  function pace(ma) {
    reach();
    if (dark()) return false;
    if (ma > 0 && !has("pads")) { say(`MONITOR: "CONNECT PADS."`); return false; }
    device.setPace(ma);
    if (!ma) say("You switch the pacer off.");
    else {
      say(`You set the pacer to ${ma} milliamps.`);
      record("procedure", { id: "pacing", mA: ma });
      const c = runtime.vitals._cons;
      if (c === "awake" || c === "confused") say(`${Subj} flinch${pr.plural ? "" : "es"} with every beat of the pacer and ask${es} you to stop.`);
    }
    reconcilePacing();
    return true;
  }
  /** The pacing procedure is on the patient exactly while the current captures. */
  function reconcilePacing() {
    const want = !!L?.on && has("pads") && padPlace === "ap" && device.state.paceMa >= PACE_CAPTURE_MA;
    const on = runtime.state.doses.some((d) => d.id === "pacing");
    if (want && !on) runtime.give("pacing");
    else if (!want && on) runtime.dropProc("pacing");
  }

  /** The CPR metronome on the monitor: an optional click at 110 a minute while pads are on. */
  function toggleMetronome() {
    const on = feedback.toggleMetronome();
    say(on ? "The CPR metronome starts ticking." : "The CPR metronome is off.");
    return true;
  }

  /** "Clear!": the partner takes their hands off and so do you. */
  function clear() {
    say(`YOU: "Clear!"`);
    clearedAt = t();
    if (partner?.job && !partner.job.task.fetch) {
      if (partner.job.task.id !== "cpr") partner.cancel();
      say(`${partner.name} lifts both hands away.`);
    }
    partnerStands();
    sceneUi?.handsOff?.();
    return true;
  }

  // ---- ring entries ---------------------------------------------------------------------------
  const away = () => !atPatient();
  const AWAY = "The monitor is not beside the patient.";
  /** The pads and the capnography line, listed with the monitor's other sensors. */
  const sensorEntries = () => [
    has("pads")
      ? { id: "mon_pads", label: "Take the pads off", run: padsOff }
      : { id: "mon_pads", label: "Put the defib pads on", disabled: away, reason: AWAY,
        children: () => Object.entries(PAD_PLACES).map(([k, l]) => ({ id: `mon_pads_${k}`, label: `Pads ${l}`, run: () => padsOn(k) })) },
    { id: "mon_capno", label: () => (has("capno") ? "Disconnect the capnography line" : "Connect the capnography line"),
      disabled: away, reason: AWAY, run: capnoToggle },
    ...(has("pads") ? [{ id: "mon_clear_pt", label: `Call "Clear!"`, run: clear }] : []),
  ];
  const off = () => !L?.on;
  const DARK = "The screen is dark.";
  /** The monitor's own cardiac keys. */
  const keyEntries = () => [
    { id: "mon_defib", label: "Defibrillator keys", children: () => [
      { id: "mon_analyze", label: "AED analyze", disabled: off, reason: DARK, run: analyze },
      { id: "mon_energy", label: "Energy selector", disabled: off, reason: DARK,
        children: () => ENERGIES.map((j) => ({ id: `mon_energy_${j}`, label: `${j} J`, run: () => energy(j) })) },
      { id: "mon_charge", label: "Press charge", disabled: off, reason: DARK, run: charge },
      { id: "mon_sync", label: () => (device.state.sync ? "Press sync off" : "Press sync"), disabled: off, reason: DARK, run: sync },
      { id: "mon_shock", label: "Press the shock button", disabled: off, reason: DARK, run: shock },
    ] },
    { id: "mon_pacer", label: "Pacer keys", children: () => [
      ...(device.state.paceMa ? [{ id: "mon_pace_0", label: "Pacer off", run: () => pace(0) }] : []),
      ...PACE_STEPS_MA.map((ma) => ({ id: `mon_pace_${ma}`, label: `${PACE_RATE}/min at ${ma} mA`, disabled: off, reason: DARK, run: () => pace(ma) })),
    ] },
    { id: "mon_clear", label: `Call "Clear!"`, run: clear },
    { id: "mon_metronome", label: () => (feedback.metronome ? "CPR metronome off" : "CPR metronome on"), run: toggleMetronome },
  ];
  const PROMPTS = {
    motion: `MONITOR: "Motion detected. Stop CPR."`,
    advised: `MONITOR: "Shock advised. Charging."`,
    noAdvice: `MONITOR: "No shock advised."`,
  };
  /**
   * Once a frame. Returns what the monitor needs to draw and sound this frame: the bag for the
   * capnograph, the pacer and sync for the trace, the status line, and any charge tones.
   */
  function update() {
    if (!L) return {};
    if (!L.on) device.powerOff();
    partnerStands();
    const v = runtime.vitals;
    const events_ = L.on ? device.tick(t(), { rhythm: v.rhythm, pads: has("pads"), motion: moving() }) : [];
    for (const e of events_) {
      if (e === "charged") say(device.state.charge.source === "aed" ? `MONITOR: "Stand clear. Press the shock button."` : "The charge tone holds. Ready.");
      else if (PROMPTS[e]) say(PROMPTS[e]);
      if (e === "noAdvice") record("finding", { what: "aed", text: "AED: no shock advised." });
    }
    reconcilePacing();
    if (events_.length) partnerStands();
    const h = sceneUi?.hands ?? {};
    const playerCpr = !!sceneUi?.cpr?.on;
    const partnerCpr = !!partner?.compressing;
    const deviceCpr = !!sceneUi?.mechanical?.running;
    feedback.tick(t(), {
      pads: has("pads"),
      compressing: deviceCpr || partnerCpr || !!sceneUi?.cpr?.moving,
      partner: partnerCpr && !sceneUi?.cpr?.moving && !deviceCpr,
      device: deviceCpr,
      depthCm: playerCpr ? sceneUi.cpr.depth : null,
      rateMin: playerCpr ? sceneUi.cpr.rate : null,
      partnerDepthCm: partner?.cprDepth ?? null,
      partnerRateMin: partner?.cprRate ?? null,
    });
    return {
      bag: sceneUi?.bagging ? { squeezing: !!h.squeezing } : null,
      paceMa: device.state.paceMa,
      captured: (runtime.patient?.pacedCapture ?? 0) > 0.5,
      sync: device.state.sync,
      status: device.status(),
      charging: !!device.state.charge && !device.state.charge.ready,
      ready: !!device.state.charge?.ready,
      cpr: feedback.readout(),
    };
  }

  return {
    device, sensorEntries, keyEntries, update, unhook,
    padsOn, padsOff, capnoToggle, analyze, energy, charge, sync, shock, pace, clear, toggleMetronome,
    get padPlace() { return padPlace; },
    get cpr() { return feedback.readout(); },
  };
}
