// verifyHomePlans.mjs: the player's home follows the story's housing
// (src/sim3d/life/homePlans.js). Every plan has to fit the building it is used in,
// be walkable from the street to each room and each thing the player uses, and
// stay that way with the street door on any wall. Pure logic, no browser.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { interiorLayout, WALL_T } from "../sim3d/world/interiors.js";
import { walkWorld, planDoor } from "../sim3d/world/doors.js";
import { assignPlaces, placeMap, moveHome, labelHomes } from "../sim3d/life/places3d.js";
import { homeKind, HOMES, HOME_PLANS, HOME_SPECS, homeLayout } from "../sim3d/life/homePlans.js";
import { stationsInReach } from "../sim3d/life/apartmentPlan.js";
import { blocksWalker } from "../sim3d/world/blocksWalker.js";
import { LOCATIONS } from "../campaign/life.js";
import { newLifeGame } from "../sim3d/life/lifeWorld.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const g = newLifeGame();
const living = (home, campus) => homeKind({ life: { home, campus } });
check("a new save lives where the opening says, a one bedroom apartment", homeKind(g) === "oneBedroom");
check("moving changes the home", ["dorm", "studio", "rentedRoom", "parents", "couchSurfing"].every((h) => living({ housing: h }) === h));
check("a campus move counts, the default campus dorm does not", living({}, { housing: "greekRow" }) === "greekRow" && living({}, { housing: "dormNorth" }) === "oneBedroom");

const CELL = 0.1;
const BODY_R = 0.25; // the on-foot collider (../sim3d/player/onFoot.js)
// What the walker cannot walk through in a home: its own furniture and the story room's, as rectangles.
function blocks(L) {
  const box = (x, z, w, d, yaw) => {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2;
    return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz };
  };
  return [
    ...(L.local.furniture ?? []).filter(blocksWalker).map(([, x, z, yaw, [w, , d]]) => box(x, z, w, d, yaw)),
    ...(L.local.model?.solids ?? []).map(([, x, z, [w, , d]]) => box(x, z, w, d, L.local.model.yaw)),
    ...(L.local.boxes ?? []).filter((b) => b.y === 0).map((b) => box(b.x, b.z, b.size[0], b.size[2], b.yaw)),
  ];
}
// radius 0 asks only about the walls; a radius also keeps that far off the furniture.
function reach(L, radius = 0) {
  const things = radius ? blocks(L) : [];
  const { X, Z } = L, PAD = 1.5;
  const walls = [["z", X, -Z, Z, L.shellDoors.px], ["z", -X, -Z, Z, L.shellDoors.mx], ["x", Z, -X, X, L.shellDoors.pz], ["x", -Z, -X, X, L.shellDoors.mz]]
    .map(([axis, fixed, a, b, gaps]) => ({ axis, fixed, a, b, gaps })).concat(L.walls);
  const nx = Math.ceil((2 * X + 2 * PAD) / CELL), nz = Math.ceil((2 * Z + 2 * PAD) / CELL);
  const inThing = (x, z) => things.some((t) => x > t.x0 - radius && x < t.x1 + radius && z > t.z0 - radius && z < t.z1 + radius);
  const solid = (x, z) => inThing(x, z) || walls.some((w) => {
    const along = w.axis === "x" ? x : z, across = w.axis === "x" ? z : x;
    return Math.abs(across - w.fixed) <= WALL_T / 2 && along >= w.a && along <= w.b && !(w.gaps ?? []).some(([p, q]) => along > p && along < q);
  });
  const ix = (x) => Math.round((x + X + PAD) / CELL), iz = (z) => Math.round((z + Z + PAD) / CELL);
  const seen = new Uint8Array(nx * nz);
  const s = L.frontDoor, q = [iz(s.z) * nx + ix(s.x)];
  seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop(), i = c % nx, j = (c - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj, k = nj * nx + ni;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz || seen[k] || solid(ni * CELL - X - PAD, nj * CELL - Z - PAD)) continue;
      seen[k] = 1; q.push(k);
    }
  }
  return (p) => !!seen[iz(p.z) * nx + ix(p.x)];
}
const within = (L, x, z) => Math.abs(x) <= L.X + 1e-6 && Math.abs(z) <= L.Z + 1e-6;

