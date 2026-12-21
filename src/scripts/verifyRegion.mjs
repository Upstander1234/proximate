// verifyRegion.mjs: Northwood at 100 km^2 (src/sim3d/world/maps/region.js). The
// districts have to tile the square with nothing missing or counted twice, the land
// use has to come out near the owner's targets, the old core has to stay where it is
// and dry, and the water has to be where the districts say it is. Pure logic.
import { REGION_BOUNDS, REGION_DISTRICTS, CORE_RECT, LAND_USE_TARGETS, GEOGRAPHY, landUseAreas, population,
  regionDistrictAt, isWater, buildRegion } from "../sim3d/world/maps/region.js";
import { CITY_BOUNDS, DISTRICTS, buildCityMap } from "../sim3d/world/maps/cityMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const area = ([x0, y0, x1, y1]) => ((x1 - x0) * (y1 - y0)) / 1e6;

// 1. The districts tile the region.
const total = REGION_DISTRICTS.reduce((a, d) => a + area(d.rect), 0);
check("the region is about 100 km^2", Math.abs(REGION_BOUNDS.width * REGION_BOUNDS.height / 1e6 - 100) < 1, `${REGION_BOUNDS.width} x ${REGION_BOUNDS.height} m`);
check("the districts add up to the whole region", Math.abs(total - 100) < 1e-6, `${total.toFixed(2)} km^2`);
const overlaps = [];
for (let i = 0; i < REGION_DISTRICTS.length; i++) for (let j = i + 1; j < REGION_DISTRICTS.length; j++) {
  const a = REGION_DISTRICTS[i].rect, b = REGION_DISTRICTS[j].rect;
  if (Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1])) overlaps.push(`${REGION_DISTRICTS[i].id}/${REGION_DISTRICTS[j].id}`);
}
check("no two districts overlap", overlaps.length === 0, overlaps.join(","));
const outside = REGION_DISTRICTS.filter((d) => d.rect[0] < 0 || d.rect[1] < 0 || d.rect[2] > REGION_BOUNDS.width || d.rect[3] > REGION_BOUNDS.height);
check("every district is inside the region", outside.length === 0, outside.map((d) => d.id).join(","));
let holes = 0;
for (let x = 50; x < REGION_BOUNDS.width; x += 100) for (let y = 50; y < REGION_BOUNDS.height; y += 100) if (!regionDistrictAt(x, y)) holes++;
check("every point of the region is in a district (100 m grid)", holes === 0, `${holes} holes`);
const ids = new Set(REGION_DISTRICTS.map((d) => d.id)), names = new Set(REGION_DISTRICTS.map((d) => d.name));
check("district ids and names are unique", ids.size === REGION_DISTRICTS.length && names.size === REGION_DISTRICTS.length);

// 2. Land use near the owner's targets (within 35 percent each), all categories present.
const lu = landUseAreas();
for (const [k, want] of Object.entries(LAND_USE_TARGETS)) {
  check(`land use ${k} near ${want} km^2`, Math.abs(lu[k] - want) / want <= 0.35, `${lu[k].toFixed(2)} km^2`);
}
check("land use adds up to 100 km^2", Math.abs(Object.values(lu).reduce((a, b) => a + b, 0) - 100) < 0.01);

// 3. Flavors and people.
const flavors = new Set(REGION_DISTRICTS.map((d) => d.flavor));
check("Los Angeles, New York and Tokyo districts all exist", ["la", "ny", "tokyo"].every((f) => flavors.has(f)), [...flavors].join(","));
const pop = population();
// [A] US cities of about 100 km^2 run from roughly 150,000 (suburban) to 1,000,000+ (Manhattan is 59 km^2, 1.6M).
check("the population is a plausible city's", pop.total > 200000 && pop.total < 1200000, `${pop.total.toLocaleString("en-US")} residents`);
const noMix = REGION_DISTRICTS.filter((d) => !d.mix || !Object.keys(d.mix).length);
check("every district has an incident mix", noMix.length === 0, noMix.map((d) => d.id).join(","));
const dense = REGION_DISTRICTS.filter((d) => d.use === "denseResidential").map((d) => d.people.density);
const sub = REGION_DISTRICTS.filter((d) => d.use === "suburban").map((d) => d.people.density);
check("dense districts are denser than suburbs (two-sided)", Math.min(...dense) > Math.max(...sub), `${Math.min(...dense)} vs ${Math.max(...sub)}`);

// 4. The old core stays where it is, keeps its districts, and is dry.
check("the old core is the built city's bounds", CORE_RECT[2] === CITY_BOUNDS.width && CORE_RECT[3] === CITY_BOUNDS.height);
check("the old core is one district of the region", regionDistrictAt(1200, 950)?.id === "oldCore");
check("and keeps its own districts", ["downtown", "littleTokyo", "university", "portside"].every((id) => DISTRICTS.some((d) => d.id === id)), `${DISTRICTS.length}`);
const city = buildCityMap();
const wetNodes = city.nodes.filter((n) => isWater(n.x, n.y, n.skeleton ? 0 : 5));
const wetBuildings = city.buildings.filter((b) => b.pos && isWater(b.pos.x, b.pos.y, 5));
check("no street node is in the water (core with a 5 m bank)", wetNodes.length === 0, wetNodes.slice(0, 3).map((n) => n.id).join(","));
check("no building of the core is in the water", wetBuildings.length === 0, wetBuildings.slice(0, 3).map((b) => b.id).join(","));
check("the station is still where calls start", !!city.nodes.find((n) => n.id === city.station));

// 5. Geography is where the districts say (two-sided where it can be).
const lake = GEOGRAPHY.lakes[0];
check("Lake Northwood is in Reservoir Park", regionDistrictAt(...lake.c)?.id === "reservoirPark");
check("the river is water and the hills are not", isWater(6400, 4400) && !isWater(4000, 8000));
check("the ocean is west of the shore and the beach is dry", isWater(-10, 5000) && !isWater(200, 5000));
const riverDistricts = new Set();
for (let i = 1; i < GEOGRAPHY.rivers[0].line.length; i++) {
  const [ax, ay] = GEOGRAPHY.rivers[0].line[i - 1], [bx, by] = GEOGRAPHY.rivers[0].line[i];
  for (let t = 0; t <= 1; t += 0.05) riverDistricts.add(regionDistrictAt(Math.min(9999, ax + t * (bx - ax)), Math.min(9999, ay + t * (by - ay)))?.id);
}
check("the river runs from the hills to the marsh", riverDistricts.has("northwoodHills") && riverDistricts.has("southMarsh"), [...riverDistricts].join(","));
check("and not through the old core", !riverDistricts.has("oldCore"));
const hillsOut = GEOGRAPHY.hills.filter((h) => h.c[0] < 0 || h.c[1] < 0 || h.c[0] > REGION_BOUNDS.width || h.c[1] > REGION_BOUNDS.height);
check("the hills stand inside the region", hillsOut.length === 0);
check("the region is one object for the map", buildRegion().districts.length === REGION_DISTRICTS.length);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
