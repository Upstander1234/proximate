// verifyZth2Targets.mjs: CREW ORDER TARGETS (tourniquet limb, IV site and gauge)
//
// WHY THIS EXISTS. On the roof-fall trauma call the crew put a tourniquet
// "high and tight on the left arm" while the arterial bleed was in the right
// thigh, and the thigh kept bleeding until the patient arrested. Crew orders
// took the first free limb in list order, every crew IV was an 18 in the first
// limb without a line (even one under a tourniquet), and neither the crew's
// nor the player's tourniquet dose carried a location, so the engine treated
// a tourniquet on ANY limb as stopping EVERY bleed.
//
// What is checked:
//  1. src/orderTargets.js, two-sided: the tourniquet default comes only from
//     an exposed, actively bleeding limb; IV defaults skip tourniquet limbs
//     and existing lines; validateTarget refuses and accepts correctly.
//  2. Engine: a located tourniquet on the bleeding right leg lowers
//     activeBleedRate against an untreated control; the same on the left arm
//     does not. Real scenario ("fall", condition polytraumaFall), real ticking.
//  3. App.jsx wiring (source check): no first-free-limb picks, no hardcoded
//     "Eighteen in the", and both tourniquet dose paths carry a location.
//
// Run:  node src/scripts/verifyZth2Targets.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  LIMBS, IV_GAUGES, DEFAULT_IV_GAUGE, NO_TQ_LIMB_LINE, observedLimbWounds, tqTargets, defaultTqLimb,
  ivTargets, defaultIvSite, validateTarget,
} from "../orderTargets.js";
import { woundDef } from "../physio/wounds.js";
import { CONDITIONS } from "../physio/conditions.js";
import { SCEN } from "../data/scenarios.js";
import { physio, activePatient, giveDose } from "../physiology.js";

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, label, detail = "") => {
  if (cond) pass++; else { fail++; failures.push(`${label}${detail ? ` -- ${detail}` : ""}`); }
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${label.padEnd(78)} ${detail}`);
};

console.log("\n1. orderTargets helpers");
ok(JSON.stringify(LIMBS) === JSON.stringify(["armL", "armR", "legL", "legR"]), "LIMBS order is armL, armR, legL, legR");
ok(DEFAULT_IV_GAUGE === 18 && IV_GAUGES.includes(18) && IV_GAUGES.includes(14) && IV_GAUGES.includes(24), "gauges match the player's minigame set, default 18", IV_GAUGES.join(","));

const fallWounds = CONDITIONS.polytraumaFall.wounds;
ok(fallWounds?.legR?.type === "deformity" && fallWounds.legR.severity === "open", "fixture: polytraumaFall has an open right femur wound");

// A thigh under the trousers is not observable.
const hidden = observedLimbWounds(fallWounds, {}, woundDef);
ok(Object.keys(hidden).length === 0, "unexposed limbs: nothing observed");
ok(defaultTqLimb({ observed: hidden, done: {}, pending: [] }) === null, "unexposed bleeding thigh: tq default is null");
ok(validateTarget("tq", null, { done: {} }) === NO_TQ_LIMB_LINE, "no tq limb: crew asks which limb");

const shown = observedLimbWounds(fallWounds, { legR: 1 }, woundDef);
ok(shown.legR && shown.legR.bleed > 0, "exposed open femur is observed as bleeding", JSON.stringify(shown.legR));
ok(defaultTqLimb({ observed: shown, done: {}, pending: [] }) === "legR", "exposed bleeding thigh: tq default is legR");
// Torso/head wounds are never a tourniquet target even if exposed.
ok(!("torso" in observedLimbWounds(fallWounds, { torso: 1, head: 1 }, woundDef)), "non-limb wounds are not observed limb wounds");

// Closed (bleed 0) injury: observed, but not a tourniquet default.
const closed = observedLimbWounds({ legL: { type: "deformity", severity: "closed" } }, { legL: 1 }, woundDef);
ok(closed.legL && closed.legL.bleed === 0, "exposed closed deformity is observed with bleed 0");
ok(defaultTqLimb({ observed: closed, done: {}, pending: [] }) === null, "exposed closed injury is not a tq default");

// Largest bleed wins; existing tq and pending limbs excluded.
const two = observedLimbWounds({ armL: { type: "laceration", severity: "minor" }, legR: { type: "laceration", severity: "major" } },
  { armL: 1, legR: 1 }, woundDef);
ok(defaultTqLimb({ observed: two, done: {}, pending: [] }) === "legR", "two bleeding limbs: the heavier bleed is the default");
ok(defaultTqLimb({ observed: two, done: { "tq@legR": { at: 1 } }, pending: [] }) === "armL", "limb with a tq already on is excluded");
ok(defaultTqLimb({ observed: two, done: {}, pending: ["legR"] }) === "armL", "limb with a tq pending by other crew is excluded");
ok(defaultTqLimb({ observed: shown, done: { "tq@legR": { at: 1 } }, pending: [] }) === null, "only bleeding limb already has a tq: null, no fallback limb");
ok(!tqTargets({ done: { "tq@armL": { at: 1 } }, pending: ["legL"] }).includes("armL")
  && !tqTargets({ done: { "tq@armL": { at: 1 } }, pending: ["legL"] }).includes("legL")
  && tqTargets({ done: { "tq@armL": { at: 1 } }, pending: ["legL"] }).length === 2, "tqTargets drops tq and pending limbs only");

// IV defaults.
ok(defaultIvSite({ observed: {}, ivSites: [], done: {}, pending: [] }) === "armR", "IV default on an intact patient is the right arm");
ok(defaultIvSite({ observed: {}, ivSites: [], done: { "tq@armR": { at: 1 } }, pending: [] }) === "armL", "IV default skips a tq limb");
ok(defaultIvSite({ observed: {}, ivSites: ["armR"], done: {}, pending: [] }) === "armL", "IV default skips a limb that already has a line");
ok(defaultIvSite({ observed: {}, ivSites: [], done: {}, pending: ["armR"] }) === "armL", "IV default skips a limb another crew is working");
ok(defaultIvSite({ observed: { armR: { type: "laceration", severity: "major", bleed: 0.15 } }, ivSites: [], done: {}, pending: [] }) === "armL",
  "IV default prefers an unwounded limb");
ok(defaultIvSite({ observed: { armR: { bleed: 0.1 }, armL: { bleed: 0 }, legR: { bleed: 0 }, legL: { bleed: 0 } }, ivSites: [], done: {}, pending: [] }) === "armR",
  "every limb wounded: first candidate, not null");
ok(defaultIvSite({ observed: {}, ivSites: ["armR", "armL"], done: { "tq@legR": { at: 1 } }, pending: ["legL"] }) === null, "IV default is null when no limb is left");
ok(ivTargets({ ivSites: ["armR"], done: { "tq@legR": { at: 1 } }, pending: [] }).join(",") === "armL,legL", "ivTargets drops lines and tq limbs only");

// validateTarget, two-sided.
const tqLegR = { done: { "tq@legR": { at: 1 } }, ivSites: [], pending: [] };
ok(typeof validateTarget("iv", "legR", tqLegR) === "string", "validateTarget refuses an IV on a tq limb", validateTarget("iv", "legR", tqLegR));
ok(validateTarget("iv", "armL", tqLegR) === null, "validateTarget accepts an IV on a free limb");
ok(typeof validateTarget("iv", "armR", { done: {}, ivSites: ["armR"], pending: [] }) === "string", "validateTarget refuses a second line in the same limb");
ok(typeof validateTarget("tq", "legR", tqLegR) === "string", "validateTarget refuses a second tq on the same limb");
ok(validateTarget("tq", "armL", tqLegR) === null, "validateTarget accepts a tq on a free limb");
ok(typeof validateTarget("tq", "armL", { done: {}, pending: ["armL"] }) === "string", "validateTarget refuses a limb another crew is on");
for (const id of ["tq", "iv"]) for (const l of LIMBS) {
  const r = validateTarget(id, l, tqLegR);
  if (r) ok(!/—/.test(r), `refusal has no em dash (${id}@${l})`);
}
ok(!/—/.test(NO_TQ_LIMB_LINE), "which-limb line has no em dash");

console.log("\n2. Engine: a located tourniquet stops only its own limb's bleed");
ok(SCEN.fall?.condition === "polytraumaFall", "fixture: scenario 'fall' uses polytraumaFall");
function pinTraitsNeutral(p) {
  p.baroreflexGain = 1; p.metabolicRate = 1; p.painSensitivity = 1; p.vascularReactivity = 1;
  p.renalReserve = 1; p.pulmonaryReserve = 1; p.fluidKinetics = 1; p.hemorrhageVagalSusceptibility = 0;
}
const STEP = 1, SETTLE = 10, RUN = 40;
function runArm(location) {
  const s = { scen: "fall", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = STEP; T <= SETTLE; T += STEP) { s.t = T; physio(s); if (T === STEP) pinTraitsNeutral(activePatient(s)); }
  const before = activePatient(s).activeBleedRate;
  if (location !== undefined) giveDose(s, { id: "tq", at: s.t, ...(location ? { location } : {}) });
  for (let T = SETTLE + STEP; T <= RUN; T += STEP) { s.t = T; physio(s); }
  return { before, after: activePatient(s).activeBleedRate };
}
const ctl = runArm(undefined), legR = runArm("legR"), armL = runArm("armL");
const legBleed = woundDef(fallWounds.legR).bleed;
ok(ctl.after > 0, "control is bleeding", `activeBleedRate ${ctl.after.toFixed(4)}`);
ok(legR.after < ctl.after - 0.5 * legBleed, "tq location legR lowers activeBleedRate vs control",
  `legR ${legR.after.toFixed(4)} vs control ${ctl.after.toFixed(4)} (wound bleed ${legBleed})`);
ok(legR.after > 0, "tq on legR leaves the torso and background bleed running", `${legR.after.toFixed(4)}`);
ok(Math.abs(armL.after - ctl.after) < 0.1 * legBleed, "tq location armL (no wound) does not lower activeBleedRate",
  `armL ${armL.after.toFixed(4)} vs control ${ctl.after.toFixed(4)}`);

console.log("\n3. App.jsx wiring (source check)");
const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../App.jsx"), "utf8");
ok(!app.includes("LIMBS.find(l=>!(m.ivSites||[]).includes(l))"), "crew IV no longer takes the first limb without a line");
ok(!app.includes("LIMBS.find(l=>!m.done?.[`tq@${l}`])"), "crew tq no longer takes the first limb without a tourniquet");
ok(!/LIMBS\.find\(/.test(app), "no LIMBS.find first-free pick anywhere in App.jsx");
ok(!app.includes("Eighteen in the") && !app.includes("Eighteen's in"), "no hardcoded Eighteen in crew or player IV lines");
ok(app.includes('giveDose(m,{id:"tq",at:m.t,location:limb})'), "crew tq dose carries the limb as location");
ok(/giveDose\(s,\{id:p\.id,at:s\.t,\.\.\.\(p\.id==="tq"&&LIMBS\.includes\(p\.region\)\?\{location:p\.region\}:\{\}\)/.test(app), "player tq dose (procActs, incl. bleeding-control finalProc) carries p.region as location");
ok(!/giveDose\([a-z]+,\{id:"tq",at:[a-z.]+\}\)/.test(app), "no location-less tq giveDose left");
ok(app.includes("m.ivGauge={...(m.ivGauge||{}),[site]:gauge}") && /m\.accessTypes=\{\.\.\.\(m\.accessTypes\|\|\{\}\),\[site\]/.test(app), "crew IV records gauge and access type for the site");
ok(app.includes("const order=(c,t,target)=>setG(") && app.includes("const crewFn=(c,t,target)=>(m,v)=>{"), "order and crewFn take a target");
ok(/d\.id==="tq"&&d\.location===l/.test(app), "tq removal takes the dose on that limb");
ok(app.includes("tqNoLimbSaid:0"), "which-limb spam guard is in blank()");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log("\nFailures:"); failures.forEach((f) => console.log("  - " + f)); process.exit(1); }
