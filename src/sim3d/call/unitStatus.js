// unitStatus.js: the cab computer's unit status buttons and their transition rules.
// Pure data and state, with no Babylon, DOM or physiology imports, so the Node check
// and the 3D cab read the same copy. Statuses advance in one order only:
// available -> responding -> onScene -> transporting -> atHospital -> available.

export const UNIT_STATUSES = Object.freeze(["available", "responding", "onScene", "transporting", "atHospital"]);

export const STATUS_LABELS = Object.freeze({
  available: "Available",
  responding: "Responding",
  onScene: "On scene",
  transporting: "Transporting",
  atHospital: "At hospital",
});

/** The next accepted status for each status. Any other change is refused. */
export const NEXT_STATUS = Object.freeze({
  available: "responding",
  responding: "onScene",
  onScene: "transporting",
  transporting: "atHospital",
  atHospital: "available",
});

const isStatus = (s) => UNIT_STATUSES.includes(s);

/** True only when `to` is the next status after `from` in the sequence. */
export function canTransition(from, to) {
  return isStatus(from) && isStatus(to) && NEXT_STATUS[from] === to;
}

/** Why a status button press is refused, or an empty string when it is allowed. */
export function refusal(from, to) {
  if (!isStatus(from)) return "That is not a unit status.";
  if (!isStatus(to)) return "That is not a unit status.";
  if (from === to) return `The unit is already ${STATUS_LABELS[from].toLowerCase()}.`;
  if (canTransition(from, to)) return "";
  return `Cannot go from ${STATUS_LABELS[from].toLowerCase()} to ${STATUS_LABELS[to].toLowerCase()}. Next status is ${STATUS_LABELS[NEXT_STATUS[from]].toLowerCase()}.`;
}

/** The radio line sent when the unit changes to `to`. */
export function radioLine(unit, to) {
  const name = String(unit || "MEDIC 1");
  switch (to) {
    case "responding": return `${name} is responding.`;
    case "onScene": return `${name} is on scene.`;
    case "transporting": return `${name} is transporting a patient.`;
    case "atHospital": return `${name} is at the hospital.`;
    case "available": return `${name} is available.`;
    default: return "";
  }
}

/**
 * createUnitStatus({ unit, now, onChange, onRadio, onRecord })
 * - press(to, t): try to change status. Allowed only in sequence.
 * - reset(t): back to available with fresh history and times.
 * - status(): a plain snapshot for the unit board and dispatch view.
 * Callbacks run only when a press is accepted:
 *   onChange(snapshot, entry), onRadio(text, entry), onRecord(entry, snapshot).
 */
export function createUnitStatus({ unit = "MEDIC 1", now = () => 0, onChange = () => {},
  onRadio = () => {}, onRecord = () => {} } = {}) {
  const name = String(unit || "MEDIC 1");
  const state = {
    unit: name,
    current: "available",
    times: {},
    history: [],
  };

  const snapshot = () => ({
    unit: state.unit,
    current: state.current,
    label: STATUS_LABELS[state.current],
    times: { ...state.times },
    history: state.history.map((h) => ({ ...h })),
  });

  function press(to, t = now()) {
    const from = state.current;
    if (!canTransition(from, to)) {
      return { ok: false, from, to, reason: refusal(from, to) };
    }
    const at = Number.isFinite(t) ? t : now();
    const radioText = radioLine(name, to);
    const entry = { from, to, at, label: STATUS_LABELS[to], radioText };
    state.current = to;
    state.times[to] = at;
    state.history.push(entry);
    const snap = snapshot();
    onChange(snap, { ...entry });
    onRadio(radioText, { ...entry });
    onRecord({ ...entry }, snap);
    return { ok: true, from, to, at, radioText, label: STATUS_LABELS[to] };
  }

  function reset(t = now(), initial = "available") {
    if (!isStatus(initial)) initial = "available";
    const at = Number.isFinite(t) ? t : now();
    state.current = initial;
    state.times = { [initial]: at };
    state.history = [];
    return snapshot();
  }

  reset();
  return {
    state, press, reset,
    status: snapshot,
    get current() { return state.current; },
    get history() { return state.history; },
    get times() { return state.times; },
    unit: name,
  };
}
