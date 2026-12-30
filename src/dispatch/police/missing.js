// missing.js: a missing-person call, the ground search area drawn around the address, and officers
// sweeping sectors until the person is found or the whole area is cleared. A patrol unit that is
// on scene takes the next open sector by itself; each sweep takes a while and can find the person.
// When the person is found, or every sector is clear, the outcome goes on the record, on the radio
// and the incident closes with its disposition.
//
// All numbers are game values [G]. Published guidance commonly starts a ground search close to
// where the person was last seen and widens it with time; the radii, sector counts, sweep times
// and find chances here are only a game setting, not a procedure or advice.
//
// attachMissing(dispatch, { rng, saved }) -> { step(t), status(incidentId), save(), dispose() }
// The pure search lives in createSearch / startSector / tickSearch, so a node check can drive it.

// [G] Search area by who is missing: radius in meters, sectors, and the chance that sweeping the
// sector that holds them (hot) or any other (cold) finds them.
export const SEARCH_PROFILES = {
  child: { radiusM: 400, sectors: 6, findChance: { hot: 0.5, cold: 0.04 } },
  elderly: { radiusM: 600, sectors: 6, findChance: { hot: 0.45, cold: 0.04 } },
  adult: { radiusM: 1200, sectors: 8, findChance: { hot: 0.4, cold: 0.03 } },
  vehicle: { radiusM: 3000, sectors: 8, findChance: { hot: 0.35, cold: 0.03 } },
};

// [G] Seconds one officer takes to sweep one sector on foot.
export const SWEEP_S = [90, 150];
// [G] Chance the person is hurt when found.
export const INJURED_CHANCE = 0.15;

const SECTOR_NAMES = {
  6: ["north", "northeast", "southeast", "south", "southwest", "northwest"],
  8: ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"],
};

const between = ([a, b], rng) => a + rng() * (b - a);

/**
 * A search area round a place: plain data. place: { x, y, name }. hidden: which sector holds the
 * person (hot, an index) and whether they are hurt; neither is ever put on the incident record.
 */
export function createSearch({ at, place, category = "adult", rng = Math.random, radiusM = null, sweepS = SWEEP_S } = {}) {
  const profile = SEARCH_PROFILES[category] ?? SEARCH_PROFILES.adult;
  const R = radiusM ?? profile.radiusM;
  const n = profile.sectors;
  const names = SECTOR_NAMES[n] ?? SECTOR_NAMES[8];
  const sectors = names.slice(0, n).map((name, i) => {
    const rad = (2 * Math.PI * i) / n;
    return {
      id: name, name, bearingDeg: Math.round((360 * i) / n),
      // A point about halfway out along the sector's bearing (0 deg is north, +y on the map).
      center: { x: Math.round(place.x + Math.sin(rad) * R * 0.55), y: Math.round(place.y + Math.cos(rad) * R * 0.55) },
      status: "open", unit: null, startedAt: null, dueAt: null, clearedAt: null,
    };
  });
  return {
    at, placeName: place.name ?? "", place: { x: place.x, y: place.y }, category, radiusM: R,
    sectors, sweepS: [...sweepS],
    hot: Math.min(n - 1, Math.floor(rng() * n)), injured: rng() < INJURED_CHANCE,
    found: false, foundAt: null, foundSector: null, foundBy: null, resolved: false,
  };
}

/** Put a unit on an open sector. Returns false if the sector is not open or the search has ended. */
export function startSector(search, sectorId, unitId, t, rng = null) {
  if (!search || search.found || search.resolved) return false;
  const s = search.sectors.find((x) => x.id === sectorId);
  if (!s || s.status !== "open") return false;
  s.status = "searching";
  s.unit = unitId;
  s.startedAt = t;
  s.dueAt = t + (rng ? between(search.sweepS, rng) : (search.sweepS[0] + search.sweepS[1]) / 2);
  return true;
}

/**
 * Run the sweeps that are due by t. Returns the events, in order:
 *   { type: "found", sector, injured, at }    the person was found in this sector
 *   { type: "clear", sector, at }             the sector was swept and they were not there
 *   { type: "exhausted", at }                 every sector is clear and they were not found
 */
export function tickSearch(search, t, rng = Math.random) {
  const events = [];
  if (!search || search.resolved) return events;
  const profile = SEARCH_PROFILES[search.category] ?? SEARCH_PROFILES.adult;
  for (let i = 0; i < search.sectors.length; i++) {
    const s = search.sectors[i];
    if (s.status !== "searching" || s.dueAt == null || s.dueAt > t) continue;
    const chance = i === search.hot ? profile.findChance.hot : profile.findChance.cold;
    s.clearedAt = t;
    if (!search.found && rng() < chance) {
      s.status = "found";
      search.found = true; search.foundAt = t; search.foundSector = s.id; search.foundBy = s.unit; search.resolved = true;
      events.push({ type: "found", sector: s, injured: search.injured, at: t });
      return events;
    }
    s.status = "clear";
    events.push({ type: "clear", sector: s, at: t });
  }
  if (!search.resolved && search.sectors.every((s) => s.status === "clear" || s.status === "found")) {
    search.resolved = true;
    events.push({ type: "exhausted", at: t });
  }
  return events;
}

/** Who is missing, from the hidden truth when a police call rang, else from what was reported. */
export function categoryOf(incident, truth = null) {
  const kind = truth?.police?.truth?.kind;
  if (SEARCH_PROFILES[kind]) return kind;
  const r = incident?.reported ?? {};
  if (r.onFoot?.value === "no") return "vehicle";
  const age = Number(r.missingAge?.value);
  if (Number.isFinite(age) && age > 0 && age < 16) return "child";
  if (Number.isFinite(age) && age >= 65) return "elderly";
  return "adult";
}

