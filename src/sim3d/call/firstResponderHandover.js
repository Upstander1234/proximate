// firstResponderHandover.js: police or fire who reach the patient before EMS. They follow their
// own protocol and carry only their own equipment: police carry naloxone and give it for a
// suspected overdose; fire carry an AED and trauma bag and start compressions on a cardiac
// arrest. They report what they did, when, and what changed since. No physiology is written
// here. The existing engine dose/procedure path does the treatment through `treat(id)`.
export const RESPONDER_SERVICES = Object.freeze({
  police: {
    id: "police", who: "police officer", carries: ["naloxone"],
    actions: { overdose: "naloxone" },
    arrivedLine: "A police officer is already kneeling beside the patient.",
  },
  fire: {
    id: "fire", who: "fire crew", carries: ["cpr"],
    actions: { cardiacArrest: "cpr" },
    arrivedLine: "A fire crew is already with the patient.",
  },
});

export const TREATMENTS = Object.freeze({
  naloxone: { id: "naloxone", verb: "gave naloxone", doing: "giving naloxone", repeatS: null },
  cpr: { id: "cpr", verb: "started compressions", doing: "doing compressions", repeatS: 4 },
});

// [G] Short city drives with lights and siren, before the ambulance crew reaches the patient.
export const RESPONDER_ETA_S = Object.freeze({ police: 70, fire: 85 });
export const ACT_AFTER_ARRIVAL_S = Object.freeze({ naloxone: 6, cpr: 5 });
export const CPR_REPEAT_S = 4;

/** True only when this service's own kit and protocol cover the treatment. */
export function canCarry(service, treatment) {
  const svc = RESPONDER_SERVICES[service];
  return !!svc && svc.carries.includes(treatment);
}

