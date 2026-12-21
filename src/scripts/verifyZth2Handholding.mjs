// Hand-holding removal (tools/delegate/briefs/zth2_handholding.md).
// handholdingRules.js is tested directly; the components are JSX, so their
// wiring to those helpers is checked on the source text, as in
// verifyZth2Minigames.mjs. Every rule is checked both ways.
import { readFileSync, readdirSync } from "node:fs";
import {
  ELECTRODE_KEYS, ELECTRODE_XY, LEAD_TOL, PREP_SCRUB_POINTS, leadPrepped, leadsOutcome, leadsMessage,
  failedAttemptBusy, COACHING_PATTERNS, coachingFindings, actionTooltip, shownDiagnosisHints,
} from "../handholdingRules.js";
import { LIB } from "../actions.js";
import { TASKS } from "../gear.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const app = read("../App.jsx");
const device = read("../components/DeviceMinigame.jsx");
const figure = read("../components/EcgTorsoFigure.jsx");

// ── 1. ECG leads ────────────────────────────────────────────────────────────
const at = (k, dx = 0, dy = 0) => ({ x: ELECTRODE_XY[k][0] + dx, y: ELECTRODE_XY[k][1] + dy });
const exact = Object.fromEntries(ELECTRODE_KEYS.map((k) => [k, at(k)]));
const allPrepped = Object.fromEntries(ELECTRODE_KEYS.map((k) => [k, true]));
const nonePrepped = Object.fromEntries(ELECTRODE_KEYS.map((k) => [k, false]));
const BANNED = ["RA", "LA", "RL", "LL", "right", "left", "arm", "leg", "white", "black", "green", "red", "redo"];
const namesSomething = (msg) => BANNED.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(msg));

const swapped = leadsOutcome({ place: { ...exact, RA: at("LA"), LA: at("RA") }, prepped: allPrepped, connected: true });
ok(swapped.status === "misplaced" && swapped.misplaced.includes("RA") && swapped.misplaced.includes("LA"), "swapped RA/LA -> misplaced with both keys");
const swappedMsg = leadsMessage(swapped);
ok(swappedMsg.startsWith("Leads misplaced."), "misplaced message starts with 'Leads misplaced.'");
ok(namesSomething(swappedMsg).length === 0, `misplaced message names nothing: ${namesSomething(swappedMsg)}`);
const legSwap = leadsOutcome({ place: { ...exact, RL: at("LL"), LL: at("RL") }, prepped: allPrepped });
ok(legSwap.status === "misplaced" && leadsMessage(legSwap).startsWith("Leads misplaced.") && namesSomething(leadsMessage(legSwap)).length === 0,
  "a leg swap is also misplaced and names nothing");

const good = leadsOutcome({ place: exact, prepped: allPrepped, connected: true });
ok(good.status === "ok" && good.misplaced.length === 0 && good.quality > 0.99, "correct + prepped -> ok at full quality");
ok(leadsMessage(good).includes("Clean trace."), "full prep -> 'Clean trace.'");
const unprepped = leadsOutcome({ place: exact, prepped: nonePrepped, connected: true });
ok(unprepped.status === "ok", "unprepped skin still sticks (no refusal)");
ok(unprepped.quality < good.quality && unprepped.quality > 0, "unprepped -> lower quality than prepped");
ok(!leadsMessage(unprepped).includes("Clean trace."), "unprepped -> no 'Clean trace.'");
ok(leadsOutcome({ place: { ...exact, LL: null }, prepped: allPrepped, connected: true }).status === "leadsOff", "one electrode missing -> leadsOff");
const offMsg = leadsMessage({ status: "leadsOff", misplaced: [], quality: 0 });
ok(offMsg.startsWith("LEADS OFF") && namesSomething(offMsg).length === 0, "leadsOff message is LEADS OFF and names nothing");
ok(leadsOutcome({ place: exact, prepped: allPrepped, connected: false }).status === "pending", "nothing resolves before the cable is in");
// leadPrepped: scrub at the drop point counts, scrub elsewhere does not.
const drop = at("RA");
const rub = (p, n) => Array.from({ length: n }, (_, i) => ({ x: p.x + (i % 3) - 1, y: p.y + (i % 2) }));
ok(leadPrepped(rub(drop, PREP_SCRUB_POINTS), drop), "enough scrub at the site -> prepped");
ok(!leadPrepped(rub(drop, PREP_SCRUB_POINTS - 1), drop), "too little scrub -> not prepped");
ok(!leadPrepped(rub(at("LL"), 50), drop), "scrub on another site -> not prepped");
ok(!leadPrepped(rub({ x: drop.x + LEAD_TOL + 5, y: drop.y }, 50), drop), "scrub just outside tolerance -> not prepped");
// Source wiring.
ok(!device.includes("Prep skin") && !device.includes("Prep the skin"), "no Prep skin button or line");
ok(!/>\s*Done\s*</.test(device), "no Done button in the leads screen");
ok(!device.includes("An electrode is still unplaced") && !device.includes("wasn't prepped"), "old leads refusals gone");
ok(device.includes('<HintToggle k="leads" />') && !device.includes("Drag each electrode onto the body") && !device.includes("All electrodes placed"),
  "leads instructions only behind the hint");
