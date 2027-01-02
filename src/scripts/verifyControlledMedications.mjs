// verifyControlledMedications.mjs: the controlled medicine box rules (src/sim3d/shift/controlledBox.js),
// the shift-start count with the partner, witnessed waste, seals and the discrepancy report (W182).
//   node src/scripts/verifyControlledMedications.mjs
import { readFileSync } from "node:fs";
import {
  CONTROLLED_MEDS, normalizeControlledBox, createControlledBox, expectedNow, reconcile, breakSeal,
  countWithPartner, dispense, waste, fileDiscrepancy, checkDiscrepancy, controlledLines, DISCREPANCY_REASONS,
} from "../sim3d/shift/controlledBox.js";
import { normalizeSetup } from "../sim3d/shift/shiftSetup.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL("../" + p.replace(/^src\//, ""), import.meta.url), "utf8");

const box0 = createControlledBox();
check("a fresh box starts sealed and locked", box0.sealed === true && box0.open === false && box0.sealBrokenAt === null);
check("the medicines are the three the 3D call already names", CONTROLLED_MEDS.map((m) => m.id).join(",") === "epinephrine,glucagon,naloxone");
check("the box starts with its expected count of each medicine", CONTROLLED_MEDS.every((m) => box0.counts[m.id] === m.expected && m.expected === 2));
check("nobody has counted it at the start", box0.countedBy === null && reconcile(box0).length === 0);

// ---- seal and shift-start count -------------------------------------------------------------
{
  const b1 = breakSeal(box0, { at: 10 });
  check("breaking the seal opens the box and records when", b1.ok && b1.box.sealed === false && b1.box.open === true && b1.box.sealBrokenAt === 10
    && b1.text.includes("Break") === false && b1.text.includes("break the seal"));
  const again = breakSeal(b1.box);
  check("a broken seal cannot break twice", !again.ok && /already broken/.test(again.why) && again.box.sealed === false);

  const noPartner = countWithPartner(box0, { partner: "" });
  check("the shift-start count needs the partner", !noPartner.ok && /partner/.test(noPartner.why) && noPartner.box.sealed === true);
  const counted = countWithPartner(box0, { partner: "Sam", at: 20 });
  check("the count with the partner breaks the seal and records who counted",
    counted.ok && counted.box.sealed === false && counted.box.countedBy.partner === "Sam" && counted.box.countedBy.player === "you"
    && counted.box.countedAt === 20 && counted.box.history.some((h) => h.action === "count" && h.witness === "Sam"));
  check("a clean count files no discrepancy and names the counts", !counted.report && counted.mismatch.length === 0
    && counted.text.includes("You and Sam count") && counted.text.includes("Epinephrine 2"));
  const short = countWithPartner(box0, { partner: "Sam", counts: { epinephrine: 1 }, at: 30 });
  check("a count that differs from the sheet files a discrepancy report to the supervisor",
    short.ok && short.mismatch.length === 1 && short.mismatch[0].med === "epinephrine" && short.report?.to === "supervisor"
    && short.box.discrepancies.length === 1 && short.text.includes("supervisor"));
  check("the stored box comes back whole", normalizeControlledBox(JSON.parse(JSON.stringify(short.box))).discrepancies.length === 1
    && normalizeControlledBox(short.box).counts.epinephrine === 1);
  const setup = normalizeSetup({ level: "paramedic", rig: "ambALS", controlledBox: counted.box });
  check("the shift setup keeps the box state across calls", setup.controlledBox?.countedBy?.partner === "Sam" && setup.controlledBox.sealed === false);
  check("a setup without a box does not invent one", normalizeSetup({ level: "paramedic", rig: "ambALS" }).controlledBox === undefined);
}

