// verifyLoadCarry.mjs: what one person carries in from the truck, and which bag a piece of gear is
// in. Measures call/loadCarry.js against gear.js's own BAGS table and against the partner tasks that
// now read it, under plain node.
//
// What it is for. The 3D call had one jump bag holding everything, and gated every scene action but
// "rouse" and "look" on whether that bag was handy: with it you could run the whole call, without it
// you could not put on gloves. gear.js has described four bags with their own contents and their own
// carry slots all along, and nothing read either field.
import { BAGS, STANDARD_BAG_KEYS } from "../gear.js";
import { PARTNER_TASKS } from "../call/partner.js";
import {
  SLOTS, slotFor, slotsUsed, roomLeft, canCarry, oneTrip,
  BAG_FOR_ACTION, NO_BAG, bagForAction, missingBagFor, bagName,
} from "../call/loadCarry.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass += 1; console.log(`  PASS ${label}`); }
  else { fail += 1; console.log(`  FAIL ${label}${detail ? `: ${detail}` : ""}`); }
};

console.log("\n[TWO HANDS AND ONE BACK]");
check("one person has two hands", SLOTS.hand === 2, `${SLOTS.hand}`);
check("and one back", SLOTS.back === 1, `${SLOTS.back}`);
check("the monitor goes in a hand", slotFor("monitor") === "hand", String(slotFor("monitor")));
check("so does the drug box", slotFor("drug") === "hand", String(slotFor("drug")));
check("the airway bag goes on the back", slotFor("airway") === "back", String(slotFor("airway")));
check("so does the trauma bag", slotFor("trauma") === "back", String(slotFor("trauma")));

const all = oneTrip(["monitor", "drug", "airway", "trauma"]);
check("all four never come in on one trip", all.taken.length === 3 && all.left.length === 1,
  `took ${all.taken.length}, left ${all.left.length}`);
check("and it is the fourth one asked for that stays", all.left[0] === "trauma", String(all.left[0]));

// The order is the player's own priority, not a sort: taking the trauma bag to an overdose first
// is what leaves the airway bag on the truck, and the player is the one who decided that.
const traumaFirst = oneTrip(["trauma", "airway", "monitor", "drug"]);
check("trauma bag first leaves the airway bag behind", traumaFirst.left[0] === "airway",
  String(traumaFirst.left[0]));
check("and still brings both hand bags", traumaFirst.taken.includes("monitor") && traumaFirst.taken.includes("drug"),
  traumaFirst.taken.join(","));

check("two hand bags fill both hands", roomLeft(["monitor", "drug"]).hand === 0,
  String(roomLeft(["monitor", "drug"]).hand));
check("and leave the back free", roomLeft(["monitor", "drug"]).back === 1,
  String(roomLeft(["monitor", "drug"]).back));
check("a third hand bag will not go", canCarry(["monitor", "drug"], "drug") === false);
check("but a back bag still will", canCarry(["monitor", "drug"], "airway") === true);
check("one back bag fills the back", roomLeft(["airway"]).back === 0, String(roomLeft(["airway"]).back));
check("a second back bag will not go", canCarry(["airway"], "trauma") === false);
check("the same bag cannot be taken twice", canCarry(["airway"], "airway") === false);
check("and nothing that is not a bag can be", canCarry([], "sandwich") === false);
check("an empty pair of hands counts nothing", slotsUsed([]).hand === 0 && slotsUsed([]).back === 0);

console.log("\n[WHICH BAG THE GEAR IS IN]");
// Each of these is the bag's own `note` in gear.js, not a guess about where a service packs things.
check("the BP cuff is in the monitor", bagForAction("cuff") === "monitor", String(bagForAction("cuff")));
check("so is the pulse ox", bagForAction("ox") === "monitor", String(bagForAction("ox")));
check("the BVM is in the airway bag", bagForAction("bvm") === "airway", String(bagForAction("bvm")));
check("so is the oxygen", bagForAction("oxygen") === "airway", String(bagForAction("oxygen")));
check("so is the airway adjunct", bagForAction("adjunct") === "airway", String(bagForAction("adjunct")));
check("so is the suction", bagForAction("suction") === "airway", String(bagForAction("suction")));
check("naloxone is in the drug box", bagForAction("narcan") === "drug", String(bagForAction("narcan")));
check("a tourniquet is in the trauma bag", bagForAction("tourniquet") === "trauma", String(bagForAction("tourniquet")));