ok(device.includes('from "../handholdingRules.js"'), "DeviceMinigame imports handholdingRules");
for (const fn of ["leadPrepped(", "leadsOutcome(", "leadsMessage("]) ok(device.includes(fn), `DeviceMinigame calls ${fn}`);
ok(device.includes("onConnect") && device.includes("portRef") && device.includes('startDrag("trunk"') && device.includes('startDrag("pad"'),
  "trunk cable and prep pad are draggable, the port resolves the attempt");
ok(figure.includes("misplaced.includes(key)") && device.includes("misplaced={"), "misplaced stickers are marked on the figure");
ok(!/const (ELECTRODE_XY|LEAD_TOL)\b/.test(device), "geometry lives only in the module");

// ── 2. No Repositioning task after a failed attempt ────────────────────────
const io = { id: "io", label: "IO access", gerund: "Drilling the IO", cost: 20 };
const b1 = failedAttemptBusy(io, 1), b3 = failedAttemptBusy(io, 3), b5 = failedAttemptBusy(io, 5);
ok(b1.label === "Drilling the IO" && b1.label !== "Repositioning", "busy label is the attempt's gerund");
ok(failedAttemptBusy({ label: "Glucose check", cost: 25 }, 1).label === "Glucose check", "no gerund -> the action's label");
ok(b1.dur > 0 && b1.left === b1.dur, "duration > 0, left starts at dur");
ok(b3.dur > b1.dur && b5.dur === b3.dur, "duration grows with attempts, capped at three");
ok(typeof b1.fn === "undefined", "the helper carries no completion of its own");
ok(!app.includes('label:"Repositioning"') && !app.includes("reposition and try again"), "App no longer has the Repositioning task");
ok(app.includes("busy:{...failedAttemptBusy(mg.action,attempts),fn:()=>null,commit:false}"), "App calls failedAttemptBusy and the completion yields null");

// ── 3. Coaching detector ───────────────────────────────────────────────────
const BAD = [
  "Withdraw and redo.", "Reangle the probe and try again.", "Slower next time.", "Keep massaging, it bleeds.",
  "Keep holding.", "Too little energy. Go higher.", "Rapid push, slow it down.", "Open it up a bit more.",
  "Run this bag wide open.", "Aim square to the skin.", "Use a jaw thrust next time.", "Reposition them.",
  "No signal, reseat it.", "Re-level it.", "Keep a breath every 5 to 6 seconds.", "Normal is 12 to 20.",
  "Start again with a fresh strip.", "Use the index, middle or ring finger.", "Use an NPA instead.",
  "Expect artifact until they're reapplied.",
];
for (const s of BAD) ok(coachingFindings(s).length > 0, `flags: ${s}`);
for (const re of COACHING_PATTERNS) ok(BAD.some((s) => re.test(s)), `pattern ${re} is exercised by a bad sample`);
const GOOD = [
  "The chest didn't rise.", "No usable signal.", "Rib shadow or gas is obscuring the view.", "Not enough blood. The meter throws an error.",
  "The next breath went in before the chest had fallen.", "A long pause with nothing moving.", "Clean trace.",
  "The shock fires. The rhythm on the monitor comes back unchanged.", "Pushed, and the flush went in hard right behind it.",
];
for (const s of GOOD) ok(coachingFindings(s).length === 0, `passes: ${s}`);

