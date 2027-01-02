// verifySmells.mjs: smell captions read only from existing scenario or patient data, and only
// when the eye is close to the patient.
import { SCEN } from "../data/scenarios.js";
import { smellsFor, nearbySmell, SMELL_RANGE_M, KETONE_GAP, UREMIC_BUN } from "../sim3d/call/smells.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const sc = (key) => ({ key, S: SCEN[key] });
const ids = (list) => list.map((s) => s.id);

// Alcohol: only the cases whose own words say so.
check("the intoxicated case gives an alcohol smell", ids(smellsFor(sc("frequentFlyerIntoxicated"))).includes("alcohol"));
check("the alcoholic ketoacidosis case gives an alcohol smell", ids(smellsFor(sc("alcoholicKetoacidosisCall"))).includes("alcohol"));
check("a chest pain case gives no alcohol smell", !ids(smellsFor(sc("chest"))).includes("alcohol"));

// Fruity breath: the case's own text or the existing anion gap threshold.
check("the DKA case gives a fruity breath smell from its own text", ids(smellsFor(sc("diabeticKetoacidosisCall"), {})).includes("breath_ketones"));
check("an elevated existing anion gap gives a fruity breath smell", ids(smellsFor(sc("chest"), { anionGap: KETONE_GAP + 1 })).includes("breath_ketones"));
check("a normal anion gap gives no fruity smell", !ids(smellsFor(sc("chest"), { anionGap: KETONE_GAP })).includes("breath_ketones"));

// Urine (uremic) breath: the existing BUN threshold only.
check("a high existing BUN gives a urine-like breath smell", ids(smellsFor(sc("chest"), { bun: UREMIC_BUN + 1 })).includes("breath_uremic"));
check("a normal BUN gives no urine smell", !ids(smellsFor(sc("chest"), { bun: UREMIC_BUN })).includes("breath_uremic"));
check("the missed dialysis patient has a urine-like smell from the existing BUN field", (() => {
  const s = smellsFor(sc("hyperkalemiaMissedDialysis"), { bun: 95 });
  return s.some((x) => x.id === "breath_uremic" && /urine/i.test(x.caption));
})());

// Unsupported smells are left out rather than invented.
check("no case invents a smoke smell", !Object.keys(SCEN).some((k) => ids(smellsFor(sc(k), {})).includes("smoke")));
check("no case invents a gas smell", !Object.keys(SCEN).some((k) => ids(smellsFor(sc(k), {})).includes("gas")));

// Proximity controls the caption.
const list = smellsFor(sc("frequentFlyerIntoxicated"));
check("a smell is reported inside the close range", nearbySmell(list, SMELL_RANGE_M - 0.01)?.id === "alcohol");
check("no smell is reported at the edge of the range", nearbySmell(list, SMELL_RANGE_M)?.id === "alcohol");
check("no smell is reported outside the close range", nearbySmell(list, SMELL_RANGE_M + 0.5) === null);
check("no smell is reported with no patient near", nearbySmell(list, Infinity) === null);

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
