import { useState, useEffect, useRef } from "react";
import { C } from "../theme.js";
import { assistToleranceMult } from "../procedureAssist.js";
import { PROCEDURE_OUTCOME } from "../procedureOutcome.js";
import MinigameVitalsStrip from "./MinigameVitalsStrip.jsx";
import HintToggle from "./HintToggleMinigame.jsx";
import { PULL, pointOf, valueAt, pullValue, judge, clientToView } from "../procDragRules.js";
import ChestWallScene from "./ChestWallScene.jsx";
import { airwayFit, gagResponse } from "../minigameRules.js";
import { dragDepth, depthFromKey } from "../miscDragRules.js";
import { Dial } from "./MonitorScreenMinigame.jsx";

// Hands-on procedures, one short sequence each. (tq/pack/directPressure moved
// out to their own combined BleedingControlMinigame — direct pressure first,
// then a real branch to packing or a tourniquet — so they are no longer
// handled here; see that file instead.)
//   needleD     needle decompression: feel the space, needle tip over the top of the rib, depth
//   chestSeal   vented chest seal: dry, apply on the exhale
//   headTilt / jawThrust / cCollar / cspine   airway opening and spinal control
//   opa / npa / suction / o2nc / o2nrb        airway adjuncts and oxygen
//   fundalMassage   postpartum hemorrhage: locate the fundus, firm circular massage
//   recovery        recovery position: roll, brace with arm/knee, tilt the head to drain
//   abdThrust       Heimlich: position, hand placement, five thrusts
//   traction        traction splint: align, ankle hitch, ratchet to a real force
//   ultrasound      eFAST: four real windows, each read against live physiology (App.jsx)
//   icdMagnet       locate the device, seat the magnet to suspend shock therapy
//   chestTube       feel the space, incise over the top of the rib, finger sweep, insert and confirm
//   lucas           mechanical CPR device: back plate, center the piston, secure the straps, start
//   pelvicBinder    level at the greater trochanters, tension to a stable (not crushing) pelvis
//   artLine         Allen's test, shallow angle into the radial artery, thread on a pulsatile flash
//   reboa           femoral access, advance to the correct zone, inflate to occlude
//   paCath          float the balloon through the right heart to a wedge tracing, then deflate
//   cpap / vent     mask seal or airway confirmed, then a real pressure/volume target
//   mouthMask / mouthMouth   seal, then a real breath volume/rate — no bag valve to check instead
// (BVM and CPR are continuous, live sessions: BvmMinigame / CprMinigame.
// defib/aedShock/cardiovert/pacing moved to their own device-screen
// component, MonitorScreenMinigame.jsx — a real rhythm trace, sync-marker
// overlay and pacer-capture waveform instead of this file's old shared
// generic torso+pads scene.)
// SUCCESS re-enters start() with _skipMinigame so each procedure's real effect
// (in procActs()) is unchanged; failure costs a retry delay like the others.
const btn = (bg, bd, col) => ({ background: bg, border: `1px solid ${bd}`, color: col, borderRadius: 6, padding: "8px 10px", fontSize: 12, cursor: "pointer", width: "100%" });
const GO = btn("#122A18", C.hr, C.hr);
const NEUTRAL = btn("#10151A", C.line, C.text);
const sel = { background: "#10151A", border: `1px solid ${C.line}`, color: C.text, borderRadius: 6, padding: "6px 8px", fontSize: 12, width: "100%" };
const Gap = () => <div style={{ height: 8 }} />;
const Line = ({ children }) => <div style={{ fontSize: 12, color: C.faint, marginBottom: 8 }}>{children}</div>;
const Bar = ({ v }) => (
  <div style={{ position: "relative", height: 14, background: "#10151A", border: `1px solid ${C.line}`, borderRadius: 6, marginBottom: 8 }}>
    <div style={{ width: `${Math.min(1, v) * 100}%`, height: "100%", background: C.amber, borderRadius: 4 }} />
  </div>
);
// A drawn object the player moves along its own axis: a needle or tube
// advanced through the chest wall, a catheter threaded up a vessel, a balloon
// filled from its syringe, an ultrasound probe slid along the skin, a needle
// tilted down to the skin, a breath squeezed out. Pointer drag left/right or
// arrow/Page keys; value stays 0..1. Nothing is printed: the drawing is the
// only readout.
const SLIDE_X0 = 30, SLIDE_X1 = 210;
function Slide({ kind, value, onChange, label }) {
  const grab = useRef(null);
  const span = (el) => {
    const r = el.getBoundingClientRect();
    return r.width * ((SLIDE_X1 - SLIDE_X0) / 240);
  };
  const down = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    grab.current = { x: e.clientX, start: value, span: span(e.currentTarget) };
  };
  const move = (e) => {
    const g = grab.current;
    if (!g) return;
    onChange(dragDepth(g.start, e.clientX - g.x, g.span));
  };
  const up = () => { grab.current = null; };
  const key = (e) => {
    const next = depthFromKey(value, e.key);
    if (next === value && !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    if (next !== value) onChange(next);
  };
  const v = Math.max(0, Math.min(1, value));
  const x = SLIDE_X0 + v * (SLIDE_X1 - SLIDE_X0);
  let art;
  if (kind === "balloon") {
    art = (<>
      <rect x={20} y={36} width={200} height={8} rx={4} fill="#5C1219" opacity={0.6} />
      <line x1={20} y1={40} x2={220} y2={40} stroke="#C8D3D9" strokeWidth={1.5} />
      <ellipse cx={120} cy={40} rx={8 + v * 14} ry={3 + v * 11} fill="#C8D3D9" opacity={0.55} stroke="#C8D3D9" />
      <rect x={x - 8} y={58} width={16} height={14} rx={2} fill="#5A7A94" />
    </>);
  } else if (kind === "angle") {
    const a = (v * 80 * Math.PI) / 180;
    art = (<>
      <line x1={10} y1={56} x2={230} y2={56} stroke="#B87A54" strokeWidth={3} />
      <line x1={120} y1={56} x2={120 - Math.cos(a) * 90} y2={56 - Math.sin(a) * 90 * 0.5} stroke="#C8D3D9" strokeWidth={2} />
      <circle cx={x} cy={70} r={7} fill="#5A7A94" />
    </>);
  } else if (kind === "breath") {
    art = (<>
      <ellipse cx={120} cy={42} rx={60} ry={14 + v * 14} fill="#2A3138" stroke={C.line} />
      <rect x={x - 10} y={64} width={20} height={10} rx={3} fill="#5A7A94" />
    </>);
  } else if (kind === "probe") {
    art = (<>
      <path d="M10,60 Q120,30 230,60" fill="none" stroke="#B87A54" strokeWidth={3} />
      {[50, 90, 150, 190].map((rx) => <line key={rx} x1={rx} y1={50} x2={rx} y2={70} stroke="#3A4A54" strokeWidth={6} opacity={0.35} />)}
      <rect x={x - 6} y={20} width={12} height={28} rx={3} fill="#C8D3D9" />
    </>);
  } else {
    // needle, tube, catheter: the shaft slides in from the left, through the skin line
    const thick = kind === "tube" ? 8 : kind === "catheter" ? 3 : 2;
    art = (<>
      <rect x={120} y={20} width={110} height={40} fill="#B87A54" opacity={0.35} />
      <line x1={120} y1={16} x2={120} y2={64} stroke="#B87A54" strokeWidth={3} />
      <line x1={x - 110} y1={40} x2={x} y2={40} stroke="#C8D3D9" strokeWidth={thick} strokeLinecap="round" />
      <rect x={x - 122} y={33} width={14} height={14} rx={2} fill="#5A7A94" />
    </>);
  }
  return (
    <div role="slider" tabIndex={0} aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key}
      style={{ cursor: "ew-resize", touchAction: "none", marginBottom: 8 }}>
      <svg viewBox="0 0 240 80" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, display: "block" }} aria-hidden="true">{art}</svg>
    </div>
  );
}
const Choice = ({ value, onChange, placeholder, options }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} style={sel}>
    <option value="">{placeholder}</option>
    {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
  </select>
);

// A drawn thing the player grabs: a hand, a needle hub, a piston pad or a strap
// end. Pointer capture makes mouse and touch behave the same. Placed controls
// follow the pointer; strap controls (PULL) move with it and keep tightening
// while held still.
export function DragHandle({ id, value, onChange, label, children }) {
  const grab = useRef(null);
  const toView = clientToView;
  const release = () => { clearInterval(grab.current?.timer); grab.current = null; };
  useEffect(() => release, []);
  const down = (event) => {
    event.preventDefault(); event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    release();
    const at = toView(event, event.currentTarget.ownerSVGElement);
    const home = PULL[id] ? at : pointOf(id, value);
    const g = { last: at, off: { x: at.x - home.x, y: at.y - home.y }, value, movedAt: Date.now() };
    if (PULL[id]) g.timer = setInterval(() => {
      if (Date.now() - g.movedAt < 250) return;
      g.value = pullValue(id, g.value, null, 1);
      onChange(Math.round(g.value));
    }, 100);
    grab.current = g;
  };
  const move = (event) => {
    const g = grab.current;
    if (!g) return;
    const at = toView(event, event.currentTarget.ownerSVGElement);
    if (!PULL[id]) { onChange(valueAt(id, { x: at.x - g.off.x, y: at.y - g.off.y })); return; }
    const delta = { x: at.x - g.last.x, y: at.y - g.last.y };
    if (Math.hypot(delta.x, delta.y) < 1) return;
    g.last = at; g.movedAt = Date.now();
    g.value = pullValue(id, g.value, delta);
    onChange(Math.round(g.value));
  };
  return (
    <g aria-label={label} style={{ cursor: "grab", touchAction: "none" }}
      onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      {children}
    </g>
  );
}

