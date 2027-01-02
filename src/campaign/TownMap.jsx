// src/campaign/TownMap.jsx
// SVG map of Northwood for the "Go out" panel. Pins are positioned from
// GEO_ALL (x, y, district). Travel modes, risky parking, skip fare, and
// all existing travel behavior are preserved.
import { useState, useMemo, useRef, useEffect } from "react";
import { C, MONO, RADIUS, FONT_SIZE } from "../theme.js";
import {
  LOCATIONS,
  visibleLocations,
  travelBlock,
  isOpen,
  GEO_ALL,
} from "./life.js";
import { modesFor } from "./transport.js";

const glass = {
  background: "rgba(11,15,18,0.72)",
  backdropFilter: "blur(6px)",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: RADIUS.md,
};

const glassBtn = {
  ...glass,
  color: C.text,
  padding: "6px 12px",
  fontSize: FONT_SIZE.sm,
  cursor: "pointer",
  transition: "all 0.15s ease",
};

// Category mapping for location glyphs. Fallback is "pin".
const LOCATION_CATEGORY = {
  home: "home",
  station: "civic",
  lecture: "school",
  library: "school",
  gym: "school",
  diner: "food",
  park: "outdoors",
  arena: "nightlife",
  dispatch: "civic",
  hospital: "hospital",
  crosswind: "work",
  ems4: "work",
  college: "school",
  rescue: "work",
  thrift: "store",
  mall: "store",
  courthouse: "civic",
  coffee: "food",
  grocery: "store",
  bar: "nightlife",
  dealership: "store",
  bikeshop: "store",
  // altcareers locations
  oilRig: "work",
  stadium: "nightlife",
  skiArea: "outdoors",
  fireCache: "work",
  constructionSite: "work",
  cruiseTerminal: "work",
  jail: "civic",
  schoolClinic: "school",
  tacticalBase: "work",
  flightBase: "work",
  emsHq: "work",
  // Pinned so a display-name change does not change the glyph.
  careerCenter: "hospital",
  healthED: "civic",
  healthTherapy: "hospital",
};

const CATEGORY_GLYPH = {
  home: (
    <path d="M12 3L4 9v12h8v-8h8v8h8V9L12 3z" fill="none" stroke="currentColor" strokeWidth="1.5" />
  ),
  hospital: (
    <>
      <path d="M12 3v18M3 12h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1" />
    </>
  ),
  school: (
    <path d="M12 3l8 5v9l-8 5-8-5V8l8-5z" fill="none" stroke="currentColor" strokeWidth="1.5" />
  ),
  store: (
    <path d="M4 4h16v12H4V4zm0 14h16M8 8v8M12 8v8M16 8v8" fill="none" stroke="currentColor" strokeWidth="1.2" />
  ),
  food: (
    <path d="M12 3C7 3 3 7 3 12s4 9 9 9 9-4 9-9-4-9-9-9zm0 2c3.87 0 7 3.13 7 7s-3.13 7-7 7-7-3.13-7-7 3.13-7 7-7zm-1 9h2v2h-2v-2zm0-8h2v6h-2V6z" fill="none" stroke="currentColor" strokeWidth="1.2" />
  ),
  work: (
    <path d="M4 4h16v12H4V4zm4 4h8v4H8V8zm0 6h8v2H8v-2z" fill="none" stroke="currentColor" strokeWidth="1.2" />
  ),
  civic: (
    <path d="M12 3l8 5v9l-8 5-8-5V8l8-5zm0 2l-6 3.75v7.5l6 3.75 6-3.75V8.75L12 5zM12 9l-4 2.5v5l4 2.5 4-2.5v-5L12 9z" fill="none" stroke="currentColor" strokeWidth="1.2" />
  ),
  nightlife: (
    <path d="M12 3v6m0 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" fill="none" stroke="currentColor" strokeWidth="1.2" />
  ),
  outdoors: (
    <path d="M6 16l6-12 6 12H6z" fill="none" stroke="currentColor" strokeWidth="1.5" />
  ),
  pin: (
    <path d="M12 2C8 2 5 5 5 9c0 5.5 7 13 7 13s7-7.5 7-13c0-4-3-7-7-7z" fill="currentColor" />
  ),
};

