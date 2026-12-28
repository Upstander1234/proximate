// captions.js: what is being said, on screen as it is heard, with who said it. Shown for
// every spoken line (patient, bystander, partner, dispatch). Off in the settings for players
// who want nothing on screen; the scene feed still keeps the words.
// Wording comes from the line itself; nothing here adds to it.

const HOLD_S = 2.2, PER_CHAR_S = 0.055, MAX_LINES = 3; // how long a line stays up [G]

export function createCaptions({ parent = globalThis.document?.body, doc = globalThis.document } = {}) {
  if (!doc || !parent) return { show() {}, setEnabled() {}, setScale() {}, dispose() {} };
  const box = doc.createElement("div");
  box.setAttribute("aria-live", "polite");
  box.setAttribute("data-captions", "");
  box.style.cssText = "position:fixed;left:50%;bottom:118px;transform:translateX(-50%);z-index:12;max-width:min(760px,86vw);"
    + "display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;font:16px system-ui,sans-serif;";
  parent.append(box);
  let enabled = true;
  const timers = new Set();

  /** Show a line. who: the speaker as the player knows them ("Your partner", "The patient"). */
  function show(who, text) {
    if (!enabled || !text) return;
    const line = doc.createElement("div");
    line.style.cssText = "background:rgba(10,12,16,0.72);color:#F2F0EA;padding:5px 10px;border-radius:6px;line-height:1.35;text-align:center;";
    if (who) {
      const name = doc.createElement("span");
      name.textContent = `${who}: `;
      name.style.cssText = "color:#BFD3E6;font-weight:600;";
      line.append(name);
    }
    line.append(doc.createTextNode(text));
    box.append(line);
    while (box.children.length > MAX_LINES) box.firstChild.remove();
    const t = setTimeout(() => { line.remove(); timers.delete(t); }, (HOLD_S + PER_CHAR_S * text.length) * 1000);
    timers.add(t);
  }

  return {
    show,
    setEnabled(v) { enabled = !!v; if (!enabled) box.replaceChildren(); },
    setScale(k) { box.style.zoom = String(k); },
    dispose() { for (const t of timers) clearTimeout(t); box.remove(); },
  };
}
