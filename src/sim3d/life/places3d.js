// places3d.js: where every Zero-To-Hero place stands in the 3D city. The 2D town
// (campaign/life.js LOCATIONS, 125 places with every content pack merged) had pins
// on an 800 by 600 drawing; the 3D game has one city (world/maps/cityMap.js). This
// file gives each 2D place a real building on that map, so the campaign's own
// rules (blockedReason, doActivity, applyJob, the story events) run unchanged once
// the player walks in.
//
// Plain data and arithmetic, no Babylon: src/scripts/verifyLife3d.mjs checks it in
// Node. The world is never edited here; placeMap() only labels the map before
// buildWorld() draws it (a sign name, and the residence plan for the player's home).
//
// How a place finds its building:
//   b: a named landmark on the map (the hospital, the university buildings).
//   types/kinds: the kind of building it should be, nearest the place's area.
//   away: a trip out of the city (the beach, the mountains, the oil rig). It has no
//     building; the player gets there by fast travel and comes back home.
//   with: shares another place's building (the hospital's ED tech room).
//   ground: open land the region already draws (the beach, the woodland): a spot and
//     a radius instead of a building, added by this file.
//
// Names (owner, 2026-12-21: the call is ours; a 2D place the 3D map lacks is added
// to it). A landmark's sign keeps its 3D name and the HUD shows that name, since the
// sign is what the player reads (2D "Northwood Commons" is the mall, but the 3D
// Commons is the big park, so the mall is the Galleria). A kit lot has no name of
// its own, so it takes the 2D name on its sign. Story text is not rewritten here.
// Every pick is the nearest free building of the right kind to the area's anchor,
// so the same map always gives the same city.

import { HOMES } from "./homePlans.js";

// Where each 2D district sits in the 3D core (meters, +x east, +y north). The 2D
// town put campus, downtown, riverside, eastside and industrial in that order
// across a few kilometers; the 3D core has University Hill, Downtown, the
// Commons, East Tracts and Portside in the same arrangement. [G]
export const AREAS = {
  campus: { x: 1950, y: 1450 },     // University Hill
  downtown: { x: 1200, y: 950 },    // Downtown
  tokyo: { x: 450, y: 950 },        // Little Tokyo: small eateries and shops
  market: { x: 950, y: 1450 },      // North Market
  riverside: { x: 1450, y: 1230 },  // the south edge of the Commons
  eastside: { x: 1950, y: 700 },    // East Tracts
  strip: { x: 1200, y: 450 },       // South Strip: lots, dealers, garages
  industrial: { x: 450, y: 420 },   // Portside
};

const SHOP = { types: ["business"], kinds: ["storefront block", "corner store", "shop", "strip retail"] };
const EAT = { types: ["business"], kinds: ["storefront block", "shop", "corner store"] };
const OFFICE = { types: ["business", "skyscraper"], kinds: ["office block", "storefront block", "tower"] };
const FLAT = { types: ["apartment"], kinds: ["walkup", "courtyard apartments", "small block", "midrise over shops"] };
const HALL = { types: ["school", "business"], kinds: ["academic hall", "campus annex"] };
const BIG = { types: ["business"], kinds: ["big box", "warehouse"] };
const YARD = { types: ["business"], kinds: ["warehouse", "yard shed"] };

