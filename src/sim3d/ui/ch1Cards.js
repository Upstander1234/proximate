// ch1Cards.js: Chapter 1's coaching cards, back in the 3D calls where they still help.
// The 2D story showed TutorialCoachmark cards on the first Chapter 1 call. The 3D PATROL
// call is first person with its own hands and interaction ring, so these cards adapt the
// three 2D cards that still apply: sorting actions to Assess, actions taking real time,
// and one busy action at a time. No engine or React here: a small fixed DOM overlay.
//
// Placement: top-left, narrow enough to stay clear of the patient and the crosshair, and
// hidden while the action ring or another panel is open. It never covers the ring.
import { TUTORIAL_STEPS } from "../../tutorialSteps.js";

const ADAPT = [
  {
    id: "tabs", sources: ["tabs"], title: "Assess first",
    caption: "Hold Q on the patient to see what your hands can do. Start with the basics: check that they respond and that they are breathing.",
  },
  {
    id: "actions", sources: ["actions"], title: "Actions take time",
    caption: "Let go of Q over an action to start it. Most things in the field take real time to complete, so think before you commit to one.",
  },
  {
    id: "busy", sources: ["busy-timer"], title: "One thing at a time",
    caption: "While your hands are busy on one action, you cannot start a second one. Plan your first few moves with that in mind.",
  },
];

export const CH1_CARDS = ADAPT.map((c) => ({
  ...c,
  from2d: c.sources.map((target) => TUTORIAL_STEPS.find((s) => s.target === target)?.caption ?? ""),
}));

export const CH1_CARD_COUNT = CH1_CARDS.length;

/** The card at index, or null once the set is finished. */
export function ch1CardAt(index) {
  return index >= 0 && index < CH1_CARDS.length ? CH1_CARDS[index] : null;
}

/**
 * DOM overlay for the cards. update({ show, busy }) once a frame; busy (ring, pause, talk,
 * transport, fine work) hides the card without losing its place. Skip hides it for this call.
 */
export function createCh1Cards({ parent = globalThis.document?.body, doc = globalThis.document } = {}) {
  const root = doc.createElement("div");
  root.dataset.ch1Cards = "1";
  root.className = "px-glass";
  root.setAttribute("role", "note");
  root.setAttribute("aria-label", "Chapter 1 coaching");
  root.style.cssText = "position:fixed;left:8px;top:8px;z-index:12;pointer-events:auto;"
    + "width:min(300px,calc(100vw - 16px));max-height:26vh;overflow:auto;box-sizing:border-box;"
    + "padding:9px 11px 10px;display:none;color:#E8E6DD;font:500 13px/1.45 'Barlow',system-ui,sans-serif;"
    + "background:#0f1c24e6;border:1px solid #3b5562;border-radius:8px";
  root.style.display = "none";
  const head = doc.createElement("div");
  head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;"
    + "font:600 11px/1.2 'Barlow',system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#9CC3CF";
  const count = doc.createElement("span");
  const skip = doc.createElement("button");
  skip.type = "button";
  skip.textContent = "Skip";
  skip.dataset.ch1Skip = "1";
  skip.style.cssText = "pointer-events:auto;min-height:28px;padding:2px 8px;font:600 12px system-ui,sans-serif;"
    + "color:#CFE8F0;background:#16323C;border:1px solid #4A6A78;border-radius:6px;cursor:pointer";
  head.append(count, skip);
  const title = doc.createElement("div");
  title.style.cssText = "font:700 14px/1.25 'Barlow',system-ui,sans-serif;color:#FFD27A;margin-bottom:3px";
  const body = doc.createElement("div");
  const next = doc.createElement("button");
  next.type = "button";
  next.dataset.ch1Next = "1";
  next.style.cssText = "pointer-events:auto;margin-top:7px;min-height:32px;padding:4px 12px;font:600 13px system-ui,sans-serif;"
    + "color:#0f1c24;background:#FFD27A;border:0;border-radius:6px;cursor:pointer";
  root.append(head, title, body, next);
  parent.append(root);

  let index = 0, skipped = false, shown = false, lastBusy = null;
  function render() {
    const card = ch1CardAt(index);
    if (!card) { root.style.display = "none"; root.dataset.ch1Card = "done"; return; }
    root.dataset.ch1Card = card.id;
    count.textContent = `Chapter 1 coaching ${index + 1} / ${CH1_CARD_COUNT}`;
    title.textContent = card.title;
    body.textContent = card.caption;
    next.textContent = index === CH1_CARD_COUNT - 1 ? "Got it" : "Next";
  }
  function advance() { index += 1; if (index >= CH1_CARD_COUNT) index = CH1_CARD_COUNT; render(); }
  const onClickSkip = () => { skipped = true; root.style.display = "none"; root.dataset.ch1Card = "skipped"; };
  const onClickNext = () => advance();
  skip.addEventListener("click", onClickSkip);
  next.addEventListener("click", onClickNext);
  return {
    root,
    get index() { return index; },
    get skipped() { return skipped; },
    get visible() { return shown && !skipped && index < CH1_CARD_COUNT; },
    advance,
    dismiss: onClickSkip,
    update({ show = false, busy = false } = {}) {
      const on = !!show && !busy && !skipped && index < CH1_CARD_COUNT;
      if (on !== shown || (on && lastBusy !== busy)) {
        shown = on;
        lastBusy = busy;
        if (on) render();
        root.style.display = on ? "block" : "none";
      }
    },
    dispose() {
      skip.removeEventListener("click", onClickSkip);
      next.removeEventListener("click", onClickNext);
      root.remove();
    },
  };
}
