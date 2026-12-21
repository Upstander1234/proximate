import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { C, MONO, SPACE, RADIUS, FONT_SIZE } from "../theme.js";
import {
  viewportSvg,
  formatAddress,
  ZOOM,
  ZOOM_THRESHOLDS,
  COLORS
} from "./metro/render.js";

const TILE_SIZE = 512;
const MIN_ZOOM = 0;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;

const glass = {
  background: "rgba(11,15,18,0.72)",
  backdropFilter: "blur(6px)",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: RADIUS.md
};

const glassBtn = {
  ...glass,
  color: C.text,
  padding: "6px 12px",
  fontSize: FONT_SIZE.sm,
  cursor: "pointer",
  transition: "all 0.15s ease"
};

function generateMetro() {
  const tiles = {};
  for (let tx = 0; tx < 8; tx++) {
    for (let ty = 0; ty < 8; ty++) {
      const key = tx + "," + ty;
      tiles[key] = generateTile(tx, ty);
    }
  }
  return {
    tile: (tx, ty) => tiles[tx + "," + ty] || emptyTile(),
    bounds: { minTx: 0, maxTx: 7, minTy: 0, maxTy: 7 }
  };
}

function emptyTile() {
  return { buildings: [], streets: [], parcels: [], transitStops: [], emsPosts: [], trafficSegments: [] };
}

