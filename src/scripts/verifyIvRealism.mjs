// verifyIvRealism.mjs: checks for access.js's IV realism helpers.
// Run: node src/scripts/verifyIvRealism.mjs
import { ivPhenotype, ivOversizeBlows, ivLeaksDistal, recordIvMark, IV_PHENOTYPE_EFFECT } from "../access.js";
import { Patient } from "../physio/patient.js";

let pass = 0, fail = 0;
const check = (label, ok, info = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${label.padEnd(62)} ${info}`); };

console.log("[ANTECUBITAL LAYOUT]");
{
  const counts = { n: 0, m: 0, separate: 0, dominant: 0 };
  let stable = true;
  for (let i = 0; i < 400; i++) {
    const p = new Patient({ age: 18 + (i % 70), weight: 50 + (i * 7) % 60, height: 150 + (i * 3) % 40, sex: i % 2 ? "female" : "male" });
    const a = ivPhenotype(p), b = ivPhenotype(p);
    if (a !== b) stable = false;
    counts[a]++;
  }
  check("same patient always has the same layout", stable);
  check("all four patterns occur across patients", Object.values(counts).every(c => c > 10), JSON.stringify(counts));
  check("the textbook pattern is the commonest", counts.n > counts.m && counts.n > counts.separate && counts.n > counts.dominant);
  check("'separate' narrows the target most", IV_PHENOTYPE_EFFECT.separate.widthMult < IV_PHENOTYPE_EFFECT.m.widthMult);
  check("each non-standard layout explains itself on inspection", ["m", "separate", "dominant"].every(k => IV_PHENOTYPE_EFFECT[k].note.length > 10));
}

console.log("[CATHETER SIZE VS VEIN]");
{
  check("a catheter at or under the vein limit never blows", !ivOversizeBlows(18, 18, 0) && !ivOversizeBlows(18, 20, 0));
  check("one size over tolerates a decent stick", !ivOversizeBlows(18, 16, 0.7));
  check("one size over blows on a sloppy stick", ivOversizeBlows(18, 16, 0.2));
  check("three sizes over needs a near perfect stick", ivOversizeBlows(20, 14, 0.7) && !ivOversizeBlows(20, 14, 0.95));
  check("more oversize is never more forgiving", ivOversizeBlows(20, 14, 0.8) >= ivOversizeBlows(20, 18, 0.8));
}

console.log("[LEAK BELOW AN EARLIER PUNCTURE]");
{
  const p = new Patient({ age: 40 });
  check("no earlier puncture means no leak", !ivLeaksDistal(p, "armR", 0.12));
  recordIvMark(p, "armR", 0.5);
  check("a line distal to the hole leaks", ivLeaksDistal(p, "armR", 0.12));
  check("a line proximal to the hole is fine", !ivLeaksDistal(p, "armR", 0.86));
  check("the same height is not counted as distal", !ivLeaksDistal(p, "armR", 0.5));
  check("the other limb is unaffected", !ivLeaksDistal(p, "armL", 0.12));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
