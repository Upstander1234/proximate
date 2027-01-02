// BpStory3d: Beatrice's manual blood pressure check played over the 3D apartment room with Bea
// seated, using the call's own manual BP interaction (interact/manualBpHands.js). The gauge,
// buttons and key handling all drive createManualBpHands; if the room cannot start, the old 2D
// BpMinigame is shown instead.
import { useEffect, useRef, useState } from "react";
import { createVnStage } from "../vn/vnStage.js";
import { bpGaugeSvg, createManualBpHands } from "../../interact/manualBpHands.js";
import { BEA_BP } from "../../../campaign/storyEvents.js";
import { PROCEDURE_OUTCOME } from "../../../procedureOutcome.js";
import BpMinigame from "../../../components/BpMinigame.jsx";
import { fixedLookFor } from "../vn/castLooks.js";
import { createBpGauge3d } from "./bpGauge3d.js";

const BEA = { key: "bea", name: "Beatrice", gender: "female", role: "Your neighbor, retired ICU nurse",
  seed: 0x626561, talking: false, action: "sit", look: fixedLookFor("bea") };

const btn = (bg, bd, col) => ({ background: bg, border: `1px solid ${bd}`, color: col, borderRadius: 6,
  padding: "7px 10px", fontSize: 12, cursor: "pointer", touchAction: "none" });

export default function BpStory3d({ open, onResolve }) {
  const canvas = useRef(null), dial = useRef(null), stage = useRef(null), hands = useRef(null), gauge = useRef(null);
  const solved = useRef(false);
  const [broken, setBroken] = useState(false);
  const [ready, setReady] = useState(false);
  const [reading, setReading] = useState({ pressure: 0, sys: null, dia: null });

  useEffect(() => {
    if (!open) return undefined;
    if (!stage.current) {
      let made;
      try {
        made = createVnStage(canvas.current, { onReady: () => setReady(true), onFail: () => setBroken(true) });
      } catch (e) {
        console.warn("3D blood pressure scene:", e);
        queueMicrotask(() => setBroken(true));
        return undefined;
      }
      stage.current = made;
      made.setRoom("apartment").catch((e) => { console.warn("3D blood pressure scene:", e); setBroken(true); });
      made.setCast([BEA]);
      made.setStaging({ props: ["apartment kitchen table", "cuff", "gauge", "stethoscope", "bulb"] });
    }
    return () => { stage.current?.dispose(); stage.current = null; };
  }, [open]);

  useEffect(() => {
    if (!open || broken || !ready || !stage.current?.scene || !stage.current?.camera) return undefined;
    const made = createBpGauge3d(stage.current.scene, stage.current.camera);
    gauge.current = made;
    made.set(reading.pressure);
    return () => { gauge.current = null; made.dispose(); };
    // reading.pressure is read once for the initial needle pose; later changes go through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, broken, ready]);

  useEffect(() => { gauge.current?.set(reading.pressure); }, [reading.pressure]);

  useEffect(() => {
    if (!open || broken) return undefined;
    solved.current = false;
    const abort = new AbortController();
    if (dial.current) dial.current.innerHTML = bpGaugeSvg();
    const h = createManualBpHands({
      signal: abort.signal, now: () => performance.now() / 1000, dial: dial.current,
      getVitals: () => ({ ...BEA_BP, hr: 74, spo2: 97, rr: 14, consciousness: "awake" }),
      poss: "Beatrice's", onReading: (text) => {
        if (solved.current) return;
        solved.current = true;
        const [sbp, dbp] = String(text).split("/").map(Number);
        onResolve(PROCEDURE_OUTCOME.SUCCESS, { sbp, dbp });
      },
    });
    hands.current = h;
    h.put("adult");
    h.setSteth(true, true);
    let raf = 0;
    const tick = () => {
      h.update();
      const v = h.value;
      if (v) setReading((prev) => (prev.pressure === Math.round(v.pressure) && prev.sys === v.sys && prev.dia === v.dia
        ? prev : { pressure: Math.round(v.pressure), sys: v.sys, dia: v.dia }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      abort.abort();
      h.dispose();
      hands.current = null;
    };
  }, [open, broken, onResolve]);

  if (!open) return null;
  if (broken) return <BpMinigame open kind="bp" pat={{ vitals: () => ({ ...BEA_BP, hr: 74, spo2: 97, rr: 14, consciousness: "awake" }) }}
    interrupted={false} onResolve={onResolve} />;

  const key = (code, type) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const down = (code) => (e) => { e.preventDefault(); key(code, "keydown"); };
  const up = (code) => (e) => { e.preventDefault(); key(code, "keyup"); };
  const mark = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", bubbles: true }));
  const cancel = () => { if (!solved.current) { solved.current = true; onResolve(PROCEDURE_OUTCOME.CANCELLED); } };

  return (
    <div data-bp-3d="" style={{ position: "fixed", inset: 0, zIndex: 200, background: "#000", overflow: "hidden" }}>
      <canvas ref={canvas} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", outline: "none" }} />
      {!ready && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
        color: "#E8E6DD", font: "15px system-ui, sans-serif", background: "rgba(6,8,10,0.55)" }}>Preparing the room</div>}
      <div style={{ position: "absolute", left: 16, bottom: 16, width: "min(390px, calc(100vw - 32px))", maxHeight: "78vh", overflow: "auto",
        background: "rgba(11,15,18,0.88)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 8, padding: 16,
        color: "#EDE7DA", font: "13px/1.45 system-ui, sans-serif", zIndex: 201 }}>
        <div style={{ fontSize: 14, color: "#ffd28a", marginBottom: 8 }}>Manual blood pressure</div>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
          <div ref={dial} data-bp-gauge="1" aria-hidden="true" style={{ display: "none" }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "monospace", fontSize: 13 }}>Cuff {reading.pressure} mmHg</div>
            <div style={{ color: "#9fb0b8", marginTop: 4 }}>Beatrice's left arm. Listen in the elbow.</div>
            <div style={{ marginTop: 8 }}>{reading.sys == null ? "First sound not marked." : `First sound: ${reading.sys}`}</div>
            <div>{reading.dia == null ? "Sound gone not marked." : `Sound gone: ${reading.dia}`}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          <button style={btn("#122A18", "#7CD68A", "#7CD68A")} onPointerDown={down("KeyH")} onPointerUp={up("KeyH")} onPointerLeave={up("KeyH")} onPointerCancel={up("KeyH")}>Hold: pump</button>
          <button style={btn("#10151A", "#3b5562", "#EDE7DA")} onPointerDown={down("KeyV")} onPointerUp={up("KeyV")} onPointerLeave={up("KeyV")} onPointerCancel={up("KeyV")}>Hold: release</button>
          <button style={btn("#10151A", "#3b5562", "#EDE7DA")} onPointerDown={down("ShiftLeft")} onPointerUp={up("ShiftLeft")} onPointerLeave={up("ShiftLeft")} onPointerCancel={up("ShiftLeft")}>Hold: wide open</button>
          <button style={btn("#122A18", "#7CD68A", "#7CD68A")} onClick={mark}>Mark sound</button>
        </div>
        <div style={{ color: "#9fb0b8", fontSize: 11.5, marginTop: 8 }}>Keys: H pump, V release, Shift wide open, M mark the sound under the needle.</div>
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <button onClick={cancel} style={{ fontSize: 11, color: "#9fb0b8", background: "none", border: "none", cursor: "pointer", padding: 0 }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
