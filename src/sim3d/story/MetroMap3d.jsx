// MetroMap3d: the metro area tab in the town panel as a 3D diorama over the city.
// It builds the same generated metro tiles (campaign/metro/diorama.js), with the same
// search, layer toggles, building details and route/center controls as MetroMap.jsx.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArcRotateCamera, Engine, Scene, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial, PointerEventTypes } from "@babylonjs/core";
import { C, MONO, RADIUS, FONT_SIZE } from "../../theme.js";
import { formatAddress } from "../../campaign/metro/render.js";
import { generateMetro, geocode, metroBuildings, METRO_TILES, TILE_SIZE } from "../../campaign/metro/diorama.js";

const glass = {
  background: "rgba(11,15,18,0.72)", backdropFilter: "blur(6px)",
  border: "1px solid rgba(255,255,255,0.12)", borderRadius: RADIUS.md,
};
const glassBtn = { ...glass, color: C.text, padding: "6px 12px", fontSize: FONT_SIZE.sm, cursor: "pointer" };
const S = 0.02; // one tile pixel to world units: the 8x8 map is about 82 units across
const WORLD = (v) => v * S;

const LAYER_COLOR = { transit: "#a78bfa", ems: "#46e39b", traffic: "#ff4d5a", hospital: "#56c5e8" };
const TYPE_COLOR = { residential: "#66717e", commercial: "#7d8a97", hospital: "#56c5e8", ems: "#46e39b", transit: "#a78bfa", government: "#b39878" };

function mat(scene, name, hex, glow = 0) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(0.08, 0.08, 0.08);
  if (glow) m.emissiveColor = Color3.FromHexString(hex).scale(glow);
  return m;
}

function barBetween(scene, name, a, b, thickness, material) {
  const from = new Vector3(a.x, a.y, a.z), to = new Vector3(b.x, b.y, b.z);
  const dir = to.subtract(from), len = dir.length();
  const mesh = MeshBuilder.CreateBox(name, { width: thickness, height: thickness, depth: len }, scene);
  mesh.position = from.add(to).scale(0.5);
  mesh.rotation.y = Math.atan2(dir.x, dir.z);
  mesh.material = material;
  mesh.isPickable = false;
  return mesh;
}