// On your own person, so they work the moment you are through the door.
check("rousing him needs no bag", bagForAction("rouse") === null);
check("nor does looking at him", bagForAction("look") === null);
check("nor do gloves, which are in your pocket", bagForAction("gloves") === null);
check("nor the stethoscope round your neck", bagForAction("steth") === null);
check("nor opening the airway with your hands", bagForAction("jawThrust") === null);
// A new action must not be silently locked away in a bag nobody packed.
check("an action nobody has mapped yet goes through", bagForAction("someNewAction") === null);
check("and is not refused", missingBagFor("someNewAction", []) === null);

console.log("\n[THE GATE]");
check("the BVM goes with only the airway bag", missingBagFor("bvm", ["airway"]) === null);
check("naloxone does not", missingBagFor("narcan", ["airway"]) === "drug",
  String(missingBagFor("narcan", ["airway"])));
check("and it says which bag", bagName("drug") === BAGS.drug.name, bagName("drug"));
check("naloxone goes once the drug box is there", missingBagFor("narcan", ["airway", "drug"]) === null);
check("a cuff is refused with no monitor", missingBagFor("cuff", ["airway", "drug", "trauma"]) === "monitor",
  String(missingBagFor("cuff", ["airway", "drug", "trauma"])));
check("gloves go with nothing at all", missingBagFor("gloves", []) === null);

console.log("\n[AGAINST gear.js AND THE PARTNER TASKS]");
const bagKeys = new Set(Object.values(BAG_FOR_ACTION));
check("every bag the table names is a real bag", [...bagKeys].every((k) => !!BAGS[k]),
  [...bagKeys].filter((k) => !BAGS[k]).join(","));
check("every standard bag has a carry slot", STANDARD_BAG_KEYS.every((k) => slotFor(k) === "hand" || slotFor(k) === "back"),
  STANDARD_BAG_KEYS.filter((k) => !slotFor(k)).join(","));
check("every standard bag is somewhere in the table", STANDARD_BAG_KEYS.every((k) => bagKeys.has(k)),
  STANDARD_BAG_KEYS.filter((k) => !bagKeys.has(k)).join(","));
// Both lists, so an action cannot be on your person and in a bag at the same time.
const both = Object.keys(BAG_FOR_ACTION).filter((id) => NO_BAG.has(id));
check("nothing is both in a bag and on your person", both.length === 0, both.join(","));

// The partner is refused by the same table the player is, so one order cannot be two rules.
const monitorTasks = ["vitals", "attachPulseOx", "attachBpCuff"];
check("the partner's vitals tasks need the monitor",
  monitorTasks.every((id) => bagForAction(id) === "monitor"),
  monitorTasks.map((id) => `${id}=${bagForAction(id)}`).join(","));
check("bagging him needs the airway bag", bagForAction("bvm") === "airway");
check("checking pupils needs nothing", bagForAction("assessPupils") === null);
check("and fetching the monitor needs nothing to start with", bagForAction("fetchMonitor") === null);
check("every partner task's bag is a real one or none",
  PARTNER_TASKS.every((t) => { const k = bagForAction(t.id); return k === null || !!BAGS[k]; }));
// The flag these used to carry is gone: the bag comes from the table now, so nothing states it twice.
check("no partner task still declares its own kit flag",
  PARTNER_TASKS.every((t) => !("kit" in t)),
  PARTNER_TASKS.filter((t) => "kit" in t).map((t) => t.id).join(","));

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
