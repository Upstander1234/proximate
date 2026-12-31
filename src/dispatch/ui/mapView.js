// mapView.js: the dispatcher's live map, drawn from the same city the 3D game drives in
// (sim3d/world/maps). North up, pan and zoom. No React and no Babylon, so a node check can run the
// projection and the picking, and the wall displays in the 3D room can draw the same picture.
import { GEOGRAPHY } from "../../sim3d/world/maps/region.js";
import { NEIGHBORHOODS } from "../../sim3d/world/maps/cityMap.js";

// Keyed by the core's unit statuses (../core/types.js).
export const UNIT_COLORS = {
  available: "#7BD88F", clear: "#A9E0B4", requested: "#C9B8FF", assigned: "#C9B8FF", dispatched: "#FFC457", enroute: "#FFA53D",
  onscene: "#FF5A45", patientContact: "#FF7D9C", transporting: "#E178F0", atHospital: "#59D0E8", unavailable: "#6B6F66",
};
export const PRIORITY_COLORS = { 1: "#FF5A45", 2: "#FFA53D", 3: "#E7D84B", 4: "#7BC47F" };
export const AGENCY_COLORS = { ems: "#59A8FF", fire: "#FF6B4A", police: "#8C8CFF" };
const FACILITY = { hospital: ["H", "#E8E6DD"], emsStation: ["E", "#59A8FF"], fireStation: ["F", "#FF6B4A"], policeStation: ["P", "#8C8CFF"] };

const MIN_SCALE = 0.03, MAX_SCALE = 3; // px per meter
// At or below this scale the map is zoomed out: unit labels that would overlap are hidden so the
// ones left can be read. Zoomed in, every unit keeps its label as before. [G]
export const LABEL_MIN_SCALE = 0.2;

/** Which unit labels fit without touching each other or an already placed label (e.g. an incident). */
export function fitUnitLabels(entries, blocked = [], pad = 2) {
  const placed = blocked.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
  const keep = new Set();
  const order = [...entries].sort((a, b) => a.priority - b.priority || (a.order ?? 0) - (b.order ?? 0));
  for (const e of order) {
    // Selected and own units always keep their label, even over another label.
    const hits = e.priority > 0 && placed.some((b) => Math.abs(b.x - e.x) * 2 < b.w + e.w + pad * 2 && Math.abs(b.y - e.y) * 2 < b.h + e.h + pad * 2);
    if (hits) continue;
    keep.add(e.id);
    placed.push({ x: e.x, y: e.y, w: e.w, h: e.h });
  }
  return keep;
}
const unitLabelPriority = (u, selected) => (selected?.id === u.id || u.own || u.player ? 0
  : u.incident || (u.status && u.status !== "available" && u.status !== "clear") ? 1 : 2);

const ROAD = { // screen width in px at a scale (px per m), color, the smallest scale it is drawn at
  highway: { color: "#8A8F82", width: (k) => Math.max(1.6, 22 * k), from: 0 },
  arterial: { color: "#666C60", width: (k) => Math.max(1, 14 * k), from: 0 },
  street: { color: "#3F453D", width: (k) => Math.max(0.6, 9 * k), from: 0.09 },
  lane: { color: "#333831", width: (k) => Math.max(0.5, 5 * k), from: 0.25 },
};
const classOf = (type) => (type === "highway" || type === "freeway" ? "highway" : type === "arterial" ? "arterial" : type === "lane" || type === "alley" || type === "ramp" ? "lane" : "street");

