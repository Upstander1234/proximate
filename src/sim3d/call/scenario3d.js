// scenario3d.js: a call, loaded as data. Everything clinical comes from the scenario itself
// (dispatch, patient, condition, probes, events, resolve). STAGING adds only what a 2D scenario
// never needed to say in numbers: which room, how the patient is lying or sitting, and who else
// is there. A scenario is playable in 3D when it has a row here.
import { SCEN } from "../../data/scenarios.js";
import { pron } from "../../pronouns.js";
import { scenarioSex } from "../../physio/patient.js";
import { drawNameByGender } from "../../names.js";

/**
 * room: a room anchor of the residence plan. posture: supine (on the floor), floorSit (on the
 * floor against the sofa), bed (lying on it), bedSit (on its edge). bystander: who else is there
 * and where. Each row restates the scenario's own `impression` text, nothing more.
 */
export const STAGING = {
  od: { room: "bathroom", posture: "supine", collateral: true, complaint: "found unresponsive with slow breathing", bystander: { label: "friend", room: "hall" } },
  // Untreated she arrests about four minutes from the start the scenario describes, which is the
  // state the crew walks in on. So her clock waits for them.
  respArrest: { startsAtArrival: true, room: "bedroom", posture: "bed", collateral: true, complaint: "found unresponsive, barely breathing", bystander: { label: "family member", room: "hall" } },
  panicAttackHyperventilation: { room: "bedroom", posture: "bedSit", complaint: "breathing fast after an upsetting phone call", bystander: { label: "roommate", room: "hall" } },
  benignFaint: { room: "living", posture: "floorSit", complaint: "passed out and came round", bystander: { label: "roommate", room: "living" } },
};

export const PLAYABLE = Object.keys(STAGING);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function loadScenario(key = "od") {
  const S = SCEN[key], staging = STAGING[key];
  if (!S || !staging) throw new Error(`no 3D staging for scenario: ${key}`);
  const pr = pron(S);
  const sex = scenarioSex(S, S.patient);
  return {
    key, S, staging, pr, sex,
    Subj: cap(pr.subj), Obj: cap(pr.obj), Poss: cap(pr.poss),
    age: S.patient?.age ?? null,
    name: S.patientName ?? drawNameByGender(sex).name,
    dispatch: S.dispatch,
  };
}
