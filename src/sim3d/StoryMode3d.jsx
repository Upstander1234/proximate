// StoryMode3d: Zero-To-Hero in the 3D city, mounted inside the app from the 3D start menu
// (StartMenu3d.jsx). It is dev/lifePad.js without the dev page: the life is kept in a real save
// slot (saves.js, render mode "3d"), so the 2D game can open the same save, and a shift's page
// runs as a 3D call on the same canvas, after which the life resumes.
//
// Props: saveId to continue a slot, or path (and difficulty) to start a new life.
import { useEffect, useRef, useState } from "react";
import { startLife3d } from "./game/life3d.js";
import { startCall3d } from "./game/call3d.js";
import { closeCall, callParams } from "./life/lifeWorld.js";
import { openStory } from "./menu/storySlot.js";
import { lifeLook } from "./life/lifeLook.js";
import { savedLook, DEFAULT_LOOK } from "./ui/customize.js";
import { writeSave, setSaveRenderMode } from "../saves.js";

export default function StoryMode3d({ saveId = null, path = "university", difficulty = null, onExit }) {
  const canvasRef = useRef(null);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  const leave = useRef(onExit);
  useEffect(() => { leave.current = onExit; }, [onExit]);
  // Chosen once, so a remount (React runs effects twice in development) keeps the same slot.
  const [slot] = useState(() => openStory({ saveId, path, difficulty }));

  useEffect(() => {
    let disposed = false, handle = null, call = null;
    let g = slot.g;
    const keep = (state) => {
      g = state;
      writeSave(slot.id, state, { name: state.saveName || "Zero-To-Hero (3D)", gmode: "career", level: state.level });
      setSaveRenderMode(slot.id, "3d");
    };
    if (slot.fresh || slot.adopted) keep(g);   // a new life, or an old one given its story identity
    const canvas = canvasRef.current;

    async function life() {
      if (disposed) return;
      setReady(false);
      handle = await startLife3d({
        canvas, save: g, onSave: keep,
        onLeave: (state) => { keep(state); leave.current?.(); },
        // A page: the call takes the canvas; when the player leaves the call, the life resumes.
        onCall: (state, pending) => {
          keep(state);
          setTimeout(async () => {
            const h = handle; handle = null; h?.dispose();
            if (disposed) return;
            const t0 = performance.now();
            const look = lifeLook(state, savedLook() ?? DEFAULT_LOOK); // the save's character, in the job's clothes
            call = await startCall3d({ canvas, params: callParams(pending), look,
              onLeave: (result) => {
                // The call's own result, or what it knows where the player left it (pause menu).
                const r = result ?? call?.callResult?.() ?? null;
                const c = call; call = null;
                setTimeout(() => c?.dispose(), 0);
                keep(closeCall(g, { callHours: (performance.now() - t0) / 3.6e6, result: r }));
                life().catch(fail);
              } });
            if (disposed) { call.dispose(); call = null; }
          }, 0);
        },
      });
      if (disposed) { handle.dispose(); handle = null; return; }
      setReady(true);
    }
    const fail = (e) => { if (!disposed) setError(e?.message ?? String(e)); };
    life().catch(fail);
    return () => { disposed = true; handle?.dispose(); call?.dispose(); };
  }, [slot]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0E100E" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      {ready ? (
        <div style={{ position: "fixed", left: "50%", top: "50%", width: 6, height: 6, margin: -3, borderRadius: 3,
          background: "#fffc", boxShadow: "0 0 0 1px #0008", pointerEvents: "none" }} />
      ) : (
        <div style={{ position: "fixed", left: 12, bottom: 12, color: "#E8E6DD", font: "500 12px/1.4 'IBM Plex Mono', ui-monospace, monospace",
          background: "#0E100Ecc", borderRadius: 3, padding: "6px 10px", pointerEvents: "none" }}>
          {error ? `3D failed to start: ${error}` : "Loading the city..."}
        </div>
      )}
      {error ? (
        <button type="button" onClick={() => leave.current?.()}
          style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", padding: "10px 18px",
            font: "15px system-ui, sans-serif", color: "#e8f2f5", background: "#1c2a33", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" }}>
          Back to the menu
        </button>
      ) : null}
    </div>
  );
}
