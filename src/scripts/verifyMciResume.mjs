// verifyMciResume.mjs: a mass casualty incident saves, resumes and opens old saves cleanly, and
// many casualties stay quick. Builds its own incident on a real dispatch core and city map.
// Pure node: no browser, no engine.
//   node src/scripts/verifyMciResume.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { attachMci } from "../mci/controller.js";
import { createIncident } from "../incident/incident.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const sorted = (a) => JSON.stringify(a);

// ================= 1. A working incident to save =================
const map = gameMap();
const at = map.callAddress;
const d = createDispatch({ map });
const mci = attachMci(d);
const id = d.create(null, { type: "mvc", address: at, patients: 5, priority: 1 }, 0);
d.step(60);
mci.declare(id);
const p1 = mci.addCasualty(id, { label: "Driver, red car" });
const p2 = mci.addCasualty(id, { label: "Back-seat passenger" });
const p3 = mci.addCasualty(id, { name: "Ana Ruiz" });
const p4 = mci.addCasualty(id, { label: "Second driver" });
const p5 = mci.addCasualty(id, { label: "Front passenger" });
d.step(90); mci.tag(p1, { tag: "immediate" });
d.step(95); mci.tag(p2, { tag: "expectant" });
d.step(100); mci.tag(p3, { tag: "minor" });
d.step(105); mci.tag(p4, { tag: "immediate" });
d.step(110); mci.tag(p5, { tag: "delayed" });
mci.setArea(id, "collection", { x: 1, y: 2, label: "At the scene" });
mci.place(p1, "collection");
const ambs = d.units().filter((u) => u.kind === "ambALS" || u.kind === "ambBLS");
d.step(150);
for (const u of [ambs[0], ambs[1]]) { d.assign(id, u.id, 150); d.status(u.id, "onscene", { at, t: 150 }); }
d.step(300);
let b = mci.board(id);
mci.load(p1, { unit: ambs[0].id, hospital: b.transport.loads[0].hospitalId });
b = mci.board(id);
mci.load(p4, { unit: ambs[1].id, hospital: b.transport.loads[0].hospitalId });
d.step(900); mci.deliver(p1);
d.step(950); mci.deliver(p4);
d.step(1600);
const m1 = mci.reportMissing(id, { name: "Luis Ortega", description: "Boy, 8, blue jacket" });
mci.reunite(id, m1, { casualtyId: p3 });
mci.demobilize(id);
const report = mci.afterAction(id);
check("the incident under test is demobilized with loads, a missing person and a report", mci.board(id).demobilized && report.loaded.length === 2
  && report.family.reunified === 1 && report.text.includes("After-action report: incident " + id));

// ================= 2. Save, resume and old saves =================
{
  const saved = JSON.parse(JSON.stringify(d.save()));
  const d2 = createDispatch({ map, saved });
  const mci2 = attachMci(d2);
  check("save and resume: the incident plan, casualties, tags and report come back", sorted(mci2.board(id)) === sorted(mci.board(id)) && mci2.afterAction(id).text === report.text);
  const inc2 = createIncident({ saved: saved.incident });
  check("the shared incident snapshot carries the mci domain and its log", !!inc2.read("mci").byIncident[id] && inc2.log.some((e) => e.type.startsWith("mci.")) && inc2.log.some((e) => e.type === "casualty.triaged"));

  // An older save: no mci domain, and casualty records from before tags existed.
  const old = structuredClone(saved);
  delete old.incident.data.mci;
  old.incident.data.casualty.byId.P1 = { id: "P1", at, incident: id, scen: "mvc", unit: null, hospital: null, delivered: false };
  old.incident.data.casualty.byId.stranger = { id: "stranger", at, scen: "od", unit: null, hospital: null, delivered: false };
  const d3 = createDispatch({ map, saved: old });
  const mci3 = attachMci(d3);
  const b3 = mci3.board(id);
  check("an old save loads: no declared incident, old casualty rows read as untagged at the scene",
    b3.declared === false && b3.counts.total === 5 && b3.counts.untriaged === 1 && b3.counts.tagged === 4 && b3.rows.find((r) => r.id === "P1")?.location === "scene"
    && !b3.rows.some((r) => r.id === "stranger")
    && b3.rows.find((r) => r.id === "P1")?.retags === 0 && mci3.declaredIncidents().length === 0);
  d3.step(10);
  check("an old save can declare and track a new incident", mci3.declare(id) === true && mci3.tag("P1", { tag: "delayed" }) === true
    && mci3.board(id).counts.byTag.delayed === 2 && mci3.board(id).rows.find((r) => r.id === "P1").tag === "delayed");
}

// ================= 3. Many casualties stay quick =================
{
  const d4 = createDispatch({ map });
  const mci4 = attachMci(d4);
  const id4 = d4.create(null, { type: "mvc", address: at, patients: 150 }, 0);
  mci4.declare(id4);
  const keys = ["immediate", "delayed", "minor", "expectant"];
  d4.step(100);
  for (let i = 0; i < 150; i++) {
    const cid = mci4.addCasualty(id4, { label: `Casualty ${i + 1}` });
    mci4.tag(cid, { tag: keys[i % 4] });
    if (i % 3 === 0) mci4.place(cid, "collection");
  }
  const t0 = performance.now();
  let big = null;
  for (let i = 0; i < 20; i++) big = mci4.board(id4);
  const perBoard = (performance.now() - t0) / 20;
  const t1 = performance.now();
  const bigReport = mci4.afterAction(id4);
  const perReport = performance.now() - t1;
  check("150 casualties: the board counts every tag and stays quick", big.counts.total === 150 && big.counts.byTag.immediate === 38
    && big.transport.order.length === 150 && perBoard < 100, `${perBoard.toFixed(1)} ms per board`);
  check("150 casualties: the after-action report is built quickly", bigReport.loaded.length === 0 && bigReport.counts.total === 150 && perReport < 250, `${perReport.toFixed(1)} ms`);
  check("150 casualties: the first to load is the longest-waiting Immediate", big.transport.next?.tag === "immediate" && big.transport.next?.id === "P1");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
