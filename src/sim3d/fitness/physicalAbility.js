// physicalAbility.js: the firefighter physical ability test, played in turnout gear.
// Pure course rules: four events in order, a running clock, a total time and a pass or fail.
// The 3D course (fitness/PhysicalAbility3d.jsx) uses the same movement and gear systems as a
// call, and reports each finished event here. No physiology is read or changed.

// Event order and the work each one asks for on the course. [G] course layout and targets.
export const EVENTS = [
  { id: "stairs", name: "Stair climb", short: "Climb the tower stairs with the hose pack on.", targetS: 85, weight: 1.0 },
  { id: "hose", name: "Hose drag", short: "Drag the charged line out and back.", targetS: 70, weight: 1.25 },
  { id: "ladder", name: "Ladder raise", short: "Raise the ladder hand over hand to the wall.", targetS: 55, weight: 1.1 },
  { id: "carry", name: "Dummy carry", short: "Carry the rescue dummy through the gate and back.", targetS: 75, weight: 1.3 },
];

// [A] A full pass is 10 minutes 20 seconds (620 s) on a standard course; these targets are the
// event par times the course scores by, kept a little under that total.
export const PASS_TIME_S = 600;
export const EVENT_TARGET_TOTAL_S = EVENTS.reduce((a, e) => a + e.targetS, 0);

