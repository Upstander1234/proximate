// verifyExtrication.mjs: the extrication devices and their rules (src/ems/extrication/devices.js,
// kit.js), plus the stock and wiring text in the existing truck panels.
//   node src/scripts/verifyExtrication.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  DEVICES, DEVICE_IDS, STRAP_ORDER, SUPPORT_DEVICES, PATIENT_MOVES,
  truckEquipment, truckEquipmentLine,
} from "../ems/extrication/devices.js";
import { createExtricationKit } from "../ems/extrication/kit.js";
import { LOOSE } from "../world/gravity.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const copy = (k) => JSON.stringify(k.state);
const make = (opts = {}) => {
  const records = [], notes = [], log = [];
  const kit = createExtricationKit({
    record: (kind, extra) => { records.push({ kind, ...extra }); log.push(extra); },
    note: (t) => notes.push(t),
    now: () => (records.length + 1) * 10,
    ...opts,
  });
  return { kit, records, notes, log };
};
/** Pick a device up and set it down beside the patient. */
const bring = (kit, id, people = 2) => {
  const a = kit.pickUp(id, { people });
  if (!a.ok) throw new Error(`could not bring ${id}: ${a.why}`);
  const b = kit.setDown(id);
  if (!b.ok) throw new Error(`could not set ${id} down: ${b.why}`);
};

console.log("\n[DEVICES AND STOCK]");
check("all six Wishlist devices exist", DEVICE_IDS.join(",") === "scoop,board,headBlocks,straps,vacuum,ked", DEVICE_IDS.join(","));
check("every device has a name, weight and carry rule", DEVICE_IDS.every((id) => DEVICES[id].name && DEVICES[id].kg > 0 && DEVICES[id].carry.people >= 1 && DEVICES[id].carry.hands >= 1));
check("the scoop is carried by two", DEVICES.scoop.carry.people === 2, String(DEVICES.scoop.carry.people));
check("the board takes two hands", DEVICES.board.carry.hands === 2, String(DEVICES.board.carry.hands));
check("three patient straps: chest, hips, legs", STRAP_ORDER.join(",") === "chest,hips,legs", STRAP_ORDER.join(","));
check("four support devices, one at a time", SUPPORT_DEVICES.join(",") === "scoop,board,vacuum,ked", SUPPORT_DEVICES.join(","));
check("the equipment is listed for the truck and panels", truckEquipment().length === 6 && /Scoop stretcher/.test(truckEquipmentLine()) && /KED/.test(truckEquipmentLine()));
check("the gravity table has a loose body for each device", /scoopStretcher/.test(src("src/world/gravity.js")) && /vacuumMattress/.test(src("src/world/gravity.js")) && /longBoard/.test(src("src/world/gravity.js")));
check("the bag manifest and bag panel list the truck's equipment", /truckEquipment/.test(src("src/sim3d/equipment/bagManifest.js")) && /Equipment on the truck/.test(src("src/sim3d/equipment/bagPanel.js")));
check("the station readiness board lists the truck's equipment", /truckEquipment/.test(src("src/sim3d/shift/stationReadiness.js")) && /Extrication equipment/.test(src("src/sim3d/shift/readiness.js")));
check("the supply shelves panel lists the truck's equipment", /truckEquipment/.test(src("src/sim3d/shift/shelfPanel.js")) && /Extrication equipment on the truck/.test(src("src/sim3d/shift/shelfPanel.js")));
check("every device has a loose weight entry name in the view", DEVICE_IDS.every((id) => new RegExp(id === "headBlocks" ? "headBlocks" : id === "straps" ? "strapsPouch" : id === "scoop" ? "scoopStretcher" : id === "board" ? "longBoard" : id === "vacuum" ? "vacuumMattress" : "ked").test(src("src/sim3d/equipment/extricationView.js"))));

