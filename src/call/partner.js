// partner.js: ordering one partner in the 3D call. The order gates, the fumble risk and what a
// finished task does are the 2D game's own (orderGates.js, scope.js, crewTask.js); this file only
// keeps the job and its timer on the 3D call's state. The timer runs once the partner's hands are
// on the patient, which the scene reports by calling tick(dt, true).
import { TASKS } from "../gear.js";
import { LEVELS } from "../scope.js";
import { failChance, effectiveCrewMorale } from "../fleet.js";
import { STANDARD_BAG_KEYS } from "../gear.js";
import { physio, activePatient, giveDose } from "../physiology.js";
import { createCrewTask, crewGateReason, conditionHas, scenOf } from "./crewTask.js";
import { DEFAULT_PERSON, taskSecs } from "./partnerTraits.js";
import { responderProfileFor } from "./responderProfile.js";
import { jobLevel } from "../sim3d/call/partnerProtocol.js";
import { createPartnerFatigue, SWAP_LINES, PARTNER_DEPTH_CM, PARTNER_RATE } from "./partnerFatigue.js";

/** Compressions go on until told to stop; the dose is renewed this often while they push. */
const CPR_REFRESH_S = 4;

/**
 * The crew tasks the 3D scene can show today. Which bag each one needs is not stated here: it comes
 * from call/loadCarry.js's table, read off that bag's own contents in gear.js, so the partner and
 * the player are refused by the same rule. There used to be a `kit: true/false` flag on each of
 * these and one bag that held everything.
 */
export const PARTNER_TASKS = [
  { id: "vitals", label: "Get a set of vitals" },
  { id: "attachPulseOx", label: "Put the pulse ox on" },
  { id: "attachBpCuff", label: "Put the BP cuff on" },
  { id: "assessPupils", label: "Check the pupils" },
  { id: "glucoseCheck", label: "Check the blood sugar" },
  { id: "bvm", label: "Bag him" },
  { id: "cpr", label: "Start compressions" },
  { id: "attachThermo", label: "Take a temperature" },
  // `scene`: the scene does the work when the timer ends, the way the player's own action does it.
  { id: "leads", label: "Put the monitor leads on" },
  { id: "applyPads", label: "Put the pads on" },
  { id: "o2", label: "Put oxygen on" },
  // Not a 2D crew task: the scene walks the partner to the ambulance and back, then calls fetched().
  { id: "fetchMonitor", label: "Bring the monitor in", fetch: true },
];
const FETCH = new Map([["fetchMonitor", { name: "Bringing the monitor", readback: '"Getting the monitor."', done: '"Monitor is here."' }]]);

// Said back when the order is given, so the player hears what was understood. The 2D readbacks for
// these two ("Cuff on.") sound like the job is already done.
const READBACK = { attachPulseOx: '"Pulse ox, copy."', attachBpCuff: '"BP cuff, copy."', leads: '"Leads, copy."', applyPads: '"Pads, copy."' };
// Jobs on equipment that lives in the scene (equipment/monitor.js, interact/oxygenSession.js): no 2D
// record is written here. The scene attaches them on the finished result.
// `name` is what they are busy with: the crew task's own names a 12-lead, which the player acquires.
const SCENE_JOBS = { leads: { name: "Putting the leads on", done: '"Leads are on."' }, applyPads: { name: "Putting the pads on", done: '"Pads are on."' },
  o2: { name: "Putting the oxygen on", done: '"Non-rebreather on, fifteen liters."' } };

