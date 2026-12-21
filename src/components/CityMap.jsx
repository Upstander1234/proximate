import { useMemo, useState } from "react";
import { C, MONO } from "../theme.js";
import { styleFor } from "../data/buildingStyles.js";
import { routingPointToWorld } from "../mapGraph.js";

// Landmark types get an always-visible name label (real map-expansion
// content pass) — the "anchor" buildings a player would actually navigate
// by. Houses (and every other type) stay unlabeled by default to avoid
// covering the map in address text; hovering/clicking ANY building still
// shows its name regardless of type (see the `hoverId` state below).
const ALWAYS_LABELED_TYPES = new Set([
  "hospital", "cityHall", "school", "university", "airport", "skyscraper",
  "fireStation", "emsStation", "policeStation", "sheriffOffice",
]);

// CityMap.jsx — a real top-down SVG rendering of one of src/data/maps.js's
// three maps: streets, buildings, the station, the current incident, and
// any hospital destinations. Replaces the old decorative percentage-pin
// overlay. See CLAUDE.md's map-expansion plan for the full design.
//
// Coordinate convention: map data is world-space meters, +x=east,
// +y=NORTH. SVG/screen space grows downward, so this component is the ONE
// place that flips y (`svgY = bounds.height - worldY`) — every other
// consumer (mapGraph.js, a future 3D scene) reads raw world coordinates.
//
// Props:
//   map          — a src/data/maps.js map object (required)
//   onBuildingClick(building) — optional click handler
//   station      — RoutingPoint to highlight as the station (defaults to map.station)
//   incident     — RoutingPoint to highlight as the current incident
//   destination  — RoutingPoint to highlight as the chosen hospital
//   routePath    — optional [nodeId...] to draw as a highlighted route
//   debug        — dev-only overlay: node/edge ids, weights, seed
//   seed         — shown by the debug overlay if provided

const PAD = 24;

function toSvg(map, x, y) {
  return { sx: x + PAD, sy: (map.bounds.height - y) + PAD };
}


// ---- plan layers (sim3d maps) -------------------------------------------
// A map may carry real geometry for the 3D world: `edge.widthM` (curb to curb),
// `building.pos` + `building.footprint {w, d, rot}`, `alleys`, `rail`,
// `stations`. Those draw as a true-scale plan (1 SVG unit = 1 m). Maps without
// them (the 2D game's city/suburban/rural) keep the schematic rendering.
const ROAD_FILL = { highway: "#6b5a3a", ramp: "#5a5040", arterial: "#3a4650", local: "#2f3a42",
  lane: "#2a333a", shoppingStreet: "#4a3a48" };
const roadFill = (type) => ROAD_FILL[type] || "#2f3a42";

function rectPoints(map, pos, w, d, rot) {
  const c = Math.cos(rot || 0), s = Math.sin(rot || 0);
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => {
    const p = toSvg(map, pos.x + c * a * w / 2 - s * b * d / 2, pos.y + s * a * w / 2 + c * b * d / 2);
    return `${p.sx},${p.sy}`;
  }).join(" ");
}

// One entry per undirected road that carries widthM.
function planRoads(map) {
  return map.edges.filter((e) => e.widthM && e.from < e.to);
}

function iconPath(icon, cx, cy, r) {
  switch (icon) {
    case "cross":
      return (<g>
        <rect x={cx - r} y={cy - r * 0.35} width={r * 2} height={r * 0.7} />
        <rect x={cx - r * 0.35} y={cy - r} width={r * 0.7} height={r * 2} />
      </g>);
    case "circle":
      return <circle cx={cx} cy={cy} r={r} />;
    case "triangle":
      return <polygon points={`${cx},${cy - r} ${cx + r},${cy + r} ${cx - r},${cy + r}`} />;
    default:
      return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} />;
  }
}

