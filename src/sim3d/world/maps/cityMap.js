// cityMap.js: the city the 3D game is set in, drawn from the street grid up.
// Owner direction (2026-12-17): a real city, not a few blocks. Los Angeles, New
// York and Tokyo are the references, and they each give a different part of it:
//
//   - LA gives the bones. Boulevards on a half-kilometer grid (the real one is
//     roughly a mile apart for majors and half that for secondaries), long
//     commercial frontages with parking aprons behind them, and low residential
//     tracts between the boulevards.
//   - Manhattan gives downtown. Short blocks one way (about 80 m between
//     streets) and long blocks the other (about 250 m between avenues), built
//     wall to wall, which is why a downtown call means a walk from the curb.
//   - Tokyo gives the dense quarter. Blocks of 50 to 70 m cut by lanes a car can
//     barely pass on, buildings to the lot line, and a shopping street through
//     the middle. Los Angeles has its own Little Tokyo, so the quarter belongs
//     in an American city without pretending to be somewhere else.
//
// The street graph is the same schema the rest of the game uses (src/data/maps.js:
// nodes, edges with type/name/speedMph, buildings), so mapGraph.js routing,
// dispatch and the 2D preview all read it unchanged. Lots are packed onto the
// streets by ./fillLots.js; everything in here is the streets, the parks and the
// civic buildings they hang off.
//
// Units are meters, +x east, +y north, origin at the southwest corner. Building
// `offset` keeps CityMap.jsx's convention: dy is positive to the SOUTH.
import { buildRegion } from "./region.js";
import { fillLots, rectCorners, rectHitsSegment } from "./fillLots.js";
import { addSkeleton } from "./skeleton.js";
import { addSites } from "./sites.js";
import { addSignals } from "./signals.js";
import { bayFacingFootprint, isStation } from "../bayDoor.js";
import { localLines, fillRegion, ord } from "./fillRegion.js";

export const CITY_BOUNDS = { width: 2400, height: 1900 };

// The boulevard grid. 500 m apart: between LA's mile-apart majors and its
// half-mile secondaries, and close enough that a route choice matters. [A]
const BLV_X = [200, 700, 1200, 1700, 2200];
const BLV_Y = [200, 700, 1200, 1700];
const BLV_X_NAMES = ["Harbor Boulevard", "Alameda Boulevard", "Central Boulevard", "Vermont Boulevard", "Crenshaw Boulevard"];
const BLV_Y_NAMES = ["Route 9", "Olympic Boulevard", "Wilshire Boulevard", "Franklin Boulevard"];

// A district street's name by its place in the grid. The numbered fallback only shows if a
// spacing change adds more streets than there are names.
const named = (...list) => (i) => list[i] ?? `${list[0]} ${i + 1}`;

