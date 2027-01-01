// doorOptions.js: what the crew can do at a locked door. Pure state and rules, no Babylon and
// no DOM, so src/scripts/verifyDoorOptions.mjs checks it in Node.
//
// Every locked door refuses entry until one of these has actually opened it: knock and announce,
// wait and listen for movement inside, use a lockbox or gate code the caller gave, or have fire
// force it (which takes time and damages the door). Nothing here invents a code or a person.

export const DOOR_WAIT_S = 5;
export const DOOR_FORCE_S = 12;

const trim = (s) => String(s ?? "").trim();

/**
 * createDoorGate({ id, locked, code, codeKind, knownCode, occupant, now, waitSeconds, forceSeconds })
 * knownCode(): the code the caller actually gave (or that is in the call notes), or null.
 */
export function createDoorGate({
  id = "door", locked = false, code = null, codeKind = "lockbox", knownCode = () => null,
  occupant = true, now = () => 0, waitSeconds = DOOR_WAIT_S, forceSeconds = DOOR_FORCE_S,
} = {}) {
  const state = {
    id, locked: !!locked, open: !locked, knocked: false, announced: false,
    waitingSince: null, waitDone: false, waitDueAt: null, movementHeard: false,
    fire: "none",        // "none" | "waiting" | "forcing" | "done" | "present"
    forceStartedAt: null, forceDueAt: null, damaged: false, codeUsed: false,
  };
  const history = [];

  const done = (kind, text, extra = {}) => {
    const at = now();
    const event = { at, kind, text, ...extra };
    history.push(event);
    return event;
  };

  /** Knock and call out. It is a door option, but it does not by itself unlock a deadbolt. */
  function knock({ announce = true } = {}) {
    if (state.open) return { ok: false, why: "The door is already open.", text: "The door is already open." };
    state.knocked = true;
    if (announce) state.announced = true;
    const text = announce
      ? 'You knock and call out, "It is EMS."'
      : "You knock on the door.";
    const event = done("knock", text, { announced: !!announce });
    return { ok: true, knocked: true, announced: !!announce, text, event };
  }

  /** Start waiting and listening for movement inside. The answer comes from update(t). */
  function wait(t = now()) {
    if (state.open) return { ok: false, why: "The door is already open.", text: "The door is already open." };
    if (!state.knocked) return { ok: false, why: "Knock and announce first.", text: "Knock and announce first." };
    if (state.waitingSince != null) return { ok: true, pending: true, text: "You are already listening at the door." };
    state.waitingSince = t;
    state.waitDone = false;
    state.waitDueAt = t + waitSeconds;
    const text = "You wait and listen for movement inside.";
    return { ok: true, pending: true, text, dueAt: state.waitDueAt };
  }

  /**
   * Use a code the caller gave or that is on the call notes. Refuses when no code was given,
   * even if the supplied number happens to match the lock.
   */
  function useCode(input, { fromNotes = null } = {}) {
    if (state.open) return { ok: false, why: "The door is already open.", text: "The door is already open." };
    const given = trim(input);
    const expected = trim(code ?? fromNotes ?? knownCode() ?? "");
    const heard = knownCode() ?? fromNotes;
    if (!expected || heard == null || trim(heard) === "") {
      const text = "The caller did not give you a code for this door.";
      return { ok: false, why: text, text, refused: "no-code" };
    }
    if (!given) {
      const text = "You do not have a code to enter.";
      return { ok: false, why: text, text, refused: "empty" };
    }
    if (given !== expected) {
      const text = "The code does not work.";
      return { ok: false, why: text, text, refused: "wrong-code" };
    }
    state.open = true;
    state.locked = false;
    state.codeUsed = true;
    const text = `The ${codeKind} accepts the code. The door unlocks.`;
    const event = done("code", text, { kind: codeKind });
    return { ok: true, opened: true, text, event };
  }

  /** Ask fire to force the door. ready false means the crew are still on the way. */
  function callFire(t = now(), { ready = false, present = false } = {}) {
    if (state.open) return { ok: false, why: "The door is already open.", text: "The door is already open." };
    if (state.fire === "forcing") return { ok: true, pending: true, text: "Fire is already working on the door." };
    if (state.fire === "waiting" || state.fire === "present") return { ok: true, pending: true, text: "Fire is on the way to the door." };
    if (ready || present) return startForce(t);
    state.fire = "waiting";
    const text = "You call fire to force the door. They are on the way.";
    done("fireCalled", text);
    return { ok: true, pending: true, waiting: true, text };
  }

  function startForce(t = now()) {
    state.fire = "forcing";
    state.forceStartedAt = t;
    state.forceDueAt = t + forceSeconds;
    const text = "The fire crew starts on the door. It will take a few seconds.";
    const event = done("fireStart", text, { dueAt: state.forceDueAt });
    return { ok: true, pending: true, forcing: true, text, dueAt: state.forceDueAt, event };
  }

  /** Advance the wait and force timers. Returns an event when something completes, else null. */
  function update(t = now(), { fireReady = false } = {}) {
    if (state.fire === "waiting" && fireReady) return startForce(t).event ?? null;
    if (state.fire === "forcing" && t >= state.forceDueAt) {
      state.fire = "done";
      state.open = true;
      state.locked = false;
      state.damaged = true;
      const text = "The fire crew forces the door open. The frame and latch are damaged.";
      return done("force", text, { opened: true, damaged: true });
    }
    if (state.waitingSince != null && !state.waitDone && t >= state.waitDueAt) {
      state.waitDone = true;
      state.waitingSince = null;
      if (occupant) {
        state.movementHeard = true;
        state.open = true;
        state.locked = false;
        const text = "You hear footsteps, then the lock turns. The door opens.";
        return done("wait", text, { heard: true, opened: true });
      }
      state.movementHeard = false;
      const text = "You listen. There is no movement inside.";
      return done("wait", text, { heard: false, opened: false });
    }
    return null;
  }

  /** Can the player go through? Only when one of the door options has opened it. */
  function enter() {
    if (!state.open) {
      const text = "The door is locked. Knock and announce, wait, use a code, or have fire force it.";
      return { ok: false, why: text, text };
    }
    return { ok: true };
  }

  return {
    state, history,
    knock, wait, useCode, callFire, update, enter,
    isOpen: () => state.open,
    isLocked: () => !!state.locked,
    status: () => ({ ...state }),
  };
}
