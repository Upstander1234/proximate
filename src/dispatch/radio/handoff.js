// handoff.js: what a transporting crew says over the air when it reaches the hospital. The AI crews
// (./index.js) hear only what they found (./findings.js), so this is built from those findings and
// the unit's own crew roles (../core/crewRoles.js), never from the truth behind the call. Plain
// text: no DOM, no engine.
//
// On the air a handoff is one report from the unit: where they are, the patient as the crew last
// described them, and who is handing over. The receiving nurse's readback is not put on the
// dispatch channel; dispatch hears only the crew.

// [G] Seconds from pulling into the bay to the handoff report: parking, the doors, finding the
// nurse who is taking the patient. A setting, no source.
export const HANDOFF_S = [20, 45];

/** place: the hospital's name. found: what findingsOf(...) returned, or null. roles: crewRoles.rolesOf(unit). */
export function handoffText({ place = "", found = null, roles = null } = {}) {
  const at = place || "the hospital";
  const patient = found?.text ? `Handoff: ${found.text}` : "Handoff: the patient is in the bay.";
  const who = roles?.attendant ? ` Attendant: ${roles.attendant}.` : "";
  return `At ${at}. ${patient}${who}`;
}
