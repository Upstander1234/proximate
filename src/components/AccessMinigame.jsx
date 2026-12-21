import { useState, useEffect, useRef } from "react";
import { C } from "../theme.js";
import { accessDifficulty, veinVisibility, veinPalpability, ivPhenotype, IV_PHENOTYPE_EFFECT, ivOversizeBlows, ivLeaksDistal } from "../access.js";
import { ioJudge } from "../minigameRules.js";
import { assistToleranceMult } from "../procedureAssist.js";
import { PROCEDURE_OUTCOME } from "../procedureOutcome.js";
import MinigameVitalsStrip from "./MinigameVitalsStrip.jsx";
import EquipmentCard from "./EquipmentCard.jsx";
import HintToggle from "./HintToggleMinigame.jsx";
import { veinDirection, angleFromHub, hubSide, hubPoint, ioOffsetPoint, ioOffsetValue } from "../airAccessDragRules.js";
import { clientToView } from "../procDragRules.js";

// Real IV cannulation sub-sites within a limb the player has already
// selected from the main action menu (region stays the outer choice, so
// g.ivSites/dosing/labels — which key off region, not exact vein — are
// completely unaffected; this is purely the "give the player several real
// access points to choose from" layer the operator asked for, contained to
// this component). x is the horizontal fraction along the forearm SVG below
// (0 = wrist/hand end, 1 = elbow end); arteryNear gates the arterial-
// puncture failure mode (the brachial artery runs directly alongside the
// median cubital vein at the AC — it does not run near the hand or mid
// forearm superficial veins).
// Every peripheral vein drains proximally (toward the heart) — so the
// "correct" direction answer is always proximal, same as real anatomy.
// A wrong ("distal") guess is a genuine, real mistake, not a coin flip.
const ARM_SUBSITES = [
  { id: "hand", label: "dorsal hand", maxGauge: 20, x: 0.12, visMod: -0.05, widthMod: 0.65, arteryNear: false, trueDirection: "proximal" },
  { id: "forearm", label: "forearm (cephalic)", maxGauge: 18, x: 0.5, visMod: 0, widthMod: 1, arteryNear: false, trueDirection: "proximal" },
  { id: "ac", label: "antecubital (median cubital)", maxGauge: 16, x: 0.86, visMod: 0.18, widthMod: 1.35, arteryNear: true, trueDirection: "proximal" },
];
const LEG_SUBSITES = [
  { id: "foot", label: "dorsal foot", maxGauge: 20, x: 0.14, visMod: -0.05, widthMod: 0.65, arteryNear: false, trueDirection: "proximal" },
  { id: "saphenous", label: "saphenous", maxGauge: 16, x: 0.6, visMod: 0.05, widthMod: 1, arteryNear: false, trueDirection: "proximal" },
];
const LIMBS_ARM = ["armR", "armL"];
const IV_SITE_LABEL_PREFIX = { armR: "right ", armL: "left ", legR: "right ", legL: "left " };
const GAUGES = [14, 16, 18, 20, 22, 24];

// A single generic hold-to-fill helper for the confirmation sequence's own
// two hold gestures (advance the catheter off the needle; flush the line) —
// reuses the exact same press-and-hold idiom the insert phase already
// established rather than inventing a second control scheme.
function useHoldFill(active, setter) {
  useEffect(() => {
    if (!active) return undefined;
    const iv = setInterval(() => setter(p => Math.min(1, p + 0.03)), 30);
    return () => clearInterval(iv);
  }, [active, setter]);
}

// A real, interactive replacement for the flat "click IV/IO, roll a die"
// procedures — uncap, position/angle, insert slowly, watch for the real
// clinical confirmation sign (flash for IV, a "pop" through the cortex for
// IO). Difficulty (vein/landmark tolerance, angle/depth bands) is driven
// entirely by accessDifficulty() — real physiology fields, not a hidden
// probability roll. IV and IO share this shell (uncap -> position/angle ->
// insert -> result) since the real skill shape is the same; the visual
// metaphor and target bands differ, computed per-kind below. Airway
// procedures (ETT/laryngoscopy/cric/SGA) are their own, structurally
// different mini-games — not a variant of this component.
//
// onResolve(outcome, detail) — a PROCEDURE_OUTCOME value plus an optional
// detail string (a miss reason for FAILED, unused for the others). App.jsx's
// resolveAccessMinigame() does everything after that: re-invokes the
// original action on SUCCESS (so PK/IV-line, artificialAirway, etc. effects
// land exactly as they always did), charges a real, escalating retry cost on
// FAILED, or closes for free (but now visibly, via the same resolver) on
// CANCELLED. This is the single entry point every mini-game resolves
// through — there is no separate onCancel prop anymore.

const IO_SITE_LABEL = { armR: "right proximal humerus", armL: "left proximal humerus", legR: "right proximal tibia", legL: "left proximal tibia", torso: "sternal (manubrium)" };

