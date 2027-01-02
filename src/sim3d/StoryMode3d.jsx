// StoryMode3d: Zero-To-Hero in the 3D city, mounted inside the app from the 3D start menu
// (StartMenu3d.jsx). It is dev/lifePad.js without the dev page: the life is kept in a real save
// slot (saves.js, render mode "3d"), so the 2D game can open the same save, and a shift's page
// runs as a 3D call on the same canvas, after which the life resumes. Everything the city does not
// play itself (the opening, chapters, the phone, shops, garage, bank, story minigames, calls with
// no 3D staging) is shown over it by story/StoryScreens.jsx on the same save.
//
// Props: saveId to continue a slot, or a new story: opening (from the first chapter), or path
// (and difficulty) to start in the open week.
import { useCallback, useEffect, useRef, useState } from "react";
import { startLife3d } from "./game/life3d.js";
import { startCall3d } from "./game/call3d.js";
import { closeCall, callParams, isLifeSave } from "./life/lifeWorld.js";
import { probationState } from "../campaign/probation.js";
import { examCallScen, examCallAttempts } from "../campaign/examCalls.js";
import { PLAYABLE } from "./call/scenario3d.js";
import { partnerMoraleOf } from "../campaign/relationships3d.js";
import { creditCall, recordCall } from "./shift/achievements3d.js";
import { showAchievements } from "./ui/achievementToast.js";
import { openStory } from "./menu/storySlot.js";
import { lifeLook } from "./life/lifeLook.js";
import { savedLook, DEFAULT_LOOK } from "./ui/customize.js";
import { writeSave, setSaveRenderMode } from "../saves.js";
import StoryScreens from "./story/StoryScreens.jsx";
import { isOpenWeek, handsOnDue } from "./story/keys.js";

