// Patient pronouns in crew, exam, dialogue and dispatch text, for he, she and they.
// App.jsx cannot be imported in node, so its strings are covered by a parsed source scan.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { TASKS } from "../gear.js";
import { LIB } from "../actions.js";
import { SCEN } from "../data/scenarios.js";
import { buildCustomScenario } from "../data/customScenario.js";
import { pron, applyPron } from "../pronouns.js";
import { fill } from "../dialogue/dialogueProvider.js";
import { buildDialogueContext } from "../dialogue/dialogueContext.js";

const espree = createRequire(import.meta.url)("espree");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

const KEYS = ["he", "she", "they"];
const WRONG = { he: /\b(she|her|hers)\b/i, she: /\b(he|him|his)\b/i, they: /\b(he|she|him|her|his|hers)\b/i };
const clean = (text, k, label) => {
  ok(!/[{}]/.test(text), `${label} ${k}: leftover braces: ${text}`);
  ok(!WRONG[k].test(text), `${label} ${k}: wrong pronoun: ${text}`);
  ok(!/\bthey (is|was|has|does)\b/i.test(text), `${label} ${k}: verb agreement: ${text}`);
};

// 1. Every task readback and report.
for (const t of TASKS) for (const field of ["readback", "report"]) {
  if (typeof t[field] !== "string") continue;
  for (const k of KEYS) clean(applyPron(t[field], pron({ pronouns: k })), k, `${t.id}.${field}`);
}
const task = (id, field, k) => applyPron(TASKS.find((t) => t.id === id)[field], pron({ pronouns: k }));
const expect = (id, field, he, she, they) => [he, she, they].forEach((want, i) =>
  ok(task(id, field, KEYS[i]) === want, `${id}.${field} ${KEYS[i]}: got ${task(id, field, KEYS[i])}`));
expect("leftTilt", "readback", '"Tilting him left."', '"Tilting her left."', '"Tilting them left."');
expect("leftTilt", "report", '"He is tilted, off his back."', '"She is tilted, off her back."', '"They are tilted, off their back."');
expect("nitrousTask", "report", '"He has the mask and is breathing it himself."',
  '"She has the mask and is breathing it herself."', '"They have the mask and are breathing it themselves."');

// 2. No hard-coded third-person pronoun in any string, template or JSX text.
const PRONOUN = /\b(he|she|him|her|his|hers|himself|herself)\b/i;
// Exact whole literals that are code keys or option labels.
const EXACT = new Set(["he", "she", "he/him", "she/her"]);
// Zero-To-Hero NPC prose about a named character of fixed gender.
const ALLOWED = [
  "he admits he's retaking the course after failing o",
  "she'll fight for you when a paid seat opens up",
  "A classmate introduces herself",
  "her real backstory answer",
];
const used = new Set();
function strings(src) {
  const out = [];
  (function walk(n) {
    if (!n || typeof n.type !== "string") return;
    if (n.type === "Literal" && typeof n.value === "string") out.push(n.value);
    else if (n.type === "TemplateElement") out.push(n.value.raw);
    else if (n.type === "JSXText") out.push(n.value);
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v.type === "string") walk(v);
    }
  })(espree.parse(src, { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } }));
  return out;
}
const offends = (s) => {
  if (EXACT.has(s)) return false;
  let rest = s;
  for (const a of ALLOWED) if (rest.includes(a)) { used.add(a); rest = rest.split(a).join(" "); }
  // An allowlisted phrase does not excuse a second pronoun in the same string.
  return PRONOUN.test(rest);
};
ok(offends("A classmate introduces herself and takes his seat"), "allowlist excuses only its own phrase");
ok(offends('"Cooling him down."'), "scanner flags a hard-coded pronoun");
ok(!offends("Cooling {obj} down."), "scanner passes a tokenized line");
ok(strings('// him\nconst a = <p>to her</p>;').join("|") === "to her", "scanner reads JSX text and skips comments");
const source = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
// call/*: the tick rules moved out of App.jsx keep their player-facing strings scanned.
for (const f of ["gear.js", "actions.js", "App.jsx", "data/customScenario.js", "call/sceneEvents.js", "call/hands.js", "call/gameLoop.js"]) {
  for (const s of strings(source(f))) ok(!offends(s), `${f}: hard-coded pronoun in: ${s.trim().slice(0, 140)}`);
}
for (const a of ALLOWED) ok(used.has(a), `stale allowlist entry: ${a}`);
const app = source("App.jsx");
ok(app.includes("applyPron(t.readback,pron(scenOf(s)))"), "order() applies pronouns to the readback");
ok(!app.includes("${t.readback}"), "no raw readback interpolation");

