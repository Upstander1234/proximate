// view.js: what the workstation shows, read off the dispatch core each tick, and the words for it.
// Nothing here may call dispatch.truth(): the screens hold only what was said, heard or radioed.
// No React, so a node check can run it.
import { INCIDENT_TYPES, PRIORITIES, INCIDENT_STATUS_LABELS } from "../core/types.js";
import { PATROL_FIELD_WORDS } from "../police/patrolTypes.js";
import { statusTimer, welfareDue } from "../core/timers.js";

export const clockText = (startHour, t, seconds = true) => {
  const s = Math.floor(startHour * 3600 + t) % 86400;
  const two = (n) => String(n).padStart(2, "0");
  return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}${seconds ? `:${two(s % 60)}` : ""}`;
};
export const elapsed = (s) => {
  const n = Math.max(0, Math.floor(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
};

const open = (i) => i.status !== "cleared" && i.status !== "closed";

/** For the unit boards: with every station booked, the ones on a call or off the road go on top. */
export const busyFirst = (units) => {
  const rank = (u) => (u.incident ? 0 : u.status === "available" ? 2 : 1);
  return [...units].sort((a, b) => rank(a) - rank(b));
};

/** One picture of the shift: plain arrays for the panels, the map and the wall. */
export function viewOf(dispatch) {
  const t = dispatch.time;
  const name = (id) => (id ? dispatch.placeOf(id)?.name ?? id : "");
  const radio = dispatch.radioLog();
  const lastCrewRadio = new Map(), lastWelfare = new Map();
  for (const r of radio) {
    if (r.from !== "dispatch" && r.from !== "all") lastCrewRadio.set(r.from, Math.max(lastCrewRadio.get(r.from) ?? -Infinity, r.t));
    if (r.from === "dispatch" && r.kind === "welfare" && r.to) lastWelfare.set(r.to, Math.max(lastWelfare.get(r.to) ?? -Infinity, r.t));
  }
  const units = dispatch.units().map((u) => {
    const trip = dispatch.tripOf(u.id);
    const timer = statusTimer(u.status, u.since, t);
    const welfare = welfareDue({ status: u.status, incident: u.incident, since: u.since, lastRadioAt: lastCrewRadio.get(u.id), lastWelfareAt: lastWelfare.get(u.id) }, t);
    return { ...u, x: u.pos?.x, y: u.pos?.y, route: trip ? trip.points.slice(1) : null, etaS: trip?.etaS ?? null, bound: trip ? name(trip.to) : "", timer, welfare };
  });
  const calls = dispatch.calls();
  const incidents = dispatch.incidents().map((i) => {
    const place = i.address ? dispatch.placeOf(i.address) : null;
    const ali = i.calls.map((c) => calls.find((x) => x.id === c)?.ali).find(Boolean);
    return {
      ...i, open: open(i), label: i.id, addressName: name(i.address), x: place?.x ?? ali?.x, y: place?.y ?? ali?.y,
      typeLabel: INCIDENT_TYPES[i.type]?.label ?? "Type not set",
      priorityLabel: PRIORITIES[i.priority]?.label ?? "", statusLabel: INCIDENT_STATUS_LABELS[i.status] ?? i.status,
      waiting: i.status === "pending",
    };
  });
  // Open calls still on the phone: ringing first, longest wait first.
  const live = calls.filter((c) => c.state !== "ended");
  const phones = live.filter((c) => c.ali && !c.incident).map((c) => ({ ...c.ali, label: c.id }));
  return { t, units, calls, live, phones, incidents, radio };
}

const WORDS = {
  address: "Address", type: "Type", priority: "Priority", patients: "Patients", complaint: "Complaint", age: "Age", sex: "Sex",
  conscious: "Conscious", breathing: "Breathing", bleeding: "Bleeding", hazards: "Hazards", sceneSafe: "Scene safe",
  callerName: "Caller", callback: "Callback", relation: "Relation", clue: "Also said", drugs: "Drugs", onset: "Onset",
  pain: "Pain", pregnant: "Pregnant", patientName: "Patient", color: "Color", stroke: "Stroke signs", seizing: "Seizing",
  crossStreet: "Cross street", landmark: "Landmark", unit: "Unit or apartment", gateCode: "Gate or lockbox code", access: "Access", ...PATROL_FIELD_WORDS,
};
/** One reported field as [label, value] in words. */
export function reportedText(dispatch, key, value) {
  const v = key === "address" ? dispatch.placeOf(value)?.name ?? value
    : key === "type" ? INCIDENT_TYPES[value]?.label ?? value
    : Array.isArray(value) ? value.join(", ") || "none"
    : typeof value === "boolean" ? (value ? "yes" : "no")
    : String(value);
  return [WORDS[key] ?? `${key[0].toUpperCase()}${key.slice(1)}`, v];
}
