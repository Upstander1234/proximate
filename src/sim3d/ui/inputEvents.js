// inputEvents.js: the keyboard and mouse events another input (touch buttons, a controller)
// sends, so the game keeps one rule for what each press does. They are dispatched on the page
// so window listeners, the capturing ones included, meet them the way they meet real input.
const keyOf = (code) => (code === "Space" ? " " : code.startsWith("Key") ? code.slice(3).toLowerCase() : code.startsWith("Shift") ? "Shift" : code);

export function sendKey(type, code, target = document.body) {
  target.dispatchEvent(new KeyboardEvent(type, { code, key: keyOf(code), shiftKey: false, bubbles: true, cancelable: true }));
}

export function sendMouse(type, extra = {}, target = document.body) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 });
  for (const [k, v] of Object.entries(extra)) Object.defineProperty(e, k, { value: v });
  target.dispatchEvent(e);
}
