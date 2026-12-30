// board.js: the resource board of a mass casualty incident, read from the shared incident state
// (casualties, the MCI plan, the dispatch roster and the hospitals) and nothing else. Pure: the
// dispatcher's panel, the after-action report and the checks all draw from it.
import { TAGS, TAG_KEYS, isTag, tagShort } from "./triage.js";
import { AREA_KINDS, casualtyLocation } from "./areas.js";
import { ROLE_KEYS, commandReady } from "./roles.js";
import { compareCasualties, transportOrder, loadingPlan } from "./order.js";
import { evaluateObjectives } from "./objectives.js";

export const BOARD_LOCATIONS = ["scene", "collection", "treatment", "transport", "aboard", "delivered"];
export const LOCATION_LABELS = { scene: "At the scene", collection: "Collection point", treatment: "Treatment area", transport: "Transport area", aboard: "Aboard", delivered: "Delivered" };
export const isAmbulanceKind = (u) => u.kind === "ambALS" || u.kind === "ambBLS";
/** Statuses that mean an ambulance is at the scene and free to load a casualty. */
const STAGED_STATUSES = ["onscene", "patientContact"];

/** Count casualties by START tag and by where they are. */
export function countCasualties(casualties = []) {
  const out = { total: 0, tagged: 0, untriaged: 0,
    byTag: { immediate: 0, delayed: 0, minor: 0, expectant: 0 },
    byLocation: { scene: 0, collection: 0, treatment: 0, transport: 0, aboard: 0, delivered: 0 } };
  for (const c of casualties) {
    out.total++;
    if (isTag(c.tag)) { out.tagged++; out.byTag[c.tag]++; } else out.untriaged++;
    out.byLocation[casualtyLocation(c)]++;
  }
  return out;
}

/**
 * Ambulances on this incident that are on scene and not transporting, in roster order. With the
 * incident's casualties, a unit already carrying one (or that has delivered one for this incident)
 * is left out: it is not free to load again.
 */
export function stagedAmbulances(units = [], incidentId = null, patients = []) {
  const used = new Set(patients.flatMap((c) => [c.unit, c.deliveredBy]).filter(Boolean));
  return units
    .filter((u) => isAmbulanceKind(u) && (incidentId == null || u.incident === incidentId) && STAGED_STATUSES.includes(u.status) && !used.has(u.id))
    .map((u) => ({ id: u.id, callsign: u.callsign ?? u.id, status: u.status }));
}

/**
 * The whole board for one incident.
 * slices: { incidentId, now, casualty, mci, units, hospitals, targets }
 *   casualty, mci: the incident domains "casualty" and "mci" (incident.read).
 *   units: dispatch.units(); hospitals: dispatch.hospitals().
 * Returns plain data only: counts, casualty rows, loading plan, hospitals, command, areas, missing
 * people, objectives. It never holds the truth behind a call or a patient's medical state.
 */
