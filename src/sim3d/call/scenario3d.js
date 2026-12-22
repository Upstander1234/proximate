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
 *
 * withhold: which of the SCENARIO'S OWN history paragraphs the person with the patient does not
 * give until somebody reassures them ("sample" and/or "opqrst", the two vocabularies history.js
 * answers). It adds no content and invents no fact: it decides WHEN the scenario's own words come
 * out, which is the one thing a 2D scenario never needed to say, exactly like the posture and the
 * room. Before reassurance the answer is an "I don't know", nothing is marked as heard and nothing
 * reaches the record, so the same question asked again afterward gets the whole paragraph.
 */
export const STAGING = {
  // The friend holds the SAMPLE paragraph back: the scenario's own words there are "He uses. He's
  // got no allergies I know of..." — one breath that starts with an admission that somebody present
  // was using with him. A man who has just called 911 on his friend and thinks the police are
  // coming does not open with that, and it is the single most useful thing he knows.
  od: { room: "bathroom", posture: "supine", collateral: true, complaint: "found unresponsive with slow breathing", bystander: { label: "friend", room: "hall" }, withhold: ["sample"] },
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
