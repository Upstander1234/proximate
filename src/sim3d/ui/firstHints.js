// firstHints.js: the small on-screen hints on the first call. One tells a new player to click the
// view to look around, the other points at the control that answers the call (P skips the wait
// for the call to come in). They sit at the bottom of the screen, never take the pointer, and each
// goes away once the player has used it, so a player who knows the controls sees neither.
//
// The wording and when each shows are plain data and a pure function, so the Node check
// (src/scripts/verifySmallFixes3.mjs) tests the same rules the game runs. No engine here.
import { ensureLook } from "./look.js";

export const HINT_TEXT = {
  lookMouse: "Click the view to look around",
  lookTouch: "Drag the view to look around",
  answer: "Press P to answer the call now",
};

/**
 * The hint lines to show. state:
 *   touch      a phone or tablet (no P key and no click, so drag to look and no answer hint)
 *   looked     the player has clicked or dragged on the view at least once
 *   answered   the call has come in (the dispatch wait is over, by P or by the timer)
 *   busy       a panel, menu or menu ring has the screen
 * Returns an array of lines, empty when there is nothing to show.
 */
export function hintLines({ touch = false, looked = false, answered = false, busy = false } = {}) {
  if (busy) return [];
  const lines = [];
  if (!looked) lines.push(touch ? HINT_TEXT.lookTouch : HINT_TEXT.lookMouse);
  if (!answered && !touch) lines.push(HINT_TEXT.answer);
  return lines;
}

// What the player has already done, kept for the page so a later call does not show a hint again.
export const HINTS_SEEN = { looked: false, answered: false };
export function resetFirstHints() { HINTS_SEEN.looked = false; HINTS_SEEN.answered = false; }

export function createFirstHints({ canvas = null, parent = globalThis.document?.body, doc = globalThis.document, seen = HINTS_SEEN } = {}) {
  ensureLook(doc);
  const card = doc.createElement("div");
  card.dataset.firstHints = "1";
  card.className = "px-glass";
  card.style.cssText = "position:fixed;left:50%;bottom:54px;transform:translateX(-50%);z-index:9;pointer-events:none;"
    + "max-width:min(360px,calc(100vw - 24px));padding:6px 12px;display:none;text-align:center;"
    + "color:#E8E6DD;font:500 13px/1.45 'Barlow',system-ui,sans-serif;white-space:pre-line";
  parent.append(card);
  // A click on the view is how the player looks around on a computer; a drag on touch.
  const onLook = () => { seen.looked = true; };
  canvas?.addEventListener?.("pointerdown", onLook);
  let shown = "";
  return {
    /** Once a frame. state: { touch, answered, busy }; `looked` also counts a canvas press seen here. */
    update(state = {}) {
      if (state.looked) seen.looked = true;
      if (state.answered) seen.answered = true;
      const text = hintLines({ ...state, looked: seen.looked, answered: seen.answered }).join("\n");
      if (text === shown) return;
      shown = text;
      card.textContent = text;
      card.style.display = text ? "block" : "none";
    },
    dispose() { canvas?.removeEventListener?.("pointerdown", onLook); card.remove(); },
  };
}
