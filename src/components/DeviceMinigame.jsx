import { useRef, useState } from "react";
import { C } from "../theme.js";
import { assistToleranceMult } from "../procedureAssist.js";
import { PROCEDURE_OUTCOME } from "../procedureOutcome.js";
import MinigameVitalsStrip from "./MinigameVitalsStrip.jsx";
import EquipmentCard from "./EquipmentCard.jsx";
import EcgTorsoFigure from "./EcgTorsoFigure.jsx";
import HintToggle from "./HintToggleMinigame.jsx";
import { cuffFit } from "../minigameRules.js";
import { ELECTRODE_KEYS, leadPrepped, leadsOutcome, leadsMessage } from "../handholdingRules.js";
import { VIEW, LANDMARK, valueAtPoint, judgePlacement } from "../deviceDragRules.js";

// Applying a monitoring device, one short procedure per device: pulse oximeter
// (pick a good finger, seat the sensor), ECG leads (each electrode on the right
// limb), defib pads (position and skin prep), capnography (connect, cannula,
// zero), BP cuff (right size, on the artery), arterial line (level and zero).
// SUCCESS re-enters start() with _skipMinigame, so the real "attach" logic in
// deviceActs() (the live monitor readings) is unchanged.
const btn = (bg, bd, col) => ({ background: bg, border: `1px solid ${bd}`, color: col, borderRadius: 6, padding: "8px 10px", fontSize: 12, cursor: "pointer", width: "100%" });
const GO = btn("#122A18", C.hr, C.hr);
const NEUTRAL = btn("#10151A", C.line, C.text);
const Gap = () => <div style={{ height: 8 }} />;
const Line = ({ children }) => <div style={{ fontSize: 12, color: C.faint, marginBottom: 8 }}>{children}</div>;

const SPOT_XY = { RA: [58, 30], LA: [142, 30], RL: [72, 96], LL: [128, 96],
  rightUpper: [70, 24], leftApex: [128, 66], leftPrecordium: [110, 44], leftBack: [90, 50], sternum: [100, 40], abdomen: [130, 90] };
