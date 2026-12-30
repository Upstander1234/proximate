// jotPad.js: the player's own notes during a call. A blank pad: nothing is written on it but the time
// at the start of a line, and what goes after it is the player's to choose. The radio patch, the
// handover, the bay's questions and the chart show the notes beside them (call/transportUi.js).
import { ensureLook, FONT } from "./look.js";

const BARE = /(^|\n)\d\d:\d\d ?$/; // a last line that holds only its time

/** The pad's text with a fresh timed line at the end, replacing an unused one. */
export function withNewLine(text, time) {
  const kept = text.replace(BARE, "").replace(/\n+$/, "");
  return `${kept}${kept ? "\n" : ""}${time} `;
}

/** What the player actually wrote: the lines with something after their time. */
export const written = (text) => text.split("\n").filter((l) => l.replace(/^\d\d:\d\d ?/, "").trim()).join("\n");

export function createJotPad({ canvas, time, mount = document.body }) {
  ensureLook();
  const wrap = document.createElement("div");
  wrap.dataset.jotPad = "1";
  wrap.className = "px-glass";
  wrap.style.cssText = "position:fixed;right:12px;top:18%;z-index:20;display:none;width:min(340px,80vw);padding:9px 10px 10px";
  const label = Object.assign(document.createElement("div"), { className: "px-label", textContent: "Notes" });
  const area = Object.assign(document.createElement("textarea"), { rows: 10, className: "px-field", spellcheck: false });
  area.setAttribute("aria-label", "Your notes");
  area.style.cssText = `display:block;width:100%;box-sizing:border-box;margin-top:7px;font:14px/1.6 ${FONT.mono};resize:vertical`;
  const shut = Object.assign(document.createElement("button"), { type: "button", className: "px-btn", textContent: "Close" });
  shut.style.cssText = "width:auto;min-width:96px;justify-content:center;margin:8px 0 0 auto";
  wrap.append(label, area, shut);
  mount.append(wrap);
  let open = false;

  function close() {
    if (!open) return;
    open = false; wrap.style.display = "none"; area.blur(); canvas?.focus();
  }
  function show() {
    open = true;
    wrap.style.display = "block";
    area.value = withNewLine(area.value, time());
    if (document.pointerLockElement) document.exitPointerLock();
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
    area.scrollTop = area.scrollHeight;
  }
  shut.addEventListener("click", close);
  // Keys typed here must not drive, walk, bag or pause. Releases are let through, so a key held
  // when the pad opened still lets go.
  area.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Escape") { e.preventDefault(); close(); return; }
    if ((e.code !== "Enter" && e.code !== "NumpadEnter") || e.shiftKey) return;
    e.preventDefault();
    area.setRangeText(`\n${time()} `, area.selectionStart, area.selectionEnd, "end");
    area.scrollTop = area.scrollHeight;
  });

  return {
    get open() { return open; },
    get notes() { return written(area.value); },
    show, close,
    toggle() { if (open) close(); else show(); },
    dispose: () => wrap.remove(),
  };
}
