// talkBox.js: the line the player types to say something to the person in front of them. Nothing is
// suggested: what to ask is the player's to know.
import { ensureLook } from "./look.js";

export function createTalkBox({ canvas, onSay, mount = document.body }) {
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
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:8px;margin-top:8px;justify-content:flex-end";
  const button = (text, go) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "px-btn" + (go ? " px-go" : ""); b.textContent = text;
    b.style.cssText = "width:auto;min-width:96px;justify-content:center";
    row.append(b);
    return b;
  };
  const cancel = button("Close"), send = button("Say it", true);
  wrap.append(label, input, row);
  mount.append(wrap);
  let target = null;

  function close() {
    if (!target) return;
    target = null; wrap.style.display = "none"; input.blur(); canvas?.focus();
  }
  function say() {
    const text = input.value, to = target;
    if (!to) return;
    if (!text.trim()) { close(); return; }
    input.value = "";
    onSay(text, to);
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
