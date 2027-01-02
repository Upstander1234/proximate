// Sim3dMode: the 3D calls mounted inside the app, as a Medical Education shift: one call after another,
// each graded when its debrief closes, until the player ends the shift and gets its score
// (shift/shiftScore.js). Leaving a call from the pause menu ends the shift there. Everything heavy (Babylon, Havok,
// the world, the models) is behind this file's own import, so it only downloads
// when the player opens 3D (RootApp loads it with React.lazy).
import { useEffect, useMemo, useRef, useState } from "react";
import { startCall3d } from "./game/call3d.js";
import { PLAYABLE } from "./call/scenario3d.js";
import { drawCase } from "./call/customCase.js";
import { savedPartnerId } from "../call/partnerRoster.js";
import { savedCrewSeat } from "../call/crewRole.js";
import { createShiftSetup } from "./shift/shiftSetup.js";
import { stationReadiness } from "./shift/stationReadiness.js";
import { cleaningPlan } from "./shift/rigCleaning.js";
import { openCustomizer, savedLook } from "./ui/customize.js";
import { createShiftPanel } from "./shift/shiftPanel.js";
import { SCEN } from "../data/scenarios.js";
import { withSceneBoard } from "../mci/scene.js";
import { openSharedCall } from "./overlay/sharedCall.js";
import { usesLegacy2dFullControls } from "./overlay/fullControls.js";
import { onSceneRequest } from "./call/onScene.js";
import { caseFromUrl } from "../scenarios/variation.js";
import { startPadMenus } from "./ui/gamepad.js";
import { recordCall, recordShift } from "./shift/achievements3d.js";
import { showAchievements } from "./ui/achievementToast.js";
import LoadingScreen from "./ui/LoadingScreen.jsx";
import { LOAD_LABELS } from "./ui/loadProgress.js";
import { loadCallSave, dropCallSave } from "./call/callSave.js";
import { dailyCall } from "./call/dailyCall.js";
import { drawShiftCall, shiftHour } from "./shift/shiftCalls.js";

// One character screen at a time, however often the effect below runs (React runs it twice in development).
let customizing = null;
const ensureLook = () => (savedLook() ? Promise.resolve() : (customizing ??= openCustomizer().finally(() => { customizing = null; })));

