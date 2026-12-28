// reportFields.js: the parts of the patient care report that are not the narrative: times,
// mileage, crew and signatures (pure rules: no DOM, no physiology).
//
// The status times and odometer readings come off dispatch, as they do on a real electronic chart.
// What only the crew knows they write themselves: when they got to the patient, who was on the
// crew, and their signature. The audit reads it after it is filed, against the call's clock.
import { clockHM, clockMinutes, minutesApart, parseHM } from "./callClock.js";

export const CAD_TIMES = [
  { id: "dispatched", label: "Dispatched" },
  { id: "onScene", label: "On scene" },
  { id: "departed", label: "Left scene" },
  { id: "arrived", label: "At hospital" },
];

/** [G] How far off the patient contact time may be, in minutes. */
export const CONTACT_TOL_MIN = 2;

/** The dispatch record as lines. cad: { times: {id: sim seconds}, miles: {id: odometer miles} }. */
export function cadLines(cad = {}, startHour = 12) {
  const rows = CAD_TIMES.filter((t) => cad.times?.[t.id] != null).map((t) => {
    const odo = cad.miles?.[t.id];
    return `${t.label.padEnd(12)} ${clockHM(startHour, cad.times[t.id])}${odo != null ? `   odometer ${odo.toFixed(1)}` : ""}`;
  });
  const { departed, arrived } = cad.miles ?? {};
  if (departed != null && arrived != null) rows.push(`Transport    ${(arrived - departed).toFixed(1)} miles`);
  return rows.length ? rows : ["Nothing recorded."];
}

/** When the crew first did something to or for the patient, on the call's own record. */
export function firstContact(events = []) {
  const hands = events.filter((e) => ["attach", "dose", "procedure", "finding"].includes(e.kind) && !String(e.what ?? "").startsWith("scene:"));
  return hands.length ? Math.min(...hands.map((e) => e.t ?? 0)) : null;
}

export const blankFields = () => ({ contact: "", crew: "", signature: "", received: false });

/**
 * truth: { contact: sim seconds or null, partner: name or null, transported: boolean, startHour }.
 * Returns { missing, wrong } in the shape careReport.js audits in.
 */
export function reviewFields(form = blankFields(), truth = {}) {
  const missing = [], wrong = [];
  const at = parseHM(form.contact);
  if (at == null) missing.push({ what: "contact time", why: "The time you reached the patient is not written." });
  else if (truth.contact != null && minutesApart(at, clockMinutes(truth.startHour ?? 12, truth.contact)) > CONTACT_TOL_MIN) {
    wrong.push({ what: "contact time", why: `Patient contact written as ${form.contact.trim()}; it was ${clockHM(truth.startHour ?? 12, truth.contact)}.` });
  }
  const crew = String(form.crew ?? "").trim().toLowerCase();
  if (!crew) missing.push({ what: "crew", why: "The crew is not listed." });
  else if (truth.partner && !crew.includes(truth.partner.toLowerCase())) missing.push({ what: "crew", why: `${truth.partner} is not listed with the crew.` });
  if (!String(form.signature ?? "").trim()) missing.push({ what: "signature", why: "You did not sign the report." });
  if (truth.transported && !form.received) missing.push({ what: "receiving signature", why: "Nobody at the hospital signed for the patient." });
  return { missing, wrong };
}

/** The narrative's audit with the fields' faults added, so one score and one list cover both. */
export function withFields(review, fields) {
  return { ...review, missing: [...(review.missing ?? []), ...fields.missing], wrong: [...(review.wrong ?? []), ...fields.wrong] };
}