// A shared skin gradient/highlight, defined once per rendered <svg> (only one
// of these ever mounts at a time, so the id is never duplicated in the DOM) —
// the same gradient-over-flat-fill treatment every other minigame's own body
// art already uses, so a device application doesn't read a visual step down
// from the procedure mini-games around it.
function SkinDefs() {
  return (
    <defs>
      <linearGradient id="devSkinGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#E3AE87" />
        <stop offset="55%" stopColor="#CD9068" />
        <stop offset="100%" stopColor="#B87A54" />
      </linearGradient>
    </defs>
  );
}
function Torso({ deviceId, site, finger, align, earringOff, strap, p1, p2, dry, peeled, size, artery, level, zeroed, connected, onPadClick }) {
  if (deviceId === "pulseox") {
    if (site === "toe") {
      const fx = 40 + (finger ?? 1) * 20;
      return (
        <svg viewBox="0 0 200 100" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
          <SkinDefs />
          <path d="M30,80 Q20,45 55,30 L150,30 Q180,45 170,80 Z" fill="url(#devSkinGrad)" opacity={0.5} />
          {TOES.map((tname, i) => (
            <rect key={tname} x={34 + i * 20} y={16} width={14} height={22} rx={5} fill={i === (finger ?? -1) ? "#E4C4B0" : "#C89578"} opacity={i === (finger ?? -1) ? 1 : 0.5} />
          ))}
          {finger != null && <rect x={fx - 6} y={12 + ((align ?? 20) / 100) * 16} width={16} height={9} rx={2} fill="#16202A" stroke={C.hr} strokeWidth={1.4} />}
        </svg>
      );
    }
    if (site === "earlobe") {
      return (
        <svg viewBox="0 0 200 100" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
          <SkinDefs />
          <ellipse cx={100} cy={40} rx={46} ry={38} fill="url(#devSkinGrad)" opacity={0.55} />
          <path d="M118,58 Q132,66 128,82 Q122,94 108,88 Q100,84 104,70 Z" fill="#C89578" opacity={earringOff ? 0.6 : 0.85} />
          {!earringOff && <circle cx={118} cy={80} r={4} fill="#D2A24C" />}
          <circle cx={118} cy={78} r={9} fill="none" stroke={C.hr} strokeWidth={2} opacity={earringOff ? 1 : 0.25} />
        </svg>
      );
    }
    if (site === "forehead") {
      return (
        <svg viewBox="0 0 200 100" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
          <SkinDefs />
          <ellipse cx={100} cy={55} rx={58} ry={44} fill="url(#devSkinGrad)" opacity={0.55} />
          <rect x={60} y={30 - (strap ?? 20) * 0.15} width={80} height={16} rx={4} fill="#16202A" stroke={C.hr} strokeWidth={1.4} opacity={0.85} />
          <circle cx={100} cy={30 - (strap ?? 20) * 0.15 + 8} r={5} fill={C.hr} opacity={0.8} />
        </svg>
      );
    }
    const fx = 40 + (finger ?? 2) * 16;
    return (
      <svg viewBox="0 0 200 100" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
        <SkinDefs />
        <path d="M40,90 Q30,50 60,30 L140,30 Q170,50 160,90 Z" fill="url(#devSkinGrad)" opacity={0.55} />
        {FINGERS.map((f, i) => (
          <rect key={f} x={32 + i * 16} y={20} width={12} height={28} rx={5} fill={i === (finger ?? -1) ? "#E4C4B0" : "#C89578"} opacity={i === (finger ?? -1) ? 1 : 0.5} />
        ))}
        {finger != null && <rect x={fx - 6} y={16 + ((align ?? 20) / 100) * 20} width={16} height={10} rx={2} fill="#16202A" stroke={C.hr} strokeWidth={1.4} />}
      </svg>
    );
  }
  if (deviceId === "pads") {
    return (
      <svg viewBox="0 0 200 130" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
        <SkinDefs />
        <ellipse cx={100} cy={64} rx={54} ry={54} fill="url(#devSkinGrad)" opacity={dry ? 0.9 : 0.6} />
        {[p1, p2].filter(Boolean).map((p, i) => {
          const [x, y] = SPOT_XY[p] || [100, 64];
          return <rect key={i} x={x - 14} y={y - 10} width={28} height={20} rx={3} fill={C.amber} opacity={peeled ? 0.75 : 0.35} stroke={C.line} strokeWidth={1} style={{ pointerEvents: "none" }} />;
        })}
        {/* real click-on-torso pad placement (step 2 only), reusing the
            same landmark set PAD_SPOTS already named for the dropdowns */}
        {onPadClick && PAD_SPOTS.filter(([v]) => v).map(([key, label]) => {
          const [x, y] = SPOT_XY[key];
          const on = p1 === key || p2 === key;
          return (
            <g key={key} onClick={() => onPadClick(key)} style={{ cursor: "pointer" }}>
              <rect x={x - 16} y={y - 11} width={32} height={22} rx={4} fill={C.amber} opacity={on ? 0.25 : 0.08} stroke={C.amber} strokeWidth={1} strokeDasharray={on ? undefined : "2,2"} />
              <text x={x} y={y + 2} textAnchor="middle" fontSize={4.4} fill={C.amber} opacity={0.85} style={{ pointerEvents: "none" }}>{label.split(",")[0]}</text>
            </g>
          );
        })}
      </svg>
    );
  }
  if (deviceId === "bpcuff") {
    const w = size === "child" ? 22 : size === "large" ? 38 : 30;
    return (
      <svg viewBox="0 0 200 90" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
        <SkinDefs />
        <rect x={20} y={30} width={160} height={30} rx={14} fill="url(#devSkinGrad)" opacity={0.8} />
        {size && <rect x={70} y={30 - w / 2 + 15} width={60} height={w} rx={6} fill="#4D7CFF" opacity={0.6} stroke={C.line} strokeWidth={1} />}
        <circle cx={20 + ((artery ?? 15) / 100) * 160} cy={45} r={4} fill="#8A1F2A" opacity={0.7} />
      </svg>
    );
  }
  if (deviceId === "capno") {
    return (
      <svg viewBox="0 0 200 90" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
        <SkinDefs />
        <ellipse cx={100} cy={50} rx={52} ry={38} fill="url(#devSkinGrad)" opacity={0.85} />
        <path d="M65,42 Q100,30 135,42" fill="none" stroke={connected ? C.hr : "#5C6E78"} strokeWidth={2} />
        <circle cx={165} cy={44} r={7} fill="#16202A" stroke={C.line} strokeWidth={1} />
      </svg>
    );
  }
  if (deviceId === "artline") {
    return (
      <svg viewBox="0 0 200 90" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
        <SkinDefs />
        <rect x={10} y={38} width={180} height={16} rx={8} fill="url(#devSkinGrad)" opacity={0.75} />
        <circle cx={30} cy={46} r={4} fill="#8A1F2A" />
        <line x1={34} y1={46} x2={170} y2={46} stroke={zeroed ? C.hr : "#8A9AA2"} strokeWidth={2} />
        <rect x={160} y={90 - ((level ?? 20) / 100) * 70} width={16} height={6} fill={C.amber} />
        <line x1={160} y1={46} x2={168} y2={93 - ((level ?? 20) / 100) * 70} stroke="#5C6E78" strokeWidth={1} strokeDasharray="2,2" />
      </svg>
    );
  }
  return null;
}

const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Pinky"];
const TOES = ["Big toe", "2nd toe", "3rd toe"];
const PULSEOX_SITES = [["finger", "Finger"], ["toe", "Toe"], ["earlobe", "Earlobe"], ["forehead", "Forehead"]];
// The wire labels as printed on a real limb-lead set. Landmarks, tolerance
// and the outcome rules live in src/handholdingRules.js.
const ELECTRODE_LABEL = { RA: "Right arm (white)", LA: "Left arm (black)", RL: "Right leg (green)", LL: "Left leg (red)" };
const ELECTRODES = ELECTRODE_KEYS.map((key) => [key, ELECTRODE_LABEL[key]]);
const LEAD_COLOR = { RA: "#E9EDE6", LA: "#3A3F45", RL: "#3FA65A", LL: "#C23B3B" };
// Scrub marks kept for prep (figure viewBox coordinates); capped so a long
// rub cannot grow the array without bound.
const MAX_SCRUB_POINTS = 2000;
// A move shorter than this (figure units) adds no point, so a long, fast rub does
// not fill the list before the last site is reached.
const SCRUB_SPACING = 3;
const PAD_SPOTS = [["", "Choose a spot..."], ["rightUpper", "Right upper chest, below the collarbone"], ["leftApex", "Left lower chest, mid-axillary line"],
  ["leftPrecordium", "Left chest, over the heart"], ["leftBack", "Left mid-back, behind the heart"], ["sternum", "Center of the sternum"], ["abdomen", "Right abdomen"]];

