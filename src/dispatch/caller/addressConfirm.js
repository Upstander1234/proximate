// addressConfirm.js: reading the address back and asking for the details around it on a 911
// call. Pure data and state, no DOM, no dispatch engine, no patient state. Each ask leaves a
// plain log entry; a read-back that catches a wrong address lets the caller correct it, and
// arriving at the wrong address costs a fixed detour time.
export const ADDRESS_KINDS = Object.freeze(["confirm", "cross", "unit", "gate", "landmark"]);

export const ADDRESS_PROMPTS = Object.freeze({
  confirm: "Read the address back",
  cross: "Ask for the cross street",
  unit: "Ask for the unit or apartment",
  gate: "Ask for the gate or lockbox code",
  landmark: "Ask for a landmark",
});

export const ADDRESS_QUESTIONS = Object.freeze({
  confirm: "Let me read that back to you.",
  cross: "Is there a cross street or nearest intersection there?",
  unit: "What apartment or unit number is it?",
  gate: "Is there a gate or lockbox code to get in?",
  landmark: "What landmark is it near?",
});

// [G] A wrong address is found only after driving there and turning round. Fixed detour cost.
export const WRONG_ADDRESS_COST_S = 35;

const clean = (s) => String(s ?? "").trim().replace(/\s+/g, " ");
export const normalizedAddress = (s) => clean(s).toLowerCase().replace(/[.,]/g, "");
export const addressesMatch = (a, b) => !!clean(a) && !!clean(b) && normalizedAddress(a) === normalizedAddress(b);

/** One caller-facing line for an address check, wrapped in the speaker label when asked for. */
export function addressQuestion(kind) {
  return ADDRESS_QUESTIONS[kind] ? `You: "${ADDRESS_QUESTIONS[kind]}"` : "";
}

/** One plain note for the incident timeline, for a confirmation event. */
export function addressNote(ev = {}) {
  const kind = ev.kind ?? "confirm", text = clean(ev.text) || "not known";
  if (kind === "confirm") {
    return ev.corrected
      ? `Caller corrected the address from ${clean(ev.from) || "the record"} to ${text}.`
      : `Caller confirmed the address: ${text}.`;
  }
  if (kind === "cross") return `Caller confirmed cross street: ${text}.`;
  if (kind === "unit") return `Caller confirmed unit or apartment: ${text}.`;
  if (kind === "gate") return `Caller confirmed gate or lockbox code: ${text}.`;
  if (kind === "landmark") return `Caller confirmed landmark: ${text}.`;
  return `Address check: ${text}.`;
}

/**
 * The address, its surrounding details and the read-back. `record` is what dispatch has;
 * `truth` is the address the caller actually means. A mismatch is caught when the record is
 * read back: the caller corrects it and the record follows. Every ask is logged.
 */
export function createAddressCheck({ record = "", truth = record, features = {}, now = () => 0 } = {}) {
  const state = {
    record: clean(record), truth: clean(truth), confirmed: false, corrected: false,
    asked: {}, log: [], atWrong: null,
  };
  const feature = (k) => {
    const v = features[k] ?? (k === "gate" ? features.gateCode : null);
    return v == null || v === "" ? null : String(v);
  };
  const push = (kind, line, extra = {}) => {
    const entry = { t: now(), kind, line, ...extra };
    state.log.push(entry);
    return entry;
  };

  function ask(kind) {
    if (!ADDRESS_KINDS.includes(kind)) return { ok: false, why: "unknown check" };
    state.asked[kind] = (state.asked[kind] ?? 0) + 1;
    const prompt = ADDRESS_QUESTIONS[kind];
    if (kind === "confirm") {
      const mismatch = !addressesMatch(state.record, state.truth);
      if (mismatch) {
        const from = state.record;
        state.record = state.truth; state.confirmed = true; state.corrected = true;
        const line = `You read back ${from}. Caller: "No, wait, sorry. It's ${state.record}."`;
        const entry = push("confirm", line, { from, address: state.record, corrected: true });
        return { ok: true, kind, prompt, line, corrected: true, from, address: state.record, log: entry };
      }
      state.confirmed = true;
      const line = `You read back ${state.record}. Caller: "Yes, that's right."`;
      const entry = push("confirm", line, { address: state.record, corrected: false });
      return { ok: true, kind, prompt, line, corrected: false, address: state.record, log: entry };
    }
    const value = feature(kind);
    if (!value) {
      const fallback = {
        cross: "Caller: \"I don't know the cross street.\"",
        unit: "Caller: \"It's just the one place, no apartment number.\"",
        gate: "Caller: \"There's no gate code. The front door is open.\"",
        landmark: "Caller: \"There's nothing much around, just buildings.\"",
      }[kind];
      const entry = push(kind, fallback, { value: null });
      return { ok: true, kind, prompt, line: fallback, value: null, log: entry };
    }
    const said = {
      cross: `Caller: "The cross street is ${value}."`,
      unit: `Caller: "It's ${value}."`,
      gate: `Caller: "The gate code is ${value}."`,
      landmark: `Caller: "We're near ${value}."`,
    }[kind];
    const entry = push(kind, said, { value });
    return { ok: true, kind, prompt, line: said, value, log: entry };
  }

  /** What it costs to reach the wrong address before the record was corrected. */
  function arrive({ confirmed = state.confirmed } = {}) {
    const wrong = !confirmed && !addressesMatch(state.record, state.truth);
    if (!wrong) { state.atWrong = null; return { wrong: false, lostS: 0, address: state.record }; }
    state.atWrong ??= { at: now(), lostS: WRONG_ADDRESS_COST_S };
    return { wrong: true, lostS: WRONG_ADDRESS_COST_S, address: state.record,
      correctedAddress: state.truth, line: "You are at the wrong address. The caller corrects it." };
  }

  return { ask, arrive, state, note: addressNote,
    get log() { return state.log; },
    get record() { return state.record; },
    get truth() { return state.truth; },
    get corrected() { return state.corrected; },
    get confirmed() { return state.confirmed; } };
}

/** Player-facing address check text for the fact guard. */
export const ADDRESS_CHECK_LINES = Object.freeze([
  "You read back the address. Caller: \"No, wait, sorry. It's the address on the dispatch record.\"",
  "Caller: \"The cross street is Main Street.\"",
  "Caller: \"It's Apartment 3B.\"",
  "Caller: \"The gate code is 4821.\"",
  "Caller: \"There's no gate code. The front door is open.\"",
]);
