// supervisor.js: a supervisor who sometimes rides along to evaluate the shift (W358).
// Pure text and data, built from the call result, timeline and review fields the call already records.
import { rateCall, shiftScore, gradeOf, VITALS_ASKED } from "../shift/shiftScore.js";

export const SUPERVISOR_ROLE = Object.freeze({ id: "supervisor", label: "your supervisor", front: true });

const hash = (n) => {
  let h = (Number.isFinite(n) ? n : 7) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
};

/** Sometimes a supervisor rides along: about half the shifts, the same for the same seed. */
export function supervisorOffer(seed = 0) {
  return hash(seed + 503) % 2 === 0 ? SUPERVISOR_ROLE : null;
}

/** The station line when a supervisor is aboard for the shift. */
export function supervisorIntro(role = SUPERVISOR_ROLE) {
  if (!role) return null;
  return "Your supervisor is riding along to evaluate this shift. They sit up front and take no part in patient care.";
}

/** A plain note that the supervisor was in the front seat and gave no care. */
export function supervisorNote(role = SUPERVISOR_ROLE) {
  if (!role) return null;
  return "Your supervisor rode along up front, watched the call and gave no patient care.";
}

const cap = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const list = (items) => items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const words = (id) => String(id ?? "").replace(/_/g, " ").trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const TREATMENT_NAMES = {
  naloxone_in: "naloxone", naloxoneIN: "naloxone", epiAuto: "epinephrine auto-injector",
  o2_cannula: "oxygen by nasal cannula", o2_mask: "oxygen by mask", o2_nrb: "oxygen by non-rebreather",
  naloxone: "naloxone",
  splint: "a splint", tq: "a tourniquet", pack: "wound packing", chestSeal: "a chest seal",
  cCollar: "a neck collar", directPressure: "direct pressure", cpr: "chest compressions",
};
const treatmentName = (id) => TREATMENT_NAMES[id] ?? words(id) ?? "a treatment";

function sceneSafetyLine(result) {
  const stuck = result.stuck ?? [];
  if (!stuck.length) return "Scene safety: no exposures were recorded on this call.";
  const parts = stuck.map((e) => {
    if (e.what === "cut") return "a cut on broken glass";
    if (e.what === "splash") return "a splash to the eyes";
    if (e.what === "needlestick" && e.gloved) return "a needlestick while gloved";
    if (e.what === "needlestick") return "a bare-handed needlestick";
    return words(e.what) || "an exposure";
  });
  const washed = stuck.filter((e) => e.washed).length;
  const reported = stuck.filter((e) => e.reported).length;
  return `Scene safety: you had ${list([...new Set(parts)])} on scene. ${plural(washed, "exposure")} washed and ${reported} reported.`;
}

function patientContactLine(result) {
  const measured = result.measured ?? [];
  const missing = VITALS_ASKED.filter(([key]) => !measured.includes(key)).map(([, name]) => name);
  const names = measured.map((key) => VITALS_ASKED.find(([k]) => k === key)?.[1] ?? words(key));
  const findings = result.findings ?? 0;
  const findingLine = findings ? `${plural(findings, "finding")} recorded.` : "No findings recorded.";
  if (!measured.length) return `Patient contact: no pulse, blood pressure or oxygen saturation was measured. ${findingLine}`;
  if (missing.length) return `Patient contact: you measured ${list(names)}; ${list(missing)} not measured. ${findingLine}`;
  return `Patient contact: you measured pulse, blood pressure and oxygen saturation. ${findingLine}`;
}

function treatmentLine(result) {
  const treatments = [...new Set((result.treatments ?? []).map(treatmentName))];
  const refusals = [...new Set(result.treatmentRefusals ?? [])];
  let line = treatments.length ? `Treatment choices: ${list(treatments)} on the record.` : "Treatment choices: no treatment was on the record.";
  if (refusals.length) line += ` The patient refused ${list(refusals)}.`;
  if (result.impression) line += result.correct ? " Your impression matched." : " Your impression did not match.";
  else line += " You declared no impression.";
  return line;
}

