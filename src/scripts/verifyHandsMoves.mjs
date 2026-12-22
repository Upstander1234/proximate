// The hands-on rules for intranasal naloxone, both ways: it delivers when done, and not when not.
//
// The device comes in a carton, so the sequence in naloxone.js is five moves: open the carton flap,
// draw the blister card out, peel the backing, lift the device from the tray, then place it. An
// earlier version of this file drove only the last three and asserted that a fresh device was at
// the "peel" step, which stopped being true when the carton was added; every expectation below now
// names the move it is about, so adding a move ahead of it fails loudly instead of silently
// testing the wrong one. A trigger that returns null is read through ?. for the same reason: a
// wrong step should fail one check, not throw and hide the rest of the file.
import { createMoves } from "../sim3d/interact/moves.js";
import { NALOXONE, delivered } from "../sim3d/interact/naloxone.js";

let passed = 0, failed = 0;
const check = (name, ok, detail = "") => { if (ok) passed++; else { failed++; console.log("FAIL", name, detail); } };
const DT = 1 / 60;
const drag = (m, dx, dy, n) => { for (let i = 0; i < n; i++) { m.drag(dx, dy, DT); m.tick(DT); } };
// One pull move, start to finish: the button goes down, the hand draws, and the move releases the
// grip itself the moment it completes, so the spare drags at the end of a count do nothing.
const pull = (m, dx, dy, n) => { m.grip(true); drag(m, dx, dy, n); };
// A device out of its tray and ready to place: carton, card, backing, lift.
const out = () => {
  const m = createMoves(NALOXONE);
  pull(m, 0, -10, 20);
  pull(m, 0, -10, 30);
  pull(m, 6, 8, 34);
  pull(m, 0, -10, 20);
  return m;
};
const aim = (m, x, y) => { const s = m.state; for (let i = 0; i < 40; i++) m.drag((x - s.x) / 0.00022 / 4, -(y - s.y) / 0.00022 / 4, 0.1); };
const push = (m, seconds) => { m.grip(true); for (let t = 0; t < seconds; t += DT) m.tick(DT); };

let m = createMoves(NALOXONE);
check("a fresh device is still in its carton", m.step === "open", m.step);
drag(m, 0, -10, 40);
check("nothing opens without the button held", m.step === "open" && m.state.progress === 0, `${m.step} ${m.state.progress}`);
check("the plunger does nothing while the device is in its carton", m.trigger() === null && !m.state.spent);
m.grip(true); drag(m, 0, 10, 40);
check("lifting the flap the wrong way opens nothing", m.state.progress === 0, `${m.state.progress}`);

// Through the carton to the backing, so the peel checks are about the peel.
m = createMoves(NALOXONE);
pull(m, 0, -10, 20);
check("the flap lifts and the card is next", m.step === "out", m.step);
pull(m, 0, -10, 30);
check("the card comes out and the backing is next", m.step === "peel", m.step);
m.grip(true); drag(m, -8, -6, 40);
check("dragging the wrong way peels nothing", m.state.progress === 0, `${m.state.progress}`);
m.grip(true); drag(m, 6, 8, 10); const part = m.state.progress; drag(m, 60, 80, 1);
check("a yank slips and loses work", part > 0.3 && m.state.progress < part && m.state.slips === 1, `${part} -> ${m.state.progress}`);

m = out();
check("peel then lift gets the device out", m.step === "place", m.step);
aim(m, -0.009, 0); push(m, 1);
check("lined up and pushed, it seats", m.lined?.id === "right" && m.state.depth === 1, `${m.state.depth}`);
let f = m.trigger();
check("fired in the nostril delivers 4 mg", !!f?.inside && delivered(f) === 4, `${f?.inside} ${delivered(f)}`);
check("one dose per device", m.trigger() === null);

m = out(); aim(m, 0.04, 0.03); push(m, 1); f = m.trigger();
check("off the nose it stops at the skin and delivers nothing", !f?.inside && m.state.depth <= 0.15 && delivered(f) === 0, `${m.state.depth}`);
m = out(); aim(m, 0.009, 0); f = m.trigger();
check("lined up but not pushed in delivers nothing", !f?.inside && delivered(f) === 0, `${f?.inside}`);
m = out(); aim(m, 0.009, 0); push(m, 1); m.drag(10, 0, DT);
check("the nostril holds the nozzle against a small movement", m.lined?.id === "left", `${m.state.x}`);
m.drag(400, 0, 1);
check("pulling well away takes it out", m.lined === null && m.state.depth === 0);

console.log(`verifyHandsMoves: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
