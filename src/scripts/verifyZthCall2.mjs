// Zero-To-Hero call fixes, round 2: manual BP, unmeasured SpO2, fumble, sprained ankle.
// Pure helpers are tested directly; App.jsx cannot be imported in node, so its
// wiring to those helpers is checked on the source text.
import { readFileSync } from "node:fs";
import { ankleFinding, ankleFindingVisible, iceOffered, ANKLE_FINDING_TEXT } from "../campaign/ankle.js";
import {
  PROC_ACTS, bpMinigameSite, bpAttemptsKey, bpMinigamePat, manualBpResult, debriefVitalRows, shownSandboxBands,
  OVERVIEW_LOG_KINDS, zthMishap, doneAfterBusy, ZTH_FUMBLE_LINE, ZTH_STUMBLE_LINE, SPO2_KEY,
} from "../actions.js";
import { lifeActionHidden } from "../campaign/lifeCall.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const app = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
const count = (needle) => app.split(needle).length - 1;

// ── 1. Manual BP ────────────────────────────────────────────────────────────
const cuff = { bpcuff: { at: 0 } };
ok(bpMinigameSite({ id: "bpR", region: "armR" }, cuff) === "armR", "bpR with a cuff opens the minigame on the right arm");
ok(bpMinigameSite({ id: "bpL", region: "armL" }, cuff) === "armL", "bpL with a cuff opens it on the left arm");
ok(bpMinigameSite({ id: "manualBP", region: "armR" }, cuff) === "armR", "manualBP with a cuff still opens it");
ok(bpMinigameSite({ id: "bpR", region: "armR" }, {}) === null && bpMinigameSite({ id: "bpL", region: "armL" }, undefined) === null,
  "no cuff: bpR/bpL fall through to their normal run()");
ok(bpMinigameSite({ id: "bpL", region: "armL", _skipMinigame: true }, cuff) === null, "_skipMinigame re-entry does not reopen it");
ok(bpMinigameSite({ id: "radR", region: "armR" }, cuff) === null && bpMinigameSite({ id: "autoBP", region: "armR" }, cuff) === null,
  "other actions (radial pulse, autoBP) are not gated");
ok(bpAttemptsKey("armL") === "bp@armL", "attempts key has the bp@site shape");
ok(app.includes("const key=`${mg.kind}@${mg.site}`;"), "a missed attempt is written under `${mg.kind}@${mg.site}` (bp@site for kind bp)");
ok(app.includes("bpMinigameSite(a,s.devices)") && app.includes("[bpAttemptsKey(bpSite)]"), "start() uses the BP gate and its attempts key");
ok(!app.includes("`manualBP@${a.region}`"), "the old manualBP@ attempts key (never written by a miss) is gone");

const real = Object.freeze({ consciousness: "awake", vitals: () => ({ sbp: 132, dbp: 84, sbpL: 104, hr: 90, spo2: 97, rr: 18 }) });
const lp = bpMinigamePat(real, "bpL");
const lv = lp.vitals();
ok(lv.sbp === 104 && lv.dbp === Math.round(104 * 0.62), "bpL wrapper reports the left-arm pressure, as bpL.run does");
ok(lv.hr === 90 && lv.spo2 === 97 && lv.rr === 18 && lp.consciousness === "awake", "wrapper keeps what MinigameVitalsStrip reads");
ok(real.vitals().sbp === 132, "wrapper does not change the patient (frozen object, true right-arm value intact)");
ok(bpMinigamePat(real, "bpR") === real && bpMinigamePat(real, "manualBP") === real, "right arm and manualBP get the patient itself");
ok(app.includes("pat={bpMinigamePat(g.patient,g.accessMinigame.action?.id)}"), "BpMinigame render uses the wrapper");

const rL = manualBpResult("bpL", 110, 70, {});
ok(rL.meas["BP (L)"] === "110/70" && !rL.meas["BP (R)"], "bpL result is recorded under BP (L) with the marked numbers");
const rR = manualBpResult("bpR", 128, 80, {});
ok(rR.meas["BP (R)"] === "128/80" && !rR.meas["BP (L)"], "bpR result is recorded under BP (R)");
ok(manualBpResult("manualBP", 120, 78, {}).meas["BP (R)"] === "120/78", "manualBP still records BP (R)");
const diff = manualBpResult("bpL", 100, 62, { "BP (R)": { value: "130/80", at: 1 } });
ok(diff.evid === "Systolic differential of 30 mmHg between arms." && diff.find === "BP differential 30 mmHg." && diff.kind === "warn",
  "an arm-to-arm difference of 20+ from the two recorded readings gives the differential lines");
