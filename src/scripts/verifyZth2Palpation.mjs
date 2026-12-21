// Hands-on abdominal palpation: src/palpation.js against every source of
// abdominal findings (actions.js `palp` and every scenario probes.abdo).
import { readFileSync } from "node:fs";
import { LIB } from "../actions.js";
import { SCEN } from "../data/scenarios.js";
import { QUADRANTS, examSource, palpationReport, quadrantText, pressDepth, hasSplit, examined, TOUCH_MS, DEEP_MS } from "../palpation.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const dedash = (t) => t.replace(/\s*—\s*/g, ", ");
const press = (depth, ...qs) => qs.map((q) => ({ q, depth }));
const allDeep = press("deep", ...QUADRANTS);
const action = LIB.find((a) => a.id === "palp");
ok(action && !action.once && action.probe === "abdo", "palp can be repeated (a partial exam is resumable) and keeps the abdo probe");

// Press duration.
ok(pressDepth(TOUCH_MS - 1) === null, "a touch is not a press");
ok(pressDepth(TOUCH_MS) === "light" && pressDepth(DEEP_MS - 1) === "light", "short press is light");
ok(pressDepth(DEEP_MS) === "deep", "long press is deep");
ok(examined([{ q: "ruq", depth: "deep" }, { q: "ruq", depth: "light" }]).ruq === "deep", "a later light press does not undo a deep one");

// Every source, every branch.
const patient = (o) => ({ patient: o });
const cases = [];
for (const cvp of [4, 10, 15]) cases.push([`base cvp ${cvp}`, examSource(action, null, patient({ cvp }), {})]);
const branches = {
  pph: [{}, { _pregnancy: { delivered: true, uterineTone: 0.1 } }, { _pregnancy: { delivered: true, uterineTone: 0.5 } },
    { _pregnancy: { delivered: true, uterineTone: 0.9 } }].map((p) => [p, {}]),
  ironOverdose: [[{ activeBleedRate: 0 }, { hr: 100 }], [{ activeBleedRate: 0.1 }, { hr: 170 }]],
};
let overrides = 0;
for (const [key, sc] of Object.entries(SCEN)) {
  const probe = sc.probes?.abdo;
  if (!probe) continue;
  overrides++;
  for (const [i, [p, v]] of (branches[key] || [[{ cvp: 15 }, { hr: 100 }]]).entries())
    cases.push([`${key} #${i}`, examSource(action, probe, patient(p), v)]);
}
ok(overrides >= 18, `scenario overrides looped (${overrides})`);

