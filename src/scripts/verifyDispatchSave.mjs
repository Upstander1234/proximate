// verifyDispatchSave.mjs: saving a dispatch shift and picking it up again (src/dispatch/session.js).
// node src/scripts/verifyDispatchSave.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatchSession } from "../dispatch/session.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const map = gameMap();
const od = { at: map.callAddress, type: "overdose", scen: "od", patients: 1, hazards: [], caller: { name: "Marcus Webb", phone: "555-0142" } };

function shift(saved = null) {
  const s = createDispatchSession({ map, rng: mulberry32(7), saved });
  s.t = s.dispatch.time;
  s.run = (until, cap = 3000) => { for (let i = 0; i < cap; i++) { if (until()) return true; s.t += 1; s.step(s.t); } return until(); };
  s.wait = (sec) => { const end = s.t + sec; s.run(() => s.t >= end); };
  return s;
}
const reload = (s) => shift(JSON.parse(JSON.stringify(s.save())));
const view = (s) => {
  const d = s.dispatch;
  return { units: d.units(), calls: d.calls(), incidents: d.incidents(), radio: d.radioLog() };
};

// A call on the line, a crew paged.
const a = shift();
const call = a.dispatch.ring(od, { t: 0 });
a.dispatch.answer(call, 0);
a.caller.say(call, "What is the address of the emergency?", 0);
a.wait(10);
const id = a.dispatch.create(call, { type: "overdose", address: od.at }, a.t);
a.dispatch.assign(id, "medic1", a.t);
a.dispatch.send(id, a.t);

/** Save here, load, and see that the copy matches and that the call still runs to the end. */
function resumeAt(label, until) {
  const reached = a.run(until);
  const b = reload(a);
  check(`${label}: reached`, reached, `t=${a.t}`);
  check(`${label}: the clock, board, calls and radio come back`, b.t === a.t && same(view(b), view(a)));
  check(`${label}: the trip comes back`, same(b.dispatch.tripOf("medic1"), a.dispatch.tripOf("medic1")));
  // Answer the crew's request for a hospital the way an idle dispatcher would: not at all.
  const done = b.run(() => b.dispatch.unit("medic1").status === "available");
  check(`${label}: the crew finishes and gets back to quarters`, done, `${b.dispatch.unit("medic1").status} at t=${b.t}`);
}

resumeAt("just paged", () => true);
resumeAt("responding", () => a.dispatch.unit("medic1").status === "enroute");

// The caller remembers what was said: the copy answers as the original does.
{
  const b = reload(a);
  const ask = (s, q) => { if (s.dispatch.call(call).state !== "active") return "ended"; return s.caller.say(call, q, s.t); };
  for (const q of ["Is the patient awake?", "Is the patient breathing normally?", "What is the address?"]) {
    const x = ask(a, q), y = ask(b, q);
    check(`the caller answers "${q}" the same after loading`, x === y, `${x} | ${y}`);
    a.wait(8); b.wait(8);
    check("and their delayed answers match", same(a.dispatch.call(call), b.dispatch.call(call)));
  }
}

resumeAt("on scene", () => a.dispatch.unit("medic1").status === "onscene");
resumeAt("with the patient", () => a.dispatch.unit("medic1").status === "patientContact");
resumeAt("transporting", () => a.dispatch.unit("medic1").status === "transporting");
resumeAt("at the hospital", () => a.dispatch.unit("medic1").status === "atHospital");
resumeAt("returning", () => a.dispatch.unit("medic1").status === "clear");

// A shift saved twice over is still whole, and new calls keep coming.
{
  const c = reload(reload(a));
  const n = c.dispatch.calls().length;
  check("new calls still ring after loading", c.run(() => c.dispatch.calls().length > n), `${n} -> ${c.dispatch.calls().length}`);
}
let refused = false;
try { createDispatchSession({ map, saved: { version: 0 } }); } catch { refused = true; }
check("a save from another version is refused", refused);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