function walkable(tag, L) {
  const can = reach(L);
  check(`${tag}: inside the footprint`, L.walls.every((w) => Math.abs(w.fixed) <= (w.axis === "x" ? L.Z : L.X))
    && L.local.furniture.every(([, x, z]) => within(L, x, z)) && Object.values(L.rooms).every((p) => within(L, p.x, p.z)));
  const shut = Object.entries(L.rooms).filter(([, p]) => !can(p)).map(([k]) => k);
  check(`${tag}: every room is reachable from the street`, !shut.length, shut.join(", "));
  // Each thing the player uses has a spot they can walk to that offers it.
  const room = { toW: (x, z) => ({ x, y: z }), rotY: 0, local: { X: L.X, Z: L.Z, ...L.local } };
  const missing = Object.entries(L.local.stations).filter(([name, s]) => {
    for (let dx = -s.reach; dx <= s.reach; dx += 0.2) for (let dz = -s.reach; dz <= s.reach; dz += 0.2) {
      const x = s.x + dx, z = s.z + dz;
      if (within(L, x, z) && can({ x, z }) && stationsInReach(room, x, z).includes(name)) return false;
    }
    return true;
  }).map(([k]) => k);
  check(`${tag}: bed, stove and wardrobe can be used`, !missing.length, missing.join(", "));
  // The same again with the furniture in the way, for the homes built around a story room.
  if (L.local.model) {
    const round = reach(L, BODY_R);
    const trapped = Object.entries(L.rooms).filter(([, p]) => !round(p)).map(([k]) => k);
    check(`${tag}: every room is reachable around the furniture`, !trapped.length, trapped.join(", "));
    const blocked = Object.entries(L.local.stations).filter(([name, s]) => {
      for (let dx = -s.reach; dx <= s.reach; dx += 0.2) for (let dz = -s.reach; dz <= s.reach; dz += 0.2) {
        const x = s.x + dx, z = s.z + dz;
        if (within(L, x, z) && round({ x, z }) && stationsInReach(room, x, z).includes(name)) return false;
      }
      return true;
    }).map(([k]) => k);
    check(`${tag}: bed, stove and wardrobe can be used around the furniture`, !blocked.length, blocked.join(", "));
  }
  check(`${tag}: the player starts inside, on open floor`, within(L, L.local.spawn.x, L.local.spawn.z) && can(L.local.spawn));
}

// The buildings the city really uses, with the door the city gives each one.
const MAP = gameMap("city");
const places = assignPlaces(MAP, LOCATIONS);
placeMap(MAP, places);
const house = places.get("home").building;
labelHomes(MAP, places, house);
const world = walkWorld(MAP);
const byId = new Map(MAP.buildings.map((b) => [b.id, b]));
for (const [kind, { plan }] of Object.entries(HOMES)) {
  const id = moveHome(places, kind, house), b = byId.get(id);
  const p = planDoor(b, world);
  const fp = p && !p.unreached ? p.footprint : b.footprint;
  const L = interiorLayout(b.interior, fp, b.floors, p && !p.unreached ? p.door : null);
  check(`${kind}: the home is ${id} with its plan`, places.get("home").building === id && b.interior === plan);
  if (!HOME_PLANS.includes(plan)) continue;
  const s = HOME_SPECS[plan];
  check(`${kind}: the unit fits its building at full size`, 2 * L.X >= s.du - 1e-6 && 2 * L.Z >= s.v1 - s.v0 - 1e-6, `${(2 * L.X).toFixed(1)} x ${(2 * L.Z).toFixed(1)} m`);
  walkable(`${kind} (${fp.w}x${fp.d})`, L);
}
// The same plans with the street door on each wall.
for (const plan of HOME_PLANS) for (const side of ["px", "mx", "pz", "mz"]) {
  walkable(`${plan} door on ${side}`, interiorLayout(plan, { w: 14, d: 16 }, 3, { side, at: 0 }));
}
// Two-sided: the story rooms' furniture does stop the walker.
for (const plan of ["home_studio", "home_dorm"]) {
  const L = interiorLayout(plan, { w: 14, d: 16 }, 3);
  const [, x, z] = L.local.model.solids.find(([n]) => n === "bed");
  check(`${plan}: the bed cannot be walked through`, !reach(L, BODY_R)({ x, z }));
}
// Two-sided: the same fill must fail once the bedroom doorway is bricked up.
{
  const L = interiorLayout("home_oneBedroom", { w: 14, d: 16 });
  const sealed = { ...L, walls: L.walls.map((w) => ({ ...w, gaps: [] })) };
  check("bricking up the doorways shuts the bedroom off", !reach(sealed)(sealed.rooms.bedroom));
}
check("a home has no stair into the shut floors", interiorLayout("home_dorm", { w: 60, d: 34 }, 5).stair === null);
check("homeLayout puts the unit behind the door", homeLayout("home_studio", 10, 12).local.spawn.x > 8);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
