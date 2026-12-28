// partner.js: ordering one partner in the 3D call. The order gates, the fumble risk and what a
// finished task does are the 2D game's own (orderGates.js, scope.js, crewTask.js); this file only
// keeps the job and its timer on the 3D call's state. The timer runs once the partner's hands are
// on the patient, which the scene reports by calling tick(dt, true).
import { TASKS } from "../gear.js";
import { LEVELS } from "../scope.js";
import { failChance, effectiveCrewMorale } from "../fleet.js";
import { STANDARD_BAG_KEYS } from "../gear.js";
import { physio } from "../physiology.js";
import { createCrewTask, crewGateReason } from "./crewTask.js";
import { DEFAULT_PERSON, taskSecs } from "./partnerTraits.js";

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
  // Not a 2D crew task: the scene walks the partner to the ambulance and back, then calls fetched().
  { id: "fetchMonitor", label: "Bring the monitor in", fetch: true },
];
const FETCH = new Map([["fetchMonitor", { name: "Bringing the monitor", readback: '"Getting the monitor."', done: '"Monitor is here."' }]]);

// Said back when the order is given, so the player hears what was understood. The 2D readbacks for
// these two ("Cuff on.") sound like the job is already done.
const READBACK = { attachPulseOx: '"Pulse ox, copy."', attachBpCuff: '"BP cuff, copy."' };

/** `state` is the patient runtime's own call state, so crew work and player work land in one place. */
export function createPartner({ state, name = "Sam", level = "emt", rng = Math.random,
  // Who the partner is. fleet.js's failChance reads baseSkill and yearsExp straight off this, and
  // call/partnerTraits.js turns the same two into a pace and a readiness to speak up. Left out, it
  // is the median medic the 3D call had before any of this (partnerTraits.js's DEFAULT_PERSON), so
  // every call already calibrated against that one is unmoved.
  person = DEFAULT_PERSON } = {}) {
  const c = { id: "partner", name, level, ...DEFAULT_PERSON, ...person };
  const run = createCrewTask();
  state.crew ??= [c];
  state.cBusy ??= {};
  state.done ??= {};
  state.vitals ??= {};
  state.devices ??= {};
  state.bags ??= [...STANDARD_BAG_KEYS];
  let job = null;
  const say = (text, kind = "obs") => ({ say: `${name.toUpperCase()}: ${text}`, kind });

  /** Why this order cannot be given now, or null. */
  function refusal(id) {
    if (FETCH.has(id)) return job ? `${name} is busy: ${job.task.name.toLowerCase()}.` : null;
    const t = TASKS.find((x) => x.id === id);
    if (!t) return "No such task.";
    if (job) return `${name} is busy: ${job.task.name.toLowerCase()}.`;
    if (LEVELS[c.level].n < t.lvl) return `That is above ${name}'s level.`;
    if (id === "bvm" && state.doses.some((d) => d.id === "bvm")) return "Somebody is already bagging.";
    return crewGateReason(state, physio(state), id);
  }

  return {
    name,
    // Who the partner is, for anything that reads their traits (partnerTalk.js's volunteer gap).
    // The same object fleet.js's failChance sees, so one partner cannot be two different medics.
    get person() { return c; },
    get job() { return job; },
    refusal,
    order(id) {
      const why = refusal(id);
      if (why) return say(`"${why}"`, "warn");
      if (FETCH.has(id)) {
        const f = FETCH.get(id);
        job = { task: { id, name: f.name, fetch: true }, left: Infinity };
        state.cBusy = { partner: { name, task: f.name, taskId: id } };
        return say(f.readback);
      }
      const task = TASKS.find((x) => x.id === id);
      // How long it takes in these hands, not the flat number off the task.
      const secs = taskSecs(task.dur, c);
      job = { task, left: secs };
      state.cBusy = { partner: { name, task: task.name, taskId: id, dur: secs, left: secs } };
      return say(READBACK[id] ?? task.readback ?? '"Copy."');
    },
    /** Returns the finished task's result once, otherwise null. */
    tick(dt, handsOn) {
      if (!job || !handsOn || job.task.fetch) return null;
      job.left -= dt;
      if (job.left > 0) return null;
      const { task } = job;
      job = null;
      state.cBusy = {};
      if (rng() < failChance(effectiveCrewMorale(c, c.morale), task.lvl)) return { ...say('"That didn\'t go right."', "warn"), taskId: task.id, failed: true };
      const result = run(c, task)(state, physio(state));
      return result ? { ...result, taskId: task.id } : null;
    },
    cancel() { job = null; state.cBusy = {}; },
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