const words = (t) => dedash(t).toLowerCase().match(/[a-z]+/g) || [];
// Words that only scope the sentence; the quadrant label carries them.
const SCOPE = new Set(["abdomen", "itself", "in", "all", "four", "quadrants"]);
for (const [name, src] of cases) {
  const say = dedash(src.say);
  ok(hasSplit(src.say), `${name}: has a split row`);

  const full = palpationReport(src, allDeep);
  ok(full.say === say && full.find === (src.find && dedash(src.find)) && full.kind === src.kind &&
    full.evid === (src.evid && dedash(src.evid)), `${name}: full deep exam reports what the old action did`);

  const deep = QUADRANTS.map((q) => quadrantText(src, q, "deep")).join(" ");
  const have = new Set(words(deep));
  const lost = words(say).filter((w) => !have.has(w) && !SCOPE.has(w));
  ok(!lost.length, `${name}: no source text lost (${lost.join(",")})`);

  const sourceWords = new Set([...words(say), "soft", "non", "tender"]);
  for (const q of QUADRANTS) for (const d of ["light", "deep"]) {
    const t = quadrantText(src, q, d);
    const extra = words(t).filter((w) => !sourceWords.has(w));
    ok(!extra.length, `${name} ${q} ${d}: no new wording (${extra.join(",")})`);
    ok(!/—/.test(t), `${name} ${q} ${d}: no em dash`);
    if (/\brigid and|^rigid|board-like/i.test(say)) ok(!/\bsoft\b/i.test(t), `${name} ${q} ${d}: rigid is never soft`);
    if (/diffusely tender|tender throughout|exquisitely tender/i.test(say)) ok(!/non-tender/i.test(t), `${name} ${q} ${d}: diffuse tenderness is never non-tender`);
    if (/distended/i.test(say) && !/no distension/i.test(say)) ok(/distended|board-like|rigid/i.test(t), `${name} ${q} ${d}: distension felt everywhere`);
    if (d === "light") ok(!/tender|rebound|liver edge/i.test(t.replace(/non-tender|no rebound/gi, "")),
      `${name} ${q}: light press is surface feel only (${t})`);
  }
  ok(palpationReport(src, []) === null && palpationReport(src, null) === null, `${name}: empty exam reports nothing`);

  for (const q of QUADRANTS) {
    const r = palpationReport(src, press("deep", q));
    const up = q.toUpperCase();
    ok(r.say.startsWith(`${up}: `) && !QUADRANTS.some((o) => o !== q && r.say.includes(`${o.toUpperCase()}: `)), `${name} ${q}: only the pressed quadrant reports`);
    ok(r.find !== "Abdomen soft." && r.find.includes(`${up}: `), `${name} ${q}: partial finding names its quadrant`);
  }
}

// Localized against diffuse.
const by = (n) => cases.find(([k]) => k === n)[1];
const appy = by("abdPain #0");
const away = palpationReport(appy, press("deep", "ruq", "luq", "llq"));
ok(away.say === "RUQ, LUQ, LLQ: Soft. Non-tender." && away.kind === "obs" && !away.evid, "appendicitis unpressed RLQ: nothing about it");
const on = palpationReport(appy, press("deep", "rlq"));
ok(/rebound/.test(on.say) && on.kind === "warn" && on.evid, "appendicitis RLQ deep: tenderness, rebound, evidence");
const feel = palpationReport(appy, press("light", "rlq"));
ok(feel.say === "RLQ: Guarded." && !feel.evid, "appendicitis RLQ light: guarding only");
const gsw = by("abdGSW #0");
ok(palpationReport(gsw, press("light", "luq")).say === "LUQ: Rigid, distended.", "rigid abdomen felt in any quadrant");
ok(/entry wound/.test(palpationReport(gsw, press("light", "llq")).say) && !/entry wound/.test(palpationReport(gsw, press("deep", "ruq")).say), "wound is in the LLQ only");
const liver = by("base cvp 15");
ok(/Liver edge/.test(palpationReport(liver, press("deep", "ruq")).say) && !/Liver/.test(palpationReport(liver, press("deep", "luq")).say) && !/Liver/.test(palpationReport(liver, press("light", "ruq")).say), "liver edge: RUQ deep only");
ok(!/Liver/.test(palpationReport(by("base cvp 4"), allDeep).say), "no liver edge without congestion");
ok(!palpationReport(by("testicularTorsion #0"), press("deep", "ruq", "luq", "rlq")).evid, "whole-abdomen negative not earned by three quadrants");
ok(palpationReport(by("testicularTorsion #0"), allDeep).evid, "earned by all four");

// Wiring.
const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
ok(/a\.id==="palp"&&!a\._skipMinigame/.test(app), "start() opens the minigame");
ok(/palpationReport\(x,a\._palp\)/.test(app) && /_palp:detail\?\.presses/.test(app), "pressed quadrants reach the logged result");
ok(/<PalpationMinigame open kind="palp"/.test(app), "minigame is mounted");
const ui = readFileSync(new URL("../components/PalpationMinigame.jsx", import.meta.url), "utf8");
ok(!/type="range"|aim for|%\)/.test(ui.replace(/width: "100%"|maxWidth: "100%"/g, "")), "no slider or printed target");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
