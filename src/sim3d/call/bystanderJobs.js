// bystanderJobs.js: giving a bystander a job on scene (W301).
// Pure state: the player asks, the person walks to the place, does the job and says what
// they are doing. A job they cannot do gets a short refusal. A job ends when the call is
// cleared or the player takes the item back. A supplied mistake callback can make them do the
// wrong task or pick up the wrong item; they say so, and the job can be taken back and asked again.
import { wrongTaskFor, wrongItemFor } from "./npcMistake.js";

export const JOBS = {
  light: { id: "light", label: "hold the light", place: "beside the patient", needsHands: true, needsItem: "light", item: "light" },
  meetFire: { id: "meetFire", label: "meet the fire crew at the door", place: "at the door", needsHands: false, needsDoor: true },
  fluidBag: { id: "fluidBag", label: "hold the fluid bag", place: "at the patient's side", needsHands: true, needsItem: "fluidBag", item: "fluidBag" },
  gatherMeds: { id: "gatherMeds", label: "gather the patient's medicines", place: "the medicine cabinet", needsHands: true, needsMeds: true, item: "meds" },
};
export const JOB_IDS = Object.keys(JOBS);
const ITEM_NAMES = { light: "light", fluidBag: "fluid bag", meds: "medicine bottles" };
const ITEM_IDS = Object.keys(ITEM_NAMES);

const doneLine = (job) => {
  if (job.id === "light") return "I've got the light on them.";
  if (job.id === "meetFire") return "I'll wait at the door for the fire crew.";
  if (job.id === "fluidBag") return "I'm holding the bag up.";
  return "I'm getting his medicines together.";
};
const walkLine = (job) => `I'm going to ${job.place}.`;

/**
 * @param {object} opts
 * @param {() => boolean} [opts.spareHands] whether this bystander has free hands right now
 * @param {() => boolean} [opts.atDoor] whether the door is reachable for the fire crew
 * @param {() => boolean} [opts.itemAvailable] whether the requested item is on scene
 * @param {() => boolean} [opts.medsAvailable] whether the patient has medicines here
 * @param {() => number} [opts.now] scene clock, seconds
 */
