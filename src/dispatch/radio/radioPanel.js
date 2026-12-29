// radioPanel.js: the crew's dispatch radio on screen: what has gone over the air on this call, the
// things that can be said now, a line to type and a talk key. It says nothing on its own.
//
// createRadioPanel({ radio, mic, micOn, canvas, clock }) -> { open, toggle(), update(), dispose() }
//   radio   createCallRadio's (./callRadio.js)
//   mic     the call's microphone (../../dialogue/voice/mic.js), or null; micOn() whether it is allowed
//   clock   t -> "14:07"
import { ensureLook } from "../../sim3d/ui/look.js";

const SHOWN = 8;

export function createRadioPanel({ radio, mic = null, micOn = () => false, canvas = null, clock = () => "", mount = document.body }) {
  ensureLook();
  const make = (tag, props = {}, css = "") => Object.assign(document.createElement(tag), props, { style: css });
  const wrap = make("div", { className: "px-glass" }, "position:fixed;right:12px;top:80px;z-index:20;display:none;width:min(360px,86vw);max-height:calc(100vh - 160px);overflow:auto;padding:10px");
  wrap.dataset.dispatchRadio = "1";
  const title = make("div", { className: "px-label", textContent: "Dispatch radio" });
  const log = make("div", {}, "margin:8px 0;display:flex;flex-direction:column;gap:4px;font-size:13px");
  log.setAttribute("aria-live", "polite");
  const keys = make("div", {}, "display:flex;flex-direction:column;gap:6px");
  const input = make("input", { type: "text", maxLength: 300, className: "px-field", placeholder: "Say to dispatch, then Enter" }, "width:100%;box-sizing:border-box;margin-top:8px;font-size:14px");
  input.setAttribute("aria-label", "Say to dispatch");
  const row = make("div", {}, "display:flex;gap:8px;margin-top:8px");
  const button = (text, to = row) => { const b = make("button", { type: "button", className: "px-btn", textContent: text }); to.append(b); return b; };
  const talk = button("Hold to talk"), shut = button("Close");
  wrap.append(title, log, keys, input, row);
  mount.append(wrap);
  let open = false, drawn = "", talking = false;

  function close() { if (!open) return; open = false; wrap.style.display = "none"; input.blur(); canvas?.focus(); }
  function show() {
    open = true; drawn = ""; wrap.style.display = "block";
    if (document.pointerLockElement) document.exitPointerLock();
    update();
  }
  function update() {
    if (!open) return;
    const lines = radio.log().slice(-SHOWN), options = radio.options();
    const canTalk = !!(mic && micOn() && radio.incidentId);
    const medcon = radio.line === "medcon";
    const now = JSON.stringify([lines, options, canTalk, !!radio.incidentId, medcon]);
    if (now === drawn) return;
    drawn = now;
    title.textContent = medcon ? "Medical control" : "Dispatch radio";
    input.placeholder = `Say to ${medcon ? "medical control" : "dispatch"}, then Enter`;
    input.setAttribute("aria-label", `Say to ${medcon ? "medical control" : "dispatch"}`);
    log.replaceChildren(...(lines.length ? lines.map((l) => make("div", { textContent: `${clock(l.t)} ${l.who}: ${l.text}` }, l.who === "Dispatch" || l.who === "Medical control" ? "opacity:0.75" : "")) : [make("div", { textContent: "Nothing on the air." }, "opacity:0.6")]));
    keys.replaceChildren();
    for (const o of options) button(o.label, keys).addEventListener("click", () => { radio.send(o.id); update(); canvas?.focus(); });
    talk.style.display = canTalk ? "" : "none";
    input.disabled = !radio.incidentId;
  }

  const down = () => {
    if (talking || !mic) return;
    talking = true; talk.textContent = "Listening...";
    mic.start().catch(() => { talking = false; talk.textContent = "No microphone"; });
  };
  const up = async () => {
    if (!talking) return;
    talking = false; talk.textContent = "Hold to talk";
    try { const text = await mic.stop(); if (text) { radio.say(text); update(); } } catch (err) { console.warn("radio speech to text failed:", err.message); }
  };
  talk.addEventListener("pointerdown", down);
  talk.addEventListener("pointerup", up);
  talk.addEventListener("pointerleave", up);
  talk.addEventListener("pointercancel", up);
  shut.addEventListener("click", close);
  // Keys typed here must not drive, walk or bag. Releases go through, so a held key still lets go.
  wrap.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Escape") { e.preventDefault(); close(); return; }
    if (e.target !== input || (e.key !== "Enter" && e.code !== "NumpadEnter")) return;
    e.preventDefault();
    if (radio.say(input.value)) input.value = "";
    update();
  });

  return {
    get open() { return open; },
    show, close,
    toggle() { if (open) close(); else show(); },
    update,
    dispose() { up(); wrap.remove(); },
  };
}