function generateTile(tx, ty) {
  const seed = tx * 1000 + ty;
  const rand = mulberry32(seed);
  const buildings = [];
  const streets = [];
  const parcels = [];
  const transitStops = [];
  const emsPosts = [];
  const trafficSegments = [];

  const parcelCount = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < parcelCount; i++) {
    const x = 0.1 + rand() * 0.8;
    const y = 0.1 + rand() * 0.8;
    const w = 0.1 + rand() * 0.2;
    const h = 0.1 + rand() * 0.2;
    const type = rand() < 0.15 ? "park" : rand() < 0.18 ? "water" : "block";
    const pts = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h]
    ];
    parcels.push({
      id: "parcel-" + tx + "-" + ty + "-" + i,
      type,
      points: pts,
      name: type === "park" ? ["Central Park", "Riverside Green", "Oak Grove", "Memorial Park"][Math.floor(rand() * 4)] : undefined,
      municipality: rand() < 0.3 ? ["Northwood", "Eastside", "Westport", "Harborview", "University District"][Math.floor(rand() * 5)] : undefined,
      regionName: rand() < 0.1 ? ["Downtown", "Midtown", "Uptown", "Suburbs"][Math.floor(rand() * 4)] : undefined
    });
  }

  const streetCount = 4 + Math.floor(rand() * 4);
  const streetNames = ["Main St", "Oak Ave", "Pine Rd", "Elm Blvd", "Cedar Ln", "Maple Dr", "Washington St", "Lincoln Ave", "Jefferson Rd", "Franklin Blvd", "Commerce St", "Industrial Way", "University Ave", "Hospital Rd", "Station Blvd"];
  for (let i = 0; i < streetCount; i++) {
    const vertical = rand() < 0.5;
    const classRoll = rand();
    let streetClass = "local";
    if (classRoll < 0.1) streetClass = "freeway";
    else if (classRoll < 0.25) streetClass = "arterial";
    else if (classRoll < 0.45) streetClass = "collector";
    
    const pts = [];
    if (vertical) {
      const x = 0.05 + rand() * 0.9;
      for (let y = 0; y <= 1; y += 0.1 + rand() * 0.1) {
        pts.push([x, Math.min(1, y)]);
      }
    } else {
      const y = 0.05 + rand() * 0.9;
      for (let x = 0; x <= 1; x += 0.1 + rand() * 0.1) {
        pts.push([Math.min(1, x), y]);
      }
    }
    streets.push({
      id: "street-" + tx + "-" + ty + "-" + i,
      name: streetNames[Math.floor(rand() * streetNames.length)],
      class: streetClass,
      pts
    });
  }

  const buildingCount = 5 + Math.floor(rand() * 10);
  const buildingTypes = ["residential", "commercial", "hospital", "ems", "transit", "government"];
  const buildingNames = {
    residential: ["Apartment Complex", "Condominiums", "Townhomes", "Senior Living"],
    commercial: ["Office Tower", "Shopping Center", "Business Park", "Mixed Use"],
    hospital: ["General Hospital", "Medical Center", "Community Clinic", "Specialty Hospital"],
    ems: ["EMS Station", "Fire Dept", "Ambulance Bay", "Rescue Squad"],
    transit: ["Transit Center", "Subway Station", "Bus Terminal", "Light Rail Stop"],
    government: ["City Hall", "Courthouse", "Police HQ", "Admin Building"]
  };
  for (let i = 0; i < buildingCount; i++) {
    const x = 0.05 + rand() * 0.85;
    const y = 0.05 + rand() * 0.85;
    const w = 0.03 + rand() * 0.08;
    const h = 0.03 + rand() * 0.08;
    const type = buildingTypes[Math.floor(rand() * buildingTypes.length)];
    const typeNames = buildingNames[type] || ["Building"];
    const name = typeNames[Math.floor(rand() * typeNames.length)];
    const number = Math.floor(100 + rand() * 9900);
    const street = streetNames[Math.floor(rand() * streetNames.length)];
    const city = ["Northwood", "Eastside", "Westport", "Harborview"][Math.floor(rand() * 4)];
    const region = "Metro";
    const entrances = [];
    const entranceCount = 1 + Math.floor(rand() * 2);
    for (let e = 0; e < entranceCount; e++) {
      entrances.push({ x: rand() * w, y: rand() * h });
    }
    buildings.push({
      id: "bldg-" + tx + "-" + ty + "-" + i,
      x, y, w, h,
      type,
      name,
      address: { number: String(number), street, city, region },
      entrances,
      hours: type === "hospital" || type === "ems" ? "24/7" : "8am-6pm",
      openNow: type === "hospital" || type === "ems" || rand() < 0.7
    });
  }

  if (rand() < 0.4) {
    const stopCount = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < stopCount; i++) {
      transitStops.push({
        id: "transit-" + tx + "-" + ty + "-" + i,
        x: 0.1 + rand() * 0.8,
        y: 0.1 + rand() * 0.8,
        name: ["Station", "Stop", "Terminal", "Platform"][Math.floor(rand() * 4)] + " " + (i + 1)
      });
    }
  }

  if (rand() < 0.3) {
    emsPosts.push({
      id: "ems-" + tx + "-" + ty,
      x: 0.2 + rand() * 0.6,
      y: 0.2 + rand() * 0.6,
      name: ["Station 1", "Station 2", "Station 3", "HQ"][Math.floor(rand() * 4)]
    });
  }

  if (rand() < 0.3) {
    const segCount = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < segCount; i++) {
      const pts = [];
      const vertical = rand() < 0.5;
      if (vertical) {
        const x = 0.1 + rand() * 0.8;
        for (let y = 0.1; y < 0.9; y += 0.2) pts.push([x, y]);
      } else {
        const y = 0.1 + rand() * 0.8;
        for (let x = 0.1; x < 0.9; x += 0.2) pts.push([x, y]);
      }
      trafficSegments.push({
        id: "traffic-" + tx + "-" + ty + "-" + i,
        pts,
        severity: 1 + Math.floor(rand() * 3)
      });
    }
  }

  return { buildings, streets, parcels, transitStops, emsPosts, trafficSegments };
}