function transportLine(result) {
  if (result.disposition === "deceased") return "Transport: the patient was pronounced on scene.";
  if (result.disposition === "refused") return "Transport: the patient refused transport and you filed the refusal form.";
  if (result.kind === "patrol") return "Transport: no hospital transport on this patrol call.";
  if (result.handoff) {
    const asked = result.bayAsked?.asked ?? 0;
    const unanswered = result.bayAsked?.unanswered ?? 0;
    if (asked && unanswered) return `Transport: you handed over and left ${plural(unanswered, "question")} unanswered.`;
    if (asked) return "Transport: you handed over and answered the team's questions.";
    return "Transport: you handed over at the hospital.";
  }
  if (result.died) return "Transport: the patient died before hospital handover.";
  return "Transport: no hospital handover was on the record.";
}

/** The supervisor's short signed evaluation for one call, from what the call recorded. */
export function supervisorEvaluation(result = {}, { strict = result.supervisorStrict ?? 0.5 } = {}) {
  const base = rateCall(result);
  // W170: strict 0..1, neutral at 0.5. A supervisor with a poor view of the player grades harder.
  const lean = Math.max(-1, Math.min(1, (Number(strict) - 0.5) * 2));
  const overall = Math.max(0, Math.min(100, Math.round(base.overall - lean * 10)));
  const rating = { ...base, overall, grade: gradeOf(overall) };
  const lines = [
    sceneSafetyLine(result),
    patientContactLine(result),
    treatmentLine(result),
    transportLine(result),
    `Grade: ${rating.grade}.`,
    "Signed, your supervisor.",
  ];
  return { id: SUPERVISOR_ROLE.id, role: "supervisor", grade: rating.grade, rating, lines, text: lines.join("\n") };
}

/** The end-of-shift signed evaluation over every call the supervisor watched. */
export function supervisorShiftEvaluation(results = [], { strict = [...results].reverse().find((r) => r?.reputation?.effects)?.reputation?.effects?.supervisorStrict ?? 0.5 } = {}) {
  const watched = results.filter((r) => r?.supervisor);
  if (!watched.length) return null;
  const n = watched.length;
  const exposures = watched.reduce((sum, r) => sum + (r.stuck?.length ?? 0), 0);
  const fullVitals = watched.filter((r) => VITALS_ASKED.every(([key]) => (r.measured ?? []).includes(key))).length;
  const findings = watched.reduce((sum, r) => sum + (r.findings ?? 0), 0);
  const treated = watched.filter((r) => (r.treatments?.length ?? 0) > 0).length;
  const matched = watched.filter((r) => r.impression && r.correct).length;
  const refused = watched.reduce((sum, r) => sum + (r.treatmentRefusals?.length ?? 0), 0);
  const handedOver = watched.filter((r) => r.handoff).length;
  const base = shiftScore(watched);
  const lean = Math.max(-1, Math.min(1, (Number(strict) - 0.5) * 2));
  const overall = Math.max(0, Math.min(100, Math.round(base.overall - lean * 10)));
  const score = { ...base, overall, grade: gradeOf(overall) };
  const lines = [
    `Scene safety: ${exposures ? `${plural(exposures, "exposure")} across ${plural(n, "call")}.` : `no exposures across ${plural(n, "call")}.`}`,
    `Patient contact: a full set of vitals on ${fullVitals} of ${plural(n, "call")}; ${plural(findings, "finding")} recorded.`,
    `Treatment choices: treatment on ${treated} of ${plural(n, "call")}; impressions matched on ${matched} of ${plural(n, "call")}${refused ? `; ${plural(refused, "treatment refusal")} recorded` : ""}.`,
    `Transport: handover on ${handedOver} of ${plural(n, "call")}; ${n - handedOver} ended on scene.`,
    `Grade: ${score.grade}.`,
    "Signed, your supervisor.",
  ];
  return { id: SUPERVISOR_ROLE.id, role: "supervisor", grade: score.grade, score, calls: n, lines, text: lines.join("\n") };
}

export const supervisorRole = () => SUPERVISOR_ROLE;
export const _text = { cap, treatmentName };
