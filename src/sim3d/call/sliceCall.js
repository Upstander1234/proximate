// sliceCall.js: the vertical-slice call runtime, first part (proposal section 12,
// flow steps 2-3): dispatch tones, the call on the MDT with an address, a GPS route
// drawn on the MDT and on the road, and arrival detection at the address.
// Dispatch text comes from the scenario's own `dispatch` lines, never its title
// (the title states findings the crew has not seen yet).
import { DynamicTexture, StandardMaterial, MeshBuilder, Color3, Vector3, VertexBuffer } from "@babylonjs/core";
import { buildRoadGraph, route, tripPolyline } from "../traffic/traffic.js";
import { clockHM } from "./callClock.js";
import { speedMphText } from "./hudText.js";
import { playServiceTone } from "../audio/serviceTone.js";


/** Nearest node by straight distance. */
function nearestNode(map, x, y) {
  let best = null, bd = Infinity;
  for (const n of map.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = n; } }
  return best;
}

/**
 * createSliceCall(scene, { map, scenario, address, mdtMesh, dispatchAt, audio, notes })
 * address: a building record id in map.buildings. mdtMesh: the MDT screen mesh (or null).
 * audio: returns the AudioContext once the player has unlocked audio (or null).
 * radio: returns the radio's sound (audio/radio.js) on that context, or null.
 * closed: returns the edge ids nobody can drive (incident/domains/roads.js), or null.
 * notes: returns the caller lines shown so far on the MDT, or null for the scenario's dispatch lines.
 * Returns { state, update(dt, t, amb), dispatchNow(), setDispatchAt(t), log }.
 * setDispatchAt(t): when the call comes, in the same seconds as t (update's clock). The station
 * sets it once it is ready instead of a fixed wait from page load; Infinity waits for P or the board.
 */
