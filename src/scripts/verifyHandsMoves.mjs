// The hands-on rules for intranasal naloxone, both ways: it delivers when done, and not when not.
import { createMoves } from "../sim3d/interact/moves.js";
import { NALOXONE, delivered } from "../sim3d/interact/naloxone.js";

let passed = 0, failed = 0;
const check = (name, ok, detail = "") => { if (ok) passed++; else { failed++; console.log("FAIL", name, detail); } };
const DT = 1 / 60;
const drag = (m, dx, dy, n) => { for (let i = 0; i < n; i++) { m.drag(dx, dy, DT); m.tick(DT); } };
// The carton comes first: lift the end flap, then draw the blister card up and out.
const opened = () => { const m = createMoves(NALOXONE); m.grip(true); drag(m, 0, -10, 20); m.grip(true); drag(m, 0, -10, 30); return m; };
const out = () => { const m = opened(); m.grip(true); drag(m, 6, 8, 40); m.grip(true); drag(m, 0, -10, 20); return m; };
const aim = (m, x, y) => { const s = m.state; for (let i = 0; i < 40; i++) m.drag((x - s.x) / 0.00022 / 4, -(y - s.y) / 0.00022 / 4, 0.1); };
const push = (m, seconds) => { m.grip(true); for (let t = 0; t < seconds; t += DT) m.tick(DT); };

let m = createMoves(NALOXONE);
check("the carton opens before anything else", m.step === "open", m.step);
m = opened();
drag(m, 6, 8, 40);
check("nothing peels without the button held", m.step === "peel" && m.state.progress === 0);
check("the plunger does nothing while the device is in its tray", m.trigger() === null && !m.state.spent);
m.grip(true); drag(m, -8, -6, 40);
check("dragging the wrong way peels nothing", m.state.progress === 0);
m.grip(true); drag(m, 6, 8, 10); const part = m.state.progress; drag(m, 60, 80, 1);
check("a yank slips and loses work", part > 0.3 && m.state.progress < part && m.state.slips === 1, `${part} -> ${m.state.progress}`);

m = out();
check("peel then lift gets the device out", m.step === "place", m.step);
aim(m, -0.009, 0); push(m, 1);
check("lined up and pushed, it seats", m.lined?.id === "right" && m.state.depth === 1, `${m.state.depth}`);
let f = m.trigger();
check("fired in the nostril delivers 4 mg", f.inside && delivered(f) === 4);
check("one dose per device", m.trigger() === null);

m = out(); aim(m, 0.04, 0.03); push(m, 1); f = m.trigger();
check("off the nose it stops at the skin and delivers nothing", !f.inside && m.state.depth <= 0.15 && delivered(f) === 0, `${m.state.depth}`);
m = out(); aim(m, 0.009, 0); f = m.trigger();
check("lined up but not pushed in delivers nothing", !f.inside && delivered(f) === 0);
m = out(); aim(m, 0.009, 0); push(m, 1); m.drag(10, 0, DT);
check("the nostril holds the nozzle against a small movement", m.lined?.id === "left", `${m.state.x}`);
m.drag(400, 0, 1);
check("pulling well away takes it out", m.lined === null && m.state.depth === 0);

console.log(`verifyHandsMoves: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
