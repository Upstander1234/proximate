import { useState, useRef, useEffect } from "react";
import { C, MONO } from "../theme.js";
import MinigameVitalsStrip from "./MinigameVitalsStrip.jsx";
import HandoffRow from "./HandoffRow.jsx";
import { compressionRate, depthFromHold } from "../traumaRules.js";
import { DEPTH_LO, DEPTH_HI, REGEN_PER_SEC, staminaDrain, fatigueMult, compressionScore } from "../call/cprScore.js";

// Hands-on CPR, continuous. Press and hold on the chest to push down, let go
// for recoil: one release is one compression. How long it is held sets the
// depth and the press times set the rate (traumaRules.js). No target is shown.
// It runs live: App.jsx's onProgress feeds a rolling quality score into
// pat.cprQuality every few compressions and keeps the compression dose fresh,
// and you stop whenever you choose (a real pause).
//
// STAMINA. Each compression drains a stamina bar; how fast depends on the
// player's fitness (campaign stat, maxed in Medical Simulation). Past half
// stamina your compressions get shallower and weaker than the depth you set,
// and it only recovers while you rest. Hand off to a crew member before it
// runs out.
// Hands laced over the sternum; the chest sinks while the press is held.
function ChestScene({ pressed, onDown, onUp }) {
  const sink = pressed ? 12 : 0;
  return (
    <svg viewBox="0 0 200 90" onPointerDown={onDown} onPointerUp={onUp} onPointerLeave={onUp} onPointerCancel={onUp}
      style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 8, touchAction: "none", cursor: "pointer", userSelect: "none" }}>
      <defs>
        <linearGradient id="cprTorsoGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E3AE87" />
          <stop offset="100%" stopColor="#B87A54" />
        </linearGradient>
        <linearGradient id="cprHandGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E8C9A8" />
          <stop offset="100%" stopColor="#C89578" />
        </linearGradient>
      </defs>
      {/* torso */}
      <ellipse cx={100} cy={62} rx={80} ry={24} fill="url(#cprTorsoGrad)" />
      {/* sternum notch/midline for landmark reference */}
      <line x1={100} y1={40} x2={100} y2={84} stroke="#8A5E45" strokeWidth={1} opacity={0.3} strokeDasharray="2,3" />
      {/* the compression point itself */}
      <ellipse cx={100} cy={54 + sink * 0.6} rx={46} ry={16 - sink * 0.3} fill="#C89578" opacity={0.9} />
      <line x1={70} y1={54 + sink * 0.6} x2={130} y2={54 + sink * 0.6} stroke="#8A5E45" strokeWidth={1} opacity={0.4} />
      <g transform={`translate(0,${sink * 0.6})`} style={{ transition: "transform 250ms linear" }}>
        {/* interlaced hands, heel of the palm down, fingers laced up and off the chest */}
        <ellipse cx={82} cy={44} rx={22} ry={10} fill="url(#cprHandGrad)" stroke="#8A5E45" strokeWidth={1} transform="rotate(-8 82 44)" />
        <ellipse cx={118} cy={46} rx={22} ry={10} fill="url(#cprHandGrad)" stroke="#8A5E45" strokeWidth={1} transform="rotate(8 118 46)" />
        {[-14, -6, 2, 10].map((dx) => (
          <line key={dx} x1={100 + dx} y1={38} x2={100 + dx} y2={30} stroke="#8A5E45" strokeWidth={2} strokeLinecap="round" opacity={0.6} />
        ))}
      </g>
    </svg>
  );
}

