// scenario3d.js: a call, loaded as data. Everything clinical comes from the scenario itself
// (dispatch, patient, condition, probes, events, resolve). STAGING adds only what a 2D scenario
// never needed to say in numbers: which room, how the patient is lying or sitting, and who else
// is there. A scenario is playable in 3D when it has a row here.
import { SCEN } from "../../data/scenarios.js";
import { pron } from "../../pronouns.js";
import { scenarioSex } from "../../physio/patient.js";
import { drawNameByGender } from "../../names.js";
import { PLACE_STAGING } from "../world/places/registry.js";
import { customParams, scenarioFor } from "./customCase.js";
import { varyCall, applyVariant, caseFromUrl } from "../../scenarios/variation.js";
import { pickApartmentPresent } from "./apartmentCall.js";
import { buildCallRecipe, applyCallRecipe } from "./callVariety.js";

/**
 * room: a room anchor of the residence plan. posture: supine (on the floor), floorSit (on the
 * floor against the sofa), bed (lying on it), bedProp (propped up on it), bedSit (on its edge),
 * sofaSit and sofaLie (on the living-room sofa), chairSit (in the living-room armchair).
 * bystander: who else is there and where. painAt: where the scenario says it hurts (pose.js).
 * Each row restates the scenario's own `impression` text, nothing more.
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
 *
 * caller leave (W310): some rows stage a short errand that takes the caller away from the patient.
 * dogLoose (or dependent: "pet"), doorLocked and blockedWay come from the call's own state;
 * callerAwayS is how long they are out of the room. callerLeave.js turns those flags into the plan.
 */
export const STAGING = {
  // The friend holds the SAMPLE paragraph back: the scenario's own words there are "He uses. He's
  // got no allergies I know of..." — one breath that starts with an admission that somebody present
  // was using with him. A man who has just called 911 on his friend and thinks the police are
  // coming does not open with that, and it is the single most useful thing he knows.
  // He is frightened of both things at once, which is why "we've got him" on its own does not buy
  // the history: it answers the wrong fear.
  // In the walk-up he is found on the front hall floor, not in the flat upstairs: the first call has no
  // stairs to get him down. The words of the scenario still say bathroom; 3D says where by showing it.
  // dependent: optional soft objective (W033). The friend in the hall is the one to ask to look
  // after the patient's pet before the crew leaves with the patient.
  od: { room: "hall", posture: "supine", collateral: true, complaint: "found unresponsive with slow breathing", bystander: { label: "friend", room: "hall" }, withhold: ["sample"], fears: ["dying", "legal"], dependent: "pet", dogLoose: true, callerAwayS: 18 },
  // Untreated she arrests about four minutes from the start the scenario describes, which is the
  // state the crew walks in on. So her clock waits for them.
  respArrest: { startsAtArrival: true, room: "bedroom", posture: "bed", collateral: true, complaint: "found unresponsive, barely breathing", bystander: { label: "family member", room: "hall" }, doorLocked: true, callerAwayS: 16 },
  panicAttackHyperventilation: { room: "bedroom", posture: "bedSit", complaint: "breathing fast after an upsetting phone call", bystander: { label: "roommate", room: "hall" }, blockedWay: true, callerAwayS: 14 },
  benignFaint: { room: "living", posture: "floorSit", complaint: "passed out and came round", bystander: { label: "roommate", room: "living" } },

  // PATROL (campus volunteers on foot, the 2D Chapter 1 pool) adds these two. The frequent-flyer
  // calls it also draws are outdoors (a court, a wall, the quad), which the call house cannot stage.
  chronicBackPain: { room: "living", posture: "sofaSit", complaint: "back pain, worse today", bystander: { label: "wife", room: "living" } },
  // "Curled on his side on the bed": lying on it, with his hands where it hurts. Side-lying is not a
  // pose the body has yet.
  testicularTorsion: { room: "bedroom", posture: "bedLeft", painAt: "abdomen", complaint: "sudden severe groin pain", bystander: { label: "mother", room: "hall" } },
  rectalForeignBody: { room: "bathroom", posture: "chairSit", painAt: "abdomen", complaint: "abdominal pain, will not say why", bystander: { label: "roommate", room: "hall" } },

  // Calls that happen somewhere other than this flat: each place brings its own rows.
  ...PLACE_STAGING,

  // Transfer (IFT) calls: the 2D IFT job's pool. Each one is written as a home pickup; the nursing
  // home one is with the care home (world/places/careHome.js).
  hyperkalemiaMissedDialysis: { room: "living", posture: "chairSit", complaint: "generalized weakness, missed dialysis", bystander: { label: "son", room: "living" } },
  hypothyroidSluggish: { room: "living", posture: "chairSit", complaint: "tired and cold all the time", bystander: { label: "daughter", room: "living" } },
  copdExacerbationCall: { room: "living", posture: "chairSit", complaint: "worse shortness of breath", bystander: { label: "wife", room: "living" } },
  // "Sitting in bed propped on pillows": lying on it. A propped-up pose is not one the body has yet.
  symptomaticBradycardia: { room: "bedroom", posture: "bedProp", complaint: "dizzy and weak for two days", bystander: { label: "home health aide", room: "hall" } },
  pleuralEffusionCall: { room: "bedroom", posture: "bedSit", complaint: "short of breath, worse today", bystander: { label: "daughter", room: "hall" } },
  // "Right leg elevated": the leg itself is not posed.
  deepVeinThrombosis: { room: "living", posture: "sofaSit", legUp: true, complaint: "painful swollen leg", bystander: { label: "daughter", room: "hall" } },
  bowelObstruction: { room: "living", posture: "sofaLie", painAt: "abdomen", complaint: "belly pain and vomiting", bystander: { label: "daughter", room: "living" } },
  firstDegreeAVBlock: { room: "living", posture: "chairSit", complaint: "a fall at home", bystander: { label: "home health aide", room: "living" } },
  covidPneumonia: { room: "living", posture: "chairSit", complaint: "low oxygen reading at home", bystander: { label: "son", room: "living" } },
};

