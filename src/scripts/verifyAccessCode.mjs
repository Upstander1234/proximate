// verifyAccessCode.mjs: buzzer/gate and lockbox codes from the caller, and the small elevator
// rule for a cot (call/sceneAccess.js, call/doorOptions.js).
// node src/scripts/verifyAccessCode.mjs
import { accessPlan, createAccessState, CALL_ACCESS, SIT_UP_DEG, accessReviewLine } from "../sim3d/call/sceneAccess.js";
import { createDoorGate } from "../sim3d/call/doorOptions.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// Written access plans.
{
  const od = accessPlan("od");
  check("the overdose call building has a buzzer code", od.entry?.kind === "buzzer" && od.entry?.code === "204" && od.elevator === null && od.flat === null);
  const panic = accessPlan("panicAttackHyperventilation");
  check("the panic call building has a gate code, a lockbox and a small elevator", panic.entry?.kind === "gate" && panic.entry?.code === "4417"
    && panic.flat?.kind === "lockbox" && panic.flat?.locked === true && panic.elevator?.small === true);
  check("a call with no written access has none", accessPlan("benignFaint").entry === null && accessPlan("benignFaint").flat === null);
  check("the access plan is a copy, not shared state", (() => { const a = accessPlan("od"), b = accessPlan("od"); a.entry.code = "999"; return b.entry.code === "204"; })());
  check("the written keys cover the scenarios they name", Object.keys(CALL_ACCESS).every((k) => accessPlan(k).key === k));
}

// Caller gives the code, and only then does it count.
{
  const plan = accessPlan("od");
  const notes = [];
  let t = 0;
  const access = createAccessState({ plan, now: () => t });
  const gate = createDoorGate({ id: "street", locked: true, code: plan.entry.code, codeKind: plan.entry.kind,
    knownCode: () => access.knownCode("entry"), occupant: false, now: () => t });

  check("no code is known before the caller gives it", access.knownCode("entry") === null && access.toldEntry === false);
  const tooSoon = gate.useCode("204");
  check("the correct number is refused when the caller never gave it", tooSoon.ok === false && tooSoon.refused === "no-code" && gate.isLocked() === true);
  check("the door still refuses entry after the refused code", gate.enter().ok === false);

  const gave = access.callerGives("entry");
  check("the caller gives the buzzer code with a line for the call notes", gave.ok && gave.code === "204" && gave.line === "The buzzer code is 204.");
  notes.push(gave.line);
  check("the caller's line is actually in the call notes", access.codeInNotes("entry", notes) === true);
  check("the line has no em dash", !/[\u2014]/.test(gave.line));
  check("a second give does not add a second line", access.callerGives("entry").ok === false && access.callerLines().length === 1);

  const wrong = gate.useCode("999");
  check("a wrong code is refused and the door stays locked", wrong.ok === false && wrong.refused === "wrong-code" && gate.isLocked());
  const good = gate.useCode("204");
  check("the code the caller gave unlocks the door", good.ok && good.opened && gate.isOpen() && !gate.isLocked());
  check("entry is allowed only after the code worked", gate.enter().ok === true);
  check("the review line says who gave the code and where it went", /Buzzer code 204 given by the caller and written on the call notes\./.test(accessReviewLine(gave)));

  // Caller lines generated together go on the notes.
  const p2 = accessPlan("panicAttackHyperventilation");
  const a2 = createAccessState({ plan: p2 });
  const lines = a2.callerLines();
  check("the caller gives both the gate and lockbox codes for the panic call", lines.length === 2
    && lines.some((l) => /gate code is 4417/.test(l)) && lines.some((l) => /lockbox code is 3184/.test(l)));
  check("callerLines marks both codes as told", a2.toldEntry && a2.toldFlat && a2.knownCode("flat") === "3184");

  // A no-access call refuses a code even if one is typed.
  const none = createAccessState({ plan: accessPlan("benignFaint") });
  const noneGate = createDoorGate({ locked: true, knownCode: () => none.knownCode("entry") });
  const refused = noneGate.useCode("204");
  check("a call with no code refuses any code as never given", refused.ok === false && refused.refused === "no-code");
}

// Small elevator: cot cannot lie flat.
{
  const access = createAccessState({ plan: accessPlan("panicAttackHyperventilation") });
  const flat = access.elevatorRule({ onCot: true, backrestDeg: 0, floor: 1 });
  check("the small elevator refuses the cot laid flat", flat.required && flat.canFlat === false && flat.needsSitUp === true && /Sit the patient up|carry/.test(flat.why));
  check("sitting the patient up lets the cot ride the small elevator", access.elevatorRule({ onCot: true, backrestDeg: SIT_UP_DEG, floor: 1 }).canFlat === true);
  check("a half-raised backrest is still too flat", access.elevatorRule({ onCot: true, backrestDeg: SIT_UP_DEG - 1, floor: 1 }).canFlat === false);
  check("the elevator rule explains the stair chair alternative", /stair/.test(flat.why));
  const regular = createAccessState({ plan: accessPlan("od") });
  check("a building without a small elevator takes the cot flat", regular.elevatorRule({ onCot: true, backrestDeg: 0, floor: 1 }).canFlat === true);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
