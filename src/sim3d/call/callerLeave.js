// callerLeave.js: on some calls the caller has to leave the patient for a short time. The call's
// own scenario state says who leaves, how long, and why: a loose dog, a locked door or a way to
// clear. Pure state, no Babylon, no DOM, so node can check the whole away-and-return cycle.
//
// While they are away the player cannot ask them questions, and the interaction ring names them as
// out of the room. The return is an action and one line.
export const CALLER_LEAVE_REASONS = Object.freeze({
  dog: {
    seconds: 18, dogLoose: true, doorLocked: false,
    action: "goes to put the dog away",
    leave: "Hold on. I have to put the dog in the back room.",
    back: "The dog is put away. I am back.",
  },
  unlock: {
    seconds: 16, dogLoose: false, doorLocked: true,
    action: "goes to unlock the door",
    leave: "I will go unlock the front door for you.",
    back: "The door is unlocked. I am back.",
  },
  clear: {
    seconds: 14, dogLoose: false, doorLocked: false,
    action: "goes to clear a way in",
    leave: "Give me a second. I will clear a path in here.",
    back: "The way is clear. I am back.",
  },
});

const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
const secondsOk = (v) => Number.isFinite(v) && v > 0;

/**
 * The leave plan from the call's own scenario state, or null when the caller stays with the
 * patient. A bystander is needed; the reason comes from dogLoose/dependent pet, doorLocked, or
 * blockedWay (callerErrand can also name one outright). Who leaves is the staged bystander label;
 * how long is staging.callerAwayS when given, else the reason's default.
 */
export function callerLeavePlan(staging = {}) {
  const label = staging?.bystander?.label;
  if (!label) return null;
  const dogLoose = staging.dogLoose === true || staging.dependent === "pet";
  const doorLocked = staging.doorLocked === true;
  const blockedWay = staging.blockedWay === true;
  const named = staging.callerErrand;
  const reason = dogLoose ? "dog" : doorLocked ? "unlock" : blockedWay ? "clear"
    : (named && CALLER_LEAVE_REASONS[named] ? named : null);
  if (!reason) return null;
  const base = CALLER_LEAVE_REASONS[reason];
  const seconds = secondsOk(staging.callerAwayS) ? staging.callerAwayS : base.seconds;
  const outOfRoom = `${cap(label)} is out of the room.`;
  return {
    who: label, label, reason, seconds,
    doorLocked: !!doorLocked,
    dogLoose: !!dogLoose,
    action: base.action, leaveLine: base.leave, backLine: base.back,
    actionText: `The ${label} ${base.action}.`,
    returnText: `The ${label} comes back into the room.`,
    outOfRoomLine: outOfRoom,
  };
}

/**
 * The clock for one caller leaving. start() puts them away; update(t) brings them back when the
 * plan's seconds are up. canAsk/present are false only while away.
 */
export function createCallerLeave(plan, { now = () => 0 } = {}) {
  let phase = plan ? "present" : "none";
  let startedAt = null, returnAt = null;
  const isAway = () => phase === "away";
  return {
    plan,
    start(t = now()) {
      if (!plan || phase !== "present") return null;
      phase = "away"; startedAt = t; returnAt = t + plan.seconds;
      return { action: "leave", phase, line: plan.leaveLine, actionText: plan.actionText, away: true, returnAt };
    },
    update(t = now()) {
      if (phase !== "away" || t < returnAt) return null;
      phase = "returned";
      return { action: "return", phase, line: plan.backLine, actionText: plan.returnText, away: false };
    },
    canAsk() { return !isAway(); },
    present() { return !isAway(); },
    ringLabel() { return isAway() ? plan.outOfRoomLine : null; },
    line() { return isAway() ? plan.leaveLine : phase === "returned" ? plan.backLine : null; },
    get phase() { return phase; },
    get away() { return isAway(); },
    get returned() { return phase === "returned"; },
    get startedAt() { return startedAt; },
    get returnAt() { return returnAt; },
  };
}
