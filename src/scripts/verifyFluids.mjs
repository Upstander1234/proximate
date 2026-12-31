// verifyFluids.mjs: the IV fluid line and its rules (src/ems/fluids/devices.js, kit.js), plus the
// stock and wiring text in the existing truck panels.
//   node src/scripts/verifyFluids.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  FLUID_BAGS, FLUID_BAG_IDS, FLUID_TYPES, DRIP_FACTOR, TUBING, PRESSURE_BAG, truckFluids, truckFluidsLine,
} from "../ems/fluids/devices.js";
import { createFluidKit, initialFluidState } from "../ems/fluids/kit.js";
import { LOOSE } from "../world/gravity.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const copy = (k) => JSON.stringify(k.state);
const make = (opts = {}) => {
  const records = [], notes = [];
  const kit = createFluidKit({
    record: (kind, extra) => records.push({ kind, ...extra }),
    note: (t) => notes.push(t),
    now: () => records.length * 10,
    ...opts,
  });
  return { kit, records, notes };
};
/** A line that is primed, bubble free, hung, attached and running, ready for the drip. */
const ready = (kit) => {
  if (!kit.spikeBag("ns1000").ok) throw new Error("spike failed");
  if (!kit.primeChamber().ok) throw new Error("chamber failed");
  if (!kit.primeLine().ok) throw new Error("prime failed");
  if (!kit.clearBubbles().ok) throw new Error("clear failed");
  if (!kit.hangBag(1.8).ok) throw new Error("hang failed");
  if (!kit.attachLine().ok) throw new Error("attach failed");
  if (!kit.openClamp().ok) throw new Error("clamp failed");
};

console.log("\n[DEVICES AND STOCK]");
check("three fluid bags with types and sizes", FLUID_BAG_IDS.join(",") === "ns500,ns1000,lr1000" && FLUID_BAGS.ns500.ml === 500 && FLUID_BAGS.ns1000.ml === 1000 && FLUID_BAGS.lr1000.ml === 1000, FLUID_BAG_IDS.join(","));
check("both fluid types exist: normal saline and lactated Ringer's", FLUID_TYPES.ns.name === "0.9% sodium chloride" && FLUID_TYPES.lr.name === "lactated Ringer's");
check("every bag has a name, a short name and a weight", FLUID_BAG_IDS.every((id) => FLUID_BAGS[id].name && FLUID_BAGS[id].short && FLUID_BAGS[id].kg > 0 && FLUID_TYPES[FLUID_BAGS[id].fluid]));
check("the tubing has a drip factor and a weight", TUBING.dropFactor === DRIP_FACTOR && DRIP_FACTOR === 10 && TUBING.kg > 0);
check("the pressure bag has a set pressure and a weight", PRESSURE_BAG.targetMmHg === 300 && PRESSURE_BAG.kg > 0);
check("the truck stock lists the bags, tubing and pressure bag", truckFluids().length === 5 && /500 mL/.test(truckFluidsLine()) && /1 L/.test(truckFluidsLine()) && /IV tubing/.test(truckFluidsLine()) && /Pressure infuser bag/.test(truckFluidsLine()));
check("every stock item has a weight for the panels", truckFluids().every((f) => f.id && f.name && f.kg > 0 && f.note));
check("the gravity table has a loose body for each part", /ivBag/.test(src("src/world/gravity.js")) && /ivTubing/.test(src("src/world/gravity.js")) && /ivPressureBag/.test(src("src/world/gravity.js")) && LOOSE.ivBag.mass > 0);
check("the bag manifest and bag panel list the truck's IV fluids", /truckFluids/.test(src("src/sim3d/equipment/bagManifest.js")) && /IV fluids on the truck/.test(src("src/sim3d/equipment/bagPanel.js")));
check("the station readiness board lists the truck's IV fluids", /truckFluids/.test(src("src/sim3d/shift/stationReadiness.js")) && /IV fluids/.test(src("src/sim3d/shift/readiness.js")));
check("the supply shelves panel lists the truck's IV fluids", /truckFluids/.test(src("src/sim3d/shift/shelfPanel.js")) && /IV fluids on the truck/.test(src("src/sim3d/shift/shelfPanel.js")));
check("the fluid views name each part", /ivBag/.test(src("src/sim3d/equipment/fluidsView.js")) && /ivTubing/.test(src("src/sim3d/equipment/fluidsView.js")) && /ivPressureBag/.test(src("src/sim3d/equipment/fluidsView.js")));
check("the node runner lists both fluid scripts", /"verifyFluids"/.test(src("tools/runNodeTests.mjs")) && /"verifyFluidsPanel"/.test(src("tools/runNodeTests.mjs")));
check("the shields stay up: the fluid modules never import the protected engine", ["src/ems/fluids/devices.js", "src/ems/fluids/kit.js", "src/ems/fluids/panel.js", "src/sim3d/equipment/fluidsView.js"].every((rel) => {
  const t = src(rel).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  return !/physiology|physio\/|ecg\.js|twelveLead|data\/drugs|data\/procedures/.test(t);
}));

