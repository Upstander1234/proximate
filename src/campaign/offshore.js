// src/campaign/offshore.js
// Offshore oil platform map and medevac model for the offshore medic career.
// Plain data and pure functions: no React, no DOM, safe to unit test.
// Decks use a deck-local coordinate system (meters). The helideck is its own deck.
// Every numeric constant carries an anchor comment; "no anchor" means an
// informed estimate rather than a literature citation.

import { E } from "./events/dsl.js";

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------

export const DECKS = [
  { id: "cellar", name: "Cellar Deck", z: 0, outdoor: false },
  { id: "main", name: "Main Deck", z: 1, outdoor: false },
  { id: "mezzanine", name: "Mezzanine Deck", z: 2, outdoor: false },
  { id: "upper", name: "Upper Deck", z: 3, outdoor: false },
  { id: "helideck", name: "Helideck", z: 4, outdoor: true },
];

const deckOf = (id) => DECKS.find((d) => d.id === id);

// ---------------------------------------------------------------------------
// Modules
// Each module: id, name, deck, x, y (deck-local meters), outdoor, hazards.
// hazards tags: hazardous (classified area, no ignition sources), h2s (H2S
// alarm zone), flare (flare radiation), simops (simultaneous operations).
// ---------------------------------------------------------------------------

export const MEDBAY_ID = "medbay";

export const MODULES = [
  { id: "medbay", name: "Sickbay", deck: "main", x: 12, y: 30, outdoor: false, hazards: [], medical: true },
  { id: "drilling", name: "Derrick Floor", deck: "main", x: 58, y: 30, outdoor: false, hazards: ["hazardous", "h2s"] },
  { id: "production", name: "Production Train", deck: "main", x: 32, y: 55, outdoor: false, hazards: ["hazardous", "h2s"] },
  { id: "quarters", name: "Crew Quarters", deck: "upper", x: 44, y: 30, outdoor: false, hazards: [] },
  { id: "galley", name: "Galley", deck: "upper", x: 12, y: 30, outdoor: false, hazards: [] },
  { id: "utilities", name: "Utilities", deck: "cellar", x: 22, y: 55, outdoor: false, hazards: ["h2s"] },
  { id: "power", name: "Power Generation", deck: "cellar", x: 52, y: 55, outdoor: false, hazards: [] },
  { id: "workshop", name: "Machine Workshop", deck: "main", x: 82, y: 55, outdoor: false, hazards: [] },
  { id: "crane", name: "Deck Crane", deck: "main", x: 102, y: 30, outdoor: true, hazards: ["simops"] },
  { id: "flareboom", name: "Flare Boom", deck: "upper", x: 102, y: 30, outdoor: true, hazards: ["hazardous", "flare"] },
  { id: "lifeboatPort", name: "Port Lifeboat", deck: "main", x: 112, y: 70, outdoor: true, hazards: [] },
  { id: "lifeboatStbd", name: "Starboard Lifeboat", deck: "main", x: 112, y: 90, outdoor: true, hazards: [] },
  { id: "musterA", name: "Muster Station A", deck: "main", x: 8, y: 14, outdoor: false, hazards: [] },
  { id: "musterB", name: "Muster Station B", deck: "upper", x: 8, y: 14, outdoor: false, hazards: [] },
];

// The helideck is a routing node (not a work module) sitting on the helideck deck.
export const HELIDECK = { id: "helideck", name: "Helideck", deck: "helideck", x: 60, y: 10, outdoor: true, hazards: [] };

export const NODES = [...MODULES, HELIDECK];

// ---------------------------------------------------------------------------
// Edges (corridors, stairs, ladders, crane lift, hatch doors)
// time in seconds; stretcherOk false means a vertical ladder that blocks a
// stretcher; the crane Stokes basket lift is the stretcher-safe alternative.
// ---------------------------------------------------------------------------

