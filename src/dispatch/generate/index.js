// generate/: calls that come out of the city, rung into the dispatch core.
// attachGenerator(dispatch, opts) -> { step(t), spawn(t) -> call id or null, dispose() }.
//   rng        () -> [0, 1)
//   pace       multiplies the real call rate of a city this size [G]
//   startHour  the time of day at sim time 0
//   weather    a kind from sim3d/render/weatherTable.js, or a function returning one
//   firstAtS   when the first call of the shift rings
import { mulberry32 } from "../../mapGraph.js";
import { createCallSource, drawCall, watchWorld } from "./calls.js";
import { situationOf } from "./situation.js";

const MAX_RINGING = 6; // [G] lines: past this nobody new gets through

export function attachGenerator(dispatch, { rng = Math.random, pace = 4, startHour = 14, weather = "clear", firstAtS = 3 } = {}) {
  const map = dispatch.map;
  const seed = Math.floor(rng() * 2 ** 31);
  const own = mulberry32(seed + 1);
  const source = createCallSource(map, { seed, pace, startS: firstAtS });
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const buildings = map.buildings.filter((b) => b.pos || nodes.has(b.node));
  const hourAt = (t) => (startHour + t / 3600) % 24;
  const weatherNow = () => (typeof weather === "function" ? weather() : weather);
  let first = false;

  // A call in the road is sent to the address nearest to it.
  function addressFor(call) {
    if (call.at) return call.at;
    const n = nodes.get(call.node);
    let best = null, bd = Infinity;
    for (const b of buildings) {
      const p = b.pos ?? nodes.get(b.node), d = Math.hypot(p.x - n.x, p.y - n.y);
      if (d < bd) { bd = d; best = b; }
    }
    return best.id;
  }

  /** The calls still being worked, as calls.js wants them. */
  function open() {
    const seen = new Map();
    const add = (id) => {
      const s = dispatch.truth(id);
      if (s && !seen.has(id)) seen.set(id, { id, scen: s.scen, nature: s.nature, at: s.at, node: s.node, onRoad: !!s.landmark, address: s.landmark, place: s.place, truth: { patients: s.patients }, duplicateOf: s.duplicateOf });
    };
    for (const c of dispatch.calls({ open: true })) add(c.id);
    for (const i of dispatch.incidents({ open: true })) for (const c of i.calls) add(c);
    return [...seen.values()];
  }

  function ring(call, t) {
    if (dispatch.calls({ open: true }).filter((c) => c.state === "ringing").length >= MAX_RINGING) return null;
    let situation;
    if (call.duplicateOf) {
      // The same thing seen by somebody else: same scene and patient, another phone.
      const first = dispatch.truth(call.duplicateOf);
      if (!first) return null;
      const again = situationOf({ ...call, truth: { patients: first.patients } }, { building: first.at, point: dispatch.placeOf(first.at), rng: own });
      situation = { ...again, patient: first.patient, caller: { ...again.caller, relation: "bystander" }, duplicateOf: call.duplicateOf };
    } else {
      const building = addressFor(call);
      situation = situationOf(call, { building, point: dispatch.placeOf(building), rng: own });
    }
    return dispatch.ring({ ...situation, nature: call.nature, node: call.node }, { t });
  }

  /** Ring one call now, whatever the stream is doing. */
  function spawn(t) {
    const busy = new Set(open().flatMap((c) => [c.scen, c.at]).filter(Boolean));
    const call = drawCall(map, own, { hour: hourAt(t), weather: weatherNow(), busy });
    return call ? ring({ ...call, hour: hourAt(t) }, t) : null;
  }

  const unwatch = watchWorld(dispatch.incident, map, (call) => ring({ ...call, hour: hourAt(call.atS) }, call.atS));

  return {
    spawn,
    step(t) {
      if (!first && t >= firstAtS) { first = true; spawn(t); }
      for (const call of source.poll(t, { hour: hourAt(t), weather: weatherNow(), openCalls: open() })) ring(call, t);
    },
    dispose() { unwatch(); },
  };
}
