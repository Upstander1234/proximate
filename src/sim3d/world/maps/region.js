// region.js: Northwood beyond the streets drawn so far. The city grows to about
// 100 km^2 (owner, 2026-12-21: "City build-out" in docs/design/3d.md), organized by
// districts with their own land use, people and calls, and laid on real geography
// first: a coast, a river, a reservoir, a flood channel, hills, woodland, farmland.
//
// Frame: the same as cityMap.js (meters, +x east, +y north, origin southwest). The
// streets built today (cityMap.js, 2.4 by 1.9 km) are the old core in the southwest
// corner, the harbor end of the city; the region runs 10 km east and north of the
// shoreline at x = 0 and y = 0 (the Pacific to the west, the bay to the south). The
// core keeps every name, address and node it has; nothing here moves it.
//
// Districts tile the square exactly (checked by src/scripts/verifyRegion.mjs), so the
// land-use totals below are the real areas. Targets from the owner's list, km^2:
// downtown 5, dense residential 15, suburban 25, commercial 8, industrial and
// logistics 8, university and medical 5, parks and recreation 10, transportation 7,
// natural land 17. Each district carries a flavor (la, ny, tokyo) that later decides
// its streets and building kits: la = boulevards, sprawl, hills, tract houses; ny =
// short blocks, walk-ups and towers, gridlock; tokyo = narrow lanes, packed shopping
// streets, rail crossings.
//
// People (density, age, income) are planning figures, not measurements: [G] marks a
// gameplay number with no anchor; [A] an approximate real-world anchor given beside it.

export const REGION_BOUNDS = { width: 10000, height: 10000 }; // m: 100 km^2
export const CORE_RECT = [0, 0, 2400, 1900]; // cityMap.js CITY_BOUNDS, kept where it is

/** Land-use categories and the owner's target areas, km^2. */
export const LAND_USE_TARGETS = {
  downtown: 5, denseResidential: 15, suburban: 25, commercial: 8, industrial: 8,
  universityMedical: 5, parks: 10, transportation: 7, natural: 17,
};

// Calls per 1,000 residents a year differ by place: [A] US EMS runs about 100-130
// per 1,000 a year overall (NEMSIS), higher downtown and in poor dense areas, lower
// in suburbs. The mixes below are relative weights per district, [G].
const MIX = {
  downtown: { fall: 2, cardiac: 2, trauma: 3, overdose: 3, psych: 3, respiratory: 1, assault: 3 },
  dense: { fall: 3, cardiac: 2, trauma: 1, overdose: 2, psych: 2, respiratory: 2, assault: 2 },
  suburb: { fall: 3, cardiac: 3, trauma: 2, overdose: 1, psych: 1, respiratory: 2, assault: 0.5, mvc: 2 },
  commercial: { fall: 2, cardiac: 2, trauma: 2, overdose: 1, psych: 1, assault: 1, mvc: 3 },
  industrial: { trauma: 4, burn: 1, hazmat: 1, cardiac: 1, mvc: 2 },
  campus: { fall: 1, overdose: 2, psych: 2, trauma: 1, allergic: 1, alcohol: 3 },
  medical: { fall: 2, cardiac: 2, respiratory: 2, transfer: 4 },
  park: { trauma: 2, drowning: 1, heat: 1, allergic: 1, fall: 1 },
  transport: { mvc: 4, trauma: 2, cardiac: 1 },
  wild: { trauma: 2, wildfire: 1, drowning: 1, heat: 1, mvc: 1 },
};

