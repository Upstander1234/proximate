// verifyNegativeFindings.mjs: pure rule for recording checks that came back clear, apart from
// positive findings, and the lines shown in the review after the call.
import { negativeFinding, isClearResult, negativeLines } from "../sim3d/call/negativeFindings.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };

// Routine results from the existing assessment steps are clear checks.
for (const [say, kind] of [
  ["Warm, dry.", "obs"],
  ["No cyanosis.", "obs"],
  ["Equal, reactive.", undefined],
  ["Patent.", "obs"],
  ["Clear and equal.", "obs"],
  ["Soft. Non-tender.", undefined],
  ["Present. 84.", undefined],
  ["Breathing. No unusual odor.", undefined],
  ["Reflexes 2+, symmetric. No clonus.", undefined],
  ["No distension.", undefined],
  ["Face symmetric, no droop. Speech clear.", undefined],
]) {
  check(`routine result is clear: ${say}`, isClearResult({ say, kind }));
}

// Abnormal results and tests that were not possible are not negative findings.
for (const [say, kind, extra] of [
  ["Cool and clammy to the touch.", "warn", {}],
  ["Nothing. No chest rise, no air movement.", "crit", {}],
  ["Can't find it. The radial pulse is still there.", "warn", {}],
  ["Swollen and red.", undefined, { evid: "A positive teaching finding." }],
  ["Not on sustained high-flow oxygen. Nothing to compare yet.", "obs", {}],
  ["No fetus to assess: patient is not pregnant.", undefined, {}],
  ["No response.", undefined, {}],
]) {
  check(`not a negative: ${say}`, !isClearResult({ say, kind, ...extra }));
}
check("an empty result is not a negative", !isClearResult(null) && !isClearResult({}));

// One step produces one separate negative record.
{
  const step = { id: "skin", label: "Skin (color, temp, moisture)" };
  const n = negativeFinding(step, { say: "Warm, dry.", kind: "obs" });
  check("a clear skin check becomes a negative record", n && n.what === "negative:skin" && n.text === "Warm, dry.");
  check("the label is kept for the review", n && n.label === "Skin");
  check("an abnormal check makes no negative record", negativeFinding(step, { say: "Cool and clammy.", kind: "warn" }) === null);
}

// Review lines are separate and fold repeats of the same check.
{
  const events = [
    { kind: "finding", what: "skin", text: "Warm, dry." },
    { kind: "negative", what: "negative:skin", label: "Skin", text: "Warm, dry." },
    { kind: "negative", what: "negative:lungs", label: "Lungs", text: "Clear and equal." },
    { kind: "negative", what: "negative:skin", label: "Skin", text: "Warm, dry." },
  ];
  const lines = negativeLines(events);
  check("only negative events become review lines", lines.length === 2, `${lines.length}`);
  check("the positive finding is not mixed into the negatives", !lines.some((l) => l.includes("finding")));
  check("a repeated check is listed once", lines.filter((l) => l.startsWith("Skin:")).length === 1);
  check("each line names the check and what was found", lines.includes("Skin: Warm, dry.") && lines.includes("Lungs: Clear and equal."));
  check("no negatives gives no lines", negativeLines([{ kind: "finding", what: "skin", text: "Warm." }]).length === 0);
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
