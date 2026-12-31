// afterAction.js: the after-action report of a major incident, built from the same shared state
// the resource board reads. Pure text and plain rows: no DOM, no engine, no patient state.
import { TAGS, TAG_KEYS, tagShort } from "./triage.js";
import { AREAS, AREA_KINDS } from "./areas.js";
import { ROLES, ROLE_KEYS, AGENCIES } from "./roles.js";
import { priorityViolations, violationText } from "./objectives.js";
import { resourceBoard } from "./board.js";
import { clockAt, durationText } from "./format.js";

export const OBJECTIVE_MARKS = { met: "Met", open: "Open", missed: "Missed", na: "N/A" };

/**
 * Build the after-action report.
 * slices: { incidentId, now, startHour, casualty, mci, units, hospitals, targets } (see board.js).
 * Returns { incidentId, declared, declaredAt, demobilizedAt, durationS, counts, loaded, violations,
 * hospitals, family, command, areas, objectives, lines, text }.
 */
export function afterActionReport({ incidentId, now = 0, startHour = 0, casualty, mci, units = [], hospitals = [], targets = {} } = {}) {
  const board = resourceBoard({ incidentId, now, casualty, mci, units, hospitals, targets });
  const plan = board.plan;
  const patients = Object.values(casualty?.byId ?? {}).filter((c) => c.incident === incidentId);
  const endAt = plan?.demobilizedAt ?? now;
  const clock = (t) => (t == null ? "unknown time" : clockAt(startHour, t));
  const lines = [];
  lines.push(`After-action report: incident ${incidentId}`);

  if (plan) {
    const by = plan.declaredBy && plan.declaredBy !== "dispatch" ? ` by ${plan.declaredBy}` : "";
    lines.push(`Declared: ${clock(plan.declaredAt)}${by}. ${board.demobilized ? `Demobilized: ${clock(plan.demobilizedAt)}.` : "Not demobilized at the time of this report."} Elapsed: ${durationText(endAt - plan.declaredAt)}.`);
  } else {
    lines.push(`A mass casualty incident was not declared. Report written at ${clock(now)}.`);
  }

  const c = board.counts;
  lines.push(`Casualties: ${c.total}. Tagged: ${c.tagged} (${TAG_KEYS.map((k) => `${TAGS[k].label} ${c.byTag[k]}`).join(", ")}). Not tagged: ${c.untriaged}.`);

  const retags = [];
  for (const p of patients.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    for (const h of p.triageHistory ?? []) if (h.from) retags.push({ id: p.id, from: h.from, to: h.to, at: h.at });
  }
  if (retags.length) lines.push(`Retagged: ${retags.map((r) => `${r.id} from ${tagShort(r.from)} to ${tagShort(r.to)} at ${clock(r.at)}`).join("; ")}.`);

  // Transport: who was loaded, in what order, on what unit, to which hospital, and when it arrived.
  const { loaded, violations } = priorityViolations(patients);
  if (loaded.length) {
    lines.push("Loaded, in order:");
    for (const [i, p] of loaded.entries()) {
      const who = p.name ? `${p.id} (${p.name})` : p.label ? `${p.id} (${p.label})` : p.id;
      const hosp = p.hospital ? (board.hospitals.find((h) => h.id === p.hospital)?.name ?? p.hospital) : "no hospital recorded";
      const rider = p.unit ?? p.deliveredBy ?? null;
      const on = rider ? ` on ${rider}` : "";
      const arrived = p.delivered ? `, delivered ${clock(p.deliveredAt)}` : ", not yet delivered";
      lines.push(`  ${i + 1}. ${who}, ${tagShort(p.tag)}, loaded ${clock(p.aboardAt)}${on} to ${hosp}${arrived}.`);
    }
  } else lines.push("No casualties were loaded for transport.");
  lines.push(violations.length
    ? `Triage order: ${violations.length} out-of-order load${violations.length === 1 ? "" : "s"}: ${violations.map(violationText).join("; ")}.`
    : "Triage order: casualties were loaded in triage priority order.");

  const used = board.hospitals.filter((h) => h.total > 0);
  lines.push(used.length
    ? `Hospitals: ${used.map((h) => `${h.name} ${h.total} (${h.inbound} inbound, ${h.delivered} delivered)`).join("; ")}.`
    : "Hospitals: none assigned.");

  if (plan) {
    const roles = ROLE_KEYS.filter((r) => plan.roles?.[r]).map((r) => `${ROLES[r].label}: ${plan.roles[r].name ?? plan.roles[r].unit ?? "set"}`);
    const mode = plan.command === "unified"
      ? `Unified command (${plan.agencies.map((a) => AGENCIES[a] ?? a).join(", ")})`
      : "Single command";
    lines.push(`Command: ${mode}${roles.length ? `. ${roles.join("; ")}` : "; no roles assigned"}.`);
    const areas = AREA_KINDS.filter((k) => plan.areas?.[k]).map((k) => `${AREAS[k].short}${plan.areas[k].label ? ` (${plan.areas[k].label})` : ""}, set ${clock(plan.areas[k].at)}`);
    lines.push(`Areas: ${areas.length ? areas.join("; ") : "none set"}.`);
  }

  lines.push(`Family reunification: ${board.family.reported} missing person report${board.family.reported === 1 ? "" : "s"} (${board.family.reunified} reunified, ${board.family.located} found safe, ${board.family.missing} still missing). Unidentified casualties: ${board.family.unidentified} of ${c.total}. Casualties reunified with family: ${board.family.casualtiesReunified}.`);

  lines.push("Objectives:");
  for (const o of board.objectives) lines.push(`  [${OBJECTIVE_MARKS[o.status] ?? o.status}] ${o.text}${o.detail ? `: ${o.detail}` : ""}`);

  const loadedRows = loaded.map((p, i) => ({ order: i + 1, id: p.id, tag: p.tag ?? null, unit: p.unit ?? p.deliveredBy ?? null, hospital: p.hospital ?? null,
    loadedAt: p.aboardAt ?? null, deliveredAt: p.deliveredAt ?? null, delivered: !!p.delivered }));

  return {
    incidentId, declared: !!plan, declaredAt: board.declaredAt, demobilizedAt: board.demobilizedAt,
    durationS: board.durationS, counts: c, loaded: loadedRows, violations,
    hospitals: used, family: board.family, command: board.command, areas: board.areas, objectives: board.objectives,
    lines, text: lines.join("\n"),
  };
}