/** The parts of the city the map draws, worked out once. */
export function prepareMap(map) {
  const node = new Map(map.nodes.map((n) => [n.id, n]));
  const roads = { highway: [], arterial: [], street: [], lane: [] };
  const seen = new Set();
  const named = new Map();
  for (const e of map.edges) {
    const a = node.get(e.from), b = node.get(e.to);
    if (!a || !b) continue;
    const key = e.from < e.to ? `${e.from} ${e.to}` : `${e.to} ${e.from}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const cls = classOf(e.type);
    roads[cls].push([a.x, a.y, b.x, b.y]);
    if (!e.name) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y), was = named.get(e.name);
    if (!was || len > was.len) named.set(e.name, { name: e.name, len, cls, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle: Math.atan2(a.y - b.y, b.x - a.x) });
  }
  const facilities = map.buildings.filter((b) => FACILITY[b.type] && (b.pos || node.get(b.node)))
    .map((b) => ({ id: b.id, type: b.type, name: b.name, x: (b.pos ?? node.get(b.node)).x, y: (b.pos ?? node.get(b.node)).y }));
  const bounds = map.region?.bounds ?? map.bounds;
  return { roads, facilities, streets: [...named.values()], bounds };
}

/** A view: the world point at the middle of the canvas and the pixels per meter. */
export function createView({ x, y, scale, width, height }) { return { x, y, scale, width, height }; }
export const toScreen = (v, x, y) => [v.width / 2 + (x - v.x) * v.scale, v.height / 2 - (y - v.y) * v.scale];
export const toWorld = (v, sx, sy) => [v.x + (sx - v.width / 2) / v.scale, v.y - (sy - v.height / 2) / v.scale];
export const fitView = (bounds, width, height) => createView({
  x: bounds.width / 2, y: bounds.height / 2, width, height,
  scale: Math.max(MIN_SCALE, Math.min(width / bounds.width, height / bounds.height) * 0.96),
});
/** Zoom by `factor`, keeping the world point under (sx, sy) where it is. */
export function zoomAt(v, sx, sy, factor) {
  const [wx, wy] = toWorld(v, sx, sy);
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, v.scale * factor));
  return { ...v, scale, x: wx - (sx - v.width / 2) / scale, y: wy + (sy - v.height / 2) / scale };
}
export const panBy = (v, dx, dy) => ({ ...v, x: v.x - dx / v.scale, y: v.y + dy / v.scale });
export const centerOn = (v, x, y, scale = v.scale) => ({ ...v, x, y, scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale)) });

function poly(c, v, points) {
  c.beginPath();
  points.forEach(([x, y], i) => { const [sx, sy] = toScreen(v, x, y); if (i) c.lineTo(sx, sy); else c.moveTo(sx, sy); });
}

/** Water, parks of the region, streets and names. */
export function drawBase(c, prepared, v) {
  c.fillStyle = "#12140F"; c.fillRect(0, 0, v.width, v.height);
  c.lineCap = "round"; c.lineJoin = "round";
  const rect = ([x0, y0, x1, y1], color) => {
    const [a, b] = toScreen(v, x0, y1), [d, e] = toScreen(v, x1, y0);
    c.fillStyle = color; c.fillRect(a, b, d - a, e - b);
  };
  for (const r of GEOGRAPHY.woodland) rect(r, "#17241A");
  for (const r of GEOGRAPHY.farmland) rect(r, "#1D2115");
  for (const r of GEOGRAPHY.beach) rect(r, "#242116");
  // The ocean west of x = 0 and the bay south of y = 0.
  const [ox, oy] = toScreen(v, 0, 0);
  c.fillStyle = "#132430";
  if (ox > 0) c.fillRect(0, 0, ox, v.height);
  if (oy < v.height) c.fillRect(0, oy, v.width, v.height - oy);
  c.strokeStyle = "#1B3A4D";
  for (const w of [...GEOGRAPHY.rivers, ...GEOGRAPHY.channels]) { c.lineWidth = Math.max(1.5, w.width * v.scale); poly(c, v, w.line); c.stroke(); }
  c.fillStyle = "#1B3A4D";
  for (const l of GEOGRAPHY.lakes) { const [x, y] = toScreen(v, l.c[0], l.c[1]); c.beginPath(); c.arc(x, y, l.r * v.scale, 0, Math.PI * 2); c.fill(); }

  for (const cls of ["lane", "street", "arterial", "highway"]) {
    const style = ROAD[cls];
    if (v.scale < style.from) continue;
    c.strokeStyle = style.color; c.lineWidth = style.width(v.scale);
    c.beginPath();
    for (const [x0, y0, x1, y1] of prepared.roads[cls]) {
      const [a, b] = toScreen(v, x0, y0), [d, e] = toScreen(v, x1, y1);
      if (Math.max(a, d) < 0 || Math.min(a, d) > v.width || Math.max(b, e) < 0 || Math.min(b, e) > v.height) continue;
      c.moveTo(a, b); c.lineTo(d, e);
    }
    c.stroke();
  }

  c.textAlign = "center"; c.textBaseline = "middle";
  if (v.scale >= 0.3) {
    c.font = "500 10px 'IBM Plex Mono', monospace"; c.fillStyle = "#A9AB9F";
    const taken = [];
    for (const s of prepared.streets) {
      const [x, y] = toScreen(v, s.x, s.y);
      if (x < 0 || x > v.width || y < 0 || y > v.height || taken.some(([a, b]) => Math.abs(a - x) < 190 && Math.abs(b - y) < 70)) continue;
      taken.push([x, y]);
      const angle = s.angle > Math.PI / 2 ? s.angle - Math.PI : s.angle < -Math.PI / 2 ? s.angle + Math.PI : s.angle;
      c.save(); c.translate(x, y); c.rotate(angle); c.fillText(s.name, 0, -7); c.restore();
    }
  } else {
    c.font = "600 11px 'Barlow Condensed', sans-serif"; c.fillStyle = "#70756A";
    if (v.scale >= 0.12) {
      for (const n of NEIGHBORHOODS) { const [x, y] = toScreen(v, (n.rect[0] + n.rect[2]) / 2, (n.rect[1] + n.rect[3]) / 2); c.fillText(n.name.toUpperCase(), x, y); }
    }
  }
}

/**
 * The live layer: stations and hospitals, coverage circles, unit routes, incidents and units.
 * Returns what can be clicked, [{ kind: "unit"|"incident"|"facility", id, x, y, r }] in screen px.
 */
export function drawLive(c, prepared, v, { units = [], incidents = [], phones = [], selected = null, coverage = false, blink = false } = {}) {
  const hits = [];
  const inView = (x, y) => x > -20 && x < v.width + 20 && y > -20 && y < v.height + 20;
  c.textAlign = "center"; c.textBaseline = "middle"; c.lineCap = "round"; c.lineJoin = "round";

  if (coverage) {
    c.strokeStyle = "#59A8FF55"; c.fillStyle = "#59A8FF12"; c.lineWidth = 1;
    for (const u of units) {
      if (u.agency !== "ems" || !(u.status === "available" || u.status === "clear") || u.x == null) continue;
      const [x, y] = toScreen(v, u.x, u.y);
      c.beginPath(); c.arc(x, y, COVERAGE_M * v.scale, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }

  for (const f of prepared.facilities) {
    const [x, y] = toScreen(v, f.x, f.y);
    if (!inView(x, y)) continue;
    const [letter, color] = FACILITY[f.type];
    c.fillStyle = "#0E100E"; c.strokeStyle = color; c.lineWidth = 1.5;
    c.fillRect(x - 7, y - 7, 14, 14); c.strokeRect(x - 7, y - 7, 14, 14);
    c.fillStyle = color; c.font = "700 10px 'IBM Plex Mono', monospace"; c.fillText(letter, x, y + 0.5);
    if (v.scale >= 0.3) { c.fillStyle = "#A9AB9F"; c.font = "500 10px 'IBM Plex Mono', monospace"; c.fillText(f.name, x, y + 17); }
    hits.push({ kind: "facility", id: f.id, x, y, r: 8 });
  }

  for (const u of units) {
    if (!u.route?.length) continue;
    c.strokeStyle = (UNIT_COLORS[u.status] ?? "#ccc") + (selected?.id === u.id ? "" : "88");
    c.lineWidth = selected?.id === u.id ? 3 : 2;
    c.setLineDash([6, 5]);
    poly(c, v, [[u.x, u.y], ...u.route.map((p) => [p.x, p.y])]); c.stroke();
    c.setLineDash([]);
  }

  // Where the phone network puts an open call: a circle of its own accuracy, not an address.
  for (const p of phones) {
    const [x, y] = toScreen(v, p.x, p.y);
    c.strokeStyle = "#59D0E8"; c.fillStyle = "#59D0E822"; c.lineWidth = 1.5; c.setLineDash([3, 3]);
    c.beginPath(); c.arc(x, y, Math.max(7, p.accuracyM * v.scale), 0, Math.PI * 2); c.fill(); c.stroke(); c.setLineDash([]);
    c.font = "600 10px 'IBM Plex Mono', monospace"; c.fillStyle = "#59D0E8"; c.fillText(p.label, x, y + Math.max(7, p.accuracyM * v.scale) + 8);
  }

  const labelBoxes = [];
  for (const i of incidents) {
    if (i.x == null) continue;
    const [x, y] = toScreen(v, i.x, i.y);
    const color = PRIORITY_COLORS[i.priority] ?? "#E8E6DD", on = selected?.id === i.id;
    c.strokeStyle = color; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, on ? 14 : blink && i.waiting ? 13 : 10, 0, Math.PI * 2); c.stroke();
    c.fillStyle = color; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y); c.closePath(); c.fill();
    if (i.label) {
      c.font = "600 10px 'IBM Plex Mono', monospace"; c.fillStyle = color; c.fillText(i.label, x, y - 20);
      labelBoxes.push({ x, y: y - 20, w: c.measureText(i.label).width + 4, h: 12 });
    }
    hits.push({ kind: "incident", id: i.id, x, y, r: 12 });
  }

  // Units parked together are fanned out so each one can still be read and clicked.
  const stacked = new Map(), spots = [];
  for (const u of units) {
    if (u.x == null) continue;
    let [x, y] = toScreen(v, u.x, u.y);
    const key = `${Math.round(x / 14)} ${Math.round(y / 14)}`, n = stacked.get(key) ?? 0;
    stacked.set(key, n + 1);
    y -= 14 + n * 13;
    if (!inView(x, y)) continue;
    spots.push({ u, x, y, order: spots.length });
  }
  c.font = "600 10px 'IBM Plex Mono', monospace";
  const entries = spots.map((e) => ({ id: e.u.id, x: e.x, y: e.y, w: c.measureText(e.u.callsign).width + 10, h: 12,
    priority: unitLabelPriority(e.u, selected), order: e.order }));
  // Zoomed out, drop labels that would overlap: selected and own units first, then units on a call.
  const keep = v.scale < LABEL_MIN_SCALE ? fitUnitLabels(entries, labelBoxes) : null;
  for (const e of spots) {
    const { u, x, y } = e, color = UNIT_COLORS[u.status] ?? "#ccc", on = selected?.id === u.id;
    if (keep && !keep.has(u.id)) {
      // Hidden label: a small dot keeps the unit visible and clickable without piling on text.
      c.fillStyle = color; c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill();
      hits.push({ kind: "unit", id: u.id, x, y, r: 5 });
      continue;
    }
    const w = c.measureText(u.callsign).width + 10;
    c.fillStyle = on ? "#E8E6DD" : "#0E100EE8"; c.strokeStyle = color; c.lineWidth = on ? 2 : 1;
    c.fillRect(x - w / 2, y - 6, w, 12); c.strokeRect(x - w / 2, y - 6, w, 12);
    c.fillStyle = on ? "#11130F" : color; c.fillText(u.callsign, x, y + 0.5);
    hits.push({ kind: "unit", id: u.id, x, y, r: Math.max(8, w / 2) });
  }
  return hits;
}

/** How far an available ambulance is taken to cover: about 4 minutes at city response speed. [A] */
export const COVERAGE_M = 2400;

/** The topmost thing under (sx, sy), or null. */
export function pick(hits, sx, sy) {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (Math.abs(h.x - sx) <= h.r + 2 && Math.abs(h.y - sy) <= Math.min(h.r, 8) + 3) return h;
  }
  return null;
}
