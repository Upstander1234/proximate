// dispatch.js: the dispatch center's one API, over the shared incident state (../../incident/).
// The caller interview, the workstation, the radio and the call generator all go through this.
// Plain data and functions: no Babylon, no DOM, no React, and it never touches a patient.
//
// Sim time `t` is in seconds. Every method that changes something takes `t` last (or in its
// options) and uses the time of the last step() when it is left out.
//
// SITUATION (the truth behind a call, made by ../generate/, read by ../caller/ and ../radio/):
//   { at: building id, type: INCIDENT_TYPES key, scen: SCEN key, patients: 1,
//     patient: { age, sex, name }, hazards: [],
//     caller: { name, phone, relation, persona, location: "exact" | "vague" },
//     ali: { x, y, accuracyM } | null, ...anything else a module wants to keep }
//
// REPORTED FIELDS (what the call taker or a crew says; never filled from the truth by itself):
//   address (building id), type, priority (1-4), patients, complaint, age, sex, conscious,
//   breathing, bleeding, hazards, sceneSafe, callerName, callback, relation
import { createIncident } from "../../incident/incident.js";
import { closedEdges } from "../../incident/domains/roads.js";
import { RELEASED } from "../../incident/domains/dispatch.js";
import { createGeo } from "./geo.js";
import { buildRoster, unitRecord } from "./roster.js";
import { recommend } from "./recommend.js";
import { coverageCost } from "../generate/coverage.js";
import { hospitalsFor } from "../generate/hospitals.js";
import { createHospitalBoard } from "../../hospital/status.js";
import { trafficAt } from "../generate/clock.js";
import { SIREN_TRAFFIC_SHARE } from "../generate/travel.js";
import { INCIDENT_TYPES, PRIORITIES, UNIT_KINDS, UNIT_STATUS_LABELS } from "./types.js";
import { responseModeOf, responseText, responseSetting } from "./response.js";
import { HELICOPTER, airworthiness, airStateName } from "../air/specs.js";
import { STATUS_TIMER_LIMIT_S, statusTimer, timerKey, timerText } from "./timers.js";

const copy = (x) => (x === undefined ? undefined : structuredClone(x));
// Reported fields whose key is not the word a person would use.
const FIELD_WORDS = { clue: "also said", sceneSafe: "scene safe", patientName: "patient", callerName: "caller", crossStreet: "cross street" };