/** The rule for every place id. A place missing here is reported by the check. */
export const RULES = {
  // Home and the block it is in. The house is picked by pickHome().
  home: { home: true },
  block: { with: "home" },

  // The base town.
  station: { ...HALL, area: "campus" },                 // PATROL Station: campus first response
  library: { b: "university-library" },
  gym: { ...HALL, area: "campus" },                      // Rec Center
  diner: { ...EAT, area: "downtown" },
  park: { b: "park-commons" },                           // Riverside Park: the river loop
  arena: { ...BIG, area: "riverside" },
  dispatch: { b: "dispatch-center", region: true },
  hospital: { b: "city-trauma" },
  crosswind: { ...YARD, area: "industrial" },
  ems4: { b: "ems-2" },
  lecture: { b: "university-main" },
  college: { b: "college-community" },
  rescue: { types: ["business"], kinds: ["strip retail", "corner store", "warehouse"], area: "eastside" },
  thrift: { ...SHOP, area: "downtown" },
  mall: { b: "galleria" },
  courthouse: { ...OFFICE, area: "downtown" },
  coffee: { ...EAT, area: "downtown" },
  grocery: { b: "market-hall" },
  bar: { ...EAT, area: "downtown" },
  dealership: { types: ["business"], kinds: ["strip retail", "big box"], area: "strip" },
  bikeshop: { ...SHOP, area: "downtown" },

  // altcareers: the city ones get a building, the remote ones are trips.
  oilRig: { away: true },          // offshore: the 3D city has no sea platform
  stadium: { ...BIG, area: "riverside" },
  skiArea: { away: true },         // no snow mountain in the region
  fireCache: { ...YARD, area: "industrial" },
  constructionSite: { ...YARD, area: "strip" },
  cruiseTerminal: { ...YARD, area: "industrial" },
  jail: { b: "police-west" },
  schoolClinic: { b: "school-elementary-west" },
  tacticalBase: { b: "police-east" },
  flightBase: { b: "air-base", region: true },
  emsHq: { b: "ems-hq", region: true },

  // civic
  dmv: { ...OFFICE, area: "downtown" },
  court: { with: "courthouse" },
  pollingPlace: { types: ["school"], kinds: ["elementary", "middle"], area: "downtown" },
  notary: { ...SHOP, area: "downtown" },
  immigrationClinic: { ...OFFICE, area: "downtown" },

  // dating
  redLight: { types: ["business"], kinds: ["storefront block", "corner store", "warehouse"], area: "industrial" },
  neonClub: { ...EAT, area: "downtown" },
  stiClinic: { ...OFFICE, area: "downtown" },

  // fertility
  familyClinic: { ...OFFICE, area: "downtown" },
  fertilityCenter: { ...OFFICE, area: "downtown" },
  adoptionAgency: { ...SHOP, area: "eastside" },

  // finance, addiction, business
  bank: { ...OFFICE, area: "downtown" },
  rehab: { b: "rehab-institute", region: true },
  casino: { ...BIG, area: "strip" },
  businessOffice: { ...OFFICE, area: "downtown" },

  // campus
  lectureHallA: { with: "lecture" },
  lectureHallB: { ...HALL, area: "campus" },
  scienceBuilding: { b: "university-science" },
  studentUnion: { ...HALL, area: "campus" },
  adminBuilding: { ...HALL, area: "campus" },
  healthCenter: { ...HALL, area: "campus" },
  counselingCenter: { ...HALL, area: "campus" },
  financialAidOffice: { with: "adminBuilding" },
  dormNorth: { b: "university-dorm" },
  dormSouth: { types: ["apartment"], kinds: ["dormitory"], area: "campus" },
  greekRow: { types: ["house"], area: "campus" },
  offCampusApartments: { ...FLAT, area: "downtown" },
  campusBar: { ...EAT, area: "campus" },
  tailgateLot: { ...BIG, area: "riverside" },
  fraternityHouse: { types: ["house"], area: "campus" },
  sororityHouse: { types: ["house"], area: "campus" },
  campusRec: { with: "gym" },

  // clinical
  edTechRoom: { with: "hospital" },
  cnaClassroom: { b: "school-trade" },
  scribeDesk: { with: "hospital" },
  skiPatrolHut: { away: true },
  // The region's woodland (region.js GEOGRAPHY.woodland and Ridge Trail). [G] spots
  rangerStation: { ground: { x: 3600, y: 7600, r: 40 } },
  campMedicCabin: { ground: { x: 5500, y: 9700, r: 60 } },
  fireExplorerRoom: { b: "fire-1" },
  volunteerFireBay: { b: "fire-2" },
  careerCenter: { ...OFFICE, area: "downtown" },

  // education, friends
  studyHall: { ...HALL, area: "campus" },
  hangout: { ...FLAT, area: "downtown" },
  partyHall: { types: ["business"], kinds: ["storefront block", "strip retail", "corner store"], area: "eastside" },
  giftShop: { ...SHOP, area: "riverside" },

  // health
  healthPrimary: { ...HALL, area: "campus" },
  healthUrgent: { b: "south-urgent" },
  healthED: { with: "hospital" },
  healthSpecialist: { ...OFFICE, area: "eastside" },
  healthPharmacy: { ...SHOP, area: "downtown" },
  healthTherapy: { ...SHOP, area: "eastside" },
  healthDental: { ...HALL, area: "campus" },
  healthVision: { ...SHOP, area: "eastside" },

  // home pack: trips, and the places you can move to
  // Northwood Beach runs north from the core along x 0 to 400 (region.js). [G] spot
  beachTown: { ground: { x: 200, y: 2300, r: 80 } },
  mountainCabin: { ground: { x: 4700, y: 8800, r: 40 } },   // Northwood Hills
  bigCity: { away: true },          // another city
  hometown: { away: true },         // another town
  shelter: { ...YARD, area: "strip" },
  dorm: { with: "dormNorth" },
  rentedRoom: { types: ["house"], area: "downtown" },
  studio: { ...FLAT, area: "downtown" },
  oneBedroom: { ...FLAT, area: "market" },
  vetClinic: { ...SHOP, area: "downtown" },
  petStore: { ...SHOP, area: "downtown" },
  laundromat: { ...SHOP, area: "downtown" },
  hardwareStore: { ...SHOP, area: "strip" },
  insuranceOffice: { ...OFFICE, area: "downtown" },

  // legacy
  familyCourt: { with: "courthouse" },
  elderCare: { b: "oak-grove-al", region: true },
  communityCenter: { ...HALL, area: "campus" },
  familyPark: { b: "park-larch" },

  // lifestyle
  noodleHouse: { ...EAT, area: "tokyo" },
  taqueria: { ...EAT, area: "tokyo" },
  mapleDeli: { ...EAT, area: "downtown" },
  saffronCorner: { ...EAT, area: "tokyo" },
  luckyTacoTruck: { ...YARD, area: "industrial" },
  cinema: { ...BIG, area: "market" },

  // misconduct, neighbors, property
  adminOffice: { with: "adminBuilding" },
  realty: { ...OFFICE, area: "downtown" },

  // venues
  fastFood: { ...EAT, area: "market" },
  venueDiner: { ...EAT, area: "market" },
  family: { ...EAT, area: "market" },
  bistro: { ...EAT, area: "downtown" },
  fineDining: { ...EAT, area: "downtown" },
  venueCafe: { ...EAT, area: "campus" },

  // world
  bakery: { ...EAT, area: "downtown" },
  market: { with: "grocery" },
  garage: { ...YARD, area: "strip" },
  clinic: { ...OFFICE, area: "riverside" },
  townhall: { b: "city-hall" },
  cafe: { ...EAT, area: "downtown" },
};

