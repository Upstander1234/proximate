// verifyMciWiring.mjs: checks that the mass casualty modules (src/mci) are wired into the
// dispatcher's console, the shift session and the 3D shift screens, that the multi-patient scene
// board reads the authored scenarios correctly, and that nothing in this area imports the
// protected physiology engine. Source text is read as text; the scene checks run the real code.
import { readFileSync, readdirSync } from "node:fs";
import { SCEN } from "../data/scenarios.js";
import { sceneBoard, withSceneBoard } from "../mci/scene.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${info ? ` -- ${info}` : ""}`); } };
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

// ---- Dispatcher's console ----
const center = read("../dispatch/ui/DispatchCenter.jsx");
const panel = read("../dispatch/ui/MciPanel.jsx");
const casualties = read("../dispatch/ui/MciCasualties.jsx");
const css = read("../dispatch/ui/mci.css");
check("the console imports the major incident desk", center.includes("import MciPanel from \"./MciPanel.jsx\""));
check("the console header has a Major incident button", /<button[^>]*onClick=\{\(\) => showMci\(true\)\}>Major incident<\/button>/.test(center));
check("the console mounts the desk only while seated and open", /\{mciOpen \? \([\s\S]{0,320}<MciPanel[\s\S]{0,200}shift\.mci/.test(center));
check("Esc closes the desk and the desk holds the keyboard while open", center.includes("if (mciOpenRef.current)") && center.includes("k.showMci(false)") && center.includes("const showMci = (open) => { mciOpenRef.current = open; setMciOpen(open); };"));
check("the desk passes the selected incident and refreshes the view", /<MciPanel key=\{incident\?\.id \?\? "none"\} view=\{view\} mci=\{shift\.mci\} incidentId=\{incident\?\.id \?\? null\}/.test(center)
  && center.includes("refresh={() => read(shift.dispatch)}") && center.includes("onClose={() => showMci(false)}"));

// ---- Shift session ----
const session = read("../dispatch/session.js");
check("the shift session attaches the MCI controller", session.includes("import { attachMci } from \"../mci/controller.js\"") && session.includes("const mci = attachMci(dispatch);"));
check("the shift session hands the controller out", /dispatch, generator, caller, crews, fireground, traffic, pursuits, patrol, missing, crowds, stops, mci,/.test(session));
check("the shift save format is untouched: MCI state rides in the incident snapshot", /save: \(\) => \(\{[\s\S]{0,260}version: SHIFT_VERSION, core: dispatch\.save\(\)/.test(session) && !session.includes("mci.save"));

// ---- 3D shift screens ----
const mode = read("../sim3d/Sim3dMode.jsx");
const shiftPanel = read("../sim3d/shift/shiftPanel.js");
check("the 3D shift wraps a finished call with its scene board", mode.includes("import { withSceneBoard } from \"../mci/scene.js\"")
  && mode.includes("withSceneBoard(result, SCEN[result.scen])"));
check("the 3D shift stores and shows the wrapped result", /const shown = withSceneBoard\(result, SCEN\[result\.scen\]\);[\s\S]{0,220}s\.results\.push\(shown\);[\s\S]{0,80}count\(shown\)/.test(mode)
  && mode.includes("s.panel.between(shown, s.results.length,"));
check("the between-call screen prints the scene triage tags and transport order", shiftPanel.includes("Triage and transport order at the scene:") && shiftPanel.includes("result.mci?.lines?.length"));
check("the end-of-shift screen keeps each multi-patient scene's board", shiftPanel.includes("Major incidents in this shift:") && shiftPanel.includes("results.filter((r) => r.mci?.lines?.length)"));
check("a single-patient call is left alone", mode.includes("if (!result) return result;") || read("../mci/scene.js").includes("if (!result) return result;"));

// ---- Multi-patient scenes from the authored scenario data ----
const pileup = sceneBoard(SCEN.mciPileup);
check("the pileup scenario boards three casualties by START tag", pileup?.total === 3 && pileup.byTag.immediate === 1 && pileup.byTag.delayed === 1
  && pileup.byTag.minor === 1 && pileup.byTag.expectant === 0 && pileup.untagged === 0, JSON.stringify(pileup?.byTag));
check("the transport order puts Immediate first, then Delayed, then Minor", pileup.order.map((e) => `${e.id}:${e.tag}`).join() === "red:immediate,yellow:delayed,green:minor");
check("the scene lines name each casualty in transport order", pileup.lines[0] === "3 casualties at the scene: 1 Immediate, 1 Delayed, 1 Minor."
  && pileup.lines[1] === "Transport order: 1. the pinned driver (Immediate), 2. the back-seat passenger (Delayed), 3. the second car's driver (Minor).", pileup.lines.join(" | "));
const pair = sceneBoard(SCEN.stabbingPair);
check("the two-patient stabbing scenario also boards a scene", pair?.total === 2 && pair.byTag.immediate === 1 && pair.byTag.minor === 1
  && pair.order[0].id === "vic" && pair.order[1].id === "other");
check("a single-patient call has no scene board", sceneBoard(SCEN.od) === null && sceneBoard(null) === null && sceneBoard(SCEN.mciPileup, { title: "x" })?.title === "x");
const raw = { scen: "mciPileup", title: "Pileup", grade: "A", score: 91 };
const wrapped = withSceneBoard(raw, SCEN[SCEN.mciPileup ? "mciPileup" : "od"]);
check("withSceneBoard keeps the call result and adds the board", wrapped !== raw && wrapped.grade === "A" && wrapped.score === 91 && wrapped.mci?.total === 3);
check("withSceneBoard leaves a single-patient result as it is", withSceneBoard(raw, SCEN.od) === raw && withSceneBoard(null, SCEN.mciPileup) === null && withSceneBoard(raw, undefined) === raw);
check("scene ids match the call results: mciPileup and stabbingPair exist in SCEN", SCEN.mciPileup?.patients?.length === 3 && SCEN.stabbingPair?.patients?.length === 2);

// ---- Text rules: no em dashes in player-facing MCI text, no protected imports ----
const mciFiles = readdirSync(new URL("../mci/", import.meta.url)).filter((f) => f.endsWith(".js"));
const EM = "\u2014";
const dashes = [...mciFiles.map((f) => `mci/${f}`), "dispatch/ui/MciPanel.jsx", "dispatch/ui/MciCasualties.jsx", "dispatch/ui/mci.css", "incident/domains/mci.js", "incident/domains/casualties.js"]
  .filter((rel) => read(`../${rel}`).includes(EM));
check("no em dashes in the MCI modules, desk or incident domains", dashes.length === 0, dashes.join(", "));
const forbidden = ["physio/", "physiology.js", "ecg.js", "twelveLead", "data/drugs.js", "data/procedures.js", "game/call3d.js", "App.jsx"];
const importRe = /from\s+["']([^"']+)["']/g;
const mciImports = [];
for (const f of mciFiles) for (const m of read(`../mci/${f}`).matchAll(importRe)) mciImports.push(`${f} -> ${m[1]}`);
check("every MCI module imports only sibling MCI modules", mciImports.every((s) => /^[a-zA-Z]+\.js -> \.\/[a-zA-Z]+\.js$/.test(s)), mciImports.join("; "));
check("the MCI modules never import protected or large engine files", mciImports.every((s) => !forbidden.some((p) => s.includes(p))));
const uiImports = [...panel.matchAll(importRe), ...casualties.matchAll(importRe)].map((m) => m[1]);
check("the desk imports only React, its CSS, MCI modules and the shared view", uiImports.every((s) => s === "react" || s === "./mci.css" || s === "./view.js" || s === "./MciCasualties.jsx" || /^\.\.\/\.\.\/mci\/[a-zA-Z]+\.js$/.test(s)), uiImports.join(", "));
check("the desk stylesheet has rules for the overlay and the grid", css.includes(".dx-mci-overlay") && css.includes(".dx-mci-grid") && css.includes(".dx-mci-tagbtn") && css.includes("@media"));

// ---- Keyboard and screen reader basics on the desk ----
const jsx = panel + casualties;
const buttons = [...jsx.matchAll(/<button\b([^>]*)>/g)].map((m) => m[1]);
check("every button on the desk has an explicit type", buttons.length >= 12 && buttons.every((b) => /type="(button|submit)"/.test(b)), `${buttons.length} buttons`);
check("every tag button and mode button says whether it is pressed", jsx.includes("aria-pressed={r.tag === k}") && jsx.includes("aria-pressed={board.command.mode === mode}") && jsx.includes("aria-pressed={on}"));
check("inputs and selects carry labels or aria-labels", [...jsx.matchAll(/<(?:input|select)\b([^>]*)>/g)].every((m) => /aria-label=/.test(m[1]) || /id=\{?`?mci-role/.test(m[1])));
check("the desk reports command errors in a status line", panel.includes("role=\"status\"") && panel.includes("setErr(e.message"));
check("the desk shows the board lines, objectives, loading order, missing people and the after-action report",
  panel.includes("boardLines(board)") && panel.includes("board.objectives.map") && panel.includes("mci.demobilize") && panel.includes("report.text")
  && casualties.includes("mci.load(next.casualtyId") && casualties.includes("mci.tag(r.id") && casualties.includes("mci.reportMissing") && casualties.includes("mci.reunite("));

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