export default function Sim3dMode({ onExit, scen: picked = null, level = "paramedic", daily = false }) {
  const dailyInfo = useMemo(() => (daily ? dailyCall() : null), [daily]);
  const canvasRef = useRef(null);
  const hudRef = useRef(null);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  // What the loading bar under the canvas says is loading (ui/loadProgress.js) and, while a call
  // reports its stages (ui/loadStages.js), the real share of the call build that is done.
  const [stage, setStage] = useState(LOAD_LABELS.scene);
  const [loadProgress, setLoadProgress] = useState(null);

  const leave = useRef(onExit);
  useEffect(() => { leave.current = onExit; }, [onExit]);

  // The shift: the results of the calls run so far, and which call is up (a new one starts each time).
  const shift = useRef({ results: [], panel: null });
  const [round, setRound] = useState(0);
  // What the station's call board says (ui/caseBoard.js): null until it is used, then the case
  // picked there, or { key: null } back in the station waiting for the next one.
  const [board, setBoard] = useState(null);
  // A saved call from before a reload: offer to resume it instead of drawing a new one.
  const resumeBlocked = daily || !!picked || !!board || !!caseFromUrl(location.search) || !!onSceneRequest(location.search, PLAYABLE);
  const [saved] = useState(() => (resumeBlocked ? null : loadCallSave()));
  const [savedChoice, setSavedChoice] = useState(() => (saved ? null : "new"));

  useEffect(() => {
    if (!savedChoice) return;
    let disposed = false, handle = null, controls = null;
    const s = shift.current;
    s.panel ??= createShiftPanel();
    // Dispatch decides what the call is, from the same city population, hour and place rules the
    // dispatch center uses; none twice in a shift until every call has been run.
    const done = new Set(s.results.map((r) => r.scen));
    // ?onscene: the test shortcut plays the call it names, already on scene (call/onScene.js).
    // A case picked in Medical Education Mode wins over it.
    // A case picked on the menu or at the board; without one, the call is drawn when it is needed.
    const chosen = daily ? dailyInfo.scen : board ? board.key : picked;
    // ?case=CODE (scenarios/variation.js): that scenario, with the same variation every time.
    // loadScenario reads the same code from the address, so the two always agree.
    const recase = chosen || board ? null : caseFromUrl(location.search);
    const onScene = chosen || board ? null : onSceneRequest(location.search, PLAYABLE);
    const autoHour = !chosen && !recase && !onScene ? shiftHour() : null;
    const drawn = autoHour != null ? drawShiftCall({ hour: autoHour, played: [...done] }) : null;
    const pool = [drawn?.scen ?? PLAYABLE[0]];
    const scen = chosen ?? recase?.scen ?? onScene ?? pool[0];
    const resume = savedChoice === "resume" && saved && !picked && !board ? saved : null;
    const params = resume ? { ...resume.params } : daily ? { scen, case: dailyInfo.code } : onScene ? { scen, onscene: "1" }
      : drawn ? { scen, hour: autoHour } : { scen };
    // ?fire: a building fire near where the call starts (world/fire.js), to see and try it.
    const query = new URLSearchParams(location.search);
    const fire = query.get("fire");
    if (fire !== null) params.fire = fire;
    // ?season=spring|summer|autumn|winter fixes the world's season for a call, as ?case fixes the call.
    const season = query.get("season");
    if (season !== null) params.season = season;
    if (!chosen && !resume) params.board = "wait";
    else if (board && !resume) Object.assign(params, { at: "board", dispatch: "8" }); // s from the pick to the tones [G]
    // Picked at the board: the scene is built again around that call.
    const onBoard = (choice) => { setReady(false); setBoard({ key: choice.key ?? drawCase(choice.random, done) }); };
    // A call counts toward achievements once, whether it ends in the view or in the controls over it.
    let counted = false;
    const count = (result) => {
      if (counted) return;
      counted = true;
      showAchievements(recordCall(result));
    };
    const finish = () => {
      if (!s.results.length) { leave.current?.(); return; }
      showAchievements(recordShift(s.results));
      const single = !!picked && !board;
      s.panel.summary(s.results, { onDone: () => leave.current?.(),
        title: single ? "Case done" : "End of shift", backLabel: single ? "Back to the case list" : "Back to the menu" });
    };
    // A finished call brings its result; the pause menu's Leave brings none and ends the shift.
    // It is called from inside the call's own frame, so the call is thrown away on the next tick.
    const onLeave = (result) => {
      const h = handle; handle = null; setReady(false);
      setTimeout(() => { h?.dispose(); controls?.dispose(); }, 0);
      if (result) dropCallSave(); // the call is finished, not resumable
      if (!result) { if (daily) { leave.current?.(); return; } finish(); return; }
      // A multi-patient scene carries its triage tags and transport order into the shift screens (mci/scene.js).
      const shown = withSceneBoard(result, SCEN[result.scen]);
      s.results.push(shown);
      count(shown);
      if (daily) { s.results.pop(); s.panel.daily(shown, { date: dailyInfo.date, onDone: () => leave.current?.() }); return; }
      if (picked && !board) { finish(); return; } // one picked case: its score, then back to the case list
      const setup = createShiftSetup();
      const plan = cleaningPlan({ items: stationReadiness(setup.get()).items, used: result.usedStock ?? [] });
      const cleaning = { ...plan, onRestock: () => { if (setup.get().limited) setup.set({ stock: undefined }); } };
      s.panel.between(shown, s.results.length, { onNext: () => { setBoard((b) => b && { key: null }); setRound((n) => n + 1); }, onEnd: finish, cleaning });
    };
    // First play: the player makes their character before the call (not on the test shortcut).
    (onScene ? Promise.resolve()
      : (!savedLook() ? Promise.resolve().then(() => { if (!disposed) setStage(LOAD_LABELS.character); }) : Promise.resolve()).then(() => ensureLook()))
      // The named switch keeps the 2D controls only for a case that cannot finish in 3D yet
      // (overlay/fullControls.js). Every other picked case runs in 3D with no iframe.
      .then(() => (disposed || !chosen || resume || !usesLegacy2dFullControls(scen) ? null : openSharedCall({ scen, level, onDebrief: count, onClose: () => canvasRef.current?.focus(),
        // Closing the controls' debrief: back to the case list, or to the board it came from.
        onDone: () => (board ? setBoard({ key: null }) : leave.current?.()) })
        .catch((e) => { console.warn(e.message); return null; })))
      .then((c) => {
        if (disposed) { c?.dispose(); return null; }
        controls = c;
        if (!disposed) { setStage(LOAD_LABELS.scene); setLoadProgress(null); }
        const callParams = resume ? { ...resume.params } : { ...params, partner: savedPartnerId(), crewRole: savedCrewSeat() };
        return startCall3d({ params: callParams, canvas: canvasRef.current, hud: hudRef.current, onLeave, onBoard, patientHost: c?.bridge ?? null,
          saveCall: !picked && !daily, savedCall: resume,
          shiftSetup: createShiftSetup(), onLoad: (p) => { if (!disposed) { setStage(p.label); setLoadProgress(p.fraction); } } });
      })
      .then((h) => {
        if (!h) return;
        // Unmounted while the models were still loading: throw the scene away.
        if (disposed) h.dispose();
        else { handle = h; setReady(true); }
      })
      .catch((e) => { if (!disposed) setError(e.message ?? String(e)); });
    return () => { disposed = true; handle?.dispose(); controls?.dispose(); };
  }, [round, picked, level, board, savedChoice, saved, daily, dailyInfo]);
  useEffect(() => () => { shift.current.panel?.dispose(); }, []);
  useEffect(() => startPadMenus(), []); // a controller on the screens between calls

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0E100E" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      {/* The instrument panel, written by the call itself (game/call3d.js) every frame and hidden
          when there is nothing to read. It carries no React children on purpose: the engine owns
          its text, and the two of them writing to one node is how it ended up empty before. */}
      <div
        ref={hudRef}
        data-call-hud=""
        style={{ position: "fixed", left: 12, bottom: 12, color: "#E8E6DD", font: "500 12px/1.4 'IBM Plex Mono', ui-monospace, monospace",
          background: "#0E100Ecc", borderRadius: 3, padding: "6px 10px", pointerEvents: "none", display: "none" }}
      />
      {error ? (
        <div
          style={{ position: "fixed", left: 12, bottom: 40, color: "#E8E6DD", font: "500 12px/1.4 'IBM Plex Mono', ui-monospace, monospace",
            background: "#0E100Ecc", borderRadius: 3, padding: "6px 10px", pointerEvents: "none" }}
        >
          {`3D failed to start: ${error}`}
        </div>
      ) : !ready && savedChoice ? (
        <LoadingScreen fixed label={stage} expectedMs={9000} progress={loadProgress}
          hint="The first load takes the longest. Later loads come from this browser's cache." />
      ) : null}
      {ready ? (
        <div style={{ position: "fixed", left: "50%", top: "50%", width: 6, height: 6, margin: -3, borderRadius: 3,
          background: "#fffc", boxShadow: "0 0 0 1px #0008", pointerEvents: "none" }} />
      ) : null}
      {saved && !savedChoice ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 20, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "#0E100E" }}>
          <div style={{ boxSizing: "border-box", width: "100%", maxWidth: 420, padding: "18px 20px", color: "#E8E6DD", background: "#151C1F", border: "1px solid #2C444E", borderRadius: 10, font: "15px/1.45 system-ui, sans-serif" }}>
            <div style={{ marginBottom: 6, fontWeight: 600 }}>A call is saved</div>
            <div style={{ marginBottom: 14, color: "#B7C8CF" }}>
              {`The call in progress was saved at ${new Date(saved.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button type="button" onClick={() => setSavedChoice("resume")}
                style={{ padding: "9px 14px", font: "14px system-ui, sans-serif", color: "#0B1214", background: "#7FD0E8", border: 0, borderRadius: 6, cursor: "pointer" }}>Resume call</button>
              <button type="button" onClick={() => { dropCallSave(); setSavedChoice("new"); }}
                style={{ padding: "9px 14px", font: "14px system-ui, sans-serif", color: "#E8F2F5", background: "#1C2A33", border: "1px solid #3B5562", borderRadius: 6, cursor: "pointer" }}>Start new call</button>
              <button type="button" onClick={() => leave.current?.()}
                style={{ padding: "9px 14px", font: "14px system-ui, sans-serif", color: "#E8F2F5", background: "transparent", border: "1px solid #3B5562", borderRadius: 6, cursor: "pointer" }}>Leave</button>
            </div>
          </div>
        </div>
      ) : null}
      {error ? (
        <button type="button" onClick={() => leave.current?.()}
          style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", padding: "10px 18px",
            font: "15px system-ui, sans-serif", color: "#e8f2f5", background: "#1c2a33", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" }}
        >
          Back to the menu
        </button>
      ) : null}
    </div>
  );
}
