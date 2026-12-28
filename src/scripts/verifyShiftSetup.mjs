// verifyShiftSetup.mjs: the 3D shift sign-on rules (src/sim3d/shift/shiftSetup.js).
//   node src/scripts/verifyShiftSetup.mjs
import { normalizeSetup, readSetup, writeSetup, scopeBlock, gateByScope, SHIFT_LEVELS } from "../sim3d/shift/shiftSetup.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const is = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("a layperson is not offered", !SHIFT_LEVELS.includes("layperson") && SHIFT_LEVELS.length === 5);
check("nothing stored is a paramedic on ALS", is(normalizeSetup(null), { level: "paramedic", rig: "ambALS" }));
check("an EMT cannot keep the ALS unit", is(normalizeSetup({ level: "emt", rig: "ambALS" }), { level: "emt", rig: "ambBLS" }));
check("a paramedic may ride BLS", is(normalizeSetup({ level: "paramedic", rig: "ambBLS" }), { level: "paramedic", rig: "ambBLS" }));
check("junk is repaired", is(normalizeSetup({ level: "wizard", rig: "tank" }), { level: "paramedic", rig: "ambALS" }));
const box = new Map(), storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
writeSetup({ level: "aemt" }, storage);
check("what is written is read back", is(readSetup(storage), { level: "aemt", rig: "ambBLS" }));
box.set("proximate.shiftSetup", "{not json");
check("a broken store reads as the default", readSetup(storage).level === "paramedic");

check("naloxone up the nose is open to everyone", scopeBlock("narcan", "emr") === null);
check("an EMR may not put in a nasal airway", !!scopeBlock("npa_28", "emr") && scopeBlock("npa_28", "emt") === null);
check("an EMR may not take a sugar", !!scopeBlock("gluc", "emr") && scopeBlock("gluc", "emt") === null);
check("looking needs no certification", scopeBlock("look", "emr") === null);
const menu = [{ id: "adjunct", children: () => [{ id: "opa_3" }, { id: "npa_28" }] }, { id: "gluc", children: [{ id: "x" }] }];
const [adjunct, gluc] = gateByScope(menu, "emr");
check("the gate reaches into children", is(adjunct.children().map((c) => !!c.disabled), [false, true]));
check("a greyed branch cannot be opened", gluc.disabled === true && gluc.children === undefined && !!gluc.reason);

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