export const EDGES = [
  { id: "e-medbay-drilling", from: "medbay", to: "drilling", time: 60, stretcherOk: true, type: "corridor", outdoor: false },
  { id: "e-medbay-production", from: "medbay", to: "production", time: 50, stretcherOk: true, type: "corridor", outdoor: false },
  { id: "e-production-workshop", from: "production", to: "workshop", time: 45, stretcherOk: true, type: "corridor", outdoor: false },
  { id: "e-drilling-crane", from: "drilling", to: "crane", time: 100, stretcherOk: true, type: "corridor", outdoor: true },
  { id: "e-crane-lifeboatPort", from: "crane", to: "lifeboatPort", time: 90, stretcherOk: true, type: "corridor", outdoor: true },
  { id: "e-crane-lifeboatStbd", from: "crane", to: "lifeboatStbd", time: 110, stretcherOk: true, type: "corridor", outdoor: true },
  { id: "e-medbay-musterA", from: "medbay", to: "musterA", time: 40, stretcherOk: true, type: "corridor", outdoor: false },
  { id: "e-utilities-production", from: "utilities", to: "production", time: 45, stretcherOk: true, type: "stair", outdoor: false },
  { id: "e-power-drilling", from: "power", to: "drilling", time: 45, stretcherOk: true, type: "stair", outdoor: false },
  { id: "e-drilling-quarters", from: "drilling", to: "quarters", time: 45, stretcherOk: true, type: "stair", outdoor: false },
  { id: "e-production-galley", from: "production", to: "galley", time: 45, stretcherOk: true, type: "stair", outdoor: false },
  { id: "e-quarters-galley", from: "quarters", to: "galley", time: 35, stretcherOk: true, type: "corridor", outdoor: false },
  { id: "e-quarters-flareboom", from: "quarters", to: "flareboom", time: 130, stretcherOk: true, type: "corridor", outdoor: true },
  { id: "e-galley-musterB", from: "galley", to: "musterB", time: 30, stretcherOk: true, type: "corridor", outdoor: false },
  { id: "e-crane-helideck-ladder", from: "crane", to: "helideck", time: 20, stretcherOk: false, type: "ladder", outdoor: true },
  { id: "e-crane-helideck-crane", from: "crane", to: "helideck", time: 480, stretcherOk: true, type: "craneLift", outdoor: true },
  { id: "e-utilities-power-hatch", from: "utilities", to: "power", time: 25, stretcherOk: true, type: "hatch", outdoor: false },
];

export const EDGE_BY_ID = Object.fromEntries(EDGES.map((e) => [e.id, e]));

const nodeIds = NODES.map((n) => n.id);
const ADJ = Object.fromEntries(nodeIds.map((id) => [id, []]));
for (const e of EDGES) {
  ADJ[e.from].push([e.id, e.to]);
  ADJ[e.to].push([e.id, e.from]);
}

// ---------------------------------------------------------------------------
// Medical bay kit
// ---------------------------------------------------------------------------

export const MED_KIT = [
  { id: "o2", name: "Oxygen cylinder", qty: 2 },
  { id: "burn", name: "Burn dressings", qty: 6 },
  { id: "splint", name: "Splints", qty: 4 },
  { id: "bleed", name: "Bleeding-control dressings", qty: 8 },
  { id: "iv", name: "IV start kits", qty: 4 },
];
// ---------------------------------------------------------------------------
// Events (exported functions returning E() definitions)
// ---------------------------------------------------------------------------

export function crushInjuryDrilling() {
  const rt = responseTime("drilling", "medbay", {});
  return E({
    id: "off_crush_injury",
    t: "Crush injury on the drilling deck",
    at: "drilling",
    c: 0.05,
    interrupt: true,
    l: [
      "A drilling crew member has a hand crushed in the pipe tongs.",
      "The bleeding is controlled, but the hand is deformed and the pain is severe.",
    ],
    ch: [
      {
        x: "Splint and carry to sickbay",
        r: [`A two-person carry reaches sickbay in about ${Math.round(rt.minutes || 0)} minutes. The hand is splinted and neurovascular checks are intact.`],
        e: { minutes: rt.minutes },
      },
      {
        x: "Call for a medevac from the helideck",
        r: ["The crane lifts the patient in a Stokes basket to the helideck, and the helicopter flies him to the mainland hospital."],
        e: { minutes: medevacMinutes({ weather: "clear" }) },
      },
    ],
  });
}