// Close-up drawing with one draggable object, using the same pointer handling
// as LeadPlacementScreen (mouse and touch share it). The object follows the
// pointer and stays where released; a release outside the drawing puts it back.
function DragScene({ label, point, home, onPlace, anatomy, object }) {
  const svgRef = useRef(null);
  const [drag, setDrag] = useState(null);
  const toView = (event) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return { x: ((event.clientX - rect.left) / rect.width) * VIEW.w, y: ((event.clientY - rect.top) / rect.height) * VIEW.h };
  };
  const inside = (p) => !!p && p.x >= 0 && p.x <= VIEW.w && p.y >= 0 && p.y <= VIEW.h;
  const shown = drag || point;
  return (
    <svg ref={svgRef} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
      style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 8, overflow: "visible", touchAction: "none", userSelect: "none" }}>
      <SkinDefs />
      {anatomy(shown)}
      <g aria-label={label} style={{ cursor: drag ? "grabbing" : "grab", touchAction: "none" }}
        onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); setDrag(toView(event)); }}
        onPointerMove={(event) => { if (drag) setDrag(toView(event)); }}
        onPointerUp={(event) => {
          if (!drag) return;
          const end = toView(event);
          if (inside(end)) onPlace(end);
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}>
        {object(shown || home, !!shown)}
      </g>
    </svg>
  );
}

// Pulse oximeter clip over one digit; the nail bed is the landmark.
function ClipScene({ kind, point, onPlace }) {
  const nail = LANDMARK[kind];
  const h = kind === "toe" ? 40 : 30;
  return (
    <DragScene label="Pulse oximeter clip" point={point} home={{ x: 28, y: 22 }} onPlace={onPlace}
      anatomy={() => (<>
        <rect x={0} y={nail.y - 32} width={kind === "toe" ? 100 : 62} height={64} rx={20} fill="url(#devSkinGrad)" opacity={0.6} />
        <rect x={kind === "toe" ? 86 : 48} y={nail.y - h / 2} width={(kind === "toe" ? 84 : 122)} height={h} rx={h / 2} fill="url(#devSkinGrad)" />
        <rect x={nail.x - 14} y={nail.y - h / 4} width={28} height={h / 2} rx={h / 4} fill="#EBC3B4" stroke="#A8705A" strokeWidth={0.8} />
      </>)}
      object={(p) => (<>
        <rect x={p.x - 17} y={p.y - 14} width={34} height={28} rx={6} fill="#16202A" fillOpacity={0.6} stroke="#8A9AA2" strokeWidth={1.4} />
        <circle cx={p.x} cy={p.y} r={3} fill="#C23B3B" />
        <path d={`M${p.x - 17},${p.y} q-12,0 -16,10`} fill="none" stroke="#8A9AA2" strokeWidth={1.5} />
      </>)} />
  );
}

// Strap on the forehead: pull the free end through the buckle. The band sags less and
// presses into the skin more the farther it is pulled, continuously.
function StrapScene({ point, onPlace }) {
  const buckle = LANDMARK.strap;
  return (
    <DragScene label="Forehead strap end" point={point && { x: point.x, y: buckle.y }} home={{ x: buckle.x, y: buckle.y }} onPlace={onPlace}
      anatomy={(p) => {
        const pull = p ? Math.max(0, Math.min(1, (p.x - buckle.x) / 100)) : 0;
        return (<>
          <ellipse cx={54} cy={70} rx={48} ry={49} fill="url(#devSkinGrad)" />
          <path d="M28,60 q10,-5 20,0 M62,60 q10,-5 20,0" fill="none" stroke="#6B4632" strokeWidth={2} />
          <path d={`M6,${buckle.y} Q44,${buckle.y + 18 * (1 - pull)} ${buckle.x},${buckle.y}`} fill="none" stroke="#3A4650" strokeWidth={12 - pull * 4} />
          <ellipse cx={48} cy={buckle.y} rx={12} ry={4 + pull * 5} fill="#5A2F22" opacity={pull * 0.6} />
          <rect x={buckle.x - 5} y={buckle.y - 9} width={10} height={18} rx={2} fill="#16202A" stroke="#8A9AA2" />
        </>);
      }}
      object={(p) => (<>
        <line x1={buckle.x} y1={buckle.y} x2={Math.max(buckle.x, p.x)} y2={buckle.y} stroke="#3A4650" strokeWidth={7} />
        <rect x={p.x} y={buckle.y - 8} width={14} height={16} rx={3} fill="#56636E" stroke="#8A9AA2" />
      </>)} />
  );
}

