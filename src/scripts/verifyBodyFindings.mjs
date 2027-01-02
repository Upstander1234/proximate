// verifyBodyFindings.mjs: pure rules for the small things crews look for on the body.
// Presence comes only from existing scenario data; covered areas stay hidden until opened.
import { SCEN } from "../data/scenarios.js";
import { BODY_FINDINGS, bodyFindingsFor, checkBodyFinding, exposedRegions, caseText } from "../sim3d/call/bodyFindings.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const sc = (key) => ({ key, S: SCEN[key] });

// Presence comes from the existing cases.
const dialysis = bodyFindingsFor(sc("hyperkalemiaMissedDialysis")).map((f) => f.id);
check("missed dialysis supports a dialysis fistula", dialysis.includes("dialysisFistula"));
check("missed dialysis supports no device scar", !dialysis.includes("cardiacDeviceScar"));
check("another dialysis case supports a fistula from its own dispatch", bodyFindingsFor(sc("hypermagnesemia")).some((f) => f.id === "dialysisFistula"));
check("the ICD malfunction case supports a device scar", bodyFindingsFor(sc("aicdMalfunction")).some((f) => f.id === "cardiacDeviceScar"));
check("an ordinary call supports neither", bodyFindingsFor(sc("chest")).length === 0);

// Items with no existing supporting data are left out rather than invented.
const ids = BODY_FINDINGS.map((f) => f.id).sort().join(",");
check("only the two supported findings are defined", ids === "cardiacDeviceScar,dialysisFistula", ids);
for (const word of ["insulin pump", "feeding tube", "hearing aid", "denture", "medicine patch", "medical id"]) {
  check(`no ${word} is invented`, !BODY_FINDINGS.some((f) => new RegExp(word, "i").test(`${f.label} ${f.caption} ${f.history}`)));
}
check("case text includes the scenario's own dispatch and impression", /dialysis/i.test(caseText(sc("hyperkalemiaMissedDialysis"))));

// Covered areas hide the mark and say why; exposed areas find it.
{
  const f = BODY_FINDINGS.find((x) => x.id === "cardiacDeviceScar");
  const covered = checkBodyFinding(f, { clothing: { top: "short", bottom: "pants" }, state: {} });
  check("a chest scar is covered by the shirt", covered.status === "covered" && /shirt/i.test(covered.text));
  const opened = checkBodyFinding(f, { clothing: { top: "short", bottom: "pants" }, state: { exposed: { torso: 1 } } });
  check("opening the chest finds the device scar", opened.status === "found" && /scar/i.test(opened.caption));
  check("the found mark carries its history line", /cardiac device/i.test(opened.history));
}
{
  const f = BODY_FINDINGS.find((x) => x.id === "dialysisFistula");
  const covered = checkBodyFinding(f, { clothing: { top: "long", bottom: "pants" }, state: {} });
  check("a long sleeve covers the fistula", covered.status === "covered" && /sleeve/i.test(covered.text));
  const short = checkBodyFinding(f, { clothing: { top: "short", bottom: "pants" }, state: {} });
  check("a short sleeve leaves the fistula open to look at", short.status === "found" && /fistula/i.test(short.caption));
  const rolled = checkBodyFinding(f, { clothing: { top: "long", bottom: "pants" }, state: { exposed: { armL: 1 } } });
  check("opening the sleeve finds the fistula", rolled.status === "found");
}
check("exposure merges the starting clothing state with what was opened", (() => {
  const e = exposedRegions({ top: "short", bottom: "pants" }, { exposed: { torso: 1 } });
  return e.torso && e.armL && e.legR === false;
})());
check("short sleeves leave the left arm uncovered from the start", exposedRegions({ top: "short", bottom: "pants" }).armL === true);

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
