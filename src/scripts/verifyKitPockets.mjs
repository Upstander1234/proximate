// verifyKitPockets.mjs: the trauma and airway bags with named pockets (src/sim3d/equipment/kitPockets.js,
// bagPanel.js): an item is taken only from the pocket it sits in, pockets can be opened, and the
// layout can be arranged and stays per bag for the session (W274).
//   node src/scripts/verifyKitPockets.mjs
import { readFileSync } from "node:fs";
import { BAGS } from "../gear.js";
import {
  BAG_POCKETS, POCKET_ITEMS, hasPockets, pocketsFor, pocketById, pocketItems, actionItem, pocketOf,
  itemsInPocket, moveItem, isPocketOpen, setPocketOpen, togglePocket, pocketForAction, pocketBlock,
  resetPockets, resetPocketSession,
} from "../sim3d/equipment/kitPockets.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL("../" + p.replace(/^src\//, ""), import.meta.url), "utf8");
resetPocketSession();

check("the trauma and airway bags have pockets; the others do not", hasPockets("trauma") && hasPockets("airway")
  && !hasPockets("drug") && !hasPockets("monitor") && BAGS.trauma && BAGS.airway);
check("the trauma bag's pockets have names", pocketsFor("trauma").map((p) => p.name).join(",") === "Bleeding,Chest,Fractures,Tools");
check("the airway bag's pockets have names", pocketsFor("airway").map((p) => p.name).join(",") === "Airway,Breathing,Oxygen,Suction");
check("every pocketed item sits in a named pocket of its own bag",
  Object.entries(POCKET_ITEMS).every(([bag, items]) => Object.values(items).every((it) => !!pocketById(bag, it.pocket))));
check("the trauma bag's dressing and tourniquet live in Bleeding, seal in Chest, collar and splint in Fractures",
  pocketOf("trauma", "pack") === "bleeding" && pocketOf("trauma", "tq") === "bleeding"
  && pocketOf("trauma", "chestSeal") === "chest" && pocketOf("trauma", "cCollar") === "fractures" && pocketOf("trauma", "splint") === "fractures");
check("the airway items live in Airway, Breathing, Oxygen and Suction",
  pocketOf("airway", "opa") === "airway" && pocketOf("airway", "npa") === "airway" && pocketOf("airway", "bvm") === "breathing"
  && pocketOf("airway", "oxygen") === "oxygen" && pocketOf("airway", "suction") === "suction");
check("items in a pocket list in shelf order", itemsInPocket("trauma", "bleeding").map((i) => i.id).join(",") === "pack,tq,dressings");
check("an unknown item has no pocket", pocketOf("trauma", "nope") === null && pocketOf("drug", "pack") === null);

// ---- taking a thing requires the pocket it sits in --------------------------------------------
{
  const block = pocketBlock("dressing");
  check("an action for a pocketed thing is blocked while its pocket is closed",
    block && block.bag === "trauma" && block.pocket === "bleeding" && /bleeding pocket of the trauma bag/.test(block.reason));
  check("opening the pocket it sits in lets the action through", togglePocket("trauma", "bleeding").open === true
    && isPocketOpen("trauma", "bleeding") && pocketBlock("dressing") === null);
  check("another pocket being opened does not open this one", pocketBlock("chestSeal") !== null && pocketBlock("tourniquet") === null
    && pocketBlock("opa") !== null);
  check("actions with no pocketed item pass", pocketBlock("look") === null && pocketBlock("gloves") === null && actionItem("look") === null);
  check("an action needs only the bag's own pocket, even when another bag is closed", setPocketOpen("airway", "breathing", true).ok
    && pocketBlock("bvm") === null && pocketBlock("chestSeal") !== null);
  check("a child adjunct action checks its own pocket", pocketBlock("opa_3")?.pocket === "airway" && pocketBlock("opa_3") !== null);
  check("closing the pocket blocks the thing again", setPocketOpen("trauma", "bleeding", false).ok && pocketBlock("dressing") !== null);
}

// ---- arranging the pockets, kept per bag -----------------------------------------------------
{
  resetPocketSession();
  const moved = moveItem("trauma", "tq", "tools");
  check("an item can be moved to another pocket of the same bag", moved.ok && pocketOf("trauma", "tq") === "tools"
    && itemsInPocket("trauma", "tools").some((i) => i.id === "tq") && !itemsInPocket("trauma", "bleeding").some((i) => i.id === "tq"));
  check("the action follows the pocket the thing now sits in", pocketForAction("tourniquet")?.pocket === "tools"
    && /tools pocket of the trauma bag/.test(pocketBlock("tourniquet")?.reason ?? ""));
  setPocketOpen("trauma", "tools", true);
  check("opening the new pocket lets the moved action through", pocketBlock("tourniquet") === null && pocketBlock("dressing") !== null);
  check("the layout is kept per bag for the session", pocketOf("trauma", "tq") === "tools" && pocketOf("airway", "bvm") === "breathing"
    && moveItem("airway", "bvm", "oxygen").ok && pocketOf("airway", "bvm") === "oxygen" && pocketOf("trauma", "tq") === "tools");
  check("a move to the same pocket or a bad pocket is refused", !moveItem("trauma", "tq", "tools").ok && !moveItem("trauma", "tq", "airway").ok
    && !moveItem("trauma", "nope", "tools").ok && pocketOf("trauma", "tq") === "tools");
  check("the layout survives other panel work in the same session", pocketOf("trauma", "tq") === "tools" && pocketOf("airway", "bvm") === "oxygen");
  resetPockets("trauma");
  check("resetting one bag puts its items back and leaves the other bag's layout", pocketOf("trauma", "tq") === "bleeding"
    && pocketOf("airway", "bvm") === "oxygen" && !isPocketOpen("trauma", "bleeding"));
  resetPockets();
  check("resetting all bags returns every pocket to its start", pocketOf("airway", "bvm") === "breathing" && !isPocketOpen("airway", "breathing"));
}

// ---- the bag panel draws and changes the pockets; the call gates on them ---------------------
{
  const panel = src("src/sim3d/equipment/bagPanel.js");
  const call = src("src/sim3d/game/call3d.js");
  check("the bag panel shows named pockets and can open one while the bag is open",
    /hasPockets\(kind\)/.test(panel) && /dataset\.bagPockets/.test(panel) && /dataset\.pocketToggle/.test(panel)
    && /Open pocket/.test(panel) && /itemsInPocket\(kind, p\.id\)/.test(panel));
  check("the bag panel lets an item be put into another pocket from the existing bag view",
    /dataset\.pocketMove/.test(panel) && /moveItem\(kind, it\.id, move\.value\)/.test(panel) && !/createPocketPanel/.test(panel));
  check("the call gates the ring actions on the pocket the thing sits in",
    /import \{ pocketBlock \} from "\.\.\/equipment\/kitPockets\.js"/.test(call) && /function gatePocketActions/.test(call)
    && /gatePocketActions\(sceneUi\.actions\(\)/.test(call) && /gatePocketActions\(trauma\.actions\(\)\)/.test(call)
    && /gatePocketActions\(sceneUi\.packActions\(packs\)\)/.test(call) && /const pocket = pocketBlock\(t\.id\)/.test(call));
  check("the bag panel is opened from the existing equipment ring in every call",
    /const bagPanel = model \? createBagPanel/.test(call) && /kit_open_/.test(call));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