// BP cuff on the upper arm: slide it along the arm and turn it so the artery
// mark sits where the player wants it.
function CuffScene({ size, point, onPlace }) {
  const artery = LANDMARK.artery;
  const w = size === "child" ? 34 : size === "large" ? 62 : 48;
  return (
    <DragScene label="Blood pressure cuff" point={point} home={{ x: 28, y: 18 }} onPlace={onPlace}
      anatomy={() => (<>
        <rect x={4} y={36} width={192} height={60} rx={28} fill="url(#devSkinGrad)" />
        <path d={`M4,${artery.y - 6} C50,${artery.y} 70,${artery.y} ${artery.x},${artery.y} S160,${artery.y} 196,${artery.y - 10}`} fill="none" stroke="#8A1F2A" strokeWidth={3} opacity={0.55} />
        <path d="M150,42 q14,24 2,48" fill="none" stroke="#A8705A" strokeWidth={1.2} />
      </>)}
      object={(p, placed) => (<>
        <rect x={p.x - w / 2} y={placed ? 32 : p.y - 12} width={w} height={placed ? 68 : 24} rx={8} fill="#4D7CFF" fillOpacity={0.55} stroke="#B9C4C9" />
        <path d={`M${p.x - 7},${p.y + 7} L${p.x},${p.y - 4} L${p.x + 7},${p.y + 7} Z`} fill="#F4F1E8" />
        <line x1={p.x - 12} y1={p.y} x2={p.x + 12} y2={p.y} stroke="#F4F1E8" strokeWidth={1} />
      </>)} />
  );
}

// Arterial line transducer beside a supine patient: raise or lower it.
function LevelScene({ point, onPlace }) {
  const heart = LANDMARK.level;
  return (
    <DragScene label="Pressure transducer" point={point} home={{ x: 24, y: 104 }} onPlace={onPlace}
      anatomy={() => (<>
        <rect x={52} y={heart.y + 22} width={146} height={8} rx={2} fill="#2B3238" />
        <circle cx={70} cy={heart.y + 4} r={16} fill="url(#devSkinGrad)" />
        <rect x={86} y={heart.y - 20} width={66} height={42} rx={18} fill="url(#devSkinGrad)" />
        <rect x={146} y={heart.y - 4} width={50} height={26} rx={12} fill="url(#devSkinGrad)" />
        <path d={`M${heart.x},${heart.y + 9} c-16,-10 -8,-22 0,-13 c8,-9 16,3 0,13 Z`} fill="#8A1F2A" opacity={0.65} />
        <line x1={24} y1={4} x2={24} y2={VIEW.h - 2} stroke="#5C6E78" strokeWidth={3} />
      </>)}
      object={(p) => (<>
        <rect x={p.x - 12} y={p.y - 8} width={24} height={16} rx={3} fill="#D8DEE2" stroke="#5C6E78" />
        <circle cx={p.x} cy={p.y} r={3} fill={C.amber} />
      </>)} />
  );
}

