// verifyRigSupply.mjs: fresh linen and truck restock (W327): linen state, stock counts, strip and
// replace, restock from the cupboard, start-of-call faults, used stock, persistence through the
// shift setup save, the station panel and the score. Pure plus source wiring.
import { readFileSync } from "node:fs";
import { SUPPLY_ITEMS, SUPPLY_IDS, LINEN_STATES, LINEN_LABELS, LOW_FRACTION,
  defaultSupply, normalizeSupply, lowItems, isLow, stripLinen, replaceLinen, restockItem, restockAll,
  startFaults, markLinenUsed, usesFromEvents, spendStock, supplyLines, createRigSupply } from "../sim3d/shift/rigSupply.js";

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => { if (cond) pass++; else { fail++; console.log("FAIL", what, detail); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !String(s).includes("\u2014");

// ---- stock and linen rules ---------------------------------------------------------------------
{
  const names = SUPPLY_ITEMS.map((s) => s.id).join();
  ok(names === "dressings,saline,masks,gloves,blankets", "dressings, saline, masks, gloves and blankets are the truck stock");
  const full = defaultSupply();
  ok(full.linen === "clean" && SUPPLY_IDS.every((id) => full.stock[id] > 0), "a fresh rig has clean linen and full stock");
  ok(LINEN_STATES.includes("clean") && LINEN_STATES.includes("used") && LINEN_STATES.includes("stripped"), "three linen states");
  ok(Object.values(LINEN_LABELS).every(noDash), "linen labels have no em dash");
  const low = normalizeSupply({ linen: "used", stock: { dressings: 1, saline: 99, gloves: -3 } });
  ok(low.linen === "used" && low.stock.dressings === 1 && low.stock.saline === 6 && low.stock.gloves === 0, "stored stock is made whole and legal");
  ok(isLow(low, "dressings") && lowItems(low).includes("dressings") && lowItems(low).includes("gloves"), "a low stock is named");
  ok(!isLow(full, "dressings"), "full stock is not low");
  ok(LOW_FRACTION > 0 && LOW_FRACTION < 0.5, "the low mark is below half the truck capacity");
}
{
  // Strip, then replace; each is a short action with a plain result.
  let s = normalizeSupply({ linen: "used", stock: defaultSupply().stock });
  const badReplace = replaceLinen(s);
  ok(!badReplace.ok && /Strip/.test(badReplace.reason), "used linen must be stripped before fresh linen goes on");
  const strip = stripLinen(s);
  ok(strip.ok && strip.supply.linen === "stripped" && /strip/i.test(strip.text), "stripping the used linen works");
  ok(!stripLinen(strip.supply).ok, "stripping twice is refused");
  const rep = replaceLinen(strip.supply);
  ok(rep.ok && rep.supply.linen === "clean" && /fresh linen/i.test(rep.text), "putting fresh linen on the cot works");
  ok(!replaceLinen(rep.supply).ok, "replacing clean linen is refused");
  ok(!stripLinen(rep.supply).ok, "stripping clean linen is refused");
  s = rep.supply;
  ok(startFaults(s).clean && startFaults(s).texts.length === 0, "clean linen and full stock have no start fault");
  const used = markLinenUsed(s);
  ok(used.ok && used.supply.linen === "used", "a patient on the cot marks the linen used");
  ok(startFaults(used.supply).linen && startFaults(used.supply).gaps.includes("started the call with used linen on the cot"), "used linen is a start-of-call fault");
  ok(!markLinenUsed(used.supply).ok, "used linen is not marked twice");
}
{
  // Restock from the cupboard.
  const short = normalizeSupply({ linen: "clean", stock: { dressings: 1, saline: 6, masks: 8, gloves: 12, blankets: 4 } });
  ok(restockItem(short, "dressings").ok && restockItem(short, "dressings").supply.stock.dressings === 10, "restocking one item fills it from the cupboard");
  ok(!restockItem(short, "saline").ok, "restocking a full item is refused");
  ok(!restockItem(short, "bogus").ok, "an unknown stock item is refused");
  const all = restockAll(short);
  ok(all.ok && SUPPLY_IDS.every((id) => all.supply.stock[id] === SUPPLY_ITEMS.find((x) => x.id === id).capacity), "restocking all fills the truck");
  const lines = supplyLines(short);
  ok(lines[0].includes("Cot linen") && lines.some((l) => /Dressings: 1 of 10 \(low\)/.test(l)), "the station lines show linen state and stock levels");
  ok(lines.every(noDash), "the station stock lines have no em dash");
}
{
  // What a call uses comes off the stock.
  const events = [
    { kind: "procedure", id: "pack" }, { kind: "procedure", id: "splint" },
    { kind: "fluids", action: "spike" },
    { kind: "attach", id: "o2mask" },
    { kind: "ppe", on: true }, { kind: "ppe", on: false },
    { kind: "patientComfort", phase: "handled", need: "cover" },
  ];
  const uses = usesFromEvents(events);
  ok(uses.dressings === 2 && uses.saline === 1 && uses.masks === 1 && uses.gloves === 1 && uses.blankets === 1, "the call record counts the stock it used", JSON.stringify(uses));
  const spent = spendStock(defaultSupply(), uses);
  ok(spent.supply.stock.dressings === 8 && spent.supply.stock.gloves === 11 && spent.used.dressings === 2, "the used stock comes off the truck");
  const bottom = spendStock(normalizeSupply({ stock: { dressings: 1 } }), { dressings: 5 });
  ok(bottom.supply.stock.dressings === 0, "stock never goes below zero");
}
{
  // Persistence through the shift setup save (shiftSetup.js localStorage), and memory without one.
  const storage = new Map();
  const setup = {
    state: normalizeSupply(null),
    get() { return { rigSupply: this.state }; },
    set(patch) { if (patch.rigSupply) { this.state = patch.rigSupply; storage.set("proximate.shiftSetup", JSON.stringify({ rigSupply: patch.rigSupply })); } return this.get(); },
  };
  const ctl = createRigSupply({ setup });
  ok(ctl.persisted, "with a shift setup the supply is persisted");
  ok(ctl.get().linen === "clean", "persisted supply starts clean");
  ok(ctl.strip().ok === false, "nothing to strip while clean");
  // Dirty it as a call would.
  const setupWithUsed = { ...setup, state: normalizeSupply({ linen: "used", stock: { dressings: 1 } }) };
  const ctl2 = createRigSupply({ setup: setupWithUsed });
  ok(ctl2.startFaults().linen && ctl2.startFaults().low.includes("dressings"), "faults read from the stored supply");
  ok(ctl2.strip().ok && JSON.parse(storage.get("proximate.shiftSetup")).rigSupply.linen === "stripped", "strip is saved through the setup");
  // A reload reads the saved state back.
  const reloadedSetup = { get: () => JSON.parse(storage.get("proximate.shiftSetup")),
    set(patch) { if (patch.rigSupply) storage.set("proximate.shiftSetup", JSON.stringify({ rigSupply: patch.rigSupply })); return this.get(); } };
  const reloaded = createRigSupply({ setup: reloadedSetup });
  ok(reloaded.get().linen === "stripped", "the linen state survives a reload");
  ok(reloaded.restock("dressings").ok && JSON.parse(storage.get("proximate.shiftSetup")).rigSupply.stock.dressings === 10, "restock is saved and survives a reload");
  const again = createRigSupply({ setup: reloadedSetup });
  ok(again.get().stock.dressings === 10, "the restocked count is read back after a reload");
  const mem = createRigSupply({ setup: null });
  ok(!mem.persisted && mem.get().linen === "clean", "without a shift setup the state stays in memory");
}
{
  // The station panel, shelves, stretcher, save and score are wired.
  const setupSrc = read("../sim3d/shift/shiftSetup.js");
  ok(setupSrc.includes("raw?.rigSupply") && setupSrc.includes("rigSupply: raw.rigSupply"), "the shift setup save keeps the rig supply");
  const panelSrc = read("../sim3d/shift/shelfPanel.js");
  ok(panelSrc.includes("LINEN_LABELS") && panelSrc.includes("Strip the linen") && panelSrc.includes("Put fresh linen on the cot") && panelSrc.includes("Restock"), "the station shelves panel shows and changes linen and stock");
  const callSrc = read("../sim3d/game/call3d.js");
  ok(callSrc.includes("createRigSupply({ setup: shift })") && callSrc.includes("supply: rigSupply"), "the call shares the station supply controller");
  ok(callSrc.includes("rigSupply.startFaults()") && callSrc.includes("rigSupply.markUsed()") && callSrc.includes("rigSupply.spend(usesFromEvents(callEvents))"), "the call records start faults, used linen and used stock");
  ok(callSrc.includes("createSupplyShelfView("), "the station shelves show the stock in 3D");
  const viewSrc = read("../sim3d/equipment/stretcherView.js");
  ok(viewSrc.includes("cot_linen") && viewSrc.includes("setLinen("), "the stretcher shows the linen state");
  const reviewSrc = read("../sim3d/call/review.js");
  ok(/case "rigSupply":/.test(reviewSrc), "the call review prints the rig supply record");
  const scoreSrc = read("../sim3d/shift/shiftScore.js");
  ok(scoreSrc.includes("RIG_SUPPLY_COST") && scoreSrc.includes("rigSupply"), "the shift score costs used linen and low stock");
  const panel2 = read("../sim3d/shift/shiftPanel.js");
  ok(panel2.includes("Rig at the start of the call:"), "the shift review shows the rig state at the start of the call");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
