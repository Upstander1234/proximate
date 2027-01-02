// OffshoreMap3d: the offshore platform tab in the town panel as a 3D diorama over the
// city. Same decks, places, response routes, medevac time and sickbay kit as OffshoreMap.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArcRotateCamera, Engine, Scene, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial, PointerEventTypes } from "@babylonjs/core";
import { DECKS, NODES, MED_KIT, responseTime, medevacMinutes } from "../../campaign/offshore.js";

const S = 0.09;
const DECK_NAMES = Object.fromEntries(DECKS.map((d) => [d.id, d.name]));
const HAZARD_COLOR = { hazardous: "#ef4444", flare: "#f97316", h2s: "#f97316", simops: "#eab308" };
const MOD_COLOR = { muster: "#fbbf24", medical: "#22c55e", helideck: "#a855f7", outdoor: "#64748b", normal: "#3b82f6" };

const glass = { background: "rgba(11,15,18,0.78)", backdropFilter: "blur(6px)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, color: "#e2e8f0", fontFamily: "system-ui, sans-serif" };
const btn = { ...glass, padding: "6px 12px", fontSize: 13, cursor: "pointer" };

function mat(scene, name, hex, glow = 0, alpha = 1) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(0.08, 0.08, 0.08);
  if (glow) m.emissiveColor = Color3.FromHexString(hex).scale(glow);
  if (alpha < 1) { m.alpha = alpha; m.backFaceCulling = false; }
  return m;
}

function worldOf(n) { return { x: n.x * S, z: n.y * S }; }