/** A row with `shift: false` is staged where it happens but not drawn by shifts. */
export const PLAYABLE = Object.keys(STAGING).filter((k) => STAGING[k].shift !== false);
/** Every written case. Medical Education Mode runs any of them; one with no STAGING row is staged
 *  from its own `impression` text (generalStaging). PLAYABLE stays the hand-staged set that shifts,
 *  story pages and the checks draw from. */
export const CASES = Object.keys(SCEN).filter((k) => k !== "baseline");

/**
 * A staging for a case nobody has staged by hand, read off the scenario's own `impression`: how the
 * patient is lying or sitting, and in which room of the flat. Outdoor cases are staged in the flat
 * too, until there are places for them.
 */
export function generalStaging(S) {
  const t = String(S.impression ?? "").toLowerCase();
  const room = /bathroom|tub/.test(t) ? "bathroom" : /kitchen (floor|table)/.test(t) ? "kitchen" : "living";
  // "flat" alone is not lying: a sitter presses a hand flat to their chest.
  const lying = /\b(lying|curled|supine|crumpled|writhing|limp|face-down|logrolled)\b|\bflat on (the|a) |^on the couch|^down\b|on the (\w+ ){0,2}floor|on (her|his) back\b|^unresponsive\b|convulsive activity|\bman is down\b/.test(t)
    && !/^sitting|^slumped against|^curled forward/.test(t);
  let posture;
  if (/\bin bed\b|in the hospital bed|on (the|her|his) bed\b|exam table|stretcher/.test(t)) posture = /propped|sitting up/.test(t) ? "bedProp" : "bed";
  else if (/edge of (the |her |his )?bed/.test(t)) posture = "bedSit";
  else if (/couch|sofa/.test(t)) posture = lying ? "sofaLie" : "sofaSit";
  else if (lying) posture = "supine";
  else if (/floor|against|curb|court\b|steps|landing|ground/.test(t)) posture = "floorSit";
  else posture = "chairSit";
  const at = posture.startsWith("bed") ? "bedroom" : ["sofaSit", "sofaLie", "chairSit"].includes(posture) ? "living" : room;
  const first = String(S.dispatch?.[0] ?? "").replace(/^(male|female)[^.]*\.\s*/i, "").replace(/\.\s*$/, "");
  // A kitchen chair or a stool is not the armchair a recliner or "a chair" means.
  const hard = posture === "chairSit" && /kitchen (chair|table)|stool\b|wheelchair/.test(t);
  return { room: at, posture, ...(hard ? { seat: "diningChair" } : {}), complaint: first ? first[0].toLowerCase() + first.slice(1) : "a medical complaint",
    bystander: { label: "bystander", room: "hall" } };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** A built case has no written impression: it is down if its own dispatch line says so, else sitting. */
function customStaging(S) {
  const what = S.dispatch[0].replace(/^\d+[MF]?\.\s*/, "");
  const down = /unresponsive|collapse|found down|seiz|shaking|paraly/i.test(what);
  return generalStaging({ impression: down ? "Unresponsive, lying on the floor." : "Sitting in a chair.", dispatch: [what] });
}

/**
 * `opts.code` is a case code (scenarios/variation.js) that pins one variation of the case; a
 * `?case=` code in the page address counts as one. With neither `code` nor `opts.seed` the
 * variation is drawn fresh, so the same case can stage the bystander in another room, hold back
 * other history, or send dispatch's update at another time. `opts.fixed` keeps the case exactly
 * as written: no variation and no dynamic events. Nothing clinical is varied.
 */
export function loadScenario(key = "od", opts = {}) {
  const custom = customParams(key);
  const base = scenarioFor(key);
  if (!base) throw new Error(`no such scenario: ${key}`);
  const written = STAGING[key] ?? (custom ? customStaging(base) : generalStaging(base));
  let variant = opts.fixed ? null
    : varyCall(key, { code: opts.code ?? caseFromUrl(globalThis.location?.search), seed: opts.seed });
  // The first apartment call varies who is in the flat too. Old direct loads stay the written
  // friend unless the caller asks for the variation, supplies a seed or uses a case code.
  if (variant && key === "od" && (opts.varyApartment || opts.seed != null || opts.code != null || !!caseFromUrl(globalThis.location?.search))) {
    variant = { ...variant, staging: { ...variant.staging, present: pickApartmentPresent(variant.seed).id } };
  }
  const { S, staging } = variant ? applyVariant(written, base, variant) : { S: base, staging: written };
  // The dispatch-time recipe: place type, patient(s), bystander knowledge and actions, time,
  // weather and story shape, all seeded. It changes no clinical data and only adds scene facts.
  const recipeSeed = variant?.seed ?? (Number.isFinite(opts.seed) ? Math.abs(Math.trunc(opts.seed)) % 32768 : 0);
  const recipe = buildCallRecipe(key, recipeSeed);
  const staged = applyCallRecipe(staging, recipe);
  const pr = pron(S);
  const sex = scenarioSex(S, S.patient);
  return {
    key, S, staging: staged, pr, sex, custom, variety: recipe,
    // Which variation of the case this is (scenarios/variation.js): id, label, seed and code.
    variant: variant ? { id: variant.id, label: variant.label, seed: variant.seed, code: variant.code } : null,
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
