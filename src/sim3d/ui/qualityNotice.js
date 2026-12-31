// qualityNotice.js: a small on-screen notice when adaptive graphics steps down a level.
const LEVEL_NAMES = { low: "low", medium: "medium", high: "high" };

/** The notice text for a new quality level. */
export function qualityMessage(level) {
  return `Graphics lowered to ${LEVEL_NAMES[level] ?? level} to keep the frame rate smooth.`;
}

let el = null, timer = null;

/** Show the notice for a few seconds. Returns the element, or null without a document. */
export function showQualityNotice(level, { doc = globalThis.document, after = 5000 } = {}) {
  if (!doc?.body) return null;
  if (!el || el.isConnected === false) {
    el = doc.createElement("div");
    el.className = "px-quality-notice";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    doc.body.append(el);
  }
  el.textContent = qualityMessage(level);
  el.hidden = false;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { if (el) el.hidden = true; }, after);
  return el;
}