// Districts, as rectangles of the boulevard grid, each with its own street
// spacing. `zone` is what fillLots packs the frontages with.
export const DISTRICTS = [
  { id: "downtown", name: "Downtown", zone: "downtown", rect: [700, 700, 1700, 1200],
    vx: 250, hy: 85, vType: "arterial", hType: "local", vName: (i) => `${ord(i + 2)} Avenue`, hName: (i) => `${ord(i + 3)} Street` },
  { id: "littleTokyo", name: "Little Tokyo", zone: "tokyo", rect: [200, 700, 700, 1200],
    vx: 70, hy: 70, vType: "lane", hType: "lane", vName: named("Plum Lane", "Lantern Lane", "Crane Lane", "Willow Lane", "Koi Lane", "Camellia Lane", "Bamboo Lane"),
    hName: named("Paper Lane", "Kite Lane", "Temple Lane", "Maple Lane", "Teahouse Lane", "Sparrow Lane", "Wisteria Lane"), shopping: true },
  { id: "westTracts", name: "West Tracts", zone: "residential", rect: [200, 1200, 700, 1700],
    vx: 110, hy: 110, vType: "local", hType: "local", vName: named("Larch Street", "Aspen Street", "Cypress Street", "Juniper Street"), hName: (i) => `West ${ord(i + 1)} Avenue` },
  { id: "eastTracts", name: "East Tracts", zone: "residential", rect: [1700, 200, 2200, 1200],
    vx: 125, hy: 125, vType: "local", hType: "local", vName: named("Hillside Street", "Summit Street", "Overlook Street"), hName: (i) => `East ${ord(i + 1)} Avenue` },
  { id: "southStrip", name: "South Strip", zone: "commercial", rect: [700, 200, 1700, 700],
    vx: 200, hy: 170, vType: "local", hType: "local", vName: named("Industry Street", "Foundry Street", "Ironworks Street", "Assembly Street"),
    hName: named("Slauson Place", "Kiln Place") },
  { id: "university", name: "University Hill", zone: "campus", rect: [1700, 1200, 2200, 1700],
    vx: 170, hy: 170, vType: "local", hType: "local", vName: named("Campus Drive", "Scholar Drive"), hName: named("University Way", "Commencement Way") },
  { id: "northMarket", name: "North Market", zone: "commercial", rect: [700, 1200, 1200, 1700],
    vx: 250, hy: 170, vType: "local", hType: "local", vName: named("Market Street", "Merchant Street"), hName: named("Depot Avenue", "Freight Avenue") },
  { id: "portside", name: "Portside", zone: "industrial", rect: [200, 200, 700, 700],
    vx: 250, hy: 250, vType: "local", hType: "local", vName: named("Dock Street", "Wharf Street"), hName: named("Cannery Row", "Ropewalk Row") },
  // The 500 m cell at [1200, 1200] is the park: no streets are cut through it.
];

const SPEED = { arterial: 35, local: 25, lane: 15, shoppingStreet: 15, highway: 45, alley: 10 };
const WIDTH = { arterial: 22, local: 11, lane: 5.5, shoppingStreet: 8, highway: 24, alley: 5 };

// A district street closer than this to its bounding boulevard would run inside its roadway.
const MIN_BLOCK = 30; // m

const key = (x, y) => `${Math.round(x)}_${Math.round(y)}`;

/**
 * Build the street graph from the boulevard grid and the district grids. Every
 * line is clipped to where it runs, so a street that only exists in one district
 * ends in a T junction at its boulevard, the way a city's own streets do.
 */
function streets() {
  const lines = [];
  for (const [i, x] of BLV_X.entries()) {
    lines.push({ axis: "v", at: x, from: BLV_Y[0], to: BLV_Y[BLV_Y.length - 1], type: "arterial", name: BLV_X_NAMES[i] });
  }
  for (const [i, y] of BLV_Y.entries()) {
    // Route 9 skirts the south edge, as the 2D city map's does.
    const type = i === 0 ? "highway" : "arterial";
    lines.push({ axis: "h", at: y, from: BLV_X[0], to: BLV_X[BLV_X.length - 1], type, name: BLV_Y_NAMES[i] });
  }
  for (const d of DISTRICTS) {
    const [x0, y0, x1, y1] = d.rect;
    for (let x = x0 + d.vx, i = 0; x < x1 - MIN_BLOCK; x += d.vx, i++) {
      lines.push({ axis: "v", at: x, from: y0, to: y1, type: d.vType, name: d.vName(i), district: d.id });
    }
    for (let y = y0 + d.hy, i = 0; y < y1 - MIN_BLOCK; y += d.hy, i++) {
      lines.push({ axis: "h", at: y, from: x0, to: x1, type: d.hType, name: d.hName(i), district: d.id });
    }
    if (d.shopping) {
      // One shopping street through the quarter, where the lanes are too narrow
      // for anything else.
      const mid = Math.round((y0 + y1) / 2 / d.hy) * d.hy;
      const line = lines.find((l) => l.axis === "h" && Math.abs(l.at - mid) < 1 && l.district === d.id);
      if (line) { line.type = "shoppingStreet"; line.name = "Ginza Street"; }
    }
  }
  lineUp(lines);
  return lines;
}

// Two streets meeting a boulevard from opposite sides a few meters apart are one crossing: with
// two junctions that close, a lane through the pair doubles back on itself. The lesser street
// moves to meet the greater one.
function lineUp(lines) {
  const order = { highway: 0, arterial: 0, shoppingStreet: 1, local: 2, lane: 3, alley: 4 };
  const placed = [];
  for (const line of [...lines].sort((a, b) => order[a.type] - order[b.type])) {
    const other = placed.find((o) => o.axis === line.axis && Math.abs(o.at - line.at) < MIN_BLOCK
      && line.from <= o.to && o.from <= line.to);
    if (other) line.at = other.at;
    placed.push(line);
  }
}