/** Which responder protocol applies to this call, if any. */
export function protocolFor({ key = "", overdose = false, cardiacArrest = false, playerEtaS = 240, rng = Math.random } = {}) {
  const plans = [];
  const od = overdose || key === "od";
  const arrest = cardiacArrest || key === "respArrest";
  const jitter = () => 0.85 + rng() * 0.3;
  if (od) {
    const eta = RESPONDER_ETA_S.police * jitter();
    if (eta < playerEtaS) plans.push({ service: "police", treatment: "naloxone", dueAt: eta, actAt: eta + ACT_AFTER_ARRIVAL_S.naloxone });
  }
  if (arrest) {
    const eta = RESPONDER_ETA_S.fire * jitter();
    if (eta < playerEtaS) plans.push({ service: "fire", treatment: "cpr", dueAt: eta, actAt: eta + ACT_AFTER_ARRIVAL_S.cpr });
  }
  return plans;
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const clockText = (s) => {
  const n = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
};

/** Plain words for what is different from before the responder acted. No numbers or findings. */
export function changesSince(before, after) {
  if (!before || !after) return "I could not tell what changed.";
  const out = [];
  if (before.breathing !== after.breathing) {
    if (after.breathing === "none") out.push("They stopped breathing.");
    else if (after.breathing === "normal" || after.breathing === "labored") out.push("They are breathing again.");
    else if (after.breathing === "shallow") out.push("Their breathing is shallow.");
    else out.push("Their breathing changed.");
  }
  if (before.rate !== after.rate) {
    if (after.rate === "fast" && before.rate !== "fast") out.push("Their breathing got faster.");
    else if (after.rate === "slow" && before.rate !== "slow") out.push("Their breathing got slower.");
  }
  if (before.awake !== after.awake) out.push(after.awake ? "They woke up." : "They went under.");
  if (before.cyanosis !== after.cyanosis) {
    if (after.cyanosis === "severe" || after.cyanosis === "mild") out.push("Their lips look gray.");
    else out.push("Their color came back.");
  }
  return out.length ? out.join(" ") : "Nothing has changed since.";
}

/**
 * createFirstResponderHandover({ key, overdose, cardiacArrest, playerEtaS, protocol, rng, now,
 *   note, record, treat, observe, arrestNow })
 * update(t) runs the responder clock. treat(id) is the existing engine path for a dose or
 * procedure. observe() returns the visible signs at handover. arrestNow() gates compressions:
 * fire does not start them on a patient who is not in cardiac arrest.
 */
export function createFirstResponderHandover({ key = "", overdose = false, cardiacArrest = false, playerEtaS = 240,
  protocol = null, rng = Math.random, now = () => 0, note = () => {}, record = () => {}, treat = () => {},
  observe = () => null, arrestNow = () => true } = {}) {
  const plan = (protocol ?? protocolFor({ key, overdose, cardiacArrest, playerEtaS, rng })).map((p) => ({ ...p, arrived: false, acted: false }));
  const state = { plan, actions: [], handedOver: false, handedOverAt: null, refused: [] };

  function update(t = now()) {
    for (const p of plan) {
      const svc = RESPONDER_SERVICES[p.service];
      if (!svc) continue;
      if (!p.arrived && t >= p.dueAt) {
        p.arrived = true; p.arrivedAt = t;
        note(svc.arrivedLine);
        record("firstResponder", { id: p.service, phase: "arrived", at: t });
      }
      if (p.arrived && !p.acted && t >= p.actAt) {
        if (!canCarry(p.service, p.treatment)) {
          state.refused.push({ service: p.service, treatment: p.treatment });
          record("firstResponder", { id: p.service, phase: "refused", treatment: p.treatment });
          p.acted = true; p.refused = true;
          continue;
        }
        if (p.treatment === "cpr" && arrestNow && !arrestNow()) continue;
        p.before = observe();
        treat(p.treatment, t);
        p.acted = true; p.actedAt = t; p.nextAt = TREATMENTS[p.treatment].repeatS ? t + TREATMENTS[p.treatment].repeatS : null;
        const tx = TREATMENTS[p.treatment];
        state.actions.push({ service: p.service, who: svc.who, treatment: p.treatment, at: t, verb: tx.verb });
        note(`${cap(svc.who)} ${tx.verb}.`);
        record("firstResponder", { id: p.service, phase: "treat", treatment: p.treatment, at: t });
      }
      if (p.acted && !p.refused && p.nextAt != null && t >= p.nextAt) {
        treat(p.treatment, t);
        p.nextAt = t + CPR_REPEAT_S;
        p.repeats = (p.repeats ?? 0) + 1;
      }
    }
  }

  function handover() {
    if (state.handedOver || !state.actions.length) return null;
    const acts = state.actions.map((a) => {
      const p = plan.find((x) => x.service === a.service && x.acted);
      const changed = changesSince(p?.before, observe());
      const line = `The ${a.who} says: "I ${a.verb} at ${clockText(a.at)}. ${changed}"`;
      return { ...a, atText: clockText(a.at), whatChanged: changed, line };
    });
    return { service: acts[0].service, who: acts[0].who, actions: acts, line: acts.map((a) => a.line).join(" ") };
  }

  function take(t = now()) {
    const h = handover();
    if (!h) return null;
    state.handedOver = true; state.handedOverAt = t;
    record("firstResponderHandover", { service: h.service, who: h.who, at: state.handedOverAt, actions: h.actions.map((a) => ({ service: a.service, treatment: a.treatment, at: a.at })) });
    return h;
  }

  return { update, handover, peek: handover, take, state,
    get handoverReady() { return !state.handedOver && state.actions.length > 0; },
    get actions() { return [...state.actions]; },
    get plan() { return plan.map((p) => ({ ...p })); } };
}

/** Player-facing first responder handover text for the fact guard. */
export const FIRST_RESPONDER_LINES = Object.freeze([
  "A police officer is already kneeling beside the patient.",
  "A fire crew is already with the patient.",
  "The police officer says: \"I gave naloxone at 0:42. Their breathing changed.\"",
  "The fire crew says: \"I started compressions at 1:30. Nothing has changed since.\"",
]);