/** `state` is the patient runtime's own call state, so crew work and player work land in one place. */
export function createPartner({ state, name = "Sam", level = "emt", rng = Math.random,
  // Who the partner is. fleet.js's failChance reads baseSkill and yearsExp straight off this, and
  // call/partnerTraits.js turns the same two into a pace and a readiness to speak up. Left out, it
  // is the median medic the 3D call had before any of this (partnerTraits.js's DEFAULT_PERSON), so
  // every call already calibrated against that one is unmoved.
  person = DEFAULT_PERSON, backup = 0.5 } = {}) {
  const c = { id: "partner", name, level, ...DEFAULT_PERSON, ...person };
  // the crew's standing with coworkers moves how reliably the partner backs the player up.
  const support = Math.max(-1, Math.min(1, (Number(backup) - 0.5) * 2));
  if (support) c.morale = Math.max(0, Math.min(1, (c.morale ?? 0.6) + support * 0.25));
  const profile = responderProfileFor(c, { backup });
  let backedOut = false;
  const run = createCrewTask();
  state.crew ??= [c];
  state.cBusy ??= {};
  state.done ??= {};
  state.vitals ??= {};
  state.devices ??= {};
  state.bags ??= [...STANDARD_BAG_KEYS];
  let job = null;
  const fatigue = createPartnerFatigue();
  const say = (text, kind = "obs") => ({ say: `${name.toUpperCase()}: ${text}`, kind });

  // ---- compressions: a job with no end. Standing clear (`held`) pauses the pushing, not the job. ----
  const dropCpr = () => { state.doses = state.doses.filter((d) => d.id !== "cpr"); };
  function push() {
    if (job.onSince == null) { job.onSince = state.t; fatigue.begin(state.t); }
    giveDose(state, { id: "cpr", at: state.t });
    const p = activePatient(state);
    if (p) { p.cprQuality = fatigue.quality(state.t); p._cprQualityAt = state.t; }
    job.fresh = 0;
  }
  const endCpr = () => { dropCpr(); job = null; state.cBusy = {}; };
  function compress(dt) {
    if (job.held) { fatigue.hold(dt); return null; }
    if (job.pushing) {
      job.fresh += dt;
      const note = fatigue.notice(state.t);
      if (job.fresh >= CPR_REFRESH_S) {
        const awake = ["awake", "confused"].includes(physio(state)._cons);
        if (awake) { endCpr(); return { ...say('"Moving. I\'m stopping compressions."'), taskId: "cpr" }; }
        push();
      }
      if (note) {
        // The ask is a short line while the hands stay on the chest: hands lift a little, nothing stops.
        if (note === "ask" || note === "again") job.liftUntil = state.t + 1.0;
        return { ...say(`"${SWAP_LINES[note]}"`), taskId: "cpr", fatigue: note, swapAsk: note === "ask" || note === "again" };
      }
      return null;
    }
    // An obstructed airway takes the task's own time before anything comes up.
    job.left -= dt;
    if (job.left > 0) return null;
    // The crew task itself does the first round: the order gates, the dose and the record of it.
    const result = run(c, job.task)(state, physio(state));
    if (result?.kind === "warn") { job = null; state.cBusy = {}; return { ...result, taskId: "cpr", failed: true }; }
    job.pushing = true;
    job.onSince = state.t;
    fatigue.begin(state.t);
    push();
    return result ? { ...result, taskId: "cpr", started: true } : null;
  }

  /** Why this order cannot be given now, or null. */
  function refusal(id) {
    if (FETCH.has(id)) return job ? `${name} is busy: ${job.task.name.toLowerCase()}.` : null;
    const t = TASKS.find((x) => x.id === id);
    if (!t) return "No such task.";
    if (job) return `${name} is busy: ${job.task.name.toLowerCase()}.`;
    if (LEVELS[c.level].n < jobLevel(id, t.lvl)) return `That is above ${name}'s level.`;
    if (id === "bvm" && state.doses.some((d) => d.id === "bvm")) return "Somebody is already bagging.";
    return crewGateReason(state, physio(state), id);
  }

  return {
    name,
    get backsUp() { return support; },
    // Who the partner is, for anything that reads their traits (partnerTalk.js's volunteer gap).
    // The same object fleet.js's failChance sees, so one partner cannot be two different medics.
    get person() { return c; },
    get profile() { return profile; },
    get job() { return job; },
    refusal,
    order(id) {
      const why = refusal(id);
      if (why) return say(`"${why}"`, "warn");
      // A partner who does not back the player up declines one non-emergency order; compressions
      // and the bag still come first.
      if (support <= -0.5 && !backedOut && !["cpr", "bvm"].includes(id)) {
        backedOut = true;
        return say('"Not this one. You take it."', "warn");
      }
      if (FETCH.has(id)) {
        const f = FETCH.get(id);
        job = { task: { id, name: f.name, fetch: true }, left: Infinity };
        state.cBusy = { partner: { name, task: f.name, taskId: id } };
        return say(f.readback);
      }
      const task = TASKS.find((x) => x.id === id);
      // How long it takes in these hands, not the flat number off the task. Extra stress, fatigue,
      // procedural competence and specialty move the time only when those traits are present.
      const secs = taskSecs(task.dur, c) * profile.paceMult(id);
      if (id === "cpr") {
        const choking = conditionHas(scenOf(state).condition, "fbao") && !state.cleared;
        job = { task, left: choking ? secs : 0, pushing: false, held: false, fresh: 0, onSince: null, liftUntil: -Infinity };
        fatigue.end();
        state.cBusy = { partner: { name, task: task.name, taskId: id } };
        return say(task.readback);
      }
      job = { task: { ...task, name: SCENE_JOBS[id]?.name ?? task.name }, left: secs };
      state.cBusy = { partner: { name, task: job.task.name, taskId: id, dur: secs, left: secs } };
      return say(profile.readback(id, READBACK[id] ?? task.readback ?? '"Copy."'));
    },
    /** Returns the finished task's result once, otherwise null. */
    tick(dt, handsOn) {
      if (!job || !handsOn || job.task.fetch) return null;
      if (job.task.id === "cpr") return compress(dt);
      job.left -= dt;
      if (job.left > 0) return null;
      const { task } = job;
      job = null;
      state.cBusy = {};
      if (rng() < Math.min(0.85, failChance(effectiveCrewMorale(c, c.morale), task.lvl) * profile.errorMult(task.id))) return { ...say(`"${profile.errorLine(task.id)}"`, "warn"), taskId: task.id, failed: true };
      if (SCENE_JOBS[task.id]) return { ...say(SCENE_JOBS[task.id].done, "good"), taskId: task.id };
      const result = run(c, task)(state, physio(state));
      // A temperature is said out loud, not left on a screen the 3D monitor does not have.
      if (task.id === "attachThermo" && state.vitals.Temp?.at === state.t) return { ...say(`"Temp is ${state.vitals.Temp.value}."`, "good"), taskId: task.id };
      return result ? { ...result, taskId: task.id } : null;
    },
    cancel() { if (job?.task.id === "cpr") dropCpr(); fatigue.end(); job = null; state.cBusy = {}; },
    /** Compressing right now: hands on the chest and not standing clear. */
    get compressing() { return !!job?.pushing && !job.held; },
    /** Hands lift a little for the swap ask, without stopping the compressions. */
    get lifting() { return !!job?.pushing && job.liftUntil > state.t; },
    /** Current quality, depth and rate on the chest, from the call's own compression clock. */
    get cprQuality() { return job?.pushing ? fatigue.quality(state.t) : 1; },
    get cprDepth() { return job?.pushing ? fatigue.depth(state.t) : PARTNER_DEPTH_CM; },
    get cprRate() { return job?.pushing ? fatigue.rate(state.t) : PARTNER_RATE; },
    /** The player took the chest over: a swap inside the short window resets the wear. */
    swapOut(t = state.t) {
      const ok = fatigue.swap(t);
      if (ok) { const p = activePatient(state); if (p) { p.cprQuality = 1; p._cprQualityAt = state.t; } }
      return ok;
    },
    /** Hands off for a rhythm check or a shock, and back on. Returns what is said, or null. */
    standClear(clear) {
      if (job?.task.id !== "cpr" || job.held === !!clear) return null;
      job.held = !!clear;
      if (!job.pushing) return null;
      // The dose stays: the engine lets the flow die away over the pause by itself.
      if (clear) return say('"Off."');
      push();
      return say('"Back on the chest."');
    },
    /** The scene reports that a fetch is done (the item is down beside the patient). */
    fetched() {
      if (!job?.task.fetch) return null;
      const id = job.task.id;
      job = null; state.cBusy = {};
      return { ...say(FETCH.get(id).done), taskId: id };
    },
    stopBagging() {
      state.doses = state.doses.filter((d) => d.id !== "bvm");
      return say('"Mask is off."');
    },
  };
}