export default function DeviceMinigame({ open, kind, deviceId, deviceName, pat, assist, interrupted, onResolve }) {
  const [step, setStep] = useState(0);
  const [flash, setFlash] = useState(null);
  // pulse ox — the site itself is a real choice, and each site's own physical
  // constraints (a nail vs. a lobe vs. a strap) make the follow-on steps
  // genuinely different, not the same finger-picker relabeled.
  const [site, setSite] = useState(null);
  const [polish] = useState(() => 1 + Math.floor(Math.random() * 4));
  const [finger, setFinger] = useState(null);
  const [clipPoint, setClipPoint] = useState(null);
  const [earring] = useState(() => Math.random() < 0.4);
  const [earringOff, setEarringOff] = useState(false);
  const [strapPoint, setStrapPoint] = useState(null);
  // leads — place holds the actual drop coordinates so electrode precision
  // and trace quality are measured from the anatomical landmarks.
  const [scrub, setScrub] = useState([]);
  const [place, setPlace] = useState({ RA: null, LA: null, RL: null, LL: null });
  const [leadsQuality, setLeadsQuality] = useState(1);
  const [leadsMisplaced, setLeadsMisplaced] = useState([]);
  // pads
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [dry, setDry] = useState(false);
  const [peeled, setPeeled] = useState(false);
  // capno / art line
  const [kinked] = useState(() => Math.random() < 0.3);
  const [fixedKink, setFixedKink] = useState(false);
  const [connected, setConnected] = useState(false);
  const [zeroed, setZeroed] = useState(false);
  const [levelPoint, setLevelPoint] = useState(null);
  // bp cuff
  const [size, setSize] = useState("");
  const [cuffPoint, setCuffPoint] = useState(null);

  if (!open || kind !== "device") return null;
  // 0..100 readings of where each object was released; null until placed.
  const clipKind = site === "toe" ? "toe" : "finger";
  const align = valueAtPoint(clipKind, clipPoint);
  const strap = valueAtPoint("strap", strapPoint);
  const artery = valueAtPoint("artery", cuffPoint);
  const level = valueAtPoint("level", levelPoint);
  const tol = assistToleranceMult(assist);
  const wt = pat?.ageProfile?.weight ?? 75;
  const rightCuff = wt < 40 ? "child" : wt > 100 ? "large" : "adult";
  const fail = (why) => setFlash({ ok: false, why });
  const win = (why) => setFlash({ ok: true, why });

  // Clicking a placed pad's own zone again removes it; clicking a new zone
  // fills p1 first, then p2 — the same two-pad slots the old dropdowns set.
  const onPadClick = (key) => {
    if (p1 === key) { setP1(""); return; }
    if (p2 === key) { setP2(""); return; }
    if (!p1) { setP1(key); return; }
    if (!p2) { setP2(key); return; }
    setP1(key); setP2("");
  };

  if (deviceId === "leads") {
    // Scrubbing over an electrode already stuck on does not prep the skin
    // under it: each drop records how much scrubbing had happened by then.
    const handleLeadDrop = (key, point) => setPlace((current) => ({ ...current, [key]: { ...point, scrubN: scrub.length } }));
    const handleScrub = (point) => setScrub((pts) => {
      const last = pts[pts.length - 1];
      const still = last && Math.hypot(point.x - last.x, point.y - last.y) < SCRUB_SPACING;
      return still || pts.length >= MAX_SCRUB_POINTS ? pts : [...pts, point];
    });
    // Plugging the trunk cable into the monitor is what makes the trace
    // appear; the outcome is read from where the stickers are and whether the
    // skin under each one was scrubbed (src/handholdingRules.js).
    const connectTrunk = () => {
      const prepped = Object.fromEntries(ELECTRODE_KEYS.map((key) => [key, !!place[key] && leadPrepped(scrub.slice(0, place[key].scrubN), place[key])]));
      const outcome = leadsOutcome({ place, prepped, connected: true });
      const why = leadsMessage(outcome);
      setLeadsMisplaced(outcome.misplaced);
      if (outcome.status !== "ok") return fail(why);
      setLeadsQuality(outcome.quality);
      return win(why);
    };
    return (
      <LeadPlacementScreen
        deviceName={deviceName}
        place={place}
        scrub={scrub}
        misplaced={leadsMisplaced}
        flash={flash}
        interrupted={interrupted}
        onScrub={handleScrub}
        onDrop={handleLeadDrop}
        onConnect={connectTrunk}
        onContinue={() => (flash.ok
          ? onResolve(PROCEDURE_OUTCOME.SUCCESS, { quality: leadsQuality })
          : onResolve(PROCEDURE_OUTCOME.FAILED, flash.why))}
        onCancel={() => onResolve(PROCEDURE_OUTCOME.CANCELLED)}
        onAbandon={() => onResolve(PROCEDURE_OUTCOME.ABORTED)}
      />
    );
  }

  const body = () => {
    switch (deviceId) {
      case "pulseox": {
        if (step === 0) return (<><><Line>Pick a site.</Line><HintToggle k="pulseOx" /></>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 6, marginBottom: 8 }}>
            {PULSEOX_SITES.map(([k, l]) => (
              <button key={k} onClick={() => { setSite(k); setStep(1); }} style={{ padding: "9px 8px", fontSize: 12, borderRadius: 6, cursor: "pointer",
                background: "#10151A", border: `1px solid ${C.line}`, color: C.text }}>{l}</button>))}
          </div></>);
        if (site === "finger") {
          if (step === 1) return (<><><Line>Pick a finger. One nail is painted.</Line><HintToggle k="pulseOx" /></>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 6, marginBottom: 8 }}>
              {FINGERS.map((f, i) => (
                <button key={f} onClick={() => setFinger(i)} style={{ padding: "8px 2px", fontSize: 11, borderRadius: 6, cursor: "pointer",
                  background: finger === i ? "#1B2A20" : "#10151A", border: `1px solid ${finger === i ? C.hr : C.line}`, color: C.text }}>
                  <div style={{ width: 14, height: 14, borderRadius: 4, margin: "0 auto 4px", background: i === polish ? "#D2557E" : "#E4C4B0" }} />{f}</button>))}
            </div>
            <button style={GO} disabled={finger == null} onClick={() => (finger === polish ? fail("Nail polish blocks the light. The waveform is flat and the number drops in and out.")
              : finger === 0 ? fail("A small, ragged waveform on the thumb. The number keeps jumping.") : setStep(2))}>Clip on this finger</button></>);
          return (<><><Line>The clip is open in your hand.</Line><HintToggle k="pulseOx" /></>
            <ClipScene kind="finger" point={clipPoint} onPlace={setClipPoint} />
            <button style={GO} disabled={align == null} onClick={() => (judgePlacement("finger", align, tol) !== "ok" ? fail("The emitter and detector aren't lined up. No usable signal.") : win("Good pleth waveform."))}>Check the signal</button></>);
        }
        if (site === "toe") {
          if (step === 1) return (<><><Line>Both hands are occupied with a line and a splint.</Line><HintToggle k="pulseOx" /></>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6, marginBottom: 8 }}>
              {TOES.map((f, i) => (
                <button key={f} onClick={() => setFinger(i)} style={{ padding: "8px 2px", fontSize: 11, borderRadius: 6, cursor: "pointer",
                  background: finger === i ? "#1B2A20" : "#10151A", border: `1px solid ${finger === i ? C.hr : C.line}`, color: C.text }}>{f}</button>))}
            </div>
            <button style={GO} disabled={finger == null} onClick={() => setStep(2)}>Clip on this toe</button></>);
          // Toe beds are a thicker, cooler perfusion bed than a fingertip, so
          // the usable alignment band is genuinely narrower than the finger's
          // own — the same sensor, a less forgiving site.
          return (<><><Line>The clip is open in your hand.</Line><HintToggle k="pulseOx" /></>
            <ClipScene kind="toe" point={clipPoint} onPlace={setClipPoint} />
            <button style={GO} disabled={align == null} onClick={() => (judgePlacement("toe", align, tol) !== "ok" ? fail("The toe is cool and the sensor sits off center. No usable signal.") : win("Good pleth waveform, a little weaker than a finger site but usable."))}>Check the signal</button></>);
        }
        if (site === "earlobe") {
          return (<><><Line>The earlobe is clear{earring ? " except for an earring" : ""}.</Line><HintToggle k="pulseOx" /></>
            {earring && <button style={earringOff ? NEUTRAL : GO} onClick={() => setEarringOff(true)}>{earringOff ? "Earring removed" : "Remove the earring first"}</button>}
            {earring && <Gap />}
            <button style={GO} onClick={() => (earring && !earringOff ? fail("The earring blocks the clip from seating flush. No usable signal.") : win("Good pleth waveform. An ear clip reacts to central perfusion changes faster than a finger does."))}>Clip it on</button></>);
        }
        if (site === "forehead") {
          // A reflectance sensor, not a transmittance clip — it reads well
          // even in a shut-down peripheral shock patient, but only if the
          // strap is snug; too loose and ambient light and motion wreck it.
          return (<><><Line>The sensor is on the forehead with the strap loose.</Line><HintToggle k="forehead" /></>
            <StrapScene point={strapPoint} onPlace={setStrapPoint} />
            <button style={GO} disabled={strap == null} onClick={() => (judgePlacement("strap", strap, tol) !== "ok" ? fail(judgePlacement("strap", strap, tol) === "low" ? "Too loose, ambient light and motion are corrupting the signal." : "Too tight, you're compressing the tissue bed you're trying to read.") : win("Good waveform. Useful here even with poor peripheral perfusion, since it reads centrally."))}>Check the signal</button></>);
        }
        return null;
      }
      case "leads": {
        return null;
      }
      case "pads": {
        if (step === 0) return (<><><Line>The chest needs preparing.</Line><HintToggle k="pads" /></>
          <button style={dry ? NEUTRAL : GO} onClick={() => setDry(true)}>{dry ? "Chest dry and clear" : "Dry and clear the chest"}</button><Gap />
          <button style={peeled ? NEUTRAL : GO} onClick={() => setPeeled(true)}>{peeled ? "Backing peeled" : "Peel the backing"}</button><Gap />
          <button style={GO} onClick={() => setStep(1)}>Continue</button></>);
        return (<><><Line>Click the torso above to place the pads.</Line><HintToggle k="pads" /></>
          <button style={GO} onClick={() => {
            const set = [p1, p2].sort().join("+");
            if (!p1 || !p2) return fail("Both pads need a position.");
            if (!dry) return fail("The chest was wet. Pads won't stick and you risk arcing.");
            if (!peeled) return fail("You never peeled the backing. There is no contact.");
            const ok = set === ["rightUpper", "leftApex"].sort().join("+") || set === ["leftPrecordium", "leftBack"].sort().join("+");
            return ok ? win("Pads seated with good contact.") : fail("Pads seated, with the heart off to one side of the line between them.");
          }}>Press them down</button></>);
      }
      case "capno": {
        if (step === 0) return (<><><Line>The sampling line is loose.</Line><HintToggle k="capno" /></>
          <button style={GO} onClick={() => { setConnected(true); setStep(1); }}>Connect the line</button></>);
        if (step === 1) return (<><><Line>{kinked ? "The tubing has a kink in it." : "The tubing runs straight."}</Line><HintToggle k="capno" /></>
          <button style={kinked && !fixedKink ? GO : NEUTRAL} onClick={() => setFixedKink(true)}>{kinked ? (fixedKink ? "Straightened" : "Straighten the kink") : "Line is fine"}</button><Gap />
          <button style={GO} onClick={() => (kinked && !fixedKink ? fail("The kinked line blocks sampling. You get a flat trace.") : setStep(2))}>Continue</button></>);
        return (<><><Line>The cannula is ready.</Line><HintToggle k="capno" /></>
          <button style={GO} onClick={() => (!connected ? fail("The line isn't connected.") : win("Waveform is coming up."))}>Place the cannula and zero</button></>);
      }
      case "bpcuff": {
        if (step === 0) return (<><><Line>{size ? cuffFit(size, rightCuff) : "Pick a cuff."}</Line><HintToggle k="cuffSize" /></>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6, marginBottom: 8 }}>
            {["child", "adult", "large"].map((s) => (
              <button key={s} onClick={() => setSize(s)} style={{ padding: "8px", fontSize: 12, borderRadius: 6, cursor: "pointer",
                background: size === s ? "#1B2A20" : "#10151A", border: `1px solid ${size === s ? C.hr : C.line}`, color: C.text }}>{s}</button>))}</div>
          <button style={GO} disabled={!size} onClick={() => (size !== rightCuff ? fail("That cuff does not fit this arm, so the reading cannot be trusted.") : setStep(1))}>Wrap this cuff</button></>);
        return (<><><Line>The cuff is open in your hands.</Line><HintToggle k="cuffAlign" /></>
          <CuffScene size={size} point={cuffPoint} onPlace={setCuffPoint} />
          <button style={GO} disabled={artery == null} onClick={() => (judgePlacement("artery", artery, tol) !== "ok" ? fail("The artery mark is off the artery. You'll get a poor or no reading.") : win("Cuff is snug and on the artery."))}>Secure it</button></>);
      }
      case "artline": {
        if (step === 0) return (<><><Line>The transducer line is dry.</Line><HintToggle k="transducer" /></>
          <button style={GO} onClick={() => setStep(1)}>Prime and flush</button></>);
        if (step === 1) return (<><><Line>The transducer hangs on the pole.</Line><HintToggle k="transducer" /></>
          <LevelScene point={levelPoint} onPlace={setLevelPoint} />
          <button style={GO} disabled={level == null} onClick={() => setStep(2)}>Set level</button></>);
        return (<><><Line>The stopcock is closed.</Line><HintToggle k="transducer" /></>
          <button style={zeroed ? NEUTRAL : GO} onClick={() => setZeroed(true)}>{zeroed ? "Zeroed" : "Zero the transducer"}</button><Gap />
          <button style={GO} onClick={() => (!zeroed ? fail("You opened to the patient without zeroing. Every reading is offset.")
            : judgePlacement("level", level, tol) !== "ok" ? fail("The transducer is off level. The arterial numbers don't match the cuff.") : win("Clean arterial waveform with a sharp upstroke."))}>Open to the patient</button></>);
      }
      default: return (<><Line>Apply the device.</Line><button style={GO} onClick={() => win("Applied.")}>Apply</button></>);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000C", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.panel || "#141A1F", border: `1px solid ${C.line}`, borderRadius: 8, padding: 20, width: "min(480px,92vw)" }}>
        <div style={{ fontSize: 14, color: C.amber, marginBottom: 10 }}>{deviceName}</div>
        <EquipmentCard name={deviceId === "pulseox" ? "oximeter" : deviceId === "pads" ? "aed" : deviceId === "bpcuff" ? "bpcuff" : null} />
        <MinigameVitalsStrip />
        {interrupted && !flash && (
          <div style={{ fontSize: 12, color: C.red, background: "#2A1418", border: `1px solid ${C.red}`, borderRadius: 6, padding: "8px 10px", marginBottom: 12 }}>
            The patient's condition just changed. Check the alert once you're done, or abandon now.
          </div>
        )}
        {!flash && (
          <Torso deviceId={deviceId} site={site} finger={finger} align={align} earringOff={earringOff} strap={strap} p1={p1} p2={p2}
            dry={dry} peeled={peeled} size={size} artery={artery} level={level} zeroed={zeroed} connected={connected}
            onPadClick={(deviceId === "pads" && step === 1) ? onPadClick : undefined} />
        )}
        {!flash && body()}
        {flash && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, color: flash.ok ? "#7CD68A" : C.red, marginBottom: 10 }}>{flash.why}</div>
            <button style={NEUTRAL} onClick={() => (flash.ok
              ? onResolve(PROCEDURE_OUTCOME.SUCCESS, deviceId === "leads" ? { quality: leadsQuality } : undefined)
              : onResolve(PROCEDURE_OUTCOME.FAILED, flash.why))}>Continue</button>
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