// Standing around in turnout gear costs time on the clock and slows the walk. [G]
export const GEAR_WEIGHT = { speedScale: 0.78, clockScale: 1.12, readyS: 4 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** A new attempt: the clock starts on the first move, not on the screen. */
export function createAttempt() {
  return { startedAt: null, endedAt: null, done: [], splits: {}, faults: [], gearOn: false };
}

/** Start the clock once, at t seconds. */
export function startAttempt(attempt, t) {
  if (attempt.startedAt != null) return attempt;
  return { ...attempt, startedAt: Math.max(0, t) };
}

/** Time spent so far. While the gear is not on, the clock still runs, so putting it on is part of the test. */
export function elapsedOf(attempt, t) {
  if (attempt.startedAt == null) return 0;
  const end = attempt.endedAt ?? t;
  return Math.max(0, end - attempt.startedAt);
}

/**
 * Mark one event finished at time t. Returns a new attempt and { ok, event, split }.
 * The events must be done in order; finishing early or out of order is refused.
 */
export function finishEvent(attempt, eventId, t) {
  const idx = EVENTS.findIndex((e) => e.id === eventId);
  if (idx < 0) return { attempt, ok: false, reason: "No such event." };
  if (attempt.done.includes(eventId)) return { attempt, ok: false, reason: "That event is already done." };
  const expected = EVENTS[attempt.done.length];
  if (!expected || expected.id !== eventId) return { attempt, ok: false, reason: `Next up is ${expected?.name || "nothing"}.` };
  const started = startAttempt(attempt, t);
  const end = Math.max(t, started.startedAt ?? t);
  const split = Math.max(0, end - (started.splits._last ?? started.startedAt));
  const done = [...started.done, eventId];
  const splits = { ...started.splits, [eventId]: end, _last: end };
  const endedAt = done.length === EVENTS.length ? end : null;
  return { attempt: { ...started, done, splits, endedAt }, ok: true, event: expected, split };
}

/** A safety fault (dropped dummy, missed stair, foot fault) adds a fixed penalty to the final time. */
export const FAULT_PENALTY_S = 15;
export function addFault(attempt, reason, t) {
  const started = startAttempt(attempt, t);
  return { ...started, faults: [...started.faults, { reason: String(reason || "Fault"), at: t }] };
}

/** Total time including penalties, in seconds. Rounded up to the next whole second. */
export function totalTime(attempt, t = attempt.endedAt ?? 0) {
  const raw = elapsedOf(attempt, t) + attempt.faults.length * FAULT_PENALTY_S;
  return Math.ceil(raw - 1e-9);
}

/** Is the attempt finished and did it beat the pass time? */
export function resultOf(attempt, t = attempt.endedAt ?? 0) {
  const finished = attempt.done.length === EVENTS.length;
  const timeS = totalTime(attempt, finished ? attempt.endedAt ?? t : t);
  // Each event also has a par time; blowing an event par by more than two and a half is a
  // failure on its own, separate from the ten-minute total.
  const overPar = EVENTS.filter((e) => {
    const doneAt = attempt.splits[e.id];
    if (doneAt == null) return false;
    const prev = EVENTS[EVENTS.indexOf(e) - 1];
    const from = prev ? attempt.splits[prev.id] ?? attempt.startedAt : attempt.startedAt;
    return doneAt - from > e.targetS * 2.5;
  });
  const pass = finished && timeS <= PASS_TIME_S && overPar.length === 0;
  return {
    finished, pass, timeS, passTimeS: PASS_TIME_S,
    faults: attempt.faults.length, overPar: overPar.map((e) => e.id),
    splits: EVENTS.map((e) => {
      const prev = EVENTS[EVENTS.indexOf(e) - 1];
      const from = prev ? attempt.splits[prev.id] ?? attempt.startedAt : attempt.startedAt;
      const doneAt = attempt.splits[e.id];
      return { id: e.id, name: e.name, s: doneAt == null ? null : Math.max(0, Math.round(doneAt - from)), targetS: e.targetS };
    }),
  };
}

/** One plain sentence for the result, with the total time and the pass or fail. */
export function resultLine(result) {
  const m = Math.floor(result.timeS / 60), s = result.timeS % 60;
  const clock = `${m}:${String(s).padStart(2, "0")}`;
  if (!result.finished) return `Not finished. ${result.doneCount ?? ""}`.trim();
  if (result.pass) return `Pass. ${clock}, under the ${Math.floor(PASS_TIME_S / 60)}:${String(PASS_TIME_S % 60).padStart(2, "0")} limit.`;
  if (result.overPar?.length) return `Fail. ${clock}. Too slow on ${result.overPar.length === 1 ? "one event" : `${result.overPar.length} events`}.`;
  return `Fail. ${clock}, over the ${Math.floor(PASS_TIME_S / 60)}:${String(PASS_TIME_S % 60).padStart(2, "0")} limit.`;
}

/** Walking speed cap in gear: the gear's own scale on the on-foot walk. */
export const gearWalkMps = (walkMps, gearOn = true) => (gearOn ? walkMps * GEAR_WEIGHT.speedScale : walkMps);

/** The distance the player must cover in the 3D course for each event to count (meters). [G] */
export const COURSE = {
  stairSteps: 6, stairRiseM: 0.18, stairRunM: 0.28,
  hoseDragM: 24, ladderRaises: 8, ladderRaiseM: 0.45,
  dummyCarryM: 18,
  gateRadiusM: 1.6,
};

/** Run one event's rules over the player's position for a frame. Pure, called by the 3D course. */
export function createCourse() {
  let phase = 0, hose = 0, ladder = 0, carry = 0, carrying = false;
  const state = () => ({ phase, eventId: EVENTS[phase]?.id ?? null, hose, ladder, carry, carrying });
  return {
    state,
    /** Mark the event completed in order; returns the next event or null. */
    advance(id) {
      if (EVENTS[phase]?.id !== id) return null;
      phase += 1;
      return EVENTS[phase] ?? null;
    },
    /** Drag the hose: meters moved while dragging. */
    drag(meters) { hose = clamp(hose + Math.max(0, meters), 0, COURSE.hoseDragM); return hose; },
    /** Raise the ladder: one pull at a time, capped at the full raise. */
    pull(meters) { ladder = clamp(ladder + Math.max(0, meters), 0, COURSE.ladderRaises * COURSE.ladderRaiseM); return ladder; },
    /** Pick up or put down the dummy. */
    setCarrying(on) { carrying = !!on; return carrying; },
    /** Carry the dummy: meters moved while holding it. */
    carryBy(meters) { if (!carrying) return carry; carry = clamp(carry + Math.max(0, meters), 0, COURSE.dummyCarryM); return carry; },
    reset() { phase = 0; hose = 0; ladder = 0; carry = 0; carrying = false; },
  };
}
