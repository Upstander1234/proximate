// mci.js: a major incident's own plan: command, areas, missing people and demobilization.
// Casualties and their triage tags are the "casualty" domain's; this file holds what the incident
// sets up around them. Times are sim seconds, passed in the fact.
import { isRole, AGENCY_KEYS, COMMAND_MODES } from "../../mci/roles.js";
import { isAreaKind } from "../../mci/areas.js";

const MISSING_STATUSES = ["missing", "located", "reunified"];

export const mci = {
  name: "mci",
  initial: () => ({ byIncident: {} }),
  facts: {
    /** declare: the incident becomes a mass casualty incident. level: 1 (an MCI) [G]. */
    declare(s, { incident, t = 0, by = "dispatch", level = 1 }) {
      if (!incident) throw new Error("mci.declare needs an incident id");
      if (s.byIncident[incident]) return false;
      s.byIncident[incident] = {
        id: incident, declaredAt: t, declaredBy: by, level,
        command: "single", agencies: [], roles: {},
        areas: { collection: null, treatment: null, transport: null, staging: null },
        missing: {}, reunions: {},
        demobilizedAt: null, demobilizedBy: null, disposition: null,
      };
      return true;
    },
    /** command: single or unified, and for unified command which agencies share it (two or more). */
    command(s, { incident, mode, agencies = [] }) {
      const p = need(s, incident);
      if (!COMMAND_MODES[mode]) throw new Error(`unknown command mode: ${mode}`);
      const list = AGENCY_KEYS.filter((a) => agencies.includes(a));
      if (mode === "unified" && list.length < 2) throw new Error("unified command needs two agencies or more");
      const clean = mode === "unified" ? list : [];
      if (p.command === mode && JSON.stringify(p.agencies) === JSON.stringify(clean)) return false;
      p.command = mode; p.agencies = clean;
      return true;
    },
    /** role: { incident, role, unit, name, agency }. Leave unit and name empty to clear it. */
    role(s, { incident, role, unit = null, name = null, agency = null }) {
      const p = need(s, incident);
      if (!isRole(role)) throw new Error(`unknown incident role: ${role}`);
      if (unit == null && name == null) {
        if (!p.roles[role]) return false;
        delete p.roles[role];
        return true;
      }
      const was = p.roles[role];
      const next = { unit, name: name ?? null, agency: agency ?? null };
      if (was && was.unit === next.unit && was.name === next.name && was.agency === next.agency) return false;
      p.roles[role] = next;
      return true;
    },
    /** area: { incident, kind, x, y, label, t } in map meters. */
    area(s, { incident, kind, x, y, label = null, t = 0 }) {
      const p = need(s, incident);
      if (!isAreaKind(kind)) throw new Error(`unknown incident area: ${kind}`);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("mci.area needs x and y in map meters");
      const was = p.areas[kind];
      if (was && was.x === x && was.y === y && was.label === label) return false;
      p.areas[kind] = { kind, x, y, label: label ?? "", at: t };
      return true;
    },
    unarea(s, { incident, kind }) {
      const p = need(s, incident);
      if (!isAreaKind(kind)) throw new Error(`unknown incident area: ${kind}`);
      if (!p.areas[kind]) return false;
      p.areas[kind] = null;
      return true;
    },
    /** missing: somebody reported missing by family or a bystander. */
    missing(s, { incident, id, name = "", description = "", contact = "", t = 0, by = "dispatch" }) {
      const p = need(s, incident);
      if (!id) throw new Error("mci.missing needs an id");
      if (p.missing[id]) return false;
      p.missing[id] = {
        id, name: String(name ?? "").trim(), description: String(description ?? "").trim(), contact: String(contact ?? "").trim(),
        reportedAt: t, reportedBy: by, status: "missing", casualtyId: null, resolvedAt: null,
      };
      return true;
    },
    /** missingUpdate: status is missing, located (found safe or matched) or reunified. */
    missingUpdate(s, { incident, id, status, casualtyId = null, t = 0 }) {
      const p = need(s, incident), m = p.missing[id];
      if (!m) throw new Error(`no such missing person: ${id}`);
      if (!MISSING_STATUSES.includes(status)) throw new Error(`unknown missing person status: ${status}`);
      const link = casualtyId ?? m.casualtyId;
      if (m.status === status && m.casualtyId === link) return false;
      m.status = status; m.casualtyId = link;
      if (status !== "missing") m.resolvedAt ??= t;
      return true;
    },
    /** reunion: a missing person is back with the casualty they were looking for, or found safe. */
    reunion(s, { incident, id, casualtyId = null, with: person = "", t = 0, by = "dispatch" }) {
      const p = need(s, incident), m = p.missing[id];
      if (!m) throw new Error(`no such missing person: ${id}`);
      const link = casualtyId ?? m.casualtyId ?? null;
      if (m.status === "reunified" && (!casualtyId || m.casualtyId === casualtyId)) return false;
      p.reunions[id] = { id, casualtyId: link, person: String(person ?? "").trim() || m.name || "family", at: t, by };
      m.status = "reunified"; m.casualtyId = link; m.resolvedAt ??= t;
      return true;
    },
    /** demobilize: the incident returns to normal. Stamps the end time; the report reads it. */
    demobilize(s, { incident, t = 0, by = "dispatch", disposition = "demobilized" }) {
      const p = need(s, incident);
      if (p.demobilizedAt != null) return false;
      p.demobilizedAt = t; p.demobilizedBy = by; p.disposition = disposition;
      return true;
    },
  },
};

function need(s, incident) {
  const p = s.byIncident[incident];
  if (!p) throw new Error(`no mass casualty incident declared for ${incident}`);
  return p;
}