console.log("\n[WRONG ORDER ON A FRESH LINE]");
{
  const { kit } = make();
  check("a fresh line starts clean", JSON.stringify(kit.state) === JSON.stringify(initialFluidState()));
  const before = copy(kit);
  const refused = [
    ["squeeze the drip chamber before spiking", kit.primeChamber(), /Spike the fluid bag first/],
    ["prime before spiking", kit.primeLine(), /Spike the fluid bag first/],
    ["clear bubbles before spiking", kit.clearBubbles(), /Spike the fluid bag first/],
    ["hang before spiking", kit.hangBag(), /Spike the fluid bag first/],
    ["attach before spiking", kit.attachLine(), /Spike the fluid bag first/],
    ["open the clamp before spiking", kit.openClamp(), /Spike the fluid bag first/],
    ["set the drip before spiking", kit.countDrops({ drops: 5, seconds: 15 }), /Spike the fluid bag first/],
    ["squeeze the pressure bag before spiking", kit.inflatePressureBag(), /Spike the fluid bag first/],
    ["take down a line that is not set up", kit.takeDown(), /not set up/],
  ];
  check("every step on an unspiked line is refused with a plain message", refused.every(([, r, re]) => !r.ok && re.test(r.why)), refused.map(([n, r]) => `${n}: ${r.why}`).join(" | "));
  check("none of those refusals changed anything", copy(kit) === before);
  check("an unknown bag is refused", !kit.spikeBag("d5w").ok && /No such fluid bag/.test(kit.spikeBag("d5w").why) && copy(kit) === before);
  check("the pressure bag refuses to deflate before it is inflated", (() => { const { kit: k } = make(); return !k.deflatePressureBag().ok && /already deflated/.test(k.deflatePressureBag().why); })());
}

console.log("\n[SPIKE, DRIP CHAMBER, PRIME AND BUBBLES]");
{
  const { kit, records, notes } = make();
  check("spiking a 1 L normal saline bag works", kit.spikeBag("ns1000").ok && kit.state.spiked && kit.state.bagId === "ns1000", kit.state.bagId);
  check("the bag state line names it", kit.status("bag") === "Fluid bag: 0.9% sodium chloride 1 L, not hung.", kit.status("bag"));
  check("a second spike is refused", !kit.spikeBag("ns500").ok && /already spiked/.test(kit.spikeBag("ns500").why) && kit.state.bagId === "ns1000");
  const before = copy(kit);
  check("priming before the drip chamber is squeezed is refused", !kit.primeLine().ok && /Squeeze and release the drip chamber first/.test(kit.primeLine().why), kit.primeLine().why);
  check("opening the clamp before priming is refused", !kit.openClamp().ok && /Prime the IV line first/.test(kit.openClamp().why));
  check("attaching before priming is refused", !kit.attachLine().ok && /Prime the IV line/.test(kit.attachLine().why));
  check("squeezing the pressure bag before priming is refused", !kit.inflatePressureBag().ok && /Prime the IV line/.test(kit.inflatePressureBag().why));
  check("those refusals changed nothing", copy(kit) === before);
  check("squeezing and releasing the drip chamber fills it", kit.primeChamber().ok && kit.state.chamber === "filled" && /drip chamber filled/.test(kit.status("line")), kit.status("line"));
  check("the drip chamber cannot be filled twice", !kit.primeChamber().ok && /already full/.test(kit.primeChamber().why));
  check("priming works once the chamber is full", kit.primeLine().ok && kit.state.primed && kit.state.bubbles === 1 && /1 bubble in the line/.test(kit.status("line")), kit.status("line"));
  check("priming twice is refused", !kit.primeLine().ok && /already primed/.test(kit.primeLine().why));
  const b2 = copy(kit);
  check("attaching with a bubble in the line is refused", !kit.attachLine().ok && /Clear the bubbles/.test(kit.attachLine().why), kit.attachLine().why);
  check("opening the clamp with a bubble in the line is refused", !kit.openClamp().ok && /Clear the bubbles/.test(kit.openClamp().why));
  check("setting the drip with a bubble in the line is refused", !kit.countDrops({ drops: 5, seconds: 15 }).ok && /Clear the bubbles/.test(kit.countDrops({ drops: 5, seconds: 15 }).why));
  check("squeezing the pressure bag with a bubble in the line is refused", !kit.inflatePressureBag().ok && /Clear the bubbles/.test(kit.inflatePressureBag().why));
  check("the bubble refusals changed nothing", copy(kit) === b2);
  check("clearing the bubbles works", kit.clearBubbles().ok && kit.state.bubbles === 0 && /no bubbles/.test(kit.status("line")), kit.status("line"));
  check("clearing with no bubbles is refused", !kit.clearBubbles().ok && /no bubbles in the line/.test(kit.clearBubbles().why));
  check("spiking the bag was recorded with its name", records.some((e) => e.kind === "fluids" && e.action === "spike" && e.name === "1 L normal saline"));
  check("the feed got plain sentences", notes.some((t) => /1 L normal saline bag is spiked/.test(t)) && notes.some((t) => /bubbles clear/.test(t)));
}

