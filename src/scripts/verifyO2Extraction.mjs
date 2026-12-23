// verifyO2Extraction.mjs: causal checks for the microvascular oxygen-extraction
// defect (physio/inflammation.js writes it, physio/metabolic.js reads it)
// against the real engine, not reconstructed formulas.
// Run: node src/scripts/verifyO2Extraction.mjs
import { physio, activePatient } from "../physiology.js";
import { updateInflammation } from "../physio/inflammation.js";
import { Patient } from "../physio/patient.js";

let pass = 0, fail = 0;
const check = (label, ok, info = "") => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${label.padEnd(66)} ${info}`); };

function run(scen, minutes) {
  const s = { scen, t: 0, doses: [], given: {}, activePatientId: null };
  for (let T = 2; T <= minutes * 60; T += 2) { s.t = T; physio(s); }
  return activePatient(s);
}

console.log("[THE FIELD IS WRITTEN FROM CYTOKINE LOAD, AND ONLY FROM IT]");
{
  // Direct unit check on the writer, both sides: a patient with a pathogen
  // burden gets a defect, a patient without one is left at exactly zero.
  const septic = new Patient({});
  septic.pathogenBurden = 0.6;
  for (let i = 0; i < 60; i++) updateInflammation(septic, 1);
  const well = new Patient({});
  for (let i = 0; i < 60; i++) updateInflammation(well, 1);
  check("a pathogen burden produces a defect", septic.o2ExtractionDefect > 0, septic.o2ExtractionDefect.toFixed(3));
  check("no pathogen burden leaves it at zero", well.o2ExtractionDefect === 0, String(well.o2ExtractionDefect));
  check("it tracks cytokineLoad, not the raw burden",
    Math.abs(septic.o2ExtractionDefect - 0.20 * septic.cytokineLoad) < 1e-9,
    `${septic.o2ExtractionDefect.toFixed(4)} vs cyt ${septic.cytokineLoad.toFixed(4)}`);
  check("it stays inside 0-1", septic.o2ExtractionDefect >= 0 && septic.o2ExtractionDefect <= 1);
  // A condition that sets a higher value of its own is not overwritten
  // downward: the same Math.max ratchet as every other consequence here.
  const claimed = new Patient({});
  claimed.pathogenBurden = 0.2; claimed.o2ExtractionDefect = 0.4;
  updateInflammation(claimed, 1);
  check("a condition's own higher value survives the ratchet", claimed.o2ExtractionDefect === 0.4, claimed.o2ExtractionDefect.toFixed(3));
}

console.log("[IT REACHES THE OBSERVABLE AT THE FAR END]");
{
  // The point of the term: tissue oxygen use falls and lactate rises while
  // bulk delivery is UNIMPAIRED. Both sides are asserted, because a lactate
  // that rose on a collapsing delivery would prove nothing about extraction.
  const p = run("septicShock", 30);
  check("delivery is not the limit here", p.do2 > 800, `do2 ${Math.round(p.do2)}`);
  check("a defect is present", (p.o2ExtractionDefect ?? 0) > 0.03, (p.o2ExtractionDefect ?? 0).toFixed(3));
  check("tissue cannot take up all it needs", p.actualVO2 < p.vo2Demand * 0.98,
    `vo2 ${Math.round(p.actualVO2)} of demand ${Math.round(p.vo2Demand)}`);
  check("energy failure is real but not histotoxic-deep",
    p.energyFailure > 0.02 && p.energyFailure < 0.25, p.energyFailure.toFixed(3));
  check("lactate crosses the Sepsis-3 threshold", p.lactate > 2, p.lactate.toFixed(2));
  check("and stays inside the enrolled-cohort band", p.lactate < 8, p.lactate.toFixed(2));
  check("the patient is not acidotic to the floor", p.ph > 7.3, p.ph.toFixed(2));
}

console.log("[THE SIGNATURE SEPARATES IT FROM DELIVERY FAILURE]");
{
  // The bedside discriminator, and the reason this lesion needed its own
  // state: a HIGH venous saturation beside a high lactate. Cardiogenic shock
  // must still show the opposite, or the two lesions are not distinguishable.
  // Fifteen minutes, not thirty: by thirty this engine's cardiogenic patient
  // has arrested, and a dead patient's svO2 of zero would pass the contrast
  // without proving anything. The comparison only means something while both
  // patients still have a circulation, so that is asserted first.
  const sep = run("septicShock", 15);
  const cardio = run("cardiogenicShock", 15);
  check("both patients still have a circulation", sep.do2 > 0 && cardio.do2 > 0,
    `do2 ${Math.round(sep.do2)} / ${Math.round(cardio.do2)}`);
  check("septic: venous saturation stays high", sep.svO2 > 65, `svO2 ${Math.round(sep.svO2)}`);
  check("cardiogenic: venous saturation is low", cardio.svO2 < 55, `svO2 ${Math.round(cardio.svO2)}`);
  check("both carry a raised lactate", sep.lactate > 1.8 && cardio.lactate > 1.8,
    `${sep.lactate.toFixed(2)} / ${cardio.lactate.toFixed(2)}`);
  check("cardiogenic is delivery-limited, not extraction-limited",
    (cardio.o2ExtractionDefect ?? 0) === 0 && cardio.do2 < sep.do2 * 0.5,
    `def ${(cardio.o2ExtractionDefect ?? 0).toFixed(2)}, do2 ${Math.round(cardio.do2)} vs ${Math.round(sep.do2)}`);
}

console.log("[SEVERITY FOLLOWS THE CYTOKINE SIGNAL, AND NOTHING ELSE GAINS IT]");
{
  const toxic = run("toxicShockSyndrome", 30);
  const panc = run("acutePancreatitis", 30);
  const bleed = run("upperGIBleed", 30);
  check("a bigger cytokine load means a bigger defect",
    toxic.o2ExtractionDefect > panc.o2ExtractionDefect,
    `${toxic.o2ExtractionDefect.toFixed(3)} vs ${panc.o2ExtractionDefect.toFixed(3)}`);
  check("sterile inflammation gets it too", panc.o2ExtractionDefect > 0, panc.o2ExtractionDefect.toFixed(3));
  check("hemorrhage gets none of it", (bleed.o2ExtractionDefect ?? 0) === 0, String(bleed.o2ExtractionDefect ?? 0));
  check("and hemorrhage's lactate is untouched by this term", bleed.lactate < 2, bleed.lactate.toFixed(2));
}

console.log(`\n${fail === 0 ? "ALL PASS" : "FAILURES"}: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