export function flareBurn() {
  const rt = responseTime("flareboom", "medbay", {});
  return E({
    id: "off_flare_burn",
    t: "Burn on the flare deck",
    at: "flareboom",
    c: 0.04,
    interrupt: true,
    l: [
      "A worker on the flare boom has a flash burn to the face and hands.",
      "The area is hot and the flare radiation zone limits how long anyone can stay.",
    ],
    ch: [
      {
        x: "Cool, dress, and carry to sickbay",
        r: [`A carry reaches sickbay in about ${Math.round(rt.minutes || 0)} minutes. Burn dressings applied; pain controlled.`],
        e: { minutes: rt.minutes },
      },
      {
        x: "Call for a medevac",
        r: ["The patient is packaged for the helideck and flown to the mainland hospital."],
        e: { minutes: medevacMinutes({ weather: "clear" }) },
      },
    ],
  });
}

export function quartersChestPain() {
  const rt = responseTime("quarters", "medbay", {});
  const shipMin = Math.round((PLATFORM_TO_HOSPITAL_NM / SHIP_SPEED_KT) * 60 + SHIP_LOAD_MIN); // ~245 min; no anchor
  return E({
    id: "off_quarters_chest_pain",
    t: "Chest pain on the quarters deck in bad weather",
    at: "quarters",
    c: 0.04,
    interrupt: true,
    l: [
      "A crew member on the quarters deck has crushing chest pain and shortness of breath.",
      "The weather has closed in and the helicopter is grounded, so medevac goes by ship.",
    ],
    ch: [
      {
        x: "Assess, give aspirin, and walk to sickbay",
        r: [`A walk down the stairs reaches sickbay in about ${Math.round(rt.minutes || 0)} minutes. Aspirin given, vitals monitored.`],
        e: { minutes: rt.minutes },
      },
      {
        x: "Request ship medevac",
        r: ["The standby vessel is called; arrival at the mainland hospital takes hours, not minutes."],
        e: { minutes: shipMin },
      },
    ],
  });
}