// saved: an earlier save() from the same map; the shift picks up where it was.
export function createDispatch({ map, saved = null, incident = createIncident({ saved: saved?.incident }), stations = "all", startHour = saved?.startHour ?? 14, weather = saved?.weather ?? "clear" } = {}) {
  // The shift's clock and sky: what the traffic on the roads and the calls that come in go by.
  const hourAt = (t) => (startHour + t / 3600) % 24;
  const weatherNow = () => (typeof weather === "function" ? weather() : weather);
  const geo = createGeo(map, { closed: () => closedEdges(incident), slow: (code3) => roadSlowdown(code3) });
  const roadSlowdown = (code3) => {
    const traffic = trafficAt(hourAt(now), weatherNow());
    return code3 ? 1 + (traffic - 1) * SIREN_TRAFFIC_SHARE : traffic;
  };
  const data = () => incident.read("dispatch");
  const unitState = (id) => incident.read("unit").byId[id];
  // Receiving hospitals' live status: a pure function of the map, the start hour and the clock,
  // so a saved shift restores it without storing anything extra.
  const hospitalBoard = createHospitalBoard(map, { startHour });
  const positions = new Map(), trips = new Map(), arriveListeners = new Set();
  // Air units carry fuel and maintenance hours. Weather limits are read from the shift's weather.
  const air = new Map(); // unit id -> { fuelL, maintenanceH, out }
  const isAirKind = (u) => u?.kind === "helicopter";
  const freshAir = () => ({ fuelL: HELICOPTER.fuelCapacityL, maintenanceH: 0, out: null });
  let now = saved?.now ?? 0;
  // Seconds since each unit entered its current status, and the status episodes already flagged.
  // Built from the incident log so a restored shift keeps its timers.
  const statusSince = new Map(), flaggedTimers = new Set();
  for (const e of incident.log) {
    if (e.type === "unit.status") statusSince.set(e.fact.id, e.t);
    else if (e.type === "dispatch.timer") flaggedTimers.add(timerKey(e.fact.unit, e.fact.status, e.fact.since));
  }

  const post = (fact, body, t = now) => incident.post(`dispatch.${fact}`, { ...body, t }, t);
  const need = (table, id, what) => { const x = table[id]; if (!x) throw new Error(`no such ${what}: ${id}`); return x; };

  function register(unit, t) {
    post("unit", { unit }, t);
    if (!unitState(unit.id)) incident.post("unit.status", { id: unit.id, agency: unit.agency, status: "available", at: unit.home }, t);
  }
  // A new shift books every unit. One saved with fewer stations on the books gets the rest, parked.
  for (const u of buildRoster(map, stations)) if (!data().roster[u.id]) register(u, saved?.now ?? 0);
  for (const u of Object.values(data().roster)) {
    const home = geo.placeOf(unitState(u.id)?.at ?? u.home) ?? geo.placeOf(u.home);
    if (home) positions.set(u.id, { x: home.x, y: home.y });
    if (isAirKind(u)) air.set(u.id, freshAir());
  }
  for (const [id, p] of saved?.positions ?? []) positions.set(id, { ...p });
  for (const [id, trip] of saved?.trips ?? []) trips.set(id, copy(trip));
  for (const [id, st] of saved?.air ?? []) if (isAirKind(data().roster[id])) air.set(id, { ...freshAir(), ...copy(st) });
  // A saved aircraft back at base with low fuel or an inspection due starts out of service.
  for (const [id, st] of air) {
    const u = data().roster[id], s = unitState(id);
    if (!u || !isAirKind(u) || !s || s.at !== u.home || s.status !== "available") continue;
    const low = st.fuelL <= HELICOPTER.reserveL ? "fuel" : st.maintenanceH >= HELICOPTER.maintenanceLimitH ? "maintenance" : null;
    if (low) { st.out = low; setStatus(id, "unavailable", { at: s.at }, saved?.now ?? 0); }
  }

  // ---- Air units ----
  function airState(unit) {
    if (!isAirKind(data().roster[unit])) return null;
    let st = air.get(unit);
    if (!st) air.set(unit, (st = freshAir()));
    const check = airworthiness(st, weatherNow());
    return { ...st, ...check };
  }
  function airView(unit) {
    const st = airState(unit);
    if (!st) return null;
    const state = st.out ?? airStateName(st, weatherNow());
    return {
      fuelL: Math.round(st.fuelL), fuelFraction: Number((st.fuelL / HELICOPTER.fuelCapacityL).toFixed(3)), reserveL: HELICOPTER.reserveL,
      maintenanceH: Number(st.maintenanceH.toFixed(2)), maintenanceLimitH: HELICOPTER.maintenanceLimitH,
      out: st.out, state, flyable: st.ok, reasons: st.reasons, weather: weatherNow(),
      weatherOk: st.weather.ok, conditions: st.weather.conditions, limits: st.weather.limits,
    };
  }
  /** Fill the tanks at the air base. Returns the air view, or null if the unit is not there. */
  function refuel(unit, t = now) {
    const u = need(data().roster, unit, "unit"), s = unitState(unit);
    if (!isAirKind(u) || trips.has(unit) || s.at !== u.home) return null;
    const st = air.get(unit) ?? freshAir(); air.set(unit, st);
    st.fuelL = HELICOPTER.fuelCapacityL; st.out = null;
    if (s.status === "unavailable") setStatus(unit, "available", { t });
    return airView(unit);
  }
  /** Complete the inspection at the air base and put the aircraft back in service. */
  function service(unit, t = now) {
    const u = need(data().roster, unit, "unit"), s = unitState(unit);
    if (!isAirKind(u) || trips.has(unit) || s.at !== u.home) return null;
    const st = air.get(unit) ?? freshAir(); air.set(unit, st);
    st.maintenanceH = 0; st.out = null;
    if (s.status === "unavailable") setStatus(unit, "available", { t });
    return airView(unit);
  }

  // Whoever says a unit's status (this file, the 3D call's incidentLink.js, a crew), the incident
  // that unit is on hears it.
  incident.on("unit.status", (e) => {
    statusSince.set(e.fact.id, e.t);
    const on = data().assigned[e.fact.id];
    if (on) post("unitStatus", { incident: on, unit: e.fact.id, status: e.fact.status }, e.t);
  });

  // ---- Checking what gets written ----
  function clean(fields) {
    const f = { ...fields };
    if (f.type != null && !INCIDENT_TYPES[f.type]) throw new Error(`unknown incident type: ${f.type}`);
    if (f.priority != null && !PRIORITIES[f.priority]) throw new Error(`unknown priority: ${f.priority}`);
    if (f.address != null && !geo.placeOf(f.address)) throw new Error(`no such address: ${f.address}`);
    return f;
  }

  // ---- Phone ----
  function ring(situation, { t = now } = {}) {
    const id = `C${Object.keys(data().calls).length + 1}`;
    post("ring", { call: id, phone: situation?.caller?.phone ?? null, ali: situation?.ali ?? null, truth: situation ?? null }, t);
    return id;
  }
  const answer = (call, t) => post("answer", { call }, t);
  const hold = (call, t) => post("hold", { call }, t);
  const hangUp = (call, by = "dispatcher", t) => post("end", { call, by }, t);
  const line = (call, who, text, t) => post("line", { call, who, text }, t);
  function heard(call, fields, t) {
    const f = clean(fields);
    const changed = post("heard", { call, fields: f }, t);
    const on = data().calls[call].incident;
    if (on) report(on, f, { from: "caller", t });
    return changed;
  }

  // ---- Incidents ----
  /** Open an incident, from a call or from nothing (a crew's own find). Returns its number. */
  function create(call = null, fields = {}, t) {
    const c = call ? need(data().calls, call, "call") : null;
    if (c?.incident) { report(c.incident, fields, { from: "dispatcher", t }); return c.incident; }
    const known = {};
    for (const [k, v] of Object.entries(c?.reported ?? {})) known[k] = v.value;
    const all = clean({ ...known, ...fields });
    all.priority ??= INCIDENT_TYPES[all.type]?.priority ?? 2;
    const id = `NW-${String(Object.keys(data().incidents).length + 1).padStart(4, "0")}`;
    post("open", { id }, t);
    if (call) post("link", { incident: id, call }, t);
    report(id, all, { from: "dispatcher", t });
    return id;
  }
  const link = (id, call, t) => post("link", { incident: id, call }, t);
  function report(id, fields, { from = "dispatcher", t } = {}) {
    return post("report", { incident: id, fields: clean(fields), from }, t);
  }
  const note = (id, text, { from = "dispatcher", t } = {}) => post("note", { incident: id, text, from }, t);
  const destination = (id, hospital, t) => post("destination", { incident: id, hospital }, t);
  /** Choose how this call's units respond: "auto", "lights" or "quiet". */
  function response(id, mode, t = now) {
    need(data().incidents, id, "incident");
    const m = responseSetting(mode);
    if (m === null && mode !== "auto") throw new Error(`unknown response mode: ${mode}`);
    return post("response", { incident: id, mode: m ?? "auto" }, t);
  }

  // ---- Units ----
  function assign(id, unit, t) {
    need(data().incidents, id, "incident");
    const u = need(data().roster, unit, "unit"), s = unitState(unit);
    if (data().assigned[unit] || s.status === "unavailable") return false;
    post("assign", { incident: id, unit }, t);
    setStatus(unit, "assigned", { t, agency: u.agency });
    return true;
  }
  function unassign(id, unit, t = now) {
    if (data().assigned[unit] !== id) return false;
    post("release", { incident: id, unit }, t);
    trips.delete(unit);
    setStatus(unit, "clear", { t });
    return true;
  }
  /** Page every assigned unit that has not been sent yet. Returns their ids. */
  function send(id, t) {
    const inc = need(data().incidents, id, "incident");
    const waiting = inc.units.filter((u) => data().assigned[u] === id && inc.unitStatus[u] === "assigned");
    for (const u of waiting) setStatus(u, "dispatched", { t });
    return waiting;
  }
  /** at: a building id, where the unit is going or is. */
  function setStatus(unit, status, { at, t = now, agency } = {}) {
    const u = need(data().roster, unit, "unit");
    return incident.post("unit.status", { id: unit, agency: agency ?? u.agency, status, at }, t);
  }
  function close(id, disposition, t = now) {
    const inc = need(data().incidents, id, "incident");
    const on = inc.units.filter((u) => data().assigned[u] === id);
    if (!post("close", { incident: id, disposition }, t)) return false;
    for (const u of on) { trips.delete(u); setStatus(u, "clear", { t }); }
    return true;
  }
  /** Off the board for now. Only a unit that is not on a call; one on its way home still gets there. */
  function outOfService(unit, t = now) {
    need(data().roster, unit, "unit");
    if (data().assigned[unit] || unitState(unit).status === "unavailable") return false;
    setStatus(unit, "unavailable", { t });
    return true;
  }
  /** Back on the board: available if it is in quarters, otherwise returning until it gets there. */
  function inService(unit, t = now) {
    const u = need(data().roster, unit, "unit"), s = unitState(unit);
    if (s.status !== "unavailable") return false;
    const home = s.at === u.home && !trips.has(unit);
    setStatus(unit, home ? "available" : "clear", { t });
    return true;
  }
  /** A unit from outside the city. It drives in from a county line, the one quickest to `near` (a
   * building id or a point) when given, and goes back to it. kind: a UNIT_KINDS key. */
  function mutualAid(kind = "ambALS", t = now, near = null) {
    if (!UNIT_KINDS[kind]) throw new Error(`unknown unit kind: ${kind}`);
    const n = 90 + Object.values(data().roster).filter((u) => u.mutualAid).length + 1;
    const etaFrom = (id) => (near == null ? 0 : geo.plan(geo.placeOf(id), near)?.etaS ?? Infinity);
    const home = geo.countyLines.reduce((a, b) => (etaFrom(b) < etaFrom(a) ? b : a), geo.countyLines[0])
      ?? (map.buildings.find((b) => b.vehicles)).id;
    const unit = { ...unitRecord(kind, n, home), mutualAid: true };
    register(unit, t);
    const p = geo.placeOf(unit.home);
    positions.set(unit.id, { x: p.x, y: p.y });
    return unit.id;
  }

  // ---- Radio ----
  /** msg: { from: "dispatch" or a unit id, to, unit, incident, kind, text, info: {reported fields} } */
  function radio(msg, t) {
    const id = data().radio.length + 1;
    const unit = msg.unit ?? (msg.from !== "dispatch" ? msg.from : msg.to !== "dispatch" && msg.to !== "all" ? msg.to : null);
    post("radio", { ...msg, id, unit, incident: msg.incident ?? data().assigned[unit] ?? null }, t);
    return id;
  }

  // ---- Movement ----
  const position = (unit) => copy(positions.get(unit) ?? null);
  /** Put a unit where something else is driving it (the player's rig). Cancels its trip. */
  function place(unit, p) { trips.delete(unit); positions.set(unit, { x: p.x, y: p.y }); }
  /** Drive or fly a unit to a building id (or a point). Returns { etaS, distM }, or null if cut
   * off (road closed) or, for the helicopter, below weather limits or not airworthy. */
  function drive(unit, to, { code3 = true } = {}) {
    const u = need(data().roster, unit, "unit");
    if (isAirKind(u)) {
      if (!airState(unit).ok) return null;
      const p = geo.planAir(positions.get(unit), to);
      trips.set(unit, { to, legs: p.legs, i: 0, s: 0, air: true });
      return { etaS: p.etaS, distM: p.distM };
    }
    const p = geo.plan(positions.get(unit), to, { code3 });
    if (!p) return null;
    trips.set(unit, { to, legs: p.legs, i: 0, s: 0 });
    return { etaS: p.etaS, distM: p.distM };
  }
  const stop = (unit) => trips.delete(unit);
  function eta(unit, to, opts) {
    const u = data().roster[unit];
    if (isAirKind(u)) return airState(unit).ok ? geo.planAir(positions.get(unit), to).etaS : null;
    return geo.plan(positions.get(unit), to, opts)?.etaS ?? null;
  }
  /** What is left of a unit's current trip: { to, etaS, points: [{x, y}] }, or null. */
  function tripOf(unit) {
    const trip = trips.get(unit);
    if (!trip) return null;
    let etaS = -trip.s / (trip.legs[trip.i]?.speed ?? 1);
    for (const l of trip.legs.slice(trip.i)) etaS += l.len / l.speed;
    return { to: trip.to, etaS: Math.max(0, etaS), points: [position(unit), ...trip.legs.slice(trip.i).map((l) => copy(l.b))] };
  }
  /** Post one timeline flag when a unit passes the limit for its current status. */
  function checkTimers(t) {
    for (const u of Object.values(data().roster)) {
      const s = unitState(u.id);
      if (!s) continue;
      const since = statusSince.get(u.id);
      if (!statusTimer(s.status, since, t)) continue;
      const key = timerKey(u.id, s.status, since);
      if (flaggedTimers.has(key)) continue;
      flaggedTimers.add(key);
      const on = data().assigned[u.id];
      if (on) post("timer", { incident: on, unit: u.id, status: s.status, limitS: STATUS_TIMER_LIMIT_S[s.status], since }, t);
    }
  }
  /** Move every driving unit up to time t. Returns the arrivals: [{ unit, to }]. */
  function step(t) {
    const dt = Math.max(0, t - now);
    now = t;
    const arrived = [];
    for (const [unit, trip] of trips) {
      if (trip.air) {
        // Burn only while airborne: the remaining flight time, never the whole step after landing.
        const at = trip.legs[trip.i];
        let remain = at ? (at.len - trip.s) / at.speed : 0;
        for (const l of trip.legs.slice(trip.i + 1)) remain += l.len / l.speed;
        const flyDt = Math.min(dt, Math.max(0, remain));
        const st = air.get(unit) ?? freshAir(); air.set(unit, st);
        st.fuelL = Math.max(0, st.fuelL - flyDt * HELICOPTER.burnLph / 3600);
        st.maintenanceH += flyDt / 3600;
      }
      let left = dt;
      while (trip.i < trip.legs.length) {
        const l = trip.legs[trip.i], rest = (l.len - trip.s) / l.speed;
        if (rest > left) { trip.s += left * l.speed; break; }
        left -= rest; trip.i++; trip.s = 0;
      }
      const l = trip.legs[Math.min(trip.i, trip.legs.length - 1)];
      if (l) {
        const k = trip.i >= trip.legs.length ? 1 : trip.s / l.len;
        positions.set(unit, { x: l.a.x + (l.b.x - l.a.x) * k, y: l.a.y + (l.b.y - l.a.y) * k });
      }
      if (trip.i >= trip.legs.length) arrived.push({ unit, to: trip.to });
    }
    for (const a of arrived) trips.delete(a.unit);
    // A helicopter back at base with no fuel reserve or an inspection due goes out of service.
    for (const a of arrived) {
      const u = data().roster[a.unit], st = air.get(a.unit);
      if (!isAirKind(u) || !st || a.to !== u.home) continue;
      const low = st.fuelL <= HELICOPTER.reserveL ? "fuel" : st.maintenanceH >= HELICOPTER.maintenanceLimitH ? "maintenance" : null;
      if (low) { st.out = low; if (data().assigned[a.unit] == null) setStatus(a.unit, "unavailable", { at: a.to, t }); }
    }
    for (const a of arrived) for (const fn of [...arriveListeners]) fn(a, t);
    checkTimers(t);
    return arrived;
  }
  function onArrive(fn) { arriveListeners.add(fn); return () => arriveListeners.delete(fn); }

  // ---- Views (copies; none of them holds the truth) ----
  function unitView(id) {
    const u = data().roster[id];
    if (!u) return null;
    const s = unitState(id);
    return { ...copy(u), status: s.status, label: UNIT_STATUS_LABELS[s.status], at: s.at, since: statusSince.get(id) ?? null, incident: data().assigned[id] ?? null, pos: position(id), air: airView(id) };
  }
  const units = () => Object.keys(data().roster).map(unitView);
  const call = (id) => copy(data().calls[id] ?? null);
  const calls = ({ open = false } = {}) => copy(Object.values(data().calls).filter((c) => !open || c.state !== "ended"));
  const incidentById = (id) => copy(data().incidents[id] ?? null);
  const incidents = ({ open = false } = {}) => copy(Object.values(data().incidents)
    .filter((i) => !open || (i.status !== "cleared" && i.status !== "closed"))
    .sort((a, b) => a.priority - b.priority || a.times.created - b.times.created));
  const radioLog = (id = null) => copy(data().radio.filter((r) => id == null || r.incident === id));

  function recommendFor(id) {
    const inc = need(data().incidents, id, "incident");
    if (!inc.address) return { needs: [], short: [], add: [], reasons: [], priority: null, divert: [], mutualAid: [], hospitals: [] };
    const homes = [...new Set(Object.values(data().roster).filter((u) => !u.mutualAid && (u.kind === "ambALS" || u.kind === "ambBLS")).map((u) => geo.placeOf(u.home)?.node))];
    const coverage = (free) => coverageCost(map, free.filter((u) => u.pos).map((u) => ({ id: u.id, node: geo.nearestNode(u.pos).id })), { homes, hour: hourAt(now), closed: closedEdges(incident) });
    const reported = Object.fromEntries(Object.entries(inc.reported).map(([k, v]) => [k, v.value]));
    const hospitals = hospitalsFor(map, geo.placeOf(inc.address).node, {
      type: inc.type, age: reported.age, hour: hourAt(now), weather: weatherNow(), closed: closedEdges(incident),
      statusOf: (id, t) => hospitalBoard.statusOf(id, t), profileOf: (id) => hospitalBoard.profileOf(id), now, reported,
    });
    // The recommendation shows the arrival time for the response this call will use.
    const code3 = responseModeOf(inc) === "lights";
    const advice = recommend(inc.type, units(), {
      incident: id, reported, priority: inc.priority, coverage, eta: (u) => eta(u.id, inc.address, { code3 }),
      priorityOf: (other) => data().incidents[other]?.priority, stationName: (s) => geo.placeOf(s)?.name ?? s,
    });
    return { ...advice, hospitals };
  }

  /** What a crew has been told. Their own findings are theirs; nothing here reads the patient. */
  function fieldView(unit) {
    const id = data().assigned[unit];
    if (!id) return null;
    const inc = data().incidents[id];
    return {
      incident: id, priority: inc.priority, type: inc.type, status: inc.status, destination: inc.destination,
      address: inc.address, place: geo.placeOf(inc.address), reported: copy(inc.reported), notes: copy(inc.notes),
      radio: copy(data().radio.filter((r) => r.incident === id && (r.to === unit || r.to === "all" || r.from === unit))),
    };
  }

  /** The truth behind a call or an incident. For the simulation only, never for a dispatcher screen. */
  function truth(id) {
    const callId = data().truth[id] ? id : data().incidents[id]?.calls.find((c) => data().truth[c]);
    return copy(data().truth[callId] ?? null);
  }

  /** The incident's history, from the facts that were actually posted: [{ t, kind, text, unit }]. */
  function timeline(id) {
    const inc = need(data().incidents, id, "incident");
    const mine = new Set(inc.calls);
    const sign = (u) => data().roster[u]?.callsign ?? u;
    const where = (b) => geo.placeOf(b)?.name ?? b;
    const out = [];
    let located = false;
    const add = (e, kind, text, unit = null) => out.push({ t: e.t, seq: e.seq, kind, text, unit });
    const locate = (e, address) => { if (address && !located) { located = true; add(e, "location", `Location established: ${where(address)}`); } };
    for (const e of incident.log) {
      const f = e.fact, type = e.type.startsWith("dispatch.") ? e.type.slice(9) : null;
      if (!type || (f.incident ? f.incident !== id : f.id !== id && !mine.has(f.call))) continue;
      if (type === "ring") add(e, "call", "Call received");
      else if (type === "answer") add(e, "call", "Call answered");
      else if (type === "end") add(e, "call", f.by === "caller" ? "Caller hung up" : f.by === "lost" ? "Call dropped" : "Call ended");
      else if (type === "heard") locate(e, f.fields.address);
      else if (type === "open") add(e, "incident", `Incident ${id} created`);
      else if (type === "report") {
        locate(e, f.fields.address);
        const said = Object.entries(f.fields).filter(([k]) => k !== "address")
          .map(([k, v]) => (k === "type" ? INCIDENT_TYPES[v]?.label : k === "priority" ? PRIORITIES[v]?.label : `${FIELD_WORDS[k] ?? k}: ${String(v).replace(/\.$/, "")}`)).filter(Boolean);
        if (said.length) add(e, "info", `${f.from === "dispatcher" || f.from === "caller" ? "Updated" : `${sign(f.from)} reports`}: ${said.join(", ")}`);
      } else if (type === "note") add(e, "note", `Note: ${f.text}`);
      else if (type === "assign") add(e, "unit", `${sign(f.unit)} assigned`, f.unit);
      else if (type === "release") add(e, "unit", `${sign(f.unit)} taken off the call`, f.unit);
      else if (type === "unitStatus" && f.status !== "assigned") add(e, "unit", `${sign(f.unit)}: ${UNIT_STATUS_LABELS[f.status]}`, f.unit);
      else if (type === "timer") add(e, "timer", timerText(sign(f.unit), UNIT_STATUS_LABELS[f.status], f.limitS), f.unit);
      else if (type === "radio") add(e, "radio", `${f.from === "dispatch" ? "Dispatch" : sign(f.from)}: ${f.text}`, f.unit);
      else if (type === "destination") add(e, "info", `Destination: ${where(f.hospital)}`);
      else if (type === "response") add(e, "info", `Response: ${f.mode === "auto" ? "automatic by priority" : responseText({ responseMode: f.mode })}`);
      else if (type === "close") add(e, "incident", `Incident closed: ${f.disposition}`);
    }
    return out.sort((a, b) => a.t - b.t || a.seq - b.seq);
  }

  /** Per ambulance station: how many ambulances are free there or heading back. */
  function coverage() {
    const all = units().filter((u) => u.kind === "ambALS" || u.kind === "ambBLS");
    return [...new Set(all.filter((u) => !u.mutualAid).map((u) => u.home))].map((id) => ({
      station: geo.placeOf(id), total: all.filter((u) => u.home === id).length,
      free: all.filter((u) => u.home === id && !u.incident && (u.status === "available" || u.status === "clear")).length,
    }));
  }

  /** The shift as plain JSON-safe data: the incident state, the clock and where every unit is. */
  const save = () => copy({ incident: incident.snapshot(), now, startHour, weather: weatherNow(), positions: [...positions], trips: [...trips], air: [...air] });

  return {
    incident, map, geo, save,
    get time() { return now; },
    get hour() { return hourAt(now); },
    get weather() { return weatherNow(); },
    hourAt,
    on: (type, fn) => incident.on(type, fn),
    ring, answer, hold, hangUp, line, heard,
    create, link, report, note, destination, response, close,
    assign, unassign, send, status: setStatus, outOfService, inService, mutualAid, released: (s) => RELEASED.includes(s),
    airStatus: airView, refuel, service,
    radio,
    position, place, drive, stop, eta, tripOf, step, onArrive,
    units, unit: unitView, call, calls, incidents, incidentById, radioLog, recommend: recommendFor,
    fieldView, truth, timeline, coverage,
    placeOf: geo.placeOf, findAddress: geo.findAddress,
    hospitals: () => map.buildings.filter((b) => b.type === "hospital").map((b) => {
      const status = hospitalBoard.statusOf(b.id, now);
      return { ...geo.placeOf(b.id), capabilities: b.capabilities ?? [], designations: b.designations ?? null,
        diversion: status?.diversion?.level ?? "open", status };
    }),
    hospitalBoard: () => hospitalBoard,
    hospitalStatus: (id) => hospitalBoard.statusOf(id, now),
    hospitalProfile: (id) => hospitalBoard.profileOf(id),
  };
}
