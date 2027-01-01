// verifyCallerLeave.mjs: a caller leaves the patient on some calls, is out of the room and out of
// earshot, cannot be asked questions, and comes back with an action and one line.
// Pure rules plus source wiring. Run: node src/scripts/verifyCallerLeave.mjs
import { readFileSync } from "node:fs";
import { callerLeavePlan, createCallerLeave, CALLER_LEAVE_REASONS } from "../sim3d/call/callerLeave.js";

let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- who leaves, how long, and why comes from the call's own scenario state --------------------
const dog = callerLeavePlan({ bystander: { label: "friend", room: "hall" }, dependent: "pet", dogLoose: true, callerAwayS: 18 });
ok(dog && dog.who === "friend" && dog.reason === "dog" && dog.seconds === 18, "the staged friend leaves to put the dog away for the staged time");
ok(dog.dogLoose === true && dog.doorLocked === false && /dog/.test(dog.leaveLine), "the loose dog comes from the scenario state");
const locked = callerLeavePlan({ bystander: { label: "family member" }, doorLocked: true });
ok(locked && locked.reason === "unlock" && locked.doorLocked === true && locked.seconds === CALLER_LEAVE_REASONS.unlock.seconds, "a locked door leaves the caller to unlock it for the reason's default time");
const clear = callerLeavePlan({ bystander: { label: "roommate" }, blockedWay: true, callerAwayS: 12 });
ok(clear && clear.reason === "clear" && clear.seconds === 12 && /clear a path/.test(clear.leaveLine), "a blocked way clears in the staged time");
ok(callerLeavePlan({ bystander: { label: "wife" } }) === null, "a caller with no reason stays with the patient");
ok(callerLeavePlan({ bystander: null, dogLoose: true }) === null, "no bystander means nobody leaves");
ok(callerLeavePlan({ bystander: { label: "friend" }, callerErrand: "unlock", doorLocked: true }).reason === "unlock", "a named errand can come from the staging row");
ok(/^[A-Z]/.test(dog.outOfRoomLine) && /out of the room/.test(dog.outOfRoomLine), "the ring line names them as out of the room");
ok(!/\u2014/.test([dog.leaveLine, dog.backLine, dog.action, dog.actionText, dog.returnText, dog.outOfRoomLine].join(" ")), "caller leave text has no em dash");

// ---- leave, stay away, come back ----------------------------------------------------------------
const clock = createCallerLeave(dog);
ok(clock.phase === "present" && clock.canAsk() && clock.present() && clock.ringLabel() === null, "before leaving the caller can be asked");
const out = clock.start(100);
ok(out && out.action === "leave" && out.away && out.line === dog.leaveLine && out.line.length > 0, "leaving is an action and one line");
ok(clock.away && !clock.canAsk() && !clock.present() && clock.phase === "away", "while away the player cannot ask them questions");
ok(clock.ringLabel() === dog.outOfRoomLine, "while away the ring says they are out of the room");
ok(clock.update(100 + dog.seconds - 1) === null && clock.away, "still away before the time is up");
ok(clock.start(110) === null, "a second errand cannot start while away");
const back = clock.update(100 + dog.seconds);
ok(back && back.action === "return" && !back.away && back.line === dog.backLine && /comes back into the room/.test(back.actionText), "the return is an action and one line");
ok(!clock.away && clock.canAsk() && clock.present() && clock.ringLabel() === null && clock.returned, "after the return the caller can be asked again");
ok(clock.update(100 + dog.seconds + 100) === null, "the return happens once");

// ---- wiring in the call and the live scenario rows ---------------------------------------------
const staging = read("../sim3d/call/scenario3d.js");
ok(/dogLoose: true/.test(staging) && /doorLocked: true/.test(staging) && /blockedWay: true/.test(staging), "some staged calls carry a caller errand in their own state");
const call3d = read("../sim3d/game/call3d.js");
ok(/callerLeavePlan/.test(call3d) && /createCallerLeave/.test(call3d) && /callerLeave\.start\(/.test(call3d) && /callerLeave\.update\(/.test(call3d), "call3d runs the caller leave and return");
ok(/patientRt\.family\.state\.away = true/.test(call3d) && /patientRt\.family\.state\.away = false/.test(call3d), "the family state is away while the caller is out");
ok(/callerAway\(\)/.test(call3d) && /callerLeave\.ringLabel\(\)/.test(call3d) && /out of the room\)/.test(call3d), "talk, hearing and the ring respect the caller being out");
ok(/kind: "callerLeave"/.test(call3d) && /kind: "callerReturn"/.test(call3d), "leaving and returning are recorded as actions");
const family = read("../sim3d/call/family.js");
ok(/away: false/.test(family) && /if \(state\.away\) return \{ say: null/.test(family), "the caller asks and reacts nothing while away");
const sceneUi = read("../sim3d/call/sceneUi.js");
ok(/runtime\.family\?\.state\?\.away/.test(sceneUi) && /out of the room/.test(sceneUi), "questioning an away caller fails visibly");
const mod = read("../sim3d/call/callerLeave.js");
ok(!/physio|patientRuntime|vitals|data\/drugs|data\/procedures/.test(mod), "the caller leave rules touch no physiology");

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