console.log("\n[HANG, ATTACH, CLAMP AND DRIP]");
{
  const { kit } = make();
  kit.spikeBag("ns500"); kit.primeChamber(); kit.primeLine();
  check("attaching before clearing bubbles is refused even before hanging", !kit.attachLine().ok && /Clear the bubbles/.test(kit.attachLine().why));
  kit.clearBubbles();
  const b2 = copy(kit);
  check("attaching before the bag is hung is refused", !kit.attachLine().ok && /Hang the fluid bag/.test(kit.attachLine().why), kit.attachLine().why);
  check("setting the drip before attaching is refused", !kit.countDrops({ drops: 5, seconds: 15 }).ok && /Attach the IV line/.test(kit.countDrops({ drops: 5, seconds: 15 }).why));
  check("opening the clamp before attaching is refused", !kit.openClamp().ok && /Attach the IV line/.test(kit.openClamp().why));
  check("hanging the bag below one meter is refused", !kit.hangBag(0.5).ok && /at least a meter/.test(kit.hangBag(0.5).why) && !kit.state.hung);
  check("the hang and attach refusals changed nothing", copy(kit) === b2);
  check("hanging the bag at 1.8 meters works", kit.hangBag(1.8).ok && kit.state.hung && kit.state.heightM === 1.8 && /hanging at 1.8 meters/.test(kit.status("bag")), kit.status("bag"));
  check("hanging it again is refused", !kit.hangBag(1.8).ok && /already hanging/.test(kit.hangBag(1.8).why));
  check("attaching the line to the patient works", kit.attachLine().ok && kit.state.attached && /attached to the patient/.test(kit.status("line")), kit.status("line"));
  check("attaching twice is refused", !kit.attachLine().ok && /already attached/.test(kit.attachLine().why));
  const b4 = copy(kit);
  check("setting the drip with the clamp closed is refused", !kit.countDrops({ drops: 5, seconds: 15 }).ok && /Open the roller clamp/.test(kit.countDrops({ drops: 5, seconds: 15 }).why), kit.countDrops({ drops: 5, seconds: 15 }).why);
  check("squeezing the pressure bag with the clamp closed is refused", !kit.inflatePressureBag().ok && /Open the roller clamp before you squeeze the pressure bag/.test(kit.inflatePressureBag().why), kit.inflatePressureBag().why);
  check("the clamp-closed refusals changed nothing", copy(kit) === b4);
  check("opening the roller clamp works", kit.openClamp().ok && kit.state.clamp === "open" && kit.flowing() && /roller clamp open/.test(kit.status("line")));
  check("opening it twice is refused", !kit.openClamp().ok && /already open/.test(kit.openClamp().why));
  const b5 = copy(kit);
  check("counting zero drops is refused", !kit.countDrops({ drops: 0, seconds: 15 }).ok && /Count the drops/.test(kit.countDrops({ drops: 0, seconds: 15 }).why));
  check("a negative count or time is refused", !kit.countDrops({ drops: -3, seconds: 15 }).ok && !kit.countDrops({ drops: 5, seconds: 0 }).ok && !kit.countDrops({}).ok);
  check("an impossibly fast count is refused", !kit.countDrops({ drops: 200, seconds: 1 }).ok && /not a drip rate/.test(kit.countDrops({ drops: 200, seconds: 1 }).why));
  check("none of the bad counts changed the drip", copy(kit) === b5 && !kit.state.rateSet);
  check("counting 5 drops in 15 seconds sets the drip at 20 a minute", kit.countDrops({ drops: 5, seconds: 15 }).ok && kit.state.rateSet && kit.state.dropsPerMinute === 20, String(kit.state.dropsPerMinute));
  check("the drip rate converts to 120 mL an hour at 10 drops per mL", kit.mlPerHour() === 120 && /120 mL an hour/.test(kit.status("line")), `${kit.mlPerHour()} mL/h`);
  check("the running state says both the rate and the volume", kit.flowing() && /running/.test(kit.status("line")) && /set at 20 drops a minute/.test(kit.status("line")), kit.status("line"));
  check("closing the roller clamp stops the flow and keeps the set rate", kit.closeClamp().ok && !kit.flowing() && kit.state.clamp === "closed" && kit.state.dropsPerMinute === 20 && /not running/.test(kit.status("line")), kit.status("line"));
  check("closing it twice is refused", !kit.closeClamp().ok && /already closed/.test(kit.closeClamp().why));
  kit.openClamp();
  check("counting another rate replaces it", kit.countDrops({ drops: 3, seconds: 15 }).ok && kit.state.dropsPerMinute === 12 && kit.mlPerHour() === 72, `${kit.state.dropsPerMinute} gtt/min, ${kit.mlPerHour()} mL/h`);
}

