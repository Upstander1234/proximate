// verifyBagManifest.mjs: what is in a bag and how much is left (src/sim3d/equipment/bagManifest.js,
// bagPanel.js), and the trauma bag's counted supplies (src/sim3d/shift/shiftSetup.js).
//   node src/scripts/verifyBagManifest.mjs
import { BAGS } from "../gear.js";
import { bagForAction } from "../call/loadCarry.js";
import {
  SUPPLY_BAG, bagSupplies, pocketSupplies, bagGear, bagManifest,
} from "../sim3d/equipment/bagManifest.js";
import { supplyStatus } from "../sim3d/equipment/bagPanel.js";
import {
  SHELF_ITEMS, normalizeSetup, loadoutFor, stockFor, capacity, spendItem, topUp, itemUsed, gateByStock, packItem,
} from "../sim3d/shift/shiftSetup.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const is = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const row = (m, id) => m.supplies.find((s) => s.id === id);

// ---- which bag each counted supply travels in ------------------------------------
check("every counted supply says which bag it travels in", SHELF_ITEMS.every((id) => id in SUPPLY_BAG),
  SHELF_ITEMS.filter((id) => !(id in SUPPLY_BAG)).join(","));
check("and every bag named is one of the crew's real bags",
  Object.values(SUPPLY_BAG).every((k) => k === null || (k in BAGS && k !== "backpack")));
check("the trauma bag holds the dressings, tourniquet, seal, collar and splint",
  is(bagSupplies("trauma"), ["pack", "tq", "chestSeal", "cCollar", "splint"]), bagSupplies("trauma").join(","));
check("the airway bag holds the oral and nasal airways", is(bagSupplies("airway"), ["opa", "npa"]), bagSupplies("airway").join(","));
check("the drug box holds the naloxone", is(bagSupplies("drug"), ["naloxone_in"]), bagSupplies("drug").join(","));
check("the glucose strips ride on the crew, in no bag", is(pocketSupplies(), ["glucoseStrips"]), pocketSupplies().join(","));
check("no counted supply is listed in two bags", Object.values(SUPPLY_BAG).filter(Boolean).length === ["trauma", "airway", "drug"].reduce((n, k) => n + bagSupplies(k).length, 0));

// The assignment agrees with the table that gates which bag an action comes out of (call/loadCarry.js).
const AGREES = [["trauma", "tourniquet", "tq"], ["trauma", "dressing", "pack"], ["trauma", "chestSeal", "chestSeal"],
  ["trauma", "cCollar", "cCollar"], ["trauma", "splint", "splint"], ["airway", "adjunct", "opa"], ["airway", "adjunct", "npa"],
  ["drug", "narcan", "naloxone_in"]];
check("each supply's bag matches the bag its action needs", AGREES.every(([bag, action, id]) => bagForAction(action) === bag && SUPPLY_BAG[id] === bag),
  AGREES.filter(([bag, action, id]) => !(bagForAction(action) === bag && SUPPLY_BAG[id] === bag)).map((x) => x.join(":")).join(","));
check("glucose is on your person in both tables", bagForAction("gluc") === null && SUPPLY_BAG.glucoseStrips === null);

check("the bag's gear comes from its own note in gear.js",
  is(bagGear("trauma"), ["Dressings", "TQs", "seals", "decompression"]) && is(bagGear("airway"), ["O₂", "BVM", "OPA/NPA", "SGA", "suction"])
  && is(bagGear("drug"), ["IV/IO kit", "fluids", "formulary"]) && is(bagGear("monitor"), ["12-lead", "cuff", "SpO₂", "EtCO₂", "pads"]));