function graph(lines) {
  const nodes = new Map(), edges = [];
  const node = (x, y) => {
    const k = key(x, y);
    if (!nodes.has(k)) nodes.set(k, { id: `n${nodes.size}`, x: Math.round(x), y: Math.round(y) });
    return nodes.get(k);
  };
  // Where each line meets the lines crossing it.
  for (const line of lines) {
    const hits = [];
    for (const other of lines) {
      if (other.axis === line.axis) continue;
      const a = line.at, b = other.at;
      if (b < line.from - 0.5 || b > line.to + 0.5) continue;        // the crossing is off this line
      if (a < other.from - 0.5 || a > other.to + 0.5) continue;      // ...or off the other one
      hits.push(b);
    }
    const seen = new Set();
    const along = hits.filter((v) => (seen.has(Math.round(v)) ? false : seen.add(Math.round(v)))).sort((p, q) => p - q);
    for (let i = 0; i < along.length - 1; i++) {
      const A = line.axis === "v" ? node(line.at, along[i]) : node(along[i], line.at);
      const B = line.axis === "v" ? node(line.at, along[i + 1]) : node(along[i + 1], line.at);
      if (A.id === B.id) continue;
      const base = { type: line.type, name: line.name, speedMph: SPEED[line.type] ?? 25, widthM: WIDTH[line.type] ?? 11 };
      edges.push({ id: `${A.id}>${B.id}`, from: A.id, to: B.id, ...base });
      edges.push({ id: `${B.id}>${A.id}`, from: B.id, to: A.id, ...base });
    }
  }
  // Signals where two through streets meet, stop signs on the lesser leg. A lane
  // junction in the dense quarter is uncontrolled, as those are.
  const rank = { highway: 3, arterial: 3, shoppingStreet: 1, local: 1, lane: 0, alley: 0 };
  const best = new Map();
  for (const e of edges) {
    for (const id of [e.from, e.to]) {
      const r = rank[e.type] ?? 1;
      const prev = best.get(id);
      best.set(id, { hi: Math.max(prev?.hi ?? -1, r), lo: Math.min(prev?.lo ?? 9, r) });
    }
  }
  for (const n of nodes.values()) {
    const b = best.get(n.id);
    if (!b) continue;
    if (b.hi >= 3 && b.lo >= 3) n.control = "signal";
    else if (b.hi >= 1) n.control = "stop";
  }
  return { nodes: [...nodes.values()], edges };
}