console.log("\n[LONG BACKBOARD AND HEAD BLOCKS]");
{
  const { kit, records, notes } = make();
  const r0 = kit.boardApply();
  check("a board still in the ambulance refuses to apply", !r0.ok && /Bring the long backboard/.test(r0.why), r0.why);
  check("and nothing changed", kit.state.board.where === "stowed" && kit.patientFree() === true);
  bring(kit, "board");
  const r1 = kit.boardApply();
  check("the board goes under the patient", r1.ok && kit.state.board.applied && !kit.patientFree(), r1.why);
  check("a device on the patient blocks rolling, sitting up, walking and transfer", kit.blockedMoves().map((b) => b.move).join(",") === Object.keys(PATIENT_MOVES).join(",") && !kit.canMove("roll").ok && /long backboard/.test(kit.canMove("roll").why), kit.canMove("roll").why);
  check("applying a second support device is refused", (() => { bring(kit, "vacuum"); const r = kit.vacuumApply(); return !r.ok && /already on the long backboard/.test(r.why) && !kit.state.vacuum.applied; })(), kit.vacuumApply().why);
  bring(kit, "headBlocks");
  check("head blocks cannot be applied to a patient with no board or scoop", (() => {
    const { kit: k2 } = make(); bring(k2, "headBlocks");
    const r = k2.headBlocksApply();
    return !r.ok && /long backboard or a scoop/.test(r.why);
  })());
  check("head blocks go on a board", kit.headBlocksApply().ok && kit.state.headBlocks.applied);
  const bWhileHead = kit.boardRemove();
  check("the board refuses to come out while head blocks are on it", !bWhileHead.ok && /head blocks/.test(bWhileHead.why), bWhileHead.why);
  check("head blocks refuse to come off while strapped", kit.strapHeadBlocks().ok && !kit.headBlocksRemove().ok && /Unstrap/.test(kit.headBlocksRemove().why));
  check("unstrapping and taking the head blocks off works", kit.unstrapHeadBlocks().ok && kit.headBlocksRemove().ok && !kit.state.headBlocks.applied);
  check("the board then comes off", kit.boardRemove().ok && !kit.state.board.applied && kit.patientFree() && kit.canMove("roll").ok);
  check("the use was recorded with the device and action", records.some((e) => e.kind === "extrication" && e.device === "board" && e.action === "apply") && records.some((e) => e.kind === "extrication" && e.device === "board" && e.action === "remove"));
  check("the feed got plain sentences", notes.some((t) => /long backboard is under the patient/.test(t)));
}

console.log("\n[SCOOP STRETCHER]");
{
  const { kit } = make();
  bring(kit, "scoop");
  check("the scoop refuses to slide before it is split", !kit.scoopSlide().ok && /Split the scoop/.test(kit.scoopSlide().why));
  check("the scoop refuses to latch before it is under", !kit.scoopLatch().ok && /Slide the scoop halves/.test(kit.scoopLatch().why));
  check("splitting opens the two halves", kit.scoopSplit().ok && kit.state.scoop.split === true && !kit.onPatient("scoop"));
  check("the split scoop slides under", kit.scoopSlide().ok && kit.state.scoop.under && kit.onPatient("scoop") && !kit.patientFree());
  check("the under scoop latches", kit.scoopLatch().ok && kit.state.scoop.latched);
  check("a latched scoop refuses to come out before unlatching", !kit.scoopOut().ok && /Unlatch/.test(kit.scoopOut().why));
  check("unlatching works", kit.scoopUnlatch().ok && !kit.state.scoop.latched);
  check("with straps off the scoop slides out and closes", kit.scoopOut().ok && !kit.state.scoop.under && !kit.state.scoop.split && kit.patientFree());
  check("a closed scoop refuses to close again", !kit.scoopClose().ok);
  check("splitting and closing round-trips", kit.scoopSplit().ok && kit.scoopClose().ok && !kit.state.scoop.split);
}

console.log("\n[PATIENT STRAPS COUNTED PER DEVICE]");
{
  const { kit } = make();
  bring(kit, "board"); kit.boardApply();
  bring(kit, "straps");
  check("a strap on a device not on the patient is refused", !kit.applyStrap("scoop", "chest").ok);
  check("the chest strap goes on the board", kit.applyStrap("board", "chest").ok && kit.strapCount("board") === 1);
  check("the same strap cannot be applied twice", !kit.applyStrap("board", "chest").ok && /already on/.test(kit.applyStrap("board", "chest").why));
  check("the scoop's strap count is still zero", kit.strapCount("scoop") === 0);
  check("the hip and leg straps go on", kit.applyStrap("board", "hips").ok && kit.applyStrap("board", "legs").ok && kit.allStrapsOn("board"));
  check("the board refuses to come off while strapped", !kit.boardRemove().ok && /straps/.test(kit.boardRemove().why));
  check("one strap comes off alone", kit.removeStrap("board", "hips").ok && kit.strapCount("board") === 2);
  check("all straps come off at once", kit.removeStraps("board").ok && kit.strapCount("board") === 0);
  check("removing the board now works and frees the patient", kit.boardRemove().ok && kit.patientFree());
  check("no straps are fitted ask-per-device after removal", kit.strapCount("scoop") === 0 && kit.strapCount("vacuum") === 0);
}

