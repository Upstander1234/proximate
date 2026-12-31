// fires.js: the building fires of an incident: where each one started, how big it is at any
// moment, which floors it has reached, the water on it and the smoke inside. Plain data and plain
// functions (no Babylon, no physiology): world/fire.js draws it, and crews, police or a mod read it.
//
// The state holds only what happened (ignition, each floor reached, water, out). Heat release and
// smoke are pure functions of that and the sim time, so a fire that is only growing posts nothing,
// and a saved incident picks it up where it was.
//
// Smoke here is something to see. No patient or responder is changed by it.
//
// Sources: [E] a published figure, [A] typical US construction, [G] chosen for the game.

// [E] NFPA 72 / NFPA 92 "fast" t-squared fire: 1055 kW at 150 s.
const Q_REF_KW = 1055, T_FAST_S = 150;
// [E] Kawagoe's ventilation limit for the burning rate of a compartment: Q = 1500 A sqrt(H) kW.
const VENT_KW = 1500;
// [E] Heat release per floor area of a fully developed fire (EN 1991-1-2 table E.5: 250 kW/m2 for
// dwellings, offices and shops).
const KW_PER_M2 = 250;
// [E] Mean fire load per floor area, MJ/m2 (EN 1991-1-2 table E.4).
export const FIRE_LOAD = { house: 780, business: 420, shop: 600, school: 285, hospital: 230, other: 420 };
// [E] EN 1991-1-2 annex A: the fire stays developed until about 70% of the load has burned.
const DECAY_FROM = 0.7;
// [G] After a floor is fully involved, how long before it breaks out into the floor above.
const SPREAD_LAG_S = 120;
// [E] A liter of water takes about 2.6 MJ to heat from 15 C and boil off. [G] Half of a hose
// stream does that usefully.
const WATER_KW_PER_LPS = 2600 * 0.5;
const WATER_RAMP_S = 60; // [G] to sweep the stream over the whole floor
// [G] Smoke extinction coefficient, 1/m: a room on fire, and a floor the smoke has risen into.
const K_FIRE = 3, K_ABOVE = 1.2, SMOKE_FILL_S = 90, SMOKE_RISE_S = 60;
const VISIBILITY_C = 3; // [E] Jin: visibility = 3 / K for reflecting signs and objects

export const fires = {
  name: "fire",
  initial: () => ({ byId: {} }),
  facts: {
    /**
     * A fire breaks out. at: building id. floor: where it starts (0 is the ground floor).
     * floors, areaM2 (one floor), ventM (sum of window area x sqrt(window height) on one floor).
     */
    started(s, { id, at, t0, floor = 0, floors = 1, areaM2, ventM, loadMJm2 = FIRE_LOAD.other }) {
      if (!id || !at) throw new Error("fire.started needs an id and a building");
      if (!(areaM2 > 0) || !(ventM > 0)) throw new Error("fire.started needs areaM2 and ventM");
      if (s.byId[id]) return false;
      s.byId[id] = { id, at, t0, floor, floors, areaM2, ventM, loadMJm2, reached: [floor], water: null, out: false };
      return true;
    },
    spread(s, { id, floor }) {
      const f = need(s, id);
      if (f.reached.includes(floor)) return false;
      f.reached.push(floor);
      return true;
    },
    /** Water on the fire from time t, in liters per second over all lines. 0 stops it. */
    water(s, { id, lps, t }) {
      const f = need(s, id);
      if (f.out || (f.water?.lps ?? 0) === lps) return false;
      f.water = lps > 0 ? { lps, t } : null;
      return true;
    },
    out(s, { id }) {
      const f = need(s, id);
      if (f.out) return false;
      f.out = true;
      return true;
    },
  },
};

function need(s, id) {
  const f = s.byId[id];
  if (!f) throw new Error(`no such fire: ${id}`);
  return f;
}

/** The heat release a floor of this fire builds up to, kW. */
export const peakKw = (f) => Math.min(VENT_KW * f.ventM, KW_PER_M2 * f.areaM2);

/** When each phase of one floor ends, in seconds after that floor caught. */
function phases(f, wx = null) {
  const peak = peakKw(f), load = f.loadMJm2 * f.areaM2 * 1000; // kJ
  // Weather grows a fire faster in wind, heat and drought (src/weather/hazards.js).
  const grow = T_FAST_S * Math.sqrt(peak / Q_REF_KW) / (wx?.growX ?? 1);
  const grown = (peak * grow) / 3; // the area under a t-squared rise
  const steady = Math.max(0, DECAY_FROM * load - grown) / peak;
  const decay = (2 * (1 - DECAY_FROM) * load) / peak; // a straight fall to nothing
  return { peak, grow, decayAt: grow + steady, endAt: grow + steady + decay };
}

/** When a floor catches: the start floor at t0, each one above after the one below is involved. */
const ignitionAt = (f, floor, p) => f.t0 + (floor - f.floor) * (p.grow + SPREAD_LAG_S);

const waterKw = (f, t, wx = null) => (f.water && t > f.water.t ? f.water.lps * WATER_KW_PER_LPS * (wx?.waterX ?? 1) * Math.min(1, (t - f.water.t) / WATER_RAMP_S) : 0);

