// buildWorld.js: turn a drawn map (src/data/maps.js schema, plus the 3D
// extensions: node `control`, edge `widthM`/`lanes`, building `pos`/`footprint`/
// `floors`) into a drivable Babylon scene: road surfaces, intersections, lane
// and stop markings, raised sidewalks with curbs, stop signs, traffic signals
// with a running phase plan, and buildings with colliders.
//
// Frame: map x (east) -> Babylon x, map y (north) -> Babylon z, ground y = 0.
// The map must already be drawn and approved (owner directive): this module
// only renders what the map says, it never invents roads.
import { inDoorway } from "./doorway.js";
import { leverHandles, glazedLeaf } from "./doorLeaves.js";
import { furnitureFor } from "./furniture.js";
import { WIN_W, SILL, HEAD, wallSpans, wallWindows, styleOf, roofPieces, facade, clipToNeighbors, SIDES, sideOf, OUT } from "./facades.js";
import { makeBatch } from "./detailMesh.js";
import { isWater } from "./maps/region.js";
import { buildRailTrack } from "../rail/railTrack.js";
import { VertexData, CreateBoxVertexData, Matrix, MeshBuilder, Mesh, Vector3, Color3, PhysicsAggregate, PhysicsShapeType, TransformNode, DynamicTexture, StandardMaterial } from "@babylonjs/core";
import { quietMaterial } from "../render/materialQuiet.js";
import { toonMaterial } from "../render/toon.js";
import { worldUVs, surfaceTints } from "../render/surfaces.js";
import { dressFoliage } from "../render/foliage.js";
import { treePieces } from "./trees.js";
import { walkWorld, planDoor, sidePoint } from "./doors.js";
import { edPieces } from "./edRoom.js";
import { interiorLayout, CEILING_H, WALL_T, FLOOR_H, FLOOR_TOP, SLAB_T, STAIR_STEPS, RISER, TREAD, STAIR_RUN, stairZ, stairHole, slabPieces, stairSurface, STATION_H } from "./interiors.js";
import { buildWalkUp } from "./walkUp.js";
import { PLACE_LAYOUTS, PLACE_FLOOR } from "./places/registry.js";
import { planStreet, planYard, hasYard, propPieces, propBounds, SOLID, CURB_Y } from "./streetscape.js";
import { KNOCKABLE, KNOCK_MPS, inPath } from "../../world/gravity.js";
import { planFill, FILL_REACH, FILL_VIEW } from "./streetFill.js";
import { PARK_W, parkingOn, CAR_SIZE, VEHICLE_SIZE, travelWidth, ROAD_Y } from "./streetRules.js";
import { stationRigs, stationKinds } from "./stationRigs.js";
import { slabRuns } from "./sidewalkCut.js";
import { STEP_GROUP } from "../player/onFoot.js";
import { SIDEWALK_WIDTH_M, CURB_HEIGHT_M } from "../../world/units.js";

// Curb-to-curb widths when an edge gives none: US lane 3.5 m (AASHTO 3.3-3.6),
// arterial 2+2 lanes, local 2 lanes plus parking edge. [A]
const DEFAULT_WIDTH = { highway: 22, freeway: 22, ramp: 7, arterial: 14, shoppingStreet: 8, lane: 5, local: 9, alley: 5 };
const DEFAULT_LANES = { highway: 6, freeway: 6, ramp: 1, arterial: 4, local: 2, shoppingStreet: 2, lane: 1, alley: 1 };
const SIDEWALK_W = SIDEWALK_WIDTH_M, CURB_H = CURB_HEIGHT_M;
// Flat layers on the ground. People and wheels stand on the ground collider at y = 0, so these are
// only millimeters proud of it or soles sink into them. Millimeters are less than the depth buffer
// can tell apart past a few tens of meters, so each layer's material also carries a depth offset in
// depth-buffer steps (LAYER_DEPTH), which keeps the order at any distance. Roads lie over land cover.
// Paint stands 12 mm proud of the road: at 2 mm it sank into the asphalt kilometers from the map's
// origin, where 32-bit vertex positions are coarser.
const LAND_Y = 0.003, PAD_Y = 0.007, MARK_H = 0.012;
const STOP_LINE_AT = 0.5; // m from the edge of the intersection pad to the stop line
const FIELD_CELL = 60; // m: fields are laid in squares no longer than this
const LAYER_DEPTH = {
  ground: 64, field: 32, fallow: 32, sand: 32, grass: 32, dirt: 32, plaza: 32,
  asphalt: 0, apron: 0, intersection: -2, xdeck: -3, yellow: -4, white: -4, xrail: -5,
};
// What lies under the roads also steps back with its slant to the eye, as seen edge on from far off.
const LAYER_SLOPE = { ground: 2, field: 1, fallow: 1, sand: 1, grass: 1, dirt: 1, plaza: 1 };
/** The ambulance bay canopy at a hospital: along the way the truck drives, across it, and the underside height. [A] a US emergency entrance canopy clears 3.5 m or more (the ambulance is about 2.9 m); no anchor for the plan size, which holds one truck with room to open the doors. */
const CANOPY = { along: 9, across: 6.5, h: 3.7 };

// Default building footprints for map buildings that give only node + offset. [A]
const BUILDING_DEFAULT = {
  house: { w: 12, d: 10, floors: 1 }, business: { w: 22, d: 16, floors: 1 },
  hospital: { w: 70, d: 45, floors: 4 }, emsStation: { w: 30, d: 22, floors: 2 }, fireStation: { w: 30, d: 22, floors: 2 },
  school: { w: 60, d: 40, floors: 2 }, police: { w: 26, d: 20, floors: 2 },
};

const hex = (h) => Color3.FromHexString(h).toLinearSpace();
const PALETTE = {
  ground: "#7E8C6A", water: "#3F6F8C", sand: "#D8C9A3", field: "#7F9450", fallow: "#9C8763", bank: "#7A6E58", channel: "#A7A49C", rail: "#5A5550", xdeck: "#2F3033", asphalt: "#3E4247", intersection: "#44484D", sidewalk: "#B9B6AE", curb: "#9C988F",
  yellow: "#E6C34A", white: "#F2F0E8", pole: "#5A5E63", stopRed: "#C0392B", signalBox: "#2E3236", glass: "#46606E",
  interior: "#EDE7DC", floorWood: "#9C7652", tile: "#C9CFD2",
};

/** Map point -> Babylon Vector3 at height y. */
export const toWorld = (p, y = 0) => new Vector3(p.x, y, p.y);

/** Signal phase plan: two phases by approach bearing. Typical urban timing [A]. */
export const SIGNAL_TIMING = { green: 26, yellow: 4, allRed: 2 };
const LAMPS = ["red", "yellow", "green"];
const LAMP_DARK = { red: "#4A1C1A", yellow: "#4D3D1C", green: "#1C4429" };
/** Enable the lit lens each phase is showing; none while the junction is out of view. */
function showSignal(signal) {
  for (const { group, byName } of signal.lit ?? []) {
    const aspect = signal.heads.find((h) => h.group === group)?.aspect ?? "red";
    for (const name of LAMPS) byName[name].setEnabled(signal.shown && name === aspect);
  }
}
export function signalState(t, phaseOffset = 0) {
  const { green, yellow, allRed } = SIGNAL_TIMING;
  const half = green + yellow + allRed, cycle = 2 * half;
  const u = (((t + phaseOffset) % cycle) + cycle) % cycle;
  const phase = u < half ? 0 : 1, v = u % half;
  const aspect = v < green ? "green" : v < green + yellow ? "yellow" : "red";
  // Aspect shown to approaches of `phase`; the other phase sees red.
  return { phase, aspect };
}
/** A turn of the event loop: input and painting get in. Not a timer, which a hidden tab slows to a second. */
const nextTurn = () => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); done(); };
  port2.postMessage(0);
});

/** Approach group of an edge arriving at a node: 0 for roughly north-south, 1 for east-west. */
export const approachGroup = (from, node) => (Math.abs(node.y - from.y) >= Math.abs(node.x - from.x) ? 0 : 1);

