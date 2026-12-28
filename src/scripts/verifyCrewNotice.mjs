// verifyCrewNotice.mjs: the partner's remarks on a patient left on their side or on the floor.
import { createCrewNotice, SIDE_S, FLOOR_S, COT_S } from "../sim3d/call/crewNotice.js";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${n} ${x}`); } };
const make = () => createCrewNotice({ name: "Sam" });
/** Run one unchanging scene from t0 to t1, a second at a time, and collect what is said. */
const run = (notice, t0, t1, seen) => {
  const out = [];
  for (let t = t0; t <= t1; t++) { const r = notice({ t, breathing: "normal", ...seen }); if (r) out.push({ t, say: r.say }); }
  return out;
};

let n = make(), o;
ok("flat on the back is not remarked on", !run(n, 0, 600, {}).length);
o = run(n, 601, 900, { position: "left" });
ok("a patient the crew rolled and left gets one remark", o.length === 1 && /left side/.test(o[0].say) && o[0].t === 601 + SIDE_S, JSON.stringify(o));
run(n, 901, 902, { position: "supine" });
ok("and again after being rolled a second time", run(n, 903, 1100, { position: "right" }).length === 1);

n = make();
ok("a patient found lying on their side is left alone", !run(n, 0, 600, { position: "left" }).length);
o = run(n, 601, 700, { position: "left", breathing: "none" });
ok("unless the chest stops, at once and once", o.length === 1 && o[0].t === 601 && /flat/.test(o[0].say), JSON.stringify(o));

n = make(); run(n, 0, 1, {});
ok("nothing while the airway is still draining", !run(n, 2, 600, { position: "left", gurgle: true }).length);
ok("the time counts from when it stops", run(n, 601, 800, { position: "left" })[0]?.t === 601 + SIDE_S);

n = make();
o = run(n, 0, 600, { onFloor: true });
ok("on the floor with no cot", o.length === 1 && /floor/.test(o[0].say) && o[0].t === FLOOR_S, JSON.stringify(o));
o = run(n, 601, 700, { onFloor: true, cotHere: true });
ok("then once more when the cot is beside them", o.length === 1 && /Cot's right here/.test(o[0].say) && o[0].t === 601 + COT_S, JSON.stringify(o));

n = make();
ok("on the floor is right for an arrest", !run(n, 0, 600, { onFloor: true, breathing: "none" }).length);
ok("and while bagging", !run(n, 601, 900, { onFloor: true, bagging: true }).length);
ok("and for somebody refusing", !run(n, 901, 1200, { onFloor: true, refusing: true }).length);
ok("and once they are on the cot", !run(n, 1201, 1500, { onFloor: true, onCot: true }).length);

n = make();
ok("a partner who cannot speak holds the line", !run(n, 0, 400, { onFloor: true, canSpeak: false }).length);
ok("and says it when they can", run(n, 401, 402, { onFloor: true }).length === 1);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
