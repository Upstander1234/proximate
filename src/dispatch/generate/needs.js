// needs.js: what a call needs, from what has been reported so far: the CAD type's usual response
// (core/types.js), then every report from the caller or a crew on top of it. It reads reported
// fields only, never the patient. The rules are Northwood's own, [G], meant to be tuned by hand.
import { INCIDENT_TYPES } from "../core/types.js";

const text = (v) => String(Array.isArray(v) ? v.join(" ") : v ?? "").toLowerCase();

const notBreathing = (v) => v === false || /^(no|none|absent)$|not breathing|agonal|gasp/.test(text(v));
const badBreathing = (v) => /abnormal|slow|fast|labou?r|difficult|trouble|noisy|gurgl|snor|struggl|barely/.test(text(v));
const unconscious = (v) => v === false || /^no$|unconscious|unresponsive|not (awake|responding|waking)/.test(text(v));
const badBleeding = (v) => v === true || /severe|heavy|major|uncontrolled|spurt|a lot|^yes$/.test(text(v));

/**
 * type: an INCIDENT_TYPES key. reported: { field: value } as established so far.
 * Returns { wants: { als, bls, engine, rescue, police, supervisor }, priority, reasons: [text] }.
 * priority is the most urgent one the reports support; the dispatcher's own is theirs to set.
 */
export function needsFor(type, reported = {}) {
  const base = INCIDENT_TYPES[type] ?? INCIDENT_TYPES.other;
  const wants = { ...base.needs };
  const reasons = [];
  let priority = base.priority;
  const atLeast = (need, n, why) => {
    if ((wants[need] ?? 0) >= n) return;
    wants[need] = n;
    reasons.push(why);
  };
  const urgent = (why) => {
    priority = 1;
    if (wants.bls) { wants.als = Math.max(wants.als ?? 0, 1); wants.bls -= 1; if (!wants.bls) delete wants.bls; reasons.push(`Paramedics: ${why}`); }
    else atLeast("als", 1, `Paramedics: ${why}`);
  };

  const hazards = text(reported.hazards);
  if (notBreathing(reported.breathing)) { urgent("reported not breathing"); atLeast("engine", 1, "Extra hands for resuscitation"); }
  else if (badBreathing(reported.breathing)) urgent("breathing reported abnormal");
  if (unconscious(reported.conscious)) { urgent("reported unconscious"); atLeast("engine", 1, "First responders for an unconscious patient"); }
  if (badBleeding(reported.bleeding)) urgent("severe bleeding reported");

  if (/fire|smoke/.test(hazards)) atLeast("engine", 2, "Fire reported");
  if (/violen|weapon|gun|knife|assault|attacker|fight/.test(hazards)) atLeast("police", 2, "Violence reported: crews stage until police say the scene is safe");
  else if (reported.sceneSafe === false || /^no$/.test(text(reported.sceneSafe))) atLeast("police", 1, "Scene reported unsafe");
  if (/traffic|road|highway/.test(hazards)) { atLeast("police", 1, "Traffic control"); atLeast("engine", 1, "Block the road for the crew"); }
  if (/trap|pinned|collapse|entrap/.test(hazards + " " + text(reported.complaint))) { atLeast("rescue", 1, "Somebody trapped"); atLeast("engine", 1, "Somebody trapped"); }
  if (/hazmat|chemical|gas|fumes|carbon monoxide/.test(hazards)) { atLeast("engine", 1, "Hazardous materials reported"); atLeast("rescue", 1, "Hazardous materials reported"); }
  if (/water|drown|swift/.test(hazards)) atLeast("rescue", 1, "Water rescue");

  const patients = Math.floor(Number(reported.patients)) || 1;
  if (patients > 1) {
    // One ambulance each, up to what a single incident can use before it is a disaster plan. [G]
    const ambulances = Math.min(patients, 6);
    const have = (wants.als ?? 0) + (wants.bls ?? 0);
    if (ambulances > have) { wants.bls = (wants.bls ?? 0) + (ambulances - have); reasons.push(`${patients} patients reported`); }
  }
  if (patients >= 3) { atLeast("supervisor", 1, "Multiple casualties: a supervisor runs the scene"); atLeast("engine", 1, "Extra hands for multiple patients"); }
  return { wants, priority, reasons };
}
