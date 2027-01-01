// verifySupervisor.mjs: the supervisor who sometimes rides along to evaluate the shift (W358).
//   node src/scripts/verifySupervisor.mjs
import { readFileSync } from "node:fs";
import { SUPERVISOR_ROLE, supervisorOffer, supervisorIntro, supervisorNote, supervisorEvaluation, supervisorShiftEvaluation } from "../sim3d/call/supervisor.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(s);

const offers = Array.from({ length: 80 }, (_, seed) => supervisorOffer(seed));
check("a supervisor rides along on some shifts and not others", offers.some(Boolean) && offers.some((o) => o === null));
check("the same seed offers the same supervisor", supervisorOffer(12)?.id === supervisorOffer(12)?.id);
check("the supervisor is a separate role and sits up front", SUPERVISOR_ROLE.id === "supervisor" && SUPERVISOR_ROLE.front === true && SUPERVISOR_ROLE.id !== "student");
check("the station line says they sit up front and give no care", /sits? up front/.test(supervisorIntro(SUPERVISOR_ROLE)) && /no part in patient care/.test(supervisorIntro(SUPERVISOR_ROLE)) && noDash(supervisorIntro(SUPERVISOR_ROLE)));
check("no supervisor starts no line", supervisorIntro(null) === null && supervisorNote(null) === null);
check("the note says they watched and gave no patient care", /watched the call/.test(supervisorNote()) && /no patient care/.test(supervisorNote()) && noDash(supervisorNote()));

const stable = { hr: 88, sbp: 128, spo2: 97, rr: 16, rhythm: "sinus" };
const call = (o = {}) => ({ scen: "od", title: "Maria Lopez", complaint: "found unresponsive", kind: "ems", impression: "opioid", correct: true,
  died: false, vitals: stable, measured: ["pr", "bp", "spo2"], handoff: true, findings: 4,
  treatments: ["naloxone_in", "o2_cannula"], treatmentRefusals: ["a needle"], bayAsked: { asked: 2, unanswered: 0 },
  stuck: [], radio: { score: 100, via: "typed" }, chart: { score: 100 }, ...o });

const ev = supervisorEvaluation(call());
check("the evaluation has the four parts, a grade and a signature", ev.lines.length === 6
  && /^Scene safety:/.test(ev.lines[0]) && /^Patient contact:/.test(ev.lines[1])
  && /^Treatment choices:/.test(ev.lines[2]) && /^Transport:/.test(ev.lines[3])
  && /^Grade: [A-F]\.$/.test(ev.lines[4]) && ev.lines[5] === "Signed, your supervisor.");
check("the evaluation is built from the call's real record", /no exposures/.test(ev.lines[0]) && /pulse, blood pressure and oxygen saturation/.test(ev.lines[1])
  && /naloxone/.test(ev.lines[2]) && /oxygen/.test(ev.lines[2]) && /refused a needle/.test(ev.lines[2])
  && /handed over/.test(ev.lines[3]));
check("an exposure and an unanswered question show in the lines", (() => {
  const bad = supervisorEvaluation(call({ stuck: [{ what: "cut", gloved: false, washed: true, reported: false }], bayAsked: { asked: 2, unanswered: 1 }, correct: false }));
  return /cut on broken glass/.test(bad.lines[0]) && /question unanswered/.test(bad.lines[3]) && /did not match/.test(bad.lines[2]);
})());
check("the evaluation and grade have no em dash", ev.lines.every(noDash) && noDash(ev.text));
check("a call that ends on scene says so", /refused transport/.test(supervisorEvaluation(call({ handoff: false, disposition: "refused", kind: "ems" })).lines[3]));
check("no supervisor watched means no end-of-shift evaluation", supervisorShiftEvaluation([call()]) === null);
const watched = [call({ supervisor: ev, scen: "a" }), call({ supervisor: supervisorEvaluation(call({ scen: "b" })), scen: "b", correct: false, measured: ["pr"] })];
const shiftEv = supervisorShiftEvaluation(watched);
check("the end-of-shift evaluation covers every watched call", shiftEv && shiftEv.calls === 2 && /across 2 calls/.test(shiftEv.lines[0]) && /Grade: [A-F]\./.test(shiftEv.lines[4]) && shiftEv.lines[5] === "Signed, your supervisor.");
check("the end-of-shift lines are plain and signed", shiftEv.lines.every(noDash));

// Wiring: station seat, front seat partner fallback, call result, review, between-call and end-of-shift screens.
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const reviewSrc = readFileSync(new URL("../sim3d/call/transportUi.js", import.meta.url), "utf8");
const panelSrc = readFileSync(new URL("../sim3d/shift/shiftPanel.js", import.meta.url), "utf8");
const modeSrc = readFileSync(new URL("../sim3d/Sim3dMode.jsx", import.meta.url), "utf8");
check("the station announces and seats the supervisor using the front seat", /supervisorOffer\(SEED\)/.test(callSrc) && /seatSupervisor\(supervisorRole\)/.test(callSrc)
  && /spawnPerson\(scene, \{ \.\.\.randomLook\(mulberry32\(SEED \+ 503\)\), \.\.\.EMS_UNIFORM \}, \{ name: "supervisor" \}\)/.test(callSrc)
  && /const s = rideAlongSeat\(\);/.test(callSrc));
check("the partner moves to the back while the supervisor is up front and the player drives", /supervisorGuest && !partnerAtWheel \? "back"/.test(callSrc));
check("the call result carries the supervisor evaluation", /if \(supervisorGuest\) result\.supervisor = supervisorEvaluation\(result\);/.test(callSrc));
check("the call review gets the supervisor and prints the signed lines", /supervisor: \(\) => \(supervisorGuest \? callResult\(\)\?\.supervisor \?\? null : null\)/.test(callSrc)
  && /review\.supervisor\?\.text/.test(reviewSrc) && /Supervisor\\n\$\{review\.supervisor\.text\}/.test(reviewSrc));
check("the between-call and end-of-shift screens show the evaluation", /result\.supervisor\?\.text/.test(panelSrc) && /supervisorShiftEvaluation\(results\)/.test(panelSrc));
check("the end-of-shift screen is reached from the stored shift results", /s\.panel\.between\(shown, s\.results\.length,/.test(modeSrc) && /s\.panel\.summary\(s\.results/.test(modeSrc));

console.log(`verifySupervisor: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
