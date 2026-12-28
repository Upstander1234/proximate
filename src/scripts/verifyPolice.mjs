// verifyPolice.mjs: police on a 3D call (sim3d/call/police.js) and the officers' way up the
// walk-up (sim3d/people/policeRoute.js).
import { SCEN } from "../data/scenarios.js";
import { createPoliceResponse, UNSAFE, ETA_S, AFTER_CREW_S, HAZARD_AFTER_S, CLEAR_S } from "../sim3d/call/police.js";
import { officerRoutes } from "../sim3d/people/policeRoute.js";
import { walkUpPlan, FLOOR_TO_FLOOR, freeAt, stairSurfaceAt } from "../sim3d/world/walkUpPlan.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`);
};
function make(key, roll = 0.5) {
  const said = [], events = [];
  const p = createPoliceResponse({ key, S: SCEN[key], rng: () => roll, note: (t) => said.push(t), record: (kind, x) => events.push({ kind, ...x }) });
  return { p, said, events };
}

for (const key of UNSAFE) check(`${key} is a written case`, !!SCEN[key]);
check("every case that says PD en route has police sent with it",
  Object.keys(SCEN).filter((k) => (SCEN[k].dispatch ?? []).some((d) => /PD en route|PD requested for scene safety/.test(d))).every((k) => UNSAFE.has(k)));

{
  const { p, said } = make("od");
  p.update(1000, { onScene: true, atPatient: true });
  check("nobody sends police to the overdose call unasked", p.state.phase === "none" && said.length === 0);
  check("the crew can ask", p.request(1000) && p.state.phase === "enroute" && !p.request(1001));
  p.update(1000 + ETA_S - 1, { onScene: true });
  check("the car is not there early", p.state.phase === "enroute");
  p.update(1000 + ETA_S + 1, { onScene: true });
  check("the car pulls up after the ETA", p.state.phase === "here");
  p.update(1000 + ETA_S + 1 + CLEAR_S, { onScene: true });
  check("with nothing drawn, the scene is theirs soon after", p.state.phase === "secure");
  check("with no unsafe scene there is no interruption", !said.some((s) => /breaks in/.test(s)));
}
{
  const { p, said, events } = make("unsafeSceneAssault", 0);
  check("police are sent with an assault", p.state.phase === "enroute");
  check("no interruption while waiting outside", p.update(10, { onScene: true, atPatient: false }) === null);
  check("the size-up warning is said, without long dashes", said.some((s) => /Stage until PD/.test(s) && !s.includes("\u2014")));
  check("not in the first minute", p.update(10 + HAZARD_AFTER_S - 1, { onScene: true, atPatient: true }) === null);
  check("going in ahead of police can interrupt", p.update(10 + HAZARD_AFTER_S, { onScene: true, atPatient: true }) === "interrupt");
  check("only once", p.update(10 + HAZARD_AFTER_S + 1, { onScene: true, atPatient: true }) === null);
  check("and it is on the record", events.some((e) => e.kind === "hazard" && e.what === "scene"));
  p.update(10 + AFTER_CREW_S, { onScene: true, drawn: true });
  check("the car follows the crew", p.state.phase === "here");
  p.update(10 + AFTER_CREW_S + 500, { onScene: true, drawn: true });
  check("with officers drawn, only their arrival secures the scene", p.state.phase === "here" && p.secure() && !p.secure());
  check("the all clear is the scenario's own line", said.some((s) => /lot is clear/.test(s) && !s.includes("\u2014")));
}
{
  const { p } = make("unsafeSceneAssault", 0);
  p.update(10, { onScene: true });
  p.update(10 + AFTER_CREW_S, { onScene: true });
  p.update(10 + AFTER_CREW_S + CLEAR_S, { onScene: true });
  check("waiting for the all clear costs nothing", p.update(500, { onScene: true, atPatient: true }) === null);
}
{
  const { p } = make("unsafeSceneAssault", 0.9);
  p.update(0, { onScene: true });
  check("the roll can pass", p.update(HAZARD_AFTER_S, { onScene: true, atPatient: true }) === null && p.state.rolled);
}

const plan = walkUpPlan(9, 8);
const routes = officerRoutes(plan);
check("two officers", routes.length === 2);
for (const [i, path] of routes.entries()) {
  const last = path[path.length - 1];
  check(`officer ${i} starts outside the street door`, path[0].x > plan.X && path[0].y === 0);
  check(`officer ${i} ends on the flat's floor`, Math.abs(last.y - plan.unitFloor * FLOOR_TO_FLOOR) < 1e-6 && freeAt(plan, plan.unitFloor, last.x, last.z, 0.2, []));
  // Every point on the stairs is on a tread or a landing, within a riser.
  let off = 0;
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1], b = path[k];
    if (Math.abs(b.y - a.y) < 0.05) continue;
    for (let s = 0.1; s < 1; s += 0.1) {
      const x = a.x + (b.x - a.x) * s, z = a.z + (b.z - a.z) * s, y = a.y + (b.y - a.y) * s;
      const under = stairSurfaceAt(plan, x, z, y + 0.3);
      if (under === null || Math.abs(under - y) > 0.2) off++;
    }
  }
  check(`officer ${i} climbs on the stairs`, off === 0, `${off} points off`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
