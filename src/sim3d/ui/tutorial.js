// tutorial.js: the optional first-call tutorial (the "First-call tutorial" setting, off by default).
// One short card at the top of the screen names the keys that work where the player is now. It
// teaches the controls only: nothing about what to do for the patient, and no button that does a step.
import { ensureLook } from "./look.js";
import { scaleText } from "./settings.js";

export const SETTING = "firstCallTutorial";

/**
 * The card's line for where the player is, or null for no card.
 * s: { call: "available" | "enroute" | "onScene", transport: transport.js phase or null, onFoot,
 *      hasBag, reached (has been beside the patient), cot: "mount" | "ground" | null,
 *      cotHasPatient, partnerDriving }
 */
export function tutorialText(s) {
  switch (s.transport) {
    case "handoff": case "cleared": return null;
    case "atHospital": return s.onFoot
      ? "F opens the rear doors. Hold Q on the cot or the hospital's bed to see what you can do."
      : "You are at the hospital. Press F to get out.";
    case "transporting": return `H radios the hospital. ${s.partnerDriving ? "O takes the wheel back." : "O lets your partner drive."}`;
    case "loading": return s.onFoot
      ? "Your patient is aboard. Press F at the driver's door to get in."
      : "Your patient is aboard. Drive to the hospital on the corner map, or press O and your partner drives.";
    default: break;
  }
  if (s.call === "available") return "Your call is on its way. Esc pauses, and Keys there lists the driving and radio keys.";
  if (!s.onFoot) {
    return s.call === "enroute"
      ? "Drive to the red dot on the corner map. W goes forward, S brakes and reverses, A and D steer, Space brakes. Hold Tab for lights and siren."
      : "You have arrived. Stop, then press F to get out.";
  }
  if (s.call === "enroute") return "To drive on, press F at the driver's door to get back in.";
  if (s.cot === "ground") {
    return s.cotHasPatient
      ? "E takes hold of the cot and lets go. At the back of the ambulance, hold Q on it to load it."
      : "E takes hold of the cot and lets go. Hold Q on it for everything else it does.";
  }
  if (!s.reached) {
    return s.hasBag
      ? "W A S D walks, Shift hurries, and the mouse turns you after a click. F opens doors."
      : "Your bags are inside the ambulance. F opens its side and rear doors. Hold Q on a bag, point at what you want, and let go.";
  }
  return "Hold Q on anything to see what your hands can do, or Tab for yourself. Enter talks to whoever you look at. The cot is in the back of the ambulance.";
}

export function createTutorial({ settings, parent = globalThis.document?.body, doc = globalThis.document }) {
  ensureLook(doc);
  const card = doc.createElement("div");
  card.dataset.tutorial = "1";
  card.className = "px-glass";
  card.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:11;pointer-events:none;"
    + "width:max-content;max-width:min(460px,calc(100vw - 420px));min-width:240px;padding:9px 14px 10px;display:none";
  const head = Object.assign(doc.createElement("div"), { className: "px-label", textContent: "Tutorial (turn off in Settings)" });
  const line = doc.createElement("div");
  card.append(head, line);
  parent.append(card);
  let shown = "", size = 0, reached = false;
  return {
    /** Once a frame. state: see tutorialText; `beside` is true while the player is by the patient; `busy` hides the card. */
    update(state) {
      const v = settings.get();
      // One finished call with it on is the tutorial: it switches itself off.
      if (v[SETTING] && state.transport === "cleared") settings.set(SETTING, false);
      reached ||= !!state.beside;
      const text = v[SETTING] && !state.busy ? tutorialText({ ...state, reached }) ?? "" : "";
      if (text && v.textSize !== size) { size = v.textSize; scaleText(card, v); }
      if (text === shown) return;
      shown = text;
      line.textContent = text;
      card.style.display = text ? "block" : "none";
    },
    dispose: () => card.remove(),
  };
}