/** Has water been enough, early enough, that this floor never catches? */
const held = (f, floor, p, wx = null) => floor > f.floor && f.water && f.water.t < ignitionAt(f, floor, p) && f.water.lps * WATER_KW_PER_LPS * (wx?.waterX ?? 1) >= p.peak;

/** Unfought heat release of one floor at t, kW. */
function burnKw(f, floor, t, p, wx = null) {
  const u = t - ignitionAt(f, floor, p);
  if (u <= 0 || u >= p.endAt || held(f, floor, p, wx)) return 0;
  if (u < p.grow) return Q_REF_KW * (u / T_FAST_S) ** 2;
  return u < p.decayAt ? p.peak : p.peak * (p.endAt - u) / (p.endAt - p.decayAt);
}

/**
 * The fire at sim time t: { hrrKw, waterKw, stage, floors: [{ floor, hrrKw, share }] }, floors
 * listing only those alight, share being 0..1 of a floor's peak. Water is split over them.
 * stage: "growth" | "developed" | "decay" | "out".
 */
export function fireAt(f, t, wx = null) {
  const p = phases(f, wx);
  if (f.out) return { hrrKw: 0, waterKw: 0, stage: "out", floors: [] };
  const alight = [];
  for (let floor = f.floor; floor < f.floors; floor++) {
    const kw = burnKw(f, floor, t, p, wx);
    if (kw > 0) alight.push({ floor, hrrKw: kw });
  }
  const water = waterKw(f, t, wx), total = alight.reduce((a, x) => a + x.hrrKw, 0);
  const left = total > 0 ? Math.max(0, 1 - water / total) : 0;
  const floors = left > 0 ? alight.map((x) => ({ floor: x.floor, hrrKw: x.hrrKw * left, share: (x.hrrKw * left) / p.peak })) : [];
  const age = t - f.t0;
  const last = f.floors - 1, lastUp = ignitionAt(f, last, p) - f.t0;
  const stage = !floors.length ? (age > 0 ? "out" : "growth")
    : age < p.grow ? "growth" : age < lastUp + p.decayAt ? "developed" : "decay";
  return { hrrKw: total * left, waterKw: water, stage, floors };
}

/** Smoke inside the building on a floor at time t: extinction coefficient K in 1/m, 0 when clear. */
export function smokeAt(f, floor, t) {
  if (floor < f.floor || floor >= f.floors) return 0; // smoke rises
  const p = phases(f), age = t - f.t0;
  const rising = (age - (floor - f.floor) * SMOKE_RISE_S) / SMOKE_FILL_S;
  const caught = (t - ignitionAt(f, floor, p)) / SMOKE_FILL_S;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  let k = K_ABOVE * clamp(rising);
  if (!held(f, floor, p)) k = Math.max(k, K_FIRE * clamp(caught));
  // It clears over ten minutes once the fire is out. [G]
  const burning = fireAt(f, t).floors.length > 0;
  if (burning || age <= 0) return k;
  return k * clamp(1 - (t - outSince(f, p, t)) / 600);
}

/** When the last flame went out, for a fire with none at t. */
function outSince(f, p, t) {
  let lo = f.t0, hi = t;
  if (fireAt({ ...f, out: false }, hi).floors.length) return t; // marked out by hand
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fireAt({ ...f, out: false }, mid).floors.length || mid - f.t0 < 1) lo = mid; else hi = mid;
  }
  return hi;
}

/** How far one can see in smoke of extinction K, m. */
export const visibilityM = (k) => (k > 0 ? VISIBILITY_C / k : Infinity);

/**
 * State what has happened by time t: floors newly reached and fires gone out. Call it as often as
 * liked; a fact already known changes nothing.
 */
export function stepFires(incident, t, wx = null) {
  for (const f of Object.values(incident.read("fire").byId)) {
    if (f.out) continue;
    const now = fireAt(f, t, wx);
    for (const { floor } of now.floors) incident.post("fire.spread", { id: f.id, floor }, t);
    if (t > f.t0 + 1 && !now.floors.length) incident.post("fire.out", { id: f.id }, t);
  }
}

/** The fires still alight. */
export const activeFires = (incident) => Object.values(incident.read("fire").byId).filter((f) => !f.out);

/**
 * A building for a fire to break out in: the nearest house or business to a point that is at
 * least minM away, so that it is seen before it is stood under. Two floors or more are preferred.
 * buildings: [{ id, type, pos: {x, y}, floors }]; avoid: building ids to leave alone.
 */
export function pickFireSite(buildings, near, { avoid = [], minM = 40, maxM = 250 } = {}) {
  const fit = buildings
    .filter((b) => (b.type === "house" || b.type === "business") && b.pos && !avoid.includes(b.id))
    .map((b) => ({ b, d: Math.hypot(b.pos.x - near.x, b.pos.y - near.y) }))
    .filter((x) => x.d >= minM && x.d <= maxM)
    .sort((a, b) => (b.b.floors > 1) - (a.b.floors > 1) || a.d - b.d || (a.b.id < b.b.id ? -1 : 1));
  return fit[0]?.b ?? null;
}
