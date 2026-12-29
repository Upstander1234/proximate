// Zero-To-Hero's first choice in 3D: university, community college or work. You stand in your bedroom
// the week after graduation, sit down at the desk and read the three papers on it (story/lifePathStage.js).
// Picking one is the same choice the 2D screen makes (campaign/zthStart.js chooseLifePath).
import { useEffect, useRef, useState } from "react";
import { createLifePathStage } from "../lifePathStage.js";
import { PAPERS, paperText } from "../lifePathPapers.js";
import { chooseLifePath } from "../../../campaign/zthStart.js";

export const keys = ["lifePathPick"]; // eslint-disable-line react-refresh/only-export-components

const panel = { background: "#0E100Ee6", color: "#E8E6DD", border: "1px solid #3b423a", borderRadius: 4 };
const button = { ...panel, font: "600 15px system-ui, sans-serif", padding: "10px 16px", minHeight: 44, cursor: "pointer" };
const hidden = { position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" };

export default function LifePath({ setG, exit }) {
  const canvasRef = useRef(null);
  const stage = useRef(null);
  const [held, setHeld] = useState(null);
  const [hover, setHover] = useState(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let made = null, gone = false;
    try {
      made = createLifePathStage(canvasRef.current, { onHover: setHover, onPick: (id) => setHeld((now) => (id === now ? now : id)) });
    } catch (e) {
      console.warn("3D bedroom:", e);
      queueMicrotask(() => { if (!gone) setFailed(true); });
      return () => { gone = true; };
    }
    stage.current = made;
    made.ready.catch((e) => console.warn("3D bedroom furniture:", e)).finally(() => { if (!gone) setReady(true); });
    return () => { gone = true; stage.current = null; made.dispose(); };
  }, []);
  useEffect(() => { stage.current?.hold(held); }, [held]);

  const paper = PAPERS.find((p) => p.id === held) ?? null;
  const choose = () => { if (paper) setG((s) => chooseLifePath(s, paper.id)); };

  useEffect(() => {
    const onKey = (e) => {
      const n = ["Digit1", "Digit2", "Digit3"].indexOf(e.code);
      if (n >= 0) { e.preventDefault(); setHeld(PAPERS[n].id); return; }
      if (e.key === "Escape" && held) { e.preventDefault(); setHeld(null); return; }
      // Enter on a focused button already presses it.
      if (e.key === "Enter" && held && e.target?.tagName !== "BUTTON") { e.preventDefault(); setG((s) => chooseLifePath(s, held)); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [held, setG]);

  const hovered = PAPERS.find((p) => p.id === hover);
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {/* Hidden until the furniture is in, so the papers never hang in the dark. */}
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none", touchAction: "none",
        opacity: ready ? 1 : 0, transition: "opacity 0.4s" }} />

      {/* The line under the button on a narrow screen, beside it on a wide one. */}
      <div style={{ position: "absolute", left: 12, right: 12, top: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-start", pointerEvents: "none" }}>
        <button type="button" onClick={exit} style={{ ...button, pointerEvents: "auto" }}>Back to the menu</button>
        {!paper ? (
          <div style={{ ...panel, flex: "1 1 260px", maxWidth: 560, margin: "0 auto", padding: "10px 16px", font: "15px/1.5 system-ui, sans-serif", textAlign: "center" }}>
            Graduation was last week. You want to work in EMS someday. First, decide what the next few years look like.
          </div>
        ) : null}
      </div>

      <div style={{ position: "absolute", left: 12, right: 12, bottom: 14, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        {paper ? (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <button type="button" onClick={choose} style={{ ...button, background: "#D4EE3C", color: "#14170f", borderColor: "#D4EE3C" }}>
              {paper.choice} (Enter)
            </button>
            <button type="button" onClick={() => setHeld(null)} style={button}>Put it down (Esc)</button>
          </div>
        ) : (
          <>
            <div role="status" style={{ ...panel, padding: "6px 12px", font: "14px system-ui, sans-serif" }}>
              {failed ? "Choose a paper." : !ready ? "Loading your room..." : hovered ? hovered.label : "Click a paper on your desk to read it."}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {PAPERS.map((p, i) => (
                <button key={p.id} type="button" onClick={() => setHeld(p.id)} style={button}>{i + 1}. {p.label}</button>
              ))}
            </div>
          </>
        )}
      </div>
      {/* The paper in hand, in words: for screen readers, and on screen where 3D cannot start. */}
      {paper ? (
        <div aria-live="polite" style={failed ? { ...panel, position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)",
          width: "min(520px, 90%)", padding: 18, font: "15px/1.6 system-ui, sans-serif" } : hidden}>{paperText(paper)}</div>
      ) : null}
    </div>
  );
}
