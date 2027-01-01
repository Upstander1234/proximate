// talkBox.js: the line the player types to say something to the person in front of them. Nothing is
// suggested: what to ask is the player's to know. The calm or shout choice is how it is said.
import { ensureLook } from "./look.js";
import { TONE_CHOICES, toneFor } from "../call/micTone.js";

export function createTalkBox({ canvas, onSay, onTone = () => {}, tone = "calm", mount = document.body }) {
  ensureLook();
  const wrap = document.createElement("div");
  wrap.dataset.talkBox = "1";
  wrap.className = "px-glass";
  wrap.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:20;display:none;width:min(560px,80vw);padding:9px 10px 10px";
  const label = document.createElement("div");
  label.className = "px-label";
  const input = document.createElement("input");
  input.type = "text"; input.maxLength = 300;
  input.className = "px-field";
  input.style.cssText = "width:100%;margin-top:7px;font-size:15px";
  const toneRow = document.createElement("div");
  toneRow.dataset.toneChoice = "1";
  toneRow.setAttribute("role", "group");
  toneRow.setAttribute("aria-label", "How to say it");
  toneRow.style.cssText = "display:flex;align-items:center;gap:6px;margin-top:8px";
  const toneCaption = document.createElement("span");
  toneCaption.className = "px-label";
  toneCaption.textContent = "Tone";
  toneCaption.style.cssText = "flex:1";
  toneRow.append(toneCaption);
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:8px;margin-top:8px;justify-content:flex-end";
  const button = (text, go, parent = row) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "px-btn" + (go ? " px-go" : ""); b.textContent = text;
    b.style.cssText = "width:auto;min-width:96px;justify-content:center";
    parent.append(b);
    return b;
  };
  const toneButtons = new Map();
  for (const c of TONE_CHOICES) {
    const b = button(c.label, false, toneRow);
    b.dataset.tone = c.id;
    b.style.cssText = "width:auto;min-width:72px;justify-content:center";
    b.addEventListener("click", () => setTone(c.id));
    toneButtons.set(c.id, b);
  }
  const cancel = button("Close"), send = button("Say it", true);
  wrap.append(label, input, toneRow, row);
  mount.append(wrap);
  let target = null, currentTone = toneFor(tone).id;
  paintTone();

  function paintTone() {
    for (const [id, b] of toneButtons) {
      const on = id === currentTone;
      b.setAttribute("aria-pressed", String(on));
      b.style.opacity = on ? "1" : "0.6";
    }
  }
  function setTone(id, notify = true) {
    if (!TONE_CHOICES.some((c) => c.id === id)) return false;
    currentTone = id;
    paintTone();
    if (notify) onTone(currentTone);
    return true;
  }
  function close() {
    if (!target) return;
    target = null; wrap.style.display = "none"; input.blur(); canvas?.focus();
  }
  function say() {
    const text = input.value, to = target;
    if (!to) return;
    if (!text.trim()) { close(); return; }
    input.value = "";
    onSay(text, to, currentTone);
  }
  cancel.addEventListener("click", close);
  send.addEventListener("click", () => { say(); input.focus(); });
  // Keys typed here must not drive, walk, bag or pause. Releases are let through, so a key held
  // when the box opened still lets go.
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Enter" && e.code !== "Enter" && e.code !== "NumpadEnter") return;
    e.preventDefault();
    say();
  });

  return {
    get open() { return !!target; },
    get tone() { return currentTone; },
    setTone(id) { return setTone(id, false); },
    /** to: { id, name } — who is being spoken to. */
    show(to) {
      target = to; input.value = "";
      label.textContent = `To ${to.name}`;
      input.setAttribute("aria-label", `Say to ${to.name}`);
      wrap.style.display = "block";
      if (document.pointerLockElement) document.exitPointerLock();
      input.focus();
    },
    close,
    dispose: () => wrap.remove(),
  };
}
