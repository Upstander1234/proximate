// DeskCall3d: the 3D call opened from an incident record on the dispatch desk.
// It runs its own 3D call and incident (call3d.js), and the desks crews are not claimed,
// so every crew in the 3D call and on the desk stays AI. When the call ends or the player
// leaves, the result goes back to the desk (deskCall3d.js maps it to a note and close).
import { useEffect, useRef, useState } from "react";
import { startCall3d } from "../../sim3d/game/call3d.js";
import { savedLook, DEFAULT_LOOK } from "../../sim3d/ui/customize.js";
import LoadingScreen from "../../sim3d/ui/LoadingScreen.jsx";

export default function DeskCall3d({ plan, onDone }) {
  const canvasRef = useRef(null);
  const handleRef = useRef(null);
  const finished = useRef(false);
  const doneRef = useRef(onDone);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => { doneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    let disposed = false;
    const finish = (result) => {
      if (finished.current) return;
      finished.current = true;
      const h = handleRef.current; handleRef.current = null;
      setTimeout(() => h?.dispose(), 0);
      doneRef.current?.(result ?? null);
    };
    (async () => {
      try {
        const look = () => ({ ...(savedLook() ?? DEFAULT_LOOK), outfit: "emsuniform" });
        const h = await startCall3d({
          canvas: canvasRef.current,
          params: plan.params,
          look,
          onLeave: (result) => finish(result ?? null),
        });
        if (disposed) { h.dispose(); return; }
        handleRef.current = h;
        setReady(true);
      } catch (e) {
        if (!disposed) setError(e?.message ?? String(e));
      }
    })();
    return () => { disposed = true; handleRef.current?.dispose(); handleRef.current = null; };
  }, [plan]);

  const leave = () => {
    if (finished.current) return;
    finished.current = true;
    const h = handleRef.current; handleRef.current = null;
    setTimeout(() => h?.dispose(), 0);
    doneRef.current?.(null);
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 40, background: "#0E100E", overflow: "hidden" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      {!ready && !error ? <LoadingScreen fixed label="Opening the call in 3D" /> : null}
      {error ? (
        <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", maxWidth: 520, padding: 16,
          color: "#E8E6DD", background: "#101714ee", border: "1px solid #30352F", borderRadius: 6, textAlign: "center", font: "15px/1.45 system-ui, sans-serif" }}>
          <div>{`The 3D call could not start: ${error}`}</div>
          <button type="button" onClick={leave} className="px-home-link" style={{ marginTop: 10 }}>Back to the desk</button>
        </div>
      ) : (
        <div style={{ position: "absolute", left: 12, bottom: 12, zIndex: 6 }}>
          <button type="button" onClick={leave}
            style={{ color: "#D4EE3C", background: "#0E100Ecc", border: "1px solid #30352F", borderRadius: 3, padding: "7px 12px", cursor: "pointer" }}>
            Leave 3D and return to the desk
          </button>
        </div>
      )}
    </div>
  );
}
