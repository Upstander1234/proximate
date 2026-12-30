// LoadingScreen.jsx: a loading bar that says what is loading (ui/loadProgress.js). Shown by
// RootApp, the start menu and the 3D shift while a lazy chunk or the 3D scene loads. The bar
// moves with time and never reaches the end; the loaded screen replaces it. Only a change of
// label is announced to screen readers, so the ticking seconds and bar are not read aloud.
import { useEffect, useState } from "react";
import { loadStatus, DEFAULT_EXPECTED_MS, LOAD_LABELS } from "./loadProgress.js";

export default function LoadingScreen({ label = LOAD_LABELS.menu, hint = "", expectedMs = DEFAULT_EXPECTED_MS, fixed = false }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const timer = setInterval(() => setElapsed(performance.now() - started), 125);
    return () => clearInterval(timer);
  }, [label]);
  const s = loadStatus(label, elapsed, expectedMs);
  return (
    <div data-loading="" className={"px-loading " + (fixed ? "px-loading-fixed" : "px-home min-h-screen w-full")}>
      <div className="px-loading-label">{s.label}</div>
      <div className="px-load-bar" aria-hidden="true">
        <div data-loading-bar="" className="px-load-fill" style={{ width: `${Math.max(4, s.percent)}%` }} />
      </div>
      <div className="px-tag" style={{ fontVariantNumeric: "tabular-nums" }}>{s.seconds > 0 ? `${s.seconds} s` : "Starting"}</div>
      {s.note ? <div className="px-tag" style={{ maxWidth: "30rem" }}>{s.note}</div> : null}
      {hint ? <div className="px-tag" style={{ maxWidth: "30rem" }}>{hint}</div> : null}
      <div role="status" aria-live="polite" className="sr-only">{s.label}{s.slow ? ". Still loading." : ""}</div>
    </div>
  );
}
