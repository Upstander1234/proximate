// patientActions.js: a patient acting physically against care, from the state the call already
// has. A patient who is awake and restless can reach for a mask or monitor lead, or try to get
// off the cot. The player answers by steadying, reassuring or restraining them through the
// patient ring. Pure rules, no new physiology values and no protected imports.

export const PULL_AGITATION = 0.35;  // [G] awake and showing this much agitation or distress
export const STAND_AGITATION = 0.55; // [G] this much and they try to get up
export const ACTION_WINDOW_S = 4;    // [G] seconds to answer before the action lands
export const ACTION_COOLDOWN_S = 16; // [G] seconds before another physical action

export const RESPONSE_QUIET_S = Object.freeze({ steady: 8, reassure: 12, restrain: 16 });

export const ACTION_TEXT = Object.freeze({
  pullMask: "The patient reaches up and pulls the mask off their face.",
  pullLead: "The patient grabs the monitor lead and pulls it off.",
  tryStand: "The patient pushes up and tries to stand.",
  leaveCot: "The patient swings their legs off the cot and tries to leave it.",
});

export const ACTION_LINE = Object.freeze({
  pullMask: "I can't breathe with this.",
  pullLead: "Get this off me.",
  tryStand: "I need to get up.",
  leaveCot: "I'm leaving.",
});

/** True when the patient is awake or confused enough to act on what is around them. */
export function patientAlert({ v = {}, signs = {} } = {}) {
  const cons = v._cons ?? signs.cons ?? signs.consciousness;
  if (cons) return cons === "awake" || cons === "confused";
  return signs.awake === true;
}

/** How hard the patient's existing state pushes them to act. Reads only current state. */
export function patientDrive({ v = {}, signs = {}, pat = {} } = {}) {
  if (!patientAlert({ v, signs })) return 0;
  const agitation = Math.max(
    Number(signs.agitation) || 0,
    Number(pat.agitation) || 0,
    Number(v.agitation) || 0,
  );
  const distress = signs.breathing === "shallow" || signs.rate === "fast" ? 0.18 : 0;
  const withdrawal = Math.min(0.25, Math.max(0, Number(pat.opioidWithdrawal) || 0) * 0.25);
  return Math.max(0, Math.min(1, agitation + distress + withdrawal));
}

/** True when the patient is awake and restless enough for the player to need to act. */
export function restlessPatient(input = {}) {
  return patientAlert(input) && patientDrive(input) >= PULL_AGITATION;
}

/** Which physical action this state allows now, or null. */
export function possibleAction(input = {}) {
  if (!patientAlert(input)) return null;
  const drive = patientDrive(input);
  const contacts = input.contacts ?? {};
  if (contacts.maskOn && drive >= PULL_AGITATION) return "pullMask";
  if (contacts.monitorLead && drive >= PULL_AGITATION) return "pullLead";
  if (drive >= STAND_AGITATION) return input.onCot ? "leaveCot" : "tryStand";
  return null;
}

/** Plain short line for a response the player just made. */
export function responseLine(kind) {
  if (kind === "steady") return "You put a hand on their shoulder and ease them back.";
  if (kind === "reassure") return "You keep your voice calm and tell them they are safe.";
  if (kind === "restrain") return "You hold their arms and keep them from pulling away.";
  return "";
}

/**
 * The running record of physical actions for one call. `step(info, now)` returns an array of
 * events: { action, phase: "start" | "complete" }. `respond(kind, now)` records the player's
 * answer and stops an action that is still under way.
 */
export function createPatientActions() {
  const st = {
    active: null, cooldownUntil: 0, quietUntil: 0, episodes: 0, unresolved: 0,
    lastAction: null, responses: { steady: 0, reassure: 0, restrain: 0 },
  };

  function step(input = {}, now = 0) {
    const out = [];
    if (st.active) {
      if (now >= st.active.resolveAt) {
        const a = st.active;
        st.active = null; st.unresolved += 1; st.cooldownUntil = now + ACTION_COOLDOWN_S; st.lastAction = a.action;
        out.push({ action: a.action, phase: "complete" });
      }
      return out;
    }
    if (now < st.cooldownUntil || now < st.quietUntil) return out;
    const action = possibleAction(input);
    if (!action) return out;
    st.active = { action, at: now, resolveAt: now + ACTION_WINDOW_S };
    st.episodes += 1; st.lastAction = action;
    out.push({ action, phase: "start" });
    return out;
  }

  function respond(kind, now = 0) {
    if (!RESPONSE_QUIET_S[kind]) return null;
    const active = st.active;
    st.active = null;
    st.responses[kind] += 1;
    st.quietUntil = Math.max(st.quietUntil, now + RESPONSE_QUIET_S[kind]);
    st.cooldownUntil = Math.max(st.cooldownUntil, now + 3);
    if (active) st.lastAction = active.action;
    return { prevented: !!active, action: active?.action ?? null, kind };
  }

  function canRespond(input = {}, now = 0) {
    if (!patientAlert(input)) return false;
    if (st.active) return true;
    return now >= st.quietUntil && patientDrive(input) >= PULL_AGITATION;
  }

  return {
    step, respond, canRespond,
    get active() { return st.active ? { ...st.active } : null; },
    get episodes() { return st.episodes; },
    get unresolved() { return st.unresolved; },
    get summary() { return { episodes: st.episodes, unresolved: st.unresolved, responses: { ...st.responses }, lastAction: st.lastAction }; },
  };
}
