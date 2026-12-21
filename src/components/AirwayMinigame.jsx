import { useState, useRef } from "react";
import { C } from "../theme.js";
import { accessDifficulty } from "../access.js";
import { assistToleranceMult } from "../procedureAssist.js";
import { PROCEDURE_OUTCOME } from "../procedureOutcome.js";
import { capnoPoints } from "../ecg.js";
import { clientToView } from "../procDragRules.js";
import { liftPoint, liftValue, tubePoint, tubeValue, tubeCm, LIFT_TRACK } from "../airAccessDragRules.js";
import MinigameVitalsStrip from "./MinigameVitalsStrip.jsx";
import EquipmentCard from "./EquipmentCard.jsx";

// Real, interactive airway mini-games — laryngoscopy and ETT (which reuses
// laryngoscopy's own view step rather than duplicating it) for now; cric
// and SGA are their own separate sub-batch. Each tests a genuinely
// different real skill, per the approved plan, rather than one shared
// generic interaction reused across all four.
//
// onResolve(outcome, detail) — same PROCEDURE_OUTCOME contract as
// AccessMinigame.jsx's; see that file's own comment for the full rationale.
export default function AirwayMinigame({ open, kind, pat, assist, interrupted, onResolve, onDialogue, onStimulus }) {
  const [step, setStep] = useState("view");
  const [lift, setLift] = useState(50);       // laryngoscope lift/angle, 0-100
  const [locked, setLocked] = useState(false); // view confirmed for this attempt
  const [tubeOffset, setTubeOffset] = useState(0); // ETT tube alignment, -1..1
  const [tubeDepth, setTubeDepth] = useState(0);
  const [flash, setFlash] = useState(null);
  // Placement confirmation, ETT only — the actual highest-stakes teaching
  // point of this whole procedure (an unrecognized esophageal intubation is
  // one of the leading preventable causes of death from this skill in real
  // EMS), and something a depth/angle slider alone can never model: you do
  // not trust tube position from how it felt going in, you PROVE it with
  // real confirmation signs every time, on every tube, no exceptions.
  const [confirm, setConfirm] = useState({ epigastric: false, leftLung: false, rightLung: false, etco2: false });
  // Bug V: where the tube actually went, hidden until the player checks.
  // Esophageal and right-mainstem tubes used to be announced the instant they
  // were passed; in reality you only find out by confirming placement.
  const [misplaced, setMisplaced] = useState(null); // null | "esophageal" | "mainstem"

  if (!open || (kind !== "laryngoscopy" && kind !== "ett")) return null;

  const diff = accessDifficulty("airway", pat);
  // Spec 2.9's accessibility multiplier — see AccessMinigame.jsx's own
  // comment at the identical site. 1 at "standard" (unchanged behavior).
  const assistMult = assistToleranceMult(assist);
  // Harder airway (edema/upperAirwayObstruction): narrower lift window that
  // actually brings the cords into view — a real anterior/obstructed airway
  // needing more precise positioning, not just "more force."
  const liftTol = Math.max(6, 18 - (diff.score - 1) * 8) * assistMult;
  const targetLift = 50;
  const viewGrade = Math.min(4, 1 + Math.floor(Math.abs(lift - targetLift) / liftTol));
  const viewOk = viewGrade <= 2;

  const confirmView = () => {
    // F0 item 23 / F3 spec 2.7: the real blade insertion/laryngoscopy
    // moment — a genuinely different physical stimulus than a needle stick,
    // so it fires the airway-specific gag/cough template
    // (dialogueProvider.js's airway_stimulation_reaction), not
    // procedure_discomfort. Same 45% chance as the access mini-game's
    // stick, reused rather than a new probability invented here; the
    // fireMinigameDialogue helper (App.jsx) itself only speaks for an
    // AWAKE patient, so this is silent (correctly) for the sedated/
    // unconscious intubations this procedure is usually performed on.
    if (onDialogue && Math.random() < 0.45) onDialogue("airway_stimulation_reaction");
    if (onStimulus) onStimulus();
    setLocked(true);
    if (!viewOk) { setFlash("noview"); return; }
    if (kind === "laryngoscopy") { setFlash("success"); return; }
    setStep("pass");
  };

  const cordTol = Math.max(0.1, 0.3 - (diff.score - 1) * 0.12) * assistMult;
  // Real depth target sits at the midpoint of the old fixed 0.4-0.85 band
  // (0.625, half-width 0.225) — the anatomy doesn't move for accessibility,
  // only how forgiving the margin either side of it is.
  const depthTarget = 0.625, depthHalf = 0.225 * assistMult;
  const attemptPass = () => {
    if (tubeDepth < depthTarget - depthHalf) { setFlash("shallow"); return; } // cuff visibly above the cords
    setMisplaced(Math.abs(tubeOffset) > cordTol ? "esophageal" : tubeDepth > depthTarget + depthHalf ? "mainstem" : null);
    setStep("confirm");
  };
  const allConfirmed = confirm.epigastric && confirm.leftLung && confirm.rightLung && confirm.etco2;
  const anyChecked = confirm.epigastric || confirm.leftLung || confirm.rightLung || confirm.etco2;
  // What each check actually finds, given where the tube really is.
  const finding = {
    epigastric: misplaced === "esophageal" ? "gurgling" : "silent",
    leftLung: misplaced === "esophageal" ? "absent" : misplaced === "mainstem" ? "absent" : "present",
    rightLung: misplaced === "esophageal" ? "absent" : "present",
  };
  const secureTube = () => setFlash(misplaced === "esophageal" ? "esophagealUnrecognized"
    : misplaced === "mainstem" ? "mainstemUnrecognized" : "success");
  const pullTube = () => setFlash(misplaced ? `${misplaced}Recognized` : "pulledGood");

  const finish = () => {
    if (flash === "success") { onResolve(PROCEDURE_OUTCOME.SUCCESS, undefined, { reason: "success", viewGrade }); return; }
    onResolve(PROCEDURE_OUTCOME.FAILED, {
      noview: `Grade ${viewGrade} view; cords not adequately visualized.`,
      esophagealRecognized: "Confirmation showed esophageal placement; tube pulled.",
      esophagealUnrecognized: "Unrecognized esophageal intubation: the tube you secured is in the esophagus.",
      mainstemRecognized: "Confirmation showed a right mainstem tube; pulled for another attempt.",
      mainstemUnrecognized: "Unrecognized right mainstem intubation: left lung not ventilated.",
      pulledGood: "Tube pulled; it was actually in the trachea.",
      shallow: "Tube not advanced far enough; cuff still above the cords.",
    }[flash] || "Missed.", { reason: flash || "miss", viewGrade });
  };
  const cancel = () => onResolve(PROCEDURE_OUTCOME.CANCELLED);
  const abandon = () => onResolve(PROCEDURE_OUTCOME.ABORTED);

  // Direct manipulation: the player drags the blade handle and the tube tip
  // themselves (same pointer pattern as ProcMinigame's DragHandle). Each handle
  // is placed with airAccessDragRules' ...Point and read back with ...Value.
  const liftKey = (e) => {
    if (e.key === "ArrowUp") { setLift(l => Math.min(100, l + 2)); e.preventDefault(); }
    else if (e.key === "ArrowDown") { setLift(l => Math.max(0, l - 2)); e.preventDefault(); }
  };
  const tubeKey = (e) => {
    const r2 = (v) => Math.round(v * 100) / 100;
    if (e.key === "ArrowLeft") { setTubeOffset(o => r2(Math.max(-1, o - 0.05))); e.preventDefault(); }
    else if (e.key === "ArrowRight") { setTubeOffset(o => r2(Math.min(1, o + 0.05))); e.preventDefault(); }
    else if (e.key === "ArrowDown") { setTubeDepth(d => r2(Math.min(1, d + 0.02))); e.preventDefault(); }
    else if (e.key === "ArrowUp") { setTubeDepth(d => r2(Math.max(0, d - 0.02))); e.preventDefault(); }
  };
  const liftAt = liftPoint(lift);
  const tubeAt = tubePoint(tubeOffset, tubeDepth);
  const TEETH_Y = 40; // fixed teeth line the cm marks are read against

  const title = kind === "laryngoscopy" ? "Laryngoscopy: direct view" : "Endotracheal intubation";

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000C", zIndex: 200,
      display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.panel || "#141A1F", border: `1px solid ${C.line}`, borderRadius: 8,
        padding: 20, width: "min(480px,92vw)" }}>
        <div style={{ fontSize: 14, color: C.amber, marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 11, color: C.faint, marginBottom: 12 }}>
          Difficulty: {diff.band}{diff.band !== "routine" ? ": anterior/obstructed airway" : ""}
        </div>
        <EquipmentCard name={"laryngoscope"} caption="Laryngoscope handle and blade" />
        <MinigameVitalsStrip />
        {interrupted && !flash && (
          <div style={{ fontSize: 12, color: C.red, background: "#2A1418", border: `1px solid ${C.red}`,
            borderRadius: 6, padding: "8px 10px", marginBottom: 12 }}>
            The patient's condition just changed, check the alert once you're done, or abandon now.
          </div>
        )}

        {/* First-person laryngoscope view: a mouth opening, epiglottis, and
            the cords sliding into frame as lift approaches the target. */}
        <svg viewBox="0 0 200 120" style={{ width: "100%", background: "#0C0505", borderRadius: 6, marginBottom: 12 }}>
          <defs>
            <radialGradient id="oralCavityGrad" cx="50%" cy="35%" r="75%">
              <stop offset="0%" stopColor="#3A1A1A" />
              <stop offset="100%" stopColor="#100707" />
            </radialGradient>
            <linearGradient id="tongueGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C9636F" />
              <stop offset="100%" stopColor="#8C3B45" />
            </linearGradient>
            <linearGradient id="epiGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B8555F" />
              <stop offset="100%" stopColor="#7A3B3B" />
            </linearGradient>
          </defs>
          {/* oral cavity, vignetted so the scope's own "view cone" reads naturally */}
          <ellipse cx={100} cy={60} rx={92} ry={54} fill="url(#oralCavityGrad)" />
          {/* tongue mass filling the lower field, pushed down by blade lift */}
          <path d={`M -10 ${118 - lift * 0.15} Q 100 ${100 - lift * 0.1} 210 ${118 - lift * 0.15} L 210 130 L -10 130 Z`}
            fill="url(#tongueGrad)" opacity={0.9} />
          {(() => {
            const closeness = Math.max(0, 1 - Math.abs(lift - targetLift) / 50);
            const epY = 60 - closeness * 30;
            return (
              <>
                {/* epiglottis, a leaf-shaped flap lifting out of the way as
                    blade lift approaches the correct amount */}
                <path d={`M ${100 - 26} ${epY + 4} Q 100 ${epY - 14 - closeness * 8} ${100 + 26} ${epY + 4} Q 100 ${epY + 20} ${100 - 26} ${epY + 4} Z`}
                  fill="url(#epiGrad)" opacity={0.55 + closeness * 0.4} />
                {closeness > 0.5 && (
                  <>
                    {/* arytenoids + glottic opening, only visible once the
                        epiglottis is lifted enough — the real "grade 1" view */}
                    <ellipse cx={92} cy={epY + 22} rx={6} ry={5} fill="#D8B8AE" opacity={(closeness - 0.5) * 2} />
                    <ellipse cx={108} cy={epY + 22} rx={6} ry={5} fill="#D8B8AE" opacity={(closeness - 0.5) * 2} />
                    <path d={`M 88 ${epY + 20} L 100 ${epY + 34} L 112 ${epY + 20} Z`}
                      fill="#2B1414" opacity={(closeness - 0.5) * 2} />
                    <ellipse cx={100} cy={epY + 20} rx={20} ry={9} fill="none" stroke="#F0D8CE"
                      strokeWidth={1.2} opacity={(closeness - 0.5) * 1.6} />
                  </>
                )}
              </>
            );
          })()}
          {(step === "pass" || step === "confirm") && (
            <>
              {/* upper teeth: the fixed line the tube's cm marks are read against */}
              <path d={`M 70 ${TEETH_Y} Q 100 ${TEETH_Y + 4} 130 ${TEETH_Y}`} fill="none" stroke="#EDE6D6" strokeWidth={3} opacity={0.85} pointerEvents="none" />
              <line x1={tubeAt.x} y1={6} x2={tubeAt.x} y2={tubeAt.y}
                stroke="#E8E4D8" strokeWidth={4} strokeLinecap="round" pointerEvents="none" />
              {/* cm marks printed on the shaft; they travel with the tube */}
              {[14, 16, 18, 20, 22, 24, 26, 28, 30].map(cm => {
                const y = TEETH_Y + (tubeCm(tubeDepth) - cm) * (74 / 16);
                if (y < 8 || y > tubeAt.y - 4) return null;
                return (
                  <g key={cm} pointerEvents="none">
                    <line x1={tubeAt.x - 2.5} y1={y} x2={tubeAt.x + 2.5} y2={y} stroke="#2B2B2B" strokeWidth={0.6} />
                    <text x={tubeAt.x + 4} y={y + 1.6} fontSize={4.5} fill="#E8E4D8">{cm}</text>
                  </g>
                );
              })}
              <circle cx={tubeAt.x} cy={tubeAt.y} r={5} fill="none" stroke="#7CB3D6" strokeWidth={1.5} opacity={0.8} pointerEvents="none" />
            </>
          )}
          {step === "pass" && !flash && (
            <DragGroup role="slider" tabIndex={0} aria-label="Endotracheal tube"
              aria-valuenow={Math.round(tubeCm(tubeDepth))} aria-valuetext={`${Math.round(tubeCm(tubeDepth))} cm at the teeth`}
              onKeyDown={tubeKey} home={tubeAt}
              onPoint={(p) => { const v = tubeValue(p); setTubeOffset(v.offset); setTubeDepth(v.depth); }}>
              <circle cx={tubeAt.x} cy={tubeAt.y} r={11} fill="transparent" />
            </DragGroup>
          )}
          {step === "view" && !locked && (
            <DragGroup role="slider" tabIndex={0} aria-label="Laryngoscope blade handle"
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(lift)}
              onKeyDown={liftKey} home={liftAt} onPoint={(p) => setLift(Math.round(liftValue(p)))}>
              <line x1={LIFT_TRACK.x} y1={liftAt.y} x2={LIFT_TRACK.x + 40} y2={liftAt.y + 6}
                stroke="#B9C0C6" strokeWidth={3} strokeLinecap="round" />
              <rect x={liftAt.x - 6} y={liftAt.y - 14} width={12} height={28} rx={4}
                fill="#5D666E" stroke="#B9C0C6" strokeWidth={1.2} />
              <rect x={liftAt.x - 12} y={liftAt.y - 18} width={24} height={36} fill="transparent" />
            </DragGroup>
          )}
        </svg>

        {step === "view" && !locked && (
          <>
            <button onClick={confirmView} className="px-3 py-2 rounded w-full"
              style={{ background: "#2A1418", border: `1px solid ${C.red}`, color: C.red }}>
              Confirm view
            </button>
          </>
        )}

        {step === "pass" && !flash && (
          <>
            <button onClick={attemptPass} className="px-3 py-2 rounded w-full"
              style={{ background: "#2A1418", border: `1px solid ${C.red}`, color: C.red }}>
              Pass the tube
            </button>
          </>
        )}

        {step === "confirm" && !flash && (
          <>
            <div style={{ fontSize: 12, color: C.faint, marginBottom: 8 }}>
              Never trust placement by feel. Click each site directly to auscultate it, then attach capnography, every tube, every time.
            </div>
            <svg viewBox="0 0 200 110" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 10 }}>
              <ellipse cx={100} cy={50} rx={62} ry={44} fill="#D9A98A" opacity={0.85} />
              {[["leftLung", 72, 34, "L chest"], ["rightLung", 128, 34, "R chest"], ["epigastric", 100, 74, "epigastrium"]].map(([k, x, y, label]) => (
                <g key={k} onClick={() => setConfirm((c) => ({ ...c, [k]: true }))} style={{ cursor: confirm[k] ? "default" : "pointer" }}>
                  <circle cx={x} cy={y} r={13} fill={confirm[k] ? C.hr : C.amber} opacity={confirm[k] ? 0.28 : 0.14} stroke={confirm[k] ? C.hr : C.amber} strokeWidth={1} strokeDasharray={confirm[k] ? undefined : "2,2"} />
                  <text x={x} y={y + 24} textAnchor="middle" fontSize={6} fill={confirm[k] ? C.hr : C.amber} opacity={0.85} style={{ pointerEvents: "none" }}>{confirm[k] ? `${label}: ${finding[k]}` : label}</text>
                </g>
              ))}
            </svg>
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 9, letterSpacing: ".1em", color: confirm.etco2 ? "#3FA65A" : C.faint, marginBottom: 2 }}>WAVEFORM CAPNOGRAPHY</div>
              <svg viewBox="0 0 200 40" onClick={() => setConfirm((c) => ({ ...c, etco2: true }))}
                style={{ width: "100%", height: 36, background: "#04140A", border: `1px solid ${confirm.etco2 ? "#1B3A24" : C.line}`, borderRadius: 4, cursor: confirm.etco2 ? "default" : "pointer" }}>
                {confirm.etco2 && misplaced === "esophageal"
                  ? <><line x1={0} y1={36} x2={200} y2={36} stroke="#3FA65A" strokeWidth="1.4" /><text x={100} y={20} textAnchor="middle" fontSize={7} fill={C.faint}>flat, no CO2 returning</text></>
                  : confirm.etco2
                  ? <polyline points={capnoPoints(38, 14, 200, 40).map((p) => p.join(",")).join(" ")} fill="none" stroke="#3FA65A" strokeWidth="1.4" />
                  : <text x={100} y={23} textAnchor="middle" fontSize={7} fill={C.faint}>click to attach</text>}
              </svg>
            </div>
            <button disabled={!anyChecked} onClick={pullTube} className="px-3 py-2 rounded w-full" style={{ marginBottom: 8,
              background: "#10151A", border: `1px solid ${anyChecked ? C.red : C.line}`, color: anyChecked ? C.red : C.faint,
              cursor: anyChecked ? "pointer" : "not-allowed", opacity: anyChecked ? 1 : 0.6 }}>
              Placement is wrong, pull the tube
            </button>
            <button disabled={!allConfirmed} onClick={secureTube} className="px-3 py-2 rounded w-full"
              style={{ background: allConfirmed ? "#122A18" : "#10151A", border: `1px solid ${allConfirmed ? C.hr : C.line}`,
                color: allConfirmed ? C.hr : C.faint, cursor: allConfirmed ? "pointer" : "not-allowed", opacity: allConfirmed ? 1 : 0.6 }}>
              Placement confirmed, secure the tube
            </button>
          </>
        )}

        {flash && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, color: flash === "success" ? "#7CD68A" : C.red, marginBottom: 10 }}>
              {flash === "success" ? (kind === "laryngoscopy" ? "Cords visualized." : "Tube through the cords, depth right, and placement confirmed: silent over the stomach, equal bilateral breath sounds, real waveform capnography.") :
                flash === "noview" ? `Grade ${viewGrade} view; cords not adequately visualized.` :
                flash === "esophagealRecognized" ? "Gurgling over the stomach, no breath sounds, flat capnography: esophageal. Good catch; tube pulled." :
                flash === "esophagealUnrecognized" ? "You secured a tube in the esophagus. The signs were there: gurgling over the stomach, silent chest, flat capnography." :
                flash === "mainstemRecognized" ? "Breath sounds on the right only: right mainstem. Tube pulled." :
                flash === "mainstemUnrecognized" ? "Breath sounds were absent on the left: the tube is in the right mainstem." :
                flash === "pulledGood" ? "The signs were all good; that tube was in the trachea." :
                "Not advanced far enough."}
            </div>
            <button onClick={finish} className="px-3 py-2 rounded w-full"
              style={{ background: C.panelHi || "#1B232B", border: `1px solid ${C.line}`, color: C.text }}>
              Continue
            </button>
          </div>
        )}

        {!flash && (
          <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
            <button onClick={cancel} style={{ fontSize: 11, color: C.faint, background: "none", border: "none", cursor: "pointer" }}>
              Cancel attempt
            </button>
            {interrupted && (
              <button onClick={abandon} style={{ fontSize: 11, color: C.red, background: "none", border: "none", cursor: "pointer" }}>
                Abandon, attend to the patient
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// A drawn thing the player grabs (blade handle, tube tip). Same pointer pattern
// as ProcMinigame's DragHandle: capture, keep the grab offset, release on
// up/cancel/lost capture. home is the handle's current viewBox point; onPoint
// receives the dragged point with the grab offset removed.
function DragGroup({ home, onPoint, children, ...rest }) {
  const grab = useRef(null);
  const release = () => { grab.current = null; };
  const down = (e) => {
    e.preventDefault(); e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = clientToView(e, e.currentTarget.ownerSVGElement);
    grab.current = { off: { x: at.x - home.x, y: at.y - home.y } };
  };
  const move = (e) => {
    const g = grab.current;
    if (!g) return;
    const at = clientToView(e, e.currentTarget.ownerSVGElement);
    onPoint({ x: at.x - g.off.x, y: at.y - g.off.y });
  };
  return (
    <g {...rest} style={{ cursor: "grab", touchAction: "none" }}
      onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      {children}
    </g>
  );
}