export default function MetroMap3d({ metro = null, onClose }) {
  const canvasRef = useRef(null);
  const stateRef = useRef({});
  const [ready, setReady] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [layers, setLayers] = useState({ transit: true, ems: true, traffic: false, hospitals: true });
  const [route, setRoute] = useState(null);
  const data = useMemo(() => metro || generateMetro(), [metro]);
  const buildings = useMemo(() => metroBuildings(data), [data]);

  useEffect(() => {
    const canvas = canvasRef.current;
    let engine = null, scene = null, gone = false;
    try {
      engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
      scene = new Scene(engine);
      scene.clearColor = new Color4(0.04, 0.06, 0.08, 1);
      const center = new Vector3(WORLD(4 * TILE_SIZE), 0, WORLD(4 * TILE_SIZE));
      const cam = new ArcRotateCamera("metroCam", -Math.PI / 2, 0.95, 92, center, scene);
      cam.attachControl(canvas, true);
      cam.lowerRadiusLimit = 16; cam.upperRadiusLimit = 145; cam.lowerBetaLimit = 0.35; cam.upperBetaLimit = 1.35;
      cam.wheelDeltaPercentage = 0.02; cam.panningSensibility = 40;
      cam.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");
      const hemi = new HemisphericLight("metroSky", new Vector3(0.2, 1, -0.2), scene);
      hemi.intensity = 0.9;
      const sun = new DirectionalLight("metroSun", new Vector3(0.4, -1, 0.3), scene);
      sun.intensity = 0.8;

      const layerMeshes = { transit: [], ems: [], traffic: [], hospitals: [] };
      const buildingMeshes = new Map();
      const base = mat(scene, "metroBase", "#142030");
      const roadMat = mat(scene, "metroRoad", "#4b5561");
      const waterMat = mat(scene, "metroWater", "#1a2a3a");
      const parkMat = mat(scene, "metroPark", "#1e3a2e");
      const blockMat = mat(scene, "metroBlock", "#242a32");
      const typeMats = Object.fromEntries(Object.entries(TYPE_COLOR).map(([k, v]) => [k, mat(scene, `metro_${k}`, v, 0.12)]));

      const ground = MeshBuilder.CreateGround("metroGround", { width: WORLD(4096) + 4, height: WORLD(4096) + 4 }, scene);
      ground.position.set(WORLD(2048), -0.08, WORLD(2048)); ground.material = base; ground.isPickable = false;

      for (const { tx, ty } of METRO_TILES) {
        const tile = data.tile(tx, ty);
        const ox = tx * TILE_SIZE, oy = ty * TILE_SIZE;
        for (const p of tile.parcels || []) {
          const xs = p.points.map((pt) => pt[0]), ys = p.points.map((pt) => pt[1]);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          const w = Math.max(0.1, WORLD((x1 - x0) * TILE_SIZE)), d = Math.max(0.1, WORLD((y1 - y0) * TILE_SIZE));
          const mesh = MeshBuilder.CreateBox("metroParcel", { width: w, height: 0.05, depth: d }, scene);
          mesh.position.set(WORLD(ox + ((x0 + x1) / 2) * TILE_SIZE), -0.01, WORLD(oy + ((y0 + y1) / 2) * TILE_SIZE));
          mesh.material = p.type === "water" ? waterMat : p.type === "park" ? parkMat : blockMat;
          mesh.isPickable = false;
        }
        for (const street of tile.streets || []) {
          const thick = street.class === "freeway" ? 0.34 : street.class === "arterial" ? 0.25 : 0.16;
          for (let i = 1; i < street.pts.length; i++) {
            const a = street.pts[i - 1], b = street.pts[i];
            barBetween(scene, "metroStreet",
              new Vector3(WORLD(ox + a[0] * TILE_SIZE), 0.035, WORLD(oy + a[1] * TILE_SIZE)),
              new Vector3(WORLD(ox + b[0] * TILE_SIZE), 0.035, WORLD(oy + b[1] * TILE_SIZE)), thick, roadMat);
          }
        }
        for (const b of tile.buildings || []) {
          const height = b.type === "commercial" || b.type === "hospital" ? 1.6 + (b.openNow ? 0.7 : 0) : 0.85 + (b.openNow ? 0.35 : 0);
          const mesh = MeshBuilder.CreateBox(`metroBuilding_${b.id}`, {
            width: Math.max(0.3, WORLD(b.w * TILE_SIZE)), height, depth: Math.max(0.3, WORLD(b.h * TILE_SIZE)),
          }, scene);
          mesh.position.set(WORLD(ox + (b.x + b.w / 2) * TILE_SIZE), height / 2 + 0.05, WORLD(oy + (b.y + b.h / 2) * TILE_SIZE));
          const building = { ...b, tx, ty };
          mesh.material = typeMats[b.type] || typeMats.commercial;
          mesh.metadata = { building };
          buildingMeshes.set(b.id, mesh);
          if (b.type === "hospital") layerMeshes.hospitals.push(mesh);
        }
        for (const stop of tile.transitStops || []) {
          const m = MeshBuilder.CreateCylinder("metroTransit", { height: 1.1, diameter: 0.28, tessellation: 10 }, scene);
          m.position.set(WORLD(ox + stop.x * TILE_SIZE), 0.6, WORLD(oy + stop.y * TILE_SIZE));
          m.material = mat(scene, "metroTransitMat", LAYER_COLOR.transit, 0.5); m.isPickable = false;
          layerMeshes.transit.push(m);
        }
        for (const post of tile.emsPosts || []) {
          const m = MeshBuilder.CreateCylinder("metroEms", { height: 0.9, diameter: 0.34, tessellation: 10 }, scene);
          m.position.set(WORLD(ox + post.x * TILE_SIZE), 0.5, WORLD(oy + post.y * TILE_SIZE));
          m.material = mat(scene, "metroEmsMat", LAYER_COLOR.ems, 0.5); m.isPickable = false;
          layerMeshes.ems.push(m);
        }
        for (const seg of tile.trafficSegments || []) {
          for (let i = 1; i < seg.pts.length; i++) {
            const a = seg.pts[i - 1], b = seg.pts[i];
            const m = barBetween(scene, "metroTraffic",
              new Vector3(WORLD(ox + a[0] * TILE_SIZE), 0.08, WORLD(oy + a[1] * TILE_SIZE)),
              new Vector3(WORLD(ox + b[0] * TILE_SIZE), 0.08, WORLD(oy + b[1] * TILE_SIZE)), 0.12,
              mat(scene, "metroTrafficMat", LAYER_COLOR.traffic, 0.45));
            layerMeshes.traffic.push(m);
          }
        }
      }

      stateRef.current = { scene, cam, layerMeshes, buildingMeshes, routeMesh: null, selectedMesh: null, onPick: null };
      scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERTAP) return;
        const b = info.pickInfo?.pickedMesh?.metadata?.building;
        if (b) stateRef.current.onPick?.(b);
      });

      engine.runRenderLoop(() => scene.render());
      const resize = new ResizeObserver(() => engine.resize());
      resize.observe(canvas);
      queueMicrotask(() => { if (!gone) setReady(true); });
      return () => { gone = true; resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); };
    } catch (e) {
      console.warn("3D metro map:", e);
      return () => { gone = true; scene?.dispose(); engine?.dispose(); };
    }
  }, [data]);

  useEffect(() => { stateRef.current.onPick = (b) => { setSelected(b); setRoute(null); }; }, [ready]);
  useEffect(() => {
    const s = stateRef.current;
    if (!s.layerMeshes) return;
    for (const [id, list] of Object.entries(s.layerMeshes)) for (const m of list) m.setEnabled(!!layers[id]);
  }, [layers, ready]);
  useEffect(() => {
    const s = stateRef.current;
    if (!s.buildingMeshes) return;
    if (s.selectedMesh) s.selectedMesh.renderOutline = false;
    const mesh = selected ? s.buildingMeshes.get(selected.id) : null;
    if (mesh) { mesh.renderOutline = true; mesh.outlineColor = Color3.FromHexString("#e0a84a"); mesh.outlineWidth = 0.05; }
    s.selectedMesh = mesh;
  }, [selected, ready]);
  useEffect(() => {
    const s = stateRef.current;
    if (!s.scene) return;
    if (s.routeMesh) { s.routeMesh.dispose(); s.routeMesh = null; }
    if (!route || route.length < 2) return;
    const material = mat(s.scene, "metroRouteMat", "#4d7cff", 0.6);
    const root = MeshBuilder.CreateBox("metroRouteRoot", { size: 0.001 }, s.scene);
    root.isVisible = false;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      const m = MeshBuilder.CreateCylinder("metroRoute", { height: Math.hypot(b.x - a.x, b.z - a.z), diameter: 0.22, tessellation: 8 }, s.scene);
      m.position.set((a.x + b.x) / 2, 0.35, (a.z + b.z) / 2);
      m.rotation.z = Math.PI / 2;
      m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      m.material = material; m.isPickable = false; m.parent = root;
    }
    s.routeMesh = root;
  }, [route, ready]);

  const handleSearch = (q) => {
    setSearchQuery(q);
    setSearchResults(q.trim().length < 2 ? [] : geocode(data, q));
  };
  const worldOf = (b) => ({ x: WORLD((b.tx + b.x + b.w / 2) * TILE_SIZE), z: WORLD((b.ty + b.y + b.h / 2) * TILE_SIZE) });
  const centerOn = (b) => {
    const s = stateRef.current;
    const p = worldOf(b);
    s.cam?.setTarget(new Vector3(p.x, 0, p.z));
    if (s.cam) s.cam.radius = 28;
  };
  const selectResult = (r) => { setSelected(r.building); setSearchResults([]); setSearchQuery(""); centerOn(r.building); };
  const routeTo = () => {
    if (!selected) return;
    const here = worldOf({ tx: 3.5, ty: 3.5, x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
    const there = worldOf(selected);
    setRoute([{ x: here.x, z: here.z }, { x: there.x, z: there.z }]);
  };

  return (
    <div data-metromap-3d="" style={{ position: "relative", height: "min(70vh, 640px)", borderRadius: RADIUS.md, border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden", background: "#0b0f12" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      {!ready ? <div style={{ position: "absolute", left: 12, bottom: 12, padding: "6px 10px", ...glass, fontSize: 12 }}>Loading the 3D metro map...</div> : null}
      <div style={{ position: "absolute", top: 12, left: 12, right: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button onClick={onClose} style={{ ...glassBtn, padding: "8px 12px" }}>Close</button>
        <div style={{ ...glass, flex: "1 1 260px", maxWidth: 430, display: "flex", position: "relative" }}>
          <input type="text" placeholder="Search address or place (e.g., 1200 N Harbor Way, county hospital)"
            value={searchQuery} onChange={(e) => handleSearch(e.target.value)} aria-label="Search locations"
            style={{ ...glass, border: "none", background: "transparent", color: C.text, flex: 1, padding: "8px 12px", fontSize: FONT_SIZE.sm, outline: "none" }} />
          {searchResults.length > 0 && (
            <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20, ...glass, marginTop: 4, maxHeight: 220, overflow: "auto" }}>
              {searchResults.map((r, i) => (
                <button key={i} onClick={() => selectResult(r)} style={{ ...glassBtn, width: "100%", textAlign: "left", borderTop: i > 0 ? "1px solid rgba(255,255,255,0.1)" : "none" }}>
                  <div style={{ fontWeight: 600 }}>{r.building.name}</div>
                  <div style={{ fontSize: 11, color: C.dim }}>{formatAddress(r.building.address)}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <div style={{ ...glass, padding: "6px 10px", fontSize: 11, color: C.dim, fontFamily: MONO }}>Metro area · {buildings.length} places</div>
      </div>
      <div style={{ position: "absolute", top: 62, right: 12, ...glass, padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontWeight: 600, fontSize: 10, color: C.dim, textTransform: "uppercase", letterSpacing: "0.1em" }}>Layers</div>
        {Object.entries({ transit: "Transit", ems: "EMS Coverage", traffic: "Traffic", hospitals: "Hospitals" }).map(([id, label]) => (
          <label key={id} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 12 }}>
            <input type="checkbox" checked={layers[id]} onChange={(e) => setLayers((prev) => ({ ...prev, [id]: e.target.checked }))} style={{ accentColor: LAYER_COLOR[id] }} />
            <span style={{ color: LAYER_COLOR[id] }}>{label}</span>
          </label>
        ))}
      </div>
      <div style={{ position: "absolute", left: 12, bottom: 12, ...glass, padding: "4px 8px", fontSize: 11, fontFamily: MONO, color: C.text }}>
        Drag: orbit · Wheel: zoom · Click: select building
      </div>
      {selected && (
        <div style={{ position: "absolute", bottom: 12, left: 12, right: 12, maxWidth: 430, ...glass, padding: 14 }} role="dialog" aria-label="Building details">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 16 }}>{selected.name}</div>
              <div style={{ fontSize: 12, color: C.dim, fontFamily: MONO }}>{formatAddress(selected.address)}</div>
            </div>
            <button onClick={() => setSelected(null)} style={{ ...glassBtn, padding: "4px 8px", fontSize: 11 }}>Close</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, fontSize: 12 }}>
            <div><span style={{ color: C.dim }}>Type:</span> <span style={{ textTransform: "capitalize" }}>{selected.type}</span></div>
            <div><span style={{ color: C.dim }}>Hours:</span> {selected.hours}</div>
            <div><span style={{ color: C.dim }}>Status:</span> <span style={{ color: selected.openNow ? C.hr : C.closed }}>{selected.openNow ? "Open now" : "Closed"}</span></div>
            <div><span style={{ color: C.dim }}>Distance:</span> N/A</div>
            <div style={{ gridColumn: "span 2" }}><span style={{ color: C.dim }}>Response time:</span> N/A</div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button onClick={() => centerOn(selected)} style={{ ...glassBtn, flex: 1 }}>Center here</button>
            <button onClick={routeTo} style={{ ...glassBtn, flex: 1, background: C.blue, color: "#fff" }}>Route</button>
            <button onClick={() => setRoute(null)} style={{ ...glassBtn, flex: 1 }}>Clear</button>
          </div>
        </div>
      )}
    </div>
  );
}