export default function CityMap({ map, onBuildingClick, station, incident, destination, routePath, debug, seed }) {
  // Hooks must run unconditionally on every render (rules of hooks) — this
  // has to sit above the `!map` early return below, even though it's only
  // meaningful once `map` is present.
  const [hoverId, setHoverId] = useState(null);
  // The static plan layers (roads at width, alleys, footprints, rail) can be
  // thousands of elements; memoized on the map so hovering one building does
  // not rebuild them all.
  const nodeById = useMemo(() => new Map((map?.nodes || []).map((n) => [n.id, n])), [map]);
  const plan = useMemo(() => {
    if (!map) return null;
    const roads = planRoads(map);
    const hasPlan = roads.length > 0 || map.buildings.some((b) => b.pos && b.footprint);
    if (!hasPlan) return null;
    const joints = new Map();   // node id -> widest touching road
    for (const e of roads) for (const id of [e.from, e.to]) {
      const cur = joints.get(id);
      if (!cur || e.widthM > cur.widthM) joints.set(id, e);
    }
    return { roads, joints };
  }, [map]);
  if (!map) return null;
  const posOf = (id) => { const n = nodeById.get(id); return n ? toSvg(map, n.x, n.y) : null; };
  const stationPt = station || { type: "node", nodeId: map.station };
  const vw = map.bounds.width + PAD * 2, vh = map.bounds.height + PAD * 2;

  // Stroke widths and icon radii are authored as absolute SVG user units,
  // but the viewBox spans a wildly different extent per map (city ~430
  // units wide, rural ~5600) while rendering into the SAME container width
  // — so a fixed pixel-ish constant that reads fine on the tight city grid
  // becomes nearly invisible once scaled down to fit rural's much larger
  // viewBox. `k` rescales every visual constant below relative to CITY's
  // own extent (the map this component was originally tuned against), so
  // on-screen line/icon size stays roughly constant across all 3 maps
  // instead of shrinking with map size. Found and fixed during this
  // batch's own live-browser verification — the rural map's real geometry
  // (a genuine design goal, see CLAUDE.md) exposed it immediately.
  const CITY_REFERENCE_VW = 428;
  const k = Math.max(vw, vh) / CITY_REFERENCE_VW;

  const routeSvgPts = (routePath || []).map((id) => posOf(id)).filter(Boolean);

  return (
    <div style={{ position: "relative", width: "100%", borderRadius: 8, overflow: "hidden",
      border: `1px solid ${C.line}`, background: "#0E1417" }}>
      <svg viewBox={`0 0 ${vw} ${vh}`} style={{ width: "100%", height: "auto", display: "block" }}>
        {/* plan: alleys, then roads at true width (outlines first so crossings join) */}
        {plan && (map.alleys || []).map((al) => {
          const [p, q] = al.points.map(([x, y]) => toSvg(map, x, y));
          return <line key={al.id} x1={p.sx} y1={p.sy} x2={q.sx} y2={q.sy} stroke="#262d33" strokeWidth={al.widthM} />;
        })}
        {plan && plan.roads.map((e) => {
          const a = posOf(e.from), b = posOf(e.to);
          return a && b && <line key={`o-${e.id}`} x1={a.sx} y1={a.sy} x2={b.sx} y2={b.sy} stroke="#1b2228" strokeWidth={e.widthM + 1.5} />;
        })}
        {plan && plan.roads.map((e) => {
          const a = posOf(e.from), b = posOf(e.to);
          return a && b && <line key={`f-${e.id}`} x1={a.sx} y1={a.sy} x2={b.sx} y2={b.sy} stroke={roadFill(e.type)} strokeWidth={e.widthM} />;
        })}
        {plan && [...plan.joints].map(([id, e]) => {
          const p = posOf(id);
          return p && <circle key={`j-${id}`} cx={p.sx} cy={p.sy} r={e.widthM / 2} fill={roadFill(e.type)} />;
        })}

        {/* streets (schematic, for edges without widthM) */}
        {map.edges.map((e) => {
          if (e.widthM) return null;
          const a = posOf(e.from), b = posOf(e.to);
          if (!a || !b) return null;
          const arterial = e.type === "arterial" || e.type === "highway";
          return (
            <line key={e.id} x1={a.sx} y1={a.sy} x2={b.sx} y2={b.sy}
              stroke={arterial ? C.dim : C.line} strokeWidth={(arterial ? 3 : 1.5) * k} strokeLinecap="round" />
          );
        })}

        {/* highlighted route */}
        {routeSvgPts.length > 1 && (
          <polyline points={routeSvgPts.map((p) => `${p.sx},${p.sy}`).join(" ")}
            fill="none" stroke={C.spo2} strokeWidth={4 * k} strokeLinecap="round" strokeDasharray={`${2 * k} ${6 * k}`} opacity={0.85} />
        )}

        {/* buildings */}
        {map.buildings.map((b) => {
          const n = nodeById.get(b.node);
          if (!n) return null;
          if (b.pos && b.footprint) {
            // True-scale footprint; taller buildings read brighter. Labels only
            // for landmarks or on hover, even in debug: a packed district has
            // thousands of addresses.
            const st = styleFor(b.type), f = b.footprint;
            const showLabel = ALWAYS_LABELED_TYPES.has(b.type) || hoverId === b.id;
            const lp = toSvg(map, b.pos.x + Math.max(f.w, f.d) / 2 + 2, b.pos.y);
            return (
              <g key={b.id} onClick={() => onBuildingClick && onBuildingClick(b)}
                onMouseEnter={() => setHoverId(b.id)} onMouseLeave={() => setHoverId((cur) => (cur === b.id ? null : cur))}
                style={{ cursor: onBuildingClick ? "pointer" : "default" }}>
                <polygon points={rectPoints(map, b.pos, f.w, f.d, f.rot)} fill={st.color}
                  fillOpacity={0.55 + 0.45 * Math.min(1, (b.floors || 1) / 12)} stroke="#0f1417" strokeWidth={0.4} />
                {showLabel && <text x={lp.sx} y={lp.sy + 3} fontSize={7 * k} fill={C.text} fontFamily={MONO}>{b.name}</text>}
              </g>
            );
          }
          const off = b.offset || { dx: 0, dy: 0 };
          const { sx, sy } = toSvg(map, n.x + off.dx, n.y - off.dy);
          const st = styleFor(b.type);
          const r = (b.type === "hospital" ? 9 : b.type === "clinic" ? 7 : 5) * k;
          // Real, non-debug name labels (map-expansion content pass) —
          // always on for landmark types, otherwise shown on hover so the
          // player can still identify any building without permanently
          // cluttering the map with every house's street address.
          const showLabel = debug || ALWAYS_LABELED_TYPES.has(b.type) || hoverId === b.id;
          return (
            <g key={b.id} onClick={() => onBuildingClick && onBuildingClick(b)}
              onMouseEnter={() => setHoverId(b.id)} onMouseLeave={() => setHoverId((cur) => (cur === b.id ? null : cur))}
              style={{ cursor: onBuildingClick ? "pointer" : "default" }} fill={st.color}>
              {iconPath(st.icon, sx, sy, r)}
              {showLabel && <text x={sx + r + 2} y={sy + 3} fontSize={7 * k} fill={debug ? C.faint : C.text} fontFamily={MONO}>{b.name}</text>}
            </g>
          );
        })}

        {/* elevated rail and its stations, drawn over the buildings */}
        {plan && (map.rail || []).map((r) => {
          const pts = r.points.map(([x, y]) => { const p = toSvg(map, x, y); return `${p.sx},${p.sy}`; }).join(" ");
          return (<g key={r.id}>
            <polyline points={pts} fill="none" stroke="#55606a" strokeWidth={r.widthM} />
            <polyline points={pts} fill="none" stroke="#9aa5ae" strokeWidth={1.2} strokeDasharray="4 3" />
          </g>);
        })}
        {plan && (map.stations || []).map((st) => {
          const f = st.footprint, lp = toSvg(map, st.pos.x, st.pos.y + f.d / 2 + 6);
          return (<g key={st.id}>
            <polygon points={rectPoints(map, st.pos, f.w, f.d, f.rot)} fill="#7d8b96" stroke="#cfd8de" strokeWidth={0.8} />
            <text x={lp.sx} y={lp.sy} fontSize={8 * k} fill={C.text} fontFamily={MONO} textAnchor="middle">{st.name}</text>
          </g>);
        })}

        {/* traffic controls (optional node.control, read by the 3D traffic layer) */}
        {map.nodes.filter((n) => n.control).map((n) => {
          const { sx, sy } = toSvg(map, n.x, n.y);
          if (n.control === "stop") {
            const r = 4 * k, pts = Array.from({ length: 8 }, (_, i) => {
              const a = Math.PI / 8 + i * Math.PI / 4;
              return `${sx + r * Math.cos(a)},${sy + r * Math.sin(a)}`;
            }).join(" ");
            return <polygon key={`ctl-${n.id}`} points={pts} fill="#c62828" stroke="#fff" strokeWidth={0.6 * k} />;
          }
          return (<g key={`ctl-${n.id}`}>
            <rect x={sx - 2.2 * k} y={sy - 5.5 * k} width={4.4 * k} height={11 * k} rx={1 * k} fill="#222" />
            {["#e53935", "#fbc02d", "#43a047"].map((c, i) => <circle key={c} cx={sx} cy={sy - 3.3 * k + i * 3.3 * k} r={1.2 * k} fill={c} />)}
          </g>);
        })}

        {/* debug overlay: node/edge ids + weights */}
        {debug && map.nodes.map((n) => {
          const { sx, sy } = toSvg(map, n.x, n.y);
          return (<g key={n.id}>
            <circle cx={sx} cy={sy} r={2 * k} fill={C.faint} />
            <text x={sx + 3 * k} y={sy - 3 * k} fontSize={6 * k} fill={C.faint} fontFamily={MONO}>{n.id}</text>
          </g>);
        })}
        {debug && map.edges.map((e) => {
          const a = posOf(e.from), b = posOf(e.to);
          if (!a || !b) return null;
          const mx = (a.sx + b.sx) / 2, my = (a.sy + b.sy) / 2;
          return (<text key={`lbl-${e.id}`} x={mx} y={my} fontSize={5.5 * k} fill={C.faint} fontFamily={MONO} opacity={0.7}>
            {e.speedMph}mph{e.length ? ` ${Math.round(e.length)}m` : ""}
          </text>);
        })}

        {/* station / incident / destination markers */}
        {[
          { rp: stationPt, color: C.hr, label: "STATION" },
          { rp: incident, color: C.red, label: "INCIDENT" },
          { rp: destination, color: C.spo2, label: "DESTINATION" },
        ].map(({ rp, color, label }) => {
          if (!rp) return null;
          const w = routingPointToWorld(map, rp);
          if (!w) return null;
          const { sx, sy } = toSvg(map, w.x, w.y);
          return (<g key={label}>
            <circle cx={sx} cy={sy} r={7 * k} fill="none" stroke={color} strokeWidth={2.5 * k} />
            <circle cx={sx} cy={sy} r={2.5 * k} fill={color} />
            {debug && <text x={sx + 9 * k} y={sy + 3 * k} fontSize={7 * k} fill={color} fontFamily={MONO}>{label}</text>}
          </g>);
        })}
      </svg>

      {debug && (
        <div style={{ position: "absolute", top: 6, left: 6, background: "rgba(10,14,12,.85)",
          border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 8px", fontFamily: MONO, fontSize: 9.5, color: C.dim }}>
          {map.name} · v{map.version}{seed != null ? ` · seed ${seed}` : ""}
        </div>
      )}
    </div>
  );
}
