// bank.jsx: Northwood Credit Union as a 3D scene, shown in place of the 2D screen when the story
// visits it (scenes/index.js, key "bank"). The room is bank/room.js; the figures and which activity
// sits at which station are bank/model.js; the rules are the campaign's own (doActivity). Every
// change goes through setG, which the story frame saves.
import { useEffect, useRef, useState } from "react";
import { Engine, Scene, FreeCamera, Camera, Vector3, PointerEventTypes } from "@babylonjs/core";
import { buildBankRoom, VIEWS } from "../bank/room.js";
import { STATIONS, stationActivities, bankSummary, stationRows, receipt, blockFor } from "../bank/model.js";
import { ACTIVITIES, doActivity, clock, dateText, usd } from "../../../campaign/life.js";
import { handsOnDue } from "../keys.js";
import { createSettings } from "../../ui/settings.js";

export const keys = ["bank"]; // eslint-disable-line react-refresh/only-export-components

const CSS = `
.bank3d { position: absolute; inset: 0; overflow: hidden; color: #e8f2f5; font: 14px/1.4 system-ui, sans-serif; }
.bank3d canvas { width: 100%; height: 100%; display: block; outline: none; touch-action: none; }
.bank3d button { font: 600 14px system-ui, sans-serif; color: #e8f2f5; background: #1c2a33; border: 1px solid #3b5562; border-radius: 8px; padding: 8px 14px; min-height: 40px; cursor: pointer; }
.bank3d button:disabled { opacity: 0.5; cursor: not-allowed; }
.bank3d .glass { background: #0f1c24e6; border: 1px solid #3b5562; border-radius: 10px; }
.bank3d .top { position: absolute; top: 8px; right: 12px; padding: 8px 14px; text-align: right; }
.bank3d .nav { position: absolute; left: 8px; right: 8px; bottom: 14px; width: fit-content; margin: 0 auto; display: flex; gap: 8px; padding: 8px; flex-wrap: wrap; justify-content: center; }
.bank3d .panel { position: absolute; top: 72px; right: 12px; bottom: 82px; width: 350px; overflow: auto; padding: 16px; }
.bank3d h2 { margin: 0 0 10px; font-size: 18px; }
.bank3d dl { margin: 0 0 14px; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; }
.bank3d dt { color: #9fc3d9; }
.bank3d dd { margin: 0; text-align: right; }
.bank3d .act { margin-bottom: 12px; }
.bank3d .act button { width: 100%; text-align: left; }
.bank3d .act p { margin: 4px 2px 0; color: #b4c8d1; font-size: 13px; }
.bank3d .note { border-top: 1px solid #3b5562; padding-top: 10px; }
.bank3d .note p { margin: 0 0 4px; }
.bank3d .due { position: absolute; top: 72px; left: 12px; padding: 12px 14px; max-width: 260px; }
.bank3d .msg { position: absolute; left: 12px; bottom: 84px; padding: 8px 12px; }
@media (max-width: 700px) {
  .bank3d .panel { top: auto; left: 8px; right: 8px; width: auto; max-height: 46%; bottom: 134px; }
  .bank3d .msg { bottom: 134px; }
}
`;

