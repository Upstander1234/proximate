// Display and log rules (src/displayRules.js) and the app's wiring to them.
import { readFileSync, readdirSync } from "node:fs";
import { measuredChips, printoutVitals, printoutSpo2Text, vitalRowLabel, missingVitalText,
  monitorStatus, missLine, shockResultLine, callInProgress, CALL_PHASES } from "../displayRules.js";
import { DEVICES } from "../devices.js";
import { SCEN } from "../data/scenarios.js";
import { HOSPITAL_TYPES } from "../data/hospitals.js";
import { OVERVIEW_LOG_KINDS } from "../actions.js";

let pass = 0, fail = 0;
const ok = (cond, label) => { if (cond) pass++; else fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${label}`); };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// chips
const by = (cs, k) => cs.find((c) => c.key === k);
const none = measuredChips({}, 500);
ok(none.length === 3 && none.every((c) => c.value === "-" && !c.alarm && !c.stale), "nothing measured: dashes, no alarm");
ok(!none.some((c) => c.key === "LOC" || c.key === "PR"), "no LOC chip, no PR chip without a reading");
const fresh = measuredChips({ "SpO₂": { value: "84%", at: 490 }, HR: { value: "88", at: 490 } }, 500);
ok(by(fresh, "SpO₂").value === "84%" && by(fresh, "SpO₂").alarm && !by(fresh, "SpO₂").stale, "measured low SpO2 shows and alarms");
ok(by(fresh, "HR").value === "88" && !by(fresh, "HR").alarm && by(fresh, "RR").value === "-", "normal HR shows quietly, RR still dashes");
const old = measuredChips({ HR: { value: "160", at: 100 } }, 500);
ok(by(old, "HR").stale && !by(old, "HR").alarm, "old reading is marked stale and does not alarm");
const pr = measuredChips({ PR: { value: "74", at: 500 } }, 500);
ok(by(pr, "PR").label === "PR (pulse ox)" && by(pr, "PR").value === "74" && by(pr, "HR").value === "-", "PR is never shown as HR");

// vitals panel
ok(vitalRowLabel("PR") === "PR (pulse ox)" && vitalRowLabel("HR") === "HR", "PR row label");
const onlyPr = { PR: { value: "74", at: 1 } };
ok(missingVitalText("HR", onlyPr, false) === "no ECG leads", "HR row says no ECG leads when only PR exists");
ok(missingVitalText("HR", onlyPr, true) !== "no ECG leads" && missingVitalText("HR", {}, false) !== "no ECG leads"
  && missingVitalText("RR", onlyPr, false) !== "no ECG leads", "and not with leads on, without PR, or on another row");

// printout
const p0 = printoutVitals({});
ok(p0.bp === null && p0.spo2 === null && printoutSpo2Text(p0.spo2) === "-", "unmeasured BP/SpO2 are null and print as a bare dash");
const p1 = printoutVitals({ "BP (R)": { value: "110/70", at: 5 }, "BP (L)": { value: "118/76", at: 9 }, "SpO₂": { value: "97%", at: 3 } });
ok(p1.bp === "118/76" && p1.spo2 === "97%", "newest measured BP and SpO2 pass through");
ok(printoutSpo2Text("97%") === "97%" && printoutSpo2Text(97) === "97%", "exactly one percent sign");

// monitor header and body
const m0 = monitorStatus([], DEVICES);
ok(m0.header === "NOTHING ATTACHED" && m0.emptyText.startsWith("Nothing is on the patient"), "nothing attached");
const m1 = monitorStatus(["bpcuff"], DEVICES);
ok(m1.header === "1 ATTACHED" && m1.emptyText === "BP cuff attached. No waveform from this device.", "cuff only");
const m2 = monitorStatus(["pulseox"], DEVICES);
ok(m2.header === "1 ATTACHED" && !m2.emptyText.includes("Nothing is on"), "pulse ox counts and never reads as nothing");

// miss line, and the busy completion adds nothing
ok(missLine("iv") === "IV attempt missed." && missLine("iv", "x", "Blew the vein.") === "Blew the vein.", "IV fallback and detail");
ok(!/IV/.test(missLine("ett", "Intubate")) && missLine("ett", "Intubate").includes("Intubate"), "non-IV fallback does not say IV");

// shocks
ok(OVERVIEW_LOG_KINDS.includes("obs") && shockResultLine("cardiovert", 100) === "Synchronized shock delivered at 100 J.", "cardioversion line with energy");
ok(shockResultLine("defib", 200).includes("200 J") && shockResultLine("aedShock").includes("delivered"), "defib and AED lines");
ok(!["cardiovert", "defib", "aedShock"].some((id) => /convert|sinus|—/i.test(shockResultLine(id, 100))), "no conversion claim, no em dash");
ok(shockResultLine("aedAnalyze") === null && shockResultLine("pacing") === null, "no delivery claim for other actions");

// reload predicate
ok(CALL_PHASES.every(callInProgress) && ["kit", "response", "approach", "scene", "transport", "arrived", "debrief"].every(callInProgress), "true in each call phase");
ok(!["title", "mode", "station", "cat", "shiftSummary", "boot", undefined].some(callInProgress), "false at the menus");

// data
ok(!/monitor/i.test(SCEN.electricalStorm.impression) && /pulse back/.test(SCEN.electricalStorm.impression), "CARD-046 impression claims no monitor");
ok(HOSPITAL_TYPES.trauma.name === "Trauma Center", "neutral trauma heading");

// wiring
const app = read("App.jsx");
const imp = (app.match(/import \{([^}]*)\} from "\.\/displayRules\.js";/) || [])[1] || "";
for (const fn of ["printoutVitals", "vitalRowLabel", "missingVitalText", "monitorStatus", "missLine", "shockResultLine"])
  ok(imp.includes(fn) && app.split(`${fn}(`).length > 1, `App.jsx imports and calls ${fn}`);
ok(/<MeasuredContext\.Provider value=\{\{vitals:g\.vitals,t:g\.t\}\}>/.test(app), "App provides the measured record");
const strip = read("components/MinigameVitalsStrip.jsx");
ok(strip.includes("measuredChips(") && strip.includes("useContext(MeasuredContext)") && !strip.includes(".vitals()"), "strip reads only measured values");
const users = readdirSync(new URL("../components", import.meta.url)).filter((f) => read(`components/${f}`).includes("<MinigameVitalsStrip"));
ok(users.length > 10, "minigames still render the strip");
ok(!app.includes("Math.round(a.cost)}s") && !app.includes("${dur}s"), "no durations on buttons");
ok(app.includes('data-tutorial-id="busy-timer"') && app.includes("{Math.ceil(g.busy.left)}s"), "running countdown kept");
ok(app.includes("minHeight:92"), "busy bar slot is reserved");
ok(!app.includes('"Missed — reposition') && app.includes("fn:()=>null,commit:false}"), "miss completion adds no second line");
ok(!app.includes("bp:`${pv.sbp}"), "12-lead no longer takes live BP");
ok(app.includes("SCEN[selected].dispatch?.[0]") && !app.includes("SCEN[selected].impression"), "picker shows dispatch only");
ok(read("components/AiReadyNotice.jsx").includes("{!callInProgress(phase) && (") && read("components/Shell.jsx").includes("<AiReadyNotice phase={g?.phase}/>"), "Refresh Now is gated on phase");
ok(read("components/TwelveLeadPrint.jsx").includes("printoutSpo2Text(info.spo2)"), "printout uses the helper");
ok(read("components/MonitorScreenMinigame.jsx").includes("{ energyJ: energy }") && app.includes("_energyJ:detail.energyJ"), "cardioversion energy reaches the log");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