// ---- the manifest, on a shift's setup ---------------------------------------------
const als = normalizeSetup({ level: "paramedic" });
const lim = { ...als, limited: true };
{
  const t = bagManifest("trauma", lim);
  check("the trauma bag reports its name and how it is carried", t.name === "Trauma bag" && t.carry === "back" && t.kind === "trauma");
  check("limited supplies show what is in the bag and on the truck",
    is(row(t, "pack"), { id: "pack", name: "Wound packing", allowed: true, counted: true, inBag: 4, spare: 2, out: false })
    && is(row(t, "tq"), { id: "tq", name: "Tourniquet", allowed: true, counted: true, inBag: 3, spare: 2, out: false })
    && is(row(t, "chestSeal"), { id: "chestSeal", name: "Vented chest seal", allowed: true, counted: true, inBag: 2, spare: 1, out: false })
    && row(t, "cCollar").inBag === 2 && row(t, "splint").inBag === 2, JSON.stringify(row(t, "pack")));
  check("the airway bag and the drug box carry their own", row(bagManifest("airway", lim), "opa").inBag === 3
    && row(bagManifest("airway", lim), "npa").inBag === 3 && row(bagManifest("drug", lim), "naloxone_in").inBag === 2);
  check("the glucose strips are in no bag's manifest", !["trauma", "airway", "drug"].some((k) => row(bagManifest(k, lim), "glucoseStrips")));

  const u = bagManifest("trauma", als);
  check("with limited supplies off nothing is counted or out", !u.limited && u.supplies.length === 5
    && u.supplies.every((s) => s.allowed && !s.counted && s.inBag === null && s.spare === null && s.out === false));
  const emr = bagManifest("airway", { ...normalizeSetup({ level: "emr" }), limited: true });
  check("a nasal airway above the certification is listed but not carried", row(emr, "npa").allowed === false && row(emr, "npa").counted === false
    && row(emr, "opa").allowed === true && row(emr, "opa").counted === true, JSON.stringify(row(emr, "npa")));
  check("with no setup at all it lists the bag's gear only", bagManifest("drug", null).supplies.every((s) => !s.counted && !s.allowed));
}

// ---- using them up and restocking ---------------------------------------------------
{
  let s = lim;
  for (let i = 0; i < 4; i++) s = { ...s, ...spendItem(s, "pack") };
  check("packing four wounds uses the four dressings in the bag", stockFor(s).bags.pack === 0 && stockFor(s).bags.tq === 3);
  const t = bagManifest("trauma", s);
  check("the manifest shows the dressing gone and the spares still on the truck", row(t, "pack").out === true && row(t, "pack").inBag === 0 && row(t, "pack").spare === 2);
  check("and nothing else in the bag is out", t.supplies.filter((x) => x.out).map((x) => x.id).join(",") === "pack");

  const menu = [{ id: "med_trauma", children: () => [
    { id: "trauma_press_legR", run() {} }, { id: "trauma_pack_legR", run() {} }, { id: "trauma_seal", run() {} },
    { id: "trauma_collar", run() {} }, { id: "trauma_splint_legR", run() {} },
  ] }];
  const gated = gateByStock(menu, s)[0].children();
  check("the menu greys out only the action whose supply ran out",
    gated.find((a) => a.id === "trauma_pack_legR").disabled === true
    && gated.find((a) => a.id === "trauma_pack_legR").reason === "None left in your bags."
    && gated.filter((a) => a.id !== "trauma_pack_legR").every((a) => !a.disabled),
    gated.filter((a) => a.disabled).map((a) => a.id).join(","));

  let c = lim;
  for (let i = 0; i < 2; i++) c = { ...c, ...spendItem(c, "chestSeal") };
  const sealGone = gateByStock([{ id: "trauma_seal" }, { id: "trauma_collar" }, { id: "trauma_splint_legR" }], c);
  check("a used-up chest seal greys out the seal and not the collar or splint",
    sealGone[0].disabled === true && !sealGone[1].disabled && !sealGone[2].disabled && bagManifest("trauma", c).supplies.find((x) => x.id === "chestSeal").out === true);
  const topped = { ...c, ...topUp(c) };
  check("the truck's spare collar, seal and splint refill the bags", stockFor(topped).bags.chestSeal === 1 && stockFor(topped).truck.chestSeal === 0
    && bagManifest("trauma", topped).supplies.find((x) => x.id === "chestSeal").out === false);
  check("one more use and it is out again", bagManifest("trauma", { ...topped, ...spendItem(topped, "chestSeal") }).supplies.find((x) => x.id === "chestSeal").out === true);

  const restocked = { ...s, ...packItem(s, "bags", "chestSeal", 5) };
  check("restocking at the shelves sets what the bag carries", loadoutFor(restocked).bags.chestSeal === 5 && stockFor(restocked).bags.chestSeal === 5
    && bagManifest("trauma", restocked).supplies.find((x) => x.id === "chestSeal").inBag === 5);
  check("a count stays inside the 2D cap", capacity(lim, "chestSeal") === 8 && loadoutFor({ ...lim, ...packItem(lim, "bags", "splint", 999) }).bags.splint === 8);

  check("the call record counts the seal, collar and splint when they go on",
    itemUsed({ kind: "procedure", id: "chestSeal" }) === "chestSeal" && itemUsed({ kind: "procedure", id: "cCollar" }) === "cCollar"
    && itemUsed({ kind: "procedure", id: "splint" }) === "splint" && itemUsed({ kind: "procedure", id: "shears" }) === null);
  check("unlimited supplies never spend", spendItem(als, "chestSeal") === null && topUp(als) === null);
}