// A gloved hand at a placed control's current position.
const Hand = ({ id, value, onChange, label }) => {
  const p = pointOf(id, value);
  return (
    <DragHandle id={id} value={value} onChange={onChange} label={label}>
      <circle cx={p.x} cy={p.y} r={13} fill="transparent" />
      <ellipse cx={p.x} cy={p.y} rx={8} ry={6} fill="#5A7A94" stroke="#C8D3D9" strokeWidth={0.8} />
    </DragHandle>
  );
};

// A compact scene per procedure, reflecting the state the player is actually
// setting (windlass tightness, needle depth, breathing phase, head tilt
// angle, flow rate...) rather than a static diagram for every one of them.
function ProcScene({ procId, rib, depth, phase, wiped, ext, headPos, snug, drift, held, flow, tankOpen, bagFilled, suctionOn, suctionT,
  pressing, dpHeld, massaging, firm,
  rollSide, armSet, kneeSet, stance, handPos, thrusts, aligned, hitch, tractionForce, usIdx, usFine,
  onGripClick, onTankClick, onBagClick, onFundusClick, onRollClick, onStanceClick, onHandPosClick,
  onPelvicSiteClick, onIcdSiteClick, onPressDown, onPressUp, ventTrace, drag }) {
  const box = { viewBox: "0 0 200 100", style: { width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10, userSelect: "none", ...(drag ? { touchAction: "none" } : null) } };
  if (procId === "chestSeal") {
    const exhaling = phase > 0.5;
    return (
      <svg {...box}>
        <ellipse cx={100} cy={55} rx={78} ry={40} fill="#D9A98A" opacity={0.8} />
        <ellipse cx={100} cy={55} rx={12 + (exhaling ? 3 : 0)} ry={9 + (exhaling ? 2 : 0)} fill={wiped ? "#8A1F2A" : "#5C1219"} opacity={0.85}
          onPointerDown={onPressDown} onPointerUp={onPressUp} onPointerLeave={onPressUp}
          style={onPressDown ? { cursor: "pointer" } : undefined} />
        {wiped && <rect x={82} y={40} width={36} height={30} rx={4} fill={C.amber} opacity={exhaling ? 0.55 : 0.2} stroke={C.line} strokeWidth={1} style={{ pointerEvents: "none" }} />}
        {/* a generous invisible hit-circle, touch-friendly, matching the
            press-on-wound pattern BleedingControlMinigame already uses */}
        <circle cx={100} cy={55} r={22} fill="transparent" onPointerDown={onPressDown} onPointerUp={onPressUp} onPointerLeave={onPressUp}
          style={onPressDown ? { cursor: "pointer" } : undefined} />
      </svg>
    );
  }
  // defib/aedShock/cardiovert/pacing moved to MonitorScreenMinigame.jsx —
  // a real device screen (rhythm trace, sync marker, pacer capture) instead
  // of this shared generic torso+pads scene.
  if (procId === "headTilt" || procId === "jawThrust") {
    const rot = procId === "headTilt" ? (ext - 65) * 0.35 : 0;
    const jaw = procId === "jawThrust" ? Math.max(0, (ext - 30) * 0.3) : 0;
    // Real hand-placement zones, clickable directly on the head/jaw instead
    // of a dropdown: forehead+bony chin (correct for headTilt), the angle
    // of the jaw (correct for jawThrust), soft tissue under the chin, and
    // the back of the neck — the same three wrong-grip reasons the dropdown
    // used to give, now tied to where a hand would actually go.
    const gripZones = procId === "headTilt"
      ? [["bony", -8, 22, "chin"], ["soft", 6, 30, "soft tissue"], ["neck", 0, -30, "neck"]]
      : [["angle", 30, 8, "jaw angle"], ["chin", 6, 30, "chin"], ["neck", 0, -30, "neck"]];
    return (
      <svg {...box}>
        {procId === "jawThrust" && <rect x={55} y={90} width={90} height={10} rx={4} fill="#16202A" />}
        <g transform={`translate(${procId === "jawThrust" ? 100 + (headPos - 50) * 0.9 : 100},55) rotate(${rot})`}>
          <ellipse cx={0} cy={0} rx={44} ry={36} fill="#D9A98A" opacity={0.85} />
          <path d={`M-20,26 Q0,${40 + jaw} 24,20`} fill="none" stroke="#8A5E45" strokeWidth={2.4} />
          {onGripClick && gripZones.map(([key, zx, zy, label]) => (
            <g key={key} onClick={() => onGripClick(key)} style={{ cursor: "pointer" }}>
              <circle cx={zx} cy={zy} r={9} fill={C.amber} opacity={0.16} stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" />
              <text x={zx} y={zy - 12} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.85} style={{ pointerEvents: "none" }}>{label}</text>
            </g>
          ))}
        </g>
        {drag?.headPos && <Hand id={drag.headPos.id} value={headPos} onChange={drag.headPos.onChange} label="Head" />}
        {drag?.ext && <Hand id={drag.ext.id} value={ext} onChange={drag.ext.onChange} label={procId === "jawThrust" ? "Jaw" : "Chin"} />}
      </svg>
    );
  }
  if (procId === "cCollar" || procId === "cspine") {
    const x = 100 + ((procId === "cspine" ? drift : 50) - 50) * 0.9;
    return (
      <svg {...box}>
        <rect x={70} y={30} width={60} height={50} rx={10} fill="#D9A98A" opacity={0.85} />
        <rect x={40} y={58} width={120} height={30} rx={8} fill="#16202A" opacity={0.7} />
        <line x1={100} y1={30} x2={x} y2={12} stroke="#8A9AA2" strokeWidth={3} />
        {procId === "cCollar" && <rect x={70} y={58} width={60} height={12 + snug * 0.15} rx={6} fill={C.amber} opacity={0.55} />}
        {drag?.snug && <>
          {/* The neck skin darkens as the collar bites; a slack collar stands off it. */}
          <rect x={70} y={46} width={60} height={12} fill="#7A2A4A" opacity={(snug / 100) ** 3 * 0.8} />
          <rect x={70} y={58 + (100 - snug) * 0.06} width={60} height={12} rx={6} fill="none" stroke={C.amber} strokeWidth={1} />
          <line x1={130} y1={64} x2={134 + snug * 0.5} y2={64} stroke={C.amber} strokeWidth={4} />
          <DragHandle id={drag.snug.id} value={snug} onChange={drag.snug.onChange} label="Collar strap">
            <circle cx={136 + snug * 0.5} cy={64} r={12} fill="transparent" />
            <rect x={132 + snug * 0.5} y={59} width={9} height={10} rx={2} fill="#C8D3D9" />
          </DragHandle>
        </>}
      </svg>
    );
  }
  if (procId === "opa" || procId === "npa") {
    return (
      <svg {...box}>
        <ellipse cx={100} cy={55} rx={60} ry={44} fill="#D9A98A" opacity={0.85} />
        <path d="M60,55 Q100,80 140,55 Q100,100 60,55 Z" fill="#7A3A3A" />
        <line x1={70} y1={60} x2={130} y2={40} stroke="#C8D3D9" strokeWidth={5} strokeLinecap="round" opacity={0.85} />
      </svg>
    );
  }
  if (procId === "suction") {
    return (
      <svg {...box}>
        <ellipse cx={100} cy={55} rx={60} ry={44} fill="#D9A98A" opacity={0.85} />
        <path d="M60,55 Q100,80 140,55 Q100,100 60,55 Z" fill="#7A3A3A" />
        <line x1={130} y1={40} x2={80} y2={60} stroke={suctionOn ? C.hr : "#C8D3D9"} strokeWidth={4} />
        {suctionOn && [0, 1].map((i) => <circle key={i} cx={82 - i * 6} cy={62 + i * 3} r={2} fill="#7A1E1E" opacity={0.6} />)}
        <text x={100} y={16} textAnchor="middle" fontSize={9} fill={C.faint}>{suctionT.toFixed(1)}s</text>
      </svg>
    );
  }
  if (procId === "o2nc" || procId === "o2nrb") {
    const nrb = procId === "o2nrb";
    const mist = Math.max(0, Math.min(1, flow / 12));
    return (
      <svg {...box}>
        {/* real valve knob, pressable directly instead of a button below */}
        <rect x={10} y={20} width={24} height={60} rx={5} fill={tankOpen ? "#2A6B4A" : "#3A4A54"} stroke={C.line} strokeWidth={1} />
        <g onClick={onTankClick} style={{ cursor: onTankClick ? "pointer" : "default" }}>
          <circle cx={22} cy={26} r={5} fill="#16202A" />
          <circle cx={22} cy={26} r={11} fill="transparent" />
        </g>
        <ellipse cx={110} cy={55} rx={60} ry={40} fill="#D9A98A" opacity={0.85} />
        {nrb ? (
          <g onClick={onBagClick} style={{ cursor: onBagClick ? "pointer" : "default" }}>
            <ellipse cx={110} cy={62} rx={16} ry={12} fill={bagFilled ? "#BFD8E0" : "#16202A"} opacity={0.8} stroke={C.line} strokeWidth={1} />
            <ellipse cx={110} cy={62} rx={22} ry={18} fill="transparent" />
          </g>
        ) : (
          <path d="M90,62 Q110,52 130,62" fill="none" stroke="#C8D3D9" strokeWidth={2.5} style={{ pointerEvents: "none" }} />
        )}
        {mist > 0.15 && [0, 1].map((i) => <circle key={i} cx={104 + i * 12} cy={38 - i * 4} r={2 + mist * 2} fill="#BFE3F2" opacity={0.5 * mist} style={{ pointerEvents: "none" }} />)}
      </svg>
    );
  }
  if (procId === "fundalMassage") {
    const r = 22 - (firm || 0) * 8;
    const zones = [["umbilicus", 100, 56, "umbilicus"], ["pubis", 100, 84, "pubis"], ["ribs", 100, 28, "ribs"]];
    return (
      <svg {...box}>
        <ellipse cx={100} cy={62} rx={80} ry={34} fill="#D9A98A" opacity={0.8} />
        {onFundusClick && zones.map(([key, zx, zy, label]) => (
          <g key={key} onClick={() => onFundusClick(key)} style={{ cursor: "pointer" }}>
            <circle cx={zx} cy={zy} r={11} fill={C.amber} opacity={0.14} stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" />
            <text x={zx} y={zy - 14} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.85} style={{ pointerEvents: "none" }}>{label}</text>
          </g>
        ))}
        {!onFundusClick && <>
          <circle cx={100} cy={56} r={r} fill={(firm || 0) >= 0.8 ? "#7A3B3B" : "#B85C5C"} opacity={0.85} stroke="#5C2A38" strokeWidth={1.4}
            onPointerDown={onPressDown} onPointerUp={onPressUp} onPointerLeave={onPressUp} style={onPressDown ? { cursor: "pointer" } : undefined} />
          {massaging && [0, 1, 2].map((i) => (
            <circle key={i} cx={100} cy={56} r={r + 6 + i * 5} fill="none" stroke={C.amber} strokeWidth={1} opacity={Math.max(0, 0.4 - i * 0.12)} style={{ pointerEvents: "none" }} />
          ))}
        </>}
      </svg>
    );
  }
  if (procId === "recovery") {
    const onSide = rollSide === "side";
    const rot = onSide ? -70 : 0;
    // Push zones: clicking the shoulder rolls them toward you (side, the
    // real technique), the hip rolls face-down, doing nothing leaves them
    // supine — matching the three real outcomes the old dropdown described.
    if (drag?.ext) return (
      <svg {...box}>
        <ellipse cx={128} cy={55} rx={52} ry={24} fill="#D9A98A" opacity={0.85} />
        <rect x={36} y={74} width={70} height={10} rx={5} fill="#D9A98A" opacity={0.6} />
        <g transform={`rotate(${(ext - 55) * 0.6} 80 55)`}>
          <circle cx={60} cy={55} r={18} fill="#D9A98A" opacity={0.95} />
          <path d="M43,49 l-7,5 l7,3" fill="#D9A98A" />
          <line x1={45} y1={63} x2={54} y2={62} stroke="#8A5E45" strokeWidth={2} />
        </g>
        <Hand id={drag.ext.id} value={ext} onChange={drag.ext.onChange} label="Head" />
      </svg>
    );
    return (
      <svg {...box}>
        <g transform={`translate(100,55) rotate(${rot})`}>
          <ellipse cx={0} cy={0} rx={54} ry={26} fill="#D9A98A" opacity={0.85} />
          <circle cx={-46} cy={0} r={16} fill="#D9A98A" opacity={0.85} />
          {onSide && kneeSet && <ellipse cx={30} cy={20} rx={22} ry={9} fill="#D9A98A" opacity={0.7} transform="rotate(35 30 20)" />}
          {onSide && armSet && <rect x={-70} y={-6} width={30} height={10} rx={5} fill="#D9A98A" opacity={0.7} />}
        </g>
        {onRollClick && !onSide && <>
          <g onClick={() => onRollClick("side")} style={{ cursor: "pointer" }}>
            <circle cx={100} cy={30} r={9} fill={C.amber} opacity={0.14} stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" />
            <text x={100} y={16} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.85}>push shoulder, roll to side</text>
          </g>
          <g onClick={() => onRollClick("stomach")} style={{ cursor: "pointer" }}>
            <circle cx={130} cy={70} r={9} fill={C.amber} opacity={0.14} stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" />
            <text x={130} y={86} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.85}>push hip, roll prone</text>
          </g>
        </>}
      </svg>
    );
  }
  if (procId === "abdThrust") {
    const inPos = stance === "behind";
    const grip = handPos === "navel";
    return (
      <svg {...box}>
        <ellipse cx={100} cy={60} rx={30} ry={40} fill="#D9A98A" opacity={0.85} />
        {inPos && <ellipse cx={100} cy={30} rx={26} ry={20} fill="#C89578" opacity={0.65} />}
        {inPos && grip && <circle cx={100} cy={52 - Math.min(10, thrusts * 2)} r={8} fill="#E8C9A8" stroke="#8A5E45" strokeWidth={1} style={{ pointerEvents: "none" }} />}
        {!inPos && onStanceClick && <>
          <g onClick={() => onStanceClick("behind")} style={{ cursor: "pointer" }}>
            <circle cx={100} cy={60} r={44} fill="none" stroke={C.amber} strokeWidth={1} strokeDasharray="2,3" opacity={0.35} />
            <text x={100} y={4} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.85}>stand behind</text>
          </g>
          <g onClick={() => onStanceClick("front")} style={{ cursor: "pointer" }}>
            <circle cx={100} cy={30} r={13} fill={C.amber} opacity={0.1} />
          </g>
        </>}
        {inPos && !grip && onHandPosClick && (
          <g onClick={() => onHandPosClick("navel")} style={{ cursor: "pointer" }}>
            <circle cx={100} cy={52} r={9} fill={C.amber} opacity={0.16} stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" />
            <text x={100} y={38} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.85}>above navel</text>
          </g>
        )}
        {Array.from({ length: 5 }, (_, i) => (
          <circle key={i} cx={70 + i * 15} cy={95} r={4} fill={i < thrusts ? C.hr : "#1B242B"} style={{ pointerEvents: "none" }} />
        ))}
      </svg>
    );
  }
  if (procId === "traction") {
    const kink = aligned ? 0 : 22;
    const stretch = hitch ? tractionForce * 0.4 : 0;
    return (
      <svg {...box}>
        <rect x={10} y={44} width={60} height={16} rx={6} fill="#D9A98A" opacity={0.85} />
        <rect x={70} y={44} width={70 + stretch} height={16} rx={6} fill="#D9A98A" opacity={0.85} transform={`rotate(${kink} 70 52)`} />
        {hitch && <rect x={70 + stretch + 66} y={40} width={14} height={24} rx={3} fill="#8A9AA2" opacity={0.7} />}
        {hitch && <line x1={70 + stretch + 66} y1={52} x2={196} y2={52} stroke={C.hr} strokeWidth={2} strokeDasharray="3,2" />}
        {drag?.pull && <>
          {/* The foot blanches as the pull gets hard. */}
          <ellipse cx={143 + stretch} cy={70} rx={9} ry={6} fill="#D9A98A" />
          <ellipse cx={143 + stretch} cy={70} rx={9} ry={6} fill="#EEF1F4" opacity={(tractionForce / 100) ** 3} />
          <Hand id={drag.pull.id} value={tractionForce} onChange={drag.pull.onChange} label="Ankle" />
        </>}
      </svg>
    );
  }
  if (procId === "icdMagnet") {
    return (
      <svg {...box}>
        <ellipse cx={100} cy={55} rx={78} ry={40} fill="#D9A98A" opacity={0.8} />
        {onIcdSiteClick ? <>
          <g onClick={() => onIcdSiteClick("found")} style={{ cursor: "pointer" }}>
            <circle cx={82} cy={36} r={9} fill="#8A9AA2" opacity={0.6} stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" />
            <text x={82} y={22} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.85}>upper chest</text>
          </g>
          <g onClick={() => onIcdSiteClick("notFound")} style={{ cursor: "pointer" }}>
            <circle cx={100} cy={86} r={10} fill="transparent" stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" opacity={0.35} />
            <text x={100} y={98} textAnchor="middle" fontSize={5.5} fill={C.amber} opacity={0.7}>abdomen</text>
          </g>
        </> : <>
          <g onPointerDown={onPressDown} onPointerUp={onPressUp} onPointerLeave={onPressUp} style={onPressDown ? { cursor: "pointer" } : undefined}>
            <circle cx={82} cy={36} r={7} fill="#8A9AA2" opacity={0.6} />
            <circle cx={82} cy={36} r={16} fill="transparent" />
          </g>
          {held && <circle cx={82} cy={36} r={10} fill="none" stroke={C.hr} strokeWidth={2} opacity={0.85} style={{ pointerEvents: "none" }} />}
        </>}
      </svg>
    );
  }
  if (procId === "lucas") {
    const x = 60 + (rib / 100) * 80;
    return (
      <svg {...box}>
        <ellipse cx={100} cy={62} rx={78} ry={34} fill="#D9A98A" opacity={0.8} />
        <rect x={x - 14} y={28} width={28} height={30} rx={4} fill="#3A4A54" opacity={0.35 + Math.min(1, dpHeld / 5) * 0.5} stroke={C.line} strokeWidth={1.2} />
        <rect x={x - 5} y={50} width={10} height={14} rx={2} fill={pressing ? C.hr : "#8A9AA2"} />
        {drag?.rib && (
          <DragHandle id={drag.rib.id} value={rib} onChange={drag.rib.onChange} label="Piston pad">
            <rect x={x - 16} y={26} width={32} height={42} fill="transparent" />
          </DragHandle>
        )}
      </svg>
    );
  }
  if (procId === "pelvicBinder") {
    const s = Math.max(0.15, snug / 100);
    const zones = [["crest", 100, 24, "iliac crests"], ["troch", 100, 50, "trochanters"], ["thigh", 100, 78, "mid-thighs"]];
    return (
      <svg {...box}>
        <rect x={45} y={35} width={110} height={40} rx={20} fill="#D9A98A" opacity={0.85} />
        {onPelvicSiteClick ? zones.map(([key, zx, zy, label]) => (
          <g key={key} onClick={() => onPelvicSiteClick(key)} style={{ cursor: "pointer" }}>
            <rect x={zx - 55} y={zy - 8} width={110} height={16} rx={8} fill={C.amber} opacity={0.12} stroke={C.amber} strokeWidth={1} strokeDasharray="2,2" />
            <text x={zx + 60} y={zy + 3} fontSize={5.5} fill={C.amber} opacity={0.85} style={{ pointerEvents: "none" }}>{label}</text>
          </g>
        )) : <rect x={45} y={45 - s * 4} width={110} height={10 + s * 12} rx={6} fill={C.amber} opacity={0.55} style={{ pointerEvents: "none" }} />}
        {drag?.snug && <>
          {/* Skin pales under the edges as the binder is cinched. */}
          <rect x={45} y={45 - s * 4 - 3} width={110} height={10 + s * 12 + 6} rx={8} fill="none" stroke="#EEF1F4" strokeWidth={3} opacity={(snug / 100) ** 3} />
          <line x1={150} y1={55} x2={159 + snug * 0.3} y2={55} stroke={C.amber} strokeWidth={5} />
          <DragHandle id={drag.snug.id} value={snug} onChange={drag.snug.onChange} label="Binder strap">
            <circle cx={162 + snug * 0.3} cy={55} r={12} fill="transparent" />
            <rect x={157 + snug * 0.3} y={49} width={10} height={12} rx={2} fill="#C8D3D9" />
          </DragHandle>
        </>}
      </svg>
    );
  }
  if (procId === "artLine" || procId === "reboa" || procId === "paCath") {
    const x = 60 + (rib / 100) * 100, y = 55;
    return (
      <svg {...box}>
        <ellipse cx={100} cy={55} rx={80} ry={22} fill="#D9A98A" opacity={0.8} />
        <line x1={x - 20} y1={y - 18} x2={x} y2={y} stroke="#C8D3D9" strokeWidth={2.5} />
        <circle cx={x} cy={y} r={2.6} fill={depth > 0.5 ? "#7CD68A" : "#8A9AA2"} />
        <line x1={30} y1={55} x2={170} y2={55} stroke="#7A1E1E" strokeWidth={4} opacity={0.4 + depth * 0.4} />
      </svg>
    );
  }
  if (procId === "cpap" || procId === "vent") {
    const fillPct = procId === "cpap" ? Math.min(1, flow / 12) : depth;
    // A real pressure/volume waveform strip on the vent/CPAP screen itself,
    // not just a slider below text — cycles with the set target so a
    // dangerously small or large breath is visible, not just numeric.
    const amp = 6 + fillPct * 18;
    const cyc = 40;
    const pts = [];
    for (let x = 12; x <= 188; x += 2) {
      const t = ((x + (ventTrace || 0) * cyc) % cyc) / cyc;
      pts.push([x, 90 - amp * Math.max(0, Math.sin(t * Math.PI * 2))]);
    }
    return (
      <svg {...box}>
        <ellipse cx={110} cy={40} rx={60} ry={26} fill="#D9A98A" opacity={0.85} />
        <ellipse cx={100} cy={42} rx={24} ry={14} fill={wiped ? "#BFD8E0" : "#16202A"} opacity={0.4 + fillPct * 0.5} stroke={C.line} strokeWidth={1} />
        <rect x={10} y={68} width={180} height={26} rx={4} fill="#04140A" stroke="#1B3A24" strokeWidth={1} />
        <text x={14} y={76} fontSize={5.5} fill="#3FA65A" style={{ fontFamily: "var(--font-mono)" }}>{procId === "cpap" ? "PRESSURE" : "VOLUME"}</text>
        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#3FA65A" strokeWidth="1.2" />
      </svg>
    );
  }
  if (procId === "mouthMask" || procId === "mouthMouth") {
    const chest = Math.max(0.15, ext / 100);
    return (
      <svg {...box}>
        <ellipse cx={100} cy={55} rx={60} ry={44} fill="#D9A98A" opacity={0.85} />
        <ellipse cx={100} cy={55} rx={12} ry={8} fill={wiped ? "#8A1F2A" : "#5C1219"} opacity={0.85} />
        <ellipse cx={100} cy={20} rx={40 + chest * 20} ry={5} fill={C.amber} opacity={0.35 + chest * 0.35} />
      </svg>
    );
  }
  if (procId === "ultrasound") {
    const SPOT = [[100, 32], [130, 54], [70, 54], [100, 82]];
    const [px, py] = SPOT[usIdx] || SPOT[0];
    // A real grayscale B-mode fan below the probe, not just faint fanning
    // lines on the torso: it only resolves (speckle settles, a genuine
    // fluid stripe becomes visible) near the real aim of usFine=50, the
    // actual sonographic look of a clarified window versus rib-shadow noise.
    const clarity = Math.max(0, 1 - Math.abs(usFine - 50) / 50);
    return (
      <svg {...box}>
        <ellipse cx={100} cy={40} rx={78} ry={24} fill="#D9A98A" opacity={0.8} />
        <rect x={px - 10} y={py - 26} width={20} height={12} rx={2} fill="#16202A" stroke={C.hr} strokeWidth={1.4} />
        <rect x={10} y={54} width={180} height={40} rx={4} fill="#0A0A0A" stroke="#333" strokeWidth={1} />
        <path d={`M100,58 L${100 - 60 * (0.3 + clarity * 0.7)},92 L${100 + 60 * (0.3 + clarity * 0.7)},92 Z`}
          fill="#2A2A2A" opacity={0.5 + clarity * 0.3} />
        {clarity > 0.6 && <path d={`M${100 - 26},80 Q100,86 ${100 + 26},80 L${100 + 22},84 Q100,90 ${100 - 22},84 Z`} fill="#000" opacity={0.9} />}
        {/* Deterministic speckle jitter (a fixed per-index offset, not
            Math.random() — an impure call during render would make the
            speckle field resample every re-render instead of looking like
            a real, stable B-mode texture) — still reads as organic noise. */}
        {Array.from({ length: 24 }, (_, i) => {
          const jx = ((i * 37) % 11) - 5, jy = ((i * 53) % 9) - 4, jo = ((i * 29) % 10) / 10;
          return (<circle key={i} cx={20 + (i % 8) * 20 + jx} cy={62 + Math.floor(i / 8) * 10 + jy}
            r={1} fill="#555" opacity={0.3 + jo * 0.3 * (1 - clarity * 0.5)} />);
        })}
      </svg>
    );
  }
  return null;
}