/** The room on its canvas. Calls onPick(station id) for a tap on a station, and returns a handle. */
function useBankRoom(canvasRef, rows, view, onPick) {
  const room = useRef(null);
  const [state, setState] = useState("loading");
  const want = useRef(view);
  useEffect(() => { want.current = view; }, [view]);
  const pick = useRef(onPick);
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    let disposed = false, engine = null, resize = null;
    const settings = createSettings().get();
    async function build() {
      const canvas = canvasRef.current;
      engine = new Engine(canvas, true, {}, true);
      const scene = new Scene(engine);
      const camera = new FreeCamera("bank_eye", Vector3.FromArray(VIEWS[want.current].eye), scene);
      camera.minZ = 0.05;
      const at = Vector3.FromArray(VIEWS[want.current].at);
      camera.setTarget(at);
      const built = await buildBankRoom(scene, { shadows: settings.graphicsQuality !== "low" });
      if (disposed) return;
      room.current = built;
      scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERMOVE && info.type !== PointerEventTypes.POINTERTAP) return;
        const station = built.stationOf(scene.pick(scene.pointerX, scene.pointerY, (m) => m.isPickable)?.pickedMesh);
        if (info.type === PointerEventTypes.POINTERMOVE) canvas.style.cursor = station ? "pointer" : "default";
        else if (station) pick.current(station);
      });
      let last = performance.now();
      engine.runRenderLoop(() => {
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        // Wide screens keep the room's height in view, tall ones its width.
        const wide = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()) >= 1.3;
        camera.fovMode = wide ? Camera.FOVMODE_VERTICAL_FIXED : Camera.FOVMODE_HORIZONTAL_FIXED;
        camera.fov = wide ? 0.95 : want.current === "lobby" ? 1.5 : 0.8;
        const k = settings.reducedMotion ? 1 : 1 - Math.exp(-7 * dt);
        const to = VIEWS[want.current];
        Vector3.LerpToRef(camera.position, Vector3.FromArray(to.eye), k, camera.position);
        Vector3.LerpToRef(at, Vector3.FromArray(to.at), k, at);
        camera.setTarget(at);
        scene.render();
      });
      resize = () => engine.resize();
      addEventListener("resize", resize);
      setState("ready");
    }
    build().catch((e) => { console.error("bank: the 3D room failed", e); if (!disposed) setState("failed"); });
    return () => {
      disposed = true;
      room.current = null;
      if (resize) removeEventListener("resize", resize);
      engine?.stopRenderLoop();
      engine?.dispose();
    };
  }, [canvasRef]);

  useEffect(() => { if (state === "ready") room.current?.setFigures(rows); }, [state, rows]);
  return state;
}

export default function BankScene({ g, setG, close }) {
  const canvasRef = useRef(null);
  const [at, setAt] = useState(null);       // the station stood at, or null for the lobby
  const [note, setNote] = useState([]);     // what the last action did
  const go = (station) => { setAt(station); setNote([]); };

  const summary = bankSummary(g);
  const rows = Object.fromEntries(STATIONS.map((s) => [s.id, stationRows(summary, s.id)]));
  const state = useBankRoom(canvasRef, rows, at ?? "lobby", go);

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Escape") {
        e.preventDefault();
        if (at) go(null); else close();
        return;
      }
      const station = STATIONS[["Digit1", "Digit2", "Digit3"].indexOf(e.code)];
      if (station) go(station.id);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [at, close]);

  const act = (a) => {
    const next = doActivity(g, a.id);
    setG(next);
    setNote(receipt(g, next));
  };
  const station = STATIONS.find((s) => s.id === at);

  return (
    <div className="bank3d" data-bank-scene={state}>
      <style>{CSS}</style>
      <canvas ref={canvasRef} aria-label="Northwood Credit Union lobby" />
      <div className="glass top">
        <div><strong>Northwood Credit Union</strong></div>
        <div>{dateText(g.life.day)}, {clock(g.life.hour)} · {usd(summary.checking)} in checking</div>
      </div>
      {handsOnDue(g) || g.life.pendingCall ? (
        <div className="glass due">
          <p>Something needs you right now.</p>
          <button type="button" onClick={close}>Step outside</button>
        </div>
      ) : null}
      {state !== "ready" ? (
        <div className="glass msg">{state === "failed" ? "The room could not be drawn. The counters below still work." : "Opening the doors..."}</div>
      ) : null}
      {station ? (
        <section className="glass panel" aria-label={station.label}>
          <h2>{station.label}</h2>
          <dl>
            {rows[station.id].map(([label, value]) => [<dt key={`t${label}`}>{label}</dt>, <dd key={`d${label}`}>{value}</dd>])}
          </dl>
          {stationActivities(ACTIVITIES, station.id).map((a) => {
            const why = blockFor(a, g);
            return (
              <div className="act" key={a.id}>
                <button type="button" disabled={!!why} onClick={() => act(a)}>{a.name}</button>
                <p>{why || a.desc}</p>
              </div>
            );
          })}
          {note.length ? <div className="note" role="status">{note.map((line, i) => <p key={i}>{line}</p>)}</div> : null}
        </section>
      ) : null}
      <nav className="glass nav" aria-label="Where to stand">
        {STATIONS.map((s, i) => (
          <button type="button" key={s.id} aria-pressed={at === s.id} onClick={() => go(s.id)}>{i + 1}. {s.label}</button>
        ))}
        <button type="button" onClick={() => (at ? go(null) : close())}>{at ? "Step back (Esc)" : "Leave (Esc)"}</button>
      </nav>
    </div>
  );
}