function callArgs(src, name) {
  const out = []; const re = new RegExp(`\\b${name}\\(`, "g"); let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1, q = null;
    const start = i;
    for (; i < src.length && depth; i++) {
      const c = src[i];
      if (q) { if (c === "\\") { i++; continue; } if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "(") depth++; else if (c === ")") depth--;
    }
    out.push({ line: src.slice(0, m.index).split("\n").length, text: src.slice(start, i - 1) });
  }
  return out;
}
const literals = (code) => [...code.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]);
const comps = readdirSync(new URL("../components/", import.meta.url)).filter((f) => f.endsWith(".jsx") && f !== "CprMinigame.jsx");
let scanned = 0;
for (const f of comps) {
  const src = read(`../components/${f}`);
  let bad = [];
  for (const n of ["fail", "win", "setMsg"]) for (const c of callArgs(src, n)) for (const l of literals(c.text)) {
    scanned++;
    const found = coachingFindings(l);
    if (found.length) bad.push(`${c.line}: ${found.join(", ")}`);
  }
  ok(bad.length === 0, `${f}: zero coaching findings (${bad.join("; ")})`);
}
ok(scanned > 150, `the scan reads the minigame result strings (${scanned})`);
// The scan itself must be able to fail: a planted line is caught.
ok(callArgs('x(() => fail("Too deep. Withdraw and redo."))', "fail").flatMap((c) => literals(c.text)).some((l) => coachingFindings(l).length), "scanner catches a planted line");
// Specific rewrites from the brief.
const comp = (n) => read(`../components/${n}Minigame.jsx`);
ok(!comp("Bvm").includes("Let them exhale") && !comp("Bvm").includes("Too shallow."), "BVM: consequences only");
ok(!comp("Hang").includes("stable patient") && !comp("Hang").includes("hypotensive"), "Hang: nothing about what the rate should be");
ok(!comp("Hang").includes("Titrate") && !comp("Hang").includes("Start low"), "Hang: no titration coaching on screen");
ok(!comp("MonitorScreen").includes("T wave") && !comp("MonitorScreen").includes("Go higher"), "cardioversion: no sync lecture");
ok(!callArgs(comp("GiveMed"), "fail").concat(callArgs(comp("GiveMed"), "win")).some((c) => /half-life|AV node/.test(c.text)), "adenosine: no physiology lecture");
ok(!comp("Proc").includes("Too long.") && !comp("Proc").includes("Too short.") && comp("Proc").includes("doesn't hold the tongue off the pharynx"),
  "NPA: verdict word gone, anatomical consequence kept");

// ── 4. Exam text reports what was counted ──────────────────────────────────
const act = (id) => LIB.find((a) => a.id === id);
const EXAM_BANNED = ["normal", "12", "20", "110", "160", "failure", "indicated"];
for (const rr of [6, 16, 30]) for (const id of ["rr", "countRespirations"]) {
  const r = act(id).run({}, { rr });
  ok(r.say.includes(String(rr)), `${id} rr ${rr}: count present`);
  const hit = EXAM_BANNED.filter((w) => w !== String(rr) && r.say.toLowerCase().includes(w));
  ok(hit.length === 0, `${id} rr ${rr}: no interpretation (${hit})`);
  ok(r.meas?.RR === String(rr) && r.find === `RR ${rr}.`, `${id} rr ${rr}: meas/find unchanged`);
}
ok(act("rr").run({}, { rr: 6 }).evid && !act("rr").run({}, { rr: 16 }).evid, "rr evid (debrief) still two-sided");
ok(!act("rr").label.includes("—"), "rr label has no em dash");
for (const fhr of [90, 140]) {
  const r = act("fetalHeartTones").run({ patient: { _pregnancy: { delivered: false }, fetalHR: fhr } });
  ok(r.say.includes(String(fhr)), `fetal HR ${fhr}: count present`);
  const hit = EXAM_BANNED.filter((w) => r.say.toLowerCase().includes(w));
  ok(hit.length === 0, `fetal HR ${fhr}: no interpretation (${hit})`);
}
ok(act("fetalHeartTones").run({ patient: { _pregnancy: { delivered: false }, fetalHR: 90 } }).evid, "fetal evid (debrief) kept for bradycardia");
const o2 = act("o2ResponseTest").run({}, { _fio2: 1, _roomAirPao2: 60, _o2TestDelta: 20, _pao2: 80 });
ok(!/think|shunt|tension/i.test(o2.say) && /shunt/i.test(o2.evid), "O2 test say is the numbers, evid keeps the reading");

