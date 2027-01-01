// communicationBarriers.js: how a patient or bystander can answer when hearing, language or a
// very confused state gets in the way. This changes how a question reaches them and how the
// answer comes back. It does not change the body, invent a finding or write patient state.
// Pure: no Babylon, no DOM, no physiology.
import { mulberry32 } from "../../mapGraph.js";

export const COMMUNICATION_BARRIERS = Object.freeze({
  hearing: { id: "hearing", label: "hearing impairment" },
  language: { id: "language", label: "language difference" },
  confusion: { id: "confusion", label: "confusion" },
});

// A phone interpreter connects after a short wait and may not catch every word. [G] the wait is
// long enough to feel like time on scene, short enough not to stall a call.
export const INTERPRETER_WAIT_S = 12;
export const INTERPRETER_EXACT_CHANCE = 0.65;

const hashText = (text) => {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
const seeded = (key) => mulberry32(hashText(key));

/** Whether a person has a barrier, drawn once from the call key and seed. */
function drawBarrier(key, who, seed) {
  const roll = seeded(`${seed}:${key}:${who}:communication`)();
  return roll < 0.1 ? "hearing" : roll < 0.19 ? "language" : roll < 0.28 ? "confusion" : null;
}

/** Deterministic plan for the call: one barrier at most for each person. */
export function communicationPlan({ key = "", seed = 7, hasBystander = true } = {}) {
  return {
    patient: drawBarrier(key, "patient", seed),
    bystander: hasBystander ? drawBarrier(key, "bystander", seed) : null,
  };
}

/**
 * Methods that can get a question through for this barrier. Family interpretation is offered
 * only when somebody else is present to interpret.
 */
export function methodsFor(barrier, { hasOther = true } = {}) {
  if (barrier === "hearing") {
    return [
      { method: "face", label: "Face {who} and speak clearly" },
      { method: "write", label: "Write your question down for {who}" },
    ];
  }
  if (barrier === "language") {
    return [
      { method: "interpreter", label: "Call a phone interpreter" },
      ...(hasOther ? [{ method: "family", label: "Ask {other} to interpret" }] : []),
    ];
  }
  if (barrier === "confusion") {
    return [{ method: "again", label: "Ask {who} again, slower" }];
  }
  return [];
}

export const COMMUNICATION_LINES = Object.freeze([
  "They point to their ear and wait. Face them and speak clearly, or write the question down.",
  "They look at you and shake their head. They do not understand. Call a phone interpreter, or ask someone who speaks their language.",
  "Wait... what did you ask me? I lost that.",
  "The interpreter line is still ringing. Give it a moment.",
  "The phone interpreter relays the answer.",
  "Some words may not be exact.",
  "There is nobody else here to interpret.",
]);

/**
 * createCommunication({ plan, key, now })
 * Keeps only how each person can be reached: the method the player set up, when an interpreter
 * connects, and whether a confused answer lined up. It never stores or changes a patient fact.
 */
export function createCommunication({ plan = {}, key = "", now = () => 0 } = {}) {
  const make = (barrier) => ({
    barrier: barrier ?? null, method: null, readyAt: 0, lastText: null,
    attempts: 0, interpCount: 0, slowNext: false,
  });
  const state = { patient: make(plan.patient), bystander: make(plan.bystander) };
  const get = (who) => state[who === "bystander" ? "bystander" : "patient"];

  const barrierFor = (who) => get(who).barrier;
  const methods = (who, { hasOther = true } = {}) => methodsFor(barrierFor(who), { hasOther });

  /** Set up a way to get an answer: face or write, interpreter or family, or ask again. */
  function prepare(who, method, { now: t = now(), hasOther = true, otherLabel = "family member" } = {}) {
    const s = get(who);
    if (!s.barrier) return { ok: false, why: "no barrier", line: "" };
    if (!methodsFor(s.barrier, { hasOther }).some((m) => m.method === method)) {
      return { ok: false, why: "not available", line: "" };
    }
    if (s.barrier === "hearing") {
      if (method === "face") s.method = "face";
      else s.method = "write";
      return { ok: true, method, line: method === "face"
        ? "You turn to face them and speak clearly."
        : "You write the question down and hold it where they can read it." };
    }
    if (s.barrier === "language") {
      if (method === "interpreter") {
        s.method = "interpreter";
        s.readyAt = t + INTERPRETER_WAIT_S;
        return { ok: true, method, delayS: INTERPRETER_WAIT_S,
          line: "You call the interpreter line. It takes a short wait to connect." };
      }
      if (!hasOther) return { ok: false, why: "no one else", line: "There is nobody else here to interpret." };
      s.method = "family";
      return { ok: true, method, line: `You ask the ${otherLabel} to interpret.` };
    }
    s.slowNext = true;
    return { ok: true, method: "again", line: "You give them a moment and ask again." };
  }

  /**
   * Check one question against the barrier. allow false means the question did not get through;
   * line is what the player sees. allow true may carry via, exact and a note for the answer.
   */
  function gate(who, { text = "", now: t = now(), hasOther = true } = {}) {
    const s = get(who);
    if (!s.barrier) return { allow: true, barrier: null };
    if (s.barrier === "hearing") {
      if (s.method === "face" || s.method === "write") return { allow: true, barrier: "hearing", via: s.method };
      return { allow: false, barrier: "hearing", why: "hearing", needs: ["face", "write"],
        line: "They point to their ear and wait. Face them and speak clearly, or write the question down." };
    }
    if (s.barrier === "language") {
      if (s.method === "interpreter") {
        if (t < s.readyAt) return { allow: false, barrier: "language", why: "interpreter-wait", needs: ["interpreter"],
          line: "The interpreter line is still ringing. Give it a moment." };
        s.interpCount += 1;
        const exact = seeded(`${key}:${who}:interpreter:${s.interpCount}`)() < INTERPRETER_EXACT_CHANCE;
        return { allow: true, barrier: "language", via: "interpreter", exact };
      }
      if (s.method === "family") {
        if (!hasOther) return { allow: false, barrier: "language", why: "no one else", needs: ["interpreter", "family"],
          line: "There is nobody else here to interpret." };
        return { allow: true, barrier: "language", via: "family", exact: true };
      }
      return { allow: false, barrier: "language", why: "language",
        needs: hasOther ? ["interpreter", "family"] : ["interpreter"],
        line: "They look at you and shake their head. They do not understand. Call a phone interpreter, or ask someone who speaks their language." };
    }
    // Confusion: the first ask of a new question does not line up. Asking the same thing again,
    // or asking after saying it slower, gets the answer. Asking somebody else goes to them instead.
    const q = String(text).trim().toLowerCase().replace(/\s+/g, " ");
    s.attempts += 1;
    const slow = s.slowNext;
    const again = slow || (q && s.lastText === q);
    s.lastText = q;
    if (again) {
      s.slowNext = false;
      return { allow: true, barrier: "confusion", via: slow ? "again" : "repeat", exact: true };
    }
    return { allow: false, barrier: "confusion", why: "confusion", notLinedUp: true, spoken: true,
      needs: hasOther ? ["again", "someone"] : ["again"],
      line: "Wait... what did you ask me? I lost that." };
  }

  function noteFor(who, result, { otherLabel = "family member" } = {}) {
    if (!result || !result.allow) return null;
    if (result.barrier === "hearing") {
      return result.via === "write" ? "You show them the written question." : "You face them and speak clearly.";
    }
    if (result.barrier === "language") {
      if (result.via === "interpreter") return result.exact
        ? "The phone interpreter relays the answer."
        : "The phone interpreter relays the answer. Some words may not be exact.";
      return `The ${otherLabel} interprets the answer.`;
    }
    return result.via === "repeat" || result.via === "again" ? "They look at you and answer this time." : null;
  }

  return { barrierFor, methodsFor: methods, prepare, gate, noteFor, state,
    get patientBarrier() { return state.patient.barrier; },
    get bystanderBarrier() { return state.bystander.barrier; } };
}
