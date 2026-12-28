// freeLook.js: hold Option (Alt on other keyboards) to look round without turning. The mouse
// turns the body on foot and steers at the wheel; while this key is down it only moves the head.
export function bindFreeLook(canvas, { signal, onChange, win = globalThis, doc = globalThis.document } = {}) {
  let held = false, tookLock = false;
  const release = () => {
    if (!held) return;
    held = false;
    // Give the pointer back only if this key took it, so mouse turning carries on afterwards.
    if (tookLock && doc.pointerLockElement === canvas) doc.exitPointerLock?.();
    tookLock = false;
    onChange?.(false);
  };
  win.addEventListener("keydown", (e) => {
    if (e.key !== "Alt") return;
    e.preventDefault(); // Alt alone would focus the browser's menu bar
    if (held) return;
    held = true;
    tookLock = doc.pointerLockElement !== canvas;
    if (tookLock) canvas.requestPointerLock?.()?.catch?.(() => {});
    onChange?.(true);
  }, { signal });
  win.addEventListener("keyup", (e) => { if (e.key === "Alt") { e.preventDefault(); release(); } }, { signal });
  win.addEventListener("blur", release, { signal }); // switching away never sends the keyup
  return { get held() { return held; } };
}
