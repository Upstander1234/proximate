// verifyFirstResponderHandover.mjs: police or fire who reach the patient before EMS.
// Pure Node checks for their own protocol and kit, their timing, the handover of what they did,
// when and what changed since, and the existing 3D call wiring. No physiology is imported.
// Run: node src/scripts/verifyFirstResponderHandover.mjs
import { readFileSync } from "node:fs";
import {
  RESPONDER_SERVICES, TREATMENTS, RESPONDER_ETA_S, FIRST_RESPONDER_LINES,
  canCarry, protocolFor, changesSince, clockText, createFirstResponderHandover,
} from "../sim3d/call/firstResponderHandover.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

// ---- protocol and kit -------------------------------------------------------------------------
ok("police carry naloxone and fire carry compressions, and nobody carries outside their kit",
  canCarry("police", "naloxone") && !canCarry("police", "cpr") && canCarry("fire", "cpr") && !canCarry("fire", "naloxone")
  && !canCarry("police", "shock") && !canCarry("ems", "naloxone"));
ok("protocol picks police naloxone for an overdose and fire compressions for a cardiac arrest",
  protocolFor({ key: "od", rng: () => 0.5 })[0]?.service === "police" && protocolFor({ key: "od", rng: () => 0.5 })[0]?.treatment === "naloxone"
  && protocolFor({ key: "respArrest", rng: () => 0.5 })[0]?.service === "fire" && protocolFor({ key: "respArrest", rng: () => 0.5 })[0]?.treatment === "cpr");
ok("a responder only plans when their own ETA is before the player's",
  protocolFor({ key: "od", playerEtaS: 60, rng: () => 0.5 }).length === 0
  && protocolFor({ key: "respArrest", playerEtaS: 70, rng: () => 0.5 }).length === 0
  && protocolFor({ key: "od", playerEtaS: 240, rng: () => 0.5 })[0].dueAt < protocolFor({ key: "od", playerEtaS: 240, rng: () => 0.5 })[0].actAt);
ok("the timing stays inside the short pre-arrival window", RESPONDER_ETA_S.police < 120 && RESPONDER_ETA_S.fire < 120);

// ---- police naloxone: what they did, when, and what changed since -----------------------------
const notes = [], records = [], treated = [];
let vitals = { breathing: "shallow", rate: "fast", awake: false, cyanosis: "mild" };
const police = createFirstResponderHandover({
  protocol: [{ service: "police", treatment: "naloxone", dueAt: 10, actAt: 16 }],
  note: (t) => notes.push(t), record: (kind, extra) => records.push({ kind, ...extra }),
  treat: (id, t) => { treated.push({ id, t }); vitals = { breathing: "normal", rate: "fast", awake: true, cyanosis: "none" }; },
  observe: () => ({ ...vitals }),
});
police.update(9);
ok("nobody has acted before they arrive", notes.length === 0 && treated.length === 0 && !police.handoverReady);
police.update(10);
ok("arrival is logged on its own timing", notes.length === 1 && /police officer is already/.test(notes[0]) && treated.length === 0);
police.update(16);
ok("the officer gives naloxone once at their protocol time",
  treated.length === 1 && treated[0].id === "naloxone" && treated[0].t === 16 && police.actions[0].at === 16
  && notes.some((line) => /gave naloxone/.test(line)));
const policeHand = police.handover();
ok("the handover says who did what, when, and what changed since",
  policeHand?.who === "police officer" && policeHand.actions[0].treatment === "naloxone"
  && /gave naloxone/i.test(policeHand.line) && /0:16/.test(policeHand.line) && /breathing again|woke up/i.test(policeHand.line)
  && /color came back|breathing again/i.test(policeHand.actions[0].whatChanged));
ok("the handover line passes the fact guard and has no em dash", noDash(policeHand.line) && truthfulLine(policeHand.line, {}).ok
  && noDash(policeHand.actions[0].whatChanged));
const taken = police.take(40);
ok("taking the handover happens once and is recorded", taken?.who === "police officer" && !police.handoverReady
  && police.take(41) === null && records.some((r) => r.kind === "firstResponderHandover" && r.at === 40));

