// Call-flow rules for Zero-To-Hero calls (2026-12-14 click-test).
import { onDuty, lifeUnits, lifeActionHidden, shiftScore } from "../campaign/lifeCall.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const amb = (id) => ({ id, vehicle: { transport: true } }), engine = { id: "e", vehicle: { transport: false } };

ok(onDuty({ lifeCallActive: 1, lifeJob: "volunteerRescue" }), "a shift call is on duty");
ok(!onDuty({ lifeCallActive: 1, lifeJob: "bystander" }) && !onDuty({ lifeCallActive: 0 }), "bystander and other modes are not");
ok(lifeUnits([engine, amb("a"), amb("b")]).map((u) => u.id).join() === "a", "one ambulance only");
ok(lifeActionHidden({ lifeCallActive: 1, patient: { activeBleedRate: 0 } }, "directPressure", 0), "no wound, no direct pressure");
ok(!lifeActionHidden({ lifeCallActive: 1, patient: { activeBleedRate: 20 } }, "directPressure", 0), "bleeding shows it");
ok(!lifeActionHidden({ lifeCallActive: 0, patient: { activeBleedRate: 0 } }, "directPressure", 0), "other modes unchanged");
ok(lifeActionHidden({ lifeCallActive: 1 }, "swapO2Tank", 0) && !lifeActionHidden({ lifeCallActive: 1 }, "swapO2Tank", 2), "oxygen needs a rig");
const none = shiftScore([{ correct: true, died: false, declared: false }]);
ok(none.correctPct === null && !none.perfect, "no impression, no 100% and no perfect shift");
const good = shiftScore([{ correct: true, died: false, declared: true }]);
ok(good.correctPct === 100 && good.perfect, "a declared, right impression counts");
ok(shiftScore([{ correct: true, died: true, declared: true }]).perfect === false, "a death is not perfect");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
