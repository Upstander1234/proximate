// verifyGamepad.mjs: the game controller (sim3d/ui/gamepadMap.js and gamepad.js): every action the
// touch buttons offer has a controller button, and presses reach the game as keys and mouse events.
import { touchLayout } from "../sim3d/ui/touchMap.js";
import { PAD, PAD_DEAD, padLayout, padStick } from "../sim3d/ui/gamepadMap.js";

class FakeEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } }
globalThis.KeyboardEvent = FakeEvent; globalThis.MouseEvent = FakeEvent;
const { createGamepadControls } = await import("../sim3d/ui/gamepad.js");

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };

// Nothing the touch layout offers is out of a controller's reach, and no button does two things.
const contexts = [];
for (const onFoot of [true, false]) for (let bits = 0; bits < 32; bits++) {
  contexts.push({ onFoot, holdingCot: !!(bits & 1) && onFoot, cuff: !!(bits & 2), bag: !!(bits & 4), radio: !!(bits & 8), talk: !!(bits & 16) });
}
for (const session of ["naloxone", "aspirin", "nitro", "epi", "bvm", "adjunct", "suction", "oxygen", "fingerstick", "ecg12"]) contexts.push({ onFoot: true, session });
for (const ctx of contexts) {
  const want = touchLayout(ctx).buttons.map((b) => b.id);
  const got = new Set(Object.values(padLayout(ctx).buttons).map((b) => b.id));
  const missing = want.filter((id) => !got.has(id));
  check(`${JSON.stringify(ctx)}: missing ${missing}`, missing.length === 0);
}
check("a panel and the menu have modes of their own", padLayout({ blocked: true }).mode === "panel" && padLayout({ ring: true }).mode === "ring");
check("the cab has the handbrake and the partner", ["handbrake", "partnerdrive"].every((id) => Object.values(padLayout({}).buttons).some((b) => b.id === id)));
check("on foot has neither", !Object.values(padLayout({ onFoot: true }).buttons).some((b) => b.id === "handbrake"));

const rest = padStick(PAD_DEAD * 0.5, 0), full = padStick(1, 1);
check("a resting stick is still", rest.x === 0 && rest.y === 0);
check("a corner is full, not more", Math.abs(Math.hypot(full.x, full.y) - 1) < 1e-9);

// Presses, through a pretend page and a pretend pad.
const sent = [];
const doc = { body: { dispatchEvent: (e) => sent.push(`${e.type}:${e.code ?? e.button}`) } };
const pad = { connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
const push = (i, v = 1) => { pad.buttons[i] = { pressed: v > 0.5, value: v }; };
let ctx = { onFoot: true }, moved = [], used = 0, looked = 0;
const controls = createGamepadControls({ context: () => ctx, doc, getPad: () => pad,
  move: (v) => moved.push(v), look: () => looked++, cabLook: () => {}, actions: { use: () => used++ }, ring: {} });
const step = () => controls.update(1 / 60);

push(PAD.A); step(); step(); push(PAD.A, 0); step();
check("A uses once per press", used === 1);
push(PAD.X); step(); push(PAD.X, 0); step();
check("X is the door key", sent.join() === "keydown:KeyF,keyup:KeyF");
pad.axes = [0, -1, 1, 0]; step(); pad.axes = [0, 0, 0, 0]; step();
check("left stick walks, then stops", moved.length === 2 && moved[0].y === -1 && moved[1].y === 0);
check("right stick looks", looked === 1);
sent.length = 0; ctx = { onFoot: true, session: "bvm" }; push(PAD.RT); step();
check("RT grips in a close-up", sent.join() === "mousedown:0");
ctx = { onFoot: true }; step();
check("a held button lets go when the close-up ends", sent.join() === "mousedown:0,mouseup:0");
push(PAD.RT, 0); step();
ctx = {}; push(PAD.RT, 0.6); push(PAD.LT, 0.2); pad.axes = [0.5, 0, 0, 0];
const drive = step();
check("triggers are pedals and the stick steers", drive.gas === 0.6 && drive.brake === 0.2 && drive.steer > 0.4);
ctx = { bag: true };
check("RT is not the throttle while it squeezes the bag", step().gas === 0);
controls.dispose();

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