// ---- witnessed waste -------------------------------------------------------------------------
{
  const open = breakSeal(box0).box;
  const sealedTry = waste(box0, "epinephrine", { witness: "Sam" });
  check("waste from a sealed box is refused", !sealedTry.ok && /sealed/.test(sealedTry.why) && sealedTry.box.counts.epinephrine === 2);
  const noWitness = waste(open, "epinephrine", { witness: "" });
  check("waste without a witness is refused and counts nothing", !noWitness.ok && /witness/.test(noWitness.why) && noWitness.box.counts.epinephrine === 2 && noWitness.box.wastes.length === 0);
  const done = waste(open, "epinephrine", { witness: "Sam", at: 40, reason: "broken ampule" });
  check("waste with a witness counts down and logs both names", done.ok && done.box.counts.epinephrine === 1
    && done.box.wastes.length === 1 && done.box.wastes[0].witness === "Sam" && done.box.wastes[0].reason === "broken ampule"
    && done.text.includes("Sam"));
  check("a logged waste reconciles with the sheet", expectedNow(done.box).epinephrine === 1 && reconcile(done.box).length === 0);
  const given = dispense(done.box, "epinephrine", { at: 50 });
  check("a medicine taken from the open box comes off the count", given.ok && given.box.counts.epinephrine === 0 && expectedNow(given.box).epinephrine === 0);
  const empty = waste(given.box, "epinephrine", { witness: "Sam" });
  check("an empty slot cannot be wasted", !empty.ok && /no epinephrine left/.test(empty.why));
}

// ---- discrepancy reports ---------------------------------------------------------------------
{
  const open = breakSeal(box0).box;
  const manual = fileDiscrepancy(open, { text: DISCREPANCY_REASONS[1], at: 60 });
  check("a crew member can file a discrepancy report to the supervisor", manual.ok && manual.report.to === "supervisor"
    && manual.report.text === DISCREPANCY_REASONS[1] && manual.box.discrepancies.length === 1
    && manual.report.lines[0] === "To your supervisor" && manual.text.startsWith("Discrepancy report filed to your supervisor"));
  const blank = fileDiscrepancy(open, { text: "  " });
  check("an empty discrepancy report is refused", !blank.ok && /Write/.test(blank.why) && blank.box.discrepancies.length === 0);
  const okCheck = checkDiscrepancy(open);
  check("checking a matching count files nothing", !okCheck.ok && /matches/.test(okCheck.why));
  const bad = { ...open, counts: { ...open.counts, naloxone: 1 } };
  const auto = checkDiscrepancy(bad, { at: 70 });
  check("checking a mismatched count files the report with the item and counts", auto.ok && auto.report.to === "supervisor"
    && /Naloxone shows 1, expected 2/.test(auto.report.text) && auto.report.lines.some((l) => /Naloxone: 1 in the box, 2 expected/.test(l)));
  const lines = controlledLines({ ...auto.box, wastes: [{ med: "glucagon", name: "Glucagon", witness: "Sam", at: 12 }] });
  check("the controlled box lines name the seal, who counted, counts, waste and the supervisor report",
    lines.some((l) => /open, seal broken/.test(l)) && lines.some((l) => /Wasted Glucagon with Sam/.test(l))
    && lines.some((l) => /Discrepancy report to your supervisor/.test(l)));
}

// ---- wiring into the station, the cabinet ring and the crew review ---------------------------
{
  const station = src("src/sim3d/shift/stationSignOn.js");
  const call = src("src/sim3d/game/call3d.js");
  const panel = src("src/sim3d/shift/shiftPanel.js");
  const ui = src("src/sim3d/call/transportUi.js");
  check("the station ring offers the controlled box count with the partner",
    /signon_controlled/.test(station) && /countWithPartner\(box\(\), \{ partner: partnerName\(\) \}\)/.test(station)
    && /Break the seal and count the box with your partner/.test(station));
  check("the call ring offers breaking the seal, witnessed waste and a discrepancy report",
    /controlled_box/.test(call) && /breakSeal\(getBox\(\)\)/.test(call) && /wasteControlled\(getBox\(\), m\.id, \{ witness: witnessName\(\) \}\)/.test(call)
    && /fileDiscrepancy\(getBox\(\), \{ text: why \}\)/.test(call) && /controlled_discrepancy/.test(call));
  check("the controlled box rides in the call result for the crew review", /controlledBox: getBox\(\)/.test(call));
  check("the crew review shows the waste log and the supervisor report", /Controlled medicine box/.test(panel) && /controlledLines\(result\.controlledBox\)/.test(panel)
    && /boxNotable/.test(panel));
  check("the controlled box is not wired into the patient care report form", !/controlledBox/.test(ui));
}

void countWithPartner; void dispense; void expectedNow;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
