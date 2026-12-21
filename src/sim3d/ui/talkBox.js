// talkBox.js: the line the player types to say something to the person in front of them. Nothing is
// suggested: what to ask is the player's to know.
export function createTalkBox({ canvas, onSay, mount = document.body }) {
  const wrap = document.createElement("div");
  wrap.dataset.talkBox = "1";
  wrap.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:20;display:none;width:min(560px,80vw);"
    + "font:14px system-ui,sans-serif;color:#9fd0e0;background:#13202aee;border:1px solid #3b5562;border-radius:8px;padding:8px 10px";
  const label = document.createElement("div");
  const input = document.createElement("input");
  input.type = "text"; input.maxLength = 300;
  input.style.cssText = "width:100%;box-sizing:border-box;margin-top:6px;background:#0d161b;color:#e8eef0;border:1px solid #3b5562;border-radius:6px;padding:8px;font:inherit";
  wrap.append(label, input);
  mount.append(wrap);
  let target = null;

  function close() {
    if (!target) return;
    target = null; wrap.style.display = "none"; input.blur(); canvas?.focus();
  }
  // Keys typed here must not drive, walk, bag or pause. Releases are let through, so a key held
  // when the box opened still lets go.
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Escape") { e.preventDefault(); close(); return; }
    if (e.code !== "Enter" && e.code !== "NumpadEnter") return;
    e.preventDefault();
    const text = input.value, to = target;
    if (!text.trim()) { close(); return; }
    input.value = "";
    onSay(text, to);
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