function LeadPlacementScreen({ deviceName, place, scrub, misplaced, flash, interrupted, onScrub, onDrop, onConnect, onContinue, onCancel, onAbandon }) {
  const figureRef = useRef(null);
  const portRef = useRef(null);
  // dragging: an electrode key, "pad" (alcohol prep pad) or "trunk" (the
  // lead-wire trunk connector).
  const [dragging, setDragging] = useState(null);
  const [dragPoint, setDragPoint] = useState(null);
  const placedCount = ELECTRODES.filter(([key]) => place[key]).length;
  const startDrag = (key, event) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(key);
    setDragPoint({ x: event.clientX, y: event.clientY });
  };
  const figurePoint = (event) => {
    const rect = figureRef.current?.getBoundingClientRect();
    if (!rect || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return null;
    const x = ((event.clientX - rect.left) / rect.width) * 200;
    const y = ((event.clientY - rect.top) / rect.height) * 500;
    return x >= 25 && x <= 175 && y >= 32 && y <= 490 ? { x, y } : null;
  };
  const overPort = (event) => {
    const rect = portRef.current?.getBoundingClientRect();
    return !!rect && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
  };
  const moveDrag = (event) => {
    if (!dragging) return;
    setDragPoint({ x: event.clientX, y: event.clientY });
    if (dragging === "pad") {
      const point = figurePoint(event);
      if (point) onScrub(point);
    }
  };
  const finishDrag = (event) => {
    if (!dragging) return;
    if (dragging === "trunk") {
      if (overPort(event) && !flash) onConnect();
    } else if (dragging !== "pad") {
      const point = figurePoint(event);
      if (point) onDrop(dragging, point);
    }
    setDragging(null);
    setDragPoint(null);
  };
  const tile = { display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 12px", borderRadius: 7,
    border: `1px solid ${C.line}`, background: "#182128", color: C.text, textAlign: "left", touchAction: "none" };
  return (
    <div
      onPointerMove={moveDrag}
      onPointerUp={finishDrag}
      onPointerCancel={() => { setDragging(null); setDragPoint(null); }}
      style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(4,8,12,.94)", color: C.text, display: "grid",
        gridTemplateRows: "auto 1fr", padding: "clamp(16px,3vw,36px)", boxSizing: "border-box", overflow: "auto" }}
    >
      <header style={{ textAlign: "center", paddingBottom: 12 }}>
        <div style={{ fontSize: 16, color: C.amber, marginBottom: 4 }}>{deviceName || "ECG electrode placement"}</div>
        <div style={{ display: "inline-block" }}><HintToggle k="leads" /></div>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(210px,270px)", gap: 20, minHeight: 0, alignItems: "center" }}>
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}>
          <EcgTorsoFigure
            figureRef={figureRef}
            place={place}
            scrub={scrub}
            misplaced={flash && !flash.ok ? misplaced : []}
            startDrag={startDrag}
            style={{ height: "min(72vh,680px)", width: "auto", maxWidth: "100%", touchAction: "none", overflow: "visible" }}
          />
          {flash && (
            <div style={{ maxWidth: 540, textAlign: "center" }}>
              <div style={{ fontSize: 13, color: flash.ok ? "#7CD68A" : C.red, marginBottom: 10 }}>{flash.why}</div>
              <button style={NEUTRAL} onClick={onContinue}>Continue</button>
            </div>
          )}
          {!flash && (
            <div style={{ display: "flex", gap: 12 }}>
              <button onClick={onCancel} style={{ fontSize: 11, color: C.faint, background: "none", border: "none", cursor: "pointer" }}>Cancel</button>
              {interrupted && <button onClick={onAbandon} style={{ fontSize: 11, color: C.red, background: "none", border: "none", cursor: "pointer" }}>Abandon and attend to the patient</button>}
            </div>
          )}
        </div>
        <aside style={{ alignSelf: "center", background: "#10171D", border: `1px solid ${C.line}`, borderRadius: 10, padding: 14 }}>
          {interrupted && !flash && (
            <div style={{ fontSize: 12, color: C.red, background: "#2A1418", border: `1px solid ${C.red}`, borderRadius: 6, padding: "8px 10px", marginBottom: 12 }}>
              The patient's condition just changed. Check the alert once you're done, or abandon now.
            </div>
          )}
          <button onPointerDown={(event) => startDrag("pad", event)} style={{ ...tile, marginBottom: 12, cursor: dragging === "pad" ? "grabbing" : "grab" }}>
            <span style={{ width: 24, height: 18, borderRadius: 3, flex: "0 0 auto", background: "#F4F1E8", border: "1px solid #C9C4B6" }} />
            <span style={{ fontSize: 12 }}>Alcohol prep pad</span>
          </button>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <strong style={{ fontSize: 13, color: C.text }}>Electrode stack</strong>
            <span style={{ fontSize: 12, color: C.faint }}>x{ELECTRODES.length - placedCount} remaining</span>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {ELECTRODES.filter(([key]) => !place[key]).map(([key, label]) => (
              <button key={key} onPointerDown={(event) => startDrag(key, event)}
                style={{ ...tile, cursor: dragging === key ? "grabbing" : "grab" }}>
                <span style={{ width: 24, height: 24, borderRadius: "50%", display: "grid", placeItems: "center", flex: "0 0 auto",
                  background: LEAD_COLOR[key], color: key === "LA" ? "#FFF" : "#172027", border: "2px solid #D4D9DA", fontSize: 9, fontWeight: 700 }}>{key}</span>
                <span style={{ fontSize: 12 }}>{label}</span>
              </button>
            ))}
          </div>
          <button onPointerDown={(event) => startDrag("trunk", event)} disabled={!!flash}
            style={{ ...tile, marginTop: 12, cursor: dragging === "trunk" ? "grabbing" : "grab" }}>
            <span style={{ width: 24, height: 14, borderRadius: 3, flex: "0 0 auto", background: "#2B3238", border: "2px solid #8A949A" }} />
            <span style={{ fontSize: 12 }}>Lead cable</span>
          </button>
          <div ref={portRef} aria-label="Monitor ECG port"
            style={{ marginTop: 12, padding: "10px 12px", borderRadius: 7, background: "#05080A", border: `1px solid ${C.line}`,
              display: "flex", alignItems: "center", gap: 10, fontFamily: "monospace", fontSize: 11, color: C.faint }}>
            <span style={{ width: 22, height: 14, borderRadius: 3, background: "#111", border: "2px solid #4A5358" }} />
            <span>MONITOR · ECG</span>
          </div>
        </aside>
      </div>
      {dragging && dragPoint && (
        <div aria-hidden="true" style={{ position: "fixed", left: dragPoint.x, top: dragPoint.y, transform: "translate(-50%,-50%)", pointerEvents: "none",
          boxShadow: "0 4px 16px #0009", fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center",
          ...(dragging === "pad" ? { width: 30, height: 22, borderRadius: 3, background: "#F4F1E8", border: "1px solid #C9C4B6" }
            : dragging === "trunk" ? { width: 30, height: 18, borderRadius: 3, background: "#2B3238", border: "2px solid #8A949A" }
              : { width: 34, height: 34, borderRadius: "50%", background: LEAD_COLOR[dragging], color: dragging === "LA" ? "#FFF" : "#172027", border: "2px solid #F3F4F4" }) }}>
          {dragging === "pad" || dragging === "trunk" ? "" : dragging}
        </div>
      )}
    </div>
  );
}