// The player's home: a house in the core near University Hill, big enough for the
// residence plan (the call address uses the same test), never the call address.
const HOME_MIN_SIDE_M = 8; // [G] the residence plan's bathroom and bedroom need it (gameMap.js)

const posOf = (b, nodes) => b.pos ?? nodes.get(b.node);
const d2 = (p, a) => (p.x - a.x) ** 2 + (p.y - a.y) ** 2;

export function pickHome(map, taken = new Set()) {
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const fits = map.buildings.filter((b) => b.type === "house" && !b.region && b.footprint && !taken.has(b.id)
    && b.id !== map.callAddress && Math.min(b.footprint.w, b.footprint.d) >= HOME_MIN_SIDE_M);
  const a = AREAS.campus;
  return fits.reduce((best, b) => (!best || d2(posOf(b, nodes), a) < d2(posOf(best, nodes), a) ? b : best), null);
}

/**
 * Assign every place a building. `locations` is campaign/life.js LOCATIONS (the
 * merged table). Returns Map(placeId -> {id, name, building | null, away, area}).
 * Throws on a place with no rule, so a new content pack cannot slip in unplaced.
 */
export function assignPlaces(map, locations) {
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const byId = new Map(map.buildings.map((b) => [b.id, b]));
  const taken = new Set([map.callAddress, ...Object.values(map.sites ?? {})].filter(Boolean)); // sites: world/places/
  const out = new Map();
  const tools = spotTools(map);
  const missing = Object.keys(locations).filter((id) => !RULES[id]);
  if (missing.length) throw new Error(`No 3D place rule for: ${missing.join(", ")}`);

  // A landmark shows its own 3D name; every other place its 2D name.
  const put = (id, building, extra = {}) => {
    if (building) taken.add(building.id);
    const display = RULES[id]?.b ? (byId.get(RULES[id].b).name ?? locations[id].name) : locations[id].name;
    out.set(id, { id, name: locations[id].name, display, building: building?.id ?? null, ...extra });
  };
  // Pass 1: home and the named landmarks, so a kind search never takes them first.
  const home = pickHome(map, taken);
  put("home", home, { home: true });
  for (const [id, r] of Object.entries(RULES)) {
    if (!locations[id] || !r.b) continue;
    const b = byId.get(r.b);
    if (!b) throw new Error(`Landmark ${r.b} for ${id} is not on the map`);
    put(id, b, { region: !!r.region });
  }
  // Pass 2: kinds, nearest free building to the area, in RULES order (stable).
  for (const [id, r] of Object.entries(RULES)) {
    if (!locations[id] || out.has(id) || r.with || r.away || r.ground || r.home) continue;
    const a = AREAS[r.area];
    const ok = (b) => !b.region && !taken.has(b.id) && b.footprint && b.type !== "park"
      && r.types.includes(b.type) && (!r.kinds || r.kinds.includes(b.kind));
    // Nearest first; a building whose street spot is inside a neighbor is passed over,
    // since the player could not stand there.
    const ranked = map.buildings.filter(ok).sort((p, q) => d2(posOf(p, nodes), a) - d2(posOf(q, nodes), a) || (p.id < q.id ? -1 : 1));
    const best = ranked.find((b) => tools.clear(b)) ?? null;
    if (!best) throw new Error(`No free ${r.types.join("/")} building for ${id} near ${r.area}`);
    put(id, best, { area: r.area });
  }
  // Pass 3: trips and shared buildings.
  for (const [id, r] of Object.entries(RULES)) {
    if (!locations[id] || out.has(id)) continue;
    if (r.away) put(id, null, { away: true });
    else if (r.ground) put(id, null, { ground: { ...r.ground } });
    else if (r.with) {
      const host = out.get(r.with);
      if (!host) throw new Error(`${id} shares ${r.with}, which is not placed`);
      // A room inside another place's building: its own 2D name, in that building.
      out.set(id, { id, name: locations[id].name, display: `${locations[id].name}, ${host.display}`, building: host.building, with: r.with, region: host.region });
    }
  }
  return out;
}

