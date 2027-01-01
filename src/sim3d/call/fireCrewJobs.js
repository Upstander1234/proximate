// fireCrewJobs.js: what a fire crew does when the engine arrives on a 3D call. Pure rules, so
// src/scripts/verifyFireCrewJobs.mjs runs it in Node.
//
// A fire crew is BLS and equipment: they can hold a head, lift with the crew, carry gear, force a
// door that is shut in the way, and take over compressions when the player is alone with a
// cardiac arrest. They never give a drug, manage an airway, start an IV, shock or splint: a job
// outside that list is refused, and protocol picks the job in a fixed order from the scene state.
// No physiology, and nothing here invents a finding or a history.

export const FIRE_JOBS = {
  compressions: { label: "Take over compressions", radio: 'Engine crew: "We have compressions."', seconds: 8 },
  head: { label: "Hold the head", radio: 'Engine crew: "I have the head."', seconds: 6 },
  door: { label: "Force the door", radio: 'Engine crew: "We are forcing the door."', seconds: 12 },
  lift: { label: "Lift with the crew", radio: 'Engine crew: "We will take the other side."', seconds: 8 },
  gear: { label: "Carry the equipment", radio: 'Engine crew: "We will bring the gear in."', seconds: 10 },
};

// What a fire crew is trained and equipped to do in this sim. No drugs, airway, IV, shock, splint.
export const ALLOWED = new Set(Object.keys(FIRE_JOBS));
const REFUSED = ["drug", "iv", "airway", "shock", "splint", "needle", "intubate", "medicate"];

/**
 * Pick one job from the scene state in protocol order, or null when nothing applies.
 * state: { cardiacArrest, playerCompressing, partnerCompressing, playerAlone,
 *          cspineNeeded, headHeld, doorBlocked, patientNeedsLift, gearWaiting, already }
 */
export function chooseFireJob(state = {}) {
  const busy = state.already ?? null;
  if (busy) return null;
  const arrest = !!state.cardiacArrest;
  const alone = state.playerAlone ?? (!state.partnerCompressing && !state.partnerPresent);
  if (arrest && alone && (!state.partnerCompressing || state.playerCompressing)) return "compressions";
  if (state.cspineNeeded && !state.headHeld) return "head";
  if (state.doorBlocked) return "door";
  if (state.patientNeedsLift) return "lift";
  if (state.gearWaiting) return "gear";
  return null;
}

/** True only for the jobs this crew is trained and equipped to do. */
export function fireCrewCan(job) {
  if (typeof job !== "string") return false;
  const q = job.toLowerCase();
  if (REFUSED.some((w) => q.includes(w))) return false;
  return ALLOWED.has(job);
}

/**
 * createFireCrewJob({ now, note, record, onStart, onDone, rng })
 * Runs the chosen job on the crew's own timing, says one line on the radio, and reports a body
 * doing it. `start(job, state)` returns the job, or null if protocol chooses none or the job is
 * outside the crew's scope.
 */
export function createFireCrewJob({ now = () => 0, note = () => {}, record = () => {}, onStart = () => {}, onDone = () => {}, rng = Math.random } = {}) {
  const state = { job: null, since: null, doneAt: null, phase: "idle", chosenBy: "protocol", body: null, waited: false, cool: false };
  let current = null;

  function start(desired, sceneState = {}) {
    if (state.job) return null;
    const job = desired ?? chooseFireJob({ ...sceneState, already: state.job });
    if (!job || !fireCrewCan(job)) {
      record("fireJob", { id: String(job), refused: true, reason: "outside fire crew scope" });
      return null;
    }
    const spec = FIRE_JOBS[job];
    state.job = job; state.since = now(); state.phase = "working"; state.body = job;
    state.waited = false; state.cool = false;
    const trust = Number.isFinite(sceneState.serviceTrust) ? sceneState.serviceTrust : null;
    let factor = 0.9 + rng() * 0.2;
    // A person who had a bad run with this service is cool with the crew: they will not let them
    // through the way they would for a trusted crew, so a job that needs their cooperation takes
    // longer. Protocol still picks the job; this only changes how long the job runs.
    if (trust != null) {
      if (trust < 0.35 && ["door", "lift", "gear"].includes(job)) {
        factor *= 1.5;
        state.waited = true; state.cool = true;
        note(`The ${sceneState.label ?? "bystander"} steps in front of the crew. Engine crew: "We'll wait them out."`);
      } else if (trust >= 0.65 || sceneState.familiar) factor *= 0.85;
    }
    state.doneAt = state.since + spec.seconds * factor;
    note(spec.radio);
    record("fireJob", { id: job, phase: "start", radio: spec.radio, waited: state.waited });
    current = { job, spec };
    onStart(job, sceneState);
    return job;
  }

  function update(t = now()) {
    if (!current || state.phase !== "working") return null;
    if (t < state.doneAt) return null;
    const job = current.job;
    state.phase = "done";
    note(`Engine crew: "${current.spec.label} done."`);
    record("fireJob", { id: job, phase: "done" });
    onDone(job);
    return job;
  }

  function finish() {
    if (!state.job) return false;
    state.job = null; state.phase = "idle"; current = null;
    return true;
  }

  return { state, start, update, finish,
    get job() { return state.job; }, get phase() { return state.phase; },
    get current() { return current; } };
}