console.log("\n[VACUUM MATTRESS]");
{
  const { kit } = make();
  check("the vacuum refuses to be drawn before the patient is on it", !kit.drawVacuum().ok && /not on the vacuum/.test(kit.drawVacuum().why));
  bring(kit, "vacuum");
  check("it starts soft with the valve open", kit.state.vacuum.valve === "open" && kit.state.vacuum.rigid === false);
  check("the patient goes onto the soft mattress", kit.vacuumApply().ok && kit.state.vacuum.applied && !kit.state.vacuum.rigid);
  check("a soft vacuum mattress refuses a lift", !kit.liftPatient("vacuum", { people: 2 }).ok && /still soft/.test(kit.liftPatient("vacuum", { people: 2 }).why));
  check("drawing the vacuum sets it rigid and closes the valve", kit.drawVacuum().ok && kit.state.vacuum.rigid && kit.state.vacuum.valve === "closed");
  check("drawing it twice is refused", !kit.drawVacuum().ok && /already rigid/.test(kit.drawVacuum().why));
  bring(kit, "straps");
  for (const s of STRAP_ORDER) kit.applyStrap("vacuum", s);
  check("strapped and rigid, two rescuers can lift it", kit.liftPatient("vacuum", { people: 2 }).ok);
  check("one rescuer cannot lift it", !kit.liftPatient("vacuum", { people: 1 }).ok);
  check("a rigid mattress refuses removal", !kit.vacuumRemove().ok);
  check("opening the valve makes it soft again", kit.openVacuum().ok && !kit.state.vacuum.rigid && kit.state.vacuum.valve === "open");
  check("with straps still on, removal is refused", !kit.vacuumRemove().ok && /straps/.test(kit.vacuumRemove().why));
  kit.removeStraps("vacuum");
  check("soft and unstrapped it slides out and frees the patient", kit.vacuumRemove().ok && !kit.state.vacuum.applied && kit.patientFree());
  check("opening an already open valve is refused", !kit.openVacuum().ok);
}

console.log("\n[KED VEST]");
{
  const { kit } = make();
  bring(kit, "ked");
  const r0 = kit.kedApply();
  check("the KED refuses a supine patient", !r0.ok && /sitting up/.test(r0.why), r0.why);
  check("sitting the patient up lets the KED on", kit.setPatientPosition("sitting").ok && kit.kedApply().ok && kit.state.ked.applied && !kit.patientFree());
  check("the collar goes on", kit.kedCollarOn().ok && kit.state.ked.collar);
  check("KED straps go on one at a time", kit.strapKed("chest").ok && kit.strapKed("hips").ok && kit.strapKed("legs").ok && kit.allKedStrapsOn());
  check("removing the KED while strapped is refused", !kit.kedRemove().ok && /straps/.test(kit.kedRemove().why));
  check("taking the collar off while strapped is refused", !kit.kedCollarOff().ok && /straps/.test(kit.kedCollarOff().why));
  check("all KED straps come off", kit.removeKedStraps().ok && kit.kedStrapCount() === 0);
  check("the collar then comes off", kit.kedCollarOff().ok && !kit.state.ked.collar);
  check("the KED then comes off and frees the patient", kit.kedRemove().ok && !kit.state.ked.applied && kit.patientFree());
  check("a KED patient with no board or scoop cannot take head blocks", (() => { bring(kit, "headBlocks"); return !kit.headBlocksApply().ok && /long backboard or a scoop/.test(kit.headBlocksApply().why); })());
}

