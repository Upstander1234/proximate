// traffic.js: police traffic control at a scene. When a patrol unit is on scene at a collision, a
// fire, or anything reported as blocking or fouling the road, the officer shuts the block in front
// of the address after a short setup. The closure is posted into the shared incident state
// (../../incident/domains/roads.js) and said on the radio, so every route that goes through the
// dispatch core's geo (new trips, coverage, hospital times) leaves by another street. The block
// opens again when the last police unit clears or the incident closes.
//
// A closure is refused if it would cut the address off from a station or county line that could
// reach it before: blocking the block is not walling off the scene.
//
// attachTrafficControl(dispatch, { rng, pace, saved }) -> { step(t), status(incidentId), save(), dispose() }
import { bothWays } from "../../incident/domains/roads.js";

const SETUP_S = [25, 45]; // [G] stop the car, set cones, get the block shut
const CLOSE_TYPES = new Set(["mvc", "fire"]);
// [G] reported hazards that put the road itself in question (a hazard text, as a caller described it).
const CLOSE_HAZARDS = /traffic|road|highway|crash|collision|debris|wire|fuel|gas|hazmat|spill/i;

const words = (v) => (Array.isArray(v) ? v.join(" ") : String(v ?? ""));

/** Does this incident call for police to close the street? Reads what was reported only. */
export function needsTraffic(call) {
  if (!call) return false;
  return CLOSE_TYPES.has(call.type) || CLOSE_HAZARDS.test(words(call.reported?.hazards?.value));
}

export function attachTrafficControl(dispatch, { rng = Math.random, pace = 1, saved = null } = {}) {
  const map = dispatch.map;
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const touching = new Map(); // node id -> the edges that meet it
  for (const e of map.edges) {
    (touching.get(e.from) ?? touching.set(e.from, []).get(e.from)).push(e);
    (touching.get(e.to) ?? touching.set(e.to, []).get(e.to)).push(e);
  }
  const pending = new Map();  // incident id -> a closure the officer is setting up
  const closures = new Map(); // incident id -> the block this incident has shut
  const refused = new Set();  // incident ids where the block could not be shut without cutting the scene off
  let now = saved?.now ?? dispatch.time;

  const between = ([a, b]) => a + rng() * (b - a);
  const nameOf = (incidentId) => dispatch.placeOf(dispatch.incidentById(incidentId)?.address)?.name ?? "the scene";

  // The street the address fronts: the block from its nearest road node whose middle is nearest.
  function frontEdge(place) {
    const node = nodes.get(place.node);
    if (!node) return null;
    let best = null, bd = Infinity;
    const seen = new Set();
    for (const e of touching.get(node.id) ?? []) {
      const other = e.from === node.id ? e.to : e.from;
      if (seen.has(other)) continue;
      seen.add(other);
      const b = nodes.get(other);
      if (!b) continue;
      const d = Math.hypot((node.x + b.x) / 2 - place.x, (node.y + b.y) / 2 - place.y);
      if (d < bd || (d === bd && best && e.id < best.id)) { bd = d; best = e; }
    }
    return best;
  }

  /** Can each station (and county line) that could reach the address still reach it? */
  function reachable(address) {
    const homes = new Set(dispatch.units().filter((u) => !u.mutualAid).map((u) => u.home));
    for (const c of dispatch.geo.countyLines) homes.add(c);
    const out = {};
    for (const h of homes) {
      const p = dispatch.placeOf(h);
      out[h] = !!p && !!dispatch.geo.plan(p, address);
    }
    return out;
  }

  function closeBlock(p, t) {
    const call = dispatch.incidentById(p.incident);
    if (!call || call.address == null || call.status === "cleared" || call.status === "closed") return true;
    const place = dispatch.placeOf(call.address);
    const edge = place && frontEdge(place);
    if (!edge) return false;
    const before = reachable(call.address), by = `traffic:${p.incident}`;
    const shut = bothWays(map, edge.id).filter((e) => dispatch.incident.post("road.closed", { edge: e, by }, t));
    const after = reachable(call.address);
    // Somewhere must still get in, and nobody who could get in before may be shut out now.
    const open = Object.keys(after).some((h) => after[h]) && Object.keys(before).every((h) => !before[h] || after[h]);
    if (!shut.length || !open) {
      for (const e of shut) dispatch.incident.post("road.opened", { edge: e, by }, t);
      return false;
    }
    closures.set(p.incident, { incident: p.incident, unit: p.unit, by, edges: shut, closedAt: t });
    dispatch.radio({ from: p.unit, kind: "status", incident: p.incident, text: `Traffic control set up at ${nameOf(p.incident)}. The street is closed.` }, t);
    return true;
  }

  function openBlock(c, t) {
    closures.delete(c.incident);
    for (const e of c.edges) dispatch.incident.post("road.opened", { edge: e, by: c.by }, t);
    dispatch.radio({ from: c.unit, kind: "status", incident: c.incident, text: `Traffic control released at ${nameOf(c.incident)}. The street is open.` }, t);
  }

  function step(t) {
    now = Math.max(now, t);
    for (const [id, p] of [...pending]) {
      if (p.at > now) continue;
      pending.delete(id);
      if (!closeBlock(p, now)) refused.add(id);
    }
    const data = dispatch.incident.read("dispatch"), units = dispatch.incident.read("unit").byId;
    // A patrol officer on scene at an incident that needs the street shut starts setting up. Checked
    // every step, so a hazard reported after the officer arrived still gets the road closed.
    for (const [unit, id] of Object.entries(data.assigned)) {
      if (pending.has(id) || closures.has(id) || refused.has(id) || data.roster[unit]?.agency !== "police" || units[unit]?.status !== "onscene") continue;
      const call = dispatch.incidentById(id);
      if (!needsTraffic(call) || call.address == null) continue;
      pending.set(id, { incident: id, unit, at: now + between(SETUP_S) * pace });
    }
    // An officer still assigned to the incident is still holding the block.
    for (const c of [...closures.values()]) {
      const call = dispatch.incidentById(c.incident);
      const policeOn = Object.entries(data.assigned).some(([u, inc]) => inc === c.incident && data.roster[u]?.agency === "police");
      if (!call || call.status === "cleared" || call.status === "closed" || !policeOn) openBlock(c, now);
    }
  }

  /** The block this incident has shut, or is setting up, or null. */
  function status(incidentId) {
    const c = closures.get(incidentId), p = pending.get(incidentId);
    if (c) return { closed: true, edges: [...c.edges], by: c.by, unit: c.unit, closedAt: c.closedAt };
    return p ? { closed: false, dueAt: p.at, unit: p.unit } : null;
  }

  if (saved) {
    for (const p of saved.pending) pending.set(p.incident, structuredClone(p));
    for (const c of saved.closures) closures.set(c.incident, structuredClone(c));
    for (const id of saved.refused) refused.add(id);
  }
  const save = () => structuredClone({ now, pending: [...pending.values()], closures: [...closures.values()], refused: [...refused] });

  return {
    step, status, save,
    dispose() { pending.clear(); closures.clear(); refused.clear(); },
  };
}