export default function ProcMinigame({ open, kind, procId, procName, pat, assist, suspectSpine, interrupted, onResolve }) {
  const [step, setStep] = useState(0);
  const [flash, setFlash] = useState(null);
  const tol = assistToleranceMult(assist);
  const awake = !pat?.consciousness || pat.consciousness === "awake";
  const [gag, setGag] = useState(""); // what the tongue touch showed
  const skullRisk = (pat?.brainInjury ?? 0) > 0.5;
  // shared single-choice / slider state
  const [grip, setGrip] = useState("");
  const [ext, setExt] = useState(15);
  // needle decompression
  const [site, setSite] = useState("");
  const [rib, setRib] = useState(20);
  const [depth, setDepth] = useState(0);
  // chest seal
  const [wiped, setWiped] = useState(false);
  const [phase, setPhase] = useState(0);
  // airway / spine / oxygen
  const [headPos, setHeadPos] = useState(() => (Math.random() < 0.5 ? 15 : 85));
  const [neckIdx] = useState(() => Math.floor(Math.random() * 3));
  const [collarSize, setCollarSize] = useState("");
  const [snug, setSnug] = useState(20);
  const [held, setHeld] = useState(false);
  const [drift, setDrift] = useState(50);
  const [heldMs, setHeldMs] = useState(0);
  const driftRef = useRef(50);
  const bandRef = useRef(0);
  const pressStartRef = useRef(0);
  const [needIdx] = useState(() => Math.floor(Math.random() * 3));
  const [adjSize, setAdjSize] = useState("");
  const [lube, setLube] = useState(false);
  const [tankOpen, setTankOpen] = useState(false);
  const [bagFilled, setBagFilled] = useState(false);
  const [flow, setFlow] = useState(0);
  const [suctionOn, setSuctionOn] = useState(false);
  const [suctionT, setSuctionT] = useState(0);
  // shared with LUCAS's strap-tightening step (see its own useEffect comment)
  const [pressing, setPressing] = useState(false);
  const [dpHeld, setDpHeld] = useState(0);
  // fundal massage
  const [massaging, setMassaging] = useState(false);
  const [firm, setFirm] = useState(0);
  // recovery position
  const [rollSide, setRollSide] = useState("");
  const [armSet, setArmSet] = useState(false);
  const [kneeSet, setKneeSet] = useState(false);
  // abdominal thrusts (Heimlich)
  const [stance, setStance] = useState("");
  const [handPos, setHandPos] = useState("");
  const [thrusts, setThrusts] = useState(0);
  // traction splint
  const [aligned, setAligned] = useState(false);
  const [hitch, setHitch] = useState(false);
  const [tractionForce, setTractionForce] = useState(0);
  // eFAST ultrasound
  const US_WINDOWS = ["Subxiphoid (pericardial)", "Right upper quadrant (Morison's pouch)", "Left upper quadrant (splenorenal)", "Suprapubic (pelvis)"];
  const [usIdx, setUsIdx] = useState(0);
  const [usFine, setUsFine] = useState(20);
  const [usFindings, setUsFindings] = useState([]);
  // ICD/pacemaker magnet and chest tube
  const [ctSwept, setCtSwept] = useState(false);
  const [chestTip, setChestTip] = useState(null);
  // cpap/vent waveform phase
  const [ventPhase, setVentPhase] = useState(0);

  useEffect(() => {
    if (procId !== "chestSeal") return undefined;
    const id = setInterval(() => setPhase((p) => (p + 0.04) % 1), 100);
    return () => clearInterval(id);
  }, [procId]);
  useEffect(() => {
    if (procId !== "cpap" && procId !== "vent") return undefined;
    const id = setInterval(() => setVentPhase((p) => p + 1), 100);
    return () => clearInterval(id);
  }, [procId]);
  // Manual C-spine: the head drifts and you nudge it back; scored over 12 s.
  useEffect(() => {
    if (!(held && procId === "cspine")) return undefined;
    const id = setInterval(() => {
      driftRef.current = Math.max(0, Math.min(100, driftRef.current + (Math.random() - 0.5) * 9));
      if (Math.abs(driftRef.current - 50) <= 18) bandRef.current += 1;
      setDrift(driftRef.current);
      setHeldMs((m) => m + 100);
    }, 100);
    return () => clearInterval(id);
  }, [held, procId]);
  const nudge = (dx) => { driftRef.current = Math.max(0, Math.min(100, driftRef.current + dx)); setDrift(driftRef.current); };
  // Suction: hold to suction, the bar is how long you've been on.
  useEffect(() => {
    if (!(suctionOn && procId === "suction")) return undefined;
    const id = setInterval(() => setSuctionT((t) => t + 0.1), 100);
    return () => clearInterval(id);
  }, [suctionOn, procId]);
  // LUCAS strap tightening: cumulative seconds under sustained hold. Reuses
  // the same pressing/dpHeld state bleeding control used to use here before
  // it moved to its own BleedingControlMinigame — this was a real, previously
  // silent bug found while removing that dead code: this effect used to key
  // on procId==="directPressure", which lucas's own procId never matches, so
  // dpHeld could never advance and the strap-tightening step was unwinnable.
  useEffect(() => {
    if (!(pressing && procId === "lucas")) return undefined;
    const id = setInterval(() => setDpHeld((t) => t + 0.1), 100);
    return () => clearInterval(id);
  }, [pressing, procId]);
  // Fundal massage: firmness rises while actively massaged, relaxes (atony)
  // when you stop — a real uterus doesn't stay firm on its own until the
  // uterotonic response is established, so letting go too early costs ground.
  useEffect(() => {
    if (procId !== "fundalMassage") return undefined;
    const id = setInterval(() => setFirm((f) => Math.max(0, Math.min(1, f + (massaging ? 0.035 : -0.012)))), 100);
    return () => clearInterval(id);
  }, [massaging, procId]);

  if (!open || kind !== "proc") return null;
  const fail = (why) => setFlash({ ok: false, why });
  const win = (why) => setFlash({ ok: true, why });

  // Direct-manipulation click/press handlers, shared between the drawn
  // scene (ProcScene, above the step text) and body()'s own step logic —
  // clicking/pressing the ACTUAL image resolves the step, replacing what
  // used to be a same-named dropdown choice or a separate confirm button.
  // Needle decompression and chest tube: ChestWallScene only calls this when
  // the instrument's tip was released on green (src/chestWall.js), and it goes
  // straight to the depth step (needle) or the finger sweep (tube).
  const onChestPlace = (tip) => { setChestTip(tip); setStep(2); };
  const onHeadTiltGrip = (key) => (key === "bony" ? setStep(1)
    : fail(key === "soft" ? "Pressing the soft tissue under the jaw pushes the tongue back and closes the airway." : "Lifting the neck flexes it and worsens the obstruction."));
  const onJawThrustGrip = (key) => (key === "angle" ? setStep(1) : fail("That isn't a jaw thrust. The tongue still falls back."));
  const onSealPressUp = () => (!wiped ? fail("The skin was wet and the seal slides off.")
    : phase <= 0.5 ? fail("You sealed it on the inhale and trapped air.") : win("Sealed on the exhale, and the vent is working."));
  const onTankClick = () => setTankOpen(true);
  const onBagClick = () => setBagFilled(true);
  const onFundusClick = (key) => (key === "umbilicus" ? setStep(1)
    : fail(key === "pubis" ? "You feel the bladder under your hand, not the fundus." : "Nothing firm under your hand there."));
  const onFundusPressUp = () => (firm < 0.8 ? fail("Still soft and boggy. Blood keeps coming.") : win("The fundus is firm now. Bleeding is slowing."));
  const onRollClick = (key) => { setRollSide(key); if (key === "side") setStep(1);
    else fail("Face down makes it impossible to watch their breathing or clear the airway if they vomit."); };
  const onStanceClick = (key) => { setStance(key); if (key === "behind") setStep(1);
    else fail("Pushing on the chest from the front doesn't generate the subdiaphragmatic thrust that expels the obstruction."); };
  const onHandPosClick = (key) => { setHandPos(key); if (key === "navel") setStep(2);
    else fail("That's not the right landmark for an abdominal thrust."); };
  const onPelvicSiteClick = (key) => (key === "troch" ? setStep(1)
    : fail(key === "crest" ? "It rides up on the iliac crests. The pelvis still shifts under your hands." : "It sits across the thighs. The pelvis still shifts under your hands."));
  const onIcdSiteClick = (key) => (key === "found" ? setStep(1) : fail("Nothing under the magnet. The monitor shows no change."));
  const onIcdPressDown = () => { pressStartRef.current = Date.now(); setHeld(true); };
  const onIcdPressUp = () => { setHeld(false);
    if (Date.now() - pressStartRef.current < 900) fail("You let go too soon. The magnet slid off.");
    else win("Magnet seated over the device. Shock therapy is suspended for as long as it stays in place.");
  };

  const body = () => {
    switch (procId) {
      case "needleD": {
        if (step < 2) return (<><Line>The chest is bare. The needle is on the tray.</Line><HintToggle k="needleLandmark" /></>);
        return (<><HintToggle k="needleDepth" />
          <Slide kind="needle" value={depth} onChange={setDepth} label="Needle, drag to advance" />
          <button style={GO} onClick={() => (depth < 0.4 ? fail("No hiss. Nothing comes back through the catheter.")
            : depth > 0.85 ? fail("The needle sank in to the hub before you stopped.") : win("Pop, then a rush of air. The catheter is in and the needle is out."))}>Withdraw the needle, leave the catheter</button></>);
      }
      case "chestSeal": {
        if (step === 0) return (<><Line>The skin around the wound is wet with blood.</Line><HintToggle k="chestSealWipe" />
          <button style={wiped ? NEUTRAL : GO} onClick={() => setWiped(true)}>{wiped ? "Wound wiped dry" : "Wipe the skin"}</button><Gap />
          <button style={GO} onClick={() => setStep(1)}>Continue</button></>);
        const exhaling = phase > 0.5;
        return (<><Line>Press and hold the seal on the wound.</Line><HintToggle k="chestSealPlace" />
          <div style={{ textAlign: "center", fontSize: 13, color: exhaling ? C.hr : C.amber, marginBottom: 8 }}>{exhaling ? "Breathing out" : "Breathing in"}</div>
          <Bar v={phase} /></>);
      }
      case "headTilt": {
        if (step === 0) return (<>{suspectSpine && <div style={{ fontSize: 12, color: C.amber, marginBottom: 8 }}>Suspected spinal injury on this patient. A jaw thrust is the safer opener.</div>}
          <Line>Click your hand position above.</Line><HintToggle k="headTilt" /></>);
        return (<><Line>One hand is on the forehead, the other under the chin.</Line><HintToggle k="headTilt" />
          <button style={GO} onClick={() => (judge("headTilt", ext, tol) === "low" ? fail("Snoring sounds continue. The tongue still blocks the airway.")
            : judge("headTilt", ext, tol) === "high" ? fail("The neck is bent far back and air movement is still poor.") : win(suspectSpine ? "Airway open, chin lifted. The neck moved as you tilted the head." : "Airway open, chin lifted."))}>Hold the position</button></>);
      }
      case "jawThrust": {
        if (step === 0) return (<><Line>Click your hand position above.</Line><HintToggle k="jawThrust" /></>);
        return (<><Line>Your hands are at the sides of the head.</Line><HintToggle k="jawThrust" />
          <Line>Your fingers are behind the angle of the jaw.</Line><HintToggle k="jawThrust" />
          <button style={GO} onClick={() => (judge("jawHead", headPos, tol) !== "ok" ? fail("The head drifted out of line.")
            : judge("jawThrust", ext, tol) !== "ok" ? fail(judge("jawThrust", ext, tol) === "low" ? "Not enough forward lift. The tongue still falls back." : "Too much force. The patient grimaces at the angle of the jaw.") : win("The jaw is forward with the head in line. Airway open."))}>Hold the thrust</button></>);
      }
      case "cCollar": {
        const sizes = ["short", "regular", "tall"], fingers = [2, 3, 4];
        if (step === 0) return (<><Line>The collar is ready to go on.</Line><HintToggle k="collar" />
          <button style={held ? NEUTRAL : GO} onClick={() => setHeld(true)}>{held ? "Head held in line" : "Have the head held in line"}</button><Gap />
          <button style={GO} onClick={() => (held ? setStep(1) : fail("You went for the collar without stabilizing the head. The neck moved."))}>Continue</button></>);
        if (step === 1) return (<><Line>{fingers[neckIdx]} fingers fit between the chin and the top of the shoulder.</Line><HintToggle k="collar" />
          <Choice value={collarSize} onChange={setCollarSize} placeholder="Choose a size..." options={sizes.map((z) => [z, z])} /><Gap />
          <button style={GO} disabled={!collarSize} onClick={() => (collarSize === sizes[neckIdx] ? setStep(2)
            : fail(sizes.indexOf(collarSize) > neckIdx ? "Too big. It lets the chin drop and hyperextends the neck." : "Too small. It pushes the head into extension and can compress the airway."))}>Slide it into place</button></>);
        return (<><Line>The collar strap is loose in your hand.</Line><HintToggle k="collar" />
          <button style={GO} onClick={() => (judge("collarSnug", snug, tol) === "low" ? fail("Too loose, so the neck still moves inside it.")
            : judge("collarSnug", snug, tol) === "high" ? fail("Too tight. It compresses the neck veins and the airway.") : win("Collar sized, seated and snug. The head is still held until the board."))}>Secure it</button></>);
      }
      case "cspine": {
        const secs = Math.floor(heldMs / 1000);
        return (<><Line>Manual in-line hold. The head drifts.</Line><HintToggle k="cspine" />
          <div style={{ position: "relative", height: 24, background: "#10151A", border: `1px solid ${C.line}`, borderRadius: 6, marginBottom: 8 }}>
            <div style={{ position: "absolute", left: `${drift}%`, top: 3, width: 14, height: 18, marginLeft: -7, borderRadius: 6, background: C.amber }} />
          </div>
          {!held ? <button style={GO} onClick={() => setHeld(true)}>Take the head</button> : (<>
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              <button style={NEUTRAL} onClick={() => nudge(-8)}>Nudge left</button>
              <button style={NEUTRAL} onClick={() => nudge(8)}>Nudge right</button></div>
            <div style={{ fontSize: 12, color: C.faint, marginBottom: 8 }}>{secs} of 12 seconds</div>
            <button style={GO} disabled={heldMs < 12000} onClick={() => (bandRef.current / Math.max(1, heldMs / 100) >= 0.75 ? win("You held neutral alignment steadily.")
              : fail("The head wandered out of line too often. That is unsafe movement of the spine."))}>Finish the hold</button></>)}</>);
      }
      case "opa":
      case "npa": {
        const sizes = ["small", "medium", "large"], isOpa = procId === "opa";
        if (step === 0) return (<><Line>{adjSize ? airwayFit(sizes.indexOf(adjSize), needIdx) : "Pick an airway to hold against the face."}</Line><HintToggle k="airwaySize" />
          <Choice value={adjSize} onChange={setAdjSize} placeholder="Choose a size..." options={sizes.map((z) => [z, z])} /><Gap />
          <button style={GO} disabled={!adjSize} onClick={() => (adjSize === sizes[needIdx] ? setStep(1)
            : fail(sizes.indexOf(adjSize) > needIdx ? "It pushes the epiglottis down and the airway sounds worse." : "It doesn't hold the tongue off the pharynx."))}>Use this size</button></>);
        if (isOpa) return (<><Line>{gag || "The airway is ready."}</Line><HintToggle k="opa" />
          <button style={NEUTRAL} onClick={() => setGag(gagResponse(pat).text)}>Touch the back of the tongue</button><Gap />
          <button style={GO} onClick={() => (gagResponse(pat).gags ? fail("The patient gags and retches, and pushes your hand away.") : win("Inserted, flange at the lips. The tongue is held forward."))}>Insert the airway</button></>);
        if (step === 1) return (<><Line>The airway is dry.</Line><HintToggle k="npa" />
          <button style={lube ? NEUTRAL : GO} onClick={() => setLube(true)}>{lube ? "Lubricated" : "Lubricate the airway"}</button><Gap />
          <button style={GO} onClick={() => (lube ? setStep(2) : fail("Dry insertion tears the nasal mucosa and causes a nosebleed."))}>Continue</button></>);
        return (<><Line>The airway is at the nostril.</Line><HintToggle k="npa" />
          {skullRisk && <div style={{ fontSize: 12, color: C.amber, marginBottom: 8 }}>Significant head injury. A basilar skull fracture makes a nasal airway risky here.</div>}
          <Choice value={grip} onChange={setGrip} placeholder="Choose a direction..." options={[["floor", "Straight back"], ["up", "Angled upward"]]} /><Gap />
          <button style={GO} disabled={!grip} onClick={() => (grip === "floor" ? win(skullRisk ? "Seated, but with this head injury you took a real risk with a nasal airway." : "Seated with the flange at the nostril.") : fail("Angling upward can tear the turbinates and cause bleeding."))}>Insert</button></>);
      }
      case "suction": {
        if (step === 0) return (<><Line>The catheter is ready, suction off.</Line><HintToggle k="suction" />
          <button style={GO} onClick={() => setStep(1)}>Insert the tip with suction off</button></>);
        return (<><Line>The catheter is in the mouth.</Line><HintToggle k="suction" />
          <Bar v={Math.min(1, suctionT / 5)} />
          <button style={GO} onPointerDown={() => setSuctionOn(true)} onPointerUp={() => setSuctionOn(false)} onPointerLeave={() => setSuctionOn(false)}>Hold to suction</button><Gap />
          <button style={NEUTRAL} onClick={() => (suctionT < 1.2 ? fail("Barely any suction. The airway isn't cleared.")
            : suctionT > 4 ? fail("The pass ran long. The patient went without oxygen the whole time.") : win("Cleared in a short pass."))}>Finish the pass</button></>);
      }
      case "o2nc":
      case "o2nrb": {
        const nrb = procId === "o2nrb", lo = nrb ? 10 : 2, hi = nrb ? 15 : 6;
        if (step === 0) return (<><Line>The cylinder is closed.</Line><HintToggle k="oxygen" />
          {tankOpen && <button style={GO} onClick={() => setStep(nrb ? 1 : 2)}>Continue</button>}</>);
        if (step === 1) return (<><Line>The reservoir bag is flat.</Line><HintToggle k="oxygen" />
          {bagFilled && <button style={GO} onClick={() => setStep(2)}>Continue</button>}</>);
        return (<><Line>Flow: {flow} L/min.</Line><HintToggle k="oxygen" />
          <Dial id="o2Flow" value={flow} onChange={setFlow} />
          <button style={GO} onClick={() => (!tankOpen ? fail("The cylinder valve is closed. No oxygen is flowing.")
            : nrb && !bagFilled ? fail("The reservoir bag is empty, so the patient collapses it and gets far less oxygen.")
            : flow < lo ? fail(nrb ? "The reservoir bag collapses with each breath." : "Barely any gas is reaching the patient.")
            : flow > hi ? fail(nrb ? "That's past the regulator's range." : "The cannula hisses and the patient says the nose is burning dry.") : win("Oxygen is flowing and the patient is breathing it."))}>Put it on the patient</button></>);
      }
      case "fundalMassage": {
        if (step === 0) return (<><Line>Find the fundus on the abdomen above.</Line><HintToggle k="fundus" /></>);
        return (<><Line>Massage the fundus.</Line><HintToggle k="fundus" />
          <Bar v={firm} /></>);
      }
      case "recovery": {
        if (step === 0) return (<><Line>Click above to roll them.</Line><HintToggle k="recovery" /></>);
        if (step === 1) return (<><Line>They are on their side and could roll back.</Line><HintToggle k="recovery" />
          <button style={armSet ? NEUTRAL : GO} onClick={() => setArmSet(true)}>{armSet ? "Lower arm extended" : "Extend the lower arm in front"}</button><Gap />
          <button style={kneeSet ? NEUTRAL : GO} onClick={() => setKneeSet(true)}>{kneeSet ? "Upper knee bent" : "Bend the upper knee forward"}</button><Gap />
          <button style={GO} onClick={() => (armSet && kneeSet ? setStep(2) : fail("Without both points of support, they roll right back onto their back (or face) the moment you let go."))}>Continue</button></>);
        return (<><Line>The head rests on the lower arm.</Line><HintToggle k="recovery" />
          <button style={GO} onClick={() => (judge("recoveryHead", ext, tol) === "low" ? fail("Barely tilted. Fluid still pools at the back of the throat instead of draining.")
            : judge("recoveryHead", ext, tol) === "high" ? fail("Tilted so far the head hangs off the arm.") : win("On their side, braced, head tilted to drain. Airway protected."))}>Finish positioning</button></>);
      }
      case "abdThrust": {
        if (step === 0) return (<><Line>Click above to get into position.</Line><HintToggle k="heimlich" /></>);
        if (step === 1) return (<><Line>Make a fist and click where it goes above.</Line><HintToggle k="heimlich" /></>);
        return (<><Line>Thrusts: {thrusts}.</Line><HintToggle k="heimlich" />
          <button style={GO} disabled={thrusts >= 5} onClick={() => setThrusts((t) => Math.min(5, t + 1))}>Give a thrust</button><Gap />
          <button style={NEUTRAL} onClick={() => (thrusts < 5 ? fail("The object is still lodged. They are still choking.") : win("Five thrusts delivered."))}>Check the airway</button></>);
      }
      case "traction": {
        if (step === 0) return (<><Line>The limb is out of line.</Line><HintToggle k="traction" />
          <button style={aligned ? NEUTRAL : GO} onClick={() => setAligned(true)}>{aligned ? "Limb aligned" : "Apply manual in-line traction"}</button><Gap />
          <button style={GO} disabled={!aligned} onClick={() => setStep(1)}>Continue</button></>);
        if (step === 1) return (<><Line>Seat the hitch and the device.</Line><HintToggle k="traction" />
          <button style={hitch ? NEUTRAL : GO} onClick={() => setHitch(true)}>{hitch ? "Ankle hitch on, device seated" : "Apply the ankle hitch"}</button><Gap />
          <button style={GO} disabled={!hitch} onClick={() => setStep(2)}>Continue</button></>);
        return (<><Line>Your hands are on the ankle hitch.</Line><HintToggle k="traction" />
          <button style={GO} onClick={() => (judge("traction", tractionForce, tol) === "low" ? fail("Not enough traction. The spasm keeps pulling the fragments and it still hurts.")
            : judge("traction", tractionForce, tol) === "high" ? fail("Over-distracted. That can separate the fracture site rather than align it.") : win("Aligned, hitched and traction set. Pain eases and the limb is stable."))}>Lock the ratchet</button></>);
      }
      // cardiovert/pacing moved to MonitorScreenMinigame.jsx — a real
      // device screen with a genuine sync-marker overlay and pacer-capture
      // waveform instead of the generic slider-below-text steps this used
      // to be.
      case "icdMagnet": {
        if (step === 0) return (<><Line>Find the device and click it above.</Line><HintToggle k="magnet" /></>);
        return (<><Line>Hold the magnet on the device.</Line><HintToggle k="magnet" />
          <Bar v={held ? 1 : 0} /></>);
      }
      case "chestTube": {
        if (step < 2) return (<><Line>The chest is bare. The scalpel is on the tray.</Line><HintToggle k="chestTube" /></>);
        if (step === 2) return (<><Line>The tract is open.</Line><HintToggle k="chestTube" />
          <button style={ctSwept ? NEUTRAL : GO} onClick={() => setCtSwept(true)}>{ctSwept ? "Pleural space confirmed, no adhesions felt" : "Sweep a finger through the tract"}</button><Gap />
          <button style={GO} disabled={!ctSwept} onClick={() => setStep(3)}>Continue</button></>);
        return (<><HintToggle k="chestTube" />
          <Slide kind="tube" value={depth} onChange={setDepth} label="Chest tube, drag to advance" />
          <button style={GO} onClick={() => (depth < 0.6 ? fail("Not far enough in. One of the tube's side holes is still outside the chest wall, and it leaks air around it instead of draining.")
            : win("Tube in, all side holes inside the chest, and it's swinging (fogging) with respiration."))}>Advance and secure the tube</button></>);
      }
      case "lucas": {
        if (step === 0) return (<><Line>Position the back plate and arm.</Line><HintToggle k="lucas" />
          <button style={GO} onClick={() => setStep(1)}>Slide the back plate into place</button></>);
        if (step === 1) return (<><Line>The piston arm is unlocked over the chest.</Line><HintToggle k="lucas" />
          <button style={GO} onClick={() => (judge("lucasPad", rib, tol) !== "ok" ? fail("Off-center. Too high risks the airway and clavicle, too low risks the xiphoid and abdominal organs.") : setStep(2))}>Lock the piston arm</button></>);
        return (<><Line>The device is in place.</Line><HintToggle k="lucas" />
          <Bar v={Math.min(1, dpHeld / 5)} />
          <button style={GO} onPointerDown={() => setPressing(true)} onPointerUp={() => setPressing(false)} onPointerLeave={() => setPressing(false)}>Hold to tighten the straps</button><Gap />
          <button style={NEUTRAL} onClick={() => (dpHeld < 3 ? fail("The straps are loose. The device shifts off the sternum with the first compression.") : win("Straps secure, piston centered."))}>Start the device</button></>);
      }
      case "pelvicBinder": {
        if (step === 0) return (<><Line>Click above to position the binder.</Line><HintToggle k="binder" /></>);
        return (<><Line>The binder strap is in your hand.</Line><HintToggle k="binder" />
          <button style={GO} onClick={() => (judge("binderSnug", snug, tol) === "low" ? fail("Too loose. The pelvic ring can still open and the bleeding continues.") : judge("binderSnug", snug, tol) === "high" ? fail("Overtightened. That can worsen a lateral-compression fracture and injure the skin.") : win("Binder seated at the trochanters and snugged to a stable pelvis."))}>Secure the binder</button></>);
      }
      case "artLine": {
        if (step === 0) return (<><Line>The wrist is exposed.</Line><HintToggle k="artline" />
          <button style={site === "allen" ? NEUTRAL : GO} onClick={() => setSite("allen")}>{site === "allen" ? "Hand flushes pink within 7 seconds, ulnar collateral confirmed" : "Perform the Allen's test"}</button><Gap />
          <button style={GO} disabled={site !== "allen"} onClick={() => setStep(1)}>Continue</button></>);
        if (step === 1) return (<><HintToggle k="artline" />
          <Slide kind="angle" value={rib / 100} onChange={(f) => setRib(Math.round(f * 100))} label="Needle angle, drag to tilt" />
          <button style={GO} onClick={() => (rib > 60 * tol ? fail("Too steep. An artery sits shallow and you'll blow through the back wall.") : setStep(2))}>Advance toward the vessel</button></>);
        return (<><HintToggle k="artline" />
          <Slide kind="catheter" value={depth} onChange={setDepth} label="Arterial catheter, drag to advance" />
          <button style={GO} onClick={() => (depth < 0.35 ? fail("Not far enough. You saw the flash but pulled out before the catheter was fully in the vessel.")
            : depth > 0.85 ? fail("Advanced too far and transfixed the artery, through the back wall.") : win("Pulsatile flash, catheter threaded, and a real arterial waveform is up on the monitor."))}>Thread the catheter and connect</button></>);
      }
      case "reboa": {
        if (step === 0) return (<><Line>The femoral artery is the access point.</Line><HintToggle k="reboa" />
          <button style={site === "cfa" ? NEUTRAL : GO} onClick={() => setSite("cfa")}>{site === "cfa" ? "Sheath in, wire withdrawn" : "Access the common femoral artery"}</button><Gap />
          <button style={GO} disabled={site !== "cfa"} onClick={() => setStep(1)}>Continue</button></>);
        if (step === 1) return (<><Line>Choose where the catheter goes.</Line><HintToggle k="reboa" />
          <Choice value={grip} onChange={setGrip} placeholder="Choose the zone..." options={[["z1", "Zone 1, above the celiac axis"], ["z3", "Zone 3, above the aortic bifurcation"], ["z2", "Zone 2, between the renal arteries"]]} /><Gap />
          <button style={GO} disabled={!grip} onClick={() => (grip === "z2" ? fail("The balloon sits between the renal arteries.") : setStep(2))}>Advance to the marked depth</button></>);
        return (<><HintToggle k="reboa" />
          <Slide kind="balloon" value={depth} onChange={setDepth} label="Balloon syringe plunger, drag to inflate" />
          <button style={GO} onClick={() => (depth < 0.6 ? fail("Underinflated. The balloon isn't fully occluding, and hemorrhage continues past it.")
            : depth > 0.95 ? fail("Overinflated. You risk rupturing the aortic wall.") : win(`Balloon inflated in ${grip === "z1" ? "Zone 1" : "Zone 3"}. Proximal pressure is up, distal flow occluded.`))}>Inflate the balloon</button></>);
      }
      case "paCath": {
        if (step === 0) return (<><Line>The introducer is in the central vein.</Line><HintToggle k="paCath" />
          <button style={site === "balloon" ? NEUTRAL : GO} onClick={() => setSite("balloon")}>{site === "balloon" ? "Balloon inflated, advancing" : "Inflate the balloon before advancing"}</button><Gap />
          <button style={GO} disabled={site !== "balloon"} onClick={() => setStep(1)}>Continue</button></>);
        return (<><HintToggle k="paCath" />
          <Slide kind="catheter" value={depth} onChange={setDepth} label="Pulmonary artery catheter, drag to advance" />
          <button style={GO} onClick={() => (depth < 0.7 ? fail("The waveform still shows right ventricle or pulmonary artery, not a wedge.")
            : depth > 0.95 ? fail("The tracing damps flat. The catheter is past the wedge position.") : win("A clean wedge tracing."))}>Confirm the wedge and deflate</button></>);
      }
      case "cpap": {
        if (step === 0) return (<><Line>The mask is in your hand.</Line><HintToggle k="cpap" />
          <button style={wiped ? NEUTRAL : GO} onClick={() => setWiped(true)}>{wiped ? "Good seal, no audible leak" : "Fit and seal the mask"}</button><Gap />
          <button style={GO} disabled={!wiped} onClick={() => setStep(1)}>Continue</button></>);
        return (<><Line>Pressure: {flow} cmH2O.</Line><HintToggle k="cpap" />
          <Dial id="cpap" value={flow} onChange={setFlow} />
          <button style={GO} onClick={() => (flow < 3 ? fail("Too little pressure to do anything for this patient's work of breathing.")
            : flow > 12 && awake ? fail("That's a lot of pressure to start an awake patient on. They're fighting the mask instead of breathing with it.") : win(`CPAP running at ${flow} cmH2O with a good seal.`))}>Start CPAP</button></>);
      }
      case "vent": {
        if (step === 0) return (<><Line>Connect the ventilator circuit.</Line><HintToggle k="vent" />
          <button style={GO} onClick={() => setStep(1)}>Connect the circuit</button></>);
        return (<><HintToggle k="vent" />
          <Slide kind="breath" value={depth} onChange={setDepth} label="Tidal volume control, drag to set" />
          <button style={GO} onClick={() => (depth < 0.6 ? fail("Too low a volume. This patient hypoventilates and retains CO2.") : depth > 1.3 ? fail("Too high a volume for a lung-protective strategy, that risks volutrauma, especially in ARDS or a stiff chest.") : win("Ventilator set to a lung-protective volume and rate."))}>Set volume and start</button></>);
      }
      case "mouthMask":
      case "mouthMouth": {
        const withMask = procId === "mouthMask";
        if (step === 0) return (<><Line>{withMask ? "Seat the pocket mask." : "Get a seal over the mouth."}</Line><HintToggle k="rescueBreath" />
          <button style={wiped ? NEUTRAL : GO} onClick={() => setWiped(true)}>{wiped ? "Seal confirmed, no leak" : "Get a good seal"}</button><Gap />
          <button style={GO} disabled={!wiped} onClick={() => setStep(1)}>Continue</button></>);
        return (<><HintToggle k="rescueBreath" />
          <Slide kind="breath" value={ext / 100} onChange={(f) => setExt(Math.round(f * 100))} label="Rescue breath, drag to blow" />
          <button style={GO} onClick={() => (ext < 35 * tol ? fail("Too little volume. The chest never actually rose.")
            : ext > 65 * (2 - tol) ? fail("Too much, too fast. That's forcing air into the stomach instead of the lungs, and risks vomiting.") : win("Chest rising with each breath, good rate and volume."))}>Deliver the breath</button></>);
      }
      case "ultrasound": {
        const w = US_WINDOWS[usIdx];
        if (step === 0 && usIdx === 0) return (<><Line>eFAST ultrasound.</Line><HintToggle k="efast" />
          <button style={GO} onClick={() => setStep(1)}>Start with the subxiphoid view</button></>);
        return (<><Line>{w}.</Line><HintToggle k="efast" />
          <Slide kind="probe" value={usFine / 100} onChange={(f) => setUsFine(Math.round(f * 100))} label="Ultrasound probe, drag along the skin" />
          <button style={GO} onClick={() => {
            if (Math.abs(usFine - 50) > 28 * tol) return fail("Rib shadow or gas is obscuring the view.");
            const next = usIdx + 1;
            if (next < 4) { setUsFindings((f) => [...f, w]); setUsIdx(next); setUsFine(20); return; }
            return win(`All four windows captured (${[...usFindings, w].join(", ")}).`);
          }}>Capture this window</button></>);
      }
      default: return (<button style={GO} onClick={() => win("Done.")}>Do it</button>);
    }
  };

  // Which drawn things can be grabbed at this step.
  const dragFor = {
    lucas: { 1: { rib: { id: "lucasPad", onChange: setRib } } },
    headTilt: { 1: { ext: { id: "headTilt", onChange: setExt } } },
    jawThrust: { 1: { headPos: { id: "jawHead", onChange: setHeadPos }, ext: { id: "jawThrust", onChange: setExt } } },
    recovery: { 2: { ext: { id: "recoveryHead", onChange: setExt } } },
    cCollar: { 2: { snug: { id: "collarSnug", onChange: setSnug } } },
    traction: { 2: { pull: { id: "traction", onChange: setTractionForce } } },
    pelvicBinder: { 1: { snug: { id: "binderSnug", onChange: setSnug } } },
  }[procId]?.[step];

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000C", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.panel || "#141A1F", border: `1px solid ${C.line}`, borderRadius: 8, padding: 20, width: (procId === "needleD" || procId === "chestTube") ? "min(540px,94vw)" : "min(480px,92vw)" }}>
        <div style={{ fontSize: 14, color: C.amber, marginBottom: 10 }}>{procName}</div>
        <MinigameVitalsStrip />
        {interrupted && !flash && (
          <div style={{ fontSize: 12, color: C.red, background: "#2A1418", border: `1px solid ${C.red}`, borderRadius: 6, padding: "8px 10px", marginBottom: 12 }}>
            The patient's condition just changed. Check the alert once you're done, or abandon now.
          </div>
        )}
        {!flash && (procId === "needleD" || procId === "chestTube") && (
          <ChestWallScene procId={procId} tol={tol} depth={depth} placed={step >= 2 ? chestTip : null} onPlace={onChestPlace} />
        )}
        {!flash && procId !== "needleD" && procId !== "chestTube" && (
          <ProcScene procId={procId} rib={rib} depth={depth} phase={phase} wiped={wiped}
            ext={ext} headPos={headPos} snug={snug} drift={drift} held={held} flow={flow}
            tankOpen={tankOpen} bagFilled={bagFilled} suctionOn={suctionOn} suctionT={suctionT}
            pressing={pressing} dpHeld={dpHeld}
            massaging={massaging} firm={firm}
            rollSide={rollSide} armSet={armSet} kneeSet={kneeSet} stance={stance} handPos={handPos} thrusts={thrusts}
            aligned={aligned} hitch={hitch} tractionForce={tractionForce} usIdx={usIdx} usFine={usFine}
            ventTrace={ventPhase} drag={dragFor}
            onGripClick={(procId === "headTilt" && step === 0) ? onHeadTiltGrip : (procId === "jawThrust" && step === 0) ? onJawThrustGrip : undefined}
            onTankClick={((procId === "o2nc" || procId === "o2nrb") && step === 0 && !tankOpen) ? onTankClick : undefined}
            onBagClick={(procId === "o2nrb" && step === 1 && !bagFilled) ? onBagClick : undefined}
            onFundusClick={(procId === "fundalMassage" && step === 0) ? onFundusClick : undefined}
            onRollClick={(procId === "recovery" && step === 0) ? onRollClick : undefined}
            onStanceClick={(procId === "abdThrust" && step === 0) ? onStanceClick : undefined}
            onHandPosClick={(procId === "abdThrust" && step === 1) ? onHandPosClick : undefined}
            onPelvicSiteClick={(procId === "pelvicBinder" && step === 0) ? onPelvicSiteClick : undefined}
            onIcdSiteClick={(procId === "icdMagnet" && step === 0) ? onIcdSiteClick : undefined}
            onPressDown={
              procId === "chestSeal" && step === 1 ? () => {}
              : procId === "fundalMassage" && step === 1 ? () => setMassaging(true)
              : procId === "icdMagnet" && step === 1 ? onIcdPressDown
              : undefined}
            onPressUp={
              procId === "chestSeal" && step === 1 ? onSealPressUp
              : procId === "fundalMassage" && step === 1 ? () => { setMassaging(false); onFundusPressUp(); }
              : procId === "icdMagnet" && step === 1 ? onIcdPressUp
              : undefined} />
        )}
        {!flash && body()}
        {flash && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, color: flash.ok ? "#7CD68A" : C.red, marginBottom: 10 }}>{flash.why}</div>
            <button style={NEUTRAL} onClick={() => (flash.ok ? onResolve(PROCEDURE_OUTCOME.SUCCESS) : onResolve(PROCEDURE_OUTCOME.FAILED, flash.why))}>Continue</button>
          </div>
        )}
        {!flash && (
          <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
            <button onClick={() => onResolve(PROCEDURE_OUTCOME.CANCELLED)} style={{ fontSize: 11, color: C.faint, background: "none", border: "none", cursor: "pointer" }}>Cancel</button>
            {interrupted && <button onClick={() => onResolve(PROCEDURE_OUTCOME.ABORTED)} style={{ fontSize: 11, color: C.red, background: "none", border: "none", cursor: "pointer" }}>Abandon and attend to the patient</button>}
          </div>
        )}
      </div>
    </div>
  );
}
