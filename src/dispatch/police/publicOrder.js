// publicOrder.js: how the police manage a crowd at a public order call: give a warning, set a
// cordon, or order the crowd to disperse. The crowd only escalates when the choices push it there
// (warning a hostile crowd, warning again without a cordon, or ordering a tense crowd to disperse
// with no cordon and low trust). A calm crowd or a crowd that trusts the police disperses when
// ordered to. Nothing here is real crowd-control procedure or advice; all numbers are game values.
//
// attachPublicOrder(dispatch, { shift, crowds, saved }) ->
//   { action(incidentId, action, t), status(incidentId), save(), dispose() }
// The pure rules live in createOrderState / orderAction so a node check can drive them.
import { trustResponse } from "./community.js";

export const MAX_ESCALATION = 3;
export const ORDER_ACTIONS = {
  warn: { label: "Give a warning", text: "Officers give a warning through the loudhailer." },
  cordon: { label: "Set a cordon", text: "Officers set a cordon around the crowd." },
  disperse: { label: "Order to disperse", text: "Officers order the crowd to disperse." },
};

/** A fresh crowd order state for one incident. */
export function createOrderState() {
  return { warnings: 0, cordon: false, escalation: 0, resolved: false, outcome: null, disposition: null };
}

const escalatedMood = (mood, escalation) => (mood === "hostile" || escalation >= 2 ? "hostile" : "tense");

/**
 * Apply one public order action to a crowd order state. mood is the crowd's current mood
 * ("calm", "tense" or "hostile") and trust the district's trust score.
 * Returns { ok, resolved, escalated, field, text, radio } or { ok: false, message }.
 */
export function orderAction(state, action, { mood = "tense", trust = 50 } = {}) {
  if (!state) return { ok: false, message: "No crowd at this call." };
  if (state.resolved) return { ok: false, message: "This crowd has already broken up." };
  if (!ORDER_ACTIONS[action]) return { ok: false, message: "Unknown crowd action." };
  const response = trustResponse(trust);

  if (action === "cordon") {
    if (state.cordon) return { ok: false, message: "The cordon is already set." };
    state.cordon = true;
    return {
      ok: true, resolved: false, escalated: false,
      field: { policeLine: "cordon set" },
      text: "Officers set a cordon around the crowd and guide people behind it. The crowd is held back.",
      radio: "Cordon set. People are moving behind the line.",
    };
  }

  if (action === "warn") {
    state.warnings += 1;
    const pushedTooFar = mood === "hostile" || (!state.cordon && response.cooperation === "low" && state.warnings > 1);
    if (pushedTooFar) {
      state.escalation = Math.min(MAX_ESCALATION, state.escalation + 1);
      const resolved = state.escalation >= MAX_ESCALATION;
      if (resolved) { state.resolved = true; state.outcome = "Crowd escalated"; state.disposition = "Public order incident"; }
      const text = resolved
        ? "The warning pushed the crowd too far. People are pushing forward and throwing things."
        : "The warning made the crowd angrier. Several people shout back and step forward.";
      return {
        ok: true, resolved, escalated: true,
        field: { mood: escalatedMood(mood, state.escalation), ...(resolved ? { outcome: state.outcome } : {}) },
        text, radio: resolved ? "The crowd is out of hand. Send more units now." : "The crowd is turning hostile after the warning. Send more units.",
        disposition: resolved ? state.disposition : null,
      };
    }
    const calmed = mood === "tense" && response.cooperation === "high";
    const fieldMood = calmed ? "calm" : mood;
    return {
      ok: true, resolved: false, escalated: false,
      field: { mood: fieldMood },
      text: calmed
        ? "People hear the warning and settle down. Some start to leave."
        : "Officers give a warning through the loudhailer. The crowd hears it.",
      radio: calmed ? "Warning given. The crowd is calming down." : "Warning given to the crowd.",
    };
  }

  // disperse
  const willGo = state.cordon || mood === "calm" || response.cooperation === "high";
  if (!willGo) {
    state.escalation = Math.min(MAX_ESCALATION, state.escalation + 1);
    const resolved = state.escalation >= MAX_ESCALATION;
    if (resolved) { state.resolved = true; state.outcome = "Crowd did not disperse"; state.disposition = "Public order incident"; }
    const text = resolved
      ? "The crowd ignores the order to disperse. People sit down in the road and refuse to move."
      : "People ignore the order to disperse. The crowd gets louder and more hostile.";
    return {
      ok: true, resolved, escalated: true,
      field: { mood: escalatedMood(mood, state.escalation), ...(resolved ? { outcome: state.outcome } : {}) },
      text, radio: resolved ? "The crowd will not disperse. Send more units." : "The order to disperse was ignored. The crowd is getting hostile.",
      disposition: resolved ? state.disposition : null,
    };
  }
  state.resolved = true; state.outcome = "Crowd dispersed"; state.disposition = "Crowd dispersed";
  return {
    ok: true, resolved: true, escalated: false,
    field: { mood: "calm", policeLine: state.cordon ? "cordon set" : "warning given", outcome: state.outcome },
    text: "The order to disperse is given. The crowd breaks up and walks away.",
    radio: "The crowd is breaking up and leaving. We are clearing.",
    disposition: state.disposition,
  };
}

