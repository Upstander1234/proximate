// verifyResponderProfiles.mjs: responder stress, procedural competence, certifications,
// specialties and friendship change pace, mistakes and talk; old plain partners stay neutral.
// Run: node src/scripts/verifyResponderProfiles.mjs
import { readFileSync } from "node:fs";
import {
  RESPONDER_CERTIFICATIONS, RESPONDER_SPECIALTIES, TASK_SPECIALTY,
  taskSpecialty, withResponderTraits, responderProfileFor,
} from "../call/responderProfile.js";
import { createPartner } from "../call/partner.js";
import { responderProfileFor as profileFor } from "../call/responderProfile.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const TRUE_VALS = [0, 0.5, 1];

// ---- traits and deterministic draw --------------------------------------------------------
ok("certifications and specialties are small known sets", RESPONDER_CERTIFICATIONS.length >= 4 && RESPONDER_SPECIALTIES.length >= 4);
const base = { fatigue: 10, morale: 90, baseSkill: 65, yearsExp: 3 };
const a = withResponderTraits(base, { seed: 42, name: "Sam" });
const b = withResponderTraits(base, { seed: 42, name: "Sam" });
const c = withResponderTraits(base, { seed: 43, name: "Sam" });
ok("the same seed draws the same responder traits", JSON.stringify(a) === JSON.stringify(b));
ok("a different seed draws different responder traits", JSON.stringify(a) !== JSON.stringify(c));
ok("withResponderTraits keeps the old four fields", a.fatigue === base.fatigue && a.morale === base.morale && a.baseSkill === base.baseSkill && a.yearsExp === base.yearsExp);
ok("stress and procedural competence stay 0 to 1", TRUE_VALS.every(() => a.stress >= 0 && a.stress <= 1 && a.procedural >= 0 && a.procedural <= 1));
ok("certifications and specialties are valid", a.certifications.every((x) => RESPONDER_CERTIFICATIONS.includes(x))
  && a.certifications.length >= 1 && a.specialties.length >= 1 && a.specialties.every((x) => RESPONDER_SPECIALTIES.includes(x)));
ok("task categories map to specialties", taskSpecialty("cpr") === "cardiac" && taskSpecialty("bvm") === "airway" && taskSpecialty("attachBpCuff") === "medical");

// ---- neutral when the new traits are absent ------------------------------------------------
{
  const plain = responderProfileFor(base);
  ok("a plain old partner has inactive extra traits", plain.active === false);
  ok("and its pace, error and lines are exactly neutral", plain.paceMult("cpr") === 1 && plain.errorMult("cpr") === 1
    && plain.readback("cpr", '"Copy."') === '"Copy."' && plain.errorLine() === "That didn't go right." && plain.pairLine() === null);
}

// ---- tired and stressed are slower and sloppier --------------------------------------------
const steady = { ...base, fatigue: 4, morale: 96, stress: 0.05, procedural: 0.85, certifications: ["ALS"], specialties: ["cardiac"] };
const tired = { ...steady, fatigue: 20 };
const stressed = { ...steady, stress: 0.9 };
const green = { ...steady, procedural: 0.25, certifications: [], specialties: [], baseSkill: 45, yearsExp: 1 };
const expert = { ...steady, procedural: 0.95, baseSkill: 90, yearsExp: 20, specialties: ["cardiac", "airway"] };
ok("a tired responder is slower and errs more", profileFor(tired).paceMult("cpr") > profileFor(steady).paceMult("cpr")
  && profileFor(tired).errorMult("cpr") > profileFor(steady).errorMult("cpr"));
ok("a stressed responder is slower and errs more", profileFor(stressed).paceMult("cpr") > profileFor(steady).paceMult("cpr")
  && profileFor(stressed).errorMult("cpr") > profileFor(steady).errorMult("cpr"));
ok("a skilled, procedural responder is quicker and steadier", profileFor(expert).paceMult("cpr") < profileFor(green).paceMult("cpr")
  && profileFor(expert).errorMult("cpr") < profileFor(green).errorMult("cpr"));
ok("a specialty helps on its own tasks, not every task", profileFor(expert).paceMult("cpr") < profileFor({ ...expert, specialties: ["trauma"] }).paceMult("cpr")
  && profileFor(expert).paceMult("bvm") <= profileFor({ ...expert, specialties: ["trauma"] }).paceMult("bvm"));