export function createSliceCall(scene, { map, scenario, address, mdtMesh = null, dispatchAt = 15, audio = () => null, radio = () => null, roadLine = false, closed = () => null, startHour = 14, notes = null, service = "ems", unitStatus = null }) {
  const g = buildRoadGraph(map);
  const bld = map.buildings.find((b) => b.id === address);
  const ground = !bld ? map.callGround ?? null : null;
  const name = bld?.name ?? ground?.name ?? "the call";
  const node = map.nodes.find((n) => n.id === (bld ? bld.node : ground?.node));
  const target = ground ? { ...ground.center } : { x: node.x + (bld.offset?.dx ?? 0), y: node.y - (bld.offset?.dy ?? 0) };
  // A ground place is reached at its roadhead; the patient is the walking distance beyond it.
  const arriveAt = ground ? { ...ground.roadPoint } : target;
  const log = [];
  const state = { phase: "available", t: 0, dispatchedAt: null, arrivedAt: null, routeNodes: null, etaS: null, distM: null, dispatchAt: Number.isFinite(dispatchAt) ? dispatchAt : Infinity };
  const note = (t, text) => log.push({ t, text });

  // MDT screen: a canvas texture on the screen mesh, emissive so it reads in the cab.
  let tex = null;
  if (mdtMesh) {
    tex = new DynamicTexture("mdtTex", { width: 768, height: 480 }, scene, true);
    const m = new StandardMaterial("mdtMat", scene);
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
    m.emissiveTexture = tex; m.disableLighting = true;
    m.backFaceCulling = false; // the glTF root mirrors z, which flips winding
    mdtMesh.material = m;
    planarUVs(mdtMesh);
  }

  // Route ribbon on the road, rebuilt when the route changes.
  let ribbon = null, routeKey = "";
  function drawRoute(path) {
    if (!roadLine) return; // no painted line in the real world; dev aid only
    const key = path.map((r) => r.e.id).join(",");
    if (key === routeKey) return;
    routeKey = key;
    ribbon?.dispose();
    const poly = tripPolyline(g, path, 0);
    const pts = poly.pts.map((p) => new Vector3(p.x, 0.06, p.y));
    if (pts.length < 2) return;
    ribbon = MeshBuilder.CreateTube("gpsRoute", { path: pts, radius: 0.25, tessellation: 4, updatable: false }, scene);
    const m = new StandardMaterial("gpsMat", scene);
    m.emissiveColor = new Color3(0.2, 0.6, 1); m.diffuseColor = Color3.Black(); m.alpha = 0.55; m.disableLighting = true;
    ribbon.material = m; ribbon.isPickable = false;
  }

  function tones() {
    // Each service has its own synthesized alert rhythm and pitch (audio/serviceTone.js). The page
    // comes over the radio when the sound stage is up, otherwise straight to the speakers.
    const audioCtx = audio();
    if (!audioCtx) return;
    const air = radio();
    playServiceTone(audioCtx, service, air?.input ?? audioCtx.destination, {
      level: air ? 0.05 : 0.12, at: audioCtx.currentTime, hold: (seconds) => air?.hold(seconds),
    });
  }

  function dispatchNow(t = state.t) {
    if (state.phase !== "available") return;
    state.phase = "enroute"; state.dispatchedAt = t;
    note(t, `Dispatched: ${name}. ${scenario.dispatch.join(" ")}`);
    tones();
  }

  /** Move the dispatch time; NaN and null mean no timer (wait for P or the call board). */
  function setDispatchAt(t) {
    state.dispatchAt = Number.isFinite(t) ? t : Infinity;
  }

  function arriveNow(t = state.t) {
    if (state.phase !== "enroute") return;
    state.phase = "onScene"; state.arrivedAt = t;
    const walk = ground ? ` The nearest road ends ${Math.round(ground.walkM)} m from the sand. Follow the sand access path on foot.` : "";
    note(t, `On scene at ${name}.${walk} Response ${fmt(t - state.dispatchedAt)}.`);
    ribbon?.dispose(); ribbon = null;
  }

  let lastDraw = -1, lastRoute = -1;
  function update(dt, t, amb) {
    state.t = t;
    if (state.phase === "available" && t >= state.dispatchAt) dispatchNow(t);
    if (state.phase === "enroute" || state.phase === "onScene") {
      // Re-route every 2 s from the node nearest the ambulance.
      if (t - lastRoute > 2) {
        lastRoute = t;
        const from = nearestNode(map, amb.x, amb.y);
        const found = from.id === node.id ? [] : route(g, from.id, node.id, closed());
        const path = found ?? []; // null: closed roads have cut the address off
        state.routeNodes = [from.id, ...path.map((r) => r.b.id)];
        let dist = Math.hypot(from.x - amb.x, from.y - amb.y), eta = 0;
        for (const r of path) { dist += r.len; eta += r.len / r.speed; }
        state.distM = found ? dist + Math.hypot(target.x - node.x, target.y - node.y) : null;
        state.etaS = found ? eta + 20 : null;
        if (path.length) drawRoute(path); else { ribbon?.dispose(); ribbon = null; routeKey = ""; }
      }
      const dTarget = Math.hypot(amb.x - arriveAt.x, amb.y - arriveAt.y);
      const speed = Math.hypot(amb.vx, amb.vy);
      if (state.phase === "enroute" && dTarget < 45 && speed < 0.5) arriveNow(t);
    }
    if (tex && t - lastDraw > 0.25) { lastDraw = t; drawMdt(amb); }
  }

  // The MDT map panel is the whole city's street graph, which never changes, so it is drawn once
  // into its own canvas and copied in on each redraw; only the route, target and ambulance move.
  const PANEL_X = 250, PANEL_Y = 36, PANEL_W = 255, PANEL_H = 278;
  let panel = null, panelScale = 1;
  const panelPoint = (x, y) => [PANEL_X + 10 + x * panelScale, PANEL_Y + PANEL_H - 10 - y * panelScale];
  function roadPanel() {
    if (panel) return panel;
    panel = document.createElement("canvas"); panel.width = 512; panel.height = 320;
    const pc = panel.getContext("2d");
    panelScale = Math.min(PANEL_W / map.bounds.width, PANEL_H / map.bounds.height) * 0.92;
    pc.fillStyle = "#101E24"; pc.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    pc.save(); pc.beginPath(); pc.rect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H); pc.clip();
    pc.lineWidth = 3; pc.strokeStyle = "#4A5A60"; pc.beginPath();
    for (const e of map.edges) { const a = g.nodeById.get(e.from), b = g.nodeById.get(e.to); pc.moveTo(...panelPoint(a.x, a.y)); pc.lineTo(...panelPoint(b.x, b.y)); }
    pc.stroke(); pc.restore();
    return panel;
  }

  // The MDT: status bar, call card, and a north-up map with the route.
  function drawMdt(amb) {
    const c = tex.getContext(), W = 512, H = 320;
    // A sharper canvas at 1.5x, drawn in the old 512x320 coordinates.
    c.setTransform(1.5, 0, 0, 1.5, 0, 0);
    c.fillStyle = "#0B1418"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#16323C"; c.fillRect(0, 0, W, 28);
    c.font = "bold 16px sans-serif"; c.fillStyle = "#CFE8F0";
    const snap = unitStatus?.();
    const status = snap?.label ? String(snap.label).toUpperCase() : ({ available: "AVAILABLE", enroute: "EN ROUTE", onScene: "ON SCENE" }[state.phase]);
    c.fillText(`MEDIC 1   ${status}`, 10, 20);
    c.fillText(clockHM(startHour, state.t), W - 70, 20);
    if (state.phase === "available") {
      c.font = "18px sans-serif"; c.fillStyle = "#7FA8B4"; c.fillText("No active call", 20, 70);
      const next = nextCallText(state.t, state.dispatchAt);
      if (next) { c.font = "15px sans-serif"; c.fillStyle = "#9CC3CF"; c.fillText(next, 20, 98); }
    } else {
      c.font = "bold 20px sans-serif"; c.fillStyle = "#FFD27A"; c.fillText(bld ? bld.name.toUpperCase() : name.toUpperCase(), 12, 56);
      c.font = "600 15px sans-serif"; c.fillStyle = "#E4EEF1";
      drawNotes(c, notes ? notes() : (scenario.dispatch ?? []), 82);
      c.font = "15px sans-serif"; c.fillStyle = "#9CC3CF";
      if (state.phase === "enroute" && state.distM != null) {
        c.fillText(`${(state.distM / 1609.34).toFixed(2)} mi`, 12, 222);
        c.fillText(`ETA ${fmt(state.etaS)}`, 12, 240);
      } else if (state.phase === "enroute" && state.routeNodes) c.fillText("No open route", 12, 222);
      c.fillText(`Code 3`, 12, 258);
      // Map panel: the cached roads, then the route, target and ambulance on top.
      c.drawImage(roadPanel(), 0, 0);
      c.save(); c.beginPath(); c.rect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H); c.clip(); // roads past the old core run off the panel
      const P = panelPoint;
      if (state.routeNodes?.length > 1 && state.phase === "enroute") {
        c.strokeStyle = "#3DA5FF"; c.lineWidth = 4; c.beginPath();
        state.routeNodes.forEach((id, i) => { const n = g.nodeById.get(id); i ? c.lineTo(...P(n.x, n.y)) : c.moveTo(...P(n.x, n.y)); });
        c.stroke();
      }
      const [tx, ty] = P(target.x, target.y);
      c.fillStyle = "#FF5A4A"; c.beginPath(); c.arc(tx, ty, 6, 0, Math.PI * 2); c.fill();
      const [ax, ay] = P(amb.x, amb.y);
      c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(ax, ay, 5, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    // Five unit status buttons drawn on the cab screen; the current one is lit.
    const ids = ["available", "responding", "onScene", "transporting", "atHospital"];
    const short = { available: "AVAIL", responding: "RESP", onScene: "SCENE", transporting: "TRANS", atHospital: "HOSP" };
    ids.forEach((id, i) => {
      const x = 8 + i * 45, y = 268, w = 42, h = 22, on = snap?.current === id;
      c.fillStyle = on ? "#FFD27A" : "#12303A"; c.fillRect(x, y, w, h);
      c.strokeStyle = on ? "#FFE3A3" : "#3C6672"; c.lineWidth = 1; c.strokeRect(x, y, w, h);
      c.fillStyle = on ? "#0B1418" : "#9CC3CF"; c.font = "bold 9px sans-serif"; c.fillText(short[id], x + 4, y + 7);
    });
    c.font = "13px sans-serif"; c.fillStyle = "#7FA8B4";
    c.fillText(speedMphText(Math.hypot(amb.vx, amb.vy)), 12, H - 12);
    tex.update();
  }

  return { state, update, dispatchNow, arriveNow, setDispatchAt, log, target, arriveAt, address: name, notes: () => (notes ? notes() : (scenario.dispatch ?? [])) };
}