const D = (id, name, use, flavor, rect, people, mix, note = "") => ({ id, name, use, flavor, rect, people, mix: MIX[mix], note });
// people: { density: residents per km^2, age: median years, income: 0..1, over65: fraction, daytime: daytime/night population }
export const REGION_DISTRICTS = [
  // The old core, as one entry: its own districts and neighborhoods are in cityMap.js.
  D("oldCore", "Old Northwood", "mixed", "la", CORE_RECT,
    { density: 9000, age: 36, income: 0.45, over65: 0.12, daytime: 1.6 }, "downtown", "the streets built today; uses come from cityMap.js"),
  // South band, along the bay.
  D("harborLogistics", "Harbor Logistics", "industrial", "la", [2400, 0, 5000, 1900],
    { density: 300, age: 38, income: 0.35, over65: 0.08, daytime: 6 }, "industrial", "container yards, warehouses, truck stops, the freight terminal"),
  D("airfield", "Northwood Airfield", "transportation", "la", [5000, 0, 7500, 1900],
    { density: 50, age: 40, income: 0.5, over65: 0.1, daytime: 20 }, "transport", "the airfield and the air ambulance base"),
  D("southMarsh", "South Marsh", "natural", "la", [7500, 0, 10000, 1900],
    { density: 10, age: 45, income: 0.4, over65: 0.15, daytime: 1 }, "wild", "the river mouth: floodplain, levees and wetland"),
  // Second band.
  D("beach", "Northwood Beach", "natural", "la", [0, 1900, 400, 10000],
    { density: 20, age: 30, income: 0.6, over65: 0.1, daytime: 10 }, "park", "sand along the Pacific; lifeguard towers"),
  D("midtown", "Midtown", "downtown", "ny", [400, 1900, 3400, 3400],
    { density: 22000, age: 34, income: 0.65, over65: 0.1, daytime: 3 }, "downtown", "towers and walk-ups on short blocks, gridlock at rush hour"),
  D("railYards", "Rail Yards", "industrial", "ny", [3400, 1900, 5000, 3400],
    { density: 800, age: 39, income: 0.3, over65: 0.1, daytime: 4 }, "industrial", "freight yard, factories, the bus terminal"),
  D("airportCommerce", "Airport Commerce", "commercial", "la", [5000, 1900, 7500, 3400],
    { density: 1200, age: 37, income: 0.5, over65: 0.1, daytime: 4 }, "commercial", "hotels, big-box stores, gas stations, a channelized river"),
  D("eastgate", "Eastgate", "suburban", "la", [7500, 1900, 10000, 3400],
    { density: 3500, age: 40, income: 0.55, over65: 0.16, daytime: 0.7 }, "suburb", "tract houses and strip malls"),
  // Third band.
  D("shinmachi", "Shinmachi", "denseResidential", "tokyo", [400, 3400, 2400, 5400],
    { density: 16000, age: 42, income: 0.5, over65: 0.2, daytime: 1 }, "dense", "narrow lanes, a shopping arcade, a commuter rail crossing"),
  D("bayviewHeights", "Bayview Heights", "denseResidential", "ny", [2400, 3400, 4400, 5400],
    { density: 14000, age: 35, income: 0.35, over65: 0.12, daytime: 0.8 }, "dense", "walk-up apartments, bodegas, old brick"),
  D("medicalDistrict", "Medical District", "universityMedical", "ny", [4400, 3400, 5400, 5400],
    { density: 4000, age: 38, income: 0.6, over65: 0.18, daytime: 4 }, "medical", "the second academic medical center, the children's hospital, clinics"),
  D("riversidePark", "Riverside Park", "parks", "la", [5400, 3400, 7400, 5400],
    { density: 100, age: 35, income: 0.5, over65: 0.1, daytime: 2 }, "park", "fields, a pool, trails along the river"),
  D("mesaVerde", "Mesa Verde", "suburban", "la", [7400, 3400, 10000, 5400],
    { density: 3000, age: 43, income: 0.65, over65: 0.18, daytime: 0.7 }, "suburb", "houses on the mesa, cul-de-sacs, a high school"),
  // Fourth band.
  D("oceanPark", "Ocean Park", "denseResidential", "la", [400, 5400, 2900, 7400],
    { density: 11000, age: 33, income: 0.45, over65: 0.1, daytime: 0.9 }, "dense", "courtyard apartments and dingbats near the beach"),
  D("northwoodPlaza", "Northwood Plaza", "commercial", "la", [2900, 5400, 4400, 7400],
    { density: 1500, age: 36, income: 0.55, over65: 0.1, daytime: 5 }, "commercial", "the mall, the stadium and the convention center"),
  D("collegePark", "College Park", "universityMedical", "la", [4400, 5400, 5400, 7400],
    { density: 6000, age: 24, income: 0.4, over65: 0.05, daytime: 2 }, "campus", "the community college and its first aid patrol"),
  D("reservoirPark", "Reservoir Park", "parks", "la", [5400, 5400, 7400, 7400],
    { density: 50, age: 40, income: 0.5, over65: 0.12, daytime: 2 }, "park", "Lake Northwood and its loop trail"),
  D("canyonEstates", "Canyon Estates", "suburban", "la", [7400, 5400, 10000, 7400],
    { density: 2200, age: 46, income: 0.75, over65: 0.22, daytime: 0.6 }, "suburb", "large houses up the canyons, brush on every slope"),
  // North band.
  D("palisades", "The Palisades", "suburban", "la", [400, 7400, 3400, 10000],
    { density: 2600, age: 48, income: 0.85, over65: 0.25, daytime: 0.6 }, "suburb", "houses on the bluffs above the beach"),
  D("northwoodHills", "Northwood Hills", "natural", "la", [3400, 7400, 6000, 10000],
    { density: 30, age: 45, income: 0.5, over65: 0.15, daytime: 1.5 }, "wild", "oak woodland and chaparral, fire roads and trails"),
  D("northFarms", "North Farms", "natural", "la", [6000, 7400, 8000, 10000],
    { density: 60, age: 47, income: 0.4, over65: 0.2, daytime: 1.2 }, "wild", "orchards and row crops on the river terrace"),
  D("regionalPark", "Northwood Regional Park", "parks", "la", [8000, 7400, 10000, 10000],
    { density: 20, age: 40, income: 0.5, over65: 0.12, daytime: 2 }, "park", "a golf course, picnic grounds, equestrian trails"),
];