/**
 * attachMissing: sets up the search area for every open missingPerson incident (whether the
 * patrol module rang it in or the dispatcher opened it by hand) and works the ground search.
 */
export function attachMissing(dispatch, { rng = Math.random, saved = null } = {}) {
  const searches = new Map(); // incident id -> { incident, search, outcome, disposition, resolved, callsigns }
  let now = dispatch.time;

  const nameOf = (id) => dispatch.placeOf(id)?.name ?? "the address";

  function setup(inc, t) {
    if (!inc.address || inc.disposition || searches.has(inc.id)) return null;
    const place = dispatch.placeOf(inc.address);
    if (!place) return null;
    const category = categoryOf(inc, dispatch.truth(inc.id));
    const search = createSearch({ at: inc.address, place, category, rng });
    const entry = { incident: inc.id, search, outcome: null, disposition: null, resolved: false };
    searches.set(inc.id, entry);
    const label = `${search.sectors.length} sectors, ${search.radiusM} m around ${place.name}`;
    dispatch.report(inc.id, { searchArea: label }, { from: "dispatcher", t });
    dispatch.radio({ from: "dispatch", to: "all", kind: "info", incident: inc.id, text: `Search area set at ${place.name}: ${search.sectors.length} sectors out to ${search.radiusM} m. Ground search can start.` }, t);
    return entry;
  }

  function finish(entry, outcome, disposition, t, who, text, extra = {}) {
    entry.outcome = outcome; entry.disposition = disposition; entry.resolved = true;
    dispatch.report(entry.incident, { outcome, ...extra }, { from: who, t });
    dispatch.radio({ from: who, kind: "report", incident: entry.incident, text }, t);
    dispatch.close(entry.incident, disposition, t);
  }

  function step(t) {
    now = Math.max(now, t);
    for (const inc of dispatch.incidents({ open: true })) {
      if (inc.type === "missingPerson" && !searches.has(inc.id)) setup(inc, now);
    }
    for (const entry of searches.values()) {
      if (entry.resolved) continue;
      const inc = dispatch.incidentById(entry.incident);
      if (!inc || inc.disposition) { entry.resolved = true; entry.search.resolved = true; continue; }
      const search = entry.search;

      // Officers who have just arrived take the next open sector.
      const busy = new Set(search.sectors.filter((s) => s.status === "searching").map((s) => s.unit));
      for (const unit of inc.units) {
        const view = dispatch.unit(unit);
        if (!view || view.agency !== "police" || view.incident !== entry.incident || view.status !== "onscene" || busy.has(unit)) continue;
        const sector = search.sectors.find((s) => s.status === "open");
        if (!sector) break;
        if (startSector(search, sector.id, unit, now, rng)) {
          busy.add(unit);
          dispatch.report(entry.incident, { searchStatus: `${sector.name} sector: ${view.callsign}` }, { from: unit, t: now });
          dispatch.radio({ from: unit, kind: "status", incident: entry.incident, text: `Searching the ${sector.name} sector.` }, now);
        }
      }

      // Sweeps that have finished.
      for (const ev of tickSearch(search, now, rng)) {
        if (ev.type === "clear") {
          const done = search.sectors.filter((s) => s.status === "clear").length;
          dispatch.report(entry.incident, { searchStatus: `${done} of ${search.sectors.length} sectors clear` }, { from: ev.sector.unit, t: ev.at });
          dispatch.radio({ from: ev.sector.unit, kind: "status", incident: entry.incident, text: `The ${ev.sector.name} sector is clear.` }, ev.at);
        } else if (ev.type === "found") {
          const outcome = ev.injured ? "Found, medical help requested" : "Found safe";
          const text = ev.injured
            ? `Found them in the ${ev.sector.name} sector. They need medical help, send an ambulance.`
            : `Found them in the ${ev.sector.name} sector. They are safe.`;
          dispatch.report(entry.incident, { foundSector: ev.sector.name }, { from: ev.sector.unit, t: ev.at });
          finish(entry, outcome, outcome, ev.at, ev.sector.unit, text);
        } else if (ev.type === "exhausted") {
          dispatch.report(entry.incident, { searchStatus: "All sectors searched" }, { from: "dispatcher", t: ev.at });
          finish(entry, "Not found after search", "Not found", ev.at, "dispatch",
            `All ${search.sectors.length} sectors searched at ${nameOf(entry.search.at)}. Not found. Search suspended pending follow-up.`);
        }
      }
    }
  }

  /** The search as the dispatcher may see it: no hidden hot sector or injury. */
  function status(incidentId) {
    const entry = searches.get(incidentId);
    if (!entry) return null;
    const s = entry.search;
    return {
      incident: entry.incident, category: s.category, radiusM: s.radiusM, placeName: s.placeName,
      sectors: s.sectors.map((x) => ({ id: x.id, name: x.name, bearingDeg: x.bearingDeg, center: x.center, status: x.status, unit: x.unit, clearedAt: x.clearedAt })),
      found: s.found, foundSector: s.foundSector, outcome: entry.outcome, disposition: entry.disposition, resolved: entry.resolved,
    };
  }

  if (saved) for (const e of saved.searches) searches.set(e.incident, structuredClone(e));
  const save = () => structuredClone({ searches: [...searches.values()] });

  return { step, status, save, dispose() { searches.clear(); } };
}