/** MDT line under "No active call": the wait shown until the call comes, or "" when no timer runs. */
export function nextCallText(t, dispatchAt) {
  if (!Number.isFinite(dispatchAt)) return "";
  const s = Math.max(0, Math.ceil(dispatchAt - t));
  return s > 0 ? `Next call in ${s} s` : "Dispatch incoming";
}

const fmt = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function wrapRows(c, text, w) {
  const rows = [];
  let line = "";
  for (const word of String(text ?? "").split(/\s+/).filter(Boolean)) {
    const t = line ? line + " " + word : word;
    if (c.measureText(t).width > w && line) { rows.push(line); line = word; } else line = t;
  }
  if (line) rows.push(line);
  return rows;
}
function drawNotes(c, lines, y) {
  c.fillStyle = "#FFE3A3";
  c.fillText("CALL NOTES", 12, y - 8);
  for (const text of lines ?? []) {
    const rows = wrapRows(c, text, 214);
    if (!rows.length) continue;
    if (y + rows.length * 16 > 202) break;
    c.fillStyle = "#FFE3A3"; c.fillText("-", 12, y);
    c.fillStyle = "#E4EEF1";
    for (const row of rows) { c.fillText(row, 23, y); y += 16; }
  }
}

// The screen box comes from Blender with cube-unwrap UVs (each face a quarter cell of
// one atlas), so every face is remapped to the full texture: u along world +x and v
// along world +y, projected into each face's plane.
function planarUVs(mesh) {
  mesh.computeWorldMatrix(true);
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
  const wm = mesh.getWorldMatrix();
  const n = pos.length / 3, uv = new Float32Array(n * 2);
  const P = [];
  for (let i = 0; i < n; i++) P.push(Vector3.TransformCoordinates(new Vector3(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]), wm));
  const idx = mesh.getIndices();
  // Group vertices by face via the index triangles' normals.
  const normal = new Array(n);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const nn = Vector3.Cross(P[b].subtract(P[a]), P[c].subtract(P[a])).normalize();
    normal[a] = normal[b] = normal[c] = nn;
  }
  const groups = new Map();
  for (let i = 0; i < n; i++) {
    const k = normal[i] ? normal[i].asArray().map((v) => v.toFixed(2)).join() : "x";
    (groups.get(k) ?? groups.set(k, []).get(k)).push(i);
  }
  for (const ids of groups.values()) {
    const N = normal[ids[0]] ?? Vector3.Up();
    const proj = (w) => w.subtract(N.scale(Vector3.Dot(w, N)));
    let U = proj(new Vector3(1, 0, 0)); if (U.length() < 0.3) U = proj(new Vector3(0, 0, 1));
    U.normalize();
    const V = Vector3.Cross(N, U).normalize().scale(-1);
    const us = ids.map((i) => Vector3.Dot(P[i], U)), vs = ids.map((i) => Vector3.Dot(P[i], V));
    const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    // Flipped in both axes: measured on screen, the unflipped mapping read rotated 180 degrees.
    ids.forEach((i, k) => { uv[2 * i] = 1 - (us[k] - u0) / Math.max(1e-6, u1 - u0); uv[2 * i + 1] = 1 - (vs[k] - v0) / Math.max(1e-6, v1 - v0); });
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uv);
  // The screen is 2 mm proud of its housing, but the housing's outline shell is
  // 8 mm thick and hides it; inflate the screen box 12 mm along each face normal.
  const inv = wm.clone().invert();
  const out = new Float32Array(pos.length);
  for (let i = 0; i < n; i++) {
    const w = P[i].add((normal[i] ?? Vector3.Zero()).scale(0.012));
    const l = Vector3.TransformCoordinates(w, inv);
    out[3 * i] = l.x; out[3 * i + 1] = l.y; out[3 * i + 2] = l.z;
  }
  mesh.setVerticesData(VertexBuffer.PositionKind, out);
  mesh.refreshBoundingInfo();
}