// 3. Real exam actions.
const scenKey = {
  he: Object.keys(SCEN).find((k) => SCEN[k].pronouns === "he"),
  she: Object.keys(SCEN).find((k) => SCEN[k].pronouns === "she"),
  they: "drowning",
};
const act = (id) => LIB.find((a) => a.id === id);
const obj = { he: "his", she: "her", they: "their" };
for (const k of KEYS) {
  const state = { scen: scenKey[k], vomited: 1, patient: { urticaria: 0 } };
  for (const urticaria of [0, 0.5]) {
    const out = act("skin").run({ ...state, patient: { urticaria } }, { sbp: 120, angioedema: 0.5, pain: 0 });
    clean(out.say, k, "skin");
    ok(out.say.includes(`${obj[k]} lips and tongue`), `skin ${k}: ${out.say}`);
  }
  const airway = act("airwayLook").run(state).say;
  clean(airway, k, "airway");
  ok(airway.includes({ he: "He is not", she: "She is not", they: "They are not" }[k]), `airway ${k}: ${airway}`);
}
const customState = { scen: "custom", vomited: 1, customParams: { conditions: ["toxicInhalationChlorine"], age: 30, gender: "female" } };
ok(act("airwayLook").run(customState).say.includes("She is not"), "custom scenario resolves for exam text");

// 4. Dialogue: the engine patient is "male" for a "they" scenario.
const template = "{He} just stopped. We lost {him}, {he's} not answering. {His} hand.";
const said = (scen, sex, extra) => fill(template, buildDialogueContext({ scen, patient: { sex, age: 30 }, ...extra }, { hr: 90, sbp: 120, spo2: 98 }));
ok(said("drowning", "male") === "They just stopped. We lost them, they're not answering. Their hand.", `they dialogue: ${said("drowning", "male")}`);
ok(said(scenKey.he, "male") === "He just stopped. We lost him, he's not answering. His hand.", `he dialogue: ${said(scenKey.he, "male")}`);
ok(said(scenKey.she, "female") === "She just stopped. We lost her, she's not answering. Her hand.", `she dialogue: ${said(scenKey.she, "female")}`);
ok(said("custom", "male", { customParams: { conditions: ["toxicInhalationChlorine"], age: 30, gender: "nonbinary" } }).startsWith("They "), "custom they dialogue");
ok(fill("{He}", { patient: { sex: "female" } }) === "She", "engine sex is the fallback with no key");

// 5. Custom chlorine dispatch and title.
for (const [gender, word] of [["male", "his"], ["female", "her"], ["nonbinary", "their"]]) {
  const sc = buildCustomScenario({ conditions: ["toxicInhalationChlorine"], age: 30, gender });
  for (const text of [sc.title, sc.dispatch[0]]) {
    ok(text.includes(`catch ${word} breath`), `chlorine ${gender}: ${text}`);
    ok(!/[{}]/.test(text), `chlorine ${gender} braces: ${text}`);
  }
}

// 6. "they" patients' scenario text. Single-patient scenarios are checked in full
// (functions included); mciPileup and stabbingPair hold several gendered people.
const OTHER_PEOPLE = ["She is hovering and she is not helping."]; // the neighbor in resp
const flat = (o) => typeof o === "string" || typeof o === "function" ? String(o).replace(/\/\/.*$/gm, "")
  : o && typeof o === "object" ? Object.values(o).map(flat).join("\n") : "";
for (const [key, sc] of Object.entries(SCEN)) {
  if (sc.pronouns !== "they" || key === "mciPileup" || key === "stabbingPair") continue;
  let text = flat(sc);
  for (const o of OTHER_PEOPLE) text = text.split(o).join(" ");
  const m = text.match(PRONOUN);
  ok(!m, `SCEN ${key}: ${m && text.slice(Math.max(0, m.index - 60), m.index + 60)}`);
}
ok(SCEN.drowning.update[0].includes("They're blue around the lips and they won't wake up"), "drowning update uses they");
ok(SCEN.drowning.impression.includes("water on their lips"), "drowning impression uses they");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
