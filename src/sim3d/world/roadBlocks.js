// roadBlocks.js: barricades for closed roads. Pure numbers, no Babylon. The incident's road state
// (../../incident/domains/roads.js) says which directed edges are shut and who shut them; this
// module turns that into rows of striped barricades across the shut road where traffic would enter
// it, and puts a burning building's own street under closure while it burns.
//
// Road geometry is read the way world/buildWorld.js draws the roads (hydrants.js roadRuns), so a
// row stands on the asphalt between the kerbs, set in from the junction, with its face and its
// ROAD CLOSED board toward the traffic it stops. Nothing here decides what is closed: it only
// marks the edges the incident already holds.
import { roadRuns } from "./hydrants.js";
import { bothWays } from "../../incident/domains/roads.js";

// [G] How far inside the trimmed end of the block a barricade row stands, clear of the junction.
export const BLOCK_INSET_M = 2.2;
// [G] Road left clear at each kerb so the row sits in the travel lanes.
export const KERB_CLEAR_M = 0.5;
// [A] A Type III barricade unit is 8 ft (2.4 m) wide.
export const BARRICADE_UNIT_M = 2.4;
/** [G] The colors of the striped rails, the steel frame, the reflectors and the sign board. */
export const BARRICADE_COLORS = { orange: "#E8641A", white: "#F2EFE6", steel: "#3E444B", amber: "#FFB020" };

/** The undirected road run a directed edge id lies on, and whether the edge runs with it. */
export function edgeRun(map, edgeId, runs = roadRuns(map)) {
  const e = (map.edges ?? []).find((x) => x.id === edgeId);
  if (!e) return null;
  const run = runs.find((q) => (q.e.from === e.from && q.e.to === e.to) || (q.e.from === e.to && q.e.to === e.from));
  return run ? { run, edge: e, forward: e.from === run.a.id } : null;
}

/**
 * Barricade rows for a set of closed directed edge ids: [{ id, road, edge, from, to, end, x, y,
 * rotY, width, cover, units, lenM, face }] in map coordinates. `rotY` turns the row's local +z
 * (its face, the way the board looks) toward the approaching traffic, so it goes to detailMesh.add.
 * A row stands at the closed end of a block unless every road out of that junction is closed.
 */
export function planRoadBlocks(map, closed = []) {
  const shut = closed instanceof Set ? closed : new Set(closed ?? []);
  if (!shut.size) return [];
  const runs = roadRuns(map);
  const outEdge = new Map(); // "from>to" -> directed edge
  for (const e of map.edges ?? []) outEdge.set(`${e.from}>${e.to}`, e);
  const atNode = new Map(); // node id -> the undirected runs that meet it
  for (const r of runs) for (const n of [r.a, r.b]) (atNode.get(n.id) ?? atNode.set(n.id, []).get(n.id)).push(r);
  const specs = [];
  for (const r of runs) {
    const road = `${r.e.from}|${r.e.to}`;
    // End "a" is entered from node a (the edge a>to); end "b" is entered from node b.
    for (const [end, from, to] of [["a", r.a.id, r.b.id], ["b", r.b.id, r.a.id]]) {
      const e = outEdge.get(`${from}>${to}`);
      if (!e || !shut.has(e.id)) continue;
      // Nobody can drive in if every road out of this junction is closed, so no row is needed.
      const out = atNode.get(from) ?? [];
      const sealed = out.length > 0 && out.every((q) => {
        const other = q.a.id === from ? q.b.id : q.a.id;
        const x = outEdge.get(`${from}>${other}`);
        return x && shut.has(x.id);
      });
      if (sealed) continue;
      const mid = (r.s0 + r.s1) / 2;
      const s = end === "a" ? Math.min(r.s0 + BLOCK_INSET_M, mid) : Math.max(r.s1 - BLOCK_INSET_M, mid);
      // Face the traffic coming from this end: back toward the junction it enters by.
      const fx = end === "a" ? -r.ux : r.ux, fy = end === "a" ? -r.uy : r.uy;
      const cover = Math.max(1.0, r.width - 2 * KERB_CLEAR_M);
      specs.push({
        id: `${road}@${end}`, road, edge: e.id, from, to, end,
        x: r.a.x + r.ux * s, y: r.a.y + r.uy * s, rotY: Math.atan2(fx, fy),
        width: r.width, cover, units: Math.max(1, Math.ceil(cover / BARRICADE_UNIT_M)), lenM: cover, face: { x: fx, y: fy },
      });
    }
  }
  return specs;
}

/** The size and height of a row's ROAD CLOSED board, shared by the pieces and the sign plane. */
export function signOf(spec) {
  return { w: Math.min(2.6, Math.max(1.0, spec.cover - 0.4)) - 0.12, h: 0.56, y: 1.54 };
}

/**
 * The pieces of one barricade row for detailMesh.add: three orange and white striped rails on a
 * steel frame with a foot at every unit joint, amber reflectors on the top rail, and a white sign
 * board above it, all in the row's own frame (x across the road, y up, +z toward the traffic).
 */
