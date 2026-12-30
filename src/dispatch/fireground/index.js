// fireground/index.js: what fire apparatus does at a structure fire. Every engine, truck, brush
// truck or crash truck that goes on scene at an address with a recorded fire (incident/domains/
// fires.js) stretches a handline, fights it from its own tank, charges a hydrant supply, and opens
// its second line if the fire is still burning. Water goes into the shared incident state as
// fire.water facts; the fire itself, its growth and what water does to it stay in fires.js.
// Works alongside the AI crews (../radio/), which stay on scene until the fire is out.
//
// attachFireground(dispatch, { pace, saved }) -> { step(t), status(incidentId), save(), dispose() }
//   pace multiplies every delay (below 1 hurries them), like the crews' pace.
//
// [G] every delay below is a game setting.
import { APPARATUS, GPM_TO_LPS } from "./apparatus.js";
import { fireAt, stepFires } from "../../incident/domains/fires.js";

const FIRST_LINE_S = 30; // stretch and charge the first attack line after arrival
const SECOND_LINE_S = 20; // open the larger line once the supply is charged, if it is still burning

const lpsOf = (gpm) => gpm * GPM_TO_LPS;

/** One apparatus's water on the fire at t, L/s. Tank water first, hydrant water after supplyAt. */
function waterOf(u, t) {
  if (t < u.firstAt) return 0;
  const a = APPARATUS[u.kind], first = lpsOf(a.lines[0].gpm);
  const dryAt = u.firstAt + u.tankL / first; // the tank runs out here if no supply is charged yet
  if (t < u.supplyAt) return t < dryAt ? first : 0;
  const second = u.second && a.lines[1] && t >= u.secondAt ? lpsOf(a.lines[1].gpm) : 0;
  return first + second;
}

export function attachFireground(dispatch, { pace = 1, saved = null } = {}) {
  const commits = new Map(); // unit id -> what that apparatus is doing at the fire
  const waterOn = new Map(); // incident id -> when water first went on the fire
  let now = saved?.now ?? dispatch.time;

  const firesAt = (address) => Object.values(dispatch.incident.read("fire").byId).filter((f) => f.at === address);

  function commit(unit, kind, incident, at) {
    const a = APPARATUS[kind];
    commits.set(unit, {
      unit, kind, incident, at, tankL: a.tankL,
      firstAt: at + FIRST_LINE_S * pace, supplyAt: at + a.supplyS * pace, secondAt: at + (a.supplyS + SECOND_LINE_S) * pace,
      second: false,
    });
  }

  // A pumping apparatus going on scene at an address with a fire joins the fireground.
  const off = dispatch.on("unit.status", (e) => {
    if (e.fact.status !== "onscene") return;
    const view = dispatch.unit(e.fact.id);
    if (!view || view.agency !== "fire" || !view.incident || !APPARATUS[view.kind] || commits.has(view.id)) return;
    const call = dispatch.incidentById(view.incident);
    if (!call?.address || !firesAt(call.address).length) return;
    commit(view.id, view.kind, call.id, e.t);
  });

  function step(t) {
    now = Math.max(now, t);
    // A unit that is no longer on its incident takes its water with it.
    for (const [id, u] of commits) if (dispatch.unit(id)?.incident !== u.incident) commits.delete(id);

    const byIncident = new Map();
    for (const u of commits.values()) (byIncident.get(u.incident) ?? byIncident.set(u.incident, []).get(u.incident)).push(u);
    // A fire we had water on that now has no apparatus left on scene: the line is shut down.
    for (const id of waterOn.keys()) {
      if (byIncident.has(id)) continue;
      const call = dispatch.incidentById(id);
      for (const f of call?.address ? firesAt(call.address) : []) dispatch.incident.post("fire.water", { id: f.id, lps: 0, t: now }, now);
    }
    for (const [id, list] of byIncident) {
      const call = dispatch.incidentById(id);
      const fires = call?.address ? firesAt(call.address).filter((f) => !f.out) : [];
      if (!fires.length) continue;
      const burning = fires.some((f) => fireAt(f, now).floors.length > 0);
      // A second line is only worth opening while there is still fire to put it on. (A change in
      // flow restarts the 60 s sweep-in of fire.water, so the crews do not open it needlessly.)
      for (const u of list) {
        if (!u.second && APPARATUS[u.kind].lines[1] && now >= u.secondAt && burning) u.second = true;
      }
      const lps = list.reduce((s, u) => s + waterOf(u, now), 0);
      for (const f of fires) dispatch.incident.post("fire.water", { id: f.id, lps, t: now }, now);
      if (lps > 0 && !waterOn.has(id)) {
        waterOn.set(id, now);
        const first = list.slice().sort((a, b) => a.at - b.at || (a.unit < b.unit ? -1 : 1))[0];
        dispatch.radio({ from: first.unit, kind: "status", incident: id, text: "Water on the fire." }, now);
      }
    }
    // Fires grow, spread and go out by the clock even when nobody is on scene yet.
    if (Object.keys(dispatch.incident.read("fire").byId).length) stepFires(dispatch.incident, now);
  }

  /** What the fireground is doing at an incident: total L/s, the units and when water went on. */
  function status(incidentId) {
    const call = dispatch.incidentById(incidentId);
    const fires = call?.address ? firesAt(call.address) : [];
    const units = [...commits.values()].filter((u) => u.incident === incidentId).map((u) => ({
      unit: u.unit, kind: u.kind, at: u.at, lps: waterOf(u, now), hydrantAt: u.supplyAt, secondAt: u.second ? u.secondAt : null,
    }));
    return {
      lps: units.reduce((s, u) => s + u.lps, 0),
      waterOnAt: waterOn.get(incidentId) ?? null,
      burning: fires.some((f) => !f.out && fireAt(f, now).floors.length > 0),
      units,
    };
  }

  if (saved) {
    for (const u of saved.commits) commits.set(u.unit, structuredClone(u));
    for (const [k, v] of saved.waterOn) waterOn.set(k, v);
  }
  const save = () => structuredClone({ now, commits: [...commits.values()], waterOn: [...waterOn] });

  return {
    step, status, save,
    dispose() { off(); commits.clear(); waterOn.clear(); },
  };
}
