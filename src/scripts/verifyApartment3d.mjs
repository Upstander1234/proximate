// The player's apartment in 3D: reach, refusals, and that sleeping, eating and
// dressing go through the campaign's own rules.
import { readFileSync } from "node:fs";
import { newLife, doActivity } from "../campaign/life.js";
import { starterWardrobe } from "../campaign/clothing.js";
import { interiorLayout } from "../sim3d/world/interiors.js";
import { apartmentStations, isInside, stationsInReach, toLocal } from "../sim3d/life/apartmentPlan.js";
import { createApartmentLife } from "../sim3d/life/apartmentLife.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

// A room as buildWorld publishes it, turned and offset so the transforms matter.
const layout = interiorLayout("residence", { w: 10, d: 12 }, 1);
const rotY = 0.7, pos = { x: 40, y: -25 };
const toW = (lx, lz) => ({ x: pos.x + lx * Math.cos(rotY) + lz * Math.sin(rotY), y: pos.y - lx * Math.sin(rotY) + lz * Math.cos(rotY) });
const room = { toW, rotY, local: { X: layout.X, Z: layout.Z, ...layout.local } };
const at = (lx, lz) => { const w = toW(lx, lz); return { x: w.x, z: w.y }; };
const S = apartmentStations(room.local);
const { X, Z, dz } = room.local;

const back = toLocal(room, at(1.5, -2).x, at(1.5, -2).z);
ok(Math.abs(back.x - 1.5) < 1e-9 && Math.abs(back.z + 2) < 1e-9, "toLocal inverts toW");
ok(isInside(room, at(0, 0).x, at(0, 0).z) && !isInside(room, at(X + 1, 0).x, at(X + 1, 0).z), "inside and outside");

// furnish.js still puts the bed and stove where the stations are.
const src = readFileSync(new URL("../sim3d/world/furnish.js", import.meta.url), "utf8");
ok(src.includes('["bedSingle", -X + 1.1, -Z + 1.2,'), "bed anchor matches furnish.js");
ok(src.includes('["kitchenStove", X - 1.85, Z - 0.35,'), "stove anchor matches furnish.js");

const reachAt = (lx, lz) => stationsInReach(room, at(lx, lz).x, at(lx, lz).z);
ok(reachAt(S.bed.x + 0.9, S.bed.z).includes("bed"), "bed in reach beside it");
ok(reachAt(S.stove.x, S.stove.z - 0.8).join() === "stove", "stove in reach");
ok(reachAt(S.wardrobe.x, S.wardrobe.z - 0.8).includes("wardrobe"), "wardrobe in reach");
ok(!reachAt(S.wardrobe.x, dz + 0.4).length, "nothing through the bedroom wall");
ok(!reachAt(0, 0).length && !reachAt(X + 1, Z - 0.4).length, "nothing from the middle or outside");

// The controller.
const ITEMS = [{ id: "loosetee:top", slot: "top", label: "Loose tee" }, { id: "loosetee:bottom", slot: "bottom", label: "Shorts" },
  { id: "blazer:top", slot: "top", label: "Blazer" }];
let g, where, said, dressWhy = null;
const fresh = (life = {}, rest = {}) => { g = { life: { ...newLife(), ...life }, money: 100, fatigue: 80, avatar: { wardrobe: starterWardrobe() }, ...rest }; said = []; };
const home = createApartmentLife({ room, getG: () => g, setG: (n) => { g = n; }, position: () => where,
  items: () => ITEMS, canDress: () => dressWhy, say: (t) => said.push(t) });
const ring = () => home.provider({ self: false, onFoot: true });
const node = (label) => ring().find((n) => (typeof n.label === "function" ? n.label() : n.label).startsWith(label));
const off = (n) => !!(typeof n.disabled === "function" ? n.disabled() : n.disabled);
const why = (n) => (typeof n.reason === "function" ? n.reason() : n.reason);

const bedSide = at(S.bed.x + 0.9, S.bed.z), stoveSide = at(S.stove.x, S.stove.z - 0.8), closetSide = at(S.wardrobe.x, S.wardrobe.z - 0.8);

where = bedSide;
fresh({ hour: 13 });
let n = node("Sleep");
ok(off(n) && why(n) === "Not bedtime yet. Take a nap.", "daytime sleep refused with the campaign's reason");
n.run();
ok(g.life.hour === 13 && g.fatigue === 80, "a refused entry changes nothing");
node("Nap").run();
ok(g.life.hour === 15 && g.fatigue < 80, "nap passes two hours and rests");

fresh({ hour: 22 });
const expected = doActivity(g, "sleep");
node("Sleep").run();
ok(g.life.hour === 7 && g.life.day === expected.life.day && g.fatigue === expected.fatigue && g.fatigue < 80, "sleep is doActivity's sleep");
ok(said.some((t) => t.includes("slept") || t.includes("short night")), "the campaign's log line is passed on");

fresh({ hour: 22, onShift: { jobId: "x", pages: [] } });
ok(off(node("Sleep")) && why(node("Sleep")) === "You're on shift", "no sleep on shift");
fresh({ location: "library" });
ok(off(node("Nap")) && why(node("Nap")) === "Not here", "away from home by the game's account");

where = stoveSide;
fresh({ satiety: 20, pantry: 2 });
node("Cook and eat").run();
ok(g.life.satiety > 60 && g.life.pantry === 1 && g.money === 100, "cooking uses a pantry meal");
fresh({ pantry: 0 }, { money: 0 });
ok(off(node("Cook and eat")) && why(node("Cook and eat")) === "Can't afford it", "no pantry and no money");
ok(!node("Sleep"), "no bed entries at the stove");

where = closetSide;
fresh();
g.life.closet["blazer:top"] = { dirt: 0 };
ok(!node("Top"), "clothes are not listed with the wardrobe shut");
node("Open the wardrobe").run();
ok(home.wardrobeOpen && g.life.hour === 7.25, "opening it takes the dress activity's time");
const blazer = () => node("Top").children().find((k) => k.label().endsWith("Blazer"));
blazer().run();
ok(g.avatar.wardrobe.top.id === "blazer:top" && blazer().label() === "Take off Blazer", "put on");
blazer().run();
ok(!g.avatar.wardrobe.top && g.avatar.wardrobe.underwear, "taken off, underwear stays");
where = at(0, 0); home.update();
ok(!home.wardrobeOpen, "walking away shuts it");

where = closetSide; dressWhy = "Clothes for this character are still being drawn.";
ok(off(node("Open the wardrobe")) && why(node("Open the wardrobe")) === dressWhy, "host's dressing gate is shown");
dressWhy = null;
ok(home.provider({ self: true, onFoot: true }).length === 0 && home.provider({ self: false, onFoot: false }).length === 0, "silent on the self ring and from a seat");

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