const near = manualBpResult("bpL", 120, 75, { "BP (R)": { value: "130/80", at: 1 } });
ok(!near.evid && near.kind === "obs", "a 10 mmHg difference does not");
ok(!manualBpResult("bpR", 100, 60, { "BP (R)": { value: "140/90", at: 1 } }).evid, "the same arm on record is not a differential");
ok(app.includes("apply(m,manualBpResult(mg.action.id,sbp,dbp,s.vitals))") && app.includes("if(PROCS[mg.action.id]) giveDose(m,{id:mg.action.id,at:s.t});"),
  "the bp result handler uses the measured arm and the action's own id");
ok(!app.includes('giveDose(m,{id:"manualBP",at:s.t})'), "the hard-coded manualBP dose is gone");

// ── 2. SpO2 never measured ──────────────────────────────────────────────────
const measured = { [SPO2_KEY]: { value: "97%", at: 3 } };
ok(debriefVitalRows({}).indexOf(SPO2_KEY) === -1 && debriefVitalRows({}).length === 6, "never measured: no SpO2 row, other rows kept");
ok(debriefVitalRows(measured).includes(SPO2_KEY) && debriefVitalRows(measured).length === 7, "measured: SpO2 row shown");
ok(!debriefVitalRows({ "SpO2": { value: "97%" } }).includes(SPO2_KEY), "a plain-2 key is not the subscript SpO₂ key");
const bands = [["HR", true], [SPO2_KEY, false], ["RR", true]];
ok(shownSandboxBands(bands, {}).length === 2 && !shownSandboxBands(bands, {}).some(([k]) => k === SPO2_KEY),
  "never measured: SpO2 band dropped from the shown bands");
ok(shownSandboxBands(bands, measured) === bands, "measured: every band shown");
ok(app.includes("const ROWS=debriefVitalRows(g.vitals);"), "debrief radio report uses the measured-only rows");
ok(app.includes("const shown=shownSandboxBands(bands,g.vitals);") &&
  app.includes("stab=Math.round(50+50*(inBand/total))") &&
  app.includes("const gaps=ROWS.filter(k=>!g.vitals[k]).length;"),
  "sandbox: shown bands filtered, stab and practice computed from the full lists as before");