export default function CprMinigame({ open, kind, pat, fitness, crew, interrupted, onProgress, onFinish, onAbort, onHandoff, View }) {
  const [count, setCount] = useState(0);
  const [rate, setRate] = useState(null);
  const [stamina, setStamina] = useState(100);
  const [pressed, setPressed] = useState(false);
  const stamps = useRef([]);
  const scores = useRef([]);
  const depths = useRef([]);
  const lastPress = useRef(0);
  const downAt = useRef(null);
  const staminaRef = useRef(100);

  // Recover stamina while resting (no press for 1.5 s).
  useEffect(() => {
    if (!open || kind !== "cpr") return undefined;
    const id = setInterval(() => {
      if (performance.now() - lastPress.current > 1500 && staminaRef.current < 100) {
        staminaRef.current = Math.min(100, staminaRef.current + REGEN_PER_SEC * 0.25);
        setStamina(staminaRef.current);
      }
    }, 250);
    return () => clearInterval(id);
  }, [open, kind]);

  if (!open || kind !== "cpr") return null;
  const Chest = View ?? ChestScene;   // the 3D story passes its own picture of the same chest

  const drain = staminaDrain(fitness);
  const fm = fatigueMult(stamina);

  const down = () => {
    if (downAt.current != null) return;
    downAt.current = performance.now();
    lastPress.current = downAt.current;
    setPressed(true);
  };
  // pointerup, leave and cancel all land here; only the first one counts.
  const up = () => {
    if (downAt.current == null) return;
    const now = performance.now();
    const holdMs = now - downAt.current;
    downAt.current = null;
    setPressed(false);
    lastPress.current = now;
    const st = stamps.current;
    st.push(now);
    if (st.length > 10) st.shift();
    const r = compressionRate(st, now);
    const fmNow = fatigueMult(staminaRef.current);
    const d = depthFromHold(holdMs, fmNow);
    const s = compressionScore(d, r, fmNow);
    scores.current.push(s);
    depths.current.push(d);
    staminaRef.current = Math.max(0, staminaRef.current - drain);
    setStamina(staminaRef.current);
    const n = scores.current.length;
    const recent = scores.current.slice(-10);
    const q = recent.reduce((a, b) => a + b, 0) / recent.length;
    setCount(n); setRate(r);
    if (n === 1 || n % 4 === 0) onProgress(q, n);
  };

  const summary = () => {
    const n = scores.current.length;
    if (!n) return null;
    const avgDepth = depths.current.reduce((a, b) => a + b, 0) / n;
    const good = depths.current.filter((d) => d >= DEPTH_LO && d <= DEPTH_HI).length / n;
    return { count: n, avgDepth, goodDepth: good, rate, quality: scores.current.reduce((a, b) => a + b, 0) / n };
  };
  const finish = () => { const sm = summary(); if (!sm) { onAbort(); return; } onFinish(sm); };
  const handoff = (cid) => onHandoff(cid, summary());

  const stColor = stamina > 50 ? C.hr : stamina > 25 ? C.amber : C.red;
  const full = !!View;
  const panel = full ? { position: "absolute", left: 16, bottom: 16, width: "min(380px, calc(100vw - 32px))", maxHeight: "72vh", overflow: "auto",
    background: "rgba(11,15,18,0.88)", border: `1px solid ${C.line}`, borderRadius: 8, padding: 16, zIndex: 201 }
    : { background: C.panel || "#141A1F", border: `1px solid ${C.line}`, borderRadius: 8, padding: 20, width: "min(480px,92vw)", maxHeight: "96vh", overflow: "auto" };

  return (
    <div style={full ? { position: "fixed", inset: 0, background: "#000", zIndex: 200 }
      : { position: "fixed", inset: 0, background: "#000C", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center" }}>
      {full ? <div style={{ position: "absolute", inset: 0 }}><Chest pressed={pressed} onDown={down} onUp={up} full /></div> : null}
      <div style={panel} data-cpr-hud={full ? "3d" : "2d"}>
        <div style={{ fontSize: 14, color: C.amber, marginBottom: 10 }}>Chest compressions</div>
        <MinigameVitalsStrip pat={pat} />
        {!full && <Chest pressed={pressed} onDown={down} onUp={up} />}
        {interrupted && (
          <div style={{ fontSize: 12, color: C.red, background: "#2A1418", border: `1px solid ${C.red}`, borderRadius: 6, padding: "8px 10px", marginBottom: 12 }}>
            The patient's condition just changed. Keep going or stop and attend to them.
          </div>
        )}
        <div style={{ fontSize: 12, color: C.faint, marginBottom: 10 }}>
          {View ? "Click the scene or hold Space to push down, let go to let the chest recoil." : "Press and hold to push down, let go to let the chest recoil."}{fm < 1 ? " You are tiring." : ""}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.faint, marginBottom: 3 }}>
          <span>Stamina</span><span style={{ color: stColor, fontFamily: MONO }}>{Math.round(stamina)}%</span>
        </div>
        <div style={{ height: 10, background: "#10151A", border: `1px solid ${C.line}`, borderRadius: 6, overflow: "hidden", marginBottom: 4 }}>
          <div style={{ width: `${stamina}%`, height: "100%", background: stColor, transition: "width 120ms" }} />
        </div>
        {stamina < 40 && (
          <div style={{ fontSize: 11.5, color: stColor, marginBottom: 6 }}>
            {stamina < 15 ? "You are exhausted and your compressions are weak. Hand off now." : "You are tiring, and quality is dropping. Consider swapping compressors."}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontFamily: MONO, fontSize: 12 }}>
          <span style={{ color: C.text }}>Compressions {count}</span>
          <span style={{ color: C.text }}>{rate == null ? "Rate: too few to judge" : `Rate ${rate}/min`}</span>
        </div>

        <HandoffRow crew={crew} verb="compressions" onHandoff={handoff} />
        <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
          <button onClick={finish} style={{ background: "#10151A", border: `1px solid ${C.line}`, color: C.text, borderRadius: 6, padding: "8px 14px", fontSize: 12, cursor: "pointer" }}>
            Stop compressions</button>
        </div>
      </div>
    </div>
  );
}
