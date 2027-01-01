// verifyTreatmentRefusal.mjs: one treatment refused while the rest are accepted (W239).
//   node src/scripts/verifyTreatmentRefusal.mjs
import { readFileSync } from "node:fs";
import { REFUSAL_CATEGORIES, refusalForSeed, refusalFor, refusalEvent, guardActions } from "../sim3d/call/treatmentRefusal.js";
import { callMoments } from "../sim3d/call/review.js";
import { pron } from "../pronouns.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(s);

const picks = Array.from({ length: 80 }, (_, seed) => refusalForSeed(seed));
check("one refusal is chosen for a patient and the same seed keeps it", refusalForSeed(5).id === refusalForSeed(5).id);
check("every refusal is a category with plain patient words", picks.every((c) => c && REFUSAL_CATEGORIES.includes(c) && c.words && noDash(c.words) && c.label));
check("the refusal list covers different treatments", new Set(picks.map((c) => c.id)).size >= 5);
const need = REFUSAL_CATEGORIES.find((c) => c.id === "needle");
const oxygen = REFUSAL_CATEGORIES.find((c) => c.id === "oxygen");
const splint = REFUSAL_CATEGORIES.find((c) => c.id === "splint");
const position = REFUSAL_CATEGORIES.find((c) => c.id === "position");
check("needle matches the real IV, IO and auto-injector actions", ["iv_armR_20", "io_tib", "epiAuto"].every((id) => refusalFor(need, id)));
check("oxygen matches the real oxygen actions and not a needle or taking oxygen off", ["o2_cannula", "o2_mask", "o2_nrb"].every((id) => refusalFor(oxygen, id))
  && !refusalFor(oxygen, "o2_off") && !refusalFor(oxygen, "iv_armR_20"));
check("splint and roll position match the existing actions", refusalFor(splint, "trauma_splint_legR") && refusalFor(position, "roll_left") && refusalFor(position, "roll_right")
  && !refusalFor(position, "roll_supine"));
check("another treatment proceeds normally", refusalFor(need, "o2_cannula") === null && refusalFor(need, "trauma_splint_legR") === null);

const refused = new Set();
const first = refusalFor(need, "iv_armR_20", refused);
check("the first attempt asks with the patient's own words", first && !first.already && first.text === need.words && first.label === "a needle");
refused.add(need.id);
const again = refusalFor(need, "iv_armR_20", refused);
check("the same refusal stays refused for the call", again && again.already === true && refusalFor(need, "io_tib", refused).already);
check("the refusal event records the call log and review wording", (() => {
  const e = refusalEvent("iv_armR_20", need);
  return e.kind === "treatmentRefusal" && e.id === "needle" && e.action === "iv_armR_20" && e.label === "a needle" && e.text === need.words
    && /^The patient|^She|^He|^They/.test(callMoments([{ t: 10, ...e }], { pr: pron({ pronouns: "she" }) })[0].text)
    && /refused a needle/.test(callMoments([{ t: 10, ...e }], { pr: pron({ pronouns: "she" }) })[0].text);
})());

// Real action guard: refused leaf does not run, other leaf runs, children are guarded too.
let ranRefused = 0, ranOther = 0;
let guard = (action, run) => {
  const hit = refusalFor(need, action.id, refused);
  if (!hit) return run();
  if (!hit.already) refused.add(need.id);
  return undefined;
};
const tree = guardActions([
  { id: "iv", label: "IV line", children: () => [{ id: "iv_armR_20", label: "20 g", run: () => { ranRefused++; } }] },
  { id: "oxygen", label: "Oxygen", children: () => [{ id: "o2_cannula", label: "Nasal cannula", run: () => { ranOther++; } }] },
], guard);
tree[0].children()[0].run();
tree[1].children()[0].run();
check("a refused action never runs while the other action does", ranRefused === 0 && ranOther === 1, `${ranRefused}/${ranOther}`);

// The prompt shows the patient's own words and confirms the choice.
const el = (tag = "div") => { const o = { tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
  children: [], textContent: "", value: "", disabled: false, hidden: false, className: "",
  append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); },
  addEventListener() {}, remove() {}, focus() {}, setAttribute() {}, querySelector: () => null };
  return o; };
globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(), querySelector: () => null };
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
const { createTreatmentRefusalPrompt } = await import("../sim3d/ui/refusalPrompt.js");
const mount = el();
const prompt = createTreatmentRefusalPrompt({ mount });
let confirmed = 0;
prompt.ask({ line: need.words, label: need.label, onConfirm: () => { confirmed++; } });
check("the prompt opens with the patient's own words", prompt.open && prompt.refs.quote.textContent.includes(need.words) && /Confirm the refusal/.test(prompt.refs.confirm.textContent)
  && /refuses a needle/.test(prompt.refs.info.textContent) && noDash(prompt.refs.quote.textContent + prompt.refs.info.textContent));
prompt.refs.confirm.onclick();
check("confirming closes the prompt and records the choice", confirmed === 1 && !prompt.open);
prompt.dispose();

// Wiring: action guard on the patient ring and voice tree, log/review recording, result fields.
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const reviewSrc = readFileSync(new URL("../sim3d/call/review.js", import.meta.url), "utf8");
check("the call guards the patient action tree", /return guardActions\(gated, guardTreatmentRefusal\);/.test(callSrc)
  && /refusalPrompt\?\.ask\(\{ line: hit\.text, label: hit\.label, onConfirm:/.test(callSrc));
check("confirming records the refusal in the call log and events", /sceneUi\.record\(ev\.kind, \{ id: ev\.id, action: ev\.action, label: ev\.label, text: ev\.text \}\)/.test(callSrc)
  && /sceneUi\.note\(`PATIENT: \$\{ev\.text\}`\)/.test(callSrc) && /confirmed \$\{pr\.poss\} refusal of \$\{ev\.label\}/.test(callSrc));
check("the review turns the refusal into a sentence", /case "treatmentRefusal": return/.test(reviewSrc));
check("the call result carries treatment refusals for the supervisor", /treatmentRefusals: kinds\("treatmentRefusal"\)/.test(callSrc));

console.log(`verifyTreatmentRefusal: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