console.log("\n[PRESSURE BAG]");
{
  const { kit, records, notes } = make();
  ready(kit);
  check("the pressure bag starts deflated", kit.state.pressure === "deflated" && kit.state.pressureMmHg === 0 && kit.status("pressure") === "Pressure bag: deflated.");
  check("squeezing the pressure bag on a running line inflates it to 300 mmHg", kit.inflatePressureBag().ok && kit.state.pressure === "inflated" && kit.state.pressureMmHg === 300 && /inflated to 300 mmHg/.test(kit.status("pressure")), kit.status("pressure"));
  check("the flow state still runs with it inflated", kit.flowing());
  check("squeezing it twice is refused", !kit.inflatePressureBag().ok && /already inflated/.test(kit.inflatePressureBag().why));
  check("deflating works", kit.deflatePressureBag().ok && kit.state.pressure === "deflated" && kit.state.pressureMmHg === 0);
  check("deflating twice is refused", !kit.deflatePressureBag().ok && /already deflated/.test(kit.deflatePressureBag().why));
  check("the pressure bag changes were recorded", records.some((e) => e.action === "pressure" && e.on === true) && records.some((e) => e.action === "pressure" && e.on === false));
  check("the feed says the pressure bag is inflated", notes.some((t) => /inflated to 300 mmHg/.test(t)) && notes.some((t) => /pressure bag deflates/.test(t)));
  // With the clamp closed the pressure bag refuses and stays deflated.
  kit.closeClamp();
  const before = copy(kit);
  const r = kit.inflatePressureBag();
  check("squeezing the pressure bag with the clamp closed is refused and stays deflated", !r.ok && /Open the roller clamp/.test(r.why) && copy(kit) === before && kit.state.pressure === "deflated", r.why);
}