export function barricadePieces(spec) {
  const { cover, units } = spec;
  const { orange, white, steel, amber } = BARRICADE_COLORS;
  const w = cover / units, pieces = [];
  const rails = [0.42, 0.76, 1.10], railH = 0.17, railD = 0.035;
  const stripe = w / 8; // [G] eight stripes to a unit, so a 2.4 m unit has 0.3 m stripes
  for (let u = 0; u < units; u++) {
    const x0 = -cover / 2 + u * w;
    for (const yc of rails) for (let j = 0; j < 8; j++) {
      const a = x0 + j * stripe;
      pieces.push({ k: "roadblock", c: (u * 8 + j) % 2 ? white : orange, b: [a + 0.004, a + stripe - 0.004, yc - railH / 2, yc + railH / 2, -railD, railD] });
    }
    // Amber reflectors at both ends of the unit's top rail, on the face toward the traffic.
    for (const rx of [x0 + 0.12, x0 + w - 0.24]) pieces.push({ k: "roadblock", c: amber, b: [rx, rx + 0.12, 1.04, 1.16, railD, railD + 0.012] });
  }
  // Steel uprights with a foot pad, at each end and joint of the row.
  for (let i = 0; i <= units; i++) {
    const px = -cover / 2 + i * w, hw = 0.05;
    pieces.push({ k: "roadblock", c: steel, b: [px - hw, px + hw, 0.06, 1.30, -0.045, 0.045] });
    pieces.push({ k: "roadblock", c: steel, b: [px - hw - 0.02, px + hw + 0.02, 0, 0.06, -0.42, 0.42] });
  }
  // The sign board and the lamp housing on top of it.
  const sw = signOf(spec).w + 0.12;
  pieces.push({ k: "roadblock", c: white, b: [-sw / 2, sw / 2, 1.22, 1.86, -0.035, 0.035] });
  pieces.push({ k: "roadblock", c: steel, b: [-0.07, 0.07, 1.86, 1.94, -0.06, 0.06] });
  return pieces;
}

function streetIndex(map) {
  const nodes = new Map((map.nodes ?? []).map((n) => [n.id, n]));
  const touching = new Map(); // node id -> the directed edges that meet it
  for (const e of map.edges ?? []) for (const id of [e.from, e.to]) {
    if (!nodes.has(id)) continue;
    (touching.get(id) ?? touching.set(id, []).get(id)).push(e);
  }
  return { nodes, touching };
}

/** The street a place fronts: the edge at its nearest road node whose middle is nearest the place. */
export function frontEdge(map, place, idx = streetIndex(map)) {
  if (!place || place.node == null) return null;
  const node = idx.nodes.get(place.node);
  if (!node) return null;
  let best = null, bd = Infinity;
  const seen = new Set();
  for (const e of idx.touching.get(node.id) ?? []) {
    const other = e.from === node.id ? e.to : e.from;
    if (other === node.id || seen.has(other)) continue;
    seen.add(other);
    const b = idx.nodes.get(other);
    if (!b) continue;
    const d = Math.hypot((node.x + b.x) / 2 - place.x, (node.y + b.y) / 2 - place.y);
    if (d < bd || (d === bd && best && e.id < best.id)) { bd = d; best = e; }
  }
  return best;
}

/** Both directed edges of the street a place fronts (the same rule as police traffic control). */
export function frontEdges(map, place, idx = streetIndex(map)) {
  const e = frontEdge(map, place, idx);
  return e ? bothWays(map, e.id) : [];
}

/** A building as a place for frontEdges: { ...building, x, y }, or null when the map has none. */
export function buildingPlace(map, id, nodes = new Map((map.nodes ?? []).map((n) => [n.id, n]))) {
  const b = (map.buildings ?? []).find((x) => x.id === id);
  if (!b) return null;
  const n = nodes.get(b.node);
  const p = b.pos ?? (n ? { x: n.x + (b.offset?.dx ?? 0), y: n.y - (b.offset?.dy ?? 0) } : null);
  return p ? { ...b, x: p.x, y: p.y } : null;
}

/**
 * Keep a burning building's street closed while the fire is on: a fire that starts closes both
 * ways of the block its address fronts, under the cause "fire:<fire id>", and the fire going out
 * releases only that cause (another cause, such as police traffic control, still holds the road).
 * Fires already alight when this is attached are closed at once. Returns { dispose() }.
 */
export function watchFireClosures(incident, map, { by = "fire" } = {}) {
  const idx = streetIndex(map);
  const held = new Map(); // fire id -> { cause, edges }
  function closeFor(fire, t) {
    if (!fire?.id || held.has(fire.id)) return;
    const place = buildingPlace(map, fire.at, idx.nodes);
    const edges = place ? frontEdges(map, place, idx) : [];
    if (!edges.length) return;
    const cause = `${by}:${fire.id}`, shut = [];
    for (const edge of edges) if (incident.post("road.closed", { edge, by: cause }, t)) shut.push(edge);
    held.set(fire.id, { cause, edges });
  }
  const offStarted = incident.on("fire.started", (e) => closeFor(e.fact, e.t));
  const offOut = incident.on("fire.out", (e) => {
    const h = held.get(e.fact.id);
    if (!h) return;
    held.delete(e.fact.id);
    for (const edge of h.edges) incident.post("road.opened", { edge, by: h.cause }, e.t);
  });
  const at = incident.log?.at(-1)?.t ?? 0;
  for (const f of Object.values(incident.read("fire").byId)) if (!f.out) closeFor(f, at);
  return {
    dispose() { offStarted(); offOut(); held.clear(); },
    /** The fires holding a closure: [{ fire, cause, edges }]. */
    status: () => [...held].map(([fire, h]) => ({ fire, ...h })),
  };
}
