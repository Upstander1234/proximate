// gamepadMap.js: what each controller button does, as plain data. No DOM and no engine here.
// What can be pressed right now comes from the same table as the touch buttons (./touchMap.js),
// so a new action is added once; this file only says which button it sits on.
import { touchLayout } from "./touchMap.js";

// Button numbers of the W3C "standard" mapping (Xbox names; a PlayStation pad's cross is A).
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// A worn stick rests off center, and a resting trigger is not always zero. [G]
export const PAD_DEAD = 0.15, STEER_DEAD = 0.05, TRIGGER_ON = 0.35, PEDAL_DEAD = 0.05;

// Walking and driving: the ids are touchMap.js's, plus the two only a seated driver needs.
const BODY = {
  use: PAD.A, me: PAD.Y, door: PAD.X, view: [PAD.RS, PAD.BACK], pause: PAD.START, letgo: PAD.B,
  talk: PAD.LB, radio: PAD.RB, squeeze: PAD.RT, push: PAD.RT,
  pump: PAD.UP, valve: PAD.DOWN, dump: PAD.LEFT, markbp: PAD.RIGHT,
  handbrake: PAD.B, partnerdrive: PAD.UP,
};
// The close-ups at the patient.
const HANDS = {
  grip: PAD.RT, putdown: PAD.B, pause: PAD.START,
  plunger: PAD.A, squeeze: PAD.A, thumb: PAD.A, wipe: PAD.A,
  twohands: PAD.Y, lube: PAD.Y, swapTank: PAD.Y, strip: PAD.Y,
  depressor: PAD.X, valve: PAD.X,
  rollL: PAD.LB, less: PAD.LB, flowDown: PAD.LB, shallow: PAD.LB,
  rollR: PAD.RB, more: PAD.RB, flowUp: PAD.RB, deep: PAD.RB,
  tipUp: PAD.UP, tipDown: PAD.DOWN,
  lastwire: PAD.LB, nextwire: PAD.RB, lean: PAD.Y,
  lastbottle: PAD.LB, nextbottle: PAD.RB, putback: PAD.X, saychew: PAD.A, sayopen: PAD.X, flip: PAD.Y,
};
const CAB = [
  { id: "handbrake", code: "Space", hold: true },
  { id: "partnerdrive", code: "KeyO" },
];

/**
 * ctx is touchLayout()'s (./touchMap.js). Returns { mode, buttons }: mode is "panel" (a menu or
 * form has the screen), "ring" (the interaction menu), "hands" (a close-up), "walk" or "drive";
 * buttons maps a button number to the entry it presses.
 */
export function padLayout(ctx = {}) {
  if (ctx.blocked) return { mode: "panel", buttons: {} };
  if (ctx.ring && !ctx.session) return { mode: "ring", buttons: {} };
  const mode = ctx.session ? "hands" : ctx.onFoot ? "walk" : "drive";
  const table = mode === "hands" ? HANDS : BODY;
  const buttons = {};
  const put = (spec) => {
    for (const i of [table[spec.id]].flat()) if (i !== undefined && !buttons[i]) buttons[i] = spec;
  };
  for (const spec of touchLayout(ctx).buttons) put(spec);
  if (mode === "drive") for (const spec of CAB) put(spec);
  return { mode, buttons };
}

/** A stick to { x, y } in -1..1 (y down), dead in the middle and full at the rim. */
export function padStick(x = 0, y = 0, dead = PAD_DEAD) {
  const len = Math.hypot(x, y);
  if (!(len > dead)) return { x: 0, y: 0 };
  const k = Math.min(1, (len - dead) / (1 - dead)) / len;
  return { x: x * k, y: y * k };
}
