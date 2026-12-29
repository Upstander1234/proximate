// StoryScreens: Zero-To-Hero's story screens over the 3D city. Until a screen has a 3D scene of its
// own (scenes/), it is the 2D game itself (App.jsx, embedded) playing the same save, so chapters,
// story scenes, minigames, the phone, shops, the dealer, the garage and the bank all work with the
// campaign's own rules. The 3D city owns the save; this reports every change back through onState.
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import App from "../../App.jsx";
import { startShift3d } from "../life/lifeWorld.js";
import { PLAYABLE } from "../call/scenario3d.js";
import { EXIT_PHASES, isOpenWeek, handsOnDue, screenKey } from "./keys.js";
import { sceneFor } from "./scenes/index.js";
import CprChest3d, { CprCourse3d } from "./cpr/CprChest3d.jsx";
import { CprViewContext } from "./cpr/view.js";
import { VnViewContext } from "../../components/vnView.js";
import VnRoom from "./vn/VnRoom.jsx";
import { createVnStore } from "./vn/store.js";

const CPR_VIEWS = { diner: CprChest3d, course: CprCourse3d };

export default function StoryScreens({ state, panel = null, onState, onClose, onExit }) {
  const [g, setG] = useState(state);
  useEffect(() => { onState(g); }, [g, onState]);
  // A chapter, a shift or the opening that ends back in the open week returns to the city.
  const wasAway = useRef(!isOpenWeek(state));
  const week = isOpenWeek(g);
  useEffect(() => {
    if (!week) wasAway.current = true;
    else if (wasAway.current && !g.life?.pendingCall) onClose();
  }, [week, g.life?.pendingCall, onClose]);

  const [embed] = useState(() => ({
    panel, onExit,
    onState: (next) => { if (!EXIT_PHASES.has(next.phase)) setG(next); },   // a menu screen is never where the story is
    startShift: startShift3d,
    // A call the 3D game can play goes back to the city; any other is run on the 2D screens.
    runIn3d: (s) => {
      if (!PLAYABLE.includes(s.life?.pendingCall?.scen)) return false;
      onClose();
      return true;
    },
    close: () => onClose(),
  }));

  // The visual-novel screens (chapters, story scenes) and the week screen stand in the place's 3D room
  // with its people, and draw no flat art of places or characters.
  const [vn] = useState(() => ({ View: VnRoom, store: createVnStore() }));
  useEffect(() => { vn.store.setSave(g); }, [vn, g]);

  // A screen with a 3D scene that was opened from inside the 2D one (the week screen's "Get dressed").
  const [inner, setInner] = useState(null);
  const onPanel = useCallback((p) => { if (p && sceneFor(p)) setInner(p); }, []);

  const call = g.life?.pendingCall;
  const canClose = week && !handsOnDue(g) && !(call && !PLAYABLE.includes(call.scen));
  const key = inner ?? screenKey(g, panel);
  const scene = sceneFor(key);
  const closeScene = inner ? () => setInner(null) : onClose;
  // On the body: the city's HUD, map and touch controls live there and would otherwise draw over it.
  return createPortal((
    <div data-story-screens="" style={{ position: "fixed", inset: 0, zIndex: 1000, overflow: "auto", background: scene?.overCity ? "transparent" : "#0E100E" }}>
      {scene ? createElement(scene, { g, setG, close: closeScene, exit: onExit, sceneKey: key })
        : (
          <VnViewContext.Provider value={vn}>
            <CprViewContext.Provider value={CPR_VIEWS}><App embed={{ ...embed, onPanel, state: g }} /></CprViewContext.Provider>
          </VnViewContext.Provider>
        )}
      {canClose ? (
        <button type="button" onClick={onClose}
          style={{ position: "fixed", left: 12, top: 8, zIndex: 400, padding: "8px 14px", minHeight: 36, font: "600 14px system-ui, sans-serif",
            color: "#e8f2f5", background: "#1c2a33", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" }}>
          Back to the city
        </button>
      ) : null}
    </div>
  ), document.body);
}