/**
 * attachPublicOrder: crowd actions on open crowd incidents. crowdStatus(incidentId) comes from
 * crowd.js so the action reads the crowd's live mood. trustOf(addressId) gives the beat's trust.
 */
export function attachPublicOrder(dispatch, { shift, crowds, saved = null } = {}) {
  const orders = new Map(); // incident id -> order state
  const history = saved?.history ? structuredClone(saved.history) : [];
  if (saved?.orders) for (const [id, s] of saved.orders) orders.set(id, structuredClone(s));

  function action(incidentId, name, t = dispatch.time) {
    const inc = dispatch.incidentById(incidentId);
    if (!inc || inc.disposition) return { ok: false, message: "That call is already closed." };
    if (inc.type !== "crowd") return { ok: false, message: "That call is not a crowd." };
    if (!ORDER_ACTIONS[name]) return { ok: false, message: "Unknown crowd action." };
    const entry = orders.get(incidentId) ?? createOrderState();
    orders.set(incidentId, entry);
    const crowd = crowds?.status?.(incidentId);
    const mood = crowd?.mood ?? "tense";
    const districtId = shift?.districtFor?.(inc.address) ?? null;
    const trust = districtId ? shift.trustOf(districtId) : 50;
    const r = orderAction(entry, name, { mood, trust });
    if (!r.ok) return r;
    const who = inc.units.map((u) => dispatch.unit(u)).find((v) => v?.agency === "police")?.id ?? "dispatch";
    const fields = { ...r.field, policeLine: r.field.policeLine ?? (crowd?.formed ? "set" : entry.cordon ? "cordon set" : "none on scene") };
    if (r.resolved && r.disposition) delete fields.outcome;
    dispatch.report(incidentId, fields, { from: who, t });
    dispatch.radio({ from: who, kind: "status", incident: incidentId, text: r.radio }, t);
    history.push({ incidentId, action: name, t, escalated: r.escalated, resolved: r.resolved, text: r.text, radio: r.radio });
    if (r.resolved && r.disposition) {
      dispatch.report(incidentId, { outcome: entry.outcome ?? "Crowd dispersed" }, { from: who, t });
      dispatch.close(incidentId, r.disposition, t);
    }
    return { ...r, incidentId, action: name, state: { ...entry } };
  }

  function status(incidentId) {
    const s = orders.get(incidentId);
    return s ? { ...s, actions: Object.entries(ORDER_ACTIONS).map(([id, a]) => ({ id, label: a.label })) } : null;
  }

  const save = () => structuredClone({ orders: [...orders.entries()], history });
  return {
    action, status, history: () => history.map((h) => ({ ...h })),
    save, dispose() { orders.clear(); },
  };
}
