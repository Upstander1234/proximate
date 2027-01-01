// verifyDeskCall3d.mjs: a desk call handed to 3D AI crews (W149). Pure checks on the plan and
// the outcome mapped back to the desk, plus source wiring that the incident record offers
// "Take in 3D", the overlay starts the 3D call, and the desk sees a note and close.
// No protected imports and no browser.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  deskCallBlock, planDeskCall3d, guessScen, deskOutcomeText, deskOutcomePatch, deskCall3dLine,
} from "../dispatch/deskCall3d.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const incident = (over = {}) => ({
  id: "inc-1", status: "open", address: "house-1", type: "medical",
  reported: { complaint: { value: "Chest pain" }, type: { value: "medical" } },
  calls: ["c-1"], units: [], ...over,
});

// ---- plan --------------------------------------------------------------------------------------
{
  check("a closed incident cannot be taken into 3D", /closed/i.test(deskCallBlock(incident({ status: "closed" })) ?? ""));
  check("an incident without an address is blocked", /address/i.test(deskCallBlock(incident({ address: null })) ?? ""));
  check("an open incident is clear to take into 3D", deskCallBlock(incident()) === null);

  const plan = planDeskCall3d(incident(), { scen: "chest", hour: 14.5 });
  check("the plan carries the scenario, address, type and complaint", plan.scen === "chest" && plan.address === "house-1" && plan.type === "medical" && plan.complaint === "Chest pain");
  check("the 3D params carry scenario, hour, desk flag and address", plan.params.scen === "chest" && plan.params.hour === "14.5" && plan.params.desk === "1" && plan.params.at === "house-1");
  const guessed = planDeskCall3d(incident({ reported: { complaint: { value: "Not breathing well" } } }));
  check("without a truth scenario it picks one from the reported complaint", guessed.scen === "resp");
  check("overdose wording picks the overdose scenario", guessScen("overdose", "found unresponsive") === "od");
  check("a chest complaint picks the chest scenario", guessScen("sick", "chest pressure") === "chest");
  let threw = false;
  try { planDeskCall3d(incident({ status: "closed" })); } catch { threw = true; }
  check("planning a closed incident throws a plain error", threw);
}

// ---- outcome ----------------------------------------------------------------------------------
{
  const good = { scen: "chest", title: "Chest pain", correct: true, died: false, handoff: true, impression: "ACS", destination: "Northwood General" };
  const text = deskOutcomeText(good, { addressName: "12 Oak St" });
  check("the outcome note names the address, title and result", /12 Oak St/.test(text) && /Chest pain/.test(text) && /completed/.test(text));
  check("the outcome patch closes a correct call as completed", deskOutcomePatch(good).close === "Completed" && /completed/.test(deskOutcomePatch(good).note));
  const dead = deskOutcomePatch({ title: "OD", correct: false, died: true });
  check("a death is closed as patient refused on the desk and noted", dead.close === "Patient refused" && /did not survive/.test(dead.note));
  const wrong = deskOutcomePatch({ title: "Fall", correct: false, died: false });
  check("an incomplete call closes as no patient found", wrong.close === "No patient found");
  check("leaving early gives a plain note and no close", deskOutcomePatch(null).close === null && /left before it finished/.test(deskOutcomeText(null)));
  check("outcome lines have no em dash or queue number", [text, deskOutcomeText(null), dead.note, wrong.note].every((t) => !/\u2014|\bW\d{2,}\b/.test(t)));
  check("the record line shows starting, running and done", /Opening/.test(deskCall3dLine({ phase: "starting" })) && /In 3D/.test(deskCall3dLine({ phase: "running", title: "Fall" })) && deskCall3dLine({ phase: "done", text: "closed" }) === "closed");
}

// ---- wiring ------------------------------------------------------------------------------------
{
  const center = src("src/dispatch/ui/DispatchCenter.jsx");
  const panels = src("src/dispatch/ui/panels.jsx");
  const overlay = src("src/dispatch/ui/DeskCall3d.jsx");
  const bridge = src("src/dispatch/deskCall3d.js");
  check("the incident record has a Take in 3D button", panels.includes("Take in 3D") && panels.includes("onTake3d"));
  check("the dispatch center passes the action to the incident record", /<IncidentRecord[^>]*onTake3d=\{take3d\}/.test(center));
  check("the dispatch center opens the 3D overlay lazily", center.includes('import("./DeskCall3d.jsx")') && center.includes("<DeskCall3d"));
  check("the overlay starts the real 3D call with the planned params", overlay.includes("startCall3d") && overlay.includes("params: plan.params"));
  check("the overlay does not claim any crew: every crew stays AI", !/crews\.claim|from .*radio|createCallRadio/.test(overlay));
  check("the desk pauses its clock while 3D is open", /if \(!desk3dRef\.current\) shift\.step/.test(center));
  check("the outcome is written back as a desk note and close", /dispatch\/deskCall3d/.test(center) || bridge.includes("deskOutcomePatch"));
  check("the dispatch center imports the bridge rules", center.includes("deskCall3d.js") && center.includes("deskOutcomePatch") && center.includes("deskOutcomeText"));
  check("finishing 3D notes and closes the incident on the desk", /d\.note\(open\.incidentId/.test(center) && /d\.close\(open\.incidentId/.test(center));
  const files = ["src/dispatch/deskCall3d.js", "src/dispatch/ui/DeskCall3d.jsx", "src/dispatch/ui/DispatchCenter.jsx", "src/dispatch/ui/panels.jsx"];
  check("desk-to-3D wiring has no protected imports", files.every((f) => !/physiology|physio\/|ecg|twelveLead|data\/drugs|data\/procedures/.test(src(f))));
  const newFiles = ["src/dispatch/deskCall3d.js", "src/dispatch/ui/DeskCall3d.jsx"];
  check("new desk-3D text has no em dash or queue number", newFiles.every((f) => !/\u2014|\bW\d{2,}\b/.test(src(f))));
}

console.log(`verifyDeskCall3d: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
