// verifyMciOrder.mjs: mass casualty loading order, hospital spread and the multi-patient scene
// board. Pure node: no browser, no engine.
//   node src/scripts/verifyMciOrder.mjs
import { transportOrder, nextToLoad, planDestinations, loadingPlan, eligibleHospitals, compareCasualties } from "../mci/order.js";
import { sceneBoard, withSceneBoard } from "../mci/scene.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(String(s));
const sorted = (a) => JSON.stringify(a);
const sameObj = (a, b) => sorted(Object.entries(a).sort()) === sorted(Object.entries(b).sort());

// ================= 1. Loading order (order.js) =================
{
  const rows = [
    { id: "m1", tag: "minor", taggedAt: 10 },
    { id: "i1", tag: "immediate", taggedAt: 50 },
    { id: "i2", tag: "immediate", taggedAt: 20 },
    { id: "e1", tag: "expectant", taggedAt: 5 },
    { id: "u1", tag: null, taggedAt: null },
    { id: "d1", tag: "immediate", taggedAt: 1, delivered: true },
    { id: "a1", tag: "immediate", taggedAt: 2, unit: "medic1" },
    { id: "y1", tag: "delayed", taggedAt: 30 },
  ];
  const order = transportOrder(rows, { now: 100 });
  check("transport order: tag first, then longest wait, delivered left out", sorted(order.map((e) => e.id)) === sorted(["a1", "i2", "i1", "y1", "m1", "e1", "u1"]));
  const by = Object.fromEntries(order.map((e) => [e.id, e]));
  check("only tagged, transportable casualties not aboard can be loaded", by.i2.transportable && by.i1.transportable && by.y1.transportable && by.m1.transportable
    && !by.a1.transportable && by.a1.reason === "already aboard" && !by.e1.transportable && by.e1.reason === "expectant"
    && !by.u1.transportable && by.u1.reason === "not tagged yet");
  check("wait since tagging is reported", by.i2.waitS === 80 && by.i1.waitS === 50);
  check("next to load is the sickest waiting casualty", nextToLoad(rows).id === "i2");
  check("the same tag and tag time fall back to id", compareCasualties({ id: "a", tag: "delayed", taggedAt: 5 }, { id: "b", tag: "delayed", taggedAt: 5 }) < 0);

  const hospitals = [
    { id: "comm", name: "Community", capabilities: [], etaS: 60 },
    { id: "trauma", name: "Trauma Center", capabilities: ["trauma"], etaS: 300 },
    { id: "kids", name: "Children's", capabilities: ["trauma", "pediatric"], designations: { pediatricOnly: true, pediatric: true }, etaS: 90 },
    { id: "psych", name: "Behavioral", capabilities: ["psychiatric"], designations: { psychiatric: true }, etaS: 30 },
  ];
  const dest = planDestinations({ outbound: [
    { id: "A", tag: "immediate", need: "trauma" }, { id: "B", tag: "delayed" }, { id: "C", tag: "minor", child: true, need: "pediatric" },
  ], hospitals });
  const to = Object.fromEntries(dest.assignments.map((a) => [a.casualtyId, a.hospitalId]));
  check("a trauma need goes to the trauma center, past a closer community hospital", to.A === "trauma");
  check("a casualty with no special need spreads to the least loaded hospital", to.B === "comm");
  check("a child goes to the children's hospital for a pediatric need; adults never do", to.C === "kids"
    && !eligibleHospitals(hospitals, {}).some((h) => h.id === "kids") && !eligibleHospitals(hospitals, {}).some((h) => h.id === "psych"));
  check("the destination plan reports one casualty at each hospital", sameObj(dest.byHospital, { comm: 1, trauma: 1, kids: 1 }));

  const two = [{ id: "h1", name: "One", capabilities: [], etaS: 10 }, { id: "h2", name: "Two", capabilities: [], etaS: 100 }];
  const five = Array.from({ length: 5 }, (_, i) => ({ id: `c${i + 1}`, tag: "delayed" }));
  const spread = planDestinations({ outbound: five, hospitals: two, capacity: 2 });
  check("five casualties spread over two hospitals of capacity two each", sameObj(spread.byHospital, { h1: 3, h2: 2 }));
  check("only the load past capacity is flagged over capacity", spread.assignments.filter((a) => a.overCapacity).map((a) => a.casualtyId).join() === "c5"
    && spread.assignments.filter((a) => a.hospitalId === "h1").map((a) => a.casualtyId).join() === "c1,c3,c5");

  const plan = loadingPlan({
    casualties: [
      { id: "A", tag: "immediate", taggedAt: 10, label: "Driver" }, { id: "B", tag: "delayed", taggedAt: 20 },
      { id: "C", tag: "minor", taggedAt: 30 }, { id: "D", tag: "expectant", taggedAt: 40 },
    ],
    ambulances: [{ id: "medic1", callsign: "Medic 1" }], hospitals: [{ id: "h1", name: "General", capabilities: [], etaS: 120 }],
    inbound: { h1: 2 }, capacity: 2,
  });
  check("loading plan pairs the next casualty with the staged ambulance and a hospital", plan.loads.length === 1 && plan.loads[0].casualtyId === "A"
    && plan.loads[0].callsign === "Medic 1" && plan.loads[0].hospitalId === "h1" && plan.loads[0].order === 1 && plan.loads[0].overCapacity);
  const wait = Object.fromEntries(plan.waiting.map((w) => [w.id, w.reason]));
  check("loading plan holds the rest back with a reason", wait.B === "no ambulance staged" && wait.C === "no ambulance staged" && wait.D === "expectant");
  const noCab = loadingPlan({ casualties: [{ id: "A", tag: "minor" }], ambulances: [], hospitals: two });
  check("no ambulance on scene: nobody is paired, the reason says so", noCab.loads.length === 0 && noCab.waiting[0].reason === "no ambulance staged");
  const noHosp = loadingPlan({ casualties: [{ id: "A", tag: "minor" }], ambulances: [{ id: "m", callsign: "M" }], hospitals: [] });
  check("no hospital available: the ambulance is not paired, the reason says so", noHosp.loads.length === 0 && noHosp.waiting[0].reason === "no hospital can take them");
  const noUnits = loadingPlan({ casualties: [{ id: "A", tag: "immediate" }, { id: "B", tag: "minor" }], ambulances: null, hospitals: [{ id: "h1", name: "G", capabilities: [] }] });
  check("ambulances null plans destinations without naming units", noUnits.loads.length === 2 && noUnits.loads.every((l) => l.ambulanceId === null));
}