console.log("\n[LIFTING AND CARRYING]");
{
  const { kit } = make();
  bring(kit, "board"); kit.boardApply(); bring(kit, "straps");
  for (const s of STRAP_ORDER) kit.applyStrap("board", s);
  check("a strapped board refuses one rescuer", !kit.liftPatient("board", { people: 1, headEnd: true }).ok && /two people/.test(kit.liftPatient("board", { people: 1, headEnd: true }).why));
  check("two rescuers without a partner at the head end are refused", !kit.liftPatient("board", { people: 2, headEnd: false }).ok && /head end/.test(kit.liftPatient("board", { people: 2 }).why));
  check("two rescuers with a partner at the head end can lift the board", kit.liftPatient("board", { people: 2, headEnd: true }).ok);
  check("a board with no straps refuses to lift", (() => {
    const { kit: k2 } = make(); bring(k2, "board"); k2.boardApply();
    return !k2.liftPatient("board", { people: 2, headEnd: true }).ok && /Strap/.test(k2.liftPatient("board", { people: 2, headEnd: true }).why);
  })());

  const { kit: k3 } = make();
  check("a scoop cannot be picked up by one person", !k3.pickUp("scoop", { people: 1 }).ok && /two people/.test(k3.pickUp("scoop", { people: 1 }).why));
  check("two people pick up the scoop", k3.pickUp("scoop", { people: 2 }).ok && k3.state.scoop.where === "carried" && k3.weightCarried() === DEVICES.scoop.kg);
  check("both hands full of scoop refuses the two-handed board", !k3.pickUp("board").ok && /hands/.test(k3.pickUp("board").why));
  check("setting the scoop down works and leaves it on the ground", k3.setDown("scoop", { x: 1, z: 2, yaw: 0.5 }).ok && k3.state.scoop.where === "down" && k3.state.scoop.x === 1 && k3.state.scoop.z === 2);
  check("setting it down again is refused", !k3.setDown("scoop").ok);
  check("the board can now be picked up and carried", k3.pickUp("board").ok && k3.weightCarried() === DEVICES.board.kg);
  const { kit: k4 } = make(); bring(k4, "ked"); k4.setPatientPosition("sitting"); k4.kedApply();
  check("a device on the patient refuses a pick-up", !k4.pickUp("ked").ok && /on the patient/.test(k4.pickUp("ked").why));
  bring(k4, "straps");
  check("a carried straps pouch uses one hand and can be set down", k4.pickUp("straps").ok && k4.state.straps.where === "carried" && k4.setDown("straps").ok);
}

console.log("\n[ACTIONS AND REFUSALS]");
{
  const { kit, notes } = make();
  const labels = () => kit.actions().map((a) => a.label);
  bring(kit, "board"); bring(kit, "headBlocks"); bring(kit, "vacuum"); bring(kit, "ked"); bring(kit, "straps"); bring(kit, "scoop");
  check("the actions offer plain labels for the devices", ["Apply the long backboard", "Apply head blocks", "Apply the vacuum mattress", "Apply the KED", "Split the scoop stretcher"].every((l) => labels().includes(l)), labels().join(" | "));
  check("the KED apply is disabled with its reason while supine", (() => { const a = kit.actions().find((x) => x.id === "ext_ked_apply"); return a.disabled && /sitting up/.test(a.reason); })());
  const before = copy(kit);
  const refused = kit.actions().find((x) => x.id === "ext_ked_apply").run();
  check("running a refused action changes nothing and says why", !refused.ok && copy(kit) === before && notes.some((t) => /sitting up/.test(t)));
  kit.boardApply();
  check("with a board on, head blocks are enabled", (() => { const a = kit.actions().find((x) => x.id === "ext_head_apply"); return !a.disabled; })());
  kit.headBlocksApply();
  check("the actions now say Remove the head blocks", labels().includes("Remove the head blocks"));
  check("the label updates to Draw the vacuum after applying", (() => { const { kit: k } = make(); bring(k, "vacuum"); k.vacuumApply(); return k.actions().map((a) => a.label).includes("Draw the vacuum") && k.actions().map((a) => a.label).includes("Remove the vacuum mattress"); })());
  bring(kit, "straps");
  kit.applyStrap("board", "chest");
  check("the ring offers Remove straps once one is on", labels().includes("Remove straps from the board") && labels().some((l) => /Remove the chest strap from the board/.test(l)), labels().filter((l) => /strap/.test(l)).join(" | "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
