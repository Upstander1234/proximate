// verifyPleuralPressure.mjs: causal checks for tension pneumothorax as a real
// pleural pressure (physio/cardiovascular.js's updatePleuralPressure, the leak
// rates physio/conditions.js declares, and pk.js's ptxFix) against the real
// engine, not reconstructed formulas.
// Run: node src/scripts/verifyPleuralPressure.mjs
import { physio, activePatient } from "../physiology.js";

let pass = 0, fail = 0;
const check = (label, ok, info = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${label.padEnd(68)} ${info}`); };

// Run a scenario, optionally bagging it or giving a procedure at a set minute,
// and report the minute it crossed into tension plus a sample every minute.
function run(scen, minutes, { bag = false, give = null, giveAt = 0 } = {}) {
  const s = { scen, t: 0, doses: [], given: {}, activePatientId: null };
  let tensionAt = null;
  const byMinute = [];
  for (let T = 2; T <= minutes * 60; T += 2) {
    s.t = T;
    if (bag && T % 20 === 0) s.doses.push({ id: "bvm", at: T });
    if (give && T === giveAt * 60) s.doses.push({ id: give, at: T });
    physio(s);
    const p = activePatient(s);
    if (p.ptx === "tptx" && tensionAt === null) tensionAt = T / 60;
    if (T % 60 === 0) byMinute.push({ ...p });
  }
  return { tensionAt, byMinute, end: byMinute[byMinute.length - 1] };
}

console.log("[THE STEP IS NOW A RAMP, WITH THE SAME TWO ENDPOINTS]");
{
  // A simple pneumothorax used to contribute a flat 4 cmH2O however long it had
  // been building, and an established tension a flat 18. Both ends still hold;
  // what is new is everything between them.
  const r = run("spontaneousPneumothorax", 12);
  const early = r.byMinute[1], mid = r.byMinute[5], late = r.end;
  check("it starts at the pressure a simple pneumothorax carries",
    early.pleuralPressure > 4 && early.pleuralPressure < 9, early.pleuralPressure.toFixed(1));
  check("it climbs in between rather than stepping", mid.pleuralPressure > early.pleuralPressure + 3,
    `${early.pleuralPressure.toFixed(1)} -> ${mid.pleuralPressure.toFixed(1)}`);
  check("and settles at the established-tension value", Math.abs(late.pleuralPressure - 18) < 0.01,
    late.pleuralPressure.toFixed(2));
  check("the chest pressure the circulation sees follows it",
    late.intrathoracicP > mid.intrathoracicP && mid.intrathoracicP > early.intrathoracicP,
    `${early.intrathoracicP.toFixed(1)} -> ${mid.intrathoracicP.toFixed(1)} -> ${late.intrathoracicP.toFixed(1)}`);
  check("and the patient deteriorates on the way, not at a cliff",
    late.map < mid.map && mid.map < early.map,
    `MAP ${Math.round(early.map)} -> ${Math.round(mid.map)} -> ${Math.round(late.map)}`);
}

console.log("[EVERY SCENARIO STILL TENSIONS AT THE MINUTE IT USED TO]");
{
  // The leak rates were derived from each condition's own former deadline, so
  // this is the regression guard for every existing chest scenario: a patient
  // breathing on their own must cross at the same minute as before.
  for (const [scen, was] of [["fall", 2.5], ["stabChest", 3], ["openPneumothorax", 3],
    ["spontaneousPneumothorax", 8]]) {
    const r = run(scen, was + 4);
    check(`${scen} crosses at about ${was} min`, r.tensionAt !== null && Math.abs(r.tensionAt - was) < 0.2,
      r.tensionAt === null ? "never" : `${r.tensionAt.toFixed(2)} min`);
  }
}

console.log("[BAGGING A SIMPLE PNEUMOTHORAX DRIVES IT INTO TENSION]");
{
  // The hazard this engine had no expression for at all. Both sides: the same
  // patient, the same condition, ventilated and not.
  const quiet = run("spontaneousPneumothorax", 12);
  const bagged = run("spontaneousPneumothorax", 12, { bag: true });
  check("ventilated, it tensions much sooner", bagged.tensionAt !== null && quiet.tensionAt !== null
    && bagged.tensionAt < quiet.tensionAt / 2,
    `${bagged.tensionAt.toFixed(2)} min vs ${quiet.tensionAt.toFixed(2)}`);
  check("and the chest pressure is higher at two minutes",
    bagged.byMinute[1].pleuralPressure > quiet.byMinute[1].pleuralPressure,
    `${bagged.byMinute[1].pleuralPressure.toFixed(1)} vs ${quiet.byMinute[1].pleuralPressure.toFixed(1)}`);
}

console.log("[DECOMPRESSION AND A VENTED SEAL BOTH STILL WORK]");
{
  const needled = run("openPneumothorax", 12, { give: "needleD", giveAt: 5 });
  check("the needle empties the chest", (needled.end.pleuralPressure ?? 0) === 0,
    (needled.end.pleuralPressure ?? 0).toFixed(1));
  check("and the label goes with it", needled.end.ptx == null, String(needled.end.ptx));
  check("the chest pressure comes back down",
    needled.end.intrathoracicP < needled.byMinute[4].intrathoracicP,
    `${needled.byMinute[4].intrathoracicP.toFixed(1)} -> ${needled.end.intrathoracicP.toFixed(1)}`);
  check("and the pressure recovers with it", needled.end.map > needled.byMinute[4].map,
    `MAP ${Math.round(needled.byMinute[4].map)} -> ${Math.round(needled.end.map)}`);

  // A vented seal is meant to stop a sucking wound reaching tension at all.
  const sealed = run("openPneumothorax", 12, { give: "chestSeal", giveAt: 1 });
  check("a vented seal stops the accumulation", sealed.tensionAt === null,
    sealed.tensionAt === null ? "never tensions" : `${sealed.tensionAt} min`);
  check("and the chest stays at a simple pneumothorax's pressure",
    (sealed.end.pleuralPressure ?? 0) < 18, (sealed.end.pleuralPressure ?? 0).toFixed(1));
}

console.log("[BLOOD IS NOT AIR]");
{
  // Hemothorax has its own handle and must not be swept into this one: a needle
  // does not drain blood, and this term must not give it an air pressure.
  const s = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= 300; T += 2) { s.t = T; physio(s); }
  const p = activePatient(s);
  p.ptx = "hemo"; p.pleuralLeak = 5;
  for (let T = 302; T <= 900; T += 2) { s.t = T; physio(s); }
  check("a hemothorax gains no air pressure", (p.pleuralPressure ?? 0) === 0,
    (p.pleuralPressure ?? 0).toFixed(1));
  check("and keeps its own label", p.ptx === "hemo", String(p.ptx));
  // And a patient with no pneumothorax at all is untouched.
  const well = { scen: "abdPain", t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= 900; T += 2) { well.t = T; physio(well); }
  const w = activePatient(well);
  check("a chest with no pneumothorax carries no pressure", (w.pleuralPressure ?? 0) === 0,
    (w.pleuralPressure ?? 0).toFixed(1));
  check("and no label", w.ptx == null, String(w.ptx));
}

console.log(`\n${fail === 0 ? "ALL PASS" : "FAILURES"}: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