/** The node nearest a point, for hanging a building off the street graph. */
function nearest(nodes, x, y) {
  let best = null, bd = Infinity;
  for (const n of nodes) {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

const SETBACK = 4;   // [A] a civic building stands back from the curb

/** The block a point falls in: the ground between the streets around it. */
function blockAt(lines, x, y) {
  let x0 = 0, x1 = CITY_BOUNDS.width, y0 = 0, y1 = CITY_BOUNDS.height;
  for (const l of lines) {
    const half = (WIDTH[l.type] ?? 11) / 2;
    if (l.axis === "v") {
      if (y < l.from - 0.5 || y > l.to + 0.5) continue;
      if (l.at <= x && l.at + half > x0) x0 = l.at + half;
      if (l.at > x && l.at - half < x1) x1 = l.at - half;
    } else {
      if (x < l.from - 0.5 || x > l.to + 0.5) continue;
      if (l.at <= y && l.at + half > y0) y0 = l.at + half;
      if (l.at > y && l.at - half < y1) y1 = l.at - half;
    }
  }
  return { x0, y0, x1, y1 };
}

/**
 * Put a landmark on real ground: the block the point falls in, shrunk to fit if
 * the block is smaller than the building wants, and pushed against the frontage
 * nearest the point so a station's doors face a street rather than a back lot.
 */
function onBlock(lines, x, y, fp) {
  const b = blockAt(lines, x, y);
  const w = Math.min(fp.w, Math.max(8, b.x1 - b.x0 - 2 * SETBACK));
  const d = Math.min(fp.d, Math.max(8, b.y1 - b.y0 - 2 * SETBACK));
  // Which frontage is nearest: that is the side the building faces.
  const gaps = [[b.x0, Math.abs(x - b.x0), "w"], [b.x1, Math.abs(x - b.x1), "e"],
    [b.y0, Math.abs(y - b.y0), "s"], [b.y1, Math.abs(y - b.y1), "n"]];
  const face = gaps.sort((p, q) => p[1] - q[1])[0][2];
  let cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  if (face === "w") cx = b.x0 + SETBACK + w / 2;
  if (face === "e") cx = b.x1 - SETBACK - w / 2;
  if (face === "s") cy = b.y0 + SETBACK + d / 2;
  if (face === "n") cy = b.y1 - SETBACK - d / 2;
  return { pos: { x: Math.round(cx), y: Math.round(cy) }, footprint: { w: Math.round(w), d: Math.round(d), rot: 0 }, face };
}

/**
 * The buildings a city has because it is a city, not because a lot was free:
 * civic buildings, the hospitals, the stations that answer calls, and the parks.
 * They are placed before the lots so the lot packer treats them as taken ground.
 */
function landmarks(nodes, lines) {
  const out = [];
  const put = (x, y, b) => {
    const { pos, footprint, face } = onBlock(lines, x, y, b.footprint);
    const n = nearest(nodes, pos.x, pos.y);
    // A station's bay door is in the plan's -x wall, so turn its footprint to open on the
    // frontage it faces. The map rectangle stays where onBlock put it.
    const stationFp = isStation(b) ? bayFacingFootprint(footprint, face) : footprint;
    const rec = { ...b, node: n.id, pos, footprint: stationFp,
      offset: { dx: Math.round(pos.x - n.x), dy: Math.round(n.y - pos.y) },  // dy positive south
      face };
    if (b.bay) {
      // The bay is on the street the building faces, clear of the building.
      const off = { w: [-1, 0], e: [1, 0], s: [0, -1], n: [0, 1] }[face];
      const reach = (off[0] ? footprint.w : footprint.d) / 2 + 9;
      const bx = pos.x + off[0] * reach, by = pos.y + off[1] * reach;
      rec.bay = { dx: Math.round(bx - n.x), dy: Math.round(n.y - by) };
    }
    out.push(rec);
  };

  // Civic core, downtown.
  put(1100, 1050, { id: "city-hall", type: "cityHall", name: "Northwood City Hall", footprint: { w: 70, d: 50 }, floors: 5 });
  put(1100, 960, { id: "civic-plaza", type: "park", name: "Civic Plaza", footprint: { w: 70, d: 40 }, park: "plaza" });
  put(1330, 1050, { id: "police-hq", type: "policeStation", name: "Northwood Police Headquarters", department: "Northwood PD",
    footprint: { w: 54, d: 40 }, floors: 4, vehicles: { patrol: 4 } });
  put(1450, 760, { id: "library-main", type: "business", kind: "library", name: "Northwood Central Library", footprint: { w: 46, d: 34 }, floors: 2 });
  put(950, 790, { id: "transit-center", type: "business", kind: "transit", name: "Union Transit Center", footprint: { w: 80, d: 30 }, floors: 1 });

  // Hospitals. Both carry a bay: where an ambulance actually stops.
  put(1620, 1150, { id: "city-trauma", type: "hospital", name: "Northwood Trauma Center",
    capabilities: ["trauma", "cardiac", "stroke"], designations: { traumaLevel: 1, stroke: "comprehensive", stemi: true, pediatric: true },
    footprint: { w: 84, d: 52 }, floors: 7, bay: true });
  put(430, 1620, { id: "west-community", type: "hospital", name: "West Community Hospital",
    capabilities: ["cardiac", "stroke"], designations: { traumaLevel: 3, stroke: "primary", stemi: true },
    footprint: { w: 64, d: 44 }, floors: 4, bay: true });
  put(880, 420, { id: "south-urgent", type: "clinic", name: "South Strip Urgent Care", footprint: { w: 30, d: 22 }, floors: 1 });

  // The services that answer. Fire and EMS both get a drive-through apparatus
  // bay, which is what the station floor plan is built around.
  put(760, 1150, { id: "ems-1", type: "emsStation", name: "Northwood EMS Station 1", department: "Northwood Fire & EMS",
    vehicles: { ambALS: 2, ambBLS: 1 }, footprint: { w: 34, d: 24 }, floors: 2 });
  put(1780, 620, { id: "ems-2", type: "emsStation", name: "Northwood EMS Station 2", department: "Northwood Fire & EMS",
    vehicles: { ambALS: 1 }, footprint: { w: 30, d: 22 }, floors: 2 });
  put(330, 830, { id: "ems-3", type: "emsStation", name: "Little Tokyo EMS Station 3", department: "Northwood Fire & EMS",
    vehicles: { ambALS: 1 }, footprint: { w: 30, d: 22 }, floors: 2 });
  put(1010, 1320, { id: "fire-1", type: "fireStation", name: "Northwood Fire Station 1", department: "Northwood Fire & EMS",
    vehicles: { engine: 1, truck: 1 }, footprint: { w: 36, d: 26 }, floors: 2 });
  put(1880, 1320, { id: "fire-2", type: "fireStation", name: "Northwood Fire Station 7", department: "Northwood Fire & EMS",
    vehicles: { engine: 1 }, footprint: { w: 34, d: 24 }, floors: 2 });
  put(620, 320, { id: "fire-3", type: "fireStation", name: "Northwood Fire Station 12", department: "Northwood Fire & EMS",
    vehicles: { engine: 1, rescue: 1 }, footprint: { w: 34, d: 24 }, floors: 2 });
  put(2080, 880, { id: "police-east", type: "policeStation", name: "East Division Station", department: "Northwood PD",
    vehicles: { patrol: 2 }, footprint: { w: 34, d: 26 }, floors: 1 });
  put(300, 1420, { id: "police-west", type: "policeStation", name: "West Division Station", department: "Northwood PD",
    vehicles: { patrol: 2 }, footprint: { w: 34, d: 26 }, floors: 1 });


  // Shopping. One enclosed mall with its own parking, and the strip that feeds it.
  put(950, 1400, { id: "galleria", type: "business", kind: "mall", name: "Northwood Galleria",
    footprint: { w: 210, d: 130 }, floors: 2 });
  put(1150, 1550, { id: "market-hall", type: "business", kind: "market", name: "North Market Public Market",
    footprint: { w: 90, d: 50 }, floors: 1 });

  // The whole school ladder, not one building called "school".
  put(480, 1310, { id: "school-elementary-west", type: "school", kind: "elementary", name: "Larch Street Elementary", footprint: { w: 64, d: 42 }, floors: 2 });
  put(1960, 1020, { id: "school-middle-east", type: "school", kind: "middle", name: "Hillside Middle School", footprint: { w: 70, d: 44 }, floors: 2 });
  put(1340, 420, { id: "school-high", type: "school", kind: "high", name: "Northwood High School", footprint: { w: 96, d: 56 }, floors: 3 });
  put(540, 900, { id: "school-elementary-tokyo", type: "school", kind: "elementary", name: "Alameda Primary School", footprint: { w: 52, d: 36 }, floors: 3 });
  put(820, 1620, { id: "college-community", type: "school", kind: "communityCollege", name: "Northwood Community College",
    footprint: { w: 120, d: 80 }, floors: 3 });
  put(1050, 1250, { id: "school-trade", type: "school", kind: "tradeSchool", name: "Northwood Trades Institute",
    footprint: { w: 80, d: 50 }, floors: 2 });
  put(1950, 1450, { id: "university-main", type: "school", kind: "university", name: "Northwood State University, Hale Hall",
    footprint: { w: 110, d: 70 }, floors: 4 });
  put(1780, 1600, { id: "university-science", type: "school", kind: "university", name: "Northwood State University, Science Building",
    footprint: { w: 90, d: 60 }, floors: 4 });
  put(2100, 1600, { id: "university-library", type: "school", kind: "university", name: "Northwood State University, Library",
    footprint: { w: 70, d: 50 }, floors: 3 });
  put(1800, 1280, { id: "university-dorm", type: "apartment", kind: "dormitory", name: "Northwood State University, Pine Hall",
    footprint: { w: 60, d: 34 }, floors: 5 });

  // Where people go when they have nowhere. Both are real fixtures of a call
  // list, and the encampment is ground, not a building.
  put(560, 330, { id: "shelter-portside", type: "shelter", kind: "shelter", name: "Portside Emergency Shelter",
    footprint: { w: 48, d: 30 }, floors: 2 });
  put(880, 250, { id: "shelter-harbor", type: "shelter", kind: "shelter", name: "Harbor Row Family Shelter",
    footprint: { w: 40, d: 26 }, floors: 2 });
  put(300, 560, { id: "encampment-dock", type: "park", kind: "encampment", name: "Dock Street encampment",
    footprint: { w: 70, d: 50 }, park: "encampment" });
  put(1180, 300, { id: "sro-harbor", type: "apartment", kind: "single room occupancy", name: "The Harbor Rooms",
    footprint: { w: 34, d: 24 }, floors: 4 });

  // Parks. The big one fills the block the streets were kept out of.
  put(1450, 1450, { id: "park-commons", type: "park", name: "Northwood Commons", footprint: { w: 440, d: 440 }, park: "green" });
  put(420, 1540, { id: "park-larch", type: "park", name: "Larch Street Park", footprint: { w: 96, d: 86 }, park: "green" });
  put(1900, 480, { id: "park-slauson", type: "park", name: "Slauson Playfield", footprint: { w: 120, d: 96 }, park: "field" });
  put(330, 1080, { id: "park-tokyo", type: "park", name: "Alameda Pocket Park", footprint: { w: 56, d: 48 }, park: "green" });
  return out;
}


// Neighborhoods. A city is not one place: the same street type is lined with
// different businesses, kept to a different standard, and felt as safer or less
// safe block by block, and the game has to be able to tell them apart. Every
// value is a [G] gameplay choice, not a statistic about anywhere real, and the
// names are invented.
//
//   affluence 0..1  what the frontages can carry (a boutique or a pawn shop)
//   upkeep    0..1  how the buildings are kept (drives their condition and paint)
//   safety    0..1  how safe it feels to stand there at night
//
// Read by: the use mix and the housing kinds below, and the building palette in
// buildWorld (condition). Rectangles are [x0, y0, x1, y1] and the first one a
// point falls in wins, so they are listed smallest first.
export const NEIGHBORHOODS = [
  { id: "civicCenter", name: "Civic Center", rect: [950, 900, 1500, 1200], affluence: 0.8, upkeep: 0.9, safety: 0.8 },
  { id: "downtownCore", name: "Downtown Core", rect: [700, 700, 1700, 1200], affluence: 0.75, upkeep: 0.7, safety: 0.6 },
  { id: "littleTokyo", name: "Little Tokyo", rect: [200, 700, 700, 1200], affluence: 0.55, upkeep: 0.75, safety: 0.75 },
  { id: "westpark", name: "Westpark", rect: [200, 1200, 460, 1700], affluence: 0.85, upkeep: 0.9, safety: 0.9 },
  { id: "larchHill", name: "Larch Hill", rect: [460, 1200, 700, 1700], affluence: 0.5, upkeep: 0.6, safety: 0.65 },
  { id: "hillsideEast", name: "Hillside", rect: [1700, 600, 2200, 1200], affluence: 0.7, upkeep: 0.8, safety: 0.85 },
  { id: "theFlats", name: "The Flats", rect: [1700, 200, 2200, 600], affluence: 0.25, upkeep: 0.3, safety: 0.3 },
  { id: "harborRow", name: "Harbor Row", rect: [700, 200, 1200, 700], affluence: 0.2, upkeep: 0.25, safety: 0.25 },
  { id: "southStrip", name: "South Strip", rect: [1200, 200, 1700, 700], affluence: 0.45, upkeep: 0.5, safety: 0.5 },
  { id: "universityHill", name: "University Hill", rect: [1700, 1200, 2200, 1700], affluence: 0.65, upkeep: 0.8, safety: 0.75 },
  { id: "northMarket", name: "North Market", rect: [700, 1200, 1200, 1700], affluence: 0.45, upkeep: 0.55, safety: 0.55 },
  { id: "portside", name: "Portside", rect: [200, 200, 700, 700], affluence: 0.2, upkeep: 0.25, safety: 0.2 },
];

export function neighborhoodAt(x, y) {
  for (const n of NEIGHBORHOODS) {
    const [x0, y0, x1, y1] = n.rect;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return n;
  }
  return NEIGHBORHOODS[NEIGHBORHOODS.length - 1];
}

// What a frontage is used for. Weighted by how well-off the block is, so the
// same strip reads as boutiques and cafes at one end and check cashing and a
// pawn shop at the other. [low weight, high weight] per use.
const USES = {
  downtown: [["office", 2, 3], ["bank", 1, 2], ["cafe", 1, 2.5], ["chain restaurant", 1.5, 1.5],
    ["boutique", 0.3, 2], ["hotel", 0.5, 1.5], ["nightclub", 1, 0.8], ["convenience store", 2, 1],
    ["gym", 0.5, 1.2], ["pharmacy", 1, 1], ["pawn shop", 2, 0.1], ["vacant storefront", 2.5, 0.2]],
  commercial: [["chain restaurant", 1.5, 2], ["family restaurant", 1.5, 1.5], ["mechanic shop", 2, 1],
    ["tire shop", 1.5, 0.6], ["grocery store", 1.2, 1.5], ["furniture store", 0.8, 1.2],
    ["car wash", 1.2, 0.8], ["motel", 1.8, 0.4], ["laundromat", 2, 0.4], ["pawn shop", 2.2, 0.1],
    ["liquor store", 2.2, 0.3], ["boutique", 0.2, 1.6], ["bank", 0.4, 1.2], ["vacant storefront", 2.5, 0.3]],
  residential: [["convenience store", 2, 1.2], ["barber shop", 1.5, 1], ["family restaurant", 1.2, 1.5],
    ["laundromat", 2, 0.4], ["day care", 1, 1.4], ["corner market", 1.8, 1.2], ["liquor store", 2, 0.2],
    ["cafe", 0.4, 1.6], ["boutique", 0.2, 1.4]],
  campus: [["cafe", 1.5, 2], ["copy shop", 1.2, 1], ["bookstore", 1, 1.5], ["noodle shop", 1.5, 1.5],
    ["chain restaurant", 1.2, 1.2], ["bar", 1.4, 1], ["convenience store", 1.6, 1.2]],
  industrial: [["warehouse", 2, 2], ["mechanic shop", 2, 1.2], ["auto body shop", 1.8, 1],
    ["scrap yard", 1.6, 0.4], ["freight depot", 1.2, 1.2], ["vacant warehouse", 2, 0.4],
    ["day labor hall", 1.5, 0.3], ["truck stop diner", 1.4, 0.8]],
  tokyo: [["noodle shop", 2, 2], ["bakery", 1, 1.5], ["grocer", 1.5, 1.5], ["family restaurant", 1.5, 1.5],
    ["boutique", 0.6, 1.8], ["pharmacy", 1, 1], ["karaoke bar", 1.2, 1], ["convenience store", 2, 1.5],
    ["barber shop", 1, 1]],
};

// What people live in, by how well-off the block is.
const HOUSING = {
  house: [["shack", 1.6, 0], ["bungalow", 2, 1], ["single family home", 1, 2.5], ["two-story home", 0.1, 2]],
  apartment: [["single room occupancy", 2, 0], ["fourplex", 1.8, 0.6], ["courtyard apartments", 1, 1.6],
    ["apartment block", 1, 1.6], ["luxury apartments", 0.05, 1.8]],
  condo: [["condo block", 1.4, 1.4], ["condo tower", 0.3, 1.6]],
  skyscraper: [["office tower", 1, 2]],
};

/** Pick from [name, lowWeight, highWeight] rows, leaning on how well-off it is. */
function pickWeighted(rows, affluence, r) {
  let total = 0;
  const w = rows.map(([, lo, hi]) => { const v = lo + (hi - lo) * affluence; total += v; return v; });
  let roll = r * total;
  for (let i = 0; i < rows.length; i++) { roll -= w[i]; if (roll <= 0) return rows[i][0]; }
  return rows[rows.length - 1][0];
}

/**
 * Give every lot the neighborhood it stands in, what it is used for, and what
 * condition it is in. The condition is what the 3D world paints it by, and the
 * use is what the game names it by, so neither is decoration.
 */
function assignUses(map, seed) {
  let rs = (seed * 2654435761) >>> 0;
  const rnd = () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (const b of map.buildings) {
    if (!b.pos) continue;
    const n = neighborhoodAt(b.pos.x, b.pos.y);
    b.neighborhood = n.id;
    b.affluence = n.affluence; b.safety = n.safety;
    // Kept, worn or falling apart: upkeep decides, with the roll that makes one
    // block of a worn neighborhood better than its neighbor.
    const roll = rnd() * 0.6 + n.upkeep * 0.7;
    b.condition = roll > 0.85 ? "kept" : roll > 0.5 ? "worn" : "derelict";
    if (!b.zone) continue;                       // a landmark names itself
    if (b.type === "business") b.use = pickWeighted(USES[b.zone] ?? USES.commercial, n.affluence, rnd());
    else if (HOUSING[b.type]) b.use = pickWeighted(HOUSING[b.type], n.affluence, rnd());
    if (b.use) b.name = b.name ? `${b.name} (${b.use})` : b.use;
  }
  return map;
}

/** Which district a point falls in, for the lot packer. */
export function zoneAt(x, y) {
  // Inside a district first; only then the slop that catches a frontage sitting
  // just outside its own boulevard.
  for (const pad of [0, 30]) {
    for (const d of DISTRICTS) {
      const [x0, y0, x1, y1] = d.rect;
      if (x >= x0 - pad && x <= x1 + pad && y >= y0 - pad && y <= y1 + pad) return d.zone;
    }
  }
  return "commercial";
}

/** The whole city: streets, landmarks, then every frontage packed with lots. */
export function buildCityMap({ seed = 7, lots = true } = {}) {
  const lines = streets();
  const { nodes, edges } = graph(lines);
  const buildings = landmarks(nodes, lines);
  const base = {
    id: "city3d", name: "Northwood", version: 1, units: "meters",
    bounds: { ...CITY_BOUNDS },
    nodes, edges, buildings,
    station: buildings.find((b) => b.id === "ems-1").node,
    districts: DISTRICTS,
    // The 100 km^2 city around this core: districts and geography (./region.js).
    region: buildRegion(),
  };
  if (!lots) return addSignals(addSites(addSkeleton(base, { extra: localLines() })));
  return addSignals(withSkeleton(assignUses(fillLots(base, { seed, zoneOf: zoneAt }), seed)));
}

/**
 * The region's road and rail skeleton (./skeleton.js), added after the core is complete so
 * the core keeps its ids. A filler lot that a skeleton road would run through (on the edge
 * strip where a boulevard leaves the core) is taken out; landmarks are never touched.
 */
function withSkeleton(map) {
  const core = new Set(map.edges.map((e) => e.id));
  addSkeleton(map, { extra: localLines() });
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  // Only skeleton roads that reach into the core's edge strip can touch a core lot.
  const near = (n) => n.x < CITY_BOUNDS.width + 50 && n.y < CITY_BOUNDS.height + 50;
  const fresh = map.edges.filter((e) => !core.has(e.id) && e.from < e.to && (near(byId.get(e.from)) || near(byId.get(e.to))));
  map.buildings = map.buildings.filter((b) => {
    if (!b.id.startsWith("lot-") || !b.pos || !b.footprint) return true;
    const c = rectCorners(b.pos, b.footprint.w, b.footprint.d, b.footprint.rot ?? 0);
    return !fresh.some((e) => { const p = byId.get(e.from), q = byId.get(e.to); return rectHitsSegment(c, [p.x, p.y], [q.x, q.y], e.widthM / 2 + 2.5); });
  });
  // Emergency and medical sites beyond the core (./sites.js), then every district filled from kits (./fillRegion.js).
  return fillRegion(addSites(map));
}

export default buildCityMap;
