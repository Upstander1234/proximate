// RideScreen.jsx: the layout of a vehicle screen: the 3D room, and a side panel with what the room is
// about. The panel wraps under the room on a narrow window.
import { useEffect } from "react";
import { dollars, styles } from "./rideUi.js";

/** A button that says why it is off. */
export function Action({ label, reason = null, onClick, primary = false }) {
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" disabled={!!reason} onClick={onClick}
        style={{ ...styles.button, width: "100%", background: primary && !reason ? "#1f6f8b" : styles.button.background,
          opacity: reason ? 0.5 : 1, cursor: reason ? "not-allowed" : "pointer" }}>{label}</button>
      {reason ? <div style={{ ...styles.dim, marginTop: 3 }}>{reason}</div> : null}
    </div>
  );
}

/** onStep(-1 | 1) is the left and right keys (or A and D); Escape leaves. */
export default function RideScreen({ title, cash, hostRef, ready, error, close, onStep = null, children }) {
  useEffect(() => {
    const key = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") close();
      else if (onStep && (e.code === "ArrowLeft" || e.code === "KeyA")) onStep(-1);
      else if (onStep && (e.code === "ArrowRight" || e.code === "KeyD")) onStep(1);
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [close, onStep]);
  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", flexWrap: "wrap", overflow: "auto",
      color: "#e8f2f5", font: "14px/1.45 system-ui, sans-serif" }}>
      <div ref={hostRef} style={{ position: "relative", flex: "999 1 440px", minHeight: "55vh" }}>
        {ready ? null : (
          <div style={{ position: "absolute", left: 12, bottom: 12, padding: "6px 10px", background: "#0E100Ecc", borderRadius: 3 }}>
            {error ? `3D failed to start: ${error}` : "Loading..."}
          </div>
        )}
      </div>
      <aside style={{ flex: "1 0 320px", boxSizing: "border-box", padding: 18, background: "#0f1c24", borderLeft: "1px solid #2b3d47" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <h2 style={{ fontSize: 20, margin: 0 }}>{title}</h2>
          <button type="button" onClick={close} style={styles.button}>Leave</button>
        </div>
        <div style={{ ...styles.dim, marginTop: 4 }}>Cash: {dollars(cash)}</div>
        {children}
      </aside>
    </div>
  );
}