// ── 5. Coaching copy on the call screen ────────────────────────────────────
for (const s of ["When did this start?", "Your hands are full", "Attach the pulse oximeter", "wheels-down", "fill the blanks",
  "IMIST-AMBO", "BP 88/54", "condition{truthKeys"]) ok(!app.includes(s), `App.jsx no longer contains "${s}"`);
ok(/placeholder=\{g\.busy\?"Hands busy…":g\.askPending\?[^}]*'Ask the patient'\}/.test(app) && app.includes('aria-label="Talk to the patient"'),
  "Ask input keeps its placeholder prop and aria-label");
ok(app.includes("data-monitor-empty") && app.includes("monitorStatus(attached,DEVICES).emptyText"), "monitor still renders an empty-state branch");
ok(app.includes('placeholder="Your report"') && app.includes("NEVER OBTAINED"), "handoff box and radio-report markers kept");

// ── 6. Tooltips and crew task names ────────────────────────────────────────
ok(actionTooltip({ id: "epi", drug: "epi", tip: "Drug of choice in anaphylaxis" }) === "", "drug action -> no tooltip");
ok(actionTooltip({ id: "opa", proc: 1, tip: "National Scope: OPA is EMR." }) === "", "procedure action -> no tooltip");
ok(actionTooltip({ id: "flush_armR", tip: "Calcium and bicarbonate precipitate together." }) !== "", "other actions keep their tip");
ok(app.includes("title={actionTooltip(a)}") && !app.includes('title={a.tip||""}'), "Btn routes its title through actionTooltip");
const RENAMED = ["bvm", "salineMinorTask", "lidocaineIO", "ketamineSedation", "olanzapineOdt", "midazolamAgitation", "fbaoMagillClear"];
for (const id of RENAMED) {
  const t = TASKS.find((x) => x.id === id);
  ok(!!t, `task ${id} keeps its id`);
  if (t) ok(!/\(.*\)|permissive|agitation|\bpain\b|every six/i.test(t.name.replace("IV/IO", "").replace("IM/IN", "")), `task ${id} name states no indication: ${t.name}`);
}
ok(TASKS.some((t) => /agitation/.test(t.readback || "")), "crew speech itself is untouched");

// ── 8. Diagnosis hints are opt-in ──────────────────────────────────────────
const queue = ["h1", "h2", "h3"];
ok(shownDiagnosisHints(queue, 0).length === 0, "no hints shown until asked, whatever the misses");
ok(JSON.stringify(shownDiagnosisHints(queue, 2)) === '["h1","h2"]', "two requested -> first two");
ok(shownDiagnosisHints(queue, 9).length === 3 && shownDiagnosisHints(null, 2).length === 0, "bounded by the queue");
ok(app.includes("shownDiagnosisHints(mdHintQueue,mdHintsRequested)") && !app.includes("mdHintQueue.slice(0,ddWrongCount)"), "App uses requested hints, not wrong guesses");
ok(app.includes("mdHintsRequested:(s.mdHintsRequested||0)+1") && app.includes("mdHintsRequested:0,"), "Hint button increments; blank() resets it");
ok(app.includes("guess{6-mdGuesses.length===1") , "guess limit kept");
ok(app.includes('from "./handholdingRules.js"'), "App imports handholdingRules");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
