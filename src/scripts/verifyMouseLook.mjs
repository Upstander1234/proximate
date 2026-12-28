// The mouse turns and Option/Alt is free look: the key binding (player/freeLook.js) and the
// mouse steering wheel (vehicle/mouseSteer.js). Run: node src/scripts/verifyMouseLook.mjs
import { bindFreeLook } from "../sim3d/player/freeLook.js";
import { createMouseSteer } from "../sim3d/vehicle/mouseSteer.js";

let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log("FAIL", what); } };

const win = new EventTarget(), canvas = {}, doc = { pointerLockElement: null };
canvas.requestPointerLock = () => { doc.pointerLockElement = canvas; return Promise.resolve(); };
doc.exitPointerLock = () => { doc.pointerLockElement = null; };
const seen = [];
const look = bindFreeLook(canvas, { win, doc, onChange: (v) => seen.push(v) });
const key = (type, k) => { const e = new Event(type, { cancelable: true }); e.key = k; win.dispatchEvent(e); return e; };

ok(key("keydown", "Alt").defaultPrevented, "Alt does not reach the browser menu");
ok(look.held && doc.pointerLockElement === canvas, "Alt takes a free mouse");
key("keydown", "Alt"); key("keyup", "Alt");
ok(!look.held && doc.pointerLockElement === null, "and gives it back");
canvas.requestPointerLock();
key("keydown", "Alt"); key("keyup", "Alt");
ok(doc.pointerLockElement === canvas, "a mouse already taken stays taken");
key("keydown", "Alt"); win.dispatchEvent(new Event("blur"));
ok(!look.held, "losing the window drops free look");
ok(seen.join() === "true,false,true,false,true,false", "one change per press and release");
key("keydown", "a");
ok(!look.held, "other keys do nothing");

const w = createMouseSteer();
w.move(150); ok(w.update(1 / 60, 0) === 0.5, "half the travel is half lock, held when stopped");
w.move(1000); ok(w.value === 1, "stops at full lock");
w.move(-2000); ok(w.value === -1, "and the other way");
for (let i = 0; i < 600; i++) w.update(1 / 60, 10);
ok(w.value === 0, "eases to straight while rolling");
w.move(1); ok(w.update(1 / 60, 0) > 0, "a small movement is kept");
w.reset(); ok(w.value === 0, "reset");
w.move(150, 2); ok(w.value === 1, "sensitivity scales the travel");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