const MERGE_TILE = 120, COL_TILE = 60, COL_ON = 170, COL_OFF = 230, SIGN_ON = 130, SIGN_OFF = 170, SIGN_FAR = 220; // m
// The city is loaded in pieces: a CHUNK square's meshes are built when the player comes within
// the render distance of it and thrown away GEO_DROP past it, so memory and draw calls follow
// the view distance, not the size of the map. Two merge tiles to a chunk keep the merge intact.
// Chunks inside the collider ring are built at once (a wall must exist before it can be hit);
// the rest are built nearest first, a few per pass, so crossing a chunk edge does not stall.
const BRIDGE_LIFT = 0.2; // m: deck top above the ground, clear of the 0.15 m water surface
export const CHUNK = 2 * MERGE_TILE, GEO_MARGIN = 60, GEO_DROP = 180, GEO_PER_PASS = 1; // m, m, m, chunks
// Ground, paint, flat roofs and poles are a few triangles a tile, so they are merged a whole chunk
// at a time: a quarter of the draw calls, for next to nothing culled less finely.
const FLAT = /^(asphalt|sidewalk|curb|white|yellow|intersection|apron|roof_flat|roof_metal|pole)$/;
const tileKey = (key, x, z) => { const t = FLAT.test(key) ? CHUNK : MERGE_TILE; return `${key}|${Math.floor(x / t)},${Math.floor(z / t)}`; };
// The planning grid behind the per-building streams (fit-outs, signs): a query looks at nearby
// cells only, so a pass costs the same in a 100 km^2 city as in this one.
const CELL = 120; // m
const hashSeed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const seeded = (seed) => { let rs = seed >>> 0; return () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// What the sign over a door says; homes have none.
function signText(bld) {
  if (/house|apartment|condo/.test(bld.type)) return null;
  const s = bld.type === "business" || bld.type === "skyscraper" ? bld.use : (bld.name ?? "").replace(/ \(.*\)$/, "");
  return s ? s[0].toUpperCase() + s.slice(1) : null;
}

function distToSegment(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
}

export function buildWorld(scene, map, { lightDir, colliders = true, seed = 1, preload = 300, parked = false, defer = false } = {}) {
  const root = new TransformNode(`world_${map.id}`, scene);
  const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
  const mats = new Map();
  const M = (key, h) => {
    if (!mats.has(key)) {
      // A new material (or one dressed before the first frame) has no drawn submeshes yet, so its
      // property sets do not need to walk every mesh in the scene.
      quietMaterial(scene, () => {
        const m = toonMaterial(scene, `w_${key}`, hex(h), { ...(lightDir ? { lightDir } : {}), alpha: key === "pane" ? 0.25 : 1 });
        m.zOffsetUnits = LAYER_DEPTH[key] ?? 0;
        m.zOffset = LAYER_SLOPE[key] ?? 0;
        // Window glass seen from the street mirrors the sky more than it shows its own color.
        if (key === "glass") { m.metallic = 0.7; m.roughness = 0.04; }
        // Indoor floor finishes lie millimeters over the ground, one quad too big to interpolate depth
        // that finely: without a pull toward the eye the grass shows through them at a low angle.
        if (key.startsWith("floor_")) { m.zOffset = -2; m.zOffsetUnits = -16; }
        mats.set(key, m);
      });
    }
    return mats.get(key);
  };
  // Walls, roofs and facade pieces are colored per vertex: one material per surface (brick, stucco,
  // trim...) whatever the paint, so a street of differently painted houses is one draw call.
  // [A] roughness and metalness for the class of surface (glassy curtain wall, galvanized metal).
  const FAMILY = /^(bld_|roof_|fx_)/;
  const FAMILY_RESPONSE = { bld_curtain: [0.12, 0.6], bld_metal: [0.45, 0.45], roof_metal: [0.45, 0.45], fx_metal: [0.42, 0.55], fx_trim: [0.6, 0], fx_glass: [0.06, 0.75], bld_tile: [0.35, 0] };
  const VM = (key) => {
    if (!mats.has(key)) {
      quietMaterial(scene, () => {
        const m = toonMaterial(scene, `w_${key}`, null, { vertexColors: true });
        const r = FAMILY_RESPONSE[key];
        if (r) { m.roughness = r[0]; m.metallic = r[1]; }
        dressFoliage(scene, key, m);
        mats.set(key, m);
      });
    }
    return mats.get(key);
  };
  const KNOWN = { glass: PALETTE.glass, sidewalk: PALETTE.sidewalk };
  const matFor = (key) => (FAMILY.test(key) ? VM(key) : M(key, KNOWN[key]));
  // A textured surface blends its paint as the material would: 60% color over a light grey (surfaces.js).
  const tint = (key, rgb) => (surfaceTints(`w_${key}`) ? [rgb[0] * 0.6 + 0.4, rgb[1] * 0.6 + 0.4, rgb[2] * 0.6 + 0.4] : rgb);
  const colored = makeBatch((k, x, z) => `${k}|${Math.floor(x / MERGE_TILE)},${Math.floor(z / MERGE_TILE)}`, tint);
  /** A world-space box with a per-vertex color, into the colored lists. */
  const colorBox = (cx, cy, cz, w, h, d, rotY, key, hex) => colored.add([{ k: key, c: hex, b: [-w / 2, w / 2, cy - h / 2, cy + h / 2, -d / 2, d / 2] }], { x: cx, y: cz }, rotY);
  // material key and map tile -> meshes, merged at the end. Tiles let the camera cull what is behind it.
  const buckets = new Map();
  const add = (mesh, key, h) => {
    mesh.material = M(key, h); // no parent yet: reparenting thousands of boxes is quadratic
    const k = tileKey(key, mesh.position.x, mesh.position.z);
    (buckets.get(k) ?? buckets.set(k, []).get(k)).push(mesh);
    return mesh;
  };
  // Plain boxes (walls, window panes) go straight into one vertex list per material and tile: a mesh
  // object per box, merged afterwards, cost gigabytes of heap across a city's windows.
  const boxes = new Map(); // bucket -> { key, hex, positions, normals, indices }
  const unit = CreateBoxVertexData({ size: 1 });
  function batchBox(cx, cy, cz, w, h, d, rotY, key, hex) {
    const k = tileKey(key, cx, cz);
    let b = boxes.get(k);
    if (!b) boxes.set(k, b = { key, hex, positions: [], normals: [], indices: [] });
    const c = Math.cos(rotY), s = Math.sin(rotY), base = b.positions.length / 3;
    for (let i = 0; i < unit.positions.length; i += 3) {
      const x = unit.positions[i] * w, y = unit.positions[i + 1] * h, z = unit.positions[i + 2] * d;
      b.positions.push(cx + x * c + z * s, cy + y, cz - x * s + z * c);
      const nx = unit.normals[i], nz = unit.normals[i + 2];
      b.normals.push(nx * c + nz * s, unit.normals[i + 1], -nx * s + nz * c);
    }
    for (const i of unit.indices) b.indices.push(base + i);
  }
  /** A flat axis-aligned piece (road, paint, sidewalk piece) as vertex data in the shared batch. */
  const flat = (cx, cz, len, wid, y, h, rotY, key, hex) => batchBox(cx, y + h / 2, cz, wid, h, len, rotY, key, hex);
  const staticBox = (name, cx, cy, cz, w, h, d, rotY) => {
    if (!colliders) return null;
    const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    b.position.set(cx, cy, cz); b.rotation.y = rotY; b.isVisible = false; b.isPickable = false;
    b.checkCollisions = true; // for the on-foot camera's collider
    if (name === "sw_step") b.collisionGroup = STEP_GROUP; // walked onto by pavementAt, not bumped into
    const agg = new PhysicsAggregate(b, PhysicsShapeType.BOX, { mass: 0 }, scene);
    agg.shape.filterMembershipMask = 1;
    return { mesh: b, agg };
  };
  let rs = seed >>> 0;
  const rnd = () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // Building colliders are thousands of boxes across a city, so only the tiles round the
  // player exist. The spec is kept; the body is made and dropped as they move.
  const colTiles = new Map(); // "i,j" -> { specs, live }
  function deferBox(name, cx, cy, cz, ...rest) {
    if (!colliders || !registering) return; // a chunk's colliders are recorded on its first build only
    const i = Math.floor(cx / COL_TILE), j = Math.floor(cz / COL_TILE), k = `${i},${j}`;
    const t = colTiles.get(k) ?? colTiles.set(k, { i, j, specs: [], live: null }).get(k);
    t.specs.push([name, cx, cy, cz, ...rest]);
  }
  // Where the sidewalk is stood on, hashed for the walker's feet (pavementAt).
  const PAVE_CELL = 30, paving = new Map();
  function pave(x, z, w, d, rotY) {
    if (!colliders || !registering) return;
    const c = Math.cos(rotY), s = Math.sin(rotY), rect = { x, z, c, s, hw: w / 2, hd: d / 2 };
    const ex = (Math.abs(w * c) + Math.abs(d * s)) / 2, ez = (Math.abs(w * s) + Math.abs(d * c)) / 2;
    for (let i = Math.floor((x - ex) / PAVE_CELL); i <= Math.floor((x + ex) / PAVE_CELL); i++) {
      for (let j = Math.floor((z - ez) / PAVE_CELL); j <= Math.floor((z + ez) / PAVE_CELL); j++) {
        (paving.get(`${i},${j}`) ?? paving.set(`${i},${j}`, []).get(`${i},${j}`)).push(rect);
      }
    }
  }
  /** The sidewalk's height at (x, z), or null off it. */
  function pavementAt(x, z) {
    for (const r of paving.get(`${Math.floor(x / PAVE_CELL)},${Math.floor(z / PAVE_CELL)}`) ?? []) {
      const dx = x - r.x, dz = z - r.z;
      if (Math.abs(dx * r.c - dz * r.s) <= r.hw && Math.abs(dx * r.s + dz * r.c) <= r.hd) return CURB_H;
    }
    return null;
  }
  const liveCols = new Set();
  function* streamCollidersSteps(x, z) {
    for (const t of [...liveCols]) {
      if (Math.hypot((t.i + 0.5) * COL_TILE - x, (t.j + 0.5) * COL_TILE - z) <= COL_OFF) continue;
      for (const c of t.live) { c.agg.dispose(); c.mesh.dispose(); }
      t.live = null; liveCols.delete(t);
    }
    const n = Math.ceil(COL_ON / COL_TILE), ci = Math.floor(x / COL_TILE), cj = Math.floor(z / COL_TILE);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const t = colTiles.get(`${i},${j}`);
      if (!t || t.live || Math.hypot((i + 0.5) * COL_TILE - x, (j + 0.5) * COL_TILE - z) >= COL_ON) continue;
      t.live = []; liveCols.add(t);
      for (const a of t.specs) { t.live.push(staticBox(...a)); yield; }
    }
  }
  function streamColliders(x, z) {
    const it = streamCollidersSteps(x, z);
    while (!it.next().done);
  }

  // Chunks: the jobs that make each square's meshes, and what they made while it is loaded.
  const chunks = new Map(); // "i,j" -> { i, j, jobs: [[fn, late]], tiles, owned, onDrop, seen }
  const live = new Set();
  let registering = false, building = null;
  function later(x, z, job, late = false) {
    const i = Math.floor(x / CHUNK), j = Math.floor(z / CHUNK), k = `${i},${j}`;
    const c = chunks.get(k) ?? chunks.set(k, { i, j, jobs: [], tiles: null, owned: [], onDrop: [], seen: false }).get(k);
    c.jobs.push([job, late]);
  }
  // Buildings by planning cell, for the per-building streams.
  const grid = new Map();
  const cellKey = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  function* plansNear(x, z, r) {
    const n = Math.ceil(r / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) yield* grid.get(`${i},${j}`) ?? [];
  }

  // Ground.
  // The ground covers the whole region when the map has one (map.region, ./maps/region.js).
  const W = map.region?.bounds.width ?? map.bounds.width, H = map.region?.bounds.height ?? map.bounds.height;
  const ground = MeshBuilder.CreateGround("ground", { width: W + 400, height: H + 400 }, scene);
  ground.position.set(W / 2, 0, H / 2);
  ground.material = M("ground", PALETTE.ground); ground.parent = root; ground.checkCollisions = true;
  // What is drawn is cut into pieces about 100 m across: two triangles across the whole region lose so much
  // depth precision that the grass shows through floors millimeters above it. Walking still collides with the
  // two-triangle one, which is not drawn.
  const turf = MeshBuilder.CreateGround("turf", { width: W + 400, height: H + 400, subdivisions: Math.ceil((Math.max(W, H) + 400) / 100) }, scene);
  turf.position.copyFrom(ground.position); turf.material = ground.material; turf.parent = root; turf.isPickable = false;
  worldUVs(turf);
  ground.isVisible = false;
  if (colliders) new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0 }, scene).shape.filterMembershipMask = 1;

  // Undirected roads.
  const roads = [];
  const seen = new Set();
  for (const e of map.edges) {
    const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const a = nodeById.get(e.from), b = nodeById.get(e.to);
    if (!a || !b) continue;
    roads.push({ e, a, b, width: e.widthM ?? DEFAULT_WIDTH[e.type] ?? 8, lanes: e.lanes ?? DEFAULT_LANES[e.type] ?? 2 });
  }
  const touching = new Map();
  for (const r of roads) for (const n of [r.a, r.b]) (touching.get(n.id) ?? touching.set(n.id, []).get(n.id)).push(r);
  const nodeRadius = (n) => Math.max(0, ...(touching.get(n.id) ?? []).map((r) => r.width / 2));
  const isJunction = (n) => (touching.get(n.id)?.length ?? 0) >= 2;
  /** Two pieces of one street meeting end to end (a bridge and its approach): no crossing here. */
  const runsThrough = (n) => {
    const list = touching.get(n.id) ?? [];
    if (list.length !== 2 || n.control) return false;
    const [p, q] = list;
    if (p.width !== q.width || p.lanes !== q.lanes) return false;
    const [u, v] = list.map((r) => {
      const o = r.a === n ? r.b : r.a, L = Math.hypot(o.x - n.x, o.y - n.y);
      return { x: (o.x - n.x) / L, y: (o.y - n.y) / L };
    });
    return u.x * v.x + u.y * v.y < -0.996; // within 5 degrees of straight on
  };
  /** How far from a node the painted lines end: at the stop line, or not at all where the street runs on. */
  const markEnd = (n) => (!isJunction(n) || runsThrough(n) ? 0 : nodeRadius(n) + 1 + (n.control ? STOP_LINE_AT : 0));

  const flatBox = (name, cx, cz, len, wid, y, h, rotY) => {
    const m = MeshBuilder.CreateBox(name, { width: wid, height: h, depth: len }, scene);
    m.position.set(cx, y + h / 2, cz); m.rotation.y = rotY;
    return m;
  };

  // A road is drawn in pieces, each loaded with the chunk and the collider tile round its own middle:
  // a whole road hung on one midpoint vanished, sidewalk colliders and all, from the far end of a long one.
  const ROAD_PIECE = 120; // m: half of it is well inside COL_ON
  for (const r of roads) {
    const { a, b, width } = r;
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
    const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const rotY = Math.atan2(dx, dy); // Babylon: box depth axis (z) along the road
    const ra = isJunction(a) ? nodeRadius(a) + 1 : 0, rb = isJunction(b) ? nodeRadius(b) + 1 : 0;
    const s0 = ra, s1 = L - rb, len = s1 - s0;
    if (len > 1) r.geom = { ux, uy, nx, ny, L, s0, s1, rotY };
    const at = (s, off) => ({ x: a.x + ux * s + nx * off, y: a.y + uy * s + ny * off });
    const m0 = markEnd(a), m1 = L - markEnd(b); // where the paint starts and stops
    const pieces = Math.max(1, Math.ceil(L / ROAD_PIECE));
    for (let i = 0; i < pieces; i++) {
      const p0 = (i * L) / pieces, p1 = ((i + 1) * L) / pieces, mid = at((p0 + p1) / 2, 0);
      /** fn(middle, length) for the part of [from, to] along the road that falls in this piece. */
      const span = (from, to, fn) => {
        const lo = Math.max(from, p0), hi = Math.min(to, p1);
        if (hi - lo > 0.01) fn((lo + hi) / 2, hi - lo);
      };
      /** fn(s) for each 3 m dash whose middle falls in this piece: 9 m gaps. [MUTCD] */
      const dashes = (fn) => { for (let s = m0 + 2; s + 3 < m1; s += 12) if (s + 1.5 >= p0 && s + 1.5 < p1) fn(s + 1.5); };
      later(mid.x, mid.y, () => {
        // A bridge deck stands clear of the water (whose surface is 0.15 m up) and carries its own
        // collider, so wheels and feet ride on it; elsewhere the ground collider is the road.
        const lift = r.e.bridge ? BRIDGE_LIFT : 0;
        // Road surface, trimmed into the intersection pads so ends hide under them.
        flat(mid.x, mid.y, p1 - p0, width, 0, ROAD_Y + lift, rotY, "asphalt", PALETTE.asphalt);
        if (lift) deferBox("deck", mid.x, (ROAD_Y + lift) / 2, mid.y, width + 2 * SIDEWALK_W, ROAD_Y + lift, p1 - p0, rotY);
        if (len <= 1) return;
        const line = (name, from, to, off, y, key, hex) => span(from, to, (s, length) => {
          const p = at(s, off);
          flat(p.x, p.y, length, name === "pl" ? 0.1 : 0.12, y, MARK_H, rotY, key, hex);
        });
        const dash = (name, off, key, hex) => dashes((s) => {
          const p = at(s, off);
          flat(p.x, p.y, 3, 0.12, ROAD_Y + lift, MARK_H, rotY, key, hex);
        });
        // Center line: double yellow on multi-lane two-way roads, dashed yellow on two-lane locals. [MUTCD]
        if (r.lanes >= 4) {
          for (const off of [-0.11, 0.11]) line("cl", m0, m1, off, ROAD_Y + lift, "yellow", PALETTE.yellow);
          // Lane lines between same-direction lanes, dashed.
          const laneW = travelWidth(r.e.type, width, r.lanes, r.e.bridge) / r.lanes;
          for (const side of [-1, 1]) for (let k = 1; k < r.lanes / 2; k++) dash("ll", side * k * laneW, "white", PALETTE.white);
        } else if (r.lanes === 2 && width >= 8) dash("cl", 0, "yellow", PALETTE.yellow);
        // The edge of the parking lane.
        if (parkingOn(r.e.type, width, r.lanes, r.e.bridge)) for (const side of [-1, 1]) line("pl", m0, m1, side * (width / 2 - PARK_W), ROAD_Y, "white", PALETTE.white);
        // Sidewalks with curbs, both sides, cut back at each end for the crossing.
        for (const side of [-1, 1]) {
          const c0 = s0 + (ra ? SIDEWALK_W : 0), c1 = s1 - (rb ? SIDEWALK_W : 0);
          if (c1 - c0 < 1) continue;
          span(c0, c1, (s, length) => {
            // The slab and its collider stop at the wall of a building that stands on the sidewalk.
            for (const run of slabRuns(s - length / 2, s + length / 2, sidewalkCuts(r, side, s - length / 2, s + length / 2), SIDEWALK_W)) {
              if (run.width < 0.05) continue;
              const q = at((run.from + run.to) / 2, side * (width / 2 + run.width / 2)), long = run.to - run.from;
              batchBox(q.x, (CURB_H + lift) / 2, q.y, run.width, CURB_H + lift, long, rotY, "sidewalk", PALETTE.sidewalk);
              // The collider also covers the curb, 0.08 m out into the road.
              const c = at((run.from + run.to) / 2, side * (width / 2 + run.width / 2 - (run.width < SIDEWALK_W ? 0.04 : 0)));
              const cw = run.width + (run.width < SIDEWALK_W ? 0.08 : 0.16);
              // A bridge's sidewalk stands high over the water, so there the collider holds the walker.
              deferBox(lift ? "sw_col" : "sw_step", c.x, (CURB_H + lift) / 2, c.y, cw, CURB_H + lift, long, rotY);
              if (!lift) pave(c.x, c.y, cw, long, rotY);
            }
            const pc = at(s, side * (width / 2 + 0.08));
            flat(pc.x, pc.y, length, 0.16, 0, CURB_H + 0.01 + lift, rotY, "curb", PALETTE.curb);
            if (lift) {
              // Bridge railing: a concrete barrier about 1.07 m high on the outer edge. [A: AASHTO 42 in]
              const pr = at(s, side * (width / 2 + SIDEWALK_W + 0.15));
              flat(pr.x, pr.y, length, 0.3, lift, 1.07 + CURB_H, rotY, "curb", PALETTE.curb);
              deferBox("rail_col", pr.x, lift + (1.07 + CURB_H) / 2, pr.y, 0.3, 1.07 + CURB_H, length, rotY);
            }
          });
        }
      });
    }
  }

  /** The buildings standing on one side's sidewalk between from and to, for slabRuns. */
  function sidewalkCuts(r, side, from, to) {
    const { a, width } = r, { ux, uy, nx, ny } = r.geom, curb = width / 2;
    const xs = [], zs = [];
    for (const s of [from, to]) for (const o of [curb, curb + SIDEWALK_W]) {
      xs.push(a.x + ux * s + nx * side * o); zs.push(a.y + uy * s + ny * side * o);
    }
    const cuts = [];
    for (const b of rectsIn(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs))) {
      const along = [], out = [];
      for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        const dx = b.x + i * b.hw * b.c - j * b.hd * b.s - a.x, dz = b.z + i * b.hw * b.s + j * b.hd * b.c - a.y;
        along.push(dx * ux + dz * uy); out.push((dx * nx + dz * ny) * side - curb);
      }
      // Only a building on this side of the road that reaches into the sidewalk.
      if (Math.max(...out) > 0 && Math.min(...out) < SIDEWALK_W) cuts.push({ s0: Math.min(...along), s1: Math.max(...along), depth: Math.min(...out) });
    }
    return cuts;
  }

  // Intersection pads, stop lines, stop signs and signals.
  const signals = [];
  const stops = [];
  // Lit lens materials, one per color, shared by every signal in the city.
  const lampMats = {};
  for (const [name, col] of [["red", "#E0362C"], ["yellow", "#F2B43A"], ["green", "#3FCB6A"]]) {
    const on = toonMaterial(scene, `sig_${name}_on`, hex(col), lightDir ? { lightDir } : {});
    on.setFloat("emissive", 1);
    lampMats[name] = { on };
  }
  /** A lens disc on a head's face: lamp i from the top, `out` m toward the driver facing it. */
  const lens = (name, f, i, ux, uy, rotY, out) => {
    const m = MeshBuilder.CreateCylinder(name, { diameter: 0.26, height: 0.02, tessellation: 12 }, scene);
    m.rotation.set(Math.PI / 2, rotY + Math.PI, 0);
    m.position.set(f.x - ux * out, f.y + 0.33 - i * 0.33, f.z - uy * out);
    return m;
  };
  for (const n of map.nodes) {
    const list = touching.get(n.id) ?? [];
    if (list.length < 2 || runsThrough(n)) continue;
    const rad = nodeRadius(n) + 1;
    later(n.x, n.y, () => {
      const pad = MeshBuilder.CreateCylinder(`int_${n.id}`, { diameter: 2 * rad, height: PAD_Y, tessellation: 24 }, scene);
      pad.position.set(n.x, PAD_Y / 2, n.y);
      add(pad, "intersection", PALETTE.intersection);
    });
    if (!n.control) continue;
    const heads = [], faces = [];
    for (const r of list) {
      const from = r.a === n ? r.b : r.a;
      const dx = n.x - from.x, dy = n.y - from.y, L = Math.hypot(dx, dy);
      const ux = dx / L, uy = dy / L, nx = uy, ny = -ux; // right-hand side of the approach
      const rotY = Math.atan2(dx, dy);
      const sStop = rad + STOP_LINE_AT; // stop line just before the pad
      const half = r.width / 2;
      // Stop line across the approach lanes (right half), 0.45 m wide. [MUTCD 3B.16: 12-24 in]
      const sl = { x: n.x - ux * sStop + nx * half / 2, y: n.y - uy * sStop + ny * half / 2 };
      const curbPt = { x: n.x - ux * (sStop + 0.5) + nx * (half + 0.8), y: n.y - uy * (sStop + 0.5) + ny * (half + 0.8) };
      later(n.x, n.y, () => flat(sl.x, sl.y, 0.45, half - 0.3, ROAD_Y, MARK_H, rotY, "white", PALETTE.white));
      if (n.control === "stop") {
        // Stop sign: 30 in (0.75 m) octagon, bottom about 2.1 m up on a post. [MUTCD 2B.05, 2A.18]
        later(n.x, n.y, () => {
          const post = MeshBuilder.CreateCylinder("post", { diameter: 0.07, height: 2.5 }, scene);
          post.position.set(curbPt.x, 1.25, curbPt.y);
          add(post, "pole", PALETTE.pole);
          const sign = MeshBuilder.CreateCylinder("stop", { diameter: 0.76, height: 0.03, tessellation: 8 }, scene);
          sign.rotation.set(Math.PI / 2, rotY + Math.PI, Math.PI / 8);
          sign.position.set(curbPt.x, 2.5, curbPt.y);
          add(sign, "stopRed", PALETTE.stopRed);
        });
        stops.push({ node: n.id, from: from.id, stopAt: { x: n.x - ux * sStop, y: n.y - uy * sStop } });
      } else if (n.control === "signal") {
        // Two faces per approach, both past the intersection so a driver stopped at the line can
        // see them: one over the lanes on a mast arm, one on the side of its pole. [MUTCD 4D.11,
        // 4D.14] Lamp centers ~0.3 m apart (12 in lenses).
        heads.push({ group: approachGroup(from, n), from: from.id, stopAt: { x: n.x - ux * sStop, y: n.y - uy * sStop } });
        // Where a wider street carries on across, the pole stands outside that one.
        let edge = half;
        for (const o of list) {
          if (o === r) continue;
          const to = o.a === n ? o.b : o.a, ex = to.x - n.x, ey = to.y - n.y;
          if ((ex * ux + ey * uy) / Math.hypot(ex, ey) > 0.9) edge = Math.max(edge, o.width / 2);
        }
        const far = (lat) => ({ x: n.x + ux * (rad + 0.5) + nx * lat, y: n.y + uy * (rad + 0.5) + ny * lat });
        const polePt = far(edge + 0.8), overPt = far(half / 2), sidePt = far(edge + 0.45);
        const face = [{ x: overPt.x, z: overPt.y, y: 5.4 }, { x: sidePt.x, z: sidePt.y, y: 3.6 }];
        faces.push({ group: heads[heads.length - 1].group, ux, uy, rotY, face });
        later(n.x, n.y, () => {
          const pole = MeshBuilder.CreateCylinder("spole", { diameter: 0.22, height: 6.2 }, scene);
          pole.position.set(polePt.x, 3.1, polePt.y);
          add(pole, "pole", PALETTE.pole);
          // The arm runs from the pole out over the middle of the approach's lanes.
          const reach = edge + 0.8 - half / 2, mid = far(half / 2 + reach / 2);
          const arm = MeshBuilder.CreateBox("sarm", { width: reach, height: 0.12, depth: 0.12 }, scene);
          arm.position.set(mid.x, 6.02, mid.y); arm.rotation.y = rotY;
          add(arm, "pole", PALETTE.pole);
          for (const f of face) {
            const box = MeshBuilder.CreateBox("shead", { width: 0.4, height: 1.05, depth: 0.3 }, scene);
            box.position.set(f.x, f.y, f.z); box.rotation.y = rotY + Math.PI;
            add(box, "signalBox", PALETTE.signalBox);
            for (const [i, name] of LAMPS.entries()) add(lens(`lens_${name}`, f, i, ux, uy, rotY, 0.16), `sigdark_${name}`, LAMP_DARK[name]);
          }
        });
      }
    }
    if (!heads.length) continue;
    const signal = { node: n.id, heads, offset: rnd() * 60, x: n.x, z: n.y, lit: null, shown: true };
    signals.push(signal);
    // The lit lenses are the only live parts: one mesh per color for each of the two phases, so
    // a junction changes by switching which are enabled and costs two draw calls.
    later(n.x, n.y, () => {
      const lit = [];
      for (const group of [0, 1]) {
        const mine = faces.filter((f) => f.group === group);
        if (!mine.length) continue;
        const byName = {};
        for (const [i, name] of LAMPS.entries()) {
          const parts = mine.flatMap((a) => a.face.map((f) => lens(`lamp_${name}`, f, i, a.ux, a.uy, a.rotY, 0.175)));
          const mesh = Mesh.MergeMeshes(parts, true, true);
          mesh.name = `sig_${n.id}_${group}_${name}`;
          mesh.material = lampMats[name].on; mesh.parent = root; mesh.isPickable = false;
          byName[name] = mesh;
          building.owned.push(mesh);
        }
        lit.push({ group, byName });
      }
      signal.lit = lit;
      showSignal(signal);
      building.onDrop.push(() => { signal.lit = null; });
    }, true);
  }

  // Buildings are hollow: a shell with its doorways cut, and a fit-out inside it
  // that comes and goes with the player. Local frame: x across the width, z across
  // the depth, the street door in the +x wall unless ./doors.js moved it (layout.streetDoor).
  // building id -> room anchors in world space, made the first time a building is asked for
  const interiorRooms = new (class extends Map {
    get(id) { let v = super.get(id); if (typeof v === "function") super.set(id, (v = v())); return v; }
    *entries() { for (const id of super.keys()) yield [id, this.get(id)]; }
    *values() { for (const id of super.keys()) yield this.get(id); }
    [Symbol.iterator]() { return this.entries(); }
    forEach(f, t) { for (const [k, v] of this.entries()) f.call(t, v, k, this); }
  })();
  // What a walk from a door has to go round, for ./doors.js; made on first use.
  let doorWalls = null;
  const doorWorld = () => (doorWalls ??= walkWorld(map));
  const plans = new Map();           // building id -> everything a fit-out needs
  const built = new Map();           // building id -> the meshes and colliders of one fit-out
  const pinned = new Set();          // ids the call needs kept, whatever the distance
  const kept = new Set();            // the same, but furnished from the plan (the player's station)

  /** Open ground, not a building: a surface, and what stands on that kind of park. */
  function buildPark(bld, pos, fp) {
    const rnd = seeded(hashSeed(bld.id)); // its own stream: a park looks the same whichever chunk loads first
    const turned = Math.abs(Math.sin(fp.rot ?? 0)) > 0.7;
    const w = turned ? fp.d : fp.w, d = turned ? fp.w : fp.d;
    const [mat, color] = bld.park === "plaza" ? ["plaza", PALETTE.sidewalk]
      : bld.park === "encampment" ? ["dirt", "#8A7D66"] : ["grass", "#6F8F55"];
    flat(pos.x, pos.y, d, w, 0, LAND_Y, 0, mat, color);
    const scatter = () => ({ x: pos.x + (rnd() - 0.5) * (w - 4), z: pos.y + (rnd() - 0.5) * (d - 4) });
    if (bld.park === "encampment") {
      for (let i = 0; i < 14; i++) {
        const p = scatter(), tent = MeshBuilder.CreateCylinder("tent", { diameter: 2.4, height: 2.6, tessellation: 3 }, scene);
        // Turn the triangle so one corner is the ridge and a whole side lies on the ground.
        tent.bakeTransformIntoVertices(Matrix.RotationY(Math.PI / 2));
        tent.rotation.set(Math.PI / 2, rnd() * Math.PI, 0); tent.position.set(p.x, 0.6, p.z);
        add(tent, `tent_${i % 3}`, ["#3F5F8A", "#5C6B45", "#7A4A3A"][i % 3]);
      }
      return;
    }
    if (bld.park === "field") return;
    // [G] about one tree to 400 m^2, thinner on a paved plaza.
    const n = Math.min(120, Math.round((w * d) / (bld.park === "plaza" ? 800 : 400)));
    for (let i = 0; i < n; i++) {
      const p = scatter(), spread = 1.5 + rnd();
      if (inBuilding(p.x, p.z, spread)) continue;
      plantTree(p.x, p.z, rnd);
    }
  }

  /** A shop set back from its street has parking in front: where it is, or null. */
  function apronPlan(rec) {
    // Out from the wall with the street door, across its whole length.
    const { pos, rotY, layout } = rec, sd = layout.streetDoor, cos = Math.cos(rotY), sin = Math.sin(rotY);
    const toW = (lx, lz) => ({ x: pos.x + lx * cos + lz * sin, y: pos.y - lx * sin + lz * cos });
    const w0 = sidePoint(sd.side, layout.X, layout.Z, 0, 0), w1 = sidePoint(sd.side, layout.X, layout.Z, 0, 1);
    const mid = toW(w0.x, w0.z), out = toW(w1.x, w1.z);
    const ux = out.x - mid.x, uy = out.y - mid.y, x0 = mid.x, y0 = mid.y;
    const half = sd.side === "px" || sd.side === "mx" ? layout.Z : layout.X;
    let room = 0;
    for (; room < 14; room += 1) {
      const x = x0 + ux * (room + 1), y = y0 + uy * (room + 1);
      if (roads.some((r) => distToSegment(x, y, r.a, r.b) < r.width / 2 + SIDEWALK_W)) break;
    }
    if (room < 5) return null; // no depth for a car
    const at = (out, along) => ({ x: x0 + ux * out - uy * along, y: y0 + uy * out + ux * along });
    const turn = { px: 0, pz: -Math.PI / 2, mx: Math.PI, mz: Math.PI / 2 }[sd.side];
    const stalls = [];
    for (let z = -half + 0.3; z <= half - 0.3; z += 2.7) stalls.push(z); // [A] a 9 ft stall
    return { room, width: half * 2, at, rot: rotY + turn, stalls, yaw: Math.atan2(ux, uy) };
  }
  function apron(rec) {
    const a = apronPlan(rec);
    if (!a) return;
    const c = a.at(a.room / 2, 0);
    flat(c.x, c.y, a.width, a.room, 0, ROAD_Y, a.rot, "apron", PALETTE.asphalt);
    for (const z of a.stalls) {
      const p = a.at(Math.min(a.room, 5) / 2, z);
      flat(p.x, p.y, 0.1, Math.min(a.room, 5), ROAD_Y, MARK_H, a.rot, "white", PALETTE.white);
    }
  }

  /**
   * One wall segment, in a building's local frame. `emit` takes the finished mesh,
   * so the shell can push into the world's merge buckets while a fit-out keeps its
   * own meshes to drop later.
   */
  function wallSeg(ctx, axis, fixed, s0, s1, y0, y1, key, hex, thick = WALL_T) {
    const { toW, rotY, emit } = ctx;
    const len = s1 - s0, mid = (s0 + s1) / 2;
    if (len <= 0.01) return;
    const lx = axis === "x" ? mid : fixed, lz = axis === "x" ? fixed : mid;
    const w = axis === "x" ? len : thick, d = axis === "x" ? thick : len;
    const c = toW(lx, lz);
    if (ctx.box) ctx.box(c.x, (y0 + y1) / 2, c.y, w, y1 - y0, d, rotY, key, hex);
    else {
      const m = MeshBuilder.CreateBox("wall", { width: w, height: y1 - y0, depth: d }, scene);
      m.position.set(c.x, (y0 + y1) / 2, c.y); m.rotation.y = rotY;
      emit(m, key, hex);
    }
    // Only a wall standing on the floor stops anybody; a lintel over a door does not.
    if (y0 === 0 && !ctx.noCollide) ctx.collide(`wcol`, c.x, (y0 + y1) / 2, c.y, w, y1 - y0, d, rotY);
  }

  /** A wall with its door gaps: the solid runs, plus a lintel over each gap. */
  function wallWithDoors(ctx, axis, fixed, a, b, gaps, key, hex, top, doorH = 2.1, thick = WALL_T) {
    for (const [s0, s1] of wallSpans(a, b, gaps)) wallSeg(ctx, axis, fixed, s0, s1, 0, top, key, hex, thick);
    for (const [g0, g1] of gaps ?? []) wallSeg(ctx, axis, fixed, g0, g1, doorH, top, key, hex, thick);
  }

  // Window sizes and spacing: ./facades.js (the trim there has to match the openings cut here).

  /** An outside wall with its doorways and real window openings, each glazed. */
  function* windowedWall(ctx, { axis, fixed, half, gaps, partitions, key, color, top, floors, open, floorH = FLOOR_H, bayDoorH, slideDoorH }) {
    const thick = 0.2;
    for (const [g0, g1] of gaps) wallSeg(ctx, axis, fixed, g0, g1, (g1 - g0 >= 2.9 && (bayDoorH || slideDoorH)) || 2.1, top, key, color, thick); // 2.9 m and up is a vehicle or ambulance door
    const wins = wallWindows(half, gaps, partitions, axis, fixed);
    yield;
    // Group the openings by the wall run they belong to once: a big building can have dozens of
    // runs and hundreds of openings, and scanning all openings for every run cost seconds.
    const byRun = new Map();
    for (const win of wins) {
      const k = win.run[0];
      const list = byRun.get(k);
      if (list) list.push(win); else byRun.set(k, [win]);
    }
    for (const [a, b] of wallSpans(-half, half, gaps)) {
      let from = a;
      wallSeg({ ...ctx, box: () => {} }, axis, fixed, a, b, 0, top, key, color, thick); // collider only
      const see = { ...ctx, noCollide: true };
      for (const { mid, w0, w1 } of byRun.get(a) ?? []) {
        wallSeg(see, axis, fixed, from, w0, 0, top, key, color, thick);
        let y = 0;
        for (let f = 0; f < open; f++) {
          wallSeg(see, axis, fixed, w0, w1, y, f * floorH + SILL, key, color, thick);
          pane(ctx, axis, fixed, mid, f * floorH, "pane", PALETTE.glass, 0.02);
          y = f * floorH + HEAD;
        }
        wallSeg(see, axis, fixed, w0, w1, y, top, key, color, thick);
        for (let f = open; f < floors; f++) pane(ctx, axis, fixed, mid, f * floorH, "glass", PALETTE.glass, thick + 0.04);
        from = w1;
        yield;
      }
      wallSeg(see, axis, fixed, from, b, 0, top, key, color, thick);
      yield;
    }
  }

  function pane(ctx, axis, fixed, mid, base, key, hex, thick) {
    const c = ctx.toW(axis === "x" ? mid : fixed, axis === "x" ? fixed : mid);
    ctx.box(c.x, base + (SILL + HEAD) / 2, c.y, axis === "x" ? WIN_W : thick, HEAD - SILL, axis === "x" ? thick : WIN_W, ctx.rotY, key, hex);
  }

  // ---- Facades: what each building is made of and what stands round it (./facades.js) ----
  const styleFor = (rec) => (rec.style ??= styleOf(rec.bld));
  // Roads by 100 m cell, to find the street a building faces.
  const ROAD_CELL = 100;
  let roadGrid = null;
  function roadsNear(x, z) {
    if (!roadGrid) {
      roadGrid = new Map();
      for (const r of roads) {
        const pad = r.width / 2 + SIDEWALK_W;
        for (let i = Math.floor((Math.min(r.a.x, r.b.x) - pad) / ROAD_CELL); i <= Math.floor((Math.max(r.a.x, r.b.x) + pad) / ROAD_CELL); i++) {
          for (let j = Math.floor((Math.min(r.a.y, r.b.y) - pad) / ROAD_CELL); j <= Math.floor((Math.max(r.a.y, r.b.y) + pad) / ROAD_CELL); j++) {
            const k = `${i},${j}`;
            (roadGrid.get(k) ?? roadGrid.set(k, []).get(k)).push(r);
          }
        }
      }
    }
    const out = new Set(), ci = Math.floor(x / ROAD_CELL), cj = Math.floor(z / ROAD_CELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const r of roadGrid.get(`${i},${j}`) ?? []) out.add(r);
    return out;
  }
  /**
   * Where a building stands: the wall that faces the nearest street (within 40 m), the walls with a
   * neighbor right against them (nothing is hung on those), and per wall the open ground out to the
   * back of the sidewalk.
   */
  function siteFor(rec) {
    if (rec.site) return rec.site;
    const { pos, rotY, layout: { X, Z } } = rec, cos = Math.cos(rotY), sin = Math.sin(rotY);
    const toW = (lx, lz) => ({ x: pos.x + lx * cos + lz * sin, y: pos.y - lx * sin + lz * cos });
    const others = [];
    for (const o of plansNear(pos.x, pos.y, Math.max(X, Z) + 40)) if (o !== rec) others.push(o);
    const inside = (o, x, z) => {
      const dx = x - o.pos.x, dz = z - o.pos.y, c = Math.cos(o.rotY), sn = Math.sin(o.rotY);
      return Math.abs(dx * c - dz * sn) <= o.layout.X + 0.15 && Math.abs(dx * sn + dz * c) <= o.layout.Z + 0.15;
    };
    const gap = {}, hidden = new Set();
    let front = null, best = 40;
    for (const side of SIDES) {
      const F = sideOf(side, X, Z), pt = (s, o) => (F.axis === "z" ? toW(F.fixed + F.sign * o, s) : toW(s, F.fixed + F.sign * o));
      let hit = 0;
      for (const k of [-0.6, 0, 0.6]) { const p = pt(k * F.half, 0.7); if (others.some((o) => inside(o, p.x, p.y))) hit++; }
      if (hit >= 2) { hidden.add(side); continue; }
      const p = pt(0, 0.1);
      let d = Infinity;
      for (const r of roadsNear(p.x, p.y)) d = Math.min(d, distToSegment(p.x, p.y, r.a, r.b) - r.width / 2);
      gap[side] = Math.max(0, d - SIDEWALK_W);
      if (d < best) { best = d; front = side; }
    }
    return (rec.site = { front, hidden, gap, neighbors: neighborsOf(rec) });
  }
  // Every building's drawn rectangle on a fine grid, for keeping things out of walls. The drawn
  // footprint is used, not the settled plan: turning a building does not move it, and settling one is slow.
  const HIT_CELL = 30, REACH_OUT = 20; // m; REACH_OUT: the furthest a facade piece reaches (a gas station canopy)
  let hitGrid = null;
  function rectsIn(x0, z0, x1, z1) {
    if (!hitGrid) {
      hitGrid = new Map();
      for (const o of plans.values()) {
        const q = o.bld.footprint ?? BUILDING_DEFAULT[o.type] ?? BUILDING_DEFAULT.business, c = Math.cos(q.rot ?? 0), s = Math.sin(q.rot ?? 0);
        const ex = (Math.abs(q.w * c) + Math.abs(q.d * s)) / 2, ez = (Math.abs(q.w * s) + Math.abs(q.d * c)) / 2;
        const rect = { id: o.id, x: o.pos.x, z: o.pos.y, c, s, hw: q.w / 2, hd: q.d / 2, x0: o.pos.x - ex, x1: o.pos.x + ex, z0: o.pos.y - ez, z1: o.pos.y + ez, h: o.h };
        for (let i = Math.floor(rect.x0 / HIT_CELL); i <= Math.floor(rect.x1 / HIT_CELL); i++) {
          for (let j = Math.floor(rect.z0 / HIT_CELL); j <= Math.floor(rect.z1 / HIT_CELL); j++) {
            (hitGrid.get(`${i},${j}`) ?? hitGrid.set(`${i},${j}`, []).get(`${i},${j}`)).push(rect);
          }
        }
      }
    }
    const out = new Set();
    for (let i = Math.floor(x0 / HIT_CELL); i <= Math.floor(x1 / HIT_CELL); i++) {
      for (let j = Math.floor(z0 / HIT_CELL); j <= Math.floor(z1 / HIT_CELL); j++) {
        for (const r of hitGrid.get(`${i},${j}`) ?? []) if (r.x0 <= x1 && r.x1 >= x0 && r.z0 <= z1 && r.z1 >= z0) out.add(r);
      }
    }
    return out;
  }
  /** The buildings close enough to run into, as rectangles in rec's local frame. */
  const nextDoor = new Map();
  function neighborsOf(rec) {
    let out = nextDoor.get(rec);
    if (out) return out;
    const { pos, rotY, fp } = rec, cos = Math.cos(rotY), sin = Math.sin(rotY), reach = Math.hypot(fp.w, fp.d) / 2 + REACH_OUT;
    out = [];
    for (const o of rectsIn(pos.x - reach, pos.y - reach, pos.x + reach, pos.y + reach)) {
      if (o.id === rec.id) continue;
      const xs = [], zs = [];
      for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        const dx = o.x + a * o.hw * o.c - b * o.hd * o.s - pos.x, dz = o.z + a * o.hw * o.s + b * o.hd * o.c - pos.y;
        xs.push(dx * cos - dz * sin); zs.push(dx * sin + dz * cos);
      }
      out.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), h: o.h + 0.15 });
    }
    nextDoor.set(rec, out);
    return out;
  }
  /** Is (x, z) inside a building's walls, or within pad of them? skip: a building id to ignore. */
  function inBuilding(x, z, pad = 0, skip = null) {
    const grow = OUT + pad;
    for (const o of rectsIn(x - grow, z - grow, x + grow, z + grow)) {
      if (o.id === skip) continue;
      const dx = x - o.x, dz = z - o.z;
      if (Math.abs(dx * o.c + dz * o.s) <= o.hw + grow && Math.abs(dz * o.c - dx * o.s) <= o.hd + grow) return true;
    }
    return false;
  }
  /** Would any part of a street prop, as drawn, stand inside a building? */
  function propInBuilding(prop, skip = null) {
    const c = Math.cos(prop.rotY), s = Math.sin(prop.rotY);
    for (const [x0, x1, z0, z1] of propBounds(prop)) {
      // Corners and edge middles: no building is narrower than a prop.
      for (const lx of [x0, (x0 + x1) / 2, x1]) for (const lz of [z0, (z0 + z1) / 2, z1]) {
        if (inBuilding(prop.x + lx * c + lz * s, prop.z - lx * s + lz * c, 0, skip)) return true;
      }
    }
    return false;
  }

  /** Meshes from colored vertex lists (./detailMesh.js), one per list. */
  /** Yields after each material list, so a deferred build can give the browser a turn between them. */
  function* meshesFromSteps(lists, prefix) {
    const out = [];
    for (const [bucket, l] of lists) {
      if (!l.indices.length) continue;
      const mesh = new Mesh(`${prefix}_${bucket}`, scene);
      const data = new VertexData();
      data.positions = new Float32Array(l.positions); data.normals = new Float32Array(l.normals);
      data.colors = new Float32Array(l.colors); data.uvs = new Float32Array(l.uvs); data.indices = new Uint32Array(l.indices);
      data.applyToMesh(mesh);
      mesh.material = matFor(l.key); mesh.parent = root; mesh.isPickable = false;
      out.push(mesh);
      yield;
    }
    if (!Array.isArray(lists)) lists.clear();
    return out;
  }
  function meshesFrom(lists, prefix) {
    const it = meshesFromSteps(lists, prefix);
    let step;
    do { step = it.next(); } while (!step.done);
    return step.value;
  }

  // Facade detail is drawn near the player only, per planning cell: built nearest first within
  // DETAIL_ON and dropped past DETAIL_OFF (apart, so a cell on the edge does not flicker). Cells
  // within DETAIL_NOW are built at once, because their solid pieces (posts, pumps) must stand
  // before anyone reaches them; the rest a few per pass. [G] distances: the trim reads as texture
  // past about 150 m at the game's field of view.
  // DETAIL_FAR: the reach on a computer with a long render distance, so trim does not pop in.
  const DETAIL_ON = 150, DETAIL_OFF = 220, DETAIL_NOW = 90, DETAIL_PER_PASS = 1, DETAIL_FAR = 240;
  const dcells = new Map(); // "i,j" -> { i, j, meshes, cols, vertices }
  function* buildDetailSteps(i, j) {
    const batch = makeBatch((k) => k, tint), cols = [];
    for (const rec of grid.get(`${i},${j}`) ?? []) {
      const { pieces, solids } = facade(rec, styleFor(rec), siteFor(rec));
      batch.add(pieces, rec.pos, rec.rotY);
      if (colliders) {
        const cos = Math.cos(rec.rotY), sin = Math.sin(rec.rotY);
        for (const [cx, cy, cz, w, h, d] of solids) {
          const c = staticBox(`fxcol_${rec.id}`, rec.pos.x + cx * cos + cz * sin, cy, rec.pos.y - cx * sin + cz * cos, w, h, d, rec.rotY);
          if (c) cols.push(c);
        }
      }
      yield;
    }
    const vertices = batch.vertices;
    const meshes = yield* meshesFromSteps(batch.lists, `fx_${i}_${j}`);
    for (const m of meshes) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); }
    dcells.set(`${i},${j}`, { i, j, meshes, cols, vertices });
  }
  function buildDetail(i, j) {
    const it = buildDetailSteps(i, j);
    while (!it.next().done);
  }
  function dropDetail(k) {
    const c = dcells.get(k);
    for (const m of c.meshes) m.dispose(false, false);
    for (const b of c.cols) { b.agg.dispose(); b.mesh.dispose(); }
    dcells.delete(k);
  }
  const cellEdge = (i, j, x, z) => Math.hypot(Math.max(0, Math.abs((i + 0.5) * CELL - x) - CELL / 2), Math.max(0, Math.abs((j + 0.5) * CELL - z) - CELL / 2));
  /** The detail cells not built yet within `dist` of (x, z), nearest first. */
  function wantedDetail(x, z, dist) {
    const n = Math.ceil(dist / CELL) + 1, ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), want = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      if (dcells.has(`${i},${j}`) || !grid.has(`${i},${j}`)) continue;
      const d = cellEdge(i, j, x, z);
      if (d < dist) want.push([d, i, j]);
    }
    return want.sort((p, q) => p[0] - q[0]);
  }
  function streamDetail(x, z, dist = DETAIL_ON, all = false) {
    for (const [k, c] of [...dcells]) if (cellEdge(c.i, c.j, x, z) > Math.max(dist, DETAIL_ON) + (DETAIL_OFF - DETAIL_ON)) dropDetail(k);
    let spare = DETAIL_PER_PASS;
    for (const [d, i, j] of wantedDetail(x, z, dist)) if (all || d < DETAIL_NOW || spare-- > 0) buildDetail(i, j);
  }

  // ---- The street's own things (./streetscape.js): lamps, trees, poles, hydrants, benches and
  // parked cars, drawn near the player per planning cell, like the facade detail. ----
  const STREET_ON = 160, STREET_OFF = 230, STREET_NOW = 90, STREET_PER_PASS = 1, STREET_FAR = 280; // m, m, m, cells, m
  const STREET_COL_ON = 45, STREET_COL_OFF = 75; // m: solid only round the player, so bodies stay few
  // Places kept bare: where a call, a crew or a patient has to get in and out.
  let keepOut = null;
  function keepOuts() {
    if (keepOut) return keepOut;
    keepOut = [];
    const st = map.station ? nodeById.get(map.station) : null;
    if (st) keepOut.push({ x: st.x, y: st.y, r: 18, inner: 0 }); // the station's own corner
    for (const b of map.buildings ?? []) {
      const emergency = b.type === "hospital" || b.type === "emsStation" || b.type === "fireStation" || b.type === "policeStation";
      if (b.id !== map.callAddress && !emergency) continue;
      const pos = b.pos ?? (b.node ? { x: nodeById.get(b.node).x + (b.offset?.dx ?? 0), y: nodeById.get(b.node).y - (b.offset?.dy ?? 0) } : null);
      if (!pos) continue;
      const fp = b.footprint ?? BUILDING_DEFAULT[b.type] ?? BUILDING_DEFAULT.business;
      const size = Math.hypot(fp.w, fp.d) / 2;
      keepOut.push({ x: pos.x, y: pos.y, r: size + 18, inner: size + 3 }); // [G] m: room to park; clear doors and bays
    }
    return keepOut;
  }
  /** Is (x, z) within pad of a building, a road other than its own, water or a crossing? walks: how
   * far past the curb other roads also count (their sidewalks). */
  function streetBlocked(road, x, z, pad, walks = 0) {
    for (const o of plansNear(x, z, 80)) {
      const dx = x - o.pos.x, dz = z - o.pos.y, c = Math.cos(o.rotY), s = Math.sin(o.rotY);
      if (Math.abs(dx * c - dz * s) <= o.layout.X + pad && Math.abs(dx * s + dz * c) <= o.layout.Z + pad) return true;
    }
    for (const r of roadsNear(x, z)) if (r !== road && distToSegment(x, z, r.a, r.b) < r.width / 2 + walks + pad) return true;
    if (map.region && isWater(x, z, pad)) return true;
    return !!map.rail?.crossings.some((c) => Math.hypot(c.x - x, c.y - z) < 17);
  }
  /** What the district round a road is, by what most of its buildings are. */
  function zoneAt(x, z) {
    const count = new Map();
    for (const o of plansNear(x, z, 60)) if (o.bld.zone) count.set(o.bld.zone, (count.get(o.bld.zone) ?? 0) + 1);
    let best = null, n = 0;
    for (const [k, v] of count) if (v > n) { best = k; n = v; }
    return best;
  }
  const parks = (map.buildings ?? []).filter((b) => b.type === "park" && b.pos && b.footprint);
  /** What sounds round (x, z), for audio/citySound.js: "park" in or beside one, else the district. */
  function soundZoneAt(x, z) {
    const inPark = parks.some((p) => Math.abs(x - p.pos.x) <= p.footprint.w / 2 + 15 && Math.abs(z - p.pos.y) <= p.footprint.d / 2 + 15
      && p.park !== "plaza" && p.park !== "encampment");
    return inPark ? "park" : zoneAt(x, z);
  }
  let streetGrid = null; // "i,j" -> roads that reach into the cell
  function roadsOfCell(k) {
    if (!streetGrid) {
      streetGrid = new Map();
      for (const r of roads) {
        if (!r.geom) continue;
        const pad = r.width / 2 + SIDEWALK_W + FILL_REACH;
        for (let i = Math.floor((Math.min(r.a.x, r.b.x) - pad) / CELL); i <= Math.floor((Math.max(r.a.x, r.b.x) + pad) / CELL); i++) {
          for (let j = Math.floor((Math.min(r.a.y, r.b.y) - pad) / CELL); j <= Math.floor((Math.max(r.a.y, r.b.y) + pad) / CELL); j++) {
            (streetGrid.get(`${i},${j}`) ?? streetGrid.set(`${i},${j}`, []).get(`${i},${j}`)).push(r);
          }
        }
      }
    }
    return streetGrid.get(k) ?? [];
  }
  /** The buildings round a point, as planFill asks for them. */
  function lotsNear(x, z) {
    return plansNear(x, z, 45).map((o) => ({ id: o.id, zone: o.bld.zone, pos: o.pos, rotY: o.rotY, X: o.layout.X, Z: o.layout.Z, doors: o.layout.shellDoors }));
  }
  const streetPlans = new Map(); // road -> planStreet's answer, made once
  function planFor(r) {
    let p = streetPlans.get(r);
    if (!p) {
      const g = r.geom;
      const road = { id: `${r.e.from}|${r.e.to}`, ax: r.a.x, ay: r.a.y, ux: g.ux, uy: g.uy, s0: g.s0, s1: g.s1,
        width: r.width, lanes: r.lanes, type: r.e.type, bridge: !!r.e.bridge, zone: zoneAt((r.a.x + r.b.x) / 2, (r.a.y + r.b.y) / 2) };
      streetPlans.set(r, p = planStreet(road, { keepOut: keepOuts(), blocked: (x, z, pad) => streetBlocked(r, x, z, pad), hits: propInBuilding }));
      // What fills the lots behind the sidewalk (./streetFill.js).
      p.props.push(...planFill(road, { walk: SIDEWALK_W, keepOut: keepOuts(), blocked: (x, z, pad) => streetBlocked(r, x, z, pad, SIDEWALK_W),
        hits: propInBuilding, near: lotsNear }));
    }
    return p;
  }
  const yards = new Map(); // building record -> planYard's answer, made once
  function yardFor(rec) {
    let p = yards.get(rec);
    if (!p) {
      yards.set(rec, p = planYard({ id: rec.id, pos: rec.pos, rotY: rec.rotY, X: rec.layout.X, Z: rec.layout.Z, front: siteFor(rec).front, doors: rec.layout.shellDoors },
        { frontShrubs: rec.bld.look?.frontShrubs, keepOut: keepOuts(), blocked: (x, z, pad) => streetBlocked(null, x, z, pad, SIDEWALK_W), hits: propInBuilding }));
    }
    return p;
  }
  const scells = new Map(); // "i,j" -> { i, j, meshes, cols, cars, props }
  let streetVersion = 0;
  // What has been knocked over is no longer part of its street: it lies where it fell.
  const knocked = new Set(), fallen = [];
  const propKey = (p) => `${p.k}:${p.x.toFixed(2)}:${p.z.toFixed(2)}`;
  /** A fire or police station's vehicles, parked outside it (./stationRigs.js). */
  function stationCars(rec) {
    const kinds = stationKinds(rec.bld.type, rec.bld.vehicles);
    if (!kinds.length) return [];
    const { pos, rotY, layout: { X, Z, shellDoors, streetDoor } } = rec, cos = Math.cos(rotY), sin = Math.sin(rotY);
    const site = siteFor(rec);
    // Where they can be seen from the street: the side nearest one, the street door's, the
    // apparatus bay's, then any other.
    const sides = [...new Set([site.front, streetDoor.side, ...(shellDoors.mx?.some(([a, b]) => b - a >= 3) ? ["mx"] : []), ...SIDES])]
      .filter((s) => s && !site.hidden.has(s));
    // Not on the player's own corner (keepOuts' first), and not into a neighbor.
    const mine = map.station ? keepOuts()[0] : null;
    return stationRigs({ kinds, X, Z, doors: shellDoors, gap: site.gap, sides }).map((s) => {
      const alongZ = s.side === "px" || s.side === "mx";
      return {
        kind: s.kind, x: pos.x + s.x * cos + s.z * sin, z: pos.y - s.x * sin + s.z * cos,
        yaw: rotY + (alongZ ? 0 : Math.PI / 2) + (s.out < 0 ? Math.PI : 0), tint: 0,
      };
    }).filter((c) => {
      const half = VEHICLE_SIZE[c.kind].len / 2, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      return [-half, 0, half].every((d) => {
        const x = c.x + fx * d, y = c.z + fz * d;
        return (!mine || Math.hypot(mine.x - x, mine.y - y) > mine.r) && plansNear(x, y, 60).every((o) => {
          const dx = x - o.pos.x, dz = y - o.pos.y, oc = Math.cos(o.rotY), os = Math.sin(o.rotY);
          return Math.abs(dx * oc - dz * os) > o.layout.X + 1.3 || Math.abs(dx * os + dz * oc) > o.layout.Z + 1.3 || o === rec;
        });
      });
    });
  }
  function* buildStreetSteps(i, j) {
    const key = `${i},${j}`, batch = makeBatch((k) => k, tint), fill = makeBatch((k) => k, tint), specs = [], cars = [];
    const here = (p) => Math.floor(p.x / CELL) === i && Math.floor(p.z / CELL) === j;
    let count = 0;
    const solid = (...spec) => specs.push(spec);
    const light = [];
    const stand = (p) => {
      if (knocked.has(propKey(p))) return;
      if (KNOCKABLE[p.k]) light.push(p);
      count++;
      (p.fill ? fill : batch).add(propPieces(p), { x: p.x, y: p.z }, p.rotY);
      const s = p.solid ?? SOLID[p.k];
      const at = p.solidAt ?? { x: p.x, y: p.z };
      if (s) solid(`scol_${p.k}`, at.x + (s[3] ?? 0) * Math.sin(p.rotY), CURB_Y + s[1] / 2, at.y + (s[3] ?? 0) * Math.cos(p.rotY), s[0], s[1], s[2], p.rotY);
    };
    let n = 0;
    for (const r of roadsOfCell(key)) {
      const plan = planFor(r);
      yield;
      for (const p of plan.props) if (here(p)) { stand(p); if ((++n & 15) === 15) yield; }
      if (parked) cars.push(...plan.cars.filter(here));
    }
    // Yards go with their house, so a tree is never in two cells.
    for (const rec of grid.get(key) ?? []) if (hasYard(rec.bld)) for (const p of yardFor(rec)) { stand(p); if ((++n & 15) === 15) yield; }
    // Cars in the lots in front of set-back shops.
    if (parked) for (const rec of grid.get(key) ?? []) {
      if (rec.bld.zone !== "commercial") continue;
      const a = apronPlan(rec);
      if (!a) continue;
      const rnd = seeded(hashSeed(`lot${rec.id}`)), keep = keepOuts();
      for (let n = 0; n + 1 < a.stalls.length; n++) {
        const z = (a.stalls[n] + a.stalls[n + 1]) / 2, roll = rnd(), tintN = Math.floor(rnd() * 1000), kind = ["sedan", "sedan", "suv", "suv2", "truck"][Math.floor(rnd() * 5)];
        if (roll > 0.4 || Math.abs(z) < 2.6 || a.room < CAR_SIZE[kind].len + 0.4) continue; // the door stays clear
        const p = a.at(a.room - CAR_SIZE[kind].len / 2 - 0.3, z);
        if (!keep.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < k.r)) cars.push({ kind, x: p.x, z: p.y, yaw: a.yaw + Math.PI, tint: tintN });
      }
    }
    if (parked) for (const rec of grid.get(key) ?? []) cars.push(...stationCars(rec));
    for (const c of cars) solid("scol_car", c.x, VEHICLE_SIZE[c.kind].h / 2, c.z, VEHICLE_SIZE[c.kind].w, VEHICLE_SIZE[c.kind].h, VEHICLE_SIZE[c.kind].len, c.yaw);
    yield;
    // The lot fill is its own set of meshes, so a far cell can leave it undrawn.
    const filled = yield* meshesFromSteps(fill.lists, `st_${i}_${j}_fill`);
    const main = yield* meshesFromSteps(batch.lists, `st_${i}_${j}`);
    const meshes = [...main, ...filled];
    for (const m of meshes) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); }
    scells.set(key, { i, j, meshes, filled, specs, cols: null, cars, props: count, light });
    if (cars.length) streetVersion++;
  }
  function buildStreet(i, j) {
    const it = buildStreetSteps(i, j);
    while (!it.next().done);
  }
  function* solidifySteps(c, on) {
    if (on === !!c.cols || !colliders) return;
    if (!on) { for (const b of c.cols) { b.agg.dispose(); b.mesh.dispose(); } c.cols = null; return; }
    const cols = [];
    for (const spec of c.specs) {
      const b = staticBox(...spec);
      // Its own layer, as the moving cars are: the ambulance hits it, its wheels do not ride on it.
      b.agg.shape.filterMembershipMask = 4;
      b.mesh.computeWorldMatrix(true); b.mesh.freezeWorldMatrix();
      cols.push(b);
      yield;
    }
    c.cols = cols;
  }
  function solidify(c, on) {
    const it = solidifySteps(c, on);
    while (!it.next().done);
  }
  function dropStreet(k) {
    const c = scells.get(k);
    for (const m of c.meshes) m.dispose(false, false);
    solidify(c, false);
    scells.delete(k);
    if (c.cars.length) streetVersion++;
  }
  /** A knocked prop as its own mesh on a node at the middle of its base, ready to be given weight. */
  function loosen(p) {
    const spec = KNOCKABLE[p.k], batch = makeBatch((k) => k, tint);
    batch.add(propPieces(p), { x: 0, y: 0 }, 0);
    const node = new TransformNode(`knocked_${p.k}`, scene);
    node.parent = root;
    node.position.set(p.x + spec.cx * Math.cos(p.rotY), CURB_Y, p.z - spec.cx * Math.sin(p.rotY));
    node.rotation.y = p.rotY;
    for (const m of meshesFrom(batch.lists, `knocked_${p.k}_${knocked.size}`)) {
      m.parent = node; m.position.set(-spec.cx, -CURB_Y, 0);
    }
    fallen.push(node);
    return { root: node, spec };
  }
  /**
   * Stand-alone copies of the light street things in the way of m (gravity.js inPath), taken out of
   * their street. The caller gives them weight.
   */
  function knock(m) {
    if (Math.hypot(m.vx, m.vz) < KNOCK_MPS) return [];
    const out = [], reach = m.halfLen + 4;
    for (const c of [...scells.values()]) {
      if (cellEdge(c.i, c.j, m.x, m.z) > reach) continue;
      const hit = c.light.filter((p) => inPath(m, p.x, p.z, Math.max(KNOCKABLE[p.k].w, KNOCKABLE[p.k].d) / 2, CURB_Y));
      if (!hit.length) continue;
      for (const p of hit) { knocked.add(propKey(p)); out.push(loosen(p)); }
      // The street is one mesh per material: lay it again without them.
      const solidNow = !!c.cols;
      dropStreet(`${c.i},${c.j}`);
      buildStreet(c.i, c.j);
      if (solidNow) solidify(scells.get(`${c.i},${c.j}`), true);
    }
    return out;
  }
  /** The street cells not built yet within `dist` of (x, z), nearest first. */
  function wantedStreet(x, z, dist) {
    const n = Math.ceil(dist / CELL) + 1, ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), want = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      if (scells.has(`${i},${j}`)) continue;
      const d = cellEdge(i, j, x, z);
      if (d < dist && (roadsOfCell(`${i},${j}`).length || grid.has(`${i},${j}`))) want.push([d, i, j]);
    }
    return want.sort((p, q) => p[0] - q[0]);
  }
  function streamStreet(x, z, dist = STREET_ON, all = false) {
    for (const [k, c] of [...scells]) if (cellEdge(c.i, c.j, x, z) > Math.max(dist, STREET_ON) + (STREET_OFF - STREET_ON)) dropStreet(k);
    let spare = STREET_PER_PASS;
    for (const [d, i, j] of wantedStreet(x, z, dist)) if (all || d < STREET_NOW || spare-- > 0) buildStreet(i, j);
    for (const n of fallen) n.setEnabled(Math.hypot(n.position.x - x, n.position.z - z) < STREET_OFF);
    for (const c of scells.values()) {
      const d = cellEdge(c.i, c.j, x, z);
      if (d < STREET_COL_ON) solidify(c, true); else if (d > STREET_COL_OFF) solidify(c, false);
      for (const m of c.filled) m.setEnabled(d < FILL_VIEW);
    }
  }

  /**
   * The shell: four outside walls with the plan's doorways, the ground-floor
   * ceiling, and either the upper storeys with their stair or, where no stair fits,
   * the solid mass of the floors above.
   */
  function* buildShellSteps(rec) {
    const layout = rec.layout;
    yield;
    const { pos, fp, rotY, h } = rec;
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    const toW = (lx, lz) => ({ x: pos.x + lx * cos + lz * sin, y: pos.y - lx * sin + lz * cos });
    const ctx = { toW, rotY, emit: (m, key, hex) => add(m, key, hex), box: (...a) => (FAMILY.test(a[7]) ? colorBox(...a) : batchBox(...a)),
      collide: (n, ...rest) => deferBox(`${n}_${rec.id}`, ...rest) };
    const st = styleFor(rec), key = st.wallKey, { X, Z, shellDoors: D } = layout;
    yield;
    const ceil = Math.min(layout.ceil ?? CEILING_H, h - 0.2);
    // Which storeys can be seen into: every one where a stair opens them up, else only the ground floor
    // (above it is a solid mass, so those windows are dark panes on the face of the wall).
    const floorH = layout.floorH ?? FLOOR_H;
    const floors = Math.max(1, Math.round((h - 0.6) / floorH));
    const open = layout.stair || layout.walkUp ? floors : 1;
    for (const [axis, fixed, half, gaps] of [["z", X, Z, D.px], ["z", -X, Z, D.mx], ["x", Z, X, D.pz], ["x", -Z, X, D.mz]]) {
      yield* windowedWall(ctx, { axis, fixed, half, gaps: gaps ?? [], partitions: layout.walls, key, color: st.wallColor, top: h, floors, open, floorH, bayDoorH: layout.bayDoorH, slideDoorH: layout.slideDoorH });
      yield;
    }
    // The roof, for a kit with a pitched one: part of the shell, so it is there at any distance.
    if (st.roof) colored.add(clipToNeighbors(roofPieces(st, X, Z, h), neighborsOf(rec)), pos, rotY);
    else {
      // A flat roof's membrane on the top slab (the slab itself is the ceiling's plaster).
      const top = layout.stair ? h - 0.6 : h, mc = toW(0, 0);
      colorBox(mc.x, top + 0.015, mc.y, fp.w - 0.05, 0.03, fp.d - 0.05, rotY, "roof_flat", st.flatRoof);
    }
    yield;
    // A walk-up has no ceiling slab and no solid mass above it: its slabs, flights and landings are
    // part of its fit-out (walkUp.js), so they come and go with the rest of the interior.
    if (layout.walkUp) return;
    const c = toW(0, 0);
    if (layout.stair) { yield* buildStoreys(ctx, rec, layout.stair); return; }
    const ce = MeshBuilder.CreateBox("ceiling", { width: fp.w, height: 0.05, depth: fp.d }, scene);
    ce.position.set(c.x, ceil + 0.025, c.y); ce.rotation.y = rotY; add(ce, "ceiling", PALETTE.interior);
    if (h > ceil + 0.5) {
      // No stair fits (or there is one storey): the space above the ceiling is solid.
      colorBox(c.x, (ceil + 0.08 + h) / 2, c.y, fp.w - 0.05, h - ceil - 0.1, fp.d - 0.05, rotY, key, st.wallColor);
    }
  }

  /** A box in a building's local frame, y from y0 to y1. */
  function localBox(ctx, name, x0, x1, z0, z1, y0, y1, key, hex, collide) {
    const c = ctx.toW((x0 + x1) / 2, (z0 + z1) / 2);
    const m = MeshBuilder.CreateBox(name, { width: x1 - x0, height: y1 - y0, depth: z1 - z0 }, scene);
    m.position.set(c.x, (y0 + y1) / 2, c.y); m.rotation.y = ctx.rotY;
    ctx.emit(m, key, hex);
    if (collide) ctx.collide("scol", c.x, (y0 + y1) / 2, c.y, x1 - x0, y1 - y0, z1 - z0, ctx.rotY);
  }

  /**
   * Upper storeys of a building with a stair: a slab at every floor level (the ground
   * ceiling is the first), each with the stairwell cut out except the roof, the flights
   * as solid steps, side walls under the flights so nobody walks into a step, and rails
   * round the top floor's opening. Upper floors are open plan and unfurnished.
   */
  function* buildStoreys(ctx, rec, st) {
    const { X, Z } = rec.layout, floors = st.floors;
    const hole = stairHole(st);
    for (let k = 1; k <= floors; k++) {
      const top = k * FLOOR_H;
      for (const r of slabPieces(X, Z, k < floors ? hole : null)) {
        localBox(ctx, "slab", r.x0, r.x1, r.z0, r.z1, top - SLAB_T, top, "ceiling", PALETTE.interior, k < floors);
      }
      yield;
    }
    const x0 = st.x0, x1 = st.x1, W = TREAD;
    for (let f = 0; f < floors - 1; f++) {
      const base = f * FLOOR_H;
      for (let i = 0; i < STAIR_STEPS; i++) {
        const z = stairZ(st, (i + 0.5) * W);
        localBox(ctx, "step", x0, x1, z - W / 2, z + W / 2, base, base + (i + 1) * RISER, "stair", "#B9B2A4", false);
      }
      // Solid sides under the flight from where the walking line is above knee height, and the end cap.
      const u1 = Math.max(0, (0.55 / RISER - 0.5) * TREAD), za = stairZ(st, u1), zb = stairZ(st, STAIR_RUN);
      const lo = Math.min(za, zb), hi = Math.max(za, zb);
      for (const [a, b] of [[x0 - 0.1, x0], [x1, x1 + 0.1]]) localBox(ctx, "stringer", a, b, lo, hi, base, base + FLOOR_H, "stair", "#B9B2A4", true);
      // The end face under the landing stops a walker at ground level. It stops 0.7 m short of the
      // floor above so a person climbing the last step walks over it onto the landing.
      const e = stairZ(st, STAIR_RUN), capH = FLOOR_H - 0.7, mz = e - st.dir * 0.05;
      const cc = ctx.toW((x0 + x1) / 2, mz);
      ctx.collide("scap", cc.x, base + capH / 2, cc.y, x1 - x0, capH, 0.1, ctx.rotY);
      yield;
    }
    // Rails round the opening on the top floor, where no flight climbs on past it: both
    // long sides and the end away from where the flight arrives.
    const y = (floors - 1) * FLOOR_H, far = st.dir < 0 ? hole.z1 : hole.z0;
    localBox(ctx, "rail", x0 - 0.06, x0, hole.z0, hole.z1, y, y + 1.05, "stair", "#6B6B66", true);
    localBox(ctx, "rail", x1, x1 + 0.06, hole.z0, hole.z1, y, y + 1.05, "stair", "#6B6B66", true);
    const e0 = st.dir < 0 ? far : far - 0.06;
    localBox(ctx, "rail", x0, x1, e0, e0 + 0.06, y, y + 1.05, "stair", "#6B6B66", true);
  }

  /** The fit-out of one building: partitions and floor finishes, droppable. */
  function* fitOutSteps(id) {
    if (built.has(id)) return interiorRooms.get(id) ?? null;
    const rec = plans.get(id);
    if (!rec) return null;
    const { pos, rotY, layout } = rec;
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    const toW = (lx, lz) => ({ x: pos.x + lx * cos + lz * sin, y: pos.y - lx * sin + lz * cos });
    const parts = new Map(), cols = [], colSpecs = [];
    const ctx = { toW, rotY,
      emit: (m, key, hex) => { m.material = M(key, hex); (parts.get(key) ?? parts.set(key, []).get(key)).push(m); },
      collide: (n, ...rest) => { if (colliders) colSpecs.push([`${n}_${id}`, ...rest]); } };
    const ceil = Math.min(layout.ceil ?? CEILING_H, rec.h - 0.2);
    // A walk-up draws its own storeys, flights, partitions, finishes and furniture, from the plan
    // src/scripts/verifyApartment.mjs measures. Its street door is still hung below, with every
    // other building's, because that doorway belongs to the shell.
    if (layout.walkUp) {
      const api = buildWalkUp({ scene, toW, rotY, parent: root,
        material: (key, h) => M(key, h ?? PALETTE.interior),
        collide: (n, ...rest) => { const c = staticBox(`${n}_${id}`, ...rest); if (c) cols.push(c); return c; },
        // Solid for things that fall (physics.js), not for the walker, whose feet have their own surface there.
        solid: (n, ...rest) => { const c = staticBox(`${n}_${id}`, ...rest); if (c) { c.mesh.checkCollisions = false; cols.push(c); } return c; },
        // A collider the game has moved: the camera reads the mesh, the physics body has to be laid again.
        moved: (c) => {
          c.agg.dispose(); c.mesh.computeWorldMatrix(true);
          c.agg = new PhysicsAggregate(c.mesh, PhysicsShapeType.BOX, { mass: 0 }, scene);
          c.agg.shape.filterMembershipMask = 1;
        },
      }, layout.walkUp);
      api.node.parent = root;
      walkUps.set(id, api);
      hangDoors(rec, api.node, toW);
      built.set(id, { node: api.node, cols, walkUp: api });
      return interiorRooms.get(id) ?? null;
    }
    for (const w of layout.walls) {
      wallWithDoors(ctx, w.axis, w.fixed, w.a, w.b, w.gaps ?? [], "interiorWall", PALETTE.interior, w.h ?? ceil);
      yield;
    }
    const FLOOR_MAT = { wood: PALETTE.floorWood, tile: PALETTE.tile, vinyl: "#C4C0B6", concrete: "#9A9A96" };
    // Floor patches are laid in order, each a hair above the last, so a bathroom
    // tile or a stockroom slab laid over the main floor does not fight it.
    layout.floors.forEach((f, i) => {
      const w = f.x1 - f.x0, d = f.z1 - f.z0;
      // A place's patches stand higher and further apart (./places/registry.js).
      const top = PLACE_LAYOUTS[layout.plan] ? PLACE_FLOOR + (i - layout.floors.length + 1) * 0.008 : FLOOR_TOP + i * 0.0015;
      const m = MeshBuilder.CreateBox("floor", { width: Math.max(0.1, w - 0.08), height: top, depth: Math.max(0.1, d - 0.08) }, scene);
      const c = toW((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2);
      m.position.set(c.x, top / 2, c.y); m.rotation.y = rotY;
      ctx.emit(m, `floor_${f.mat}`, FLOOR_MAT[f.mat] ?? PALETTE.interior);
    });
    yield;
    // The call address is furnished by hand (furnish.js); every other building gets its plan's pieces.
    if (!pinned.has(id)) {
      let n = 0;
      for (const [x, z, w, d, h, color, lift = 0] of furnitureFor(layout)) {
        const m = MeshBuilder.CreateBox("furn", { width: w, height: h, depth: d }, scene), c = toW(x, z);
        m.position.set(c.x, lift + h / 2, c.y); m.rotation.y = rotY;
        ctx.emit(m, `furn_${color}`, color);
        if (!lift) ctx.collide("fcol", c.x, h / 2, c.y, w, h, d, rotY);
        if ((++n & 7) === 0) yield;
      }
    }
    // The resuscitation room's equipment (./edRoom.js).
    for (const p of layout.local?.ed ? edPieces(layout.local.ed) : []) {
      const m = MeshBuilder.CreateBox("furn", { width: p.w, height: p.h, depth: p.d }, scene), c = toW(p.x, p.z);
      m.position.set(c.x, p.lift + p.h / 2, c.y); m.rotation.y = rotY;
      ctx.emit(m, `furn_${p.color}`, p.color);
      if (p.solid) ctx.collide("fcol", c.x, p.h / 2, c.y, p.w, p.h, p.d, rotY);
      yield;
    }
    // Physics bodies for the pieces that stop a walker come last, one per turn.
    for (const spec of colSpecs) {
      const c = staticBox(...spec);
      if (c) cols.push(c);
      yield;
    }
    const node = new TransformNode(`int_${id}`, scene);
    node.parent = root;
    for (const [key, list] of parts) {
      const merged = list.length > 1 ? Mesh.MergeMeshes(list, true, true, undefined, false, false) : list[0];
      if (!merged) continue;
      merged.name = `int_${id}_${key}`; merged.material = M(key); merged.parent = node; merged.isPickable = false;
      worldUVs(merged);
      yield;
    }
    hangDoors(rec, node, toW);
    built.set(id, { node, cols });
    return interiorRooms.get(id) ?? null;
  }
  function fitOut(id) {
    const it = fitOutSteps(id);
    let step;
    do { step = it.next(); } while (!step.done);
    return step.value;
  }

  // Street door leaves. They exist with the fit-out; which ones stand open is remembered.
  const streetDoors = new Map(), openDoors = new Set();
  const dropCollider = (c) => { if (c) { c.agg.dispose(); c.mesh.dispose(); } return null; };
  /** Where a leaf stands for how far open it is (d.angle, 0 to 1): swung about its hinge, or slid aside. */
  function place(d, rotY) {
    d.pivot.rotation.y = rotY + d.swing * d.angle;
    if (d.slide) { d.pivot.position.x = d.slide.from.x + d.slide.x * d.angle; d.pivot.position.z = d.slide.from.y + d.slide.y * d.angle; }
  }
  function hangDoors(rec, node, toW) {
    const { X, Z, shellDoors } = rec.layout, list = [];
    for (const [side, gaps] of Object.entries(shellDoors)) for (const [n, [g0, g1]] of gaps.entries()) {
      const alongZ = side[1] === "x", fixed = side === "px" ? X : side === "mx" ? -X : side === "pz" ? Z : -Z;
      const inward = side === "px" || side === "mz" ? -1 : 1; // every leaf swings into the building
      const double = g1 - g0 > 1.5, w = double ? (g1 - g0) / 2 : g1 - g0;
      if (rec.layout.bayDoorH && g1 - g0 >= 3) continue; // a tall vehicle door stands rolled up
      for (const [leaf, at, dir] of double ? [[0, g0, 1], [1, g1, -1]] : [[0, g0, 1]]) {
        const hinge = toW(alongZ ? fixed : at, alongZ ? at : fixed), mid = toW(alongZ ? fixed : at + dir * w / 2, alongZ ? at + dir * w / 2 : fixed);
        const pivot = new TransformNode(`door_${rec.id}_${side}${n}_${leaf}`, scene);
        pivot.parent = node;
        // The ambulance entrance slides: two glazed leaves just inside the wall, parting to the sides.
        const slides = !!rec.layout.slideDoorH && g1 - g0 >= 2.9, H = slides ? rec.layout.slideDoorH - 0.02 : 2.08;
        let home = hinge, away = hinge;
        if (slides) {
          const inside = fixed + (side === "px" || side === "pz" ? -1 : 1) * 0.13, to = at - dir * (w - 0.05);
          home = toW(alongZ ? inside : at, alongZ ? at : inside);
          away = toW(alongZ ? inside : to, alongZ ? to : inside);
        }
        pivot.position.set(home.x, 0, home.y);
        let m;
        if (slides) m = glazedLeaf(scene, pivot.name, { pivot, alongZ, dir, w, height: H, frame: M("er_door", "#9BA3A8"), glass: M("pane", PALETTE.glass) });
        else {
          m = MeshBuilder.CreateBox(`${pivot.name}_leaf`, { width: alongZ ? 0.06 : w - 0.02, height: H, depth: alongZ ? w - 0.02 : 0.06 }, scene);
          m.parent = pivot; m.position.set(alongZ ? 0 : dir * w / 2, H / 2, alongZ ? dir * w / 2 : 0);
          m.material = M("street_door", "#6E4B32");
          leverHandles(scene, pivot.name, { pivot, alongZ, dir, w, thick: 0.06, material: M("door_hardware", "#B8B5AC") });
        }
        m.metadata = { ...m.metadata, streetDoor: pivot.name };
        const open = openDoors.has(pivot.name);
        const box = { x: mid.x, y: 1.04, z: mid.y, w: alongZ ? 0.08 : w, d: alongZ ? w : 0.08, rotY: rec.rotY };
        const d = { name: pivot.name, building: rec.id, pivot, x: mid.x, z: mid.y, swing: slides ? 0 : inward * dir * (Math.PI / 2),
          slide: slides ? { from: home, x: away.x - home.x, y: away.y - home.y } : null, angle: open ? 1 : 0,
          col: null, box, block: () => staticBox(`dcol_${pivot.name}`, box.x, box.y, box.z, box.w, H, box.d, box.rotY) };
        if (!open) d.col = d.block();
        place(d, rec.rotY);
        list.push(d);
      }
    }
    streetDoors.set(rec.id, list);
  }
  const allDoors = () => [...streetDoors.values()].flat();
  /** Both leaves of a double door go together. `at`: the player on foot; false, and nothing moves, if they
   * are standing where it would shut. */
  function setDoor(name, open, at = null) {
    const stem = name.replace(/_\d$/, "_");
    const leaves = allDoors().filter((d) => d.name.startsWith(stem));
    if (!open && leaves.some((d) => inDoorway(d.box, at))) return false;
    for (const d of leaves) {
      if (open) { openDoors.add(d.name); d.col = dropCollider(d.col); } else { openDoors.delete(d.name); d.col ??= d.block(); }
    }
    return true;
  }
  const doors = {
    nearest(x, z, max = 1.8) {
      let best = null, bd = max;
      for (const d of allDoors()) { const r = Math.hypot(d.x - x, d.z - z); if (r < bd) { best = d; bd = r; } }
      return best;
    },
    set: setDoor,
    openBuilding: (id) => { fitOut(id); for (const d of streetDoors.get(id) ?? []) setDoor(d.name, true); },
    isOpen: (name) => openDoors.has(name),
    update(dt) {
      for (const d of allDoors()) {
        const want = openDoors.has(d.name) ? 1 : 0;
        if (d.angle === want) continue;
        d.angle += Math.max(-dt * 2, Math.min(dt * 2, want - d.angle)); // half a second a swing
        place(d, plans.get(d.building).rotY);
      }
    },
  };

  function releaseFitOut(id) {
    const b = built.get(id);
    if (!b) return false;
    if (b.walkUp) walkUps.delete(id);
    // Meshes and their geometry only: the toon materials are the world's, shared
    // with every other building, and disposing them here left the next fit-out
    // with no material at all (white boxes).
    for (const d of streetDoors.get(id) ?? []) d.col = dropCollider(d.col);
    streetDoors.delete(id);
    b.node.dispose(false, false);
    for (const c of b.cols) { c.agg.dispose(); c.mesh.dispose(); }
    built.delete(id);
    return true;
  }

  // Signs over the street door, so a shop can be told from a school. Only the near ones exist.
  const signs = new Map(), signMats = new Map();
  function signMaterial(text) {
    let m = signMats.get(text);
    if (m) return m;
    const tex = new DynamicTexture(`sign_${text}`, { width: 512, height: 80 }, scene, true);
    const g = tex.getContext();
    g.fillStyle = "#23303A"; g.fillRect(0, 0, 512, 80);
    g.fillStyle = "#F4F1E8"; g.textAlign = "center"; g.textBaseline = "middle";
    let size = 46;
    do { g.font = `bold ${size--}px sans-serif`; } while (g.measureText(text).width > 490 && size > 16);
    g.fillText(text, 256, 42);
    tex.update();
    m = new StandardMaterial(`signmat_${text}`, scene);
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveTexture = tex;
    signMats.set(text, m);
    return m;
  }
  function streamSigns(x, z, on = SIGN_ON) {
    for (const [id, m] of signs) {
      const rec = plans.get(id);
      if (Math.hypot(rec.pos.x - x, rec.pos.y - z) > on + (SIGN_OFF - SIGN_ON)) { m.dispose(); signs.delete(id); }
    }
    for (const rec of plansNear(x, z, on)) {
      const id = rec.id;
      if (!rec.sign || signs.has(id) || Math.hypot(rec.pos.x - x, rec.pos.y - z) >= on) continue;
      // In front of the door casing, hood and any shop fascia (./facades.js), over the door.
      const { X, Z, streetDoor: sd } = rec.layout, cos = Math.cos(rec.rotY), sin = Math.sin(rec.rotY);
      const along = sd.side === "px" || sd.side === "mx" ? Z : X, width = Math.min(along * 1.6, 4.5);
      // Over the door, kept on the wall.
      const lim = Math.max(0, along - width / 2), p = sidePoint(sd.side, X, Z, Math.max(-lim, Math.min(lim, sd.at)), 0.32);
      const m = MeshBuilder.CreatePlane(`sign_${id}`, { width, height: width * 80 / 512 }, scene);
      m.position.set(rec.pos.x + p.x * cos + p.z * sin, Math.min(3.15, rec.h - 0.45), rec.pos.y - p.x * sin + p.z * cos);
      // A plane faces -z; turn it to face out of the door's wall.
      m.rotation.y = rec.rotY + { px: -Math.PI / 2, pz: Math.PI, mx: Math.PI / 2, mz: 0 }[sd.side];
      m.material = signMaterial(rec.sign); m.parent = root; m.isPickable = false;
      signs.set(id, m);
    }
  }

  /**
   * Keep the fit-outs near (x, z) and drop the ones well behind. radius and drop
   * are apart so a building on the edge does not build and drop every few steps.
   * Loads the city's chunks first: a building's shell and colliders come with its chunk.
   * far: reach further with signs, facade trim and street things (trees, lamps, parked cars).
   */
  function streamTo(x, z, { radius = 60, drop = 95, insides = true, far = false, deferGeometry = false } = {}) {
    streamGeometry(x, z, viewDist, false, deferGeometry);
    streamColliders(x, z);
    streamSigns(x, z, far ? SIGN_FAR : SIGN_ON);
    streamDetail(x, z, far ? DETAIL_FAR : DETAIL_ON);
    streamStreet(x, z, far ? STREET_FAR : STREET_ON);
    const edge = (rec) => Math.hypot(rec.pos.x - x, rec.pos.y - z) - Math.max(rec.fp.w, rec.fp.d) / 2;
    for (const id of [...built.keys()]) if (!pinned.has(id) && !kept.has(id) && (!insides || edge(plans.get(id)) > drop)) releaseFitOut(id);
    for (const id of [...pinned, ...kept]) fitOut(id);
    if (insides) for (const rec of plansNear(x, z, radius + 60)) if (edge(rec) < radius) fitOut(rec.id);
  }
  /** The same as streamTo, in time-sliced steps, for the load before the first frame. */
  async function streamToAsync(x, z, { radius = 60, drop = 95, insides = true, far = false } = {}) {
    await streamGeometryAsync(x, z, viewDist, true);
    if (scene.isDisposed) return;
    await drainSteps(streamCollidersSteps(x, z));
    if (scene.isDisposed) return;
    streamSigns(x, z, far ? SIGN_FAR : SIGN_ON);
    streamDetail(x, z, far ? DETAIL_FAR : DETAIL_ON);
    streamStreet(x, z, far ? STREET_FAR : STREET_ON);
    const edge = (rec) => Math.hypot(rec.pos.x - x, rec.pos.y - z) - Math.max(rec.fp.w, rec.fp.d) / 2;
    for (const id of [...built.keys()]) if (!pinned.has(id) && !kept.has(id) && (!insides || edge(plans.get(id)) > drop)) releaseFitOut(id);
    for (const id of [...pinned, ...kept]) {
      await drainSteps(fitOutSteps(id));
      if (scene.isDisposed) return;
    }
    if (insides) for (const rec of plansNear(x, z, radius + 60)) {
      if (edge(rec) >= radius || built.has(rec.id)) continue;
      await drainSteps(fitOutSteps(rec.id));
      if (scene.isDisposed) return;
    }
  }

  // Buildings.
  const buildingRecords = [];
  const stairRecs = [];   // buildings with a stair, for groundAt
  const walkUpRecs = [];  // buildings whose stair is a walk-up core, likewise
  const walkUps = new Map();  // building id -> the built walk-up, while its fit-out is up
  // Thousands of short-lived boxes are made here and merged below. Keeping them out of the
  // scene list meanwhile (Babylon's asset-container switch) avoids a quadratic remove.
  for (const bld of map.buildings ?? []) {
    const node = bld.node ? nodeById.get(bld.node) : null;
    const def = BUILDING_DEFAULT[bld.type] ?? BUILDING_DEFAULT.business;
    const pos = bld.pos ?? (node ? { x: node.x + (bld.offset?.dx ?? 0), y: node.y - (bld.offset?.dy ?? 0) } : null);
    if (!pos) continue;
    const fp = bld.footprint ?? { w: def.w, d: def.d, rot: 0 };
    if (bld.type === "park") { later(pos.x, pos.y, () => buildPark(bld, pos, fp)); continue; }
    const floors = bld.floors ?? def.floors;
    const kind = bld.kind ?? bld.type;
    const station = ["emsStation", "fireStation", "station", "quarters"].includes(bld.interior ?? kind);
    const h = Math.max(floors * FLOOR_H + 0.6, station ? STATION_H : 0);
    const rec = { id: bld.id, type: bld.type, bld, pos, h, floors, sign: signText(bld), style: null, site: null };
    // Turn, footprint and plan come from where the street door can go (./doors.js), worked out
    // the first time anything asks: the walk round the neighbors is too slow to do for every
    // building at load, and each building's answer is its own, whatever order they are asked in.
    // The rectangle on the map never changes; a turned building swaps width and depth.
    let settled = null;
    const settle = () => {
      if (settled) return settled;
      const plan = planDoor({ ...bld, pos, footprint: fp, floors }, doorWorld());
      const fpT = plan && !plan.unreached ? plan.footprint : fp;
      const layout = interiorLayout(bld.interior ?? kind, fpT, floors, plan && !plan.unreached ? plan.door : null);
      return (settled = { fp: fpT, rotY: -(fpT.rot ?? 0), layout });
    };
    for (const k of ["fp", "rotY", "layout"]) Object.defineProperty(rec, k, { enumerable: true, get: () => settle()[k] });
    plans.set(bld.id, rec);
    (grid.get(cellKey(pos.x, pos.y)) ?? grid.set(cellKey(pos.x, pos.y), []).get(cellKey(pos.x, pos.y))).push(rec);
    later(pos.x, pos.y, () => buildShellSteps(rec));
    // A stair needs two floors; groundAt asks the plan only of buildings within reach.
    if (floors > 1) stairRecs.push(rec);
    // A walk-up's core is not that stair: it is the flight walkUp.js builds, which groundAt looks
    // up separately. Registered from the map's own declaration rather than from the settled layout,
    // so the plan stays lazy; a building whose footprint turned out too small to take one simply
    // never has an entry in `walkUps`, and that loop skips it.
    if ((bld.interior ?? kind) === "walkUp") walkUpRecs.push(rec);
    // The room anchors are only numbers, so they exist for every building from the start, whether
    // its fit-out is built or not; the call can place a patient in a room it has not walked into.
    interiorRooms.set(bld.id, () => {
      const { layout, rotY } = settle(), cos = Math.cos(rotY), sin = Math.sin(rotY);
      const toW = (lx, lz) => ({ x: pos.x + lx * cos + lz * sin, y: pos.y - lx * sin + lz * cos });
      const anchors = { toW, rotY, plan: layout.plan, local: { X: layout.X, Z: layout.Z, ...layout.local },
        frontDoor: toW(layout.frontDoor.x, layout.frontDoor.z) };
      for (const [name, p] of Object.entries(layout.rooms)) anchors[name] = toW(p.x, p.z);
      return anchors;
    });
    if (bld.type === "hospital") {
      // Red band and an ambulance canopy on the side facing the access node.
      later(pos.x, pos.y, () => {
        // Four strips on the outside walls: a solid slab here showed red across the whole roof.
        const { rotY, fp: f } = rec, cos = Math.cos(rotY), sin = Math.sin(rotY), X = f.w / 2 + 0.13, Z = f.d / 2 + 0.13;
        for (const [lx, lz, w, d] of [[X, 0, 0.06, 2 * Z], [-X, 0, 0.06, 2 * Z], [0, Z, 2 * X, 0.06], [0, -Z, 2 * X, 0.06]]) {
          batchBox(pos.x + lx * cos + lz * sin, h - 0.6, pos.y - lx * sin + lz * cos, w, 0.8, d, rotY, "hred", "#C8312B");
        }
      });
      // The ambulance bay: a concrete apron and a flat canopy over the spot where the ambulance stops
      // (the map's own `bay` point, the one call/transport.js sends the truck to), so the bed and the staff
      // that come out to meet it stand under cover. Visual only, no collider: the truck's stop is the
      // map's, not this canopy's.
      // A bay on the street in front of its own doors (curbside) has the facade's canopy over it
      // (./facades.js), so no apron and posts are stood in the road.
      if (bld.bay && node && !bld.curbside) {
        const bx = node.x + (bld.bay.dx ?? 0), bz = node.y - (bld.bay.dy ?? 0), { rotY } = rec, cs = Math.cos(rotY), sn = Math.sin(rotY);
        later(bx, bz, () => {
          const at = (lx, lz) => [bx + lx * cs + lz * sn, bz - lx * sn + lz * cs];
          const [px, pz] = at(0, 0);
          batchBox(px, 0.02, pz, CANOPY.along + 2, 0.05, CANOPY.across + 2, rotY, "hapron", "#8A8D91");
          batchBox(px, CANOPY.h, pz, CANOPY.along, 0.22, CANOPY.across, rotY, "hcanopy", "#D8DBDE");
          for (const sx of [1, -1]) {
            const [fx, fz] = at(sx * CANOPY.along / 2, 0);
            batchBox(fx, CANOPY.h - 0.18, fz, 0.1, 0.5, CANOPY.across + 0.1, rotY, "hred", "#C8312B");   // the red fascia at both ends
          }
          for (const sx of [1, -1]) for (const sz of [1, -1]) {
            const [qx, qz] = at(sx * (CANOPY.along / 2 - 0.3), sz * (CANOPY.across / 2 - 0.3));
            batchBox(qx, CANOPY.h / 2, qz, 0.3, CANOPY.h, 0.3, rotY, "hpost", "#B7BBC0");
          }
        });
      }
    }
    if (bld.zone === "commercial") later(pos.x, pos.y, () => apron(rec));
    // Pavement under a station's own vehicles, so they do not stand on the grass.
    if (parked && stationKinds(bld.type, bld.vehicles).length) later(pos.x, pos.y, () => {
      for (const c of stationCars(rec)) {
        const v = VEHICLE_SIZE[c.kind];
        flat(c.x, c.z, v.len + 1.4, v.w + 1.6, 0, ROAD_Y, c.yaw, "apron", PALETTE.asphalt);
      }
    });
    buildingRecords.push({ id: bld.id, type: bld.type, name: bld.name, pos, height: h, floors,
      get footprint() { return rec.fp; }, get stair() { return rec.layout.stair; }, get plan() { return rec.layout.plan; }, get rotY() { return rec.rotY; } });
  }

  if (map.region) buildGeography(map.region.geography);
  if (map.rail) buildRailTrack({ map, later, add, flatBox, colored, deferBox, roadY: ROAD_Y, palette: PALETTE }); // ../rail/railTrack.js; the trains and moving arms are railView.js

  /**
   * Geography, chunk by chunk: the ocean and the bay (always there, two planes), and per chunk
   * the pieces of beach, farmland, woodland, river, flood channel and lake that fall in it.
   * The ground stays flat: hills are data only until there is terrain.
   */
  function buildGeography(geo) {
    const sea = M("water", PALETTE.water);
    for (const [x0, z0, x1, z1] of [[-4000, -4000, 0, H + 4000], [0, -4000, W + 4000, 0]]) {
      const m = MeshBuilder.CreateGround("ocean", { width: x1 - x0, height: z1 - z0 }, scene);
      m.position.set((x0 + x1) / 2, 0.14, (z0 + z1) / 2); m.material = sea; m.parent = root; m.isPickable = false;
    }
    /** Each chunk-sized piece of a rect, handed to fn(x0, z0, x1, z1, rnd) in that chunk's job. */
    const pieces = (rect, tag, fn) => {
      const [x0, z0, x1, z1] = rect;
      for (let i = Math.floor(x0 / CHUNK); i * CHUNK < x1; i++) for (let j = Math.floor(z0 / CHUNK); j * CHUNK < z1; j++) {
        const a = Math.max(x0, i * CHUNK), b = Math.max(z0, j * CHUNK), c = Math.min(x1, (i + 1) * CHUNK), d = Math.min(z1, (j + 1) * CHUNK);
        if (c - a < 1 || d - b < 1) continue;
        later((a + c) / 2, (b + d) / 2, () => fn(a, b, c, d, seeded(hashSeed(`${tag}${i},${j}`))));
      }
    };
    // Land cover lies under the roads that cross it (LAYER_DEPTH keeps it from fighting the ground).
    const patch = (a, b, c, d, y, key, hex) => flat((a + c) / 2, (b + d) / 2, d - b, c - a, 0, y, 0, key, hex);
    for (const r of geo.beach ?? []) pieces(r, "beach", (a, b, c, d) => patch(a, b, c, d, LAND_Y, "sand", PALETTE.sand));
    // Fields in strips about 60 m wide, alternating crop and fallow. [G]
    for (const r of geo.farmland ?? []) pieces(r, "farm", (a, b, c, d) => {
      for (let x = a, k = Math.floor(a / 60); x < c; x = Math.min(c, (k + 1) * 60), k++) {
        // Laid in squares: a strip hundreds of meters long showed through the road across it.
        for (let z = b; z < d; z += FIELD_CELL) patch(x, z, Math.min(c, (k + 1) * 60), Math.min(d, z + FIELD_CELL), LAND_Y, k % 2 ? "field" : "fallow", k % 2 ? PALETTE.field : PALETTE.fallow);
      }
    });
    // Woodland: [G] about one tree to 500 m^2 (open oak woodland), at most 120 a chunk.
    for (const r of geo.woodland ?? []) pieces(r, "wood", (a, b, c, d, rnd) => {
      const n = Math.min(120, Math.round(((c - a) * (d - b)) / 500));
      for (let i = 0; i < n; i++) {
        const x = a + rnd() * (c - a), z = b + rnd() * (d - b);
        if (isWater(x, z, 4) || roads.some((r) => distToSegment(x, z, r.a, r.b) < r.width / 2 + SIDEWALK_W + 3)) continue; // [G] 3 m: a crown's reach
        tree(x, z, rnd);
      }
    });
    // Rivers and channels: water on a bank, in pieces no longer than a chunk so each loads with its ground.
    const lines = [...(geo.rivers ?? []).map((r) => [r, "water", PALETTE.water, 0.15]), ...(geo.channels ?? []).map((r) => [r, "water", PALETTE.water, 0.15])];
    for (const [r, key, hex, y] of lines) {
      const concrete = (geo.channels ?? []).includes(r);
      for (let i = 1; i < r.line.length; i++) {
        const [ax, az] = r.line[i - 1], [bx, bz] = r.line[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / (CHUNK * 0.8));
        const rotY = Math.atan2(bx - ax, bz - az);
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n, cx = ax + (bx - ax) * (t0 + t1) / 2, cz = az + (bz - az) * (t0 + t1) / 2, len = L / n + r.width;
          later(cx, cz, () => {
            flat(cx, cz, len, r.width, 0, y, rotY, key, hex);
            // A flood channel is a concrete trough; a river has a muddy bank either side.
            flat(cx, cz, len, r.width + (concrete ? 8 : 14), 0, 0.1, rotY, concrete ? "channel" : "bank", concrete ? PALETTE.channel : PALETTE.bank);
          });
        }
      }
    }
    // A lake is wider than the view distance can be, so hung on one chunk it vanished from its own shore.
    for (const l of geo.lakes ?? []) {
      for (const [id, r, y, key, hex] of [[l.id, l.r, 0.15, "water", PALETTE.water], [`${l.id}_shore`, l.r + 12, 0.1, "bank", PALETTE.bank]]) {
        const disc = MeshBuilder.CreateDisc(id, { radius: r, tessellation: 48, sideOrientation: Mesh.DOUBLESIDE }, scene);
        disc.rotation.x = Math.PI / 2; disc.position.set(l.c[0], y, l.c[1]);
        disc.material = M(key, hex); disc.parent = root; disc.isPickable = false;
        worldUVs(disc);
      }
    }
  }
  /** A park or woodland tree, built with its chunk and lighter than a street's: seen from far off. */
  function plantTree(x, z, rnd) {
    const kind = ["maple", "maple", "zelkova", "pear", "pine"][Math.floor(rnd() * 5)];
    colored.add(treePieces(kind, rnd, { s: 0.85 + rnd() * 0.4, lod: true }), { x, y: z }, rnd() * Math.PI * 2);
    deferBox("scol_tree", x, 1, z, 0.35, 2, 0.35, 0);
  }
  function tree(x, z, rnd) {
    if (!inBuilding(x, z, 1.5 + rnd() * 1.5)) plantTree(x, z, rnd);
  }

  /** Merge what the jobs just made, per material and tile, to keep draw calls low. */
  function* flushSteps() {
    const out = [];
    // Take what is already batched now: a deferred caller can yield between the merges below
    // without a later chunk's pieces landing in this one's tiles.
    const pendingBuckets = [...buckets]; buckets.clear();
    for (const [bucket, list] of pendingBuckets) {
      const key = bucket.split("|")[0];
      // A lone mesh is merged too: one made while the scene's entity list was blocked was drawn
      // under the ground plane however high it stood (seen with the river pieces).
      const merged = Mesh.MergeMeshes(list, true, true, undefined, false, false);
      if (merged) { merged.name = `merged_${key}`; merged.parent = root; merged.material = M(key); merged.isPickable = false; worldUVs(merged); out.push(merged); }
      yield;
    }
    const pendingBoxes = [...boxes]; boxes.clear();
    for (const [bucket, b] of pendingBoxes) {
      const mesh = new Mesh(`merged_${bucket}`, scene);
      const data = new VertexData();
      data.positions = new Float32Array(b.positions); data.normals = new Float32Array(b.normals); data.indices = new Uint32Array(b.indices);
      data.applyToMesh(mesh);
      mesh.material = M(b.key, b.hex); mesh.parent = root; mesh.isPickable = false;
      worldUVs(mesh);
      out.push(mesh);
      yield;
    }
    const pendingColored = [...colored.lists]; colored.lists.clear();
    out.push(...(yield* meshesFromSteps(pendingColored, "merged")));
    const tiles = [];
    for (const mesh of out) {
      mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix();
      const bb = mesh.getBoundingInfo().boundingBox;
      tiles.push({ mesh, x: bb.centerWorld.x, z: bb.centerWorld.z, r: Math.hypot(bb.extendSizeWorld.x, bb.extendSizeWorld.z) });
      yield;
    }
    return tiles;
  }
  function* buildChunkSteps(c) {
    registering = !c.seen; building = c; c.owned = []; c.onDrop = [];
    for (const [job, late] of c.jobs) {
      if (late) continue;
      // A job may be a plain function (one step) or a generator (one step per yielded piece, so a
      // big building or park is built across several turns of the event loop).
      let steps;
      scene._blockEntityCollection = true;
      try { steps = job(); } finally { scene._blockEntityCollection = false; }
      if (!steps || typeof steps.next !== "function") { yield; continue; }
      let step;
      scene._blockEntityCollection = true;
      try { step = steps.next(); } finally { scene._blockEntityCollection = false; }
      while (!step.done) {
        yield;
        scene._blockEntityCollection = true;
        try { step = steps.next(); } finally { scene._blockEntityCollection = false; }
      }
    }
    // (jobs are generators: one yield is one turn of this generator)
    c.tiles = yield* flushSteps();
    for (const [job, late] of c.jobs) {
      if (!late) continue;
      job();
      yield;
    }
    registering = false; building = null; c.seen = true;
    for (const t of c.tiles) t.mesh.setEnabled(c.visible ?? true);
    live.add(c);
  }
  function buildChunk(c) {
    const it = buildChunkSteps(c);
    while (!it.next().done);
  }
  /** Run a generator of steps, giving the event loop a turn whenever `budgetMs` has passed. */
  async function drainSteps(steps, budgetMs = 8) {
    let since = performance.now();
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
      if (performance.now() - since >= budgetMs) {
        await nextTurn();
        since = performance.now();
      }
    }
  }
  function dropChunk(c) {
    for (const t of c.tiles) t.mesh.dispose(false, false);
    for (const n of c.owned) n.dispose(false, false);
    for (const f of c.onDrop) f();
    c.tiles = null; c.owned = []; c.onDrop = [];
    live.delete(c);
  }
  const edgeDist = (c, x, z) => Math.hypot(Math.max(0, Math.abs((c.i + 0.5) * CHUNK - x) - CHUNK / 2), Math.max(0, Math.abs((c.j + 0.5) * CHUNK - z) - CHUNK / 2));
  let viewDist = 300;
  /** The chunks in reach of (x, z) that are not built, each with its distance, nearest first. */
  function wanted(x, z, dist) {
    const reach = dist + GEO_MARGIN, n = Math.ceil(reach / CHUNK) + 1, ci = Math.floor(x / CHUNK), cj = Math.floor(z / CHUNK);
    const want = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const c = chunks.get(`${i},${j}`);
      if (c && !c.tiles && edgeDist(c, x, z) < reach) want.push([edgeDist(c, x, z), c]);
    }
    return want.sort((p, q) => p[0] - q[0]);
  }
  /**
   * Build the chunks within the view distance of (x, z) and drop those well past it. Those
   * inside the collider ring are built now; the rest a few per pass, nearest first. all: no limit.
   */
  // Chunks wanted by the running game are built in the background, one piece at a time, so a
  // new square at the edge of the view never lands as one long task in a rendered frame.
  const chunkQueue = [];
  let pumpingChunks = false;
  async function pumpChunks() {
    if (pumpingChunks) return;
    pumpingChunks = true;
    try {
      while (chunkQueue.length && !scene.isDisposed) {
        const c = chunkQueue.shift();
        if (!c.tiles) await drainSteps(buildChunkSteps(c));
        await nextTurn();
      }
    } finally { pumpingChunks = false; }
  }
  function queueChunk(c) {
    if (!c.tiles && !chunkQueue.includes(c)) chunkQueue.push(c);
    pumpChunks();
  }
  function streamGeometry(x, z, dist = viewDist, all = false, defer = false) {
    viewDist = dist;
    for (const c of [...live]) if (edgeDist(c, x, z) > dist + GEO_DROP) dropChunk(c);
    let spare = GEO_PER_PASS;
    for (const [d, c] of wanted(x, z, dist)) {
      const take = all || d < COL_OFF || spare-- > 0;
      if (!take) continue;
      if (defer && !all) queueChunk(c);
      else buildChunk(c);
    }
  }
  async function streamGeometryAsync(x, z, dist = viewDist, all = true) {
    viewDist = dist;
    for (const c of [...live]) if (edgeDist(c, x, z) > dist + GEO_DROP) dropChunk(c);
    let spare = GEO_PER_PASS;
    for (const [d, c] of wanted(x, z, dist)) {
      const take = all || d < COL_OFF || spare-- > 0;
      if (!take) continue;
      if (!c.tiles) await drainSteps(buildChunkSteps(c));
      if (scene.isDisposed) return;
      await nextTurn();
    }
  }

  /**
   * Draw the tiles within `dist` of (x, z), and load and drop chunks. Distance is the only
   * test: hiding what was off a call's route made blocks blink in and out as it was driven.
   */
  function setVisible(x, z, dist, defer = false) {
    streamGeometry(x, z, dist, false, defer);
    for (const c of live) for (const t of c.tiles) t.mesh.setEnabled(Math.hypot(t.x - x, t.z - z) - t.r < dist);
    // The live lenses are outside the tiles, so they are hidden with them by distance.
    for (const s of signals) {
      const shown = Math.hypot(s.x - x, s.z - z) < dist;
      if (s.shown !== shown) { s.shown = shown; showSignal(s); }
    }
  }

  /** Advance signals to time t (s). Returns nothing; read `signals` for state. */
  function update(t) {
    for (const s of signals) {
      const st = signalState(t, s.offset);
      let changed = false;
      for (const h of s.heads) {
        const aspect = h.group === st.phase ? st.aspect : "red";
        if (h.aspect === aspect) continue;
        h.aspect = aspect; changed = true;
      }
      if (changed) showSignal(s);
    }
  }

  const raised = []; // floors standing on the ground outside a building (./places/): (x, z) -> height or null
  /**
   * Height of a stair under (x, z) for feet at `feet`, or null. The camera collider cannot climb
   * steps and would slide back down a ramp, so the on-foot player is lifted onto this surface.
   */
  function groundAt(x, z, feet) {
    for (const fn of raised) { const y = fn(x, z); if (y !== null) return y; }
    for (const rec of walkUpRecs) {
      const dx = x - rec.pos.x, dz = z - rec.pos.y;
      if (Math.abs(dx) > 80 || Math.abs(dz) > 80) continue;
      const api = walkUps.get(rec.id);
      if (!api) continue;
      const cos = Math.cos(rec.rotY), sin = Math.sin(rec.rotY);
      const y = api.groundAt(dx * cos - dz * sin, dx * sin + dz * cos, feet);
      if (y !== null) return y;
    }
    for (const rec of stairRecs) {
      const dx = x - rec.pos.x, dz = z - rec.pos.y;
      if (Math.abs(dx) > 80 || Math.abs(dz) > 80) continue;
      if (!rec.layout.stair) continue;
      const cos = Math.cos(rec.rotY), sin = Math.sin(rec.rotY);
      const y = stairSurface(rec.layout.stair, dx * cos - dz * sin, dx * sin + dz * cos, feet);
      if (y !== null) return y;
    }
    return null;
  }

  const station = map.station ? nodeById.get(map.station) : map.nodes[0];
  // The first chunks, round the station, before the first frame. Built in one go they held the page
  // for seconds, so with `defer` the caller awaits prime(), which gives the browser a turn between them.
  if (station && !defer) streamGeometry(station.x, station.y, preload, true);
  if (station && !defer && preload > 0) streamStreet(station.x, station.y, Math.min(preload, STREET_ON), true);
  async function prime() {
    if (!station) return;
    viewDist = preload;
    // Each chunk is built as a series of small steps (one job, one merge, one material list at a
    // time), and the event loop gets a turn whenever a step budget runs out. The loading screen
    // keeps painting and the count keeps moving between chunks.
    for (const [, c] of wanted(station.x, station.y, preload)) {
      if (scene.isDisposed) return;
      if (!c.tiles) await drainSteps(buildChunkSteps(c));
      await nextTurn();
    }
    if (preload <= 0) return;
    const dist = Math.min(preload, STREET_ON);
    // Street cells, nearest first, one cell at a time and each in steps.
    for (const [, i, j] of wantedStreet(station.x, station.y, dist)) {
      if (scene.isDisposed) return;
      if (!scells.has(`${i},${j}`)) await drainSteps(buildStreetSteps(i, j));
      const cell = scells.get(`${i},${j}`);
      if (cell && !cell.cols && cellEdge(i, j, station.x, station.y) <= STREET_COL_ON) await drainSteps(solidifySteps(cell, true));
      await nextTurn();
    }
    if (scene.isDisposed) return;
    streamStreet(station.x, station.y, dist);
    await nextTurn();
    // Facade trim in the solid ring round the station: solids must stand before anyone walks there,
    // so build it now in small steps instead of all at once on the first frame.
    for (const [, i, j] of wantedDetail(station.x, station.y, DETAIL_NOW)) {
      if (scene.isDisposed) return;
      if (!dcells.has(`${i},${j}`)) await drainSteps(buildDetailSteps(i, j));
      await nextTurn();
    }
  }
  return { knock, root, prime, bounds: map.bounds, roads, signals, stops, buildings: buildingRecords, inBuilding, groundAt, addGround: (fn) => raised.push(fn), pavementAt, update, setVisible, station, nodeById, rooms: interiorRooms, soundZoneAt,
    // Which buildings are furnished right now, and who decides.
    doors,
    /** The built walk-up in a building, while its fit-out is up: its doors, props and stairs. */
    walkUp: (id) => walkUps.get(id) ?? null,
    // The loaded pieces of the city. load(x, z, dist) builds every chunk in reach at once (checks, screenshots).
    chunks: {
      get live() { return live.size; }, get total() { return chunks.size; }, size: CHUNK,
      load: (x, z, dist = viewDist) => streamGeometry(x, z, dist, true),
      // Build the chunks round a spot without moving the view, so pavementAt answers there before
      // anyone is stood on it. A road piece is filed under its middle, up to 60 m away.
      settle: (x, z, reach = 100) => { for (const c of chunks.values()) if (!c.tiles && edgeDist(c, x, z) < reach) buildChunk(c); },
      // The same, in steps, for callers that can await it during the load.
      settleAsync: async (x, z, reach = 100) => {
        for (const c of chunks.values()) {
          if (c.tiles || edgeDist(c, x, z) >= reach) continue;
          await drainSteps(buildChunkSteps(c));
          if (scene.isDisposed) return;
          await nextTurn();
        }
      },
      isLoaded: (x, z) => !!chunks.get(`${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`)?.tiles,
    },
    // Facade detail near the player. load(x, z, dist) builds every cell in reach at once (checks, pictures).
    detail: {
      get cells() { return dcells.size; },
      get vertices() { let n = 0; for (const c of dcells.values()) n += c.vertices; return n; },
      load: (x, z, dist = DETAIL_ON) => streamDetail(x, z, dist, true),
      record: (id) => plans.get(id) ?? null,
      styleOf: (id) => (plans.get(id) ? styleFor(plans.get(id)) : null),
      siteOf: (id) => (plans.get(id) ? siteFor(plans.get(id)) : null),
    },
    // What stands along the streets near the player. load(x, z, dist) builds every cell in reach at once.
    street: {
      get version() { return streetVersion; },
      get cells() { return scells.size; },
      get props() { let n = 0; for (const c of scells.values()) n += c.props; return n; },
      cars: () => [...scells.values()].flatMap((c) => c.cars),
      load: (x, z, dist = STREET_ON) => streamStreet(x, z, dist, true),
    },
    streamGeometryAsync,
    interiors: {
      ensure: (id) => fitOut(id),
      ensureAsync: async (id) => { await drainSteps(fitOutSteps(id)); },
      release: (id) => (pinned.has(id) || kept.has(id) ? false : releaseFitOut(id)),
      keep: (id) => { kept.add(id); return fitOut(id); },
      keepAsync: async (id) => { kept.add(id); await drainSteps(fitOutSteps(id)); },
      // A place's call draws its own furniture, so a fit-out already up with the plain pieces is redone.
      pin: (id) => { pinned.add(id); if (PLACE_LAYOUTS[plans.get(id)?.layout.plan]) releaseFitOut(id); return fitOut(id); },
      pinAsync: async (id) => { pinned.add(id); if (PLACE_LAYOUTS[plans.get(id)?.layout.plan]) releaseFitOut(id); await drainSteps(fitOutSteps(id)); },
      unpin: (id) => pinned.delete(id),
      streamTo,
      streamToAsync,
      get active() { return [...built.keys()]; },
      get pinned() { return [...pinned]; },
    } };
}