// Places without an explicit category get one from their name.
const NAME_RULES = [
  [/hospital|medical|clinic|dental|urgent|pharmac|counsel|vision|health/i, "hospital"],
  [/school|college|library|campus|elementary|universit|academy|lecture|recreation/i, "school"],
  [/cafe|diner|restaurant|bakery|cantina|taco|noodle|pizza|grill|food|bar\b/i, "food"],
  [/store|market|shop|mall|hardware|laundr|grocery|dealer|cycle|thrift|supply|pawn|mart/i, "store"],
  [/park|wildland|shelter|trail|garden|beach|lake/i, "outdoors"],
  [/arena|stadium|cinema|club|theater|casino|tavern|lounge/i, "nightlife"],
  [/jail|court|office|station|headquarters|hq\b|hall|department|police|fire|dispatch|admin/i, "civic"],
  [/home|apartment|house|dorm|residen/i, "home"],
  [/industrial|repair|yard|garage|cache|base|plant|warehouse|terminal/i, "work"],
];
function categoryFromName(name) {
  const hit = NAME_RULES.find(([re]) => re.test(name));
  return hit ? hit[1] : "work";
}

const DISTRICT_COLORS = {
  campus: { bg: "rgba(77,124,255,0.08)", label: DISTRICT_LABELS.campus, color: "rgba(77,124,255,0.6)" },
  downtown: { bg: "rgba(255,180,0,0.08)", label: DISTRICT_LABELS.downtown, color: "rgba(255,180,0,0.6)" },
  riverside: { bg: "rgba(0,200,120,0.08)", label: DISTRICT_LABELS.riverside, color: "rgba(0,200,120,0.6)" },
  eastside: { bg: "rgba(200,80,255,0.08)", label: DISTRICT_LABELS.eastside, color: "rgba(200,80,255,0.6)" },
  industrial: { bg: "rgba(120,120,140,0.08)", label: DISTRICT_LABELS.industrial, color: "rgba(120,120,140,0.6)" },
  offshore: { bg: "rgba(0,150,255,0.08)", label: DISTRICT_LABELS.offshore, color: "rgba(0,150,255,0.6)" },
};

import {
  W, H, AVE_X, ST_Y, snapToGrid, routeOnGrid, buildPlan, placeLabels, geoToSvg, computeBounds,
  riverBaseFor, PIN_SIZE, DISTRICT_LABELS, districtTitles, labelBox, labelCandidates,
} from "./townPlan.js";

const modeNames = { walk: "Walk", bus: "Bus", metro: "Metro", train: "Train", bike: "Bike", car: "Car" };

