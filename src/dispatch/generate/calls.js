// calls.js: emergency calls that come out of the city. The district is drawn by how many people
// are in it at this hour, the call by what that district and hour produce, and the address by
// which buildings of the right kind are occupied. Nothing here knows the patient's state: a call
// is a scenario key and a place, and the interview finds out the rest. Plain data, seeded.
import { mulberry32 } from "../../mapGraph.js";
import { SCEN } from "../../data/scenarios.js";
import { CALL_TYPES } from "./callTypes.js";
import { census } from "./places.js";
import { volumeAt, daytimeAt, natureAt, occupiedAt } from "./clock.js";
import { weatherCallFactor } from "../../weather/hazards.js";

// [A] About 120 EMS calls per 1,000 residents a year in US systems (NEMSIS).
export const CALLS_PER_RESIDENT_YEAR = 0.12;
const HOURS_PER_YEAR = 8760;

// The district mixes (region.js) name some natures. The rest take these, [G].
const MIX_FALLBACK = { cardiac: 2, respiratory: 2, neuro: 1.6, medical: 2, abdominal: 1.2, obstetric: 0.4, welfare: 0.5, environment: 0.4, transfer: 0.15 };
const mixWeight = (mix, nature) => mix?.[nature] ?? MIX_FALLBACK[nature] ?? 0.2;

// [G] A crash in the road is often phoned in by more than one person.
const SECOND_CALLER_CHANCE = 0.2;

const weatherFits = (row, weather, key = "") => {
  let base = 1;
  if (row.hot) base = weather === "heat" ? 1 : 0.1;
  else if (row.cold) base = weather === "snow" || weather === "cold" ? 1 : 0.05;
  else if (row.weather) base = row.weather.includes(weather) ? 1 : 0.15;
  // Weather-specific calls (src/weather/hazards.js): flooded driver, hypothermia, heat collapse,
  // lightning strike, storm damage and wind-blown debris each raise their fitting written case.
  return base * weatherCallFactor(key, weather);
};

const pick = (items, weightOf, rng) => {
  const weights = items.map(weightOf);
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  if (!(roll > 0)) return null;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0 && weights[i] > 0) return items[i];
  }
  return items[items.length - 1];
};

/** Calls an hour the whole city produces at this hour of the day, at pace 1. */
export function callsPerHour(map, hour) {
  const residents = census(map).districts.reduce((a, d) => a + d.residents, 0);
  return (residents * CALLS_PER_RESIDENT_YEAR / HOURS_PER_YEAR) * volumeAt(hour);
}

const presentIn = (d, hour) => d.residents * (1 + (d.daytime - 1) * daytimeAt(hour));

/**
 * One call, placed: { scen, nature, at, node, onRoad, address, district, truth }, or null.
 * busy: building ids and scenario keys already in an open call.
 */
export function drawCall(map, rng, { hour = 12, weather = "clear", busy = new Set() } = {}) {
  const city = census(map);
  const district = pick(city.districts, (d) => presentIn(d, hour), rng);
  if (!district) return null;
  // Each scenario is weighed within its nature, so a nature with many written cases is not more
  // common than the district says it is.
  const open = Object.entries(CALL_TYPES).filter(([key, row]) => SCEN[key] && !busy.has(key)
    && row.places.some((tag) => city.at(district.id, tag).length));
  const totals = {};
  for (const [, row] of open) totals[row.nature] = (totals[row.nature] ?? 0) + row.weight;
  const chosen = pick(open, ([key, row]) => (row.weight / totals[row.nature]) * mixWeight(district.mix, row.nature)
    * natureAt(row.nature, hour) * weatherFits(row, weather, key), rng);
  if (!chosen) return null;
  const [key, row] = chosen;
  const tags = row.places.filter((tag) => city.at(district.id, tag).length);
  const size = Object.fromEntries(tags.map((tag) => [tag, city.at(district.id, tag).reduce((a, s) => a + s.size, 0)]));
  // Square root: a district has thousands of homes and a handful of bars, and a call that can
  // happen at either should not be at home every time.
  const tag = pick(tags, (t) => Math.sqrt(size[t]) * occupiedAt(t, hour), rng);
  const spot = pick(city.at(district.id, tag).filter((s) => !s.at || !busy.has(s.at)), (s) => s.size, rng);
  if (!spot) return null;
  return {
    scen: key, nature: row.nature, at: spot.at, node: spot.node, onRoad: spot.onRoad, address: spot.address,
    district: { id: district.id, name: district.name }, place: spot.tag, hour,
    // The simulation's own fact, for whoever builds the scene. Not for the dispatcher's screen.
    truth: { patients: SCEN[key].patients?.length ?? 1 },
  };
}

/**
 * The stream of incoming calls.
 *   pace     multiplies the real call rate (1 is a city of this size; a game may want more)
 *   startS   sim seconds the stream begins at
 * poll(simS, { hour, weather, openCalls }) returns the calls that have come in since the last
 * poll. openCalls: the calls still being worked ([{ id, scen, at, node, onRoad }]).
 */
export function createCallSource(map, { seed = 1, pace = 1, startS = 0 } = {}) {
  const rng = mulberry32(seed);
  let n = 0;
  let last = startS;
  // Arrivals are a Poisson process: the wait is drawn in "expected calls", then spent at whatever
  // rate the hour has, so the rate can change while waiting.
  let owed = -Math.log(1 - rng());

  return {
    poll(simS, { hour = 12, weather = "clear", openCalls = [] } = {}) {
      const out = [];
      const perS = (callsPerHour(map, hour) * pace) / 3600;
      while (perS > 0 && simS > last) {
        const wait = owed / perS;
        if (last + wait > simS) { owed -= (simS - last) * perS; last = simS; break; }
        last += wait;
        owed = -Math.log(1 - rng());
        const open = [...openCalls, ...out];
        const crash = open.find((c) => c.onRoad && !c.duplicateOf);
        let call;
        if (crash && rng() < SECOND_CALLER_CHANCE) {
          call = { ...crash, duplicateOf: crash.id };
        } else {
          const busy = new Set(open.flatMap((c) => [c.scen, c.at]).filter(Boolean));
          call = drawCall(map, rng, { hour, weather, busy });
        }
        if (call) out.push({ ...call, id: `call-${seed}-${++n}`, atS: last, hour });
      }
      return out;
    },
  };
}

/**
 * Calls the world itself raises. A fire in the shared incident state is phoned in by somebody who
 * sees it: no scenario, no patient known. Returns the undo.
 */
export function watchWorld(incident, map, onCall) {
  const buildings = new Map(map.buildings.map((b) => [b.id, b]));
  return incident.on("fire.started", (entry) => {
    const b = buildings.get(entry.fact.at);
    if (!b) return;
    onCall({ id: `call-${entry.fact.id}`, atS: entry.t, scen: null, nature: "fire", at: b.id, node: b.node,
      onRoad: false, address: b.name ?? b.id, place: "fire", truth: { patients: 0, fire: entry.fact.id } });
  });
}
