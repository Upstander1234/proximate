// air/index.js: landing zone handling for the air ambulance. The dispatcher picks a zone near
// the incident, prepares it, lights it, secures it, and talks the aircraft down on the radio.
// The aircraft itself (fuel, maintenance, weather limits, point-to-point flight) lives in the
// dispatch core; this module keeps only the landing zone work for each incident.
//
// attachAir(dispatch, { saved }): returns {
//   zones(incidentId), lzFor(incidentId),
//   pickZone(incidentId, zoneId?), prepareLz(incidentId), lightLz(incidentId), secureLz(incidentId),
//   talkDown(incidentId, unitId?), step(t), save(), dispose()
// }
// Every action returns the lane record (a copy) or null when its step is not ready.

import { lzZones, zoneFits, needsLighting, nextStage, LZ_STAGES } from "./lz.js";

const copy = (x) => (x == null ? null : structuredClone(x));

export function attachAir(dispatch, { saved = null } = {}) {
  const lz = new Map(); // incident id -> { incident, zone, stage, lit, secure, downIndex, wind }
  const zoneCache = new Map();
  if (saved?.lz) for (const [id, rec] of saved.lz) lz.set(id, structuredClone(rec));

  const isAirUnit = (unitId) => dispatch.unit(unitId)?.kind === "helicopter";

  /** Candidate landing zones for an incident, nearest first. Cached by incident and address. */
  function zones(incidentId) {
    const inc = dispatch.incidentById(incidentId);
    if (!inc?.address) return [];
    const at = dispatch.placeOf(inc.address);
    const key = `${incidentId}|${inc.address}`;
    if (!zoneCache.has(key)) zoneCache.set(key, lzZones(dispatch.map, at));
    return zoneCache.get(key).map((z) => ({ ...z }));
  }

  function lzFor(incidentId) {
    return copy(lz.get(incidentId) ?? null);
  }

  function ensure(incidentId) {
    let rec = lz.get(incidentId);
    if (!rec) { rec = { incident: incidentId, zone: null, stage: null, lit: null, secure: false, downIndex: 0, wind: null }; lz.set(incidentId, rec); }
    return rec;
  }

  /** Pick the nearest suitable zone, or the one named by zoneId. */
  function pickZone(incidentId, zoneId = null) {
    if (!dispatch.incidentById(incidentId)) return null;
    const list = zones(incidentId);
    const zone = zoneId ? list.find((z) => z.id === zoneId) ?? lzZones(dispatch.map, dispatch.placeOf(dispatch.incidentById(incidentId).address)).find((z) => z.id === zoneId) : list[0];
    if (!zone || !zoneFits(zone)) return null;
    const rec = ensure(incidentId);
    rec.zone = zone; rec.stage = "picked"; rec.lit = null; rec.secure = false; rec.downIndex = 0; rec.wind = null;
    dispatch.note(incidentId, `Landing zone selected: ${zone.name}, ${zone.sideM} by ${zone.sideM} meters, ${zone.distM} meters from the scene.`, { from: "dispatcher" });
    return copy(rec);
  }

  /** Prepare the zone: check size, slope and loose objects. */
  function prepareLz(incidentId) {
    const rec = lz.get(incidentId);
    if (!rec?.zone || rec.stage !== "picked") return null;
    if (!zoneFits(rec.zone)) return null;
    rec.stage = nextStage(rec.stage);
    rec.prepared = { sizeOk: true, slopeOk: true, debrisCleared: true, windStock: true };
    dispatch.note(incidentId, `Landing zone at ${rec.zone.name} prepared: size confirmed, slope checked, loose objects removed, wind sock set.`, { from: "dispatcher" });
    return copy(rec);
  }

  /** Light the zone: ground lights at night, nothing extra in daylight. */
  function lightLz(incidentId, hour = dispatch.hour) {
    const rec = lz.get(incidentId);
    if (!rec?.zone || rec.stage !== "prepared") return null;
    const night = needsLighting(hour);
    rec.lit = night ? "ground lights" : "daylight";
    rec.stage = nextStage(rec.stage);
    dispatch.note(incidentId, night
      ? `Landing zone at ${rec.zone.name} lit with ground lights.`
      : `Landing zone at ${rec.zone.name} is in daylight, no lights needed.`, { from: "dispatcher" });
    return copy(rec);
  }

  /** Secure the zone: perimeter held, no vehicles or loose gear, wind checked. */
  function secureLz(incidentId) {
    const rec = lz.get(incidentId);
    if (!rec?.zone || rec.stage !== "lit") return null;
    const conditions = dispatch.unit(airUnitOn(incidentId) ?? "")?.air?.conditions;
    rec.secure = true;
    rec.wind = conditions ? `${conditions.windKt} knots` : "light";
    rec.stage = nextStage(rec.stage);
    dispatch.note(incidentId, `Landing zone at ${rec.zone.name} secured: perimeter set, vehicles and loose gear clear.`, { from: "dispatcher" });
    return copy(rec);
  }

  function airUnitOn(incidentId) {
    return dispatch.units().find((u) => u.incident === incidentId && u.kind === "helicopter")?.id ?? null;
  }

  /** Key up the next clearance line to the aircraft. Three calls clear it to land. */
  function talkDown(incidentId, unitId = null) {
    const rec = lz.get(incidentId);
    if (!rec?.zone || rec.stage !== "secured") return null;
    const unit = unitId ?? airUnitOn(incidentId);
    if (!unit || !isAirUnit(unit)) return null;
    const callsign = dispatch.unit(unit).callsign;
    const zone = rec.zone;
    const lines = [
      `${callsign}, landing zone is ${zone.name}, ${zone.sideM} by ${zone.sideM} meters.`
        + (rec.wind ? ` Wind ${rec.wind}.` : ""),
      `${callsign}, landing zone is ${rec.lit === "daylight" ? "in daylight, no lights" : "lit with ground lights"} and secured. No obstacles, no wires.`,
      `${callsign}, landing zone is clear. Cleared to land.`,
    ];
    const i = Math.min(rec.downIndex ?? 0, lines.length - 1);
    const text = lines[i];
    dispatch.radio({ from: "dispatch", to: unit, unit, kind: "lz", incident: incidentId, text });
    rec.downIndex = i + 1;
    if (rec.downIndex >= lines.length) rec.stage = nextStage(rec.stage);
    return { ok: true, text, stage: rec.stage, lz: copy(rec) };
  }

  // A helicopter on a call gets the nearest suitable landing zone picked for it at once.
  const offAssign = dispatch.on("dispatch.assign", (e) => {
    const { incident, unit } = e.fact;
    if (!isAirUnit(unit)) return;
    if (!lz.get(incident)?.zone) pickZone(incident);
  });

  const save = () => copy({ lz: [...lz] });

  return {
    zones, lzFor, pickZone, prepareLz, lightLz, secureLz, talkDown,
    step() {},
    save,
    dispose() { offAssign(); lz.clear(); zoneCache.clear(); },
    stages: LZ_STAGES,
  };
}