// ---- the panel's words and its rows ----------------------------------------------------
{
  const base = { id: "x", allowed: true, counted: true, inBag: 2, spare: 1, out: false };
  check("a stocked row gives both counts", supplyStatus(base).text === "2 in the bag, truck has 1" && !supplyStatus(base).out);
  check("an empty row says so and warns", supplyStatus({ ...base, inBag: 0, out: true }).text === "None left, truck has 1" && supplyStatus({ ...base, out: true }).out === true);
  check("no spares and none left says both", supplyStatus({ ...base, inBag: 0, spare: 0, out: true }).text === "None left, none on the truck");
  check("above the certification and unlimited read differently", supplyStatus({ ...base, allowed: false, counted: false, inBag: null, spare: null }).text === "Not carried at your certification"
    && supplyStatus({ ...base, counted: false, inBag: null, spare: null }).text === "Stocked");

  // The overlay itself, over the same small stub DOM the review check uses.
  const el = (tag = "div") => {
    const o = { tag, style: {}, dataset: {}, children: [], textContent: "", className: "", disabled: false,
      append(...k) { o.children.push(...k); }, replaceChildren(...k) { o.children = [...k]; }, remove() {},
      addEventListener() {}, setAttribute() {}, focus() {} };
    return o;
  };
  const mount = el();
  globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(), querySelector: () => null,
    pointerLockElement: null, exitPointerLock() {} };
  globalThis.addEventListener = () => {};
  const { createBagPanel } = await import("../sim3d/equipment/bagPanel.js");
  let now = lim;
  const panel = createBagPanel({ setup: { get: () => now }, mount });
  const textOf = (n) => [n.textContent, ...n.children.map(textOf)].filter(Boolean).join("\n");
  panel.show("trauma");
  const shown = textOf(mount);
  check("the panel opens on the bag with its gear and counted rows", panel.open && panel.kind === "trauma"
    && shown.includes("Trauma bag") && shown.includes("Carried on your back") && shown.includes("Gear: Dressings, TQs, seals, decompression.")
    && shown.includes("Wound packing") && shown.includes("4 in the bag, truck has 2") && shown.includes("Vented chest seal")
    && shown.includes("2 in the bag, truck has 1"), shown.split("\n").slice(0, 8).join(" | "));
  let spent = lim;
  for (let i = 0; i < 4; i++) spent = { ...spent, ...spendItem(spent, "pack") };
  now = spent;
  panel.refresh();
  check("after the bandages are used the panel shows the row empty", textOf(mount).includes("None left, truck has 2"));
  panel.close();
  check("Done closes it and reports it shut", !panel.open && panel.kind === null);
  panel.show("drug");
  check("it opens on another bag", textOf(mount).includes("Drug box") && textOf(mount).includes("Naloxone (IN)") && !textOf(mount).includes("Wound packing"));
  panel.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
