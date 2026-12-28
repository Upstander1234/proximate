// verifyPlacePeople.mjs: shop counters (src/sim3d/world/storeLayout.js) and who stands where
// (src/sim3d/people/placeSpots.js). Pure logic over the city map's own footprints, no browser.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { interiorLayout } from "../sim3d/world/interiors.js";
import { furnitureFor } from "../sim3d/world/furniture.js";
import { planDoors } from "../sim3d/world/doors.js";
import { storeCounter, doorKeeps } from "../sim3d/world/storeLayout.js";
import { placeSpots, toMap } from "../sim3d/people/placeSpots.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = gameMap("city");
const { changes } = planDoors(map);
const layoutOf = (b) => {
  const c = changes.get(b.id);
  return interiorLayout(b.interior ?? b.kind ?? b.type, c?.footprint ?? b.footprint, b.floors ?? 1, c?.door ?? null);
};

const BODY = 0.25; // m: half a person
const inPiece = (p, [x, z, w, d, , , lift = 0]) => !lift && Math.abs(p.x - x) < w / 2 + BODY - 0.01 && Math.abs(p.z - z) < d / 2 + BODY - 0.01;
const clerkOk = (L) => {
  const spots = placeSpots(L, () => 0), pieces = furnitureFor(L), keeps = doorKeeps(L);
  return spots.length === 2 && spots.every((p) => Math.abs(p.x) <= L.X - BODY && Math.abs(p.z) <= L.Z - BODY
    && !pieces.some((f) => inPiece(p, f)) && !keeps.some((k) => p.x > k.x0 && p.x < k.x1 && p.z > k.z0 && p.z < k.z1));
};

const shops = map.buildings.filter((b) => ["shop", "corner store", "bodega", "pharmacy", "gas station"].includes(b.kind ?? b.type));
let none = 0, bad = [];
for (const b of shops) {
  const L = layoutOf(b);
  if (!storeCounter(L)) { none++; continue; }
  if (!clerkOk(L)) bad.push(`${b.id} ${(2 * L.X).toFixed(1)}x${(2 * L.Z).toFixed(1)} ${L.streetDoor.side}`);
}
check(`every shop counter has its clerk and customer inside, clear of furniture and doors (${shops.length} shops)`, bad.length === 0, bad.slice(0, 5).join("; "));
check("nearly every shop has a counter", none / shops.length < 0.02, `${none} without`);
const narrow = interiorLayout("shop", { w: 4, d: 8 });
check("a 4 m shop front still has a counter inside it", !!storeCounter(narrow) && clerkOk(narrow));
check("a shop has no stair up", interiorLayout("corner store", { w: 14, d: 16 }, 3).stair === null);
check("a 2 m kiosk has no counter and nobody", !storeCounter(interiorLayout("shop", { w: 2, d: 2 })) && placeSpots(interiorLayout("shop", { w: 2, d: 2 }), () => 0).length === 0);
const L = interiorLayout("shop", { w: 10, d: 8 });
check("the customer is there only some of the time", placeSpots(L, () => 0.9).length === 1);
const [clerk, customer] = placeSpots(L, () => 0).map((s) => toMap(s, { x: 100, y: 200 }, 0.7));
const to = Math.atan2(customer.x - clerk.x, customer.z - clerk.z);
check("the clerk faces the customer, on the map as in the building", Math.abs(Math.atan2(Math.sin(to - clerk.heading), Math.cos(to - clerk.heading))) < 1e-6);
for (const b of map.buildings.filter((x) => x.type === "hospital" && !x.kind)) {
  const H = layoutOf(b), pieces = furnitureFor(H), spots = placeSpots(H, () => 0);
  check(`${b.id}: the triage clerk and nurse are inside and clear of furniture`, spots.length === 2
    && spots.every((p) => Math.abs(p.x) <= H.X - BODY && Math.abs(p.z) <= H.Z - BODY && !pieces.some((f) => inPiece(p, f))));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
