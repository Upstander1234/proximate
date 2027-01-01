// verifyPersonalGear.mjs: the responder's own badge, stethoscope and shears. Pure state
// and source wiring checks; no browser and no physiology.
import { readFileSync } from "node:fs";
import { createPersonalGear, itemForAction, PERSONAL_ITEMS, GEAR_LOCATIONS } from "../sim3d/equipment/personalGear.js";
import { POCKETS } from "../gear.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const g = createPersonalGear({ name: "Jordan Lee", service: "EMS" });
check("badge carries the player's name and service", g.owner.name === "Jordan Lee" && g.owner.service === "EMS");
check("all three items start on you", PERSONAL_ITEMS.every((id) => g.location(id) === "on"));
check("scope name comes from the existing pocket gear", g.label("scope") === POCKETS.scope.name);
check("shears name comes from the existing pocket gear", g.label("shears") === POCKETS.shears.name);
check("listening maps to the stethoscope and cutting to the shears", itemForAction("listen") === "scope" && itemForAction("steth") === "scope" && itemForAction("trauma_cut_arm") === "shears");
check("with everything on, patient actions have no gear block", g.blockReason("listen") === null && g.blockReason("trauma_cut_arm") === null);

// Leave the stethoscope in the rig: listening is blocked, cutting still works.
const leftScope = g.leave("scope", "rig");
check("leaving the scope in the rig works", leftScope.ok && g.location("scope") === "rig");
check("without the scope on you, listening is blocked with a plain reason", /stethoscope/i.test(g.blockReason("listen") ?? "") && /rig/.test(g.blockReason("listen")));
check("the shears are still usable while the scope is in the rig", g.blockReason("trauma_cut_arm") === null);
check("taking the scope back from the rig restores listening", g.pickup("scope").ok && g.isOn("scope") && g.blockReason("listen") === null);
check("picking up what is already on you is refused", g.pickup("scope").ok === false);

// Put the shears down on scene and pick them up where they were left.
const spot = { x: 4, y: 0, z: -2 };
const down = g.leave("shears", "scene", spot);
check("shears can be put down on scene", down.ok && g.location("shears") === "scene" && g.items().find((i) => i.id === "shears").at.x === 4);
check("without the shears on you, cutting clothing is blocked", /shears/i.test(g.blockReason("trauma_cut_arm") ?? "") && /left it/.test(g.blockReason("trauma_cut_arm")));
check("the scene drop is swept only when abandoned far away", g.sweep({ x: 10, z: -2 }, 18).length === 0 && g.location("shears") === "scene");
check("picking the shears up where left restores cutting", g.pickup("shears").ok && g.isOn("shears") && g.blockReason("trauma_cut_arm") === null);

// Leave the badge in the rig; lose the scope by walking away from it.
check("badge can be left in the rig and taken back", g.leave("badge", "rig").ok && g.pickup("badge").ok);
g.leave("scope", "scene", spot);
const gone = g.sweep({ x: 40, z: 40 }, 18);
check("a scope abandoned at a scene becomes lost", gone.includes("scope") && g.location("scope") === "lost");
check("a lost scope cannot be picked up and blocks listening", g.pickup("scope").ok === false && /lost/.test(g.blockReason("listen") ?? ""));
check("only valid locations are kept", GEAR_LOCATIONS.includes(g.location("scope")));

// Save and restore a call snapshot.
const copy = createPersonalGear({ name: "Jordan Lee", service: "EMS", saved: g.snapshot() });
check("a saved snapshot restores where each item was left", copy.location("scope") === "lost" && copy.location("badge") === "on" && copy.location("shears") === "on");
copy.restore({ badge: { location: "rig" } });
check("restoring a partial snapshot keeps the other items on", copy.location("badge") === "rig" && copy.location("shears") === "on");

// Wiring: owned on the model, gated on the patient ring, saved with the call.
const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const third = readFileSync(new URL("../sim3d/player/thirdPerson.js", import.meta.url), "utf8");
const view = readFileSync(new URL("../sim3d/player/gearView.js", import.meta.url), "utf8");
const gear = readFileSync(new URL("../sim3d/equipment/personalGear.js", import.meta.url), "utf8");
check("call creates personal gear with the player's name and service", call.includes("createPersonalGear(") && call.includes("SERVICE_LABELS[callService]"));
check("call gates patient actions with personal gear before stock", call.includes("const mine = gatePersonal(own);") && call.includes("gateByStock(gateByScope(mine"));
check("the self ring can leave, put down and pick up each item", call.includes("personal.leave(id, \"rig\")") && call.includes("personal.leave(id, \"scene\"") && call.includes("personal.pickup(id)"));
check("abandoning an item on scene is noticed and marks it lost", call.includes("personal.sweep(mePos, 18)") && call.includes("It is lost."));
check("personal gear is saved and restored with the call", call.includes("personal: personal.snapshot()") && call.includes("personal.restore(s.personal)"));
check("the player model receives the gear state and draws badge text", third.includes("setPersonalGear") && view.includes("DynamicTexture") && view.includes("service"));
check("gear view parents the badge, scope and shears to body joints", view.includes("personal_badge") && view.includes("personal_scope") && view.includes("personal_shears"));
check("personal gear modules do not touch physiology", !gear.includes("physio/") && !view.includes("physio/") && !third.includes("physio/"));

console.log(`verifyPersonalGear: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