function mulberry32(a) {
  return function() {
    var t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function geocode(metro, text) {
  const results = [];
  const query = text.toLowerCase();
  for (let tx = 0; tx < 8; tx++) {
    for (let ty = 0; ty < 8; ty++) {
      const tile = metro.tile(tx, ty);
      if (tile.buildings) {
        for (const bldg of tile.buildings) {
          const name = (bldg.name || "").toLowerCase();
          const addr = formatAddress(bldg.address).toLowerCase();
          if (name.includes(query) || addr.includes(query)) {
            results.push({
              x: (tx + bldg.x) * TILE_SIZE,
              y: (ty + bldg.y) * TILE_SIZE,
              tx, ty,
              building: bldg
            });
          }
        }
      }
    }
  }
  return results.slice(0, 10);
}

function reverse(metro, x, y) {
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const tile = metro.tile(tx, ty);
  const localX = (x / TILE_SIZE) - tx;
  const localY = (y / TILE_SIZE) - ty;
  
  if (tile.buildings) {
    for (const bldg of tile.buildings) {
      if (localX >= bldg.x && localX <= bldg.x + bldg.w &&
          localY >= bldg.y && localY <= bldg.y + bldg.h) {
        return { tx, ty, x: localX, y: localY, building: bldg };
      }
    }
  }
  return { tx, ty, x: localX, y: localY };
}

export default function MetroMap({ metro, onClose, tripMinutes: tripMinutesProp, responseTime: responseTimeProp }) {
  const [zoom, setZoom] = useState(0.5);
  const [center, setCenter] = useState({ x: 4 * TILE_SIZE, y: 4 * TILE_SIZE });
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [selectedBuilding, setSelectedBuilding] = useState(null);
  const [layers, setLayers] = useState({ transit: true, ems: true, traffic: false, hospitals: true });
  const [route, setRoute] = useState(null);
  const [hoverId] = useState(null);
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 });
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0 });
  const centerStart = useRef({ x: 0, y: 0 });
  const animationFrame = useRef(null);
  const targetZoom = useRef(zoom);
  const targetCenter = useRef(center);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.offsetWidth || 800,
          height: containerRef.current.offsetHeight || 600
        });
      }
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  const metroData = useMemo(() => metro || generateMetro(), [metro]);

  useEffect(() => {
    const animate = () => {
      let changed = false;
      if (Math.abs(zoom - targetZoom.current) > 0.001) {
        setZoom(z => z + (targetZoom.current - z) * 0.15);
        changed = true;
      }
      if (Math.abs(center.x - targetCenter.current.x) > 0.1 || Math.abs(center.y - targetCenter.current.y) > 0.1) {
        setCenter(c => ({
          x: c.x + (targetCenter.current.x - c.x) * 0.15,
          y: c.y + (targetCenter.current.y - c.y) * 0.15
        }));
        changed = true;
      }
      if (changed) {
        animationFrame.current = requestAnimationFrame(animate);
      }
    };
    animationFrame.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrame.current);
  }, [zoom, center]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.target.tagName === "INPUT") return;
      const step = TILE_SIZE * 0.5 / Math.max(0.5, zoom);
      switch (e.key) {
        case "ArrowUp":
          targetCenter.current = { ...targetCenter.current, y: targetCenter.current.y - step };
          e.preventDefault();
          break;
        case "ArrowDown":
          targetCenter.current = { ...targetCenter.current, y: targetCenter.current.y + step };
          e.preventDefault();
          break;
        case "ArrowLeft":
          targetCenter.current = { ...targetCenter.current, x: targetCenter.current.x - step };
          e.preventDefault();
          break;
        case "ArrowRight":
          targetCenter.current = { ...targetCenter.current, x: targetCenter.current.x + step };
          e.preventDefault();
          break;
        case "+":
        case "=":
          targetZoom.current = Math.min(MAX_ZOOM, targetZoom.current + ZOOM_STEP * 5);
          e.preventDefault();
          break;
        case "-":
        case "_":
          targetZoom.current = Math.max(MIN_ZOOM, targetZoom.current - ZOOM_STEP * 5);
          e.preventDefault();
          break;
        case "0":
          targetZoom.current = 0.5;
          targetCenter.current = { x: 4 * TILE_SIZE, y: 4 * TILE_SIZE };
          e.preventDefault();
          break;
        case "Escape":
          setSelectedBuilding(null);
          setRoute(null);
          break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [zoom]);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const oldZoom = zoom;
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom - e.deltaY * 0.001));
    targetZoom.current = newZoom;
    
    const factor = newZoom / oldZoom;
    targetCenter.current = {
      x: mouseX + (center.x - mouseX) * factor,
      y: mouseY + (center.y - mouseY) * factor
    };
  }, [zoom, center]);

  const handleMouseDown = (e) => {
    if (e.target.tagName === "INPUT" || e.button !== 0) return;
    isPanning.current = true;
    panStart.current = { x: e.clientX, y: e.clientY };
    centerStart.current = { ...targetCenter.current };
    e.preventDefault();
  };

  const handleMouseMove = (e) => {
    if (!isPanning.current) return;
    const dx = (e.clientX - panStart.current.x) / Math.max(0.5, zoom);
    const dy = (e.clientY - panStart.current.y) / Math.max(0.5, zoom);
    targetCenter.current = {
      x: centerStart.current.x - dx,
      y: centerStart.current.y - dy
    };
  };

  const handleMouseUp = () => {
    isPanning.current = false;
  };

  const handleSearch = useCallback((query) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    const results = geocode(metroData, query);
    setSearchResults(results);
  }, [metroData]);

  const selectResult = (result) => {
    targetCenter.current = { x: result.x, y: result.y };
    targetZoom.current = Math.max(targetZoom.current, 2.5);
    setSelectedBuilding(result.building);
    setSearchResults([]);
    setSearchQuery("");
  };

  const handleMapClick = (e) => {
    if (e.target.tagName === "INPUT") return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    
    const scale = Math.max(0.5, zoom);
    const worldX = center.x + (clickX - containerSize.width / 2) / scale;
    const worldY = center.y + (clickY - containerSize.height / 2) / scale;
    
    const result = reverse(metroData, worldX, worldY);
    if (result.building) {
      setSelectedBuilding(result.building);
    } else {
      setSelectedBuilding(null);
    }
  };

  const getVisibleTiles = () => {
    const scale = Math.max(0.5, zoom);
    const halfW = containerSize.width / 2 / scale;
    const halfH = containerSize.height / 2 / scale;
    
    const minTx = Math.max(0, Math.floor((center.x - halfW) / TILE_SIZE));
    const maxTx = Math.min(7, Math.floor((center.x + halfW) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor((center.y - halfH) / TILE_SIZE));
    const maxTy = Math.min(7, Math.floor((center.y + halfH) / TILE_SIZE));
    
    const tiles = [];
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        tiles.push({ tx, ty, tileData: metroData.tile(tx, ty) });
      }
    }
    return tiles;
  };

  const getZoomLevel = () => {
    if (zoom <= ZOOM_THRESHOLDS.REGION_MAX) return ZOOM.REGION;
    if (zoom <= ZOOM_THRESHOLDS.CITY_MAX) return ZOOM.CITY;
    if (zoom <= ZOOM_THRESHOLDS.DISTRICT_MAX) return ZOOM.DISTRICT;
    return ZOOM.BUILDING;
  };

  const playerPos = {
    tx: Math.floor(center.x / TILE_SIZE),
    ty: Math.floor(center.y / TILE_SIZE),
    x: (center.x / TILE_SIZE) - Math.floor(center.x / TILE_SIZE),
    y: (center.y / TILE_SIZE) - Math.floor(center.y / TILE_SIZE)
  };

  const routeData = route ? route.map(p => ({
    tx: Math.floor(p.x / TILE_SIZE),
    ty: Math.floor(p.y / TILE_SIZE),
    x: (p.x / TILE_SIZE) - Math.floor(p.x / TILE_SIZE),
    y: (p.y / TILE_SIZE) - Math.floor(p.y / TILE_SIZE)
  })) : null;

  const visibleTiles = getVisibleTiles();
  const zoomLevel = getZoomLevel();
  const svgContent = viewportSvg(visibleTiles, zoomLevel, {
    here: playerPos,
    route: routeData,
    closed: new Set(),
    hoverId,
    layers
  });

  const lodLabels = { region: "Region", city: "City", district: "District", building: "Building" };
  const lodLabel = lodLabels[Object.keys(ZOOM).find(k => ZOOM[k] === zoomLevel)] || "Detail";

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", width: "100%", height: "100%", background: C.bg, overflow: "hidden" }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={handleMapClick}
      tabIndex={0}
      role="application"
      aria-label="Metro map viewer"
    >
      <div
        ref={svgRef}
        style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0",
          transform: "translate(" + containerSize.width / 2 + "px, " + containerSize.height / 2 + "px) scale(" + Math.max(0.5, zoom) + ") translate(" + (-center.x) + "px, " + (-center.y) + "px)" }}
      >
        <div style={{ position: "absolute", left: Math.min(...visibleTiles.map((t) => t.tx)) * TILE_SIZE, top: Math.min(...visibleTiles.map((t) => t.ty)) * TILE_SIZE }}
          dangerouslySetInnerHTML={{ __html: svgContent }} />
      </div>

      <div style={{ position: "absolute", top: SPACE.md, left: SPACE.md, right: SPACE.md, zIndex: 10, display: "flex", alignItems: "center", gap: SPACE.sm, flexWrap: "wrap" }}>
        <button onClick={onClose} style={{ ...glassBtn, padding: "8px 12px" }} aria-label="Close map">
          Close
        </button>
        <div style={{ ...glass, flex: 1, maxWidth: 400, display: "flex", gap: SPACE.xs }}>
          <input
            type="text"
            placeholder="Search address or place (e.g., 1200 N Harbor Way, county hospital)"
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            style={{ ...glass, border: "none", background: "transparent", color: C.text, flex: 1, padding: "8px 12px", fontSize: FONT_SIZE.sm, outline: "none" }}
            aria-label="Search locations"
          />
          {searchResults.length > 0 && (
            <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20, ...glass, marginTop: SPACE.xs, maxHeight: 200, overflow: "auto" }}>
              {searchResults.map((r, i) => (
                <button
                  key={i}
                  onClick={() => selectResult(r)}
                  style={{ ...glassBtn, width: "100%", textAlign: "left", justifyContent: "flex-start", borderTop: i > 0 ? "1px solid rgba(255,255,255,0.1)" : "none" }}
                >
                  <div style={{ fontWeight: 600 }}>{r.building.name}</div>
                  <div style={{ fontSize: FONT_SIZE.xs, color: C.dim }}>{formatAddress(r.building.address)}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <div style={{ ...glass, display: "flex", gap: SPACE.xs, fontSize: FONT_SIZE.xs, color: C.dim, fontFamily: MONO }}>
          <span>Zoom: {Math.round(zoom * 100)}%</span>
          <span>LOD: {lodLabel}</span>
          <span>{Math.round(center.x / 1000)},{Math.round(center.y / 1000)} km</span>
        </div>
      </div>

      <div style={{ position: "absolute", top: 80, right: SPACE.md, zIndex: 10, ...glass, padding: SPACE.sm, display: "flex", flexDirection: "column", gap: SPACE.xs }}>
        <div style={{ fontWeight: 600, fontSize: FONT_SIZE.xs, color: C.dim, textTransform: "uppercase", letterSpacing: "0.1em" }}>Layers</div>
        {[
          { id: "transit", label: "Transit", color: COLORS.transit },
          { id: "ems", label: "EMS Coverage", color: COLORS.ems },
          { id: "traffic", label: "Traffic", color: COLORS.traffic },
          { id: "hospitals", label: "Hospitals", color: COLORS.hospital }
        ].map(l => (
          <label key={l.id} style={{ display: "flex", alignItems: "center", gap: SPACE.xs, cursor: "pointer", fontSize: FONT_SIZE.sm }}>
            <input
              type="checkbox"
              checked={layers[l.id]}
              onChange={(e) => setLayers(prev => ({ ...prev, [l.id]: e.target.checked }))}
              style={{ accentColor: l.color }}
            />
            <span style={{ color: l.color }}>{l.label}</span>
          </label>
        ))}
      </div>

      <div style={{ position: "absolute", bottom: SPACE.md, right: SPACE.md, zIndex: 10, ...glass, width: 180, height: 180, overflow: "hidden" }}>
        <div style={{ fontSize: FONT_SIZE.xs, color: C.dim, padding: SPACE.xs, textAlign: "center" }}>Minimap</div>
        <svg width="180" height="150" viewBox="0 0 4096 4096" style={{ display: "block" }}>
          <rect x="0" y="0" width="4096" height="4096" fill="#0b0f12"/>
          {[0,1,2,3,4,5,6,7].map(tx => [0,1,2,3,4,5,6,7].map(ty => {
            const tile = metroData.tile(tx, ty);
            if (tile.parcels) return tile.parcels.filter(p => p.type === "water").map(p => <path key={p.id} d={p.points.map((pt, i) => (i === 0 ? "M" : "L") + " " + pt[0] * 512 + " " + pt[1] * 512).join(" ") + " Z"} fill={COLORS.waterDeep} transform={"translate(" + tx * 512 + ", " + ty * 512 + ")"} />);
          }))}
          <rect
            x={center.x - containerSize.width / 2 / Math.max(0.5, zoom)}
            y={center.y - containerSize.height / 2 / Math.max(0.5, zoom)}
            width={containerSize.width / Math.max(0.5, zoom)}
            height={containerSize.height / Math.max(0.5, zoom)}
            fill="none" stroke={C.hr} strokeWidth="2" strokeDasharray="4,4"
          />
        </svg>
      </div>

      <div style={{ position: "absolute", bottom: SPACE.md, left: SPACE.md, zIndex: 10, ...glass, padding: "4px 8px", fontSize: FONT_SIZE.xs, fontFamily: MONO, color: C.text }}>
        Scale: 1:{Math.round(5000 / Math.max(0.5, zoom))}
      </div>

      {selectedBuilding && (
        <div
          style={{ position: "absolute", bottom: SPACE.md, left: SPACE.md, right: SPACE.md, maxWidth: 400, zIndex: 20, ...glass, padding: SPACE.md }}
          role="dialog"
          aria-label="Building details"
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: SPACE.sm }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: FONT_SIZE.lg }}>{selectedBuilding.name}</div>
              <div style={{ fontSize: FONT_SIZE.sm, color: C.dim, fontFamily: MONO }}>{formatAddress(selectedBuilding.address)}</div>
            </div>
            <button onClick={() => setSelectedBuilding(null)} style={{ ...glassBtn, padding: "4px 8px", fontSize: FONT_SIZE.xs }}>Close</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: SPACE.sm, fontSize: FONT_SIZE.sm }}>
            <div><span style={{ color: C.dim }}>Type:</span> <span style={{ textTransform: "capitalize" }}>{selectedBuilding.type}</span></div>
            <div><span style={{ color: C.dim }}>Hours:</span> {selectedBuilding.hours}</div>
            <div><span style={{ color: C.dim }}>Status:</span> <span style={{ color: selectedBuilding.openNow ? C.hr : C.closed }}>{selectedBuilding.openNow ? "Open now" : "Closed"}</span></div>
            <div><span style={{ color: C.dim }}>Distance:</span> {tripMinutesProp ? tripMinutesProp({ x: center.x, y: center.y }, { x: selectedBuilding.x * TILE_SIZE, y: selectedBuilding.y * TILE_SIZE }, "car") + " min" : "N/A"}</div>
            <div colSpan={2}><span style={{ color: C.dim }}>Response time:</span> {responseTimeProp ? responseTimeProp({ x: center.x, y: center.y }, { x: selectedBuilding.x * TILE_SIZE, y: selectedBuilding.y * TILE_SIZE }) + " min" : "N/A"}</div>
          </div>
          <div style={{ display: "flex", gap: SPACE.sm, marginTop: SPACE.sm }}>
            <button onClick={() => { targetCenter.current = { x: selectedBuilding.x * TILE_SIZE, y: selectedBuilding.y * TILE_SIZE }; targetZoom.current = 3; }} style={{ ...glassBtn, flex: 1 }}>Center here</button>
            <button onClick={() => setRoute([{ x: center.x, y: center.y }, { x: selectedBuilding.x * TILE_SIZE, y: selectedBuilding.y * TILE_SIZE }])} style={{ ...glassBtn, flex: 1, background: C.blue }}>Route</button>
            <button onClick={() => setRoute(null)} style={{ ...glassBtn, flex: 1 }}>Clear</button>
          </div>
        </div>
      )}

      <div style={{ position: "absolute", top: SPACE.md, right: SPACE.md, zIndex: 5, ...glass, padding: SPACE.sm, fontSize: FONT_SIZE.xs, color: C.dim, lineHeight: 1.8, maxWidth: 200 }}>
        <div style={{ fontWeight: 600, color: C.text, marginBottom: SPACE.xs }}>Keyboard</div>
        <div>Arrows: Pan</div>
        <div>+/-: Zoom</div>
        <div>0: Reset view</div>
        <div>Esc: Clear selection</div>
        <div>Click: Select building</div>
        <div>Wheel: Zoom to cursor</div>
        <div>Drag: Pan map</div>
      </div>
    </div>
  );
}
