// emergencyTraffic.js: other crews working background calls on the existing road graph.
// Pure logic, no Babylon. Each unit starts at a station, runs lights and siren to a call
// address, waits a few seconds, and returns to quarters before taking another call.
// The fleet is capped and units far from the player are skipped until the player comes near.
import { buildRoadGraph, route, tripPolyline, sampleAtInto } from "./traffic.js";

export const MAX_BACKGROUND_UNITS = 4;
export const BACKGROUND_CULL_M = 380;

// Which vehicle type answers a station vehicle key, and which street model draws it.
const KIND_BY_VEHICLE = { ambALS: "ambulance", ambBLS: "ambulance", engine: "engine", truck: "engine", patrol: "police" };
export const MODEL_BY_KIND = { ambulance: "rescue", engine: "engine", police: "police" };
const SPEED = { ambulance: 16, engine: 13, police: 18 }; // m/s, lights and siren [G]
const STRIPE = { ambulance: "ambulance", engine: "fire", police: "police" };

/** Station nodes on the map that can put a background unit on the road. */
export function emergencyStations(map) {
  const out = [];
  for (const b of map.buildings ?? []) {
    if (!b.node || !b.vehicles) continue;
    for (const key of Object.keys(b.vehicles)) {
      const kind = KIND_BY_VEHICLE[key];
      if (kind && (b.vehicles[key] ?? 0) > 0) { out.push({ building: b.id, kind, node: b.node, name: b.name ?? b.id }); break; }
    }
  }
  return out;
}

/** A capped list of background vehicles, one per station until the cap is reached. */
export function pickBackgroundUnits(map, count = MAX_BACKGROUND_UNITS) {
  const cap = Math.max(0, Math.min(MAX_BACKGROUND_UNITS, Math.floor(count)));
  const stations = emergencyStations(map);
  const out = [], used = new Set();
  const add = (st) => { if (out.length < cap && !used.has(st.building) && st.node) { used.add(st.building); out.push(st); } };
  // Start with one ambulance, one engine and one police unit when the map has them, then fill.
  for (const kind of ["ambulance", "engine", "police"]) {
    const st = stations.find((s) => s.kind === kind && !used.has(s.building));
    if (st) add(st);
  }
  for (const st of stations) add(st);
  return out.slice(0, cap);
}

const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

/**
 * createEmergencyTraffic(map, opts) -> { units, step(dt, t, focus), maxDistance, maxUnits }.
 * opts: count (capped at MAX_BACKGROUND_UNITS), rng, maxDistance, hour, callNodes (override
 * destinations for checks).
 */
export function createEmergencyTraffic(map, { rng = Math.random, count = MAX_BACKGROUND_UNITS,
  maxDistance = BACKGROUND_CULL_M, callNodes = null } = {}) {
  const g = buildRoadGraph(map);
  const selected = pickBackgroundUnits(map, count);
  const roadNodes = (map.nodes ?? []).filter((n) => (g.out.get(n.id)?.length ?? 0) > 0).map((n) => n.id);
  const candidates = (callNodes?.length ? callNodes : roadNodes).filter((id) => g.nodeById.has(id));
  const units = [];
  let nextId = 0;

  function assign(unit, to) {
    const start = unit.atNode;
    if (!to || to === start) return false;
    const r = route(g, start, to);
    if (!r?.length) return false;
    unit.path = r;
    unit.poly = tripPolyline(g, r, 0);
    unit.s = 0;
    unit.to = to;
    unit.speed = SPEED[unit.kind] ?? 14;
    place(unit);
    return true;
  }
  function dispatchCall(unit) {
    for (let tries = 0; tries < 10; tries++) {
      const to = pick(candidates, rng);
      if (to && to !== unit.atNode && assign(unit, to)) { unit.phase = "call"; unit.lights = true; return true; }
    }
    return false;
  }
  function dispatchReturn(unit) {
    if (unit.atNode !== unit.home && assign(unit, unit.home)) { unit.phase = "returning"; unit.lights = true; return true; }
    unit.phase = "idle"; unit.lights = false; unit.wait = 1 + rng() * 2; return false;
  }
  function place(unit) {
    const q = sampleAtInto(unit.poly, unit.s, unit.pos ?? (unit.pos = { x: 0, y: 0, ux: 0, uy: 0 }));
    unit.x = q.x; unit.y = q.y; unit.hx = q.ux; unit.hy = q.uy;
  }

  for (let i = 0; i < selected.length; i++) {
    const st = selected[i];
    const unit = { id: nextId++, kind: st.kind, model: MODEL_BY_KIND[st.kind] ?? "rescue", stripe: STRIPE[st.kind] ?? st.kind,
      home: st.node, atNode: st.node, station: st.building, phase: "idle", wait: 0, lights: false,
      x: 0, y: 0, hx: 0, hy: 1, speed: 0, s: 0, path: null, poly: null, pos: null, active: true };
    const at = g.nodeById.get(st.node);
    if (at) { unit.x = at.x; unit.y = at.y; }
    if (dispatchCall(unit)) unit.wait = i * 0.7;
    units.push(unit);
  }

  function step(dt, t, focus = null) {
    for (const unit of units) {
      const far = focus ? Math.hypot(focus.x - unit.x, focus.y - unit.y) > maxDistance : false;
      unit.active = !far;
      if (far) { unit.speed = 0; continue; }
      if (unit.wait > 0) { unit.wait = Math.max(0, unit.wait - dt); continue; }
      if (!unit.poly) {
        if (unit.phase === "wait") { if (!dispatchReturn(unit)) continue; }
        else if (unit.phase === "idle") { if (!dispatchCall(unit)) continue; }
        else continue;
      }
      if (!(unit.speed > 0)) unit.speed = SPEED[unit.kind] ?? 14;
      unit.s += unit.speed * dt;
      if (unit.s >= unit.poly.len) {
        unit.s = unit.poly.len;
        place(unit);
        unit.atNode = unit.to;
        if (unit.phase === "call") { unit.phase = "wait"; unit.lights = false; unit.wait = 4; unit.poly = null; }
        else { unit.phase = "idle"; unit.lights = false; unit.wait = 2; unit.poly = null; }
        continue;
      }
      place(unit);
    }
  }

  return { units, step, maxDistance, maxUnits: MAX_BACKGROUND_UNITS, graph: g, stations: selected };
}