// The old core's land use, km^2, from cityMap.js DISTRICTS (its rects) with the
// boulevard frame around them counted as transportation. Checked in verifyRegion.mjs.
export const CORE_LAND_USE = {
  downtown: 0.5, denseResidential: 1.0, commercial: 0.75, industrial: 0.25,
  universityMedical: 0.25, parks: 0.25, transportation: 1.56,
};

/**
 * Geography. Water and land forms first; streets and buildings come after and must
 * respect them (no building in the river). Polylines are [[x, y], ...] with a width
 * in meters; areas are rects [x0, y0, x1, y1] or circles { c: [x, y], r }.
 */
export const GEOGRAPHY = {
  coast: { name: "Pacific shoreline", line: [[0, 10000], [0, 0], [10000, 0]], note: "ocean west of x = 0, the bay south of y = 0" },
  rivers: [
    // [A] a mid-size coastal river channel is tens of meters across; 50 m here, a concrete
    // channel (LA style) through the commerce district, soft banks elsewhere.
    { id: "northwoodRiver", name: "Northwood River", width: 50,
      line: [[4700, 10000], [4900, 7600], [5800, 6900], [6300, 5800], [6400, 4400], [6900, 3200], [7400, 2300], [8200, 1300], [8800, 0]] },
  ],
  channels: [
    // A flood control channel: trapezoid concrete, dry most of the year, a swift-water rescue site in a storm.
    { id: "arroyoChannel", name: "Arroyo Channel", width: 20, line: [[2650, 9000], [2650, 6000], [2550, 3600], [2600, 1900], [2700, 0]] },
  ],
  lakes: [{ id: "lakeNorthwood", name: "Lake Northwood", c: [6000, 6400], r: 550, note: "a reservoir behind a small earth dam at its south end" }],
  floodplain: [[7500, 0, 10000, 1900], [5600, 3400, 7200, 5400]],
  hills: [
    // Elevation is data only for now: the 3D ground is flat (no terrain yet).
    { id: "northwoodHills", name: "Northwood Hills", c: [4700, 8800], r: 1300, height: 280 },
    { id: "palisadesBluffs", name: "Palisades Bluffs", c: [1500, 8600], r: 1300, height: 110 },
    { id: "theMesa", name: "The Mesa", c: [8700, 4400], r: 1000, height: 60 },
  ],
  woodland: [[3400, 7400, 6000, 10000], [8000, 8600, 10000, 10000], [5400, 3400, 5900, 5400]],
  trails: [
    { id: "ridgeTrail", name: "Ridge Trail", line: [[3500, 7500], [4100, 8400], [4700, 9300], [5600, 9900]] },
    { id: "riverTrail", name: "River Trail", line: [[6300, 5800], [6400, 4400], [6900, 3400]] },
  ],
  farmland: [[6000, 7400, 8000, 10000]],
  beach: [[0, 1900, 400, 10000]],
};

/** The district a point is in, or null outside the region. */
export function regionDistrictAt(x, y) {
  for (const d of REGION_DISTRICTS) {
    const [x0, y0, x1, y1] = d.rect;
    if (x >= x0 && x < x1 && y >= y0 && y < y1) return d;
  }
  return null;
}

const area = ([x0, y0, x1, y1]) => ((x1 - x0) * (y1 - y0)) / 1e6;

/** Land use totals, km^2: the core's own split plus every other district's whole area. */
export function landUseAreas() {
  const out = Object.fromEntries(Object.keys(LAND_USE_TARGETS).map((k) => [k, 0]));
  for (const [k, v] of Object.entries(CORE_LAND_USE)) out[k] += v;
  for (const d of REGION_DISTRICTS) if (d.id !== "oldCore") out[d.use] += area(d.rect);
  return out;
}

/** Residents, by district and in all: density times area. */
export function population() {
  const by = Object.fromEntries(REGION_DISTRICTS.map((d) => [d.id, Math.round(d.people.density * area(d.rect))]));
  return { by, total: Object.values(by).reduce((a, b) => a + b, 0) };
}

/** Distance from (x, y) to a polyline. */
export function distToLine(x, y, line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

/** Is (x, y) open water (river, channel or lake), with `pad` meters of bank? */
export function isWater(x, y, pad = 0) {
  if (x < 0 || y < 0) return true;
  for (const r of [...GEOGRAPHY.rivers, ...GEOGRAPHY.channels]) if (distToLine(x, y, r.line) < r.width / 2 + pad) return true;
  for (const l of GEOGRAPHY.lakes) if (Math.hypot(x - l.c[0], y - l.c[1]) < l.r + pad) return true;
  return false;
}

/** Everything about the region in one object, for the map (map.region). */
export function buildRegion() {
  return { bounds: { ...REGION_BOUNDS }, core: CORE_RECT, districts: REGION_DISTRICTS, geography: GEOGRAPHY };
}
