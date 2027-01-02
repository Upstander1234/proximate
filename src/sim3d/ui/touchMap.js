// touchMap.js: which touch buttons are on screen, as plain data. No DOM and no engine here, so
// another front end (a gamepad layer, a mod, a native wrapper) can reuse the same table.
//
// A button is one of:
//   { id, label, code }            tap: the key goes down and up
//   { id, label, code, hold }      held for as long as the finger is on it
//   { id, label, mouse, hold }     the left mouse button, held (gripping in a close-up)
//   { id, label, action }          a named action the caller supplies
// `code` is a KeyboardEvent.code the game already listens for, so touch adds no second rule
// for any action.

const tap = (id, label, code) => ({ id, label, code });
const held = (id, label, code, extra = {}) => ({ id, label, code, hold: true, ...extra });
const grip = (label = "Grip") => ({ id: "grip", label, mouse: true, hold: true, primary: true });
const down = tap("putdown", "Put down", "Escape");

/** The close-ups at the patient (interact/*Session.js), by the name call3d.js gives them. */
const SESSIONS = {
  trauma: [grip("Press"), down],
  naloxone: [grip(), tap("plunger", "Plunger", "Space"), down],
  aspirin: [grip(), tap("saychew", "Say chew", "KeyT"), down],
  nitro: [grip(), held("rollL", "Turn left", "KeyQ"), held("rollR", "Turn right", "KeyE"),
    tap("sayopen", "Say open up", "KeyT"), down],
  epi: [grip(), tap("flip", "Turn over", "KeyQ"), down],
  bvm: [grip("Seal mask"), held("squeeze", "Squeeze bag", "KeyB"), tap("twohands", "Partner on bag", "KeyR"), down],
  adjunct: [grip(), held("rollL", "Roll left", "KeyQ"), held("rollR", "Roll right", "KeyE"),
    held("tipUp", "Tip up", "KeyW"), held("tipDown", "Tip down", "KeyS"),
    tap("depressor", "Depressor", "KeyT"), held("lube", "Lube", "KeyL"), down],
  suction: [grip(), held("thumb", "Thumb port", "Space"), held("less", "Vacuum down", "KeyQ"),
    held("more", "Vacuum up", "KeyE"), down],
  oxygen: [grip("Press"), tap("flowDown", "Flow down", "KeyQ"), tap("flowUp", "Flow up", "KeyE"),
    tap("valve", "Tank valve", "KeyF"), tap("swapTank", "Swap tank", "KeyC"), down],
  fingerstick: [grip(), held("shallow", "Shallower", "KeyQ"), held("deep", "Deeper", "KeyE"),
    tap("wipe", "Wipe drop", "Space"), tap("strip", "Use strip", "Enter"), down],
  // The 12-lead close-up. For a controller: touch taps its own strip instead (call3d.js hides these).
  ecg12: [grip("Stick or peel"), tap("lastwire", "Last wire", "KeyQ"), tap("nextwire", "Next wire", "KeyE"),
    tap("lean", "Lean", "KeyW"), down],
  vascular: [grip(), tap("item1", "Item 1", "Digit1"), tap("item2", "Item 2", "Digit2"), tap("item3", "Item 3", "Digit3"),
    tap("item4", "Item 4", "Digit4"), tap("item5", "Item 5", "Digit5"), held("flatter", "Flatter", "KeyQ"),
    held("steeper", "Steeper", "KeyE"), held("thumb", "Thumb", "Space"), down],
};

/**
 * ctx: {
 *   blocked   a panel or the pause menu has the screen
 *   ring      the interaction menu is open
 *   session   a key of SESSIONS while the player's hands are in a close-up, else null
 *   onFoot    walking, as against sitting in the ambulance
 *   holdingCot the cot is in the player's hands
 *   cuff      a manual BP cuff is on the arm
 *   bag       the mask is on and nobody else is squeezing
 *   radio     the radio patch can be opened now
 *   talk      somebody can be spoken to and the microphone can be used
 *   holdToggle  held keys are pressed once to latch, so labels say what they do without "Hold"
 * }
 * Returns { stick, look, buttons }.
 */
export function touchLayout(ctx = {}) {
  if (ctx.blocked) return { stick: false, look: false, buttons: [] };
  if (ctx.session && SESSIONS[ctx.session]) return { stick: false, look: true, buttons: SESSIONS[ctx.session] };
  // The menu carries its own Close; drag still aims nothing while it is up.
  if (ctx.ring) return { stick: false, look: false, buttons: [] };
  const buttons = [
    { id: "use", label: "Use", action: "use", primary: true },
    { id: "me", label: "Me", action: "self" },
    tap("door", ctx.onFoot ? "Door" : "Get out", "KeyF"),
    ...(ctx.onFoot ? [] : [tap("view", "View", "KeyC")]),
    tap("flash", ctx.flashOn ? "Light off" : "Light on", "KeyK"),
    tap("pause", "Pause", "Escape"),
  ];
  if (ctx.holdingCot) buttons.push(tap("letgo", "Let go of cot", "KeyE"));
  if (ctx.cuff) {
    buttons.push(held("pump", "Pump cuff", "KeyH"), held("valve", "Open valve", "KeyV"),
      held("dump", "Dump cuff", "KeyV", { also: ["ShiftLeft"] }), tap("markbp", "Note BP", "KeyM"));
  }
  if (ctx.bag) buttons.push(held("squeeze", "Squeeze bag", "KeyB"));
  if (ctx.compressing) buttons.push(held("push", "Push", "Space"));
  // The same key the keyboard holds to speak. Not with a cuff on, where that key is the valve.
  if (ctx.talk && !ctx.cuff) buttons.push(held("talk", ctx.holdToggle ? "Talk" : "Hold to talk", "KeyV"));
  if (ctx.radio) buttons.push({ id: "radio", label: "Radio", action: "radio" });
  return { stick: true, look: true, buttons };
}

// The stick's dead middle, and where walking turns into hurrying. [G]
export const STICK_DEAD = 0.14, STICK_HURRY = 0.92;

/** A finger's offset from the stick's center (px) to { x, y } in -1..1, y down the screen. */
export function stickValue(dx, dy, radius) {
  const len = Math.hypot(dx, dy);
  if (!len || len / radius < STICK_DEAD) return { x: 0, y: 0 };
  const k = Math.min(1, len / radius) / len;
  return { x: dx * k, y: dy * k };
}
