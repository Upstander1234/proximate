// pileupPatients.js: the two other patients at a multi-patient pileup as full patients, with no
// renderer attached. The engine already keeps every roster patient alive and lets the game switch
// which one is active (physiology.js setActivePatient); this module gives each of the other two
// their own care state: switching to them for treatment, their own readings and notes, moving
// them onto a backboard or cot, and a second ambulance that takes them away. It writes nothing
// to physiology: readings come from the engine roster through the caller's readingOf().
//
// Movement vocabulary: scene -> board | cot -> loaded. "board" and "cot" are where the patient
// lies after the crew move them; "loaded" is aboard the second ambulance. The second unit pulls
// up on its own for a pileup (dispatch), waits while the crew work, and leaves once both are
// aboard; the view in people/policeView.js draws it and drives away.

export const PILEUP_IDS = ["yellow", "green"];
/** Seconds the second unit takes to reach the scene once dispatched; gameplay setting, no anchor. */
export const SECOND_UNIT_ETA_S = 35;
/** Seconds it takes to drive away after the last patient is aboard. */
export const DEPART_S = 6;

const no = (why) => ({ ok: false, why });
const yes = { ok: true, why: "" };
const Who = (name) => name.charAt(0).toUpperCase() + name.slice(1);

/** One plain line of the engine's own numbers, for the call record and the observation feed. */
export function readingLine(v) {
  if (!v) return "";
  const n = (x) => Math.round(x);
  return `HR ${n(v.hr)}, BP ${n(v.sbp)}/${n(v.dbp)}, SpO2 ${n(v.spo2)}, RR ${n(v.rr)}.`;
}

export function createPileupPatients({
  ids = PILEUP_IDS, names = {}, now = () => 0,
  activate = () => null, readingOf = () => null,
  record = () => {}, note = () => {},
  etaS = SECOND_UNIT_ETA_S, departS = DEPART_S,
} = {}) {
  const care = new Map(ids.map((id) => [id, {
    id, name: names[id] ?? id, status: "scene", notes: [], readings: [], active: false,
  }]));
  const unit = { phase: "none", dueAt: null, departedAt: null };
  const stateOf = (id) => care.get(id) ?? null;
  const known = (id) => care.has(id);

  function dispatch(t = now()) {
    if (unit.phase !== "none") return false;
    unit.phase = "enroute";
    unit.dueAt = t + etaS;
    record("secondUnit", { phase: "enroute", etaS });
    return true;
  }

  function update(t = now()) {
    if (unit.phase === "enroute" && t >= unit.dueAt) {
      unit.phase = "here";
      note("A second ambulance pulls up behind yours.");
      record("secondUnit", { phase: "here" });
    } else if (unit.phase === "leaving" && t >= unit.departedAt + departS) {
      unit.phase = "gone";
      record("secondUnit", { phase: "gone" });
    }
    return unit.phase;
  }

  /** Make this casualty the engine's active patient, so examinations and treatments land on them. */
  function activateCasualty(id) {
    const p = stateOf(id);
    if (!p) return no("No such patient.");
    if (p.status === "loaded") return no("They are already in the second ambulance.");
    const r = activate(id);
    if (!r) return no("The monitor will not switch to them.");
    for (const q of care.values()) q.active = q.id === id;
    record("casualtyActive", { id, who: p.name });
    return yes;
  }

  /** Take a set of vitals from the engine roster and keep it as this patient's own reading. */
  function read(id) {
    const p = stateOf(id);
    if (!p) return no("No such patient.");
    const v = readingOf(id);
    if (!v) return no("No reading.");
    const line = readingLine(v);
    const kept = { hr: v.hr, sbp: v.sbp, dbp: v.dbp, spo2: v.spo2, rr: v.rr };
    p.readings.push({ at: now(), vitals: kept });
    p.notes.push(line);
    note(`${Who(p.name)}: ${line}`);
    record("casualtyReading", { id, who: p.name, vitals: kept });
    return { ok: true, why: "", reading: kept, line };
  }

  function addNote(id, text) {
    const p = stateOf(id);
    if (!p || !text) return no("Nothing to note.");
    p.notes.push(text);
    record("casualtyNote", { id, who: p.name, text });
    return yes;
  }

  /** Move them onto a backboard or a cot. Board and cot are both on scene beside the second unit. */
  function move(id, to) {
    const p = stateOf(id);
    if (!p) return no("No such patient.");
    if (to !== "board" && to !== "cot") return no("No such place to move them.");
    if (p.status === "loaded") return no("They are already in the second ambulance.");
    if (p.status === to) return no(`They are already on the ${to === "board" ? "backboard" : "cot"}.`);
    if (to === "cot" && p.status === "scene") {
      p.status = "cot";
    } else if (to === "board" && p.status === "scene") {
      p.status = "board";
    } else if (to === "cot" && p.status === "board") {
      p.status = "cot";
    } else {
      return no("Move them off the board onto the cot first.");
    }
    const line = `Moved onto the ${to === "board" ? "backboard" : "cot"}.`;
    p.notes.push(line);
    record("casualtyMove", { id, who: p.name, to });
    note(`${Who(p.name)}: ${line}`);
    return yes;
  }

  /** Load them into the second ambulance. Returns leaves:true when that was the last one. */
  function load(id, t = now()) {
    const p = stateOf(id);
    if (!p) return no("No such patient.");
    if (unit.phase !== "here") return no("The second ambulance is not here yet.");
    if (p.status !== "board" && p.status !== "cot") return no("Move them onto a board or cot first.");
    p.status = "loaded";
    p.notes.push("Loaded into the second ambulance.");
    record("casualtyLoad", { id, who: p.name });
    note(`${Who(p.name)} is loaded into the second ambulance.`);
    const leaves = [...care.values()].every((q) => q.status === "loaded");
    if (leaves) {
      unit.phase = "leaving";
      unit.departedAt = t;
      record("secondUnit", { phase: "leaving", ids: [...care.keys()] });
      note("The second ambulance pulls away with both of them.");
    }
    return { ok: true, why: "", leaves };
  }

  return {
    state: unit, unit,
    get patients() { return [...care.values()]; },
    get(id) { return stateOf(id); },
    has: known,
    dispatch, update, activate: activateCasualty, read, note: addNote, move, load,
    allLoaded: () => [...care.values()].every((q) => q.status === "loaded"),
    activeId: () => [...care.values()].find((q) => q.active)?.id ?? null,
  };
}
