// Sim3dMode: the 3D call mounted inside the app. Everything heavy (Babylon, Havok,
// the world, the models) is behind this file's own import, so it only downloads
// when the player opens 3D (RootApp loads it with React.lazy).
import { useEffect, useRef, useState } from "react";
import { startCall3d } from "./game/call3d.js";
import { PLAYABLE } from "./call/scenario3d.js";
import { openCustomizer, savedLook } from "./ui/customize.js";

// One character screen at a time, however often the effect below runs (React runs it twice in development).
let customizing = null;
const ensureLook = () => (savedLook() ? Promise.resolve() : (customizing ??= openCustomizer().finally(() => { customizing = null; })));

export default function Sim3dMode({ onExit }) {
  const canvasRef = useRef(null);
  const hudRef = useRef(null);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  const leave = useRef(onExit);
  useEffect(() => { leave.current = onExit; }, [onExit]);

  useEffect(() => {
    let disposed = false, handle = null;
    // First play: the player makes their character before the call. Dispatch decides what the call is.
    ensureLook()
      .then(() => (disposed ? null : startCall3d({ params: { scen: PLAYABLE[Math.floor(Math.random() * PLAYABLE.length)] }, canvas: canvasRef.current, hud: hudRef.current, onLeave: () => leave.current?.() })))
      .then((h) => {
        if (!h) return;
        // Unmounted while the models were still loading: throw the scene away.
        if (disposed) h.dispose();
        else { handle = h; setReady(true); }
      })
      .catch((e) => { if (!disposed) setError(e.message ?? String(e)); });
    return () => { disposed = true; handle?.dispose(); };
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0E100E" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      <div
        ref={hudRef}
        style={{ position: "fixed", left: 12, bottom: 12, color: "#E8E6DD", font: "500 12px/1.4 'IBM Plex Mono', ui-monospace, monospace",
          background: "#0E100Ecc", borderRadius: 3, padding: "6px 10px", pointerEvents: "none" }}
      >
        {error ? `3D failed to start: ${error}` : ready ? "" : "Loading the scene..."}
      </div>
      {ready ? (
        <div style={{ position: "fixed", left: "50%", top: "50%", width: 6, height: 6, margin: -3, borderRadius: 3,
          background: "#fffc", boxShadow: "0 0 0 1px #0008", pointerEvents: "none" }} />
      ) : null}
      {error ? (
        <button type="button" onClick={() => leave.current?.()}
          style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", padding: "10px 18px",
            font: "15px system-ui, sans-serif", color: "#e8f2f5", background: "#1c2a33", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" }}
        >
          Back to the menu
        </button>
      ) : null}
    </div>
  );
}
