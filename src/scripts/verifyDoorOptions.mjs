// verifyDoorOptions.mjs: knock and announce, wait for movement, lockbox code and fire forcing a
// door (call/doorOptions.js). A locked door never lets the player through without one of them.
// node src/scripts/verifyDoorOptions.mjs
import { createDoorGate, DOOR_WAIT_S, DOOR_FORCE_S } from "../sim3d/call/doorOptions.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const tick = (gate, t, opts = {}) => gate.update(t, opts);

// Locked door baseline.
{
  let t = 0;
  const gate = createDoorGate({ id: "flat", locked: true, now: () => t });
  check("a locked door refuses entry before any door option is used", gate.enter().ok === false && /locked/.test(gate.enter().why));
  check("waiting before knocking is refused", gate.wait(0).ok === false && /Knock/.test(gate.wait(0).why));
}

// Knock and announce, then wait for someone to open.
{
  let t = 100;
  const gate = createDoorGate({ id: "flat", locked: true, occupant: true, now: () => t });
  const k = gate.knock();
  check("knock and announce calls out", k.ok && k.knocked && k.announced && /knock/i.test(k.text) && /EMS/.test(k.text));
  check("knocking alone does not unlock the door", gate.enter().ok === false && gate.isLocked() === true);
  const w = gate.wait();
  check("waiting starts a listen at the door and does not open it at once", w.ok && w.pending && gate.enter().ok === false);
  check("there is no movement before the wait time is up", tick(gate, t + DOOR_WAIT_S - 0.1) === null && gate.isLocked());
  t += DOOR_WAIT_S;
  const ev = tick(gate, t);
  check("after the wait someone opens the door", ev && ev.kind === "wait" && ev.heard === true && ev.opened === true && gate.isOpen());
  check("the door text says what happened inside", /footsteps|lock turns/i.test(ev.text));
  check("entry is allowed after the occupant opens it", gate.enter().ok === true);
}

// Empty room: wait hears nothing.
{
  let t = 0;
  const gate = createDoorGate({ id: "empty", locked: true, occupant: false, now: () => t });
  gate.knock();
  gate.wait();
  t += DOOR_WAIT_S;
  const ev = tick(gate, t);
  check("with nobody inside the wait hears no movement", ev && ev.heard === false && ev.opened === false && gate.isLocked());
  check("the door stays locked after an empty wait", gate.enter().ok === false);
}

// Lockbox code from the caller or notes.
{
  let t = 0;
  let told = null;
  const gate = createDoorGate({ id: "flat", locked: true, code: "3184", codeKind: "lockbox",
    knownCode: () => told, now: () => t });
  const noCode = gate.useCode("3184");
  check("a lockbox refuses the right number when the caller never gave it", noCode.ok === false && noCode.refused === "no-code" && gate.isLocked());
  told = "3184";
  const bad = gate.useCode("1111");
  check("a wrong lockbox code is refused", bad.ok === false && bad.refused === "wrong-code" && gate.isLocked());
  const empty = gate.useCode("");
  check("an empty lockbox entry is refused", empty.ok === false && gate.isLocked());
  const good = gate.useCode("3184");
  check("the lockbox code the caller gave unlocks the door", good.ok && good.opened && gate.isOpen() && gate.enter().ok === true);
  check("the lockbox line has no em dash", !/[\u2014]/.test(good.text));
}

// Fire forces the door: takes time and damages it.
{
  let t = 0;
  const gate = createDoorGate({ id: "flat", locked: true, now: () => t, forceSeconds: DOOR_FORCE_S });
  const called = gate.callFire(t, { ready: false });
  check("calling fire while they are away leaves the door locked and waits", called.ok && called.waiting && gate.isLocked() && gate.enter().ok === false);
  check("fire arriving starts the force work, still locked", tick(gate, t, { fireReady: true })?.kind === "fireStart" && gate.isLocked());
  check("the door stays locked before the force time is up", tick(gate, t + DOOR_FORCE_S - 0.5) === null && gate.isLocked() && gate.enter().ok === false);
  t += DOOR_FORCE_S;
  const forced = tick(gate, t);
  check("after the force time the door opens and is damaged", forced && forced.kind === "force" && forced.opened && forced.damaged
    && gate.isOpen() && gate.status().damaged === true);
  check("the force text says it took time and damaged the door", /forces the door open/i.test(forced.text) && /damaged/i.test(forced.text));
  check("entry is allowed once fire has forced the door", gate.enter().ok === true);
  check("calling fire on an open door is refused", gate.callFire(t, { ready: true }).ok === false);
}

// A ready fire crew starts at once; an unlocked door needs no option.
{
  let t = 0;
  const gate = createDoorGate({ locked: true, now: () => t });
  const started = gate.callFire(t, { ready: true });
  check("a fire crew already on scene starts forcing immediately", started.ok && started.forcing && started.dueAt === t + DOOR_FORCE_S);
  const open = createDoorGate({ locked: false });
  check("an unlocked door opens without any option", open.isOpen() && open.enter().ok === true);
  check("knocking on an unlocked door is refused", open.knock().ok === false && open.wait().ok === false);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