console.log("\n[TAKE DOWN AND RESET]");
{
  const { kit, records, notes } = make();
  ready(kit);
  kit.countDrops({ drops: 5, seconds: 15 });
  kit.inflatePressureBag();
  const r = kit.takeDown();
  check("taking the line down works", r.ok && !kit.state.spiked && !kit.state.primed && !kit.state.attached && !kit.state.hung && kit.state.chamber === "empty" && kit.state.bubbles === 0 && kit.state.clamp === "closed" && !kit.state.rateSet && kit.state.pressure === "deflated");
  check("the state is exactly the clean state again", JSON.stringify(kit.state) === JSON.stringify(initialFluidState()));
  check("taking it down twice is refused", !kit.takeDown().ok && /not set up/.test(kit.takeDown().why));
  check("the state lines read clean", kit.status("bag") === "Fluid bag: none spiked, in the ambulance." && kit.status("line") === "Line: not set up." && kit.status("pressure") === "Pressure bag: deflated.");
  check("the take-down was recorded", records.some((e) => e.action === "takeDown" && e.bag === "1 L normal saline") && notes.some((t) => /take the IV line down/i.test(t)));
  check("the history keeps the clock and the text", kit.history.length > 0 && kit.history.at(-1).t === records.length * 10 && kit.history.at(-1).text === "You take the IV line down.");
  // Reset puts a partly set up line back to clean without a record.
  kit.spikeBag("lr1000");
  const n = records.length;
  kit.reset();
  check("reset puts the line back to the clean state", JSON.stringify(kit.state) === JSON.stringify(initialFluidState()) && records.length === n);
}

console.log("\n[ACTIONS AND LIVE LABELS]");
{
  const { kit, notes } = make();
  const labels = () => kit.actions().map((a) => a.label);
  const btn = (id) => kit.actions().find((a) => a.id === id);
  check("before spiking the actions offer each bag in plain words", ["Spike the 500 mL normal saline bag", "Spike the 1 L normal saline bag", "Spike the 1 L lactated Ringer's bag"].every((l) => labels().includes(l)), labels().join(" | "));
  check("the drip is not ready before the line is set up", !kit.canSetDrip().ok && /Spike the fluid bag first/.test(kit.canSetDrip().why));
  btn("fluid_bag_ns500").run();
  check("running the spike action spikes that bag", kit.state.spiked && kit.state.bagId === "ns500");
  check("the next action is Squeeze and release the drip chamber", labels().includes("Squeeze and release the drip chamber") && labels().includes("Take the IV line down"), labels().join(" | "));
  check("prime is disabled with its reason before the chamber is full", btn("fluid_prime").disabled === true && /Squeeze and release the drip chamber first/.test(btn("fluid_prime").reason));
  check("attach is disabled with its reason before priming", btn("fluid_attach").disabled === true && /Prime the IV line/.test(btn("fluid_attach").reason));
  const before = copy(kit);
  const res = btn("fluid_prime").run();
  check("running a refused action changes nothing and says why", !res.ok && copy(kit) === before && notes.some((t) => /Squeeze and release the drip chamber first/.test(t)));
  btn("fluid_chamber").run();
  check("after the chamber, Prime the line is enabled", btn("fluid_prime").disabled !== true && btn("fluid_chamber") === undefined);
  btn("fluid_prime").run();
  check("after priming the action is Clear the bubbles", labels().includes("Clear the bubbles") && btn("fluid_clear") && !btn("fluid_prime"));
  check("attach stays disabled with the bubble reason", btn("fluid_attach").disabled === true && /Clear the bubbles/.test(btn("fluid_attach").reason));
  btn("fluid_clear").run();
  check("after clearing, the action is Hang the bag at 1.8 meters", labels().includes("Hang the bag at 1.8 meters") && !btn("fluid_clear"));
  btn("fluid_hang").run();
  btn("fluid_attach").run();
  check("after attaching, the action is Open the roller clamp and it is enabled", kit.state.attached && labels().includes("Open the roller clamp") && btn("fluid_clamp_open") && btn("fluid_clamp_open").disabled !== true, labels().join(" | "));
  btn("fluid_clamp_open").run();
  check("after opening, the label is Close the roller clamp and Squeeze the pressure bag is enabled", labels().includes("Close the roller clamp") && btn("fluid_pressure_on") && btn("fluid_pressure_on").disabled !== true);
  check("the drip is ready once the line runs", kit.canSetDrip().ok);
  btn("fluid_pressure_on").run();
  check("after squeezing the pressure bag the label is Deflate the pressure bag", labels().includes("Deflate the pressure bag") && !btn("fluid_pressure_on"));
  btn("fluid_pressure_off").run();
  check("after deflating the label is Squeeze the pressure bag again", labels().includes("Squeeze the pressure bag"));
  check("item status follows the state", kit.itemStatus("ns500") === "spiked, hanging at 1.8 meters" && kit.itemStatus("ns1000") === "in the ambulance" && kit.itemStatus("ivLine") === "attached to the patient" && kit.itemStatus("pressureBag") === "deflated", `${kit.itemStatus("ns500")} | ${kit.itemStatus("ivLine")}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