// Lots whose own plan is a corridor of rooms, with nobody to serve the player. A story place in one
// gets a ground floor it can be seen to work in: a shop with shelving, or a counter alone.
const FRONTAGE = ["office block", "storefront block", "tower", "strip retail"];
const GOODS = new Set(["grocery", "thrift", "bikeshop", "giftShop", "petStore", "hardwareStore", "healthPharmacy"]);
function planFor(b, ids) {
  if (ids.includes("station")) return "crewRoom";
  if (ids.includes("grocery")) return "market";
  if (!FRONTAGE.includes(b.kind)) return null;
  return ids.some((id) => GOODS.has(id)) ? "store" : "counter";
}

/**
 * Label the map before buildWorld draws it: the home gets the residence plan (the
 * apartment fit-out in ../life/ is built for it), and a business with a place in
 * it shows that place's name on its sign. Landmarks keep their own names. Returns
 * Map(buildingId -> [placeId, ...]).
 */
export function placeMap(map, places) {
  const byId = new Map(map.buildings.map((b) => [b.id, b]));
  const inside = new Map();
  for (const p of places.values()) {
    if (!p.building) continue;
    (inside.get(p.building) ?? inside.set(p.building, []).get(p.building)).push(p.id);
  }
  for (const [bid, ids] of inside) {
    const b = byId.get(bid);
    if (ids.includes("home")) { b.interior = "residence"; continue; }
    const plan = planFor(b, ids);
    if (plan) b.interior = plan;
    const first = places.get(ids[0]);
    // Landmarks and named buildings (a school, a station) keep their own names; only
    // the anonymous kit lots (fillLots.js, ids "lot-...") take the place's name.
    if (RULES[first.id]?.b || !bid.startsWith("lot-")) continue;
    if (b.type === "business" || b.type === "skyscraper") b.use = first.name;
    else if (b.type === "school") b.name = first.name;
  }
  return inside;
}

