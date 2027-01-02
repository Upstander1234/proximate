// pileupPatients.js: the other patients at a multi-patient scene as full
// patients, with no renderer attached. The engine keeps every roster patient
// alive and lets the game switch which one is active (physiology.js
// setActivePatient); this module gives each other casualty their own care
// state: switching to them for treatment, their own readings and notes,
// moving them onto a backboard or cot, and transport units that take them
// away. It writes nothing to physiology: readings come from the engine roster
// through the caller's readingOf().
//
// Movement vocabulary: scene -> board | cot -> loaded. "board" and "cot" are
// where the patient lies after the crew move them; "loaded" is aboard a
// transport unit. A multi-unit scene makes the crew request each unit and load
// casualties in START order. A single-unit scene keeps the original behavior:
// one ambulance arrives and leaves after every casualty is aboard.
//
// The second unit pulls up on its own for a pileup (dispatch), waits while the
// crew work, and leaves once both are aboard; the view in
// people/policeView.js draws it and drives away.

export const PILEUP_IDS = ["yellow", "green"];
/** Seconds a transport unit takes to reach the scene once dispatched; gameplay setting, no anchor. */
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
  order = null, unitCount = 1,
} = {}) {
  const care = new Map(ids.map((id) => [id, {
    id, name: names[id] ?? id, status: "scene", notes: [], readings: [], active: false,
  }]));
  const loadOrder = (Array.isArray(order) && order.length ? order : ids).filter((id) => care.has(id));
  const count = Math.max(1, Math.trunc(unitCount) || 1);
  const units = Array.from({ length: count }, (_, i) => ({
    id: `transport_${i + 1}`, number: i + 1, phase: "none", dueAt: null, departedAt: null, aboard: [],
  }));
  const unit = units[0];
  const stateOf = (id) => care.get(id) ?? null;
  const known = (id) => care.has(id);
  const labelOfUnit = (u) => (count === 1 ? "second ambulance" : `transport unit ${u.number}`);
  const allLoaded = () => [...care.values()].every((q) => q.status === "loaded");
  const nextPatient = () => {
    for (const id of loadOrder) {
      const p = care.get(id);
      if (p && p.status !== "loaded") return p;
    }
    return null;
  };
  const nextUnit = () => units.find((u) => u.phase === "none") || null;
  const availableUnit = () => units.find((u) => u.phase === "here" && u.aboard.length === 0) || null;

  function dispatch(t = now()) {
    if (count === 1) {
      if (unit.phase !== "none") return false;
      unit.phase = "enroute";
      unit.dueAt = t + etaS;
      record("secondUnit", { phase: "enroute", etaS });
      return true;
    }
    const u = nextUnit();
    if (!u) return false;
    u.phase = "enroute";
    u.dueAt = t + etaS;
    record("transportUnit", { id: u.id, number: u.number, phase: "enroute", etaS });
    return true;
  }

  function requestUnit(t = now()) {
    return dispatch(t);
  }

  function update(t = now()) {
    for (const u of units) {
      if (u.phase === "enroute" && t >= u.dueAt) {
        u.phase = "here";
        note(count === 1 || u.number === 1 ? "A second ambulance pulls up behind yours." : `Transport unit ${u.number} pulls up.`);
        record(count === 1 ? "secondUnit" : "transportUnit", count === 1 ? { phase: "here" } : { id: u.id, number: u.number, phase: "here" });
      } else if (u.phase === "leaving" && t >= u.departedAt + departS) {
        u.phase = "gone";
        record(count === 1 ? "secondUnit" : "transportUnit", count === 1 ? { phase: "gone" } : { id: u.id, number: u.number, phase: "gone" });
      }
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

  /** Move them onto a backboard or a cot. Board and cot are both on scene beside the transport units. */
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

  /** Load them into the next transport unit. Enforces START order. Returns leaves:true when that was the last one. */
  function load(id, t = now()) {
    const p = stateOf(id);
    if (!p) return no("No such patient.");
    if (p.status === "loaded") return no("They are already loaded.");
    if (count === 1) {
      if (unit.phase !== "here") return no("The second ambulance is not here yet.");
    } else {
      if (!units.some((u) => u.phase === "here")) return no("No transport unit is here yet.");
    }
    if (p.status !== "board" && p.status !== "cot") return no("Move them onto a board or cot first.");
    const next = nextPatient();
    if (next && next.id !== id) return no(`Load ${Who(next.name)} first.`);
    if (count === 1) {
      unit.aboard.push(id);
      p.status = "loaded";
      p.unitId = unit.id;
      p.notes.push("Loaded into the second ambulance.");
      record("casualtyLoad", { id, who: p.name, unitId: unit.id });
      note(`${Who(p.name)} is loaded into the second ambulance.`);
      const leaves = allLoaded();
      if (leaves) {
        unit.phase = "leaving";
        unit.departedAt = t;
        record("secondUnit", { phase: "leaving", ids: [...care.keys()] });
        note("The second ambulance pulls away with both of them.");
      }
      return { ok: true, why: "", leaves, unitId: unit.id, departed: leaves ? unit.id : null };
    }
    const u = availableUnit();
    if (!u) return no("No transport unit is ready.");
    p.status = "loaded";
    p.unitId = u.id;
    u.aboard.push(id);
    u.phase = "leaving";
    u.departedAt = t;
    u.departedAt = t;
    p.notes.push(`Loaded into ${labelOfUnit(u)}.`);
    record("casualtyLoad", { id, who: p.name, unitId: u.id, number: u.number });
    note(`${Who(p.name)} is loaded into ${labelOfUnit(u)}.`);
    const leaves = allLoaded();
    const leaving = allLoaded();
    if (leaving) record("transportUnit", { id: u.id, number: u.number, phase: "leaving" });
    return { ok: true, why: "", leaves, unitId: u.id, number: u.number, departed: u.id };
  }

  return {
    state: unit, unit, units,
    get patients() { return [...care.values()]; },
    get(id) { return stateOf(id); },
    has: known,
    dispatch, requestUnit, update, activate: activateCasualty, read, note: addNote, move, load,
    allLoaded, activeId: () => [...care.values()].find((q) => q.active)?.id ?? null,
    nextPatient, nextUnit, availableUnit, unitCount: count,
    unitLabel: (u) => labelOfUnit(u),
    nextToLoad: () => {
      const p = nextPatient();
      if (!p) return null;
      return { id: p.id, label: p.name, tag: null, transportable: p.status === "board" || p.status === "cot" || p.status === "loaded", reason: null };
    },
  };
}
