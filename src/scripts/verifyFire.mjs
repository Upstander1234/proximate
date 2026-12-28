// verifyFire.mjs: the fire domain of the shared incident state (src/incident/domains/fires.js).
// node src/scripts/verifyFire.mjs
import { createIncident } from "../incident/incident.js";
import { fireAt, smokeAt, stepFires, activeFires, peakKw, pickFireSite, visibilityM } from "../incident/domains/fires.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

// A two-floor 12 x 10 m house with ten 1.2 x 1.25 m windows to a floor.
const house = { id: "f1", at: "h1", t0: 100, floors: 2, areaM2: 120, ventM: 10 * 1.5 * Math.sqrt(1.25), loadMJm2: 780 };
const start = (over = {}) => { const i = createIncident(); i.post("fire.started", { ...house, ...over }, 100); return i; };
const of = (i) => i.read("fire").byId.f1;

const a = start();
check("a fire is stated once", a.post("fire.started", house, 100) === false && activeFires(a).length === 1);
check("a fire with no size is refused", throws(() => createIncident().post("fire.started", { id: "x", at: "h" })));
check("nothing burns before it starts", fireAt(of(a), 100).hrrKw === 0 && smokeAt(of(a), 0, 100) === 0);
const q150 = fireAt(of(a), 250).hrrKw;
check("fast t-squared growth: 1055 kW at 150 s", Math.abs(q150 - 1055) < 1, q150.toFixed(0));
check("the peak is what the windows or the floor allow", peakKw(of(a)) === Math.min(1500 * house.ventM, 250 * 120), peakKw(of(a)).toFixed(0));
check("it starts on one floor", fireAt(of(a), 400).floors.map((x) => x.floor).join() === "0");
check("smoke fills the floor above before the flames get there", smokeAt(of(a), 1, 400) > 0.5 && smokeAt(of(a), 0, 400) > smokeAt(of(a), 1, 400));
check("you can see about a meter in the room on fire", visibilityM(smokeAt(of(a), 0, 400)) <= 1.01);

stepFires(a, 400);
check("growing posts nothing", a.log.length === 1);
for (let t = 400; t <= 1400; t += 10) stepFires(a, t);
check("it reaches the floor above, and says so once", of(a).reached.join() === "0,1" && a.log.filter((e) => e.type === "fire.spread").length === 1);
check("both floors burn", fireAt(of(a), 1600).floors.length === 2 && fireAt(of(a), 1600).stage === "developed");
for (let t = 1400; t <= 20000; t += 30) stepFires(a, t);
check("unfought, it burns its fuel and goes out", of(a).out && activeFires(a).length === 0 && a.log.filter((e) => e.type === "fire.out").length === 1);

// Water early: knocked down, never spreads.
const b = start();
b.post("fire.water", { id: "f1", lps: 20, t: 340 }, 340);
for (let t = 340; t <= 2000; t += 5) stepFires(b, t);
check("enough water early puts it out before it spreads", of(b).out && of(b).reached.join() === "0");
check("its smoke clears afterward", smokeAt(of(b), 0, 420) > 0 && smokeAt(of(b), 0, 2000) === 0);

// Too little water only takes the edge off.
const c = start();
c.post("fire.water", { id: "f1", lps: 3, t: 600 }, 600);
const dry = fireAt(of(start()), 900).hrrKw, wet = fireAt(of(c), 900).hrrKw;
check("too little water lowers it but does not put it out", wet > 0 && wet < dry, `${wet.toFixed(0)} < ${dry.toFixed(0)}`);

// Saved and restored.
const back = createIncident({ saved: JSON.parse(JSON.stringify(a.snapshot())) });
check("a snapshot keeps the fire", back.read("fire").byId.f1.out === true);

const bs = [{ id: "near", type: "house", pos: { x: 10, y: 0 }, floors: 2 }, { id: "low", type: "house", pos: { x: 60, y: 0 }, floors: 1 },
  { id: "tall", type: "business", pos: { x: 90, y: 0 }, floors: 2 }, { id: "er", type: "hospital", pos: { x: 50, y: 0 }, floors: 4 }];
check("a site: far enough to see, two floors first", pickFireSite(bs, { x: 0, y: 0 })?.id === "tall");
check("an avoided building is left alone", pickFireSite(bs, { x: 0, y: 0 }, { avoid: ["tall"] })?.id === "low");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