export function manOverboardDrill() {
  return E({
    id: "off_man_overboard_drill",
    t: "Man overboard drill",
    at: "helideck",
    c: 0.03,
    interrupt: false,
    l: [
      "The alarm sounds: man overboard. The standby boat is launched and the crew musters at the helideck.",
      "It is a drill, but the clock runs and the medevac helicopter is kept on standby.",
    ],
    ch: [
      {
        x: "Join the rescue boat crew",
        r: ["You ride the standby boat to the drill site, time the recovery, and debrief afterward."],
        e: { minutes: 20 },
      },
      {
        x: "Muster and observe",
        r: ["You muster at Muster Station A and observe the drill from the platform."],
        e: { minutes: 10 },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// SVG map
// ---------------------------------------------------------------------------

export function mapSvg(platform, opts = {}) {
  const { activeDeck, route = [], highlight, width = 760, height = 560 } = opts;
  const showAll = !activeDeck;
  const builtIn = [...NODES];
  const locations = (platform && Array.isArray(platform.modules)
    ? [...platform.modules, HELIDECK]
    : builtIn).filter((n) => showAll || n.deck === activeDeck);
  const deckOffset = (deckId) => (showAll ? deckOf(deckId).z * 150 : 0);
  const coord = (n) => ({ x: n.x + deckOffset(n.deck), y: n.y });

  const routePts = route.map((id) => {
    const n = NODES.find((x) => x.id === id);
    return n ? coord(n) : null;
  }).filter(Boolean);

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif">`;
  svg += `<rect width="${width}" height="${height}" fill="#0b1118"/>`;
  if (showAll) {
    for (const d of DECKS) {
      const ox = deckOf(d.id).z * 150;
      svg += `<text x="${ox + 6}" y="22" fill="#7a8da3" font-size="12">${d.name}</text>`;
      svg += `<line x1="${ox}" y1="0" x2="${ox}" y2="${height}" stroke="#1f2a33" stroke-width="1"/>`;
    }
  }
  // hazard overlays
  for (const n of locations) {
    const c = coord(n);
    const fills = [];
    if (n.hazards && (n.hazards.includes("hazardous") || n.hazards.includes("flare"))) fills.push(["#ef4444", 16, 0.22]);
    if (n.hazards && n.hazards.includes("h2s")) fills.push(["#f97316", 14, 0.18]);
    if (n.hazards && n.hazards.includes("simops")) fills.push(["#eab308", 14, 0.15]);
    for (const [color, r, op] of fills) {
      svg += `<circle cx="${c.x}" cy="${c.y}" r="${r}" fill="${color}" fill-opacity="${op}"/>`;
    }
  }
  // route highlight
  if (routePts.length > 1) {
    svg += `<polyline points="${routePts.map((p) => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="#22d3ee" stroke-width="3" stroke-linecap="round"/>`;
  }
  // modules
  for (const n of locations) {
    const c = coord(n);
    const isMuster = n.id.startsWith("muster");
    const isMedical = !!n.medical;
    const isHelideck = n.id === "helideck";
    const isHighlight = highlight === n.id;
    let fill = "#3b82f6";
    if (isMuster) fill = "#fbbf24";
    else if (isMedical) fill = "#22c55e";
    else if (isHelideck) fill = "#a855f7";
    else if (n.outdoor) fill = "#64748b";
    svg += `<g data-module-id="${n.id}">`;
    svg += `<circle cx="${c.x}" cy="${c.y}" r="${isMuster ? 11 : 9}" fill="${fill}" stroke="${isHighlight ? "#fcd34d" : "#ffffff"}" stroke-width="${isHighlight ? 3 : 1.5}"/>`;
    svg += `<text x="${c.x}" y="${c.y + 18}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="600">${n.name}</text>`;
    svg += `<text x="${c.x}" y="${c.y + 31}" text-anchor="middle" fill="#94a3b8" font-size="9">${n.deck}</text>`;
    svg += `</g>`;
  }
  svg += `</svg>`;
  return svg;
}

// ---------------------------------------------------------------------------
// Medevac to the mainland hospital
// ---------------------------------------------------------------------------

// Typical medium helicopter cruise speed (Sikorsky S-92 / AW139 class); no anchor.
export const HELI_CRUISE_KT = 130;
// Typical HEMS crew call-out plus rotor start; no anchor.
export const CREW_CALL_OUT_MIN = 10;
// Patient packaging and load time at the helideck; no anchor.
export const LOAD_MIN = 5;
// Platform-to-hospital distance over water; no anchor.
export const PLATFORM_TO_HOSPITAL_NM = 45;
// Standby supply/transit vessel speed; no anchor.
export const SHIP_SPEED_KT = 12;
// Vessel load and rig-off time; no anchor.
export const SHIP_LOAD_MIN = 20;

function maxWindKt(night) {
  return night ? 25 : 35; // night rules tighten the wind limit; no anchor
}

export function medevac(ctx = {}) {
  const windKt = ctx.windKt ?? 0;
  const visibilityNm = ctx.visibilityNm ?? 10;
  const seaState = ctx.seaState ?? 0;
  const night = !!ctx.night;
  const weather = ctx.weather || "clear";
  const heavy = weather === "storm" || weather === "heavy";

  const base = {
    available: false,
    mode: "no-flight",
    reason: "",
    flightMinutes: 0,
    totalMinutes: null,
    shipMinutes: null,
    windKt, visibilityNm, seaState, night,
  };

  if (heavy) {
    base.reason = "Heavy weather: helicopter grounded.";
    return base;
  }
  if (windKt > maxWindKt(night)) {
    base.reason = `Wind ${windKt} kt is above the ${maxWindKt(night)} kt helideck limit.`;
    return base;
  }
  if (visibilityNm < 1) {
    base.reason = `Visibility ${visibilityNm} nm is below the 1 nm minimum.`;
    return base;
  }
  if (seaState > 4) {
    base.reason = `Sea state ${seaState} is above the 4 limit.`;
    return base;
  }

  const flightMinutes = (PLATFORM_TO_HOSPITAL_NM / HELI_CRUISE_KT) * 60;
  const totalMinutes = CREW_CALL_OUT_MIN + flightMinutes + LOAD_MIN;
  const shipMinutes = (PLATFORM_TO_HOSPITAL_NM / SHIP_SPEED_KT) * 60 + SHIP_LOAD_MIN;

  return {
    available: true,
    mode: "helicopter",
    reason: "Helicopter available.",
    flightMinutes,
    totalMinutes,
    shipMinutes,
    windKt, visibilityNm, seaState, night,
  };
}

export const medevacMinutes = (ctx) => {
  const r = medevac(ctx);
  return r.available ? r.totalMinutes : null;
};

// ---------------------------------------------------------------------------
// Graph search
// ---------------------------------------------------------------------------

function dijkstra(start, end, cost, blocked = new Set()) {
  const dist = {}; const prev = {}; const visited = new Set();
  for (const id of nodeIds) dist[id] = Infinity;
  dist[start] = 0;
  while (true) {
    let u = null; let best = Infinity;
    for (const id of nodeIds) {
      if (!visited.has(id) && dist[id] < best) { best = dist[id]; u = id; }
    }
    if (u === null) break;
    if (u === end) break;
    visited.add(u);
    for (const [eid, v] of ADJ[u]) {
      if (blocked.has(v) && v !== start && v !== end) continue;
      const w = cost(eid);
      if (w === Infinity) continue;
      if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
    }
  }
  const ok = dist[end] !== Infinity;
  let path = [];
  if (ok) {
    let cur = end;
    while (cur !== undefined) { path.unshift(cur); cur = prev[cur]; }
  }
  return { ok, seconds: dist[end], minutes: ok ? dist[end] / 60 : null, path };
}

export function responseTime(fromId, toId, ctx = {}) {
  const stretcher = !!ctx.stretcher;
  const ppeMult = ctx.ppe ? 1.25 : 1; // PPE slows movement; no anchor
  const heavyWeather = ctx.weather === "storm" || ctx.weather === "heavy"; // heavy weather slows outdoor decks; no anchor
  return dijkstra(fromId, toId, (eid) => {
    const e = EDGE_BY_ID[eid];
    let t = e.time;
    if (stretcher && !e.stretcherOk) return Infinity; // a vertical ladder blocks a stretcher
    t *= ppeMult;
    if (e.outdoor && heavyWeather) t *= 1.5; // no anchor
    if (e.type === "hatch") t += 15; // hatch door to dog; no anchor
    return t;
  });
}

// ---------------------------------------------------------------------------
// Muster: ambulatory assembly at a muster point, avoiding hazard zones
// ---------------------------------------------------------------------------

const HAZARD_NODES = new Set(MODULES.filter((m) => m.hazards && m.hazards.length > 0).map((m) => m.id));

export function musterRoute(fromId, ctx = {}) {
  const ppeMult = ctx.ppe ? 1.25 : 1;
  const heavyWeather = ctx.weather === "storm" || ctx.weather === "heavy";
  const musters = ["musterA", "musterB"];
  let best = null;
  for (const to of musters) {
    const blocked = new Set(HAZARD_NODES);
    blocked.delete(fromId);
    blocked.delete(to);
    const r = dijkstra(fromId, to, (eid) => {
      const e = EDGE_BY_ID[eid];
      let t = e.time * ppeMult;
      if (e.outdoor && heavyWeather) t *= 1.5; // no anchor
      return t;
    }, blocked);
    if (r.ok && (best === null || r.seconds < best.seconds)) best = { ...r, to };
  }
  return best;
}