/**
 * Point "home" (and the block it is in) at the building for this kind of housing
 * (./homePlans.js). `house` is pickHome()'s, where the player lives with parents.
 */
export function moveHome(places, kind, house) {
  const at = HOMES[kind].place ? places.get(HOMES[kind].place).building : house;
  for (const id of ["home", "block"]) if (places.has(id)) places.set(id, { ...places.get(id), building: at });
  return at;
}

/** Give every building that can be home its plan, before buildWorld draws it. */
export function labelHomes(map, places, house) {
  const byId = new Map(map.buildings.map((b) => [b.id, b]));
  for (const { place, plan } of Object.values(HOMES)) {
    const b = byId.get(place ? places.get(place)?.building : house);
    if (b) b.interior = plan;
  }
}

/**
 * The building's frame, the same arithmetic as buildWorld (rotY = -footprint.rot,
 * local +x is the street door). Parks have no door; their footprint is the place.
 */
export function frameOf(b, nodes) {
  const p = posOf(b, nodes), fp = b.footprint ?? { w: 10, d: 10, rot: 0 };
  const rotY = -(fp.rot ?? 0), cos = Math.cos(rotY), sin = Math.sin(rotY);
  const toW = (lx, lz) => ({ x: p.x + lx * cos + lz * sin, y: p.y - lx * sin + lz * cos });
  const toL = (x, y) => { const wx = x - p.x, wz = y - p.y; return { x: wx * cos - wz * sin, z: wx * sin + wz * cos }; };
  return { pos: p, X: fp.w / 2, Z: fp.d / 2, rotY, toW, toL, park: b.type === "park" };
}

// Standing this close to a place's street spot counts as being at the place: a step
// back from the wall with room to turn round. [G]
export const DOOR_REACH_M = 3;
const OUT_M = 1.5;   // the spot stands this far out from the wall [G]

function nearestOnSegment(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return { x: a.x + dx * t, y: a.y + dy * t };
}

/**
 * Where the player arrives at a building: on the side facing its nearest street,
 * OUT_M off the wall. Not the interiors.js street door: that is always on local +x,
 * and for many kit lots +x is the next building's party wall (see the plan's
 * compatibility notes), so a door spot there would be inside a neighbor.
 */
function streetSpot(f, segs) {
  let best = null, bd = Infinity;
  for (const [a, b] of segs) {
    const q = nearestOnSegment(f.pos.x, f.pos.y, a, b), d = Math.hypot(q.x - f.pos.x, q.y - f.pos.y);
    if (d < bd) { bd = d; best = q; }
  }
  if (!best) return f.toW(f.X + OUT_M, 0);
  const l = f.toL(best.x, best.y), len = Math.hypot(l.x, l.z) || 1, ux = l.x / len, uz = l.z / len;
  // Leave the footprint along (ux, uz): the first wall the ray meets.
  const t = Math.min(ux ? f.X / Math.abs(ux) : Infinity, uz ? f.Z / Math.abs(uz) : Infinity) + OUT_M;
  return f.toW(ux * t, uz * t);
}

/**
 * spotOf(building) -> its street spot; clear(building) -> whether that spot stands
 * outside every other building (a packed lane can put it in a neighbor's wall).
 */
export function spotTools(map) {
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const C = 100, cells = new Map();
  for (const b of map.buildings) {
    if (!b.footprint || b.type === "park") continue;
    const p = posOf(b, nodes); if (!p) continue;
    const k = `${Math.floor(p.x / C)},${Math.floor(p.y / C)}`;
    (cells.get(k) ?? cells.set(k, []).get(k)).push(b);
  }
  const segsNear = (x, y, r = 250) => map.edges.map((e) => [nodes.get(e.from), nodes.get(e.to)])
    .filter(([a, b]) => a && b && Math.min(a.x, b.x) - r < x && Math.max(a.x, b.x) + r > x && Math.min(a.y, b.y) - r < y && Math.max(a.y, b.y) + r > y);
  const spotOf = (b) => { const f = frameOf(b, nodes); return streetSpot(f, segsNear(f.pos.x, f.pos.y)); };
  function clear(b) {
    const d = spotOf(b);
    for (let gx = Math.floor(d.x / C) - 1; gx <= Math.floor(d.x / C) + 1; gx++) for (let gy = Math.floor(d.y / C) - 1; gy <= Math.floor(d.y / C) + 1; gy++) {
      for (const o of cells.get(`${gx},${gy}`) ?? []) {
        if (o.id === b.id) continue;
        const f = frameOf(o, nodes), l = f.toL(d.x, d.y);
        if (Math.abs(l.x) < f.X && Math.abs(l.z) < f.Z) return false;
      }
    }
    return true;
  }
  return { spotOf, clear, nodes };
}