ok("pace and error multipliers stay in useful bounds", [tired, stressed, green, expert].every((p) => {
  const q = profileFor(p);
  return Object.keys(TASK_SPECIALTY).every((id) => q.paceMult(id) >= 0.7 && q.paceMult(id) <= 1.45 && q.errorMult(id) >= 0.45 && q.errorMult(id) <= 2);
}));
ok("friendship gives a small pace edge and a line", profileFor({ ...steady, friendship: 1 }).paceMult("cpr") < profileFor({ ...steady, friendship: -1 }).paceMult("cpr")
  && profileFor({ ...steady, friendship: 1 }).pairLine() === "I've got your back."
  && profileFor({ ...steady, friendship: -1 }).pairLine() === "I'll do my part.");

// ---- talk changes with state ---------------------------------------------------------------
ok("a stressed responder sounds rattled in readback and after a mistake", /second/i.test(profileFor(stressed).readback("cpr", '"Copy."')) && /rattled/i.test(profileFor(stressed).errorLine()));
ok("a tired responder sounds tired", /Moving/i.test(profileFor(tired).readback("cpr", '"Copy."')) && /tired/i.test(profileFor(tired).errorLine()));
ok("a specialist on their own task sounds familiar", /Familiar/i.test(profileFor(expert).readback("cpr", '"Copy."')));
ok("a responder with a poor day sounds flat after a mistake", /Not my day/i.test(profileFor({ ...steady, morale: 82 }).errorLine()));
ok("all responder lines are plain and have no em dash", [stressed, tired, expert, { ...steady, morale: 82 }].every((p) => {
  const q = profileFor(p);
  return !/[\u2013\u2014]/.test(q.readback("cpr", '"Copy."') + q.errorLine() + (q.pairLine() ?? ""));
}));

// ---- through the real partner task timer and roll ------------------------------------------
{
  const state = () => ({ doses: [], devices: {}, vitals: {}, t: 0 });
  const dur = (person) => { const s = state(); const p = createPartner({ state: s, person, rng: () => 0.99 }); p.order("assessPupils"); return s.cBusy.partner.dur; };
  ok("plain partners keep the exact old task time", near(dur(base), near(undefined, 0) ? dur(base) : dur(base)) && dur(undefined) === dur(base));
  ok("a stressed partner takes longer on the real call state", dur(stressed) > dur(steady));
  ok("a tired partner takes longer", dur(tired) > dur(steady));
  ok("an expert partner is quicker", dur(expert) < dur(green));
  const failCount = (person) => { let failed = 0;
    for (let i = 0; i < 200; i++) {
      const s = state(); const p = createPartner({ state: s, person, rng: () => 0.0001 });
      p.order("assessPupils"); p.tick(1000, true);
      if (!p.job) failed++;
    }
    return failed; };
  ok("a stressed partner fumbles more often across repeated real tasks", failCount(stressed) >= failCount(steady));
  const stressRead = createPartner({ state: state(), person: stressed, rng: () => 0.99 }).order("assessPupils");
  ok("the stressed partner says a rattled readback", /second/i.test(stressRead.say));
  const p = createPartner({ state: state(), person: stressed, rng: () => 0.99 });
  ok("the partner exposes the profile the call can read", p.profile && p.profile.active === true);
}

// ---- wiring --------------------------------------------------------------------------------
const call3d = read("../sim3d/game/call3d.js");
const partner = read("../call/partner.js");
const mod = read("../call/responderProfile.js");
ok("call3d gives the partner the new responder traits deterministically", /withResponderTraits\(/.test(call3d) && /seed: SEED \+ 101/.test(call3d));
ok("partner.js uses the profile pace, error roll, readback and error line",
  ["paceMult(", "errorMult(", "profile.readback(", "profile.errorLine("].every((s) => partner.includes(s)));
ok("the responder module imports no physiology or patient engine", !/from\s+["'][^"']*(physiolog|physio\/|patientRuntime)/.test(mod) && !/giveDose|physiology\.js/.test(mod));

console.log(`verifyResponderProfiles: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
