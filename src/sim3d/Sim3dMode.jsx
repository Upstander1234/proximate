// Sim3dMode: the 3D call mounted inside the app. Everything heavy (Babylon, Havok,
// the world, the models) is behind this file's own import, so it only downloads
// when the player opens 3D (RootApp loads it with React.lazy).
import { useEffect, useRef, useState } from "react";
import { startCall3d } from "./game/call3d.js";
import { PLAYABLE } from "./call/scenario3d.js";

export default function Sim3dMode({ onExit }) {
  const canvasRef = useRef(null);
  const hudRef = useRef(null);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  const leave = useRef(onExit);
  useEffect(() => { leave.current = onExit; }, [onExit]);

  useEffect(() => {
    let disposed = false, handle = null;
    // Dispatch decides what the call is.
    startCall3d({ params: { scen: PLAYABLE[Math.floor(Math.random() * PLAYABLE.length)] }, canvas: canvasRef.current, hud: hudRef.current, onLeave: () => leave.current?.() })
      .then((h) => {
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
    </div>
  );
}
