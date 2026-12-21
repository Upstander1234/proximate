import { useState, useRef, useEffect } from "react";
import { C } from "../theme.js";
import { assistToleranceMult } from "../procedureAssist.js";
import { PROCEDURE_OUTCOME } from "../procedureOutcome.js";
import { pressDepth, quadrantText, QUADRANT_NAMES, DEEP_MS } from "../palpation.js";
import MinigameVitalsStrip from "./MinigameVitalsStrip.jsx";

// Abdominal palpation: the player puts a hand on the belly and presses. How
// long the hand stays in one quadrant decides how deep it goes. Each quadrant
// reports only once it has been pressed; the patient's right is screen left.
const btn = (bg, bd, col) => ({ background: bg, border: `1px solid ${bd}`, color: col, borderRadius: 6, padding: "8px 10px", fontSize: 12, cursor: "pointer", width: "100%" });
const GO = btn("#122A18", C.hr, C.hr);
const NEUTRAL = btn("#10151A", C.line, C.text);
const quadrantAt = (x, y) => (y < 110 ? (x < 100 ? "ruq" : "luq") : (x < 100 ? "rlq" : "llq"));
const onBelly = (x, y) => ((x - 100) / 68) ** 2 + ((y - 110) / 88) ** 2 <= 1;

export default function PalpationMinigame({ open, kind, source, assist, interrupted, onResolve }) {
  const [hand, setHand] = useState(null); // {x, y, q, since} while touching
  const [now, setNow] = useState(0);
  const [presses, setPresses] = useState([]);
  const [last, setLast] = useState(null); // quadrant most recently felt
  const svg = useRef(null);
  const down = !!hand;

  useEffect(() => {
    if (!down) return undefined;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [down]);

  if (!open || kind !== "palp" || !source) return null;

  const deepMs = DEEP_MS / assistToleranceMult(assist);
  const held = hand ? Math.max(0, now - hand.since) : 0;
  const live = hand?.q ? pressDepth(held, deepMs) : null;
  const all = live ? [...presses, { q: hand.q, depth: live }] : presses;

  const point = (e) => {
    const r = svg.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 200, y = ((e.clientY - r.top) / r.height) * 220;
    return { x, y, q: onBelly(x, y) ? quadrantAt(x, y) : null };
  };
  const commit = () => {
    if (!hand?.q) return;
    const depth = pressDepth(Date.now() - hand.since, deepMs);
    if (depth) { setPresses((p) => [...p, { q: hand.q, depth }]); setLast(hand.q); }
  };
  const press = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = point(e), t = Date.now();
    setNow(t); setHand({ ...p, since: t });
  };
  const move = (e) => {
    if (!hand) return;
    const p = point(e);
    if (p.q === hand.q) { setHand({ ...p, since: hand.since }); return; }
    commit();
    const t = Date.now();
    setNow(t); setHand({ ...p, since: t });
  };
  const release = () => { commit(); setHand(null); };

  const felt = live ? hand.q : hand ? null : last;
  const depthFelt = felt && (live || [...all].reverse().find((p) => p.q === felt)?.depth);
  const sink = hand?.q ? Math.min(1, held / deepMs) : 0;
  const done = () => onResolve(PROCEDURE_OUTCOME.SUCCESS, { presses: all });

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 12 }}>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 10, padding: 14, width: 420, maxWidth: "100%", maxHeight: "95vh", overflowY: "auto", color: C.text }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Abdomen</div>
        <MinigameVitalsStrip />
        <svg ref={svg} viewBox="0 0 200 220" style={{ width: "100%", maxHeight: "48vh", background: "#0B0F12", borderRadius: 6, marginBottom: 8, touchAction: "none", cursor: "grab" }}
          onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release}>
          <path d="M36 0 H164 C160 50 152 70 160 120 C170 160 168 190 164 220 H36 C32 190 30 160 40 120 C48 70 40 50 36 0 Z" fill="#D19972" />
          <path d="M52 20 Q100 60 148 20" fill="none" stroke="#9C6745" strokeWidth="1.5" />
          <ellipse cx="100" cy="116" rx="3" ry="4" fill="#8A5638" />
          {hand && (
            <g transform={`translate(${hand.x} ${hand.y})`} style={{ pointerEvents: "none" }}>
              <ellipse rx={22 + sink * 8} ry={16 + sink * 6} fill="#5A3320" opacity={0.15 + sink * 0.3} />
              <g transform={`scale(${1 - sink * 0.12})`} fill="#E8BE9C" stroke="#8A5638" strokeWidth="1">
                <rect x="-13" y="-4" width="26" height="24" rx="10" />
                {[-13, -6.5, 0, 6.5].map((x) => <rect key={x} x={x} y="-20" width="6.5" height="22" rx="3.2" />)}
              </g>
            </g>
          )}
        </svg>
        <div style={{ minHeight: 48, fontSize: 13, marginBottom: 8 }}>
          {felt && depthFelt ? <><b>{QUADRANT_NAMES[felt]}.</b> {quadrantText(source, felt, depthFelt)}</> : null}
        </div>
        {interrupted && (
          <div style={{ fontSize: 12, color: C.amber, marginBottom: 8 }}>
            The patient&apos;s condition just changed. Check the alert once you&apos;re done, or abandon now.
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          {all.length
            ? <button style={GO} onClick={done}>Take your hands off</button>
            : <button style={NEUTRAL} onClick={() => onResolve(PROCEDURE_OUTCOME.CANCELLED)}>Cancel</button>}
          {interrupted && <button style={NEUTRAL} onClick={() => onResolve(PROCEDURE_OUTCOME.ABORTED)}>Abandon and attend to the patient</button>}
        </div>
      </div>
    </div>
  );
}
