// StoryBeat3d: a story event staged in the place's modeled 3D room with its people (the same
// vnStage room and person code the other story screens use). While the room loads, or if 3D cannot
// start, the old 2D event panel is shown instead. A Skip button jumps to the event's choices.
import { useEffect, useRef, useState } from "react";
import { createVnStage } from "../vn/vnStage.js";
import { castFor } from "../vn/cast.js";
import { BEAT3D } from "./beats.js";
import { beatPlan } from "./staging.js";

export default function StoryBeat3d({ beatId, save, entries, step = 0, fallback, onSkip, children }) {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const beat = BEAT3D[beatId] ?? null;

  useEffect(() => {
    if (!beat) return undefined;
    let made = null, gone = false;
    try {
      made = createVnStage(canvasRef.current, {
        onReady: () => { if (!gone) setReady(true); },
        onFail: () => { if (!gone) setFailed(true); },
      });
    } catch (e) {
      console.warn("3D story beat:", e);
      queueMicrotask(() => { if (!gone) setFailed(true); });
      return () => { gone = true; };
    }
    stageRef.current = made;
    made.setRoom(beat.place).catch((e) => { console.warn("3D story beat:", e); if (!gone) setFailed(true); });
    return () => { gone = true; stageRef.current = null; made.dispose(); };
  }, [beat]);

  const cast = castFor(entries ?? [], save);
  const plan = beatPlan(beatId, step, cast);
  const castKey = JSON.stringify(cast);
  const planKey = JSON.stringify(plan);
  useEffect(() => {
    if (!plan) return;
    stageRef.current?.setCast(plan.cast);
    stageRef.current?.setStaging(plan);
    // plan is covered by planKey; including the object would re-run every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [castKey, planKey, ready, failed]);

  const shown = ready && !failed && !!beat;
  const skip = { position: "absolute", right: 12, top: 12, zIndex: 45, padding: "8px 14px", minHeight: 36,
    font: "600 14px system-ui, sans-serif", color: "#e8f2f5", background: "#1c2a33", border: "1px solid #3b5562",
    borderRadius: 8, cursor: "pointer" };
  return (
    <div data-beat3d={beatId} style={{ position: "absolute", inset: 0, zIndex: 40 }}>
      <canvas ref={canvasRef} data-beat3d-canvas="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%",
        display: "block", outline: "none", opacity: shown ? 1 : 0, pointerEvents: "none" }} />
      {!shown ? fallback : (
        <>
          <button type="button" onClick={onSkip} style={skip}>Skip</button>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "flex-end", justifyContent: "center",
            padding: 24, overflowY: "auto", background: "linear-gradient(180deg, rgba(6,8,10,0) 0%, rgba(6,8,10,0.12) 55%, rgba(6,8,10,0.55) 100%)",
            pointerEvents: "none" }}>
            <div style={{ pointerEvents: "auto", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
              {children}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