ok(!/blank=\(\)=>\(\{[^\n]*spo2Measured/.test(app), "no unused spo2Measured state field");

// ── 3. Fumble / stumble ─────────────────────────────────────────────────────
const fum = zthMishap(false, true), stu = zthMishap(true, false);
ok(fum.say === "Your hands aren't quite there yet. That didn't land the way you meant to.", "fumble line text");
ok(stu.say === ZTH_STUMBLE_LINE && !ZTH_STUMBLE_LINE.includes("—") && !ZTH_FUMBLE_LINE.includes("—"), "no em dash in either line");
ok(!OVERVIEW_LOG_KINDS.includes(fum.kind) && !OVERVIEW_LOG_KINDS.includes(stu.kind) && fum.kind === "you", "mishap lines never reach the Overview");
ok(zthMishap(false, false) === null, "no mishap, no line");
ok(app.includes("OVERVIEW_LOG_KINDS.includes(entry.kind)") && app.includes('["you","good","proc","splint"].includes(entry.kind)'),
  "Overview filter uses OVERVIEW_LOG_KINDS and the activity log includes kind you");
ok(app.includes("const mishap=zthMishap(stumbled,fumbled);") && !app.includes("that didn't land the way you meant to.\",kind:\"warn\""),
  "start() uses zthMishap, the warn-kind fumble is gone");
const fresh = doneAfterBusy({ "shoe@legR": { at: 5 }, other: { at: 1 } }, { doneKey: "shoe@legR", mishap: true, prevDone: null }, 10);
ok(!("shoe@legR" in fresh) && fresh.other.at === 1, "fumbled first attempt: done key removed, others untouched");
const kept = doneAfterBusy({ bpR: { at: 50 } }, { doneKey: "bpR", mishap: true, prevDone: { at: 20 } }, 60);
ok(kept.bpR.at === 20, "fumbled repeat: the entry that existed before the attempt is restored");
const landed = doneAfterBusy({ "shoe@legR": { at: 5 } }, { doneKey: "shoe@legR", mishap: false, prevDone: null }, 10);
ok(landed["shoe@legR"].at === 10, "a landed action stays done, re-stamped at completion");
// The timer resolution moved to src/call/hands.js (shared with the 3D call); App.jsx runs it in its tick.
const handsSrc = readFileSync(new URL("../call/hands.js", import.meta.url), "utf8");
ok(handsSrc.includes("if(dk) n.done=doneAfterBusy(n.done,ended,n.t);") && app.includes("handsTick(n,dt,physio,{apply})") && app.includes("mishap:!!mishap,prevDone:s.done[a.doneKey||a.id]||null"),
  "busy carries mishap/prevDone and the timer resolution uses doneAfterBusy");

// ── 4. minorSprain ──────────────────────────────────────────────────────────
ok(ankleFinding("minorSprain", "legR")?.text === ANKLE_FINDING_TEXT, "string condition + legR gives the finding");
ok(ankleFinding(["fall", "minorSprain"], "legR")?.text === ANKLE_FINDING_TEXT, "array condition + legR gives the finding");
ok(ankleFinding("minorSprain", "legL") === null && ankleFinding("minorSprain", "torso") === null, "other regions: null");
ok(ankleFinding("fall", "legR") === null && ankleFinding(["fall"], "legR") === null && ankleFinding(undefined, "legR") === null,
  "other conditions: null");
ok(/swelling/i.test(ANKLE_FINDING_TEXT) && /outside of the right ankle/.test(ANKLE_FINDING_TEXT) && /bearing weight/.test(ANKLE_FINDING_TEXT)
  && /no open wound/i.test(ANKLE_FINDING_TEXT) && !ANKLE_FINDING_TEXT.includes("—"), "finding text: observation only, no em dash");
ok(SCEN.minorSprain?.condition === "minorSprain", "the scenario still declares condition minorSprain");
ok(ankleFindingVisible("minorSprain", "legR", { legR: 1 }, { legR: 1 })?.text === ANKLE_FINDING_TEXT, "exposed leg, shoe off: visible");
ok(ankleFindingVisible("minorSprain", "legR", { legR: 0 }, { legR: 1 }) === null, "covered leg: not visible");
ok(ankleFindingVisible("minorSprain", "legR", { legR: 1 }, { legR: 0 }) === null, "shoe still on: not visible");
ok(ankleFindingVisible("fall", "legR", { legR: 1 }, { legR: 1 }) === null, "other condition: not visible");
ok(iceOffered("minorSprain", { legR: 1 }, { legR: 1 }) === true, "ice offered for the visible sprained ankle");
ok(!iceOffered("minorSprain", { legR: 0 }, { legR: 1 }) && !iceOffered("minorSprain", { legR: 1 }, { legR: 0 })
  && !iceOffered("chest", { legR: 1 }, { legR: 1 }), "ice hidden: leg covered, shoe on, or another condition");
ok(count("ankleFindingVisible(") === 4, "finding wired into the expose reveal, shoe removal, overviewRegion and DONE panel");
ok(app.includes("{!!g.exposed?.[g.region]&&!wound&&<div") && app.includes("{ankle?ankle.text:\"No visible injury.\"}"),
  "DONE panel keeps the exposure guard and swaps the text");
ok(app.includes(':selectedAnkle?[{text:selectedAnkle.text,tone:"warn"}]\n      :g.exposed?.[g.region]?[{text:"No visible injury.",tone:"ok"}]:[]),'),
  "overviewRegion: finding, else No visible injury only when exposed");
ok(app.includes("SC&&iceOffered(SC.condition,g.exposed,g.shoesOff)") && app.includes("...shoeActs(),...iceActs(),"),
  "ice action is gated by iceOffered and included in acts()");
ok(/id:"ice_legR",region:"legR",tab:"procedures",once:1,doneKey:"ice@legR",\s*label:"Ice pack on the right ankle",[^\n]*cost:5,lvl:0,\s*run:\(\)=>\(\{say:/.test(app),
  "ice action shape: legR, procedures tab, once, lvl 0, short cost, run returns a log line only");
ok(!/ice:\{/.test(readFileSync(new URL("../data/procedures.js", import.meta.url), "utf8")) && !PROC_ACTS.some((p) => p.id === "ice"),
  "ice is not a PROCS dose");
ok(PROC_ACTS.filter((p) => p.id === "splint" && p.region === "legR").length === 1, "exactly one right-leg splint action");
const lifeG = { lifeCallActive: 1, patient: { activeBleedRate: 0 } };
ok(!lifeActionHidden(lifeG, "splint", 1) && !lifeActionHidden(lifeG, "ice_legR", 0), "splint and ice are not hidden on a life call");
ok(lifeActionHidden(lifeG, "tq", 1), "control: tourniquet is hidden with no bleed");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
