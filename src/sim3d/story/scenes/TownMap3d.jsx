// TownMap3d: the town panel's map drawn in 3D over the city. The modeled town diorama
// (public/models/story/town_map.glb) turns in a live Babylon canvas; the same place list,
// travel modes, fares, risky parking and blocked reasons as TownMap.jsx sit beside it.
import { useEffect, useMemo, useRef, useState } from "react";
import { Engine, Scene, FreeCamera, HemisphericLight, DirectionalLight, Vector3, Color4 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { C, MONO, RADIUS, FONT_SIZE } from "../../../theme.js";
import { LOCATIONS, visibleLocations, travelBlock, isOpen } from "../../../campaign/life.js";
import { modesFor } from "../../../campaign/transport.js";
import { storyScene } from "../../life/storyScenes.js";

const glass = {
  background: "rgba(11,15,18,0.72)", backdropFilter: "blur(6px)",
  border: "1px solid rgba(255,255,255,0.12)", borderRadius: RADIUS.md,
};
const glassBtn = { ...glass, color: C.text, padding: "6px 12px", fontSize: FONT_SIZE.sm, cursor: "pointer" };
const MODE_NAME = { walk: "Walk", bus: "Bus", metro: "Metro", train: "Train", bike: "Bike", car: "Car" };

export default function TownMap3d({ g, onPick, mode, setMode, risky, setRisky, skipFare, setSkipFare }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [filter, setFilter] = useState("");
  const here = g.life.location;

  useEffect(() => {
    const canvas = canvasRef.current;
    let engine = null, scene = null, gone = false;
    try {
      engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
      scene = new Scene(engine);
      scene.clearColor = new Color4(0.04, 0.06, 0.08, 1);
      const hemi = new HemisphericLight("mapSky", new Vector3(0.2, 1, -0.1), scene);
      hemi.intensity = 0.85;
      const sun = new DirectionalLight("mapSun", new Vector3(0.45, -0.75, 0.4), scene);
      sun.intensity = 0.7;
      const camera = new FreeCamera("mapCam", new Vector3(0, 100, -100), scene);
      camera.fov = 0.8; camera.minZ = 0.1; camera.maxZ = 4000;
      engine.runRenderLoop(() => scene.render());
      queueMicrotask(() => { if (!gone) setReady(true); });
      (async () => {
        const { LoadAssetContainerAsync } = await import("@babylonjs/core");
        const source = storyScene("town_map");
        if (!source) throw new Error("no town map model");
        const loaded = await LoadAssetContainerAsync(source.url, scene);
        if (gone) { loaded.dispose(); return; }
        loaded.addAllToScene();
        const mark = scene.getTransformNodeByName(source.cam) ?? scene.getMeshByName(source.cam);
        if (!mark) throw new Error("no StoryCam in town map");
        mark.computeWorldMatrix(true);
        const eye = mark.getAbsolutePosition().clone();
        const ahead = Vector3.TransformNormal(new Vector3(0, -1, 0), mark.getWorldMatrix()).normalize();
        camera.position.copyFrom(eye);
        camera.setTarget(eye.add(ahead.scale(100)));
      })().catch((e) => { console.warn("3D town map:", e); if (!gone) setBroken(true); });
      const resize = new ResizeObserver(() => engine.resize());
      resize.observe(canvas);
      return () => { gone = true; resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); };
    } catch (e) {
      console.warn("3D town map:", e);
      queueMicrotask(() => setBroken(true));
      return () => { gone = true; scene?.dispose(); engine?.dispose(); };
    }
  }, []);

  const pins = useMemo(() => visibleLocations(g).map((id) => {
    const L = LOCATIONS[id];
    if (!L) return null;
    const isHere = id === here;
    const option = modesFor(g, id).find((entry) => entry.mode === mode);
    const hours = option?.hours || 0;
    const arrivalHour = g.life.hour + hours;
    const arrivalDay = g.life.day + Math.floor(arrivalHour / 24);
    const open = isOpen(id, arrivalDay, arrivalHour % 24);
    const why = isHere ? "You are already here." : travelBlock(g, id, { mode, risky, skipFare });
    const disabled = isHere || !option?.available || Boolean(why);
    return { id, name: L?.name || id, here: isHere, hours, cost: option?.cost || 0, open, why, disabled, option };
  }).filter(Boolean), [g, mode, risky, skipFare, here]);

  const filtered = pins.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()));
  const firstDest = pins.find((p) => p.id !== here) || pins[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: 500 }}>
      <div style={{ ...glass, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: 10, marginBottom: 12 }}>
        <strong style={{ fontSize: 13, marginRight: 4 }}>Travel mode</strong>
        {firstDest && modesFor(g, firstDest.id).map((entry) => (
          <button key={entry.mode} disabled={!entry.available} title={entry.why || ""} onClick={() => setMode(entry.mode)}
            style={{ ...glassBtn, color: "#fff", padding: "5px 10px", cursor: entry.available ? "pointer" : "not-allowed",
              opacity: entry.available ? 1 : 0.45, borderColor: mode === entry.mode ? C.amber : "rgba(255,255,255,0.12)" }}>
            {MODE_NAME[entry.mode]}
          </button>
        ))}
        {mode === "car" && <label style={{ fontSize: 12, color: C.dim }}>
          <input type="checkbox" checked={risky} onChange={(e) => setRisky(e.target.checked)} /> Risky parking
        </label>}
        {mode === "bus" && <label style={{ fontSize: 12, color: C.dim }}>
          <input type="checkbox" checked={skipFare} onChange={(e) => setSkipFare(e.target.checked)} /> Skip the fare
        </label>}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        <div data-townmap-3d="" style={{ flex: "999 1 320px", height: "min(70vh, 640px, 100vw)", position: "relative", borderRadius: RADIUS.md,
          border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden", minWidth: 0, background: "#0b0f12" }}>
          <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
          {!ready || broken ? <div style={{ position: "absolute", left: 12, bottom: 12, padding: "6px 10px", ...glass, fontSize: 12 }}>
            {broken ? "The 3D town map could not start." : "Loading the 3D town map..."}
          </div> : null}
          <div style={{ position: "absolute", left: 12, top: 12, ...glass, padding: "6px 10px", fontSize: 11, color: C.dim }}>
            Northwood · {filtered.length} places
          </div>
        </div>

        <div style={{ flex: "1 1 280px", height: "min(70vh, 640px)", display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ ...glass, padding: 8 }}>
            <input type="text" placeholder="Filter places..." value={filter} onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter places" style={{ ...glass, border: "none", background: "transparent", color: C.text, width: "100%",
                padding: "6px 8px", fontSize: FONT_SIZE.sm, outline: "none" }} />
          </div>
          <div style={{ ...glass, flex: 1, overflow: "auto" }}>
            {filtered.map((pin) => (
              <button key={pin.id} disabled={pin.disabled} onClick={() => { if (!pin.disabled) onPick(pin.id); }}
                style={{ ...glassBtn, width: "100%", textAlign: "left", padding: "10px 12px", justifyContent: "space-between",
                  opacity: pin.disabled ? 0.5 : 1, cursor: pin.disabled ? "not-allowed" : "pointer", display: "flex", gap: 10, alignItems: "baseline",
                  background: pin.here ? "rgba(255,180,0,0.15)" : glass.background, borderColor: pin.here ? C.amber : "rgba(255,255,255,0.12)" }}>
                <span style={{ fontWeight: pin.here ? 600 : 400 }}>{pin.name}{pin.here ? " (you are here)" : ""}</span>
                <span style={{ fontFamily: MONO, fontSize: 10, color: pin.disabled ? C.dim : pin.open ? C.hr : C.amber, textAlign: "right" }}>
                  {pin.why || `${pin.open ? "Open" : "Closed"} · ${pin.hours ? `${pin.hours}h` : "now"}${pin.cost ? ` · $${pin.cost.toFixed(2)}` : ""}${pin.option?.stops != null ? ` · ${pin.option.stops} stop${pin.option.stops === 1 ? "" : "s"}` : ""}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
