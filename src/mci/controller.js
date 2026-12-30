// controller.js: the mass casualty incident controls bound to one dispatch core (or dispatch shift
// session). Every change goes through the shared incident state (src/incident), so it saves and
// resumes with the shift and other systems can read it. No DOM, no React, no patient state.
import { startTriage, isTag } from "./triage.js";
import { isAreaKind, locationChoices, PLACEMENTS } from "./areas.js";
import { isRole } from "./roles.js";
import { resourceBoard } from "./board.js";
import { afterActionReport } from "./afterAction.js";

/**
 * attachMci(dispatch) -> controls. `dispatch` is createDispatch(...)'s result or a shift session's
 * `.dispatch`. Times come from dispatch.time.
 */
export function attachMci(dispatch) {
  const now = () => dispatch.time;
  // Every fact carries its own sim time: the incident domain stores it on the record it changes.
  const post = (type, fact) => {
    const t = now();
    return dispatch.incident.post(type, { t, ...fact }, t);
  };
  const casualtyOf = (id) => {
    const c = dispatch.incident.read("casualty").byId[id];
    if (!c) throw new Error(`no such casualty: ${id}`);
    return c;
  };
  const incidentOf = (id) => {
    const inc = dispatch.incidentById(id);
    if (!inc) throw new Error(`no such incident: ${id}`);
    return inc;
  };
  const planOf = (incidentId) => {
    const p = dispatch.incident.read("mci").byIncident[incidentId];
    if (!p) throw new Error(`no mass casualty incident declared for ${incidentId}`);
    return p;
  };

  // ---- The plan ----
  function declare(incidentId, { by = "dispatch", level = 1 } = {}) {
    incidentOf(incidentId);
    return post("mci.declare", { incident: incidentId, by, level });
  }
  function setCommand(incidentId, { mode, agencies }) {
    incidentOf(incidentId);
    return post("mci.command", { incident: incidentId, mode, agencies });
  }
  /** Assign a unit (or a name) to a role. With no unit and no name, the role is cleared. */
  function setRole(incidentId, role, { unit = null, name = null } = {}) {
    incidentOf(incidentId);
    if (!isRole(role)) throw new Error(`unknown incident role: ${role}`);
    let label = name, agency = null;
    if (unit) {
      const u = dispatch.unit(unit);
      if (!u) throw new Error(`no such unit: ${unit}`);
      label = u.callsign; agency = u.agency;
    }
    return post("mci.role", { incident: incidentId, role, unit: unit ?? null, name: label ?? null, agency });
  }
  const clearRole = (incidentId, role) => post("mci.role", { incident: incidentId, role, unit: null, name: null, agency: null });
  function setArea(incidentId, kind, { x, y, label = null } = {}) {
    incidentOf(incidentId);
    if (!isAreaKind(kind)) throw new Error(`unknown incident area: ${kind}`);
    return post("mci.area", { incident: incidentId, kind, x, y, label, t: now() });
  }
  const clearArea = (incidentId, kind) => post("mci.unarea", { incident: incidentId, kind });

  // ---- Casualties ----
  /** Add a casualty to the incident. Without an id: P1, P2... in order. */
  function addCasualty(incidentId, { id = null, at = null, scen = null, label = null, name = null } = {}) {
    const inc = incidentOf(incidentId);
    const byId = dispatch.incident.read("casualty").byId;
    let cid = id;
    if (!cid) {
      let n = Object.values(byId).filter((c) => c.incident === incidentId).length + 1;
      while (byId[`P${n}`]) n++;
      cid = `P${n}`;
    }
    post("casualty.found", {
      id: cid, at: at ?? inc.address ?? null, scen, incident: incidentId,
      label: label ?? (name ? null : `Casualty ${cid.replace(/^P/, "")}`), name,
    });
    return cid;
  }
  /**
   * Tag a casualty. Give a START tag directly, or the START findings and let startTriage pick it.
   * findings: see ../../mci/triage.js. A second call with a different tag is a retag.
   */
  function tag(casualtyId, { tag: given = null, findings = null, reason = null, note = null, by = "triage" } = {}) {
    casualtyOf(casualtyId);
    let next = given, why = reason ?? note, criteria = null;
    if (findings) {
      const r = startTriage(findings);
      if (!r.complete) throw new Error(`START triage is not complete: ${r.question}`);
      next = next ?? r.tag; why ??= r.reason; criteria = findings;
    }
    if (!isTag(next)) throw new Error(`unknown triage tag: ${next}`);
    return post("casualty.triaged", { id: casualtyId, tag: next, by, criteria, reason: why ?? null, t: now() });
  }
  function place(casualtyId, area, { by = null } = {}) {
    casualtyOf(casualtyId);
    if (!PLACEMENTS.includes(area)) throw new Error(`unknown casualty placement: ${area}`);
    return post("casualty.placed", { id: casualtyId, area, by, t: now() });
  }
  function identify(casualtyId, { name, by = null } = {}) {
    casualtyOf(casualtyId);
    return post("casualty.identified", { id: casualtyId, name, by, t: now() });
  }
  /** Load a casualty on a unit, bound for a hospital. */
  function load(casualtyId, { unit, hospital = null } = {}) {
    casualtyOf(casualtyId);
    const u = dispatch.unit(unit);
    if (!u) throw new Error(`no such unit: ${unit}`);
    let changed = post("casualty.aboard", { id: casualtyId, unit, t: now() });
    if (hospital) changed = post("casualty.bound", { id: casualtyId, hospital, t: now() }) || changed;
    return changed;
  }
  /** The unit reached the hospital and handed the casualty over. */
  function deliver(casualtyId, { hospital = null } = {}) {
    casualtyOf(casualtyId);
    let changed = false;
    if (hospital) changed = post("casualty.bound", { id: casualtyId, hospital, t: now() });
    return post("casualty.delivered", { id: casualtyId, t: now() }) || changed;
  }
  function reunifyCasualty(casualtyId, { with: person = null, by = null } = {}) {
    casualtyOf(casualtyId);
    return post("casualty.reunified", { id: casualtyId, with: person, by, t: now() });
  }

  // ---- Missing people and family reunification ----
  function reportMissing(incidentId, { id = null, name = "", description = "", contact = "", by = "dispatch" } = {}) {
    const plan = planOf(incidentId);
    let mid = id;
    if (!mid) {
      let n = Object.keys(plan.missing ?? {}).length + 1;
      while (plan.missing?.[`M${n}`]) n++;
      mid = `M${n}`;
    }
    post("mci.missing", { incident: incidentId, id: mid, name, description, contact, t: now(), by });
    return mid;
  }
  function missingStatus(incidentId, missingId, status, { casualtyId = null } = {}) {
    return post("mci.missingUpdate", { incident: incidentId, id: missingId, status, casualtyId, t: now() });
  }
  /** Reunite a missing person with their family, linked to a casualty when one is known. */
  function reunite(incidentId, missingId, { casualtyId = null, with: person = "", by = "dispatch" } = {}) {
    const plan = planOf(incidentId);
    const changed = post("mci.reunion", { incident: incidentId, id: missingId, casualtyId, with: person, t: now(), by });
    if (casualtyId) reunifyCasualty(casualtyId, { with: person || plan.missing?.[missingId]?.name || null, by });
    return changed;
  }

  // ---- Demobilization ----
  function demobilize(incidentId, { by = "dispatch", disposition = "demobilized" } = {}) {
    const changed = post("mci.demobilize", { incident: incidentId, t: now(), by, disposition });
    if (changed) dispatch.note(incidentId, "Mass casualty incident demobilized.", { from: by, t: now() });
    return changed;
  }

  // ---- Reading it back ----
  const slices = () => ({
    casualty: dispatch.incident.read("casualty"), mci: dispatch.incident.read("mci"),
    units: dispatch.units(), hospitals: dispatch.hospitals(),
  });
  const plan = (incidentId) => dispatch.incident.read("mci").byIncident[incidentId] ?? null;
  const declaredIncidents = () => Object.keys(dispatch.incident.read("mci").byIncident);
  const board = (incidentId, { targets } = {}) => resourceBoard({ incidentId, now: now(), ...slices(), targets });
  const afterAction = (incidentId, { startHour = dispatch.hourAt(0), targets } = {}) =>
    afterActionReport({ incidentId, now: now(), startHour, ...slices(), targets });
  const locations = (incidentId) => locationChoices(dispatch, incidentId);

  return {
    declare, setCommand, setRole, clearRole, setArea, clearArea,
    addCasualty, tag, place, identify, load, deliver, reunifyCasualty,
    reportMissing, missingStatus, reunite, demobilize,
    plan, declaredIncidents, board, afterAction, locations,
  };
}