export default function StoryMode3d({ saveId = null, path = "university", difficulty = null, opening = false, onExit }) {
  const canvasRef = useRef(null);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  const [inCall, setInCall] = useState(false);
  const leave = useRef(onExit);
  useEffect(() => { leave.current = onExit; }, [onExit]);
  // Chosen once, so a remount (React runs effects twice in development) keeps the same slot.
  const [slot] = useState(() => openStory({ saveId, path, difficulty, opening }));
  const save = useRef(slot.g);
  const city = useRef(null);
  // The story screen over the city, or null. A story outside the open week starts on one.
  const [screen, setScreen] = useState(() => (isLifeSave(slot.g) && isOpenWeek(slot.g) && !handsOnDue(slot.g) ? null : { panel: null, state: slot.g }));
  const screenUp = useRef(screen);
  useEffect(() => { screenUp.current = screen; }, [screen]);
  // The city is built the first time the open week is reached, then kept.
  const [entered, setEntered] = useState(() => screen === null);

  const keep = useCallback((state) => {
    save.current = state;
    writeSave(slot.id, state, { name: state.saveName || "Zero-To-Hero (3D)", gmode: "career", level: state.level });
    setSaveRenderMode(slot.id, "3d");
  }, [slot]);
  useEffect(() => { if (slot.fresh || slot.adopted) keep(slot.g); }, [slot, keep]);   // a new story, or an old one given its story identity

  const closeScreen = useCallback(() => {
    screenUp.current = null;
    setScreen(null);
    if (city.current) city.current.resume(save.current);
    else setEntered(true);
  }, []);
  const exit = useCallback(() => leave.current?.(), []);

  // A chapter's call (the story screens' own shift, outside the open week): the city makes way for
  // it, and its result goes back to the story screens.
  const [chapter, setChapter] = useState(null);
  const startChapterCall = useCallback((state) => {
    keep(state);
    screenUp.current = null;
    setScreen(null);
    setEntered(false);
    setInCall(true);
    setChapter(state);
  }, [keep]);
  useEffect(() => {
    if (!chapter) return undefined;
    let disposed = false, call = null;
    // Chapter 1's shifts are PATROL's, on campus.
    const patrol = chapter.learningMode === "zth" && !chapter.ch1Done;
    // The first collapse, before any certification: the player passing by (call/bystander.js).
    const collapse = chapter.phase === "campaignHeatStrokeSim";
    // Career exams are real calls worked on scene, scored from how the call goes.
    const examScen = examCallScen(chapter.phase, examCallAttempts(chapter, chapter.phase), PLAYABLE);
    const scen = examScen || chapter.scen;
    const params = collapse ? { scen: chapter.scen, level: "layperson", unit: "bystander" }
      : { scen, level: chapter.level, ...(patrol ? { unit: "patrol", site: (chapter.career?.idx ?? 0) * 397 } : {}) };
    const look = lifeLook(chapter, savedLook() ?? DEFAULT_LOOK);
    // No result means the player left from the pause menu: the call was not finished, so the
    // shift does not move on and the station offers it again.
    const done = (result) => {
      const c = call; call = null;
      setTimeout(() => c?.dispose(), 0);
      setInCall(false);
      setReady(false);
      if (result && !collapse) showAchievements(recordCall(result));
      const state = result && !collapse ? { ...save.current, ...creditCall(save.current, result) }
        : !result && save.current.phase === "kit" ? { ...save.current, phase: "station" } : save.current;
      keep(state);
      setChapter(null);
      screenUp.current = { panel: null, state, callResult: result };
      setScreen(screenUp.current);
    };
    (async () => {
      const c = await startCall3d({ canvas: canvasRef.current, params, look, onLeave: done });
      if (disposed) { c.dispose(); return; }
      call = c;
      setReady(true);
    })().catch((e) => { if (!disposed) setError(e?.message ?? String(e)); });
    return () => { disposed = true; call?.dispose(); };
  }, [chapter, keep]);

  useEffect(() => {
    if (!entered) return undefined;
    let disposed = false, call = null;
    const canvas = canvasRef.current;

    async function life() {
      if (disposed) return;
      setReady(false);
      const handle = await startLife3d({
        canvas, save: save.current, onSave: keep,
        onLeave: (state) => { keep(state); leave.current?.(); },
        onScreen: (state, panel) => { keep(state); screenUp.current = { panel, state }; setScreen({ panel, state }); },
        // A page: the call takes the canvas; when the player leaves the call, the life resumes.
        onCall: (state, pending) => {
          keep(state);
          setInCall(true);
          setTimeout(async () => {
            const h = city.current; city.current = null; h?.dispose();
            if (disposed) return;
            const t0 = performance.now();
            const look = lifeLook(state, savedLook() ?? DEFAULT_LOOK); // the save's character, in the job's clothes
            const probation = probationState(state, pending.jobId);
            call = await startCall3d({ canvas, params: callParams(pending, { probation: JSON.stringify(probation), partnerMorale: String(partnerMoraleOf(save.current)) }), look,
              onLeave: (result) => {
                // The call's own result, or what it knows where the player left it (pause menu).
                const r = result ?? call?.callResult?.() ?? null;
                const c = call; call = null;
                setTimeout(() => c?.dispose(), 0);
                const next = closeCall(save.current, { callHours: (performance.now() - t0) / 3.6e6, result: r });
                // Only a finished call counts toward achievements: in this browser's record and the story's.
                if (result) showAchievements(recordCall(result));
                keep(result ? { ...next, ...creditCall(next, result) } : next);
                setInCall(false);
                life().catch(fail);
              } });
            if (disposed) { call.dispose(); call = null; }
          }, 0);
        },
      });
      if (disposed) { handle.dispose(); return; }
      city.current = handle;
      if (screenUp.current) handle.openScreen(screenUp.current.panel ?? "hub");
      setReady(true);
    }
    const fail = (e) => { if (!disposed) setError(e?.message ?? String(e)); };
    life().catch(fail);
    return () => {
      disposed = true;
      city.current?.sync(save.current);   // a story screen may have moved the save on
      city.current?.dispose(); city.current = null;
      call?.dispose();
    };
  }, [entered, keep]);

  const hudButton = { position: "fixed", left: 12, zIndex: 14, padding: "8px 14px", minHeight: 40, font: "600 14px system-ui, sans-serif",
    color: "#e8f2f5", background: "#0f1c24d9", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" };
  return (
    <div style={{ position: "fixed", inset: 0, background: "#0E100E" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      {ready && !inCall && !screen ? (
        <>
          <button type="button" style={{ ...hudButton, top: 204 }} onClick={() => city.current?.openScreen("phone")}>Phone</button>
          <button type="button" style={{ ...hudButton, top: 252 }} onClick={() => city.current?.openScreen("hub")}>Week and town</button>
        </>
      ) : null}
      {ready ? (
        <div style={{ position: "fixed", left: "50%", top: "50%", width: 6, height: 6, margin: -3, borderRadius: 3,
          background: "#fffc", boxShadow: "0 0 0 1px #0008", pointerEvents: "none" }} />
      ) : entered ? (
        <div style={{ position: "fixed", left: 12, bottom: 12, color: "#E8E6DD", font: "500 12px/1.4 'IBM Plex Mono', ui-monospace, monospace",
          background: "#0E100Ecc", borderRadius: 3, padding: "6px 10px", pointerEvents: "none" }}>
          {error ? `3D failed to start: ${error}` : "Loading the city..."}
        </div>
      ) : null}
      {error ? (
        <button type="button" onClick={exit}
          style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", padding: "10px 18px",
            font: "15px system-ui, sans-serif", color: "#e8f2f5", background: "#1c2a33", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" }}>
          Back to the menu
        </button>
      ) : null}
      {screen ? <StoryScreens state={screen.state} panel={screen.panel} callResult={screen.callResult} onState={keep} onClose={closeScreen} onExit={exit} onCall={startChapterCall} /> : null}
    </div>
  );
}
