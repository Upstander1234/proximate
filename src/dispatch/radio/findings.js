// findings.js: the patient a crew finds, and what the crew can see and measure of them. The patient
// is the physiology engine's (../../sim3d/call/patientRuntime.js), run from the page onward and only
// read here: nothing treats or changes them. What comes out is what a crew would say on the air.
import { createPatientRuntime } from "../../sim3d/call/patientRuntime.js";
import { hasPulse } from "../../sim3d/equipment/monitorLogic.js";

/** The patient behind a call, or null when there is no written case for it. */
export function patientFor(truth) {
  if (!truth?.scen || truth.patients === 0 || truth.scen === "prankCall") return null;
  try {
    return createPatientRuntime(truth.scen);
  } catch (err) {
    console.warn(`dispatch radio: no patient for ${truth.scen}: ${err.message}`);
    return null;
  }
}

/** rt: a patient runtime. unit: the dispatch unit view. Returns { text, info, arrest, critical }. */
export function findingsOf(rt, unit) {
  const v = rt.vitals, sc = rt.scenario, cons = v._cons ?? "awake";
  const pulse = hasPulse(v);
  const rr = Math.max(0, Math.round(v.rr ?? 0));
  const sats = Math.round(v.spo2 ?? 0);
  const sex = sc.sex === "female" ? "female" : "male";
  const lines = [`${sc.age != null ? `${sc.age} year old ` : "Adult "}${sex}`];
  lines.push(cons === "awake" ? "awake" : cons === "confused" ? "awake but confused" : cons === "drowsy" ? "drowsy" : "unresponsive");
  const breathing = rr === 0 ? "none" : rr < 10 || rr > 28 || (pulse && sats < 90) ? "abnormal" : "normal";
  lines.push(rr === 0 ? "not breathing" : `respirations ${rr}`);
  if (!pulse) lines.push("no pulse");
  else {
    lines.push(`heart rate ${Math.round(v.hr)}`);
    if (v.sbp) lines.push(`BP ${Math.round(v.sbp)} over ${Math.round(v.dbp)}`);
    if (sats) lines.push(`sats ${sats}`);
  }
  if (unit.level === "ALS" && cons !== "awake" && (rt.pres?.pupilMm ?? 4) < 2) lines.push("pupils pinpoint");
  if (cons === "awake" && sc.staging?.complaint) lines.push(sc.staging.complaint);
  const conscious = cons === "awake" || cons === "confused" || cons === "drowsy" ? "yes" : "no";
  return {
    text: `${lines.join(", ")}.`,
    info: { conscious, breathing, age: sc.age ?? undefined, sex },
    arrest: !pulse,
    critical: !pulse || conscious === "no" || breathing !== "normal" || (v.sbp ?? 120) < 90,
  };
}
