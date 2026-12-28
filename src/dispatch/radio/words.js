// words.js: what is said over the air. Built only from what the incident record holds or what a
// crew has found, never from the truth behind a call. Plain text, no DOM. A crew's own lines do not
// start with its callsign: the log and the timeline already say who is talking.
import { INCIDENT_TYPES, PRIORITIES, NEED_LABELS } from "../core/types.js";

const list = (x) => (Array.isArray(x) ? x.join(", ") : String(x));

/** The reported facts worth reading out, as short sentences. `only` limits them to those fields. */
export function reportedLines(reported = {}, only = null) {
  const v = (k) => (only && !only.includes(k) ? undefined : reported[k]?.value);
  const out = [];
  if (v("patients") > 1) out.push(`${v("patients")} patients`);
  if (v("conscious") === "no" || v("conscious") === false) out.push("not conscious");
  if (v("conscious") === "yes" || v("conscious") === true) out.push("conscious");
  const br = v("breathing");
  if (br === "none") out.push("not breathing");
  else if (br === "normal") out.push("breathing normally");
  else if (br) out.push("breathing abnormally");
  if (v("bleeding") && v("bleeding") !== "none" && v("bleeding") !== "no") out.push("bleeding");
  if (v("hazards")?.length) out.push(`hazards: ${list(v("hazards"))}`);
  return out;
}

const sentence = (parts) => (parts.length ? ` Reported ${parts.join(", ")}.` : "");

/** The dispatcher's page to one unit. */
export function pageText(callsign, incident, place) {
  const type = INCIDENT_TYPES[incident.type]?.label ?? "Unknown problem";
  const nature = incident.type && incident.type !== "other" ? ` for: ${type.toLowerCase()}` : "";
  return `${callsign}, respond ${PRIORITIES[incident.priority]?.label ?? "Priority 2"} to ${place ?? "an unconfirmed address"}${nature}.${sentence(reportedLines(incident.reported))}`;
}

/** What changed on a call a unit is already on, or "" if nothing worth keying up for did. */
export function updateText(callsign, incident, fields, place) {
  const parts = [];
  if (fields.address && place) parts.push(`the address is now ${place}`);
  if (fields.type) parts.push(`now coded as ${(INCIDENT_TYPES[incident.type]?.label ?? "unknown problem").toLowerCase()}`);
  if (fields.priority) parts.push(`now ${PRIORITIES[incident.priority]?.label}`);
  parts.push(...reportedLines(incident.reported, Object.keys(fields)));
  return parts.length ? `${callsign}, update on your call: ${parts.join(", ")}.` : "";
}

export const minutes = (s) => { const m = Math.max(1, Math.round(s / 60)); return `${m} minute${m === 1 ? "" : "s"}`; };
export const needLabel = (need) => NEED_LABELS[need] ?? need;