// ---- fire compressions: repeated on their own clock, only in arrest ---------------------------
const fireNotes = [], fireTreated = [];
let arrest = false;
const fire = createFirstResponderHandover({
  protocol: [{ service: "fire", treatment: "cpr", dueAt: 20, actAt: 26 }],
  note: (t) => fireNotes.push(t), record: () => {},
  treat: (id, t) => fireTreated.push({ id, t }),
  observe: () => ({ breathing: arrest ? "none" : "agonal", rate: "slow", awake: false, cyanosis: "severe" }),
  arrestNow: () => arrest,
});
fire.update(20);
fire.update(26);
ok("fire does not start compressions on a patient who is not in cardiac arrest", fireTreated.length === 0 && !fire.handoverReady);
arrest = true;
fire.update(30);
fire.update(34);
fire.update(38);
ok("fire starts compressions in arrest and repeats them on the compression clock",
  fireTreated.length === 3 && fireTreated[0].id === "cpr" && fireTreated[0].t === 30 && fireTreated[1].t === 34 && fireTreated[2].t === 38);
const fireHand = fire.handover();
ok("the fire handover reports compressions and no change since", /fire crew/i.test(fireHand.who) && /started compressions/i.test(fireHand.line)
  && /Nothing has changed since/i.test(fireHand.actions[0].whatChanged) && /0:30/.test(fireHand.line));
ok("fire repeats use the module's own interval", TREATMENTS.cpr.repeatS === 4);

// ---- treatment outside the service's kit is refused, not given --------------------------------
const refusedNotes = [], refusedTreat = [];
const bad = createFirstResponderHandover({
  protocol: [{ service: "police", treatment: "cpr", dueAt: 1, actAt: 2 }],
  note: (t) => refusedNotes.push(t), record: () => {}, treat: (id) => refusedTreat.push(id),
});
bad.update(2);
ok("a service is never allowed to give treatment outside what it carries",
  refusedTreat.length === 0 && bad.state.refused.some((r) => r.service === "police" && r.treatment === "cpr") && !bad.handoverReady);

// ---- changes since, clock and player-facing text ----------------------------------------------
ok("changes since uses plain words only, with no readings or diagnosis",
  changesSince({ breathing: "none", awake: false }, { breathing: "normal", awake: true }).includes("breathing again")
  && changesSince({ breathing: "none" }, { breathing: "none" }).includes("Nothing has changed")
  && changesSince(null, {}).includes("could not tell")
  && !/\d|mmhg|spo2|diagnos/i.test(changesSince({ breathing: "none", awake: false }, { breathing: "normal", awake: true })));
ok("clock text is minutes and seconds", clockText(0) === "0:00" && clockText(76) === "1:16");
ok("the handover lines are plain and pass the fact guard",
  FIRST_RESPONDER_LINES.every((line) => noDash(line) && truthfulLine(line, {}).ok));
ok("the services are exactly police and fire", Object.keys(RESPONDER_SERVICES).sort().join(",") === "fire,police");

// ---- wired into the existing 3D call ----------------------------------------------------------
const call3d = read("../sim3d/game/call3d.js"), module = read("../sim3d/call/firstResponderHandover.js");
ok("the call starts first responder protocol and steps it on the sim clock",
  call3d.includes("createFirstResponderHandover") && call3d.includes("firstResponder?.update(clock.simTime)")
  && call3d.includes("key: SCEN_KEY") && call3d.includes("playerEtaS: 240"));
ok("their treatment goes through the existing engine give path, not direct patient state",
  call3d.includes("treat: (id) => patientRt.give(id)") && call3d.includes("arrestNow") && call3d.includes("hasPulse(patientRt.vitals)"));
ok("the patient ring offers taking the handover and logs it", call3d.includes("first_responder_handover")
  && call3d.includes("Take the handover from the ${hand.who}") && call3d.includes("firstResponder.take(clock.simTime)"));
ok("the module writes no physiology and imports no physiology", !/^import\s/m.test(module) && !/from\s+["'][^"']*physio/i.test(module));
const features = read("../../FEATURES.md"), wishlist = read("../../WISHLIST.md");
ok("FEATURES.md records the handover and WISHLIST.md drops its line", features.includes("verifyFirstResponderHandover")
  && !wishlist.includes("Police or fire who got there first may have started CPR or given naloxone, and hand over what they did."));

console.log(`verifyFirstResponderHandover: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