export default function AccessMinigame({ open, kind, site, attempts, pat, assist, interrupted, onResolve, onDialogue, counts, inventory }) {
  // IV step sequence, matching the real 4-phase skill: "assess" (choose the
  // exact vein, inspect/palpate it, estimate its direction, pick a gauge) ->
  // "insert" (angle + lateral deviation + depth + advancement velocity, all
  // at once) -> a confirmation sequence ("flashCheck" -> "advance" ->
  // "withdraw" -> "occlude" -> "flush") that surfaces the real, distinct
  // failure taxonomy (infiltration/arterial puncture/blown vein/failed
  // attempt) instead of one instantaneous release->flash->done gesture. IO
  // keeps its original, simpler uncap->position->insert shape (a landmark-
  // and-drill skill, not a vein-finding one).
  const [step, setStep] = useState(kind === "io" ? "uncap" : "assess");
  const [subSite, setSubSite] = useState(null); // IV only: chosen ARM_SUBSITES/LEG_SUBSITES id
  const [inspected, setInspected] = useState(false);
  const [palpated, setPalpated] = useState(false);
  const [palpating, setPalpating] = useState(false);
  const [directionGuess, setDirectionGuess] = useState(null); // "proximal" | "distal" | null
  // Which side of the site the player has set the needle hub on (IV insert);
  // the press-and-hold advance does nothing until the hub is placed.
  const [hubAt, setHubAt] = useState(null); // "proximal" | "distal" | null
  const [gauge, setGauge] = useState(18);
  const [angle, setAngle] = useState(kind === "io" ? 90 : 20);
  const [lateral, setLateral] = useState(0); // IV insert phase, -1..1
  const [offset, setOffset] = useState(0); // IO landmark position, -1..1
  const [depth, setDepth] = useState(0);
  const [ioPressing, setIoPressing] = useState(false);
  const [holding, setHolding] = useState(false);
  const [flash, setFlash] = useState(null); // terminal outcome key | null (also used as "the stick landed, evaluating" gate for IV's confirm sequence)
  const [catheterAdv, setCatheterAdv] = useState(0);
  const [flushProg, setFlushProg] = useState(0);
  const [arterialCallout, setArterialCallout] = useState(null); // player's flashCheck judgment, IV only
  const [bandPlaced, setBandPlaced] = useState(false);
  const [bandPosition, setBandPosition] = useState(0.1);
  const [padProgress, setPadProgress] = useState(0);
  const [padReady, setPadReady] = useState(false);
  const [dragTool, setDragTool] = useState(null);
  const [dragGauge, setDragGauge] = useState(18);
  const [flipped, setFlipped] = useState(false);
  const [interactionHint, setInteractionHint] = useState("");
  const limbRef = useRef(null);
  const angleRef = useRef(angle);
  const lateralRef = useRef(lateral);
  const depthRef = useRef(depth);
  const draggedGaugeRef = useRef(gauge);
  const holdStartRef = useRef(0);
  useEffect(() => { angleRef.current = angle; }, [angle]);
  useEffect(() => { lateralRef.current = lateral; }, [lateral]);
  useEffect(() => { depthRef.current = depth; }, [depth]);
  useEffect(() => {
    const targetAt = (event) => {
      const element = document.elementFromPoint(event.clientX, event.clientY);
      return element?.closest("[data-iv-target]")?.getAttribute("data-iv-target");
    };
    const positionAt = (clientY) => {
      const bounds = limbRef.current?.getBoundingClientRect();
      if (!bounds || !bounds.height) return bandPosition;
      return Math.max(0.04, Math.min(0.96, ((clientY - bounds.top) / bounds.height * 760 - 130) / 500));
    };
    const activeSubsites = LIMBS_ARM.includes(site) ? ARM_SUBSITES : LEG_SUBSITES;
    const activeSubsite = activeSubsites.find(candidate => candidate.id === subSite) || activeSubsites[1] || activeSubsites[0];
    const siteY = 190 + (1 - activeSubsite.x) * 430;
    const bandCorrect = 130 + bandPosition * 500 < siteY - 38;
    const onMove = (event) => {
      if (dragTool === "band-ring") setBandPosition(positionAt(event.clientY));
      if (dragTool === "band" && ["limb", "site"].includes(targetAt(event))) setBandPosition(positionAt(event.clientY));
      if (dragTool === "pad" && targetAt(event) === "site") {
        const next = Math.min(1, padProgress + 0.025);
        setPadProgress(next);
        if (next >= 1) setPadReady(true);
      }
    };
    const onUp = (event) => {
      const target = targetAt(event);
      if (dragTool === "band" && ["limb", "site"].includes(target)) {
        setBandPlaced(true);
        setBandPosition(positionAt(event.clientY));
        setInteractionHint("");
      } else if (dragTool === "gauge" && target === "site") {
        if (!subSite) setInteractionHint("Select a vein site first.");
        else if (!bandPlaced || !bandCorrect) setInteractionHint("Move the band to a clear position above the selected site first.");
        else if (!padReady) setInteractionHint("Scrub the site with the prep pad first.");
        else {
          setGauge(draggedGaugeRef.current);
          setStep("insert");
          setInteractionHint("");
        }
      }
      setDragTool(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragTool, bandPosition, site, subSite, bandPlaced, padReady, padProgress]);

  // IV, reworked per operator instruction: click-and-hold to advance the
  // needle (a continuous press, not a slider drag) while arrow keys adjust
  // insertion angle live mid-advance — matches how a real stick actually
  // feels (one hand holding steady pressure in, the other/wrist fine-tuning
  // angle), rather than two separate discrete slider steps.
  useEffect(() => {
    if (kind !== "iv" || step !== "insert" || flash) return;
    const onKey = (e) => {
      if (e.key === "ArrowLeft") { setAngle(a => Math.max(0, a - 1)); e.preventDefault(); }
      else if (e.key === "ArrowRight") { setAngle(a => Math.min(60, a + 1)); e.preventDefault(); }
      else if (e.key === "ArrowUp") { setLateral(l => Math.max(-1, l - 0.04)); e.preventDefault(); }
      else if (e.key === "ArrowDown") { setLateral(l => Math.min(1, l + 0.04)); e.preventDefault(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [kind, step, flash]);

  useEffect(() => {
    if (!holding || flash) return;
    const iv = setInterval(() => setDepth(d => Math.min(1, d + 0.02)), 30);
    return () => clearInterval(iv);
  }, [holding, flash]);
  // IO advance: depth climbs only while the driver is held. Cleared on release,
  // leave, result and unmount.
  useEffect(() => {
    if (!ioPressing || flash) return;
    const iv = setInterval(() => setDepth(d => Math.min(1, d + 0.01)), 60);
    return () => clearInterval(iv);
  }, [ioPressing, flash]);

  const [advancing, setAdvancing] = useState(false);
  const [flushing, setFlushing] = useState(false);
  useHoldFill(advancing, setCatheterAdv);
  useHoldFill(flushing, setFlushProg);

  if (!open || (kind !== "iv" && kind !== "io")) return null;

  const diff = accessDifficulty(kind, pat);
  // Spec 2.9: a player-chosen margin-of-error multiplier, applied ON TOP of
  // the physiology-derived difficulty above — the real vein position/size
  // doesn't move for an accessibility setting, only how forgiving the
  // acceptance band around it is. 1 at "standard" (unchanged behavior).
  const assistMult = assistToleranceMult(assist);

  if (kind === "iv") {
    const subsites = LIMBS_ARM.includes(site) ? ARM_SUBSITES : LEG_SUBSITES;
    const baseSite = subsites.find(s2 => s2.id === subSite) || subsites[1] || subsites[0];
    // The antecubital layout is stable per patient (access.js ivPhenotype) and
    // changes how wide the target is there; other sites are unaffected.
    const phenotype = IV_PHENOTYPE_EFFECT[ivPhenotype(pat)];
    const active = baseSite.id === "ac" ? { ...baseSite, widthMod: baseSite.widthMod * phenotype.widthMult } : baseSite;
    // Gauge is threaded into the difficulty calc for THIS attempt only —
    // access.js's own bigBoreFactor makes this a no-op at the 18g default.
    const ivDiff = accessDifficulty("iv", pat, { gauge });
    const baseVis = veinVisibility(pat) + active.visMod;
    const basePalp = veinPalpability(pat) + active.visMod * 0.4;
    const veinVis = Math.max(0.15, Math.min(1, baseVis));
    const veinPalp = Math.max(0.25, Math.min(1, basePalp));
    // Palpation reveals a vein inspection alone under-reports (obesity/
    // dehydration bury it from the eye more than the finger, per access.js's
    // own veinPalpability comment) — so the RENDERED visibility, once
    // palpated, is the better of the two signals, not just the visual one.
    const revealedVis = palpated ? Math.max(veinVis, veinPalp * 0.85) : veinVis;
    const angleTol = Math.max(3, 10 - (ivDiff.score - 1) * 5) * assistMult;
    const targetAngle = 22; // real peripheral-IV insertion angle, ~15-30 deg
    // A correct direction estimate (Phase 2) widens the lateral band — the
    // player told the engine which way they think the vein runs, and a
    // right guess means they're genuinely aiming better, not being handed
    // a free pass; a wrong guess narrows it, the real cost of a bad read.
    const guessCorrect = directionGuess === active.trueDirection;
    const baseLateralTol = Math.max(0.12, 0.34 - (ivDiff.score - 1) * 0.12);
    const lateralTol = baseLateralTol * (directionGuess ? (guessCorrect ? 1.35 : 0.7) : 1) * assistMult;
    const rawVeinWidth = Math.max(0.06, 0.16 - (ivDiff.score - 1) * 0.06) * active.widthMod;
    const veinCenter = 0.34 + (ivDiff.score - 1) * 0.16 + rawVeinWidth / 2;
    const veinWidth = Math.min(0.5, rawVeinWidth * assistMult);
    const veinTop = Math.max(0, veinCenter - veinWidth / 2);
    const veinBottom = veinTop + veinWidth;

    const releaseNeedle = () => {
      setHolding(false);
      if (flash) return;
      if (onDialogue && Math.random() < 0.45) onDialogue("procedure_discomfort");
      const a = angleRef.current, lat = lateralRef.current, d = depthRef.current;
      const elapsedS = Math.max(0.15, (performance.now() - holdStartRef.current) / 1000);
      const velocity = d / elapsedS; // depth-fraction per second — a real "how fast did you push it in"

      if (Math.abs(a - targetAngle) > angleTol) { setFlash("angleMiss"); return; }
      if (Math.abs(lat) > lateralTol) { setFlash("lateralMiss"); return; }
      // Too slow on a fragile/hard vein: it rolls out of the way rather
      // than being pierced — a real, teachable distinct miss from angle.
      if (velocity < 0.4 && ivDiff.score > 1.3 && d < veinBottom) { setFlash("rolled"); return; }
      if (d < veinTop) { setFlash("shallow"); return; }
      // Too fast blows through the back wall even at an otherwise fine
      // angle/depth reading — advancement velocity mattering for real,
      // not just angle+depth in isolation.
      const overshoot = d > veinBottom || (velocity > 2.2 && d > veinTop + veinWidth * 0.6);
      if (overshoot) {
        if (active.arteryNear && (a > targetAngle + 7 || d > veinBottom + 0.06)) { setFlash("artery"); return; }
        setFlash("blown");
        return;
      }
      // A real placement — but how close to the boundary it landed decides
      // whether it holds up once flushed (infiltration) or is solid.
      const margin = Math.min(d - veinTop, veinBottom - d, angleTol - Math.abs(a - targetAngle), lateralTol - Math.abs(lat)) /
        Math.max(0.001, Math.min(veinWidth, angleTol, lateralTol));
      // A catheter larger than this vein takes needs a near-perfect stick (margin
      // peaks around 0.5 at dead centre, so double it to a 0-1 quality).
      if (ivOversizeBlows(active.maxGauge, gauge, Math.min(1, margin * 2))) { setFlash("oversize"); return; }
      setFlash(margin < 0.22 ? "marginal" : "solid");
    };

    const advanceCatheter = () => { if (catheterAdv < 1) return; setStep("withdraw"); };
    // The real moment infiltration or an unrecognized arterial puncture
    // reveals itself — swelling/pulsatile backflow appearing only once
    // fluid is actually pushed through, not at the initial flash. Computed
    // once flush completes, then surfaced as an ordinary flash+Continue
    // result screen (same pattern every other outcome in this component
    // uses) rather than resolving instantly out from under the player.
    const finishFlush = () => {
      setFlushing(false);
      setStep("done");
      if (arterialCallout === "arterial" && flash === "artery") { setFlash("arteryCaught"); return; }
      if (arterialCallout === "arterial" && flash !== "artery") { setFlash("arteryFalseAlarm"); return; }
      if (flash === "artery") { setFlash("arteryMissed"); return; }
      if (flash === "marginal") { setFlash("infiltration"); return; }
      // Placed below an earlier puncture on this limb: it leaks out that hole.
      if (ivLeaksDistal(pat, site, active.x)) { setFlash("leak"); return; }
      setFlash("success");
    };
    const finishTerminal = () => {
      if (flash === "success") { onResolve(PROCEDURE_OUTCOME.SUCCESS, { gauge }); return; }
      onResolve(PROCEDURE_OUTCOME.FAILED, {
        angleMiss: "Wrong angle. Missed the vein entirely, no flashback.",
        lateralMiss: "Off to the side of the vein, no flashback.",
        shallow: "Too shallow, no flash; needle's still subcutaneous.",
        blown: "In too deep; blew through the back wall of the vein.",
        rolled: "The vein rolled out from under the needle, too tentative an approach on a fragile vein.",
        arteryCaught: "Recognized the pulsatile, bright flashback as arterial, held pressure, no catheter advanced. Good catch; site is unusable, try elsewhere.",
        arteryFalseAlarm: "Second-guessed a good venous flash and pulled a working line for nothing.",
        arteryMissed: "Arterial puncture, missed on the flash. Bright, pulsatile return once flushed, and a hematoma is already forming. Hold pressure, try another site.",
        infiltration: "Infiltration. The catheter tip was just outside the vein. It looked fine until you flushed, and the site is visibly swelling now.",
        oversize: `A ${gauge}g catheter is too big for this vein. It blew as the catheter went in. Use a smaller catheter here, or a larger vein.`,
        leak: "The line flushes but fluid pools under the skin. This IV sits below an earlier puncture on the same limb, so it leaks out that hole. Go above it, or use the other arm.",
      }[flash] || "Missed.", { ivMark: ["blown", "artery", "arteryMissed", "infiltration", "oversize"].includes(flash) ? { limb: site, x: active.x } : null });
    };
    const cancel = () => onResolve(PROCEDURE_OUTCOME.CANCELLED);
    const abandon = () => onResolve(PROCEDURE_OUTCOME.ABORTED);
    const terminalMiss = ["angleMiss", "lateralMiss", "shallow", "blown", "rolled", "arteryCaught", "arteryFalseAlarm", "arteryMissed", "infiltration", "oversize", "leak", "success"].includes(flash);

    const RESULT_TEXT = {
      angleMiss: "Wrong angle, no flashback.", lateralMiss: "Off to the side, no flashback.",
      shallow: "Too shallow, no flash.", blown: "Blew through the back wall.",
      rolled: "The vein rolled away.",
      arteryCaught: "Recognized arterial, pressure held, attempt aborted.",
      arteryFalseAlarm: "That was actually venous. Line pulled for nothing.",
      arteryMissed: "Arterial puncture, missed until flush.",
      infiltration: "Infiltration on flush, the tip wasn't in the lumen.",
      oversize: "Catheter too large for this vein.", leak: "Leaking from an earlier puncture above.",
      success: "Catheter secure, line flushes clean. IV established.",
    };

    const siteY = 190 + (1 - active.x) * 430;
    const bandY = 130 + bandPosition * 500;
    const bandCorrect = bandY < siteY - 38;
    const supplyCounts = counts || inventory || {};
    const countFor = (...keys) => {
      for (const key of keys) {
        const value = supplyCounts[key] ?? supplyCounts.catheters?.[key.replace("g", "")];
        if (Number.isFinite(value)) return `x${value}`;
      }
      return "";   // no supply data passed in: show no count rather than a misleading "none"
    };
    const beginToolDrag = (tool, event, selectedGauge) => {
      event.preventDefault();
      setInteractionHint("");
      if (selectedGauge) {
        draggedGaugeRef.current = selectedGauge;
        setDragGauge(selectedGauge);
      }
      setDragTool(tool);
    };
    const chooseSite = (siteId) => {
      if (siteId === subSite) return;
      setSubSite(siteId);
      setPadProgress(0);
      setPadReady(false);
      setInteractionHint("");
    };

    const armSvg = (
      <svg ref={limbRef} viewBox="0 0 360 760" preserveAspectRatio="xMidYMid meet"
        style={{ width: "100%", height: "min(76vh, 760px)", maxWidth: 430, touchAction: "none", overflow: "visible",
          cursor: step === "insert" && !flash ? (holding ? "grabbing" : "crosshair") : "default" }}
        onPointerDown={(event) => {
          if (step === "insert" && !flash && hubAt && event.target.closest("[data-iv-target='site']")) {
            setHolding(true);
            holdStartRef.current = performance.now();
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          if (event.target.closest("[data-iv-target='site']") && step === "assess") {
            const siteId = event.target.closest("[data-iv-target='site']").getAttribute("data-site-id");
            if (siteId) chooseSite(siteId);
          }
          if (event.target.closest("[data-iv-target='band']")) {
            setDragTool("band-ring");
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerMove={(event) => {
          if (holding) {
            const bounds = limbRef.current?.getBoundingClientRect();
            if (bounds) setLateral(Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2)));
          }
        }}
        onPointerUp={() => { if (holding) releaseNeedle(); }}
        onPointerCancel={() => { if (holding) releaseNeedle(); }}>
        <defs>
          <linearGradient id="ivLimbShade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#9DA4A8" />
            <stop offset="0.24" stopColor="#E8EAEB" />
            <stop offset="0.53" stopColor="#F4F5F5" />
            <stop offset="0.8" stopColor="#C8CCCE" />
            <stop offset="1" stopColor="#9CA2A5" />
          </linearGradient>
          <linearGradient id="ivLimbHighlight" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ivVein" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={flash === "artery" ? "#C74D52" : "#9F7D9B"} />
            <stop offset="1" stopColor={flash === "artery" ? "#8C282B" : "#766487"} />
          </linearGradient>
          <filter id="ivLimbShadow" x="-30%" y="-10%" width="160%" height="130%">
            <feGaussianBlur stdDeviation="13" />
          </filter>
        </defs>
        <ellipse cx="180" cy="405" rx="88" ry="298" fill="#000" opacity="0.35" filter="url(#ivLimbShadow)" />
        {LIMBS_ARM.includes(site) ? (
          <>
            <path d="M114 22 Q108 83 120 152 L126 222 Q130 284 140 343 L147 525 Q149 569 157 592 Q161 601 154 610 L141 624 Q136 630 140 636 Q143 642 149 637 L160 628 Q165 624 165 631 L159 644 Q156 651 149 653 Q140 656 136 664 Q133 671 140 675 Q146 679 153 674 L163 667 Q158 681 155 697 L148 724 Q145 738 155 741 Q165 743 167 734 L169 709 Q170 703 172 709 L173 734 Q174 743 183 743 Q192 743 194 734 L195 709 Q196 703 198 709 L201 733 Q202 742 211 740 Q220 738 219 728 L216 708 Q216 702 219 708 L228 726 Q233 738 224 741 Q230 738 230 724 L215 665 Q210 641 204 624 Q199 609 197 592 Q199 584 203 575 L218 399 Q225 328 223 275 L230 194 Q241 122 232 54 Q226 23 207 18 Z"
              fill="url(#ivLimbShade)" stroke="#858C90" strokeWidth="2" data-iv-target="limb" />
            <path d="M135 42 Q132 140 146 228 Q154 323 161 427 L165 574 Q167 595 169 608 Q174 626 177 651"
              fill="none" stroke="url(#ivLimbHighlight)" strokeWidth="24" opacity="0.66" pointerEvents="none" />
            <path d={flipped ? "M164 686 Q169 681 174 686 M181 688 Q186 683 191 688 M198 688 Q203 683 208 688 M214 685 Q219 681 223 686" : "M143 664 Q150 668 157 663 M150 678 Q159 682 168 677"}
              fill="none" stroke="#969DA0" strokeWidth="2" opacity="0.55" pointerEvents="none" />
            <path d="M141 215 Q177 229 221 213 M145 539 Q174 550 203 535 M155 603 Q177 611 199 602"
              fill="none" stroke="#A3A9AC" strokeWidth="2" opacity="0.5" pointerEvents="none" />
          </>
        ) : (
          <>
            <path d="M116 22 Q107 82 117 155 L128 250 Q130 326 138 390 L143 558 Q143 612 135 653 Q127 681 101 701 Q75 723 82 738 Q97 751 152 738 L203 721 Q230 712 228 695 Q226 682 207 672 Q188 661 188 637 L193 560 L211 389 Q219 320 217 255 L232 153 Q242 73 226 24 Q183 5 116 22 Z"
              fill="url(#ivLimbShade)" stroke="#858C90" strokeWidth="2" data-iv-target="limb" />
            <path d="M134 39 Q129 152 148 267 Q156 366 158 476 L159 610 Q154 664 126 702"
              fill="none" stroke="url(#ivLimbHighlight)" strokeWidth="25" opacity="0.64" pointerEvents="none" />
            <path d="M83 716 Q140 724 218 697 M138 248 Q174 260 219 246 M143 558 Q168 568 193 556"
              fill="none" stroke="#A3A9AC" strokeWidth="2" opacity="0.48" pointerEvents="none" />
          </>
        )}
        <path d={flipped ? "M184 152 C163 211 203 272 173 330 C152 384 196 436 174 492 C161 530 177 553 180 579" :
          "M176 145 C198 208 160 266 185 322 C207 375 163 432 186 486 C199 525 181 548 179 579"}
          fill="none" stroke="url(#ivVein)" strokeWidth={Math.max(5, veinWidth * 15)} strokeLinecap="round"
          opacity={step === "assess" ? 0.28 + revealedVis * 0.3 : 0.42 + revealedVis * 0.5} pointerEvents="none" />
        {active.arteryNear && step !== "assess" && <path d="M145 145 C163 214 139 270 159 323 C178 373 143 430 165 486"
          fill="none" stroke="#A84343" strokeWidth="5" opacity="0.24" pointerEvents="none" />}
        {step === "assess" && subsites.map((candidate) => {
          const y = 190 + (1 - candidate.x) * 430;
          return (
            <g key={candidate.id} role="button" aria-label={`Choose ${candidate.label}`} data-iv-target="site" data-site-id={candidate.id}
              onClick={() => chooseSite(candidate.id)} style={{ cursor: "pointer" }}>
              <circle cx="180" cy={y} r="29" fill="transparent" />
              <circle cx="180" cy={y} r={subSite === candidate.id ? 12 : 8}
                fill={subSite === candidate.id ? C.amber : "#C5AFC5"} stroke="#45424B" strokeWidth="2" />
              {subSite === candidate.id && <circle cx="180" cy={y} r="21" fill="none" stroke={C.amber} strokeWidth="2" opacity="0.8" />}
            </g>
          );
        })}
        {bandPlaced && (
          <g data-iv-target="band" onPointerDown={(event) => { event.stopPropagation(); setDragTool("band-ring"); }}
            style={{ cursor: "ns-resize" }}>
            <ellipse cx="180" cy={bandY} rx="63" ry="17" fill="none" stroke="#F4F4F2" strokeWidth="13" />
            <ellipse cx="180" cy={bandY} rx="63" ry="17" fill="none" stroke="#D94946" strokeWidth="5" />
            <path d={`M169 ${bandY - 15} L190 ${bandY - 15} L190 ${bandY + 15} L169 ${bandY + 15} Z`} fill="#D94946" />
          </g>
        )}
        {padProgress > 0 && <circle cx="180" cy={siteY} r="31" fill="none" stroke="#111820" strokeWidth="5" opacity="0.75" />}
        {padProgress > 0 && <circle cx="180" cy={siteY} r="31" fill="none" stroke="#77C7D3" strokeWidth="5"
          strokeDasharray={`${padProgress * 195} 195`} transform={`rotate(-90 180 ${siteY})`} />}
        {step !== "assess" && (
          <g data-iv-target="site">
            <circle cx="180" cy={siteY} r="24" fill="transparent" />
            <circle cx="180" cy={siteY} r="7" fill={flash === "solid" ? "#62C887" : flash === "marginal" ? "#E3A33A" : "#9D6C8F"}
              stroke="#F5F3F4" strokeWidth="2" />
          </g>
        )}
        {(step === "insert" || step === "flashCheck" || step === "advance" || step === "withdraw" || step === "occlude" || step === "flush") && (() => {
          // The needle runs from the hub through the site; depth slides the
          // tip forward along that line, lateral shifts it across the vein.
          const pivot = { x: 180, y: siteY };
          const hub = hubAt ? hubPoint(angle, hubAt, pivot, HUB_LEN) : { x: 300, y: siteY };
          const len = Math.hypot(pivot.x - hub.x, pivot.y - hub.y) || 1;
          const ux = (pivot.x - hub.x) / len, uy = (pivot.y - hub.y) / len;
          const shift = lateral * 35;
          const tip = { x: pivot.x + ux * depth * 55 + shift, y: pivot.y + uy * depth * 55 };
          const tail = hubAt ? { x: hub.x + ux * depth * 55 + shift, y: hub.y + uy * depth * 55 } : hub;
          const chamber = flash === "artery" ? "artery" : flash === "solid" || flash === "marginal" ? "vein" : null;
          const hubBody = (
            <>
              {hubAt && <line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke="#DDE3E6" strokeWidth="3" strokeLinecap="round" pointerEvents="none" />}
              <circle cx={tail.x} cy={tail.y} r="13" fill="#2A3138" stroke="#D6D9DB" strokeWidth="2" />
              {/* flash chamber: what comes back into it is the only cue */}
              <circle cx={tail.x} cy={tail.y} r="8" fill="#E9EEF0" opacity="0.35" />
              {chamber === "artery" && <circle cx={tail.x} cy={tail.y} r="8" fill="#FF2A2A">
                <animate attributeName="r" values="3;8" dur="0.25s" fill="freeze" />
                <animate attributeName="opacity" values="1;0.5;1" dur="0.7s" begin="0.25s" repeatCount="indefinite" /></circle>}
              {chamber === "vein" && <circle cx={tail.x} cy={tail.y} r="8" fill="#5E0F16">
                <animate attributeName="r" values="1;8" dur="2.2s" fill="freeze" /></circle>}
              <circle cx={tail.x} cy={tail.y} r="22" fill="transparent" />
            </>
          );
          if (step !== "insert" || flash) return (
            <g pointerEvents="none" role={chamber ? "img" : undefined} aria-hidden={chamber ? undefined : "true"}
              aria-label={chamber === "artery" ? "Flash chamber: bright red, fills at once, pulsing"
                : chamber === "vein" ? "Flash chamber: dark red, filling slowly, steady" : undefined}>{hubBody}</g>
          );
          return (
            <HubHandle home={tail} valueNow={angle}
              onDrag={(at) => {
                const side = hubSide(at, pivot);
                if (side) setHubAt(side);
                setAngle(Math.round(angleFromHub(at, pivot)));
              }}
              onPlace={(at) => {
                const side = hubSide(at, pivot);
                if (side) setDirectionGuess(veinDirection(side));
              }}
              onSwap={() => {
                const side = hubAt === "proximal" ? "distal" : "proximal";
                setHubAt(side);
                setDirectionGuess(veinDirection(side));
              }}>
              {hubBody}
            </HubHandle>
          );
        })()}
        {flash === "artery" && <circle cx="180" cy={siteY} r="10" fill="#E33">
          <animate attributeName="r" values="7;11;7" dur="0.6s" repeatCount="indefinite" /></circle>}
      </svg>
    );

    const tileStyle = {
      width: "100%", padding: "8px 7px", background: "#172029", border: `1px solid ${C.line}`,
      borderRadius: 4, color: C.text, cursor: "grab", touchAction: "none", textAlign: "center",
    };
    const instrumentColors = { 14: "#F08A37", 16: "#AEB4BA", 18: "#54B46D", 20: "#E67AA8", 22: "#5B9FE4", 24: "#A98AD1" };
    const title = subSite ? `${IV_SITE_LABEL_PREFIX[site] || ""}${active.label}` : "Choose a vein site";
    const feedback = interactionHint || (subSite && !bandPlaced
      ? "Drag BAND onto the limb, then slide it to a clear position above the site."
      : subSite && !bandCorrect
        ? "Move the band farther toward the heart. Keep it above, not right next to, the site."
        : subSite && !padReady
          ? "Drag PAD to the site and scrub until the prep ring fills."
          : subSite
            ? "Drag a catheter gauge to the prepared site below the band."
            : "Select a marked vein site on the limb to begin.");
    const progressBar = (value) => (
      <div style={{ height: 7, background: "#0D1318", borderRadius: 6, overflow: "hidden", margin: "6px 0 10px" }}>
        <div style={{ width: `${value * 100}%`, height: "100%", background: C.hr, transition: "width 80ms linear" }} />
      </div>
    );
    const gaugeTile = (g) => (
      <button key={g} type="button" aria-label={`Drag ${g} gauge catheter`} onPointerDown={(event) => beginToolDrag("gauge", event, g)}
        style={{ ...tileStyle, opacity: !subSite || !padReady ? 0.56 : 1 }}>
        <svg viewBox="0 0 120 26" width="100%" height="24" aria-hidden="true">
          <path d="M8 13 H39 L48 8 H100 Q108 8 108 13 Q108 18 100 18 H48 L39 13" fill="#D6D9DB" stroke="#7C858C" strokeWidth="1.5" />
          <path d="M9 13 H48" stroke={instrumentColors[g]} strokeWidth="3" />
          <path d="M106 10 V16" stroke="#313941" strokeWidth="2" />
        </svg>
        <span style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
          <b style={{ color: instrumentColors[g] }}>{g}g</b><span>{countFor(`${g}g`, String(g))}</span>
        </span>
      </button>
    );

    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 200, background: "#000C", color: C.text,
        display: "grid", gridTemplateRows: "auto 1fr", padding: "14px 18px", boxSizing: "border-box", overflow: "auto" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
          borderBottom: `1px solid ${C.line}`, paddingBottom: 9, marginBottom: 10 }}>
          <div>
            <div style={{ color: C.amber, fontSize: 14, fontWeight: 700, letterSpacing: 1 }}>PERIPHERAL IV ACCESS</div>
            <div style={{ color: C.faint, fontSize: 11 }}>{title}{attempts > 0 ? ` | Attempt ${attempts + 1}` : ""} | {ivDiff.band} difficulty</div>
          </div>
          <MinigameVitalsStrip />
        </header>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(165px, 0.8fr) minmax(220px, 1.5fr) minmax(118px, 0.7fr)",
          gap: 14, minHeight: 0, alignItems: "center", maxWidth: 1200, width: "100%", margin: "0 auto" }}>
          <section style={{ alignSelf: "stretch", display: "flex", flexDirection: "column", minWidth: 0, overflowY: "auto" }}>
            <div style={{ fontSize: 11, color: C.amber, letterSpacing: 0.7, marginBottom: 8 }}>PROCEDURE NOTES</div>
            {interrupted && !flash && <div style={{ fontSize: 11, color: C.red, background: "#2A1418", padding: 8, borderRadius: 4, marginBottom: 8 }}>
              The patient's condition just changed. Check the alert when you're done, or abandon now.
            </div>}
            <div style={{ background: "#11181E", border: `1px solid ${C.line}`, borderRadius: 4, padding: 9, fontSize: 12, color: C.faint }}>
              {feedback}
            </div>
            {step === "assess" && subSite && (
              <div style={{ marginTop: 10 }}>
                <button onClick={() => setInspected(true)} style={smallButtonStyle}>
                  {inspected ? `Looks ${veinVis > 0.6 ? "well-filled and easy to see" : veinVis > 0.4 ? "faint but visible" : "barely visible"}` : "Look closer"}
                </button>
                {inspected && baseSite.id === "ac" && phenotype.note && <Hint>{phenotype.note}</Hint>}
                <button onPointerDown={() => setPalpating(true)} onPointerUp={() => { setPalpating(false); setPalpated(true); }}
                  onPointerCancel={() => setPalpating(false)} onPointerLeave={() => setPalpating(false)}
                  style={{ ...smallButtonStyle, marginTop: 6, background: palpating ? "#604B25" : "#1B232B" }}>
                  {palpated ? `Feels ${veinPalp > 0.55 ? "bouncy and full" : "thready, but there"}` : "Press and hold to palpate"}
                </button>
              </div>
            )}
            {step === "insert" && !flash && <>
              <Hint>Press and hold the marked site to advance. Steady pressure, not a jab.</Hint>
            </>}
            {(flash === "solid" || flash === "marginal" || flash === "artery") && step === "insert" && <>
              <button type="button" onClick={() => { setArterialCallout("venous"); setStep("flashCheck"); }} style={{ ...smallButtonStyle, marginTop: 8 }}>Connect the line</button>
              <button type="button" onClick={() => { setArterialCallout("arterial"); setStep("flashCheck"); }} style={{ ...smallButtonStyle, marginTop: 5 }}>Pull out and hold pressure</button>
            </>}
            {step === "flashCheck" && arterialCallout === "venous" &&
              <StepButton onClick={() => setStep("advance")}>Advance the catheter off the needle</StepButton>}
            {step === "flashCheck" && arterialCallout === "arterial" &&
              <StepButton onClick={finishFlush}>Hold pressure and document a failed attempt</StepButton>}
            {step === "advance" && <>
              <Hint>Press and hold to slide the catheter forward ({(catheterAdv * 100).toFixed(0)}%).</Hint>
              {progressBar(catheterAdv)}
              <button onPointerDown={() => setAdvancing(true)} onPointerUp={() => setAdvancing(false)}
                onPointerCancel={() => setAdvancing(false)} onPointerLeave={() => setAdvancing(false)} style={smallButtonStyle}>Hold to advance</button>
              <StepButton onClick={advanceCatheter}>{catheterAdv >= 1 ? "Catheter fully advanced" : "Advance fully first"}</StepButton>
            </>}
            {step === "withdraw" && <StepButton onClick={() => setStep("occlude")}>Withdraw the needle</StepButton>}
            {step === "occlude" && <StepButton onClick={() => setStep("flush")}>Apply pressure and connect the line</StepButton>}
            {step === "flush" && <>
              <Hint>Press and hold to flush the line ({(flushProg * 100).toFixed(0)}%).</Hint>
              {progressBar(flushProg)}
              <button onPointerDown={() => setFlushing(true)} onPointerUp={() => setFlushing(false)}
                onPointerCancel={() => setFlushing(false)} onPointerLeave={() => setFlushing(false)} style={smallButtonStyle}>Hold to flush</button>
              <StepButton onClick={finishFlush}>{flushProg >= 1 ? "Flushed, confirm the line" : "Flush fully first"}</StepButton>
            </>}
            {terminalMiss && <>
              <div style={{ marginTop: 10, color: flash === "success" ? "#7CD68A" : C.red, fontSize: 12 }}>{RESULT_TEXT[flash] || ""}</div>
              <StepButton onClick={finishTerminal}>Continue</StepButton>
            </>}
            {!flash && (
              <div style={{ marginTop: "auto", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                {interrupted && <button onClick={abandon} style={{ ...smallButtonStyle, color: C.red }}>Abandon and attend to the patient</button>}
              </div>
            )}
          </section>
          <div style={{ minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", position: "relative",
            background: "radial-gradient(ellipse at center, #182027 0%, #0A0E12 72%)", border: `1px solid ${C.line}`, borderRadius: 6 }}>
            {armSvg}
            {dragTool && <div style={{ position: "absolute", bottom: 8, left: "50%", transform: "translateX(-50%)",
              color: C.text, background: "#11181EDD", border: `1px solid ${C.line}`, borderRadius: 4, padding: "5px 9px", fontSize: 11 }}>
              Drag {dragTool === "band-ring" ? "BAND" : dragTool === "pad" ? "PAD" : dragTool === "gauge" ? `${dragGauge}g` : "BAND"} to the limb
            </div>}
          </div>
          <aside style={{ alignSelf: "center", display: "flex", flexDirection: "column", gap: 7, width: "100%", maxHeight: "82vh", overflowY: "auto" }}>
            <ToolTile title="BAND" count={countFor("band", "tourniquet")} onPointerDown={event => beginToolDrag("band", event)}>
              <svg viewBox="0 0 80 38" width="100%" height="32" aria-hidden="true">
                <ellipse cx="40" cy="19" rx="25" ry="11" fill="none" stroke="#ECECE8" strokeWidth="9" />
                <path d="M35 9 H45 V29 H35 Z" fill="#D94946" />
              </svg>
            </ToolTile>
            <ToolTile title="PAD" count={countFor("pad", "alcoholPrep")} onPointerDown={event => beginToolDrag("pad", event)}>
              <svg viewBox="0 0 80 38" width="100%" height="32" aria-hidden="true">
                <path d="M24 7 L58 4 L62 29 L28 33 Z" fill="#E8ECEE" stroke="#AFB9BE" strokeWidth="2" />
              </svg>
            </ToolTile>
            {GAUGES.map(gaugeTile)}
          </aside>
        </div>
        {!flash && <div style={{ position: "fixed", left: 18, bottom: 14, display: "flex", gap: 7 }}>
          <button onClick={() => setFlipped(value => !value)} style={smallButtonStyle}>
            Flip ({flipped ? "Back" : "Front"})
          </button>
          <button onClick={cancel} style={{ ...smallButtonStyle, color: "#F08080", borderColor: "#B84343", background: "#3A1519" }}>Done</button>
        </div>}
      </div>
    );
  }

  // ---- IO: uncap the driver -> find the landmark -> perpendicular angle
  // is fixed for this shell (real IO technique is perpendicular to the
  // bone; the SKILL is landmark position, not angle hunting the way IV
  // is), then advance until a real "pop" through the cortex — the actual
  // tactile confirmation sign, standing in for IV's flash. Overshooting
  // past the pop depth is a real, distinct failure (through-and-through,
  // past the far cortex), not just "less correct."
  const landmarkTol = Math.max(0.08, 0.32 - (diff.score - 1) * 0.14) * assistMult;
  const popDepth = 0.55 + (diff.score - 1) * 0.1;
  const popBand = 0.08 * assistMult;

  const attemptDrive = () => {
    // Same real-stick moment/probability as the IV path above — the IO
    // driver's own "drive to pop" is this procedure's equivalent physical
    // event, not a separate mechanism.
    if (onDialogue && Math.random() < 0.45) onDialogue("procedure_discomfort");
    setIoPressing(false);
    setFlash(ioJudge(offset, depth, landmarkTol, popDepth, popBand));
  };
  const finish = () => {
    if (flash === "success") { onResolve(PROCEDURE_OUTCOME.SUCCESS); return; }
    onResolve(PROCEDURE_OUTCOME.FAILED, {
      landmark: "Off the landmark; needle skated off the bone.",
      shallow: "No pop yet, still in the periosteum.",
      through: "Drove through the far cortex.",
    }[flash] || "Missed.");
  };
  const cancel = () => onResolve(PROCEDURE_OUTCOME.CANCELLED);
  const abandon = () => onResolve(PROCEDURE_OUTCOME.ABORTED);

  return (
    <MinigameShell equipment={kind === "iv" ? "ivcath" : null} title={`IO: ${IO_SITE_LABEL[site] || "the site"}`} attempts={attempts} diff={diff} pat={pat} interrupted={interrupted}
      diffNote={diff.band !== "routine" ? "landmark obscured, soft tissue swelling" : ""} onCancel={cancel} onAbandon={abandon} flash={flash} finish={finish}
      resultText={flash === "success" ? "Pop! You're through the cortex." : flash === "landmark" ? "Off the landmark." :
        flash === "shallow" ? "No pop yet." : flash === "through" ? "Drove through the far cortex." : ""}>
      <svg viewBox="0 0 200 120" style={{ width: "100%", background: "#0B0F12", borderRadius: 6, marginBottom: 12 }}>
        <defs>
          <linearGradient id="ioSkinGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E3AE87" />
            <stop offset="100%" stopColor="#CD9068" />
          </linearGradient>
          <linearGradient id="ioCortexGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F4EBDA" />
            <stop offset="100%" stopColor="#DCCBA6" />
          </linearGradient>
          <linearGradient id="ioMarrowGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A6906A" />
            <stop offset="100%" stopColor="#7A6748" />
          </linearGradient>
        </defs>
        <path d="M -10 -8 Q 100 -16 210 -8 L 210 20 Q 100 26 -10 20 Z" fill="url(#ioSkinGrad)" />
        <rect x={0} y={20} width={200} height={12} fill="url(#ioCortexGrad)" /> {/* cortex */}
        <path d="M 0 20 Q 100 27 200 20" fill="none" stroke="#B8A27A" strokeWidth={1} opacity={0.6} />
        <rect x={0} y={32} width={200} height={70} fill="url(#ioMarrowGrad)" opacity={0.75} /> {/* medullary cavity */}
        {/* faint trabecular texture inside the marrow space */}
        {[18, 46, 74, 102, 130, 158, 186].map((x) => (
          <line key={x} x1={x} y1={34} x2={x + 6} y2={98} stroke="#00000018" strokeWidth={2} />
        ))}
        {step !== "uncap" && <NeedleLine angle={angle} depth={depth} pivotY={20} depthScale={70} xOffset={offset * 90} vertical />}
        {step === "position" && (
          <IoDriverHandle offset={offset} onChange={setOffset}>
            <rect x={ioOffsetPoint(offset) - 9} y={0} width={18} height={16} rx={3} fill="#5B6670" stroke="#D6D9DB" strokeWidth={1.5} />
            <rect x={ioOffsetPoint(offset) - 16} y={0} width={32} height={30} fill="transparent" />
          </IoDriverHandle>
        )}
        {flash === "success" && <circle cx={100 + offset * 90} cy={20 + popDepth * 70} r={4} fill={C.red || "#E33"} />}
      </svg>
      {step === "uncap" && <StepButton onClick={() => setStep("position")}>Ready the IO driver</StepButton>}
      {step === "position" && (
        <>
          <HintToggle k="ioLandmark" />
          <StepButton onClick={() => setStep("insert")}>Position set, advance</StepButton>
        </>
      )}
      {step === "insert" && !flash && (
        <>
          {depth >= popDepth - popBand / 2 && <Hint>You feel it give.</Hint>}
          <HintToggle k="ioAdvance" />
          <button type="button" onPointerDown={() => setIoPressing(true)} onPointerUp={() => setIoPressing(false)}
            onPointerCancel={() => setIoPressing(false)} onPointerLeave={() => setIoPressing(false)}
            style={{ ...smallButtonStyle, touchAction: "none", padding: 12 }}>Press and hold to drive</button>
          <StickButton onClick={attemptDrive}>Stop and check placement</StickButton>
        </>
      )}
    </MinigameShell>
  );
}

function MinigameShell({ equipment, title, attempts, diff, diffNote, interrupted, onCancel, onAbandon, flash, finish, resultText, children }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "#000C", zIndex: 200,
      display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.panel || "#141A1F", border: `1px solid ${C.line}`, borderRadius: 8,
        padding: 20, width: "min(480px,92vw)" }}>
        <div style={{ fontSize: 14, color: C.amber, marginBottom: 4 }}>
          {title}{attempts > 0 ? ` (attempt ${attempts + 1})` : ""}
        </div>
        <div style={{ fontSize: 11, color: C.faint, marginBottom: 12 }}>
          Difficulty: {diff.band}{diffNote ? `: ${diffNote}` : ""}
        </div>
        <EquipmentCard name={equipment} caption="Catheter and needle" />
        <MinigameVitalsStrip />
        {/* Spec 2.5: sim time keeps running underneath this modal now, so
            the vitals strip above is genuinely live, not a snapshot — and
            when the patient's real condition changes enough to fire a
            visible clinical event (ClinicalEventAlert's own edge-detection,
            App.jsx), this banner and the Abandon button below surface it
            here too, instead of the player only finding out after they
            close the mini-game. */}
        {interrupted && !flash && (
          <div style={{ fontSize: 12, color: C.red, background: "#2A1418", border: `1px solid ${C.red}`,
            borderRadius: 6, padding: "8px 10px", marginBottom: 12 }}>
            The patient's condition just changed. Check the alert once you're done, or abandon now.
          </div>
        )}
        {children}
        {flash && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 13, color: flash === "success" ? "#7CD68A" : C.red, marginBottom: 10 }}>{resultText}</div>
            <StepButton onClick={finish}>Continue</StepButton>
          </div>
        )}
        {!flash && (
          <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
            <button onClick={onCancel} style={{ fontSize: 11, color: C.faint, background: "none", border: "none", cursor: "pointer" }}>
              Cancel attempt
            </button>
            {interrupted && (
              <button onClick={onAbandon} style={{ fontSize: 11, color: C.red, background: "none", border: "none", cursor: "pointer" }}>
                Abandon, attend to the patient
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function NeedleLine({ angle, depth, pivotY, depthScale, xOffset = 0, vertical = false }) {
  const rad = (angle * Math.PI) / 180;
  const cx = 100 + xOffset;
  // Vertical travel now uses the SAME depth*depthScale the vein/pop-depth
  // target rectangles are drawn with (see the veinTop/veinWidth and
  // popDepth math above) — previously this used an unrelated sin(angle)-
  // scaled formula that reached barely a third of the vein rect's own
  // scale, so a needle at a genuinely winning depth visually stopped well
  // short of the vein. "Depth" now means the same thing visually as it
  // does in the win-condition check.
  const tipY = pivotY + depth * depthScale;
  // Horizontal lean is a small, capped cosmetic tilt (shallower angle leans
  // more) — NOT the old tan(angle)-derived traversal of the full vertical
  // depth, which sent the tip up to ~200px sideways at a realistic ~22
  // degree insertion angle. That was invisible back when the vein was
  // drawn as a flat bar spanning the whole width, but the vein is now drawn
  // as a gentle curve that only actually passes through the win-condition
  // target at the fixed entry x (cx) — so the old formula dragged the
  // needle tip visibly away from where the vein bends, even on a
  // successful stick. Keep the tip anchored near the entry point instead.
  const LEAN_MAX = 16;
  const lean = vertical ? 0 : LEAN_MAX * Math.max(0, Math.min(1, 1 - angle / 60)) * depth;
  const tipX = vertical ? cx : cx + lean;
  const tipYClamped = Math.max(pivotY, tipY);
  // The hub (the external end of the needle, x1/y1) used to be pinned at a
  // fixed offset from the entry point regardless of depth, while only the
  // tip moved — so as depth grew, only one end of the line moved and the
  // needle visibly kinked/bent instead of sliding forward as one rigid
  // piece. Translate the WHOLE line by the same (lean, depth) vector the
  // tip moves by, so hub and tip stay a fixed distance apart along a
  // constant angle throughout the advance — it now slides straight in,
  // matching how a real needle only translates along its own axis.
  const translateX = tipX - cx;
  const translateY = tipYClamped - pivotY;
  const hubX = (vertical ? cx : cx - Math.cos(rad) * 40) + translateX;
  const hubY = (vertical ? pivotY - 20 : pivotY - Math.sin(rad) * 40) + translateY;
  return (
    <line x1={hubX} y1={hubY}
      x2={tipX} y2={tipYClamped} stroke={C.text || "#DDE"} strokeWidth={2.5} strokeLinecap="round" />
  );
}

const smallButtonStyle = {
  width: "100%", padding: "7px 8px", background: "#1B232B", border: `1px solid ${C.line}`,
  borderRadius: 4, color: C.text, fontSize: 11, cursor: "pointer", textAlign: "left",
};

function ToolTile({ title, count, onPointerDown, children }) {
  return (
    <button type="button" onPointerDown={onPointerDown} style={{
      width: "100%", padding: "5px 7px", background: "#172029", border: `1px solid ${C.line}`,
      borderRadius: 4, color: C.text, cursor: "grab", touchAction: "none", textAlign: "center",
    }}>
      {children}
      <span style={{ display: "flex", justifyContent: "space-between", gap: 4, fontSize: 10 }}>
        <b>{title}</b><span>{count}</span>
      </span>
    </button>
  );
}

// IV needle hub: its distance from the site in the limb svg (viewBox units).
const HUB_LEN = 70;

// Pointer position in an svg's own user units. getScreenCTM accounts for the
// letterboxing of preserveAspectRatio="meet"; clientToView is the fallback.
function svgPoint(event, svg) {
  const m = svg?.getScreenCTM?.();
  if (m && typeof DOMPoint !== "undefined") {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  return clientToView(event, svg);
}

// The IV needle hub the player grabs (same pointer pattern as ProcMinigame's
// DragHandle). stopPropagation keeps a hub grab from starting the
// press-and-hold advance on the limb svg. Enter/Space swaps the hub to the
// other side of the site; the arrow keys stay on the existing window listener.
function HubHandle({ home, valueNow, onDrag, onPlace, onSwap, children }) {
  const grab = useRef(null);
  const release = () => { grab.current = null; };
  const down = (event) => {
    event.preventDefault(); event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = svgPoint(event, event.currentTarget.ownerSVGElement);
    grab.current = { off: { x: at.x - home.x, y: at.y - home.y }, last: null };
  };
  const move = (event) => {
    const g = grab.current;
    if (!g) return;
    event.stopPropagation();
    const at = svgPoint(event, event.currentTarget.ownerSVGElement);
    g.last = { x: at.x - g.off.x, y: at.y - g.off.y };
    onDrag(g.last);
  };
  const up = (event) => {
    const g = grab.current;
    event.stopPropagation();
    if (g?.last) onPlace(g.last);
    release();
  };
  const key = (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSwap(); }
  };
  return (
    <g role="slider" tabIndex={0} aria-label="Needle hub" aria-valuemin={0} aria-valuemax={60} aria-valuenow={valueNow}
      style={{ cursor: "grab", touchAction: "none" }} onKeyDown={key}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={release} onLostPointerCapture={release}>
      {children}
    </g>
  );
}

// IO driver over the bone: dragged along x only (left/right arrows by 0.02).
function IoDriverHandle({ offset, onChange, children }) {
  const grab = useRef(null);
  const release = () => { grab.current = null; };
  const down = (event) => {
    event.preventDefault(); event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = svgPoint(event, event.currentTarget.ownerSVGElement);
    grab.current = { off: at.x - ioOffsetPoint(offset) };
  };
  const move = (event) => {
    const g = grab.current;
    if (!g) return;
    const at = svgPoint(event, event.currentTarget.ownerSVGElement);
    onChange(Math.round(ioOffsetValue(at.x - g.off) * 100) / 100);
  };
  const key = (event) => {
    const step = event.key === "ArrowLeft" ? -0.02 : event.key === "ArrowRight" ? 0.02 : 0;
    if (!step) return;
    event.preventDefault();
    onChange(Math.round(Math.max(-1, Math.min(1, offset + step)) * 100) / 100);
  };
  return (
    <g role="slider" tabIndex={0} aria-label="IO driver position" aria-valuemin={-1} aria-valuemax={1}
      aria-valuenow={offset} style={{ cursor: "grab", touchAction: "none" }} onKeyDown={key}
      onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      {children}
    </g>
  );
}

function Hint({ children }) { return <div style={{ fontSize: 12, color: C.faint, marginBottom: 6 }}>{children}</div>; }

function StepButton({ onClick, children }) {
  return <button onClick={onClick} className="px-3 py-2 rounded w-full"
    style={{ background: C.panelHi || "#1B232B", border: `1px solid ${C.line}`, color: C.text }}>{children}</button>;
}
function StickButton({ onClick, children }) {
  return <button onClick={onClick} className="px-3 py-2 rounded w-full"
    style={{ background: "#2A1418", border: `1px solid ${C.red}`, color: C.red }}>{children}</button>;
}
