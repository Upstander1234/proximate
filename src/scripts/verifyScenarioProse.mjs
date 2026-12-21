// verifyScenarioProse.mjs — PLAYER-FACING PROSE MUST MATCH THE PHYSIOLOGY
//
// WHY THIS EXISTS. A scenario's dispatch/impression text and its physiology are
// written at different times by different hands, and nothing tied them together.
// OD-003 shipped with the title "Unresponsive, shallow breathing, cyanotic", a
// dispatch update of "Caller says he is turning blue", and an impression of
// "Gray-blue at the mouth" -- while the engine held the patient at a monitor
// SpO2 of 92-93% for the entire call. A candidate who trusted the prose over
// the monitor was being taught to see cyanosis that was not there, which is the
// exact inversion of the skill this simulator exists to build.
//
// The underlying physiology was never wrong. Visible cyanosis needs roughly
// 5 g/dL of deoxyhemoglobin, which in this engine's own measured terms means a
// monitor reading in the 80s, not 92. So the prose was the defect, and this
// suite pins the invariant rather than the one scenario: any scenario whose
// player-facing text claims VISIBLE hypoxia must actually desaturate far enough
// for that to be seen.
//
// Deliberately checks the MONITOR value (vitals().spo2), not pat.sao2, for two
// reasons. It is what the player and the prose are both describing, and it is
// the only one that accounts for dyshemoglobinemia: methemoglobinemia is
// genuinely cyanotic at a near-normal arterial saturation (measured below:
// sao2 97.4 but monitor 89, because metHb drags the displayed reading toward
// 85%), so a sao2-based gate would wrongly flag the one condition whose whole
// teaching point is that pairing. Lesson followed: calibrate the threshold
// against measured engine ranges, not literature units.
//
// Run:  node src/scripts/verifyScenarioProse.mjs
import { SCEN } from "../data/scenarios.js";
import { physio, activePatient } from "../physiology.js";

// Visible-hypoxia vocabulary. "dusky"/"mottled" are included because they are
// used in this project's prose as cyanosis synonyms, not as pallor.
const CYANOSIS = /cyanotic|cyanosis|cyanosed|turning blue|blue around|blue at the|gray-blue|grey-blue|dusky/i;
// A negated mention is a real and valuable teaching device, not a defect:
// cyanidePoisoning's impression says "no cyanosis at all" precisely because
// cyanide leaves the blood oxygenated while the tissue cannot use it. Those
// must stay silent.
const NEGATED = /\b(?:no|not|non|without|never|absent|lacks?|lacking)\s+(?:\w+\s+){0,2}$/i;

// MEASURED GATE. Monitor SpO2 nadir across an untreated 15-minute call, by
// scenario, as of this suite's calibration:
//   respArrest 3, choking40 3, drowning 14, cardiogenicShock 68,
//   statusEpilepticus 80, activeSeizureGTC 88, methemoglobinemia 89
//   ... and the defect that prompted this suite: OD-003 at 92.
// 90 is the only line that separates every justified claim from the one false
// claim. The nearest passing case (activeSeizureGTC, 88, "cyanotic lips" --
// perioral cyanosis is the first place it shows) sits 2 points inside the gate,
// so this threshold is tight on purpose; if a future scenario lands at 89-91
// the right response is to read its prose, not to loosen the number.
const VISIBLE_SPO2 = 90;
const DURATION = 900, STEP = 2;

const PROSE_FIELDS = ["title", "impression", "hazard", "bystanders"];
const PROSE_LISTS = ["dispatch", "update"];

// Collect every cyanosis claim in a scenario, skipping negated mentions.
function cyanosisClaims(s) {
  const hits = [];
  const scan = (where, text) => {
    if (typeof text !== "string") return;
    const m = CYANOSIS.exec(text);
    if (!m) return;
    if (NEGATED.test(text.slice(0, m.index))) return;
    hits.push({ where, phrase: m[0] });
  };
  for (const f of PROSE_FIELDS) scan(f, s[f]);
  for (const f of PROSE_LISTS) if (Array.isArray(s[f])) s[f].forEach((l, i) => scan(`${f}[${i}]`, l));
  return hits;
}

function monitorSpo2Nadir(scen) {
  const s = { scen, t: 0, doses: [], given: {}, activePatientId: null };
  let nadir = Infinity;
  for (let T = STEP; T <= DURATION; T += STEP) {
    s.t = T;
    physio(s);
    const p = activePatient(s);
    if (!p) break;
    const v = p.vitals?.();
    if (v && Number.isFinite(v.spo2)) nadir = Math.min(nadir, v.spo2);
  }
  return nadir;
}

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, label, detail) => {
  cond ? pass++ : fail++;
  if (!cond) failures.push(`${label} -- ${detail}`);
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${label.padEnd(62)} ${detail}`);
};

console.log("\n[VISIBLE-HYPOXIA PROSE vs MEASURED MONITOR SpO2]");

// --- Side 1: the claim must be earned. ---
const claimants = [];
for (const [key, s] of Object.entries(SCEN)) {
  const hits = cyanosisClaims(s);
  if (hits.length) claimants.push({ key, hits });
}
ok(claimants.length > 0, "suite finds scenarios that claim visible hypoxia",
  `${claimants.length} scenarios claim it`);

for (const { key, hits } of claimants) {
  const nadir = monitorSpo2Nadir(key);
  const phrases = hits.map(h => `${h.where}:"${h.phrase}"`).join(", ");
  ok(nadir <= VISIBLE_SPO2, `${key}: claims visible hypoxia, so must reach SpO2 <= ${VISIBLE_SPO2}`,
    `monitor nadir ${nadir === Infinity ? "n/a" : nadir}%, claims ${phrases}`);
}

// --- Side 2: silent when it should be. ---
// The detector itself must work, or side 1 passes vacuously forever. These are
// literal control strings, not scenario data, so they stay true even if the
// scenarios they were drawn from are later rewritten.
console.log("\n[DETECTOR IS TWO-SIDED]");
const fires = (t) => cyanosisClaims({ title: t }).length > 0;

ok(fires("Male, 20s. Unresponsive, shallow breathing, cyanotic."),
  "detector fires on OD-003's original title", "the text this suite was written for");
ok(fires("Caller says he is turning blue."),
  "detector fires on OD-003's original dispatch update", "colloquial phrasing counts");
ok(fires("Gray-blue at the mouth. Chest barely moving."),
  "detector fires on OD-003's original impression", "hyphenated compound counts");
ok(!fires("Skin is warm and dry, no cyanosis at all. The monitor reads 98 percent."),
  "detector stays silent on a negated mention", "cyanide's absent-cyanosis teaching point");
ok(!fires("Breathing slow and shallow, pupils down to pinpoints. A needle on the tile."),
  "detector stays silent on OD-003's corrected impression", "the fix itself must not trip it");
ok(!fires("Slumped in his recliner, pale and sweating, answering slowly."),
  "detector stays silent on pallor without cyanosis", "pale != cyanotic");

// A scenario that does NOT claim cyanosis is never required to desaturate --
// otherwise the suite would quietly demand that every patient be hypoxic.
const quiet = Object.keys(SCEN).filter(k => !cyanosisClaims(SCEN[k]).length);
ok(quiet.length > claimants.length,
  "most scenarios make no visible-hypoxia claim and are left unchecked",
  `${quiet.length} unchecked vs ${claimants.length} checked`);

console.log(`\n${"=".repeat(78)}\n${pass} passed / ${fail} failed`);
if (failures.length) {
  console.log("\nFAILURES:");
  for (const f of failures) console.log(`  - ${f}`);
}
process.exit(fail ? 1 : 0);