export function placeIndex(map, places) {
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const byId = new Map(map.buildings.map((b) => [b.id, b]));
  const CELL = 100, grid = new Map(), frames = new Map();
  const { spotOf } = spotTools(map);
  for (const p of places.values()) {
    if (!p.building || frames.has(p.building)) continue;
    const f = frameOf(byId.get(p.building), nodes);
    const door = spotOf(byId.get(p.building));
    frames.set(p.building, { ...f, door, ids: [] });
    const r = Math.hypot(f.X, f.Z) + DOOR_REACH_M + 2;
    for (let gx = Math.floor((f.pos.x - r) / CELL); gx <= Math.floor((f.pos.x + r) / CELL); gx++) {
      for (let gy = Math.floor((f.pos.y - r) / CELL); gy <= Math.floor((f.pos.y + r) / CELL); gy++) {
        const k = `${gx},${gy}`;
        (grid.get(k) ?? grid.set(k, []).get(k)).push(p.building);
      }
    }
  }
  for (const p of places.values()) if (p.building) frames.get(p.building).ids.push(p.id);
  const grounds = [...places.values()].filter((p) => p.ground);

  /** Place ids at world (x, y): inside the building or the park, or at its street door. */
  function at(x, y) {
    // Inside a building wins; otherwise the nearest street door in reach (storefronts
    // stand wall to wall, so two doors can be within reach of one spot).
    let best = null, bd = Infinity;
    for (const bid of grid.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []) {
      const f = frames.get(bid), l = f.toL(x, y);
      if (Math.abs(l.x) <= f.X && Math.abs(l.z) <= f.Z) return { building: bid, ids: f.ids, inside: true };
      const r = f.door ? Math.hypot(x - f.door.x, y - f.door.y) : Infinity;
      if (r <= DOOR_REACH_M && r < bd) { bd = r; best = { building: bid, ids: f.ids, inside: false }; }
    }
    if (best) return best;
    for (const p of grounds) if (Math.hypot(x - p.ground.x, y - p.ground.y) <= p.ground.r) return { building: null, ids: [p.id], inside: true };
    return null;
  }
  /** Where to stand to arrive at a place: its street spot (a park's too), or a ground spot. */
  function door(placeId) {
    const p = places.get(placeId);
    if (p?.ground) return { x: p.ground.x, y: p.ground.y };
    const f = p?.building && frames.get(p.building);
    return f ? f.door : null;
  }
  /** The place whose door is nearest world (x, y), skipping trips out of town. */
  function nearest(x, y) {
    let best = null, bd = Infinity;
    for (const p of places.values()) {
      const d = door(p.id);
      if (!d) continue;
      const r = Math.hypot(d.x - x, d.y - y);
      if (r < bd) { bd = r; best = p.id; }
    }
    return best;
  }
  return { at, frames, door, nearest };
}

/**
 * Put the 2D travel table on the 3D map: each place's coordinates (campaign
 * transport.js GEO, in km) become its 3D door, so the campaign's own roadKm,
 * bus, bike and car times measure the city the player walks. Trips out of town
 * keep their 2D coordinates. Returns a function that puts the 2D values back.
 */
export function applyCityGeo(geo, places, index) {
  const saved = new Map();
  for (const p of places.values()) {
    const d = index.door(p.id);
    if (!d || !geo[p.id]) continue;
    saved.set(p.id, geo[p.id]);
    geo[p.id] = { ...geo[p.id], x: d.x / 1000, y: d.y / 1000 };
  }
  return () => { for (const [id, v] of saved) geo[id] = v; };
}
