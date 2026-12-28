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
 * floor against the sofa), bed (lying on it), bedSit (on its edge), sofaSit and sofaLie (on the
 * living-room sofa), chairSit (in the living-room armchair). bystander: who else is there and
 * where. painAt: where the scenario says it hurts (pose.js). Each row restates the scenario's own
 * `impression` text, nothing more.
 *
 * withhold: which of the SCENARIO'S OWN history paragraphs the person with the patient does not
 * give until somebody reassures them ("sample" and/or "opqrst", the two vocabularies history.js
 * answers). It adds no content and invents no fact: it decides WHEN the scenario's own words come
 * out, which is the one thing a 2D scenario never needed to say, exactly like the posture and the
 * room. Before reassurance the answer is an "I don't know", nothing is marked as heard and nothing
 * reaches the record, so the same question asked again afterward gets the whole paragraph.
 *
 * fears: what the person with the patient is frightened of (family.js FEARS), which decides what a
 * sentence has to say before it settles them. Every row that leaves it out carries "dying" alone,
 * which is the one fear a relative watching somebody not wake up always has. A row adds "legal"
 * where the call itself gives somebody a reason to expect the police, and then both have to be
 * answered before anything held back comes out.
 */
export const STAGING = {
  // The friend holds the SAMPLE paragraph back: the scenario's own words there are "He uses. He's
  // got no allergies I know of..." — one breath that starts with an admission that somebody present
  // was using with him. A man who has just called 911 on his friend and thinks the police are
  // coming does not open with that, and it is the single most useful thing he knows.
  // He is frightened of both things at once, which is why "we've got him" on its own does not buy
  // the history: it answers the wrong fear.
  od: { room: "bathroom", posture: "supine", collateral: true, complaint: "found unresponsive with slow breathing", bystander: { label: "friend", room: "hall" }, withhold: ["sample"], fears: ["dying", "legal"] },
  // Untreated she arrests about four minutes from the start the scenario describes, which is the
  // state the crew walks in on. So her clock waits for them.
  respArrest: { startsAtArrival: true, room: "bedroom", posture: "bed", collateral: true, complaint: "found unresponsive, barely breathing", bystander: { label: "family member", room: "hall" } },
  panicAttackHyperventilation: { room: "bedroom", posture: "bedSit", complaint: "breathing fast after an upsetting phone call", bystander: { label: "roommate", room: "hall" } },
  benignFaint: { room: "living", posture: "floorSit", complaint: "passed out and came round", bystander: { label: "roommate", room: "living" } },

  // PATROL (campus volunteers on foot, the 2D Chapter 1 pool) adds these two. The frequent-flyer
  // calls it also draws are outdoors (a court, a wall, the quad), which the call house cannot stage.
  chronicBackPain: { room: "living", posture: "sofaSit", complaint: "back pain, worse today", bystander: { label: "wife", room: "living" } },
  // "Curled on his side on the bed": lying on it, with his hands where it hurts. Side-lying is not a
  // pose the body has yet.
  testicularTorsion: { room: "bedroom", posture: "bedLeft", painAt: "abdomen", complaint: "sudden severe groin pain", bystander: { label: "mother", room: "hall" } },

  // Transfer (IFT) calls: the 2D IFT job's pool. Each one is written as a home pickup. The nursing
  // home one (deliriumFluctuating) is left out until there is a care home to stage it in.
  hyperkalemiaMissedDialysis: { room: "living", posture: "chairSit", complaint: "generalized weakness, missed dialysis", bystander: { label: "son", room: "living" } },
  hypothyroidSluggish: { room: "living", posture: "chairSit", complaint: "tired and cold all the time", bystander: { label: "daughter", room: "living" } },
  copdExacerbationCall: { room: "living", posture: "chairSit", complaint: "worse shortness of breath, known COPD", bystander: { label: "wife", room: "living" } },
  // "Sitting in bed propped on pillows": lying on it. A propped-up pose is not one the body has yet.
  symptomaticBradycardia: { room: "bedroom", posture: "bedProp", complaint: "dizzy and weak for two days", bystander: { label: "home health aide", room: "hall" } },
  pleuralEffusionCall: { room: "bedroom", posture: "bedSit", complaint: "short of breath, worse today", bystander: { label: "daughter", room: "hall" } },
  // "Right leg elevated": the leg itself is not posed.
  deepVeinThrombosis: { room: "bedroom", posture: "bedLegUp", complaint: "painful swollen leg", bystander: { label: "daughter", room: "hall" } },
  bowelObstruction: { room: "living", posture: "sofaLie", painAt: "abdomen", complaint: "belly pain and vomiting", bystander: { label: "daughter", room: "living" } },
  firstDegreeAVBlock: { room: "living", posture: "chairSit", complaint: "a fall at home", bystander: { label: "home health aide", room: "living" } },
  covidPneumonia: { room: "living", posture: "chairSit", complaint: "low oxygen reading at home", bystander: { label: "son", room: "living" } },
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
    // Medical or trauma. Read by the scene before it lets anyone roll a patient: ILCOR scoped the
    // recovery position to a "non-traumatic etiology", and one person pulling on a hip and a
    // shoulder does not keep a spine in line.
    cat: S.cat,
    Subj: cap(pr.subj), Obj: cap(pr.obj), Poss: cap(pr.poss),
    age: S.patient?.age ?? null,
    name: S.patientName ?? drawNameByGender(sex).name,
    dispatch: S.dispatch,
  };
}