export function createBystanderJobs({ spareHands = () => true, atDoor = () => true, itemAvailable = () => true,
  medsAvailable = () => true, now = () => 0, walkSeconds = 2.5, jobSeconds = 8, mistake = null, rng = Math.random,
  willing = () => true, obeyDelay = () => 0 } = {}) {
  let active = null;
  let status = "idle";
  let ended = null;
  let refuse = null;

  function refusal(jobId, state = {}) {
    const job = JOBS[jobId];
    if (!job) return { ok: false, why: "unknown job", line: "I don't know what you want me to do." };
    if (active) return { ok: false, why: "busy", line: "I'm already doing something." };
    if (state.callCleared) return { ok: false, why: "call over", line: "The call's over." };
    const will = state.willing ?? willing();
    if (will === false) return { ok: false, why: "distrust", line: "I don't know you. I'm not doing that." };
    const hands = state.hasSpareHands ?? spareHands();
    const door = state.atDoor ?? atDoor();
    const item = state.itemAvailable ?? itemAvailable();
    const meds = state.medsAvailable ?? medsAvailable();
    if (job.needsHands && !hands) return { ok: false, why: "no spare hands", line: "I can't, my hands are full." };
    if (job.needsDoor && !door) return { ok: false, why: "wrong place", line: "I can't get to the door from here." };
    if (job.needsItem && !item) return { ok: false, why: "no item", line: "I don't have that to hold." };
    if (job.needsMeds && !meds) return { ok: false, why: "no medicines", line: "I don't know where his medicines are." };
    return null;
  }

  /** Ask for a job. Returns the action first (walk to the place) and its short line. */
  function ask(jobId, state = {}) {
    const bad = refusal(jobId, state);
    if (bad) {
      refuse = { jobId, ...bad, at: now() };
      return refuse;
    }
    let job = JOBS[jobId];
    const mis = mistake ? mistake(jobId, state) : null;
    let mistaken = null, line = null;
    if (mis?.kind === "wrongTask") {
      const wrong = wrongTaskFor(jobId, JOB_IDS, rng);
      if (wrong) { job = JOBS[wrong]; mistaken = { kind: "wrongTask", asked: jobId, did: wrong }; line = `I... I thought you meant ${job.label}.`; }
    } else if (mis?.kind === "wrongItem") {
      const wrong = wrongItemFor(job.item, ITEM_IDS.filter((id) => id !== job.item), rng);
      if (wrong) { mistaken = { kind: "wrongItem", asked: job.item, did: wrong }; line = `I picked up the ${ITEM_NAMES[wrong]} instead.`; }
    }
    const t = now();
    const delay = Math.max(0, Number(state.obeyDelay ?? obeyDelay()) || 0);
    active = {
      id: job.id, label: job.label, place: job.place,
      item: mistaken?.kind === "wrongItem" ? mistaken.did : (job.item ?? null),
      phase: "walking", startedAt: t, arriveAt: t + walkSeconds + delay, doneAt: t + walkSeconds + delay + jobSeconds,
      movement: `walk to ${job.place}`, line: line ?? walkLine(job), lineAfterAction: true, doing: job.label,
      ...(mistaken ? { mistaken } : {}),
    };
    status = "walking";
    ended = null;
    refuse = null;
    return { ok: true, ...active };
  }

  /** Advance the person. Walking completes, then the job runs until cleared or taken back. */
  function update(t = now()) {
    if (!active) return null;
    if (active.phase === "walking" && t >= active.arriveAt) {
      active.phase = "working";
      status = "working";
      active.line = doneLine(active);
      active.movement = `settle at ${active.place}`;
    }
    return { ...active };
  }

  /** The player takes the item back (or the person is relieved). */
  function takeBack(item = null) {
    if (!active) return { ok: false, why: "no job" };
    if (item && active.item && item !== active.item) return { ok: false, why: "not holding that" };
    const hadItem = active.item;
    const jobId = active.id;
    active = null;
    status = "idle";
    ended = { jobId, reason: "takenBack", line: hadItem === "fluidBag" ? "Handing the bag back." : "Handing it back." };
    return { ok: true, ...ended };
  }

  /** The call is cleared: every job ends and the bystander is free again. */
  function clear() {
    if (!active) return { ok: true, ended: null };
    const jobId = active.id;
    active = null;
    status = "idle";
    ended = { jobId, reason: "callCleared", line: "That's my job done, then." };
    return { ok: true, ...ended };
  }

  /** What the person is visibly doing, for movement and pose. */
  function doing() {
    if (!active) return null;
    return { job: active.id, phase: active.phase, place: active.place, movement: active.movement, line: active.line };
  }

  return { ask, update, takeBack, clear, doing,
    get active() { return active ? { ...active } : null; }, get status() { return status; },
    get ended() { return ended ? { ...ended } : null; }, get refusal() { return refuse ? { ...refuse } : null; } };
}

/** Convenience list for a player-facing menu: each job with whether it can be asked now. */
export function jobMenu(jobs, state = {}) {
  return JOB_IDS.map((id) => {
    const job = JOBS[id];
    let reason = null;
    if (jobs?.active) reason = "They are already doing a job.";
    else if (state.callCleared) reason = "The call's over.";
    else if (job.needsHands && state.hasSpareHands === false) reason = "I can't, my hands are full.";
    else if (job.needsDoor && state.atDoor === false) reason = "I can't get to the door from here.";
    else if (job.needsItem && state.items?.[job.needsItem] === false) reason = "I don't have that to hold.";
    else if (job.needsMeds && state.medsAvailable === false) reason = "I don't know where his medicines are.";
    return { id, label: `Ask them to ${job.label}`, ...(reason ? { disabled: true, reason } : {}) };
  });
}