export default function TownMap({ g, onPick, mode, setMode, risky, setRisky, skipFare, setSkipFare }) {
  const life = g.life;
  const currentLoc = life.location;
  const [filter, setFilter] = useState("");
  const [hoveredPin, setHoveredPin] = useState(null);
  const [focusedPin, setFocusedPin] = useState(null);

  // Build visible pins with SVG coordinates
  const pins = useMemo(() => {
    const visible = visibleLocations(g);
    const geos = visible.map((id) => GEO_ALL[id]).filter(Boolean);
    const bounds = computeBounds(geos);
    const pins0 = visible.map((id) => {
      const geo = GEO_ALL[id];
      if (!geo) return null;
      const svg = geoToSvg(geo, bounds);
      const L = LOCATIONS[id];
      const here = id === currentLoc;
      const option = modesFor(g, id).find((entry) => entry.mode === mode);
      const hours = option?.hours || 0;
      const arrivalHour = life.hour + hours;
      const arrivalDay = life.day + Math.floor(arrivalHour / 24);
      const open = isOpen(id, arrivalDay, arrivalHour % 24);
      const why = here ? "You are already here." : travelBlock(g, id, { mode, risky, skipFare });
      const disabled = here || !option?.available || Boolean(why);
      const category = LOCATION_CATEGORY[id] || categoryFromName(L?.name || id);
      return {
        id,
        name: L?.name || id,
        svgX: svg.x,
        svgY: svg.y,
        geoX: geo.x,
        geoY: geo.y,
        district: geo.district,
        category,
        here,
        hours,
        cost: option?.cost || 0,
        open,
        why,
        disabled,
        option,
      };
    }).filter(Boolean);
    const riverBase = riverBaseFor(pins0);
    const pinsRelaxed = snapToGrid(pins0, riverBase);

    // Group by district
    const districts = {};
    for (const pin of pinsRelaxed) {
      if (!districts[pin.district]) districts[pin.district] = [];
      districts[pin.district].push(pin);
    }
    return { pins: pinsRelaxed, districts, bounds, riverBase };
  }, [g, mode, risky, skipFare, currentLoc, life.day, life.hour]);

  const plan = useMemo(() => buildPlan(pins.pins, pins.riverBase), [pins]);
  const [view, setView] = useState({ cx: W / 2, cy: H / 2, zoom: 1 });
  const labelCap = Math.round(14 + (view.zoom - 1) * 45);
  const titles = useMemo(() => districtTitles(pins.pins), [pins]);
  const labels = useMemo(() => placeLabels(pins.pins, labelCap, titles.map((t) => t.box)), [pins, labelCap, titles]);
  const hereNode = pins.pins.find((p) => p.here)?.node;
  const routePin = hoveredPin || focusedPin;
  const route = useMemo(() => {
    const target = routePin && pins.pins.find((p) => p.id === routePin.id);
    return target && !target.here && hereNode && target.node ? routeOnGrid(hereNode, target.node) : [];
  }, [routePin, pins, hereNode]);
  const svgRef = useRef(null);
  const drag = useRef(null);
  const [tipPos, setTipPos] = useState(null);
  const [panning, setPanning] = useState(false);

  const clampView = (v) => {
    const zoom = Math.min(5, Math.max(1, v.zoom));
    const vw = W / zoom, vh = H / zoom;
    return { zoom, cx: Math.min(W - vw / 2, Math.max(vw / 2, v.cx)), cy: Math.min(H - vh / 2, Math.max(vh / 2, v.cy)) };
  };
  const zoomBy = (factor, at) => setView((v) => {
    const zoom = Math.min(5, Math.max(1, v.zoom * factor));
    // keep the point under the cursor fixed
    const px = at ? at.x : v.cx, py = at ? at.y : v.cy;
    const k = v.zoom / zoom;
    return clampView({ zoom, cx: px - (px - v.cx) * k, cy: py - (py - v.cy) * k });
  });
  const toSvgPoint = (clientX, clientY) => {
    const el = svgRef.current; if (!el) return null;
    const r = el.getBoundingClientRect();
    const vw = W / view.zoom, vh = H / view.zoom;
    const scale = Math.min(r.width / vw, r.height / vh);
    const offX = (r.width - vw * scale) / 2, offY = (r.height - vh * scale) / 2;
    return { x: view.cx - vw / 2 + (clientX - r.left - offX) / scale, y: view.cy - vh / 2 + (clientY - r.top - offY) / scale, scale };
  };
  useEffect(() => {
    const el = svgRef.current; if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const pt = toSvgPoint(e.clientX, e.clientY);
      zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, pt);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });
  const onPointerDown = (e) => {
    drag.current = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false };
  };
  const onPointerMove = (e) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    setPanning(true);
    const pt = toSvgPoint(e.clientX, e.clientY); if (!pt) return;
    setHoveredPin(null);
    setView((v) => clampView({ ...v, cx: d.cx - dx / pt.scale, cy: d.cy - dy / pt.scale }));
  };
  const onPointerUp = () => { setPanning(false); setTimeout(() => { drag.current = null; }, 0); };
  const showTip = (pin, e) => {
    const box = e.currentTarget.ownerSVGElement?.parentElement?.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    if (box) setTipPos({ left: r.right - box.left + 8, top: Math.max(4, r.top - box.top - 20) });
    return pin;
  }; 


  const filteredPins = pins.pins.filter((pin) =>
    pin.name.toLowerCase().includes(filter.toLowerCase())
  );

  // Handle keyboard navigation for pins
  const handleKeyDown = (e, pin) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!pin.disabled) onPick(pin.id);
    }
  };

  const handlePinClick = (pin) => {
    if (!pin.disabled) onPick(pin.id);
  };

  // Tooltip content
  const tooltipPin = hoveredPin || focusedPin;
  const tooltip = tooltipPin ? (
    <div
      style={{
        position: "absolute",
        pointerEvents: "none",
        zIndex: 50,
        left: Math.min(tipPos?.left ?? 24, 420),
        top: tipPos?.top ?? 24,
        ...glass,
        padding: 12,
        minWidth: 200,
        maxWidth: 280,
      }}
    >
      <div style={{ fontWeight: 600, fontSize: 14, color: tooltipPin.here ? C.amber : "#fff" }}>
        {tooltipPin.name} {tooltipPin.here && <span style={{ color: C.amber, fontSize: 12 }}> (You are here)</span>}
      </div>
      <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim, marginTop: 4 }}>
        {tooltipPin.here
          ? "You are here"
          : tooltipPin.option &&
            `${tooltipPin.option.hours.toFixed(2)} h${tooltipPin.cost ? ` · $${tooltipPin.cost}` : ""}` +
            (tooltipPin.option.effects?.fatigue ? ` · Fatigue ${tooltipPin.option.effects.fatigue}` : "") +
            (tooltipPin.option.effects?.fitness ? ` · Fitness ${tooltipPin.option.effects.fitness}` : "")}
      </div>
      {!tooltipPin.here && tooltipPin.why && (
        <div style={{ fontSize: 11, color: C.red, marginTop: 6 }}>{tooltipPin.why}</div>
      )}
    </div>
  ) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: 500 }}>
      {/* Travel mode controls */}
      <div style={{ ...glass, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: 10, marginBottom: 12 }}>
        <strong style={{ fontSize: 13, marginRight: 4 }}>Travel mode</strong>
        {pins.pins.length > 0 && (() => {
          const firstDest = pins.pins.find((p) => p.id !== currentLoc) || pins.pins[0];
          const pickerModes = modesFor(g, firstDest.id);
          return pickerModes.map((entry) => {
            const disabled = !entry.available;
            return (
              <button
                key={entry.mode}
                disabled={disabled}
                title={entry.why || ""}
                onClick={() => setMode(entry.mode)}
                style={{
                  ...glassBtn,
                  color: "#fff",
                  padding: "5px 10px",
                  cursor: disabled ? "not-allowed" : "pointer",
                  opacity: disabled ? 0.45 : 1,
                  borderColor: mode === entry.mode ? C.amber : "rgba(255,255,255,0.12)",
                }}
              >
                {modeNames[entry.mode]}
              </button>
            );
          });
        })()}
        {mode === "car" && (
          <label style={{ fontSize: 12, color: C.dim }}>
            <input type="checkbox" checked={risky} onChange={(e) => setRisky(e.target.checked)} /> Risky parking
          </label>
        )}
        {mode === "bus" && (
          <label style={{ fontSize: 12, color: C.dim }}>
            <input type="checkbox" checked={skipFare} onChange={(e) => setSkipFare(e.target.checked)} /> Skip the fare
          </label>
        )}
      </div>

      {/* Map area with searchable list */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {/* SVG Map */}
        <div
          style={{
            flex: "999 1 320px",
            height: "min(70vh, 640px, 100vw)",
            position: "relative",
            background: "#0b0f12",
            borderRadius: RADIUS.md,
            border: "1px solid rgba(255,255,255,0.1)",
            overflow: "hidden",
            minWidth: 0,
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`${view.cx - W / view.zoom / 2} ${view.cy - H / view.zoom / 2} ${W / view.zoom} ${H / view.zoom}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ width: "100%", height: "100%", display: "block", cursor: panning ? "grabbing" : "grab", touchAction: "none" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
          >
            <defs>
              <linearGradient id="town-ground" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#141b20" />
                <stop offset="1" stopColor="#10161a" />
              </linearGradient>
              <filter id="town-shadow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="1.5" dy="2" stdDeviation="1.2" floodColor="#000" floodOpacity="0.45" />
              </filter>
            </defs>
            <rect width={W} height={H} fill="url(#town-ground)" />

            {/* District wash */}
            {Object.entries(pins.districts).map(([district, list]) => {
              const color = DISTRICT_COLORS[district] || DISTRICT_COLORS.campus;
              const cx = list.reduce((a, p) => a + p.svgX, 0) / list.length;
              const cy = list.reduce((a, p) => a + p.svgY, 0) / list.length;
              const r = Math.max(70, ...list.map((p) => Math.hypot(p.svgX - cx, p.svgY - cy) + 40));
              return <circle key={district} cx={cx} cy={cy} r={r} fill={color.bg} />;
            })}

            {/* River */}
            <path d={plan.river} fill="none" stroke="#17323f" strokeWidth={46} strokeLinecap="round" />
            <path d={plan.river} fill="none" stroke="#1e4254" strokeWidth={36} strokeLinecap="round" />
            <path d={plan.river} fill="none" stroke="rgba(160,210,230,0.16)" strokeWidth={1.5} strokeDasharray="10 14" />

            {/* Streets */}
            <g>
              {plan.avenues.map((a) => (
                <g key={`a${a.at}`}>
                  <line x1={a.at} y1={0} x2={a.at} y2={H} stroke="#222c33" strokeWidth={a.major ? 16 : 10} />
                  <line x1={a.at} y1={0} x2={a.at} y2={H} stroke="#2b3740" strokeWidth={a.major ? 12 : 7} />
                  {a.major && <line x1={a.at} y1={0} x2={a.at} y2={H} stroke="rgba(255,210,90,0.35)" strokeWidth={1} strokeDasharray="8 8" />}
                </g>
              ))}
              {plan.streets.map((st) => (
                <g key={`s${st.at}`}>
                  <line x1={0} y1={st.at} x2={W} y2={st.at} stroke="#222c33" strokeWidth={st.major ? 16 : 10} />
                  <line x1={0} y1={st.at} x2={W} y2={st.at} stroke="#2b3740" strokeWidth={st.major ? 12 : 7} />
                  {st.major && <line x1={0} y1={st.at} x2={W} y2={st.at} stroke="rgba(255,210,90,0.35)" strokeWidth={1} strokeDasharray="8 8" />}
                </g>
              ))}
            </g>

            {/* Blocks: buildings and parks */}
            <g>
              {plan.blocks.map((blk) => (
                <g key={blk.key}>
                  {blk.park && <rect x={blk.x0} y={blk.y0} width={blk.x1 - blk.x0} height={blk.y1 - blk.y0} rx={6} fill="#1d3a2a" />}
                  {blk.lots.map((lot, k) => lot.tree ? (
                    <circle key={k} cx={lot.x} cy={lot.y} r={lot.r} fill="#2f6b45" opacity={0.9} />
                  ) : (
                    <g key={k} filter="url(#town-shadow)">
                      <rect x={lot.x} y={lot.y} width={lot.w} height={lot.h} rx={2} fill={lot.fill} />
                      <rect x={lot.x} y={lot.y} width={lot.w} height={Math.min(4, lot.h / 3)} rx={2} fill="rgba(255,255,255,0.12)" />
                      {lot.roof && lot.w > 14 && lot.h > 14 && <rect x={lot.x + lot.w * 0.3} y={lot.y + lot.h * 0.3} width={lot.w * 0.4} height={lot.h * 0.4} rx={1} fill="rgba(0,0,0,0.25)" />}
                    </g>
                  ))}
                </g>
              ))}
            </g>

            {/* District names */}
            {titles.map((t) => {
              const color = DISTRICT_COLORS[t.district] || DISTRICT_COLORS.campus;
              return <text key={t.district} x={t.x} y={t.y} textAnchor="middle" fontFamily={MONO} fontSize={11} fontWeight={700} letterSpacing={2} fill={color.color} opacity={0.9} pointerEvents="none">{t.text}</text>;
            })}

            {/* Route preview along the streets */}
            {route.length > 1 && (() => {
              const d = route.map(([i, j], k) => `${k ? "L" : "M"}${AVE_X[i]} ${ST_Y[j]}`).join(" ");
              return (
                <g pointerEvents="none">
                  <path d={d} fill="none" stroke="#000" strokeOpacity={0.5} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
                  <path d={d} fill="none" stroke={C.amber} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
                  <path d={d} fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={1.5} strokeDasharray="2 9" strokeLinecap="round" />
                </g>
              );
            })()}

            {/* Landmarks */}
            <g>
              {pins.pins.filter((pin) => pin.name.toLowerCase().includes(filter.toLowerCase())).map((pin) => {
                const Glyph = CATEGORY_GLYPH[pin.category] || CATEGORY_GLYPH.pin;
                const ring = pin.here ? C.amber : pin.disabled ? "#6b7780" : pin.open ? "#43d17a" : "#d98c3a";
                const hot = hoveredPin?.id === pin.id || focusedPin?.id === pin.id;
                return (
                  <g
                    key={pin.id}
                    transform={`translate(${pin.svgX},${pin.svgY})`}
                    role="button"
                    tabIndex={pin.disabled ? -1 : 0}
                    aria-label={pin.name + (pin.here ? " (You are here)" : "") + (pin.disabled && !pin.here ? " Unavailable" : "")}
                    aria-disabled={pin.disabled}
                    onClick={() => { if (!pin.disabled && !drag.current?.moved) handlePinClick(pin); }}
                    onKeyDown={(e) => handleKeyDown(e, pin)}
                    onMouseEnter={(e) => { if (!drag.current?.moved) { showTip(pin, e); setHoveredPin(pin); } }}
                    onMouseLeave={() => setHoveredPin(null)}
                    onFocus={(e) => { showTip(pin, e); setFocusedPin(pin); }}
                    onBlur={() => setFocusedPin(null)}
                    style={{ cursor: pin.disabled ? "not-allowed" : "pointer", outline: "none" }}
                  >
                    {pin.here && <circle r={PIN_SIZE / 2 + 7} fill="none" stroke={C.amber} strokeWidth={1.5} opacity={0.6} />}
                    <g filter="url(#town-shadow)">
                      <circle r={PIN_SIZE / 2 + (hot ? 2 : 0)} fill="#0e1418" stroke={ring} strokeWidth={2} />
                    </g>
                    <g transform={`translate(${-PIN_SIZE / 2 + 3},${-PIN_SIZE / 2 + 3}) scale(${(PIN_SIZE - 6) / 24})`} style={{ color: ring }}>{Glyph}</g>
                  </g>
                );
              })}
            </g>

            {/* Labels, above every marker. The hovered or focused pin's label is drawn last. */}
            <g pointerEvents="none">
              {pins.pins
                .filter((pin) => pin.name.toLowerCase().includes(filter.toLowerCase()))
                .map((pin) => ({ pin, hot: hoveredPin?.id === pin.id || focusedPin?.id === pin.id }))
                .filter(({ pin, hot }) => hot || labels[pin.id])
                .sort((a, b) => a.hot - b.hot)
                .map(({ pin }) => {
                  const l = labels[pin.id] || labelCandidates(pin)[0];
                  const box = labelBox(pin, l);
                  return (
                    <g key={pin.id}>
                      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={4} fill="rgba(8,12,15,0.82)" />
                      <text x={pin.svgX + l.dx} y={pin.svgY + l.dy} textAnchor={l.anchor} fontFamily={MONO} fontSize={9} fill={pin.disabled ? C.dim : "#fff"}>{pin.name}</text>
                    </g>
                  );
                })}
            </g>
          </svg>
          {tooltip}
          <div style={{ position: "absolute", right: 10, bottom: 10, display: "flex", flexDirection: "column", gap: 4 }}>
            <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.4)} style={{ ...glassBtn, width: 32, padding: "4px 0", fontSize: 16 }}>+</button>
            <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.4)} style={{ ...glassBtn, width: 32, padding: "4px 0", fontSize: 16 }}>−</button>
            <button type="button" aria-label="Reset view" onClick={() => setView({ cx: W / 2, cy: H / 2, zoom: 1 })} style={{ ...glassBtn, width: 32, padding: "4px 0", fontSize: 11 }}>1:1</button>
          </div>
        </div>

        {/* Searchable list */}
        <div style={{ flex: "1 1 280px", height: "min(70vh, 640px)", display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ ...glass, padding: 8 }}>
            <input
              type="text"
              placeholder="Filter places..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{
                ...glass,
                border: "none",
                background: "transparent",
                color: C.text,
                width: "100%",
                padding: "6px 8px",
                fontSize: FONT_SIZE.sm,
                outline: "none",
              }}
              aria-label="Filter places"
            />
          </div>
          <div style={{ ...glass, flex: 1, overflow: "auto", maxHeight: "100%" }}>
            {filteredPins.map((pin) => {
              return (
                <button
                  key={pin.id}
                  disabled={pin.disabled}
                  onClick={() => handlePinClick(pin)}
                  style={{
                    ...glassBtn,
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 12px",
                    justifyContent: "space-between",
                    opacity: pin.disabled ? 0.5 : 1,
                    cursor: pin.disabled ? "not-allowed" : "pointer",
                    background: pin.here ? "rgba(255,180,0,0.15)" : glass.background,
                    borderColor: pin.here ? C.amber : "rgba(255,255,255,0.12)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{pin.name} {pin.here && <span style={{ color: C.amber }}> • You are here</span>}</div>
                    <div style={{ fontFamily: MONO, fontSize: 10, color: C.dim }}>
                      {pin.here ? "You are here" : pin.option && `${pin.option.hours.toFixed(2)} h${pin.cost ? ` · $${pin.cost}` : ""}` + (pin.option.effects?.fatigue ? ` · Fatigue ${pin.option.effects.fatigue}` : "") + (pin.option.effects?.fitness ? ` · Fitness ${pin.option.effects.fitness}` : "")}
                    </div>
                  </div>
                  <span style={{
                    fontSize: 10,
                    color: pin.disabled ? C.red : pin.open ? C.hr : C.dim,
                    fontWeight: 600,
                  }}>
                    {pin.here ? "Here" : pin.disabled ? "Unavailable" : pin.open ? "Open" : "Closed"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
