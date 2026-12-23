// Air forced into the stomach by over-ventilating an unprotected airway
// (src/physio/gastric.js, 2026-12-23). Two defects in one: nothing in the
// engine modeled gastric insufflation, which this game's own study bank
// teaches, and `seal` on the two advanced airways in procedures.js was declared
// and read by nothing.
//
// Run: node src/scripts/verifyGastric.mjs
import { physio, activePatient } from "../physiology.js";

let pass = 0, fail = 0;
const check = (label, ok, info = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}  ${info}`);
};

// Held in a non-perfusing rhythm, because that is the setting where the
// sphincter is slack and this matters. A scenario that recovers would end the
// arrest partway and measure two different patients.
function arrest(doses, { secs = 420, hold = true, mutate = null } = {}) {
  const s = { t: 0, scen: "vfArrest", doses: [], done: {}, given: {} };
  physio(s);
  doses.forEach((d, i) => s.doses.push({ id: d, at: 1 + i, route: "proc" }));
  for (let i = 0; i < secs; i++) {
    s.t += 1; physio(s);
    const p = activePatient(s);
    if (hold) p.rhythm = "vf";
    mutate?.(p);
  }
  return activePatient(s);
}

// ---- The air goes in, and only when somebody is bagging ---------------------
{
  const bagged = arrest(["bvm"]);
  const idle = arrest(["opa"]);
  check("bagging an unprotected airway in arrest fills the stomach",
    bagged.gastricVolume > 0.5, `${bagged.gastricVolume.toFixed(3)} L`);
  check("and an airway with nobody bagging stays empty",
    idle.gastricVolume === 0, `${idle.gastricVolume.toFixed(3)} L`);
  check("the pressure the squeeze generates is what drives it",
    bagged.inflationPressure > 5 && idle.inflationPressure === 0,
    `${bagged.inflationPressure.toFixed(1)} against ${idle.inflationPressure.toFixed(1)} cmH2O`);
}

// ---- What each airway is worth, which is the `seal` field being read --------
{
  const bare = arrest(["bvm"]);
  const opa = arrest(["opa", "bvm"]);
  const sga = arrest(["sga", "bvm"]);
  const ett = arrest(["ett", "bvm"]);
  check("an oral airway protects the esophagus not at all",
    opa.gastricVolume > bare.gastricVolume * 0.9 && opa.airwaySeal === 0,
    `${opa.gastricVolume.toFixed(3)} L against ${bare.gastricVolume.toFixed(3)}, seal ${opa.airwaySeal}`);
  check("a supraglottic airway cuts it well down",
    sga.gastricVolume < bare.gastricVolume * 0.6 && sga.gastricVolume > 0.05,
    `${sga.gastricVolume.toFixed(3)} L, seal ${sga.airwaySeal.toFixed(2)}`);
  check("and a cuffed tube all but closes it",
    ett.gastricVolume < 0.1 && ett.airwaySeal === 1,
    `${ett.gastricVolume.toFixed(3)} L, seal ${ett.airwaySeal.toFixed(2)}`);
  // The route is the pressure against the sphincter, not the volume the chest
  // refused: an SGA lowers resistance, so the chest takes more of the squeeze
  // and refuses less, and it insufflates anyway.
  check("it is the pressure and not the volume the chest refused",
    sga.gastricVolume > 0.05 && sga.ventRefusedPerMin <= bare.ventRefusedPerMin,
    `sga refused ${sga.ventRefusedPerMin.toFixed(3)} L/min against bare ${bare.ventRefusedPerMin.toFixed(3)}`);
}

// ---- A patient with tone holds the sphincter shut ---------------------------
{
  // Same bagging, perfusing rhythm: the opening pressure is four times higher
  // with tone, and a bag squeeze does not reach it.
  const toned = arrest(["bvm"], { hold: false, mutate: (p) => { p.rhythm = "sinus"; } });
  check("a patient with sphincter tone does not insufflate at bagging pressures",
    toned.gastricVolume === 0, `${toned.gastricVolume.toFixed(3)} L at ${toned.inflationPressure.toFixed(1)} cmH2O`);
}

// ---- What a full stomach costs ----------------------------------------------
{
  const full = arrest(["bvm"]);
  check("a stomach full of air stiffens the chest",
    full.gastricComplianceFactor < 0.85, full.gastricComplianceFactor.toFixed(3));
  // And the cost reaches the breath: the same bag against a splinted diaphragm
  // delivers less. Forced, so this measures the consequence and not the filling.
  const splinted = arrest(["bvm"], { secs: 120, mutate: (p) => { p.gastricVolume = 2.5; } });
  const clear = arrest(["bvm"], { secs: 120, mutate: (p) => { p.gastricVolume = 0; } });
  check("and the delivered breath gets smaller for it",
    splinted.vt < clear.vt * 0.95, `${splinted.vt.toFixed(3)} L against ${clear.vt.toFixed(3)}`);
}

// ---- It comes back up, and it empties ---------------------------------------
{
  let brought = 0;
  for (let i = 0; i < 20; i++) {
    const s = { t: 0, scen: "vfArrest", doses: [{ id: "bvm", at: 1, route: "proc" }], done: {}, given: {} };
    physio(s);
    let seen = false;
    for (let t = 0; t < 600; t++) {
      s.t += 1; physio(s);
      const p = activePatient(s); p.rhythm = "vf";
      if ((p.airwayFluid || 0) > 0.05) seen = true;
    }
    if (seen) brought++;
  }
  // Reported in roughly a fifth to a third of bag-mask resuscitations.
  check("a distended stomach brings something up about as often as it is reported to",
    brought >= 2 && brought <= 9, `${brought}/20 runs over ten minutes`);
}
{
  // It vents, slowly. Seeded rather than bagged in and then stopped: clearing
  // the dose record does not stop a running procedure, so a run that tried
  // that was still bagging and still filling.
  const s = { t: 0, scen: "vfArrest", doses: [], done: {}, given: {} };
  physio(s);
  activePatient(s).gastricVolume = 1.5;
  const start = activePatient(s).gastricVolume;
  for (let t = 0; t < 1800; t++) { s.t += 1; physio(s); activePatient(s).rhythm = "vf"; }
  const after = activePatient(s).gastricVolume;
  check("the air leaves on its own when nothing is pushing more in",
    after < start * 0.5 && after > 0, `${start.toFixed(3)} L down to ${after.toFixed(3)}`);
  check("and it takes its time about it, because no tool here empties a stomach",
    after > start * 0.05, `${(100 * after / start).toFixed(1)}% left after thirty minutes`);
}

console.log(`${pass} passed, ${fail} failed`);
