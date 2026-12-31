// verifyDoorWedge.mjs: the door wedge from the trauma bag (W048). Pure rules and wiring.
// Run: node src/scripts/verifyDoorWedge.mjs
import { readFileSync } from "node:fs";
import { createDoorWedges, wedgeEntry, WEDGE_ACTION } from "../sim3d/world/doorWedge.js";
import { bagForAction, missingBagFor, bagName } from "../call/loadCarry.js";

let pass = 0, fail = 0;
const check = (name, cond, detail = "") => {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name, detail); }
};
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

// A wedge holds a leaf open, refuses to let it shut, and can be pulled free again.
const w = createDoorWedges();
check("a new door is not wedged", w.has("apt1a") === false && w.canClose("apt1a") === true);
check("wedging a door holds it", w.wedge("apt1a") === true && w.has("apt1a") === true);
check("wedging it twice is refused", w.wedge("apt1a") === false);
check("a wedged door cannot be shut", w.canClose("apt1a") === false);
check("another door is still free", w.canClose("apt2a") === true);
check("pulling the wedge free releases it", w.free("apt1a") === true && w.has("apt1a") === false && w.canClose("apt1a") === true);
check("freeing an unwedged door does nothing", w.free("apt1a") === false);

// The ring wording and the bag gate.
const off = wedgeEntry({ id: "apt1a" });
check("the open door offers a wedge", off.label === "Wedge the door open" && off.action === WEDGE_ACTION && !off.disabled, JSON.stringify(off));
const on = wedgeEntry({ id: "apt1a", wedged: true });
check("a wedged door offers freeing the wedge", on.label === "Pull the wedge free" && on.action === "free" && !on.disabled, JSON.stringify(on));
const noBag = wedgeEntry({ id: "apt1a", hasWedge: false });
check("without the trauma bag the wedge action is shown disabled with the bag's name",
  noBag.disabled === true && noBag.reason === "The wedge is in the trauma bag.", JSON.stringify(noBag));
check("the wedge is in the trauma bag", bagForAction("wedge") === "trauma" && bagName("trauma") === "Trauma bag");
check("the bag gate allows it with the trauma bag and refuses it without",
  missingBagFor("wedge", ["trauma"]) === null && missingBagFor("wedge", []) === "trauma");

// Wiring: both door systems share the wedge state, keep a wedged leaf open, and draw a wedge.
const walkUp = read("../sim3d/world/walkUp.js");
const world = read("../sim3d/world/buildWorld.js");
const call = read("../sim3d/game/call3d.js");
check("the walk-up uses the shared wedge state and refuses closing while wedged",
  walkUp.includes("createDoorWedges") && walkUp.includes("wedges.canClose(id)") && walkUp.includes("function wedgeDoor"));
check("the walk-up exposes wedging and freeing on its doors and draws a wood wedge",
  walkUp.includes("wedge: wedgeDoor") && walkUp.includes("freeWedge") && walkUp.includes("door_wedge"));
check("the street doors use the shared wedge state and refuse closing while wedged",
  world.includes("createDoorWedges") && world.includes("wedges.canClose") && world.includes("isWedged"));
check("the street doors expose wedging, freeing and a wedge mesh",
  world.includes("wedge: wedgeDoor") && world.includes("free: freeWedge") && world.includes("wedgeMesh"));
check("the call ring offers wedging and pulling the wedge free on both kinds of door",
  call.includes("Wedge the door open") && call.includes("Pull the wedge free") && call.includes("door_street_free") && call.includes("missingBagFor(\"wedge\", bagsHere())"));

if (fail) { console.log(`verifyDoorWedge: ${pass} passed, ${fail} failed`); process.exit(1); }
console.log(`verifyDoorWedge: ${pass} passed, 0 failed`);