export function resourceBoard({ incidentId, now = 0, casualty = { byId: {} }, mci = { byIncident: {} }, units = [], hospitals = [], targets = {} } = {}) {
  const plan = mci?.byIncident?.[incidentId] ?? null;
  const patients = Object.values(casualty?.byId ?? {}).filter((c) => c.incident === incidentId);
  const counts = countCasualties(patients);
  const order = transportOrder(patients, { now });
  const usedUnits = new Set(patients.flatMap((c) => [c.unit, c.deliveredBy]).filter(Boolean));
  const ambulances = stagedAmbulances(units, incidentId, patients);
  const openHospitals = hospitals.filter((h) => h.kind !== "psychiatric" && !h.designations?.psychiatric);

  // Casualties bound for or delivered to each hospital.
  const rowsByHospital = new Map();
  for (const h of openHospitals) {
    rowsByHospital.set(h.id, { id: h.id, name: h.name ?? h.id, capabilities: [...(h.capabilities ?? [])], designations: h.designations ?? null, inbound: 0, delivered: 0, total: 0 });
  }
  for (const c of patients) {
    if (!c.hospital) continue;
    let row = rowsByHospital.get(c.hospital);
    if (!row) {
      row = { id: c.hospital, name: c.hospital, capabilities: [], designations: null, inbound: 0, delivered: 0, total: 0 };
      rowsByHospital.set(c.hospital, row);
    }
    row.total++;
    if (c.delivered) row.delivered++; else row.inbound++;
  }
  const hospitalList = [...rowsByHospital.values()];
  const inbound = Object.fromEntries(hospitalList.map((h) => [h.id, h.inbound]));
  const planOut = loadingPlan({ casualties: patients, ambulances, hospitals: openHospitals, inbound, capacity: targets.capacity });

  const rows = patients.slice().sort(compareCasualties).map((c) => ({
    id: c.id, label: c.label ?? null, name: c.name ?? null, tag: isTag(c.tag) ? c.tag : null,
    taggedAt: c.taggedAt ?? null, taggedBy: c.taggedBy ?? null, tagReason: c.tagReason ?? null,
    retags: (c.triageHistory ?? []).filter((h) => h.from != null).length,
    location: casualtyLocation(c), placement: c.placement ?? "scene",
    unit: c.unit ?? null, hospital: c.hospital ?? null, aboardAt: c.aboardAt ?? null, deliveredAt: c.deliveredAt ?? null,
    identified: !!c.name, reunifiedAt: c.reunifiedAt ?? null,
  }));

  const missing = Object.values(plan?.missing ?? {}).map((m) => ({
    id: m.id, name: m.name ?? "", description: m.description ?? "", contact: m.contact ?? "",
    status: m.status, casualtyId: m.casualtyId ?? null, reportedAt: m.reportedAt ?? null, resolvedAt: m.resolvedAt ?? null,
  }));
  const family = {
    reported: missing.length,
    missing: missing.filter((m) => m.status === "missing").length,
    located: missing.filter((m) => m.status === "located").length,
    reunified: missing.filter((m) => m.status === "reunified").length,
    unidentified: patients.filter((c) => !c.name).length,
    casualtiesReunified: patients.filter((c) => c.reunifiedAt != null).length,
  };

  const roles = {};
  for (const r of ROLE_KEYS) roles[r] = plan?.roles?.[r] ?? null;
  const areas = {};
  for (const k of AREA_KINDS) areas[k] = plan?.areas?.[k] ?? null;

  const transportable = order.filter((e) => e.transportable);
  const declaredAt = plan?.declaredAt ?? null;
  const demobilizedAt = plan?.demobilizedAt ?? null;
  const endAt = demobilizedAt ?? now;

  return {
    incidentId, now, declared: !!plan, plan,
    declaredAt, declaredBy: plan?.declaredBy ?? null, demobilized: demobilizedAt != null, demobilizedAt,
    disposition: plan?.disposition ?? null, durationS: plan ? Math.max(0, endAt - declaredAt) : null,
    counts, rows,
    order,
    transport: {
      order, ready: transportable.length, holding: order.length - transportable.length,
      next: transportable[0] ?? null, loads: planOut.loads, waiting: planOut.waiting,
      ambulances, ambulanceAtScene: ambulances.length,
      // Units carrying a casualty of this incident, or that already delivered one for it.
      ambulancesCommitted: usedUnits.size,
    },
    hospitals: hospitalList,
    spread: hospitalList.filter((h) => h.total > 0).length,
    missing, family,
    command: { mode: plan?.command ?? "single", agencies: [...(plan?.agencies ?? [])], roles, rolesFilled: ROLE_KEYS.filter((r) => roles[r]).length, ready: commandReady(plan) },
    areas, areasSet: AREA_KINDS.filter((k) => areas[k]).length,
    objectives: evaluateObjectives({ now, patients, plan, hospitals: openHospitals, targets }),
  };
}

/** The resource board as short text lines. Player-facing: no em dashes. */
export function boardLines(board) {
  const c = board.counts;
  const lines = [];
  const tagText = TAG_KEYS.map((k) => `${TAGS[k].label} ${c.byTag[k]}`).join(", ");
  lines.push(`Casualties ${c.total}: tagged ${c.tagged} (${tagText}), not tagged ${c.untriaged}.`);
  lines.push(`At the scene ${c.byLocation.scene}, collection point ${c.byLocation.collection}, treatment ${c.byLocation.treatment}, transport area ${c.byLocation.transport}, aboard ${c.byLocation.aboard}, delivered ${c.byLocation.delivered}.`);
  const next = board.transport.next;
  lines.push(next ? `Next to load: ${next.id} ${next.label ?? ""} (${isTag(next.tag) ? tagShort(next.tag) : "not tagged"}).` : "Next to load: nobody waiting for transport.");
  const used = board.hospitals.filter((h) => h.total > 0);
  lines.push(used.length
    ? `Hospitals: ${used.map((h) => `${h.name} ${h.total} (${h.inbound} inbound, ${h.delivered} delivered)`).join("; ")}.`
    : "Hospitals: none assigned yet.");
  lines.push(`Command ${board.command.ready ? "set up" : "incomplete"}; areas set ${board.areasSet} of 4; ambulances on scene ${board.transport.ambulanceAtScene}.`);
  lines.push(`Missing people: ${board.family.missing} still missing, ${board.family.located} found safe, ${board.family.reunified} reunified; unidentified casualties ${board.family.unidentified}.`);
  return lines;
}
