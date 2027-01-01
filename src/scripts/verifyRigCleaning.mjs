// verifyRigCleaning.mjs: cleaning and restocking the rig before the call clears (W288).
//   node src/scripts/verifyRigCleaning.mjs
import { readFileSync } from "node:fs";
import { cleaningPlan, cleaningCleared, cleaningStatusLine } from "../sim3d/shift/rigCleaning.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(s);

const items = [
  { id: "naloxone_in", name: "Naloxone", carried: true, bags: 0, truck: 1 },
  { id: "pack", name: "Trauma dressings", carried: true, bags: 2, truck: 1 },
  { id: "npa", name: "NPA", carried: false, bags: 0, truck: 0 },
  { id: "opa", name: "OPA", carried: true, bags: 0, truck: 0 },
];
const plan = cleaningPlan({ items, used: ["naloxone_in", "naloxone_in"] });
check("the plan has the four short steps", plan.tasks.length === 4 && plan.tasks.map((t) => t.id).join(",") === "cot,cab,used,replace");
check("the cot and cab are wiped first", plan.tasks[0].label === "Wipe the cot" && plan.tasks[1].label === "Wipe the cab");
check("the used supplies come from the real call record", /Bag the used items: Naloxone\./.test(plan.tasks[2].label) && plan.used.join(",") === "Naloxone");
check("missing stock comes from the readiness counts and skips uncarried items", plan.missing.join(",") === "Naloxone,OPA"
  && /Replace what the call used: Naloxone\. Restock: Naloxone and OPA\./.test(plan.tasks[3].label), plan.tasks[3].label);
check("the step labels are plain with no em dash", plan.tasks.every((t) => noDash(t.label)));
check("an unused call still says to bag used items and check stock", (() => {
  const p = cleaningPlan({ items: [{ id: "pack", name: "Trauma dressings", carried: true, bags: 1, truck: 0 }], used: [] });
  return p.tasks[2].label === "Bag the used items." && p.tasks[3].label === "Check the supplies are stocked.";
})());

check("a call is not cleared before the cleaning is done", !cleaningCleared({ done: [] }) && !cleaningCleared({ done: ["cot", "cab", "used"] }));
check("all four tasks clear the call", cleaningCleared({ done: ["cot", "cab", "used", "replace"] }));
check("a dirty handover needs a note", !cleaningCleared({ done: [], handedDirty: true, note: "   " }) && cleaningCleared({ done: [], handedDirty: true, note: "Cot is muddy." }));
check("the status line names the dirty note or clean rig", /Clean and restock/.test(cleaningStatusLine({ done: [] }))
  && /Rig handed over dirty: Cot is muddy\./.test(cleaningStatusLine({ done: [], handedDirty: true, note: "Cot is muddy." }))
  && /cleaned and restocked/.test(cleaningStatusLine({ done: ["cot", "cab", "used", "replace"] })));

// Real shift panel: Next call and End shift wait for the steps or a dirty note with text.
const el = (tag = "div") => { const o = { tag, style: {}, dataset: {}, children: [], textContent: "", value: "", disabled: false, className: "",
  append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); }, replaceChildren(...k) { o.children = [...k]; },
  addEventListener() {}, remove() {}, focus() {}, setAttribute() {}, querySelector: () => null };
  return o; };
globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(), querySelector: () => null };
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
const { createShiftPanel } = await import("../sim3d/shift/shiftPanel.js");
const find = (node, ok) => ok(node) ? node : (node?.children ?? []).reduce((hit, k) => hit ?? find(k, ok), null);
const mount = el();
const panel = createShiftPanel({ mount });
const result = { title: "Maria Lopez", complaint: "found unresponsive", review: "feedback", scen: "od", measured: ["pr", "bp", "spo2"], vitals: { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" },
  treatments: [], findings: 2, correct: true, handoff: true, radio: { score: 100, via: "typed" }, chart: { score: 100 },
  usedStock: ["naloxone_in"], supervisor: { text: "Grade: A.\nSigned, your supervisor." } };
let restocked = 0, nexts = 0;
panel.between(result, 1, { onNext: () => { nexts++; }, onEnd: () => {}, cleaning: { ...plan, onRestock: () => { restocked++; } } });
const task = (id) => find(mount, (n) => n.dataset?.cleanTask === id);
const action = (id) => find(mount, (n) => n.dataset?.cleanAction === id || n.dataset?.shiftAction === id);
check("the between-call panel shows the cleaning steps and supervisor", !!task("cot") && !!task("cab") && !!task("used") && !!task("replace")
  && find(mount, (n) => n.tag === "pre").textContent.includes("Supervisor evaluation"));
check("Next call and End shift are disabled before cleaning", action("next").disabled === true && action("end").disabled === true);
for (const id of ["cot", "cab", "used", "replace"]) task(id).onclick();
check("the replace step restocks from the shelves", restocked === 1);
check("cleaning all four steps enables the next call", action("next").disabled === false && action("end").disabled === false);
action("next").onclick();
check("the call is cleared with the steps recorded", nexts === 1 && result.rigCleaning?.tasks?.length === 4 && result.rigCleaning.handedDirty === false);

// Dirty handover: note is required, then the call can clear.
const result2 = { ...result, title: "Second call" };
panel.between(result2, 2, { onNext: () => { nexts++; }, onEnd: () => {}, cleaning: { ...plan, onRestock: () => {} } });
const dirty = action("dirty");
const note = find(mount, (n) => n.dataset?.cleanNote != null);
check("the dirty handover button needs a note first", dirty.disabled === true && note.tag === "textarea");
note.value = "Cot is muddy and one dressing is missing.";
note.oninput();
check("a note enables the dirty handover", dirty.disabled === false);
dirty.onclick();
check("handing over dirty with a note clears the call", action("next").disabled === false);
action("next").onclick();
check("the dirty note is kept for the record", nexts === 2 && result2.rigCleaning?.handedDirty === true && /muddy/.test(result2.rigCleaning.note));

// Wiring: real readiness stock and call used items feed the cleaning step between calls.
const modeSrc = readFileSync(new URL("../sim3d/Sim3dMode.jsx", import.meta.url), "utf8");
const panelSrc = readFileSync(new URL("../sim3d/shift/shiftPanel.js", import.meta.url), "utf8");
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
check("the between-call flow reads real readiness items and used stock", /stationReadiness\(setup\.get\(\)\)\.items/.test(modeSrc)
  && /used: result\.usedStock/.test(modeSrc) && /setup\.set\(\{ stock: undefined \}\)/.test(modeSrc));
check("the call result carries the real used stock from itemUsed", /usedStock: \[\.\.\.new Set\(callEvents\.map\(itemUsed\)\.filter\(Boolean\)\)\]/.test(callSrc));
check("the shift panel gates Next call and End shift until cleared", /refs\.next\.disabled = !cleared;/.test(panelSrc) && /refs\.end\.disabled = !cleared;/.test(panelSrc)
  && /Hand the rig over dirty/.test(panelSrc));
panel.dispose();

console.log(`verifyRigCleaning: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