// ================= 2. Multi-patient scene board (scene.js) =================
{
  const b = sceneBoard(SCEN.mciPileup);
  check("the pileup scene gives every patient a tag and a transport order", b && b.total === 3
    && sorted(b.order.map((e) => `${e.id}:${e.tag}`)) === sorted(["red:immediate", "yellow:delayed", "green:minor"]));
  check("the scene's transport order puts the most urgent first", b.order.map((e) => e.id).join() === "red,yellow,green");
  check("scene lines name the casualties and the order",
    b.lines[0] === "3 casualties at the scene: 1 Immediate, 1 Delayed, 1 Minor."
    && b.lines[1] === "Transport order: 1. the pinned driver (Immediate), 2. the back-seat passenger (Delayed), 3. the second car's driver (Minor).", b.lines[1]);
  const pair = sceneBoard(SCEN.stabbingPair);
  check("the stabbing pair is ordered victim then second man", pair && pair.order.map((e) => `${e.id}:${e.tag}`).join() === "vic:immediate,other:minor");
  check("a single-patient scenario has no multi-patient board", sceneBoard(SCEN.od) === null && sceneBoard({}) === null && sceneBoard(null) === null);
  const all = Object.entries(SCEN).filter(([, S]) => Array.isArray(S.patients) && S.patients.length >= 2);
  const boards = all.map(([k, S]) => [k, sceneBoard(S, { title: S.title })]);
  check("every multi-patient scenario in the data builds a clean board", all.length >= 2 && boards.every(([, x]) => x && x.total >= 2 && x.lines.every(noDash)));
  const result = { scen: "mciPileup", title: "Three-vehicle pileup." };
  const wrapped = withSceneBoard(result, SCEN.mciPileup);
  check("a finished multi-patient call carries its scene board", wrapped !== result && wrapped.mci?.order?.length === 3 && result.mci === undefined);
  const single = { scen: "od", title: "Overdose" };
  check("a single-patient call is left unchanged", withSceneBoard(single, SCEN.od) === single && withSceneBoard(single, undefined) === single && withSceneBoard(null, SCEN.mciPileup) === null);
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