export default function OffshoreMap3d() {
  const canvasRef = useRef(null);
  const stateRef = useRef({});
  const [ready, setReady] = useState(false);
  const [activeDeck, setActiveDeck] = useState("main");
  const [selectedId, setSelectedId] = useState(null);
  const [route, setRoute] = useState([]);
  const selected = NODES.find((n) => n.id === selectedId) || null;
  const deckNodes = useMemo(() => NODES.filter((n) => n.deck === activeDeck), [activeDeck]);
  const clearMinutes = medevacMinutes({ weather: "clear" });

  useEffect(() => {
    const canvas = canvasRef.current;
    let engine = null, scene = null, gone = false;
    try {
      engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
      scene = new Scene(engine);
      scene.clearColor = new Color4(0.03, 0.07, 0.1, 1);
      const cam = new ArcRotateCamera("offshoreCam", -Math.PI / 2 + 0.35, 0.92, 16.5, new Vector3(5.4, 0.4, 4.6), scene);
      cam.attachControl(canvas, true);
      cam.lowerRadiusLimit = 6; cam.upperRadiusLimit = 34; cam.lowerBetaLimit = 0.3; cam.upperBetaLimit = 1.35;
      cam.wheelDeltaPercentage = 0.025; cam.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");
      const hemi = new HemisphericLight("offshoreSky", new Vector3(0.2, 1, -0.2), scene);
      hemi.intensity = 0.95;
      const sun = new DirectionalLight("offshoreSun", new Vector3(0.4, -1, 0.3), scene);
      sun.intensity = 0.8;

      const sea = MeshBuilder.CreateGround("offshoreSea", { width: 60, height: 60 }, scene);
      sea.position.set(5.4, -0.35, 4.6); sea.material = mat(scene, "offshoreWater", "#0c2233"); sea.isPickable = false;
      for (let i = 0; i < 9; i++) {
        const wave = MeshBuilder.CreateBox("offshoreWave", { width: 18, height: 0.015, depth: 0.06 }, scene);
        wave.position.set(5.4 + (i % 3 - 1) * 2.5, -0.33, 1.5 + i * 0.9);
        wave.material = mat(scene, "offshoreWaveMat", "#1f4c66", 0.25, 0.35); wave.isPickable = false;
      }

      // Deck slab and safety edge for the chosen deck.
      const slab = MeshBuilder.CreateBox("offshoreSlab", { width: 120 * S + 1.3, height: 0.28, depth: 100 * S + 1.3 }, scene);
      slab.position.set(60 * S, 0.02, 50 * S);
      slab.material = mat(scene, "offshoreDeck", activeDeck === "helideck" ? "#39424c" : "#1b2630");
      slab.isPickable = false;
      const rail = mat(scene, "offshoreRail", "#d7a13a", 0.25);
      for (const z of [0, 100 * S + 1.3]) {
        const bar = MeshBuilder.CreateBox("offshoreRailBar", { width: 120 * S + 1.3, height: 0.12, depth: 0.1 }, scene);
        bar.position.set(60 * S, 0.28, z === 0 ? -0.2 : z - 0.45); bar.material = rail; bar.isPickable = false;
      }

      const meshes = new Map();
      for (const n of deckNodes) {
        const p = worldOf(n);
        const isMuster = n.id.startsWith("muster");
        const isHeli = n.id === "helideck";
        const isMedical = !!n.medical;
        const kind = isMuster ? "muster" : isHeli ? "helideck" : isMedical ? "medical" : n.outdoor ? "outdoor" : "normal";
        const height = isHeli ? 0.16 : isMedical ? 1.15 : isMuster ? 0.34 : n.outdoor ? 0.62 : 0.95;
        const width = isHeli ? 2.0 : 1.35, depth = isHeli ? 2.0 : 1.35;
        let mesh;
        if (isHeli) {
          mesh = MeshBuilder.CreateCylinder("offshoreHelideck", { height, diameter: width, tessellation: 24 }, scene);
          const ring = MeshBuilder.CreateTorus("offshoreHeliRing", { diameter: width * 0.9, thickness: 0.06, tessellation: 24 }, scene);
          ring.position.set(p.x, 0.32, p.z); ring.material = mat(scene, "offshoreHeliRingMat", "#f5d04a", 0.4); ring.isPickable = false;
        } else {
          mesh = MeshBuilder.CreateBox("offshoreModule_" + n.id, { width, height, depth }, scene);
        }
        mesh.position.set(p.x, 0.18 + height / 2, p.z);
        mesh.material = mat(scene, `offshore_${n.id}`, MOD_COLOR[kind], kind === "medical" ? 0.18 : 0.1);
        mesh.metadata = { node: n };
        meshes.set(n.id, mesh);

        for (const h of n.hazards || []) {
          const halo = MeshBuilder.CreateCylinder("offshoreHazard_" + n.id, { height: 0.03, diameter: 2.1, tessellation: 24 }, scene);
          halo.position.set(p.x, 0.3, p.z);
          halo.material = mat(scene, `offshoreHalo_${n.id}_${h}`, HAZARD_COLOR[h] || "#f97316", 0.3, 0.28);
          halo.isPickable = false;
        }
      }

      stateRef.current = { scene, cam, meshes, routeMesh: null, selectedMesh: null, onPick: null };
      scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERTAP) return;
        const node = info.pickInfo?.pickedMesh?.metadata?.node;
        if (node) stateRef.current.onPick?.(node);
      });

      engine.runRenderLoop(() => scene.render());
      const resize = new ResizeObserver(() => engine.resize());
      resize.observe(canvas);
      queueMicrotask(() => { if (!gone) setReady(true); });
      return () => { gone = true; resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); };
    } catch (e) {
      console.warn("3D offshore map:", e);
      return () => { gone = true; scene?.dispose(); engine?.dispose(); };
    }
  }, [activeDeck, deckNodes]);

  useEffect(() => { stateRef.current.onPick = (n) => { setSelectedId(n.id); setRoute([]); }; }, [ready, activeDeck]);
  useEffect(() => {
    const s = stateRef.current;
    if (!s.meshes) return;
    if (s.selectedMesh) s.selectedMesh.renderOutline = false;
    const mesh = selectedId ? s.meshes.get(selectedId) : null;
    if (mesh) { mesh.renderOutline = true; mesh.outlineColor = Color3.FromHexString("#fcd34d"); mesh.outlineWidth = 0.06; }
    s.selectedMesh = mesh;
  }, [selectedId, ready]);
  useEffect(() => {
    const s = stateRef.current;
    if (!s.scene) return;
    if (s.routeMesh) { s.routeMesh.dispose(); s.routeMesh = null; }
    if (!route || route.length < 2) return;
    const root = MeshBuilder.CreateBox("offshoreRouteRoot", { size: 0.001 }, s.scene);
    root.isVisible = false;
    const material = mat(s.scene, "offshoreRouteMat", "#22d3ee", 0.65);
    let prev = null;
    for (const id of route) {
      const n = NODES.find((x) => x.id === id);
      if (!n) continue;
      const p = worldOf(n);
      const here = new Vector3(p.x, 1.35, p.z);
      if (prev) {
        const dir = here.subtract(prev), len = dir.length();
        const m = MeshBuilder.CreateCylinder("offshoreRoute", { height: len, diameter: 0.1, tessellation: 8 }, s.scene);
        m.position = prev.add(here).scale(0.5);
        m.rotation.z = Math.PI / 2;
        m.rotation.y = -Math.atan2(dir.z, dir.x);
        m.material = material; m.isPickable = false; m.parent = root;
      }
      prev = here;
    }
    s.routeMesh = root;
  }, [route, ready, activeDeck]);

  const handleRouteHere = (id) => {
    const r = responseTime("medbay", id, {});
    setSelectedId(id);
    setRoute(r.ok ? r.path : []);
  };
  const pick = (id) => { setSelectedId(id); setRoute([]); };

  return (
    <div data-offshoremap-3d="" style={{ position: "relative", borderRadius: 8, border: "1px solid #1e293b", overflow: "hidden", background: "#0b1118", color: "#e2e8f0", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: 12, position: "relative", zIndex: 3 }}>
        {DECKS.map((d) => (
          <button key={d.id} onClick={() => { setActiveDeck(d.id); setSelectedId(null); setRoute([]); }}
            style={{ ...btn, background: activeDeck === d.id ? "#1e293b" : "#0b1118", borderColor: activeDeck === d.id ? "#22d3ee" : "rgba(255,255,255,0.12)", color: activeDeck === d.id ? "#fff" : "#94a3b8" }}>
            {d.name}
          </button>
        ))}
        <span style={{ marginLeft: "auto", fontSize: 12, color: "#94a3b8", alignSelf: "center" }}>3D platform · drag to orbit · wheel to zoom</span>
      </div>
      <div style={{ position: "relative", height: 500 }}>
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
        {!ready ? <div style={{ position: "absolute", left: 12, bottom: 12, fontSize: 12, ...glass, padding: "6px 10px" }}>Loading the 3D platform...</div> : null}
        <div style={{ position: "absolute", left: 12, top: 12, display: "flex", flexDirection: "column", gap: 5, maxWidth: 180, zIndex: 2 }}>
          <div style={{ ...glass, padding: "5px 8px", fontSize: 10, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.08em" }}>{DECK_NAMES[activeDeck]} places</div>
          {deckNodes.map((n) => (
            <button key={n.id} onClick={() => pick(n.id)} style={{ ...btn, textAlign: "left", padding: "5px 8px", fontSize: 11, background: selectedId === n.id ? "rgba(34,211,238,0.18)" : "rgba(11,15,18,0.72)", borderColor: selectedId === n.id ? "#22d3ee" : "rgba(255,255,255,0.12)" }}>
              {n.name}
            </button>
          ))}
        </div>
      </div>
      {selected && (
        <div style={{ margin: 12, background: "rgba(15,23,42,0.92)", border: "1px solid #334155", borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{selected.name}</div>
          <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>
            {selected.deck} {selected.outdoor ? "outdoor" : "indoor"}{selected.hazards && selected.hazards.length ? ` hazards: ${selected.hazards.join(", ")}` : ""}
          </div>
          {selected.medical && (
            <div style={{ fontSize: 12, color: "#86efac", marginBottom: 8 }}>
              Kit: {MED_KIT.map((k) => `${k.qty}x ${k.name}`).join(", ")}
            </div>
          )}
          {selected.medical ? null : (
            <button style={{ ...btn, marginRight: 8 }} onClick={() => handleRouteHere(selected.id)}>Route here from sickbay</button>
          )}
          {typeof clearMinutes === "number" && (
            <div style={{ fontSize: 12, color: "#22d3ee", marginTop: 8 }}>Medevac to mainland hospital (clear weather): about {Math.round(clearMinutes)} minutes</div>
          )}
          {route.length > 0 && (
            <div style={{ fontSize: 12, color: "#22d3ee", marginTop: 8 }}>Route: {route.join(" -> ")}</div>
          )}
        </div>
      )}
    </div>
  );
}
