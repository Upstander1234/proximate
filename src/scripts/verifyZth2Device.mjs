// Drag placement for the device minigame (src/deviceDragRules.js) and the IM
// skin-taut step.
import { readFileSync } from "node:fs";
import { VIEW, LANDMARK, BANDS, valueAtPoint, judgePlacement } from "../deviceDragRules.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS ", m); } else { fail++; console.log("FAIL ", m); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// 1. Bands, written out so a changed constant in the module fails here.
const EXPECT = { finger: [60, 18], toe: [60, 12], strap: [55, 16], artery: [50, 20], level: [50, 15] };
for (const [kind, [t, b]] of Object.entries(EXPECT)) {
  ok(judgePlacement(kind, t, 1) === "ok", `${kind}: on target passes`);
  ok(judgePlacement(kind, t - b, 1) === "ok" && judgePlacement(kind, t + b, 1) === "ok", `${kind}: band edges pass`);
  ok(judgePlacement(kind, t - b - 0.1, 1) === "low", `${kind}: just under fails low`);
  ok(judgePlacement(kind, t + b + 0.1, 1) === "high", `${kind}: just over fails high`);
  ok(judgePlacement(kind, t + b + 1, 1) !== "ok" && judgePlacement(kind, t + b + 1, 1.25) === "ok", `${kind}: tol widens the band`);
  ok(judgePlacement(kind, null, 1) === "unplaced", `${kind}: unplaced is not a success`);
}
ok(judgePlacement("finger", 75, 1) === "ok" && judgePlacement("toe", 75, 1) !== "ok", "toe is stricter than finger");

// 2. Point to value.
for (const kind of Object.keys(BANDS)) {
  const m = LANDMARK[kind];
  const on = kind === "strap" ? { x: m.x + BANDS.strap.target, y: m.y } : m;
  ok(judgePlacement(kind, valueAtPoint(kind, on), 1) === "ok", `${kind}: a drop on the landmark passes`);
  ok(judgePlacement(kind, valueAtPoint(kind, { x: 4, y: 4 }), 1) !== "ok", `${kind}: a far drop does not pass`);
  for (const out of [{ x: -1, y: m.y }, { x: VIEW.w + 1, y: m.y }, { x: m.x, y: -1 }, { x: m.x, y: VIEW.h + 1 }, null]) {
    if (valueAtPoint(kind, out) !== null || judgePlacement(kind, valueAtPoint(kind, out), 1) !== "unplaced") {
      ok(false, `${kind}: outside drop ${JSON.stringify(out)} gave a value`);
    }
  }
  const corners = [{ x: 0, y: 0 }, { x: VIEW.w, y: VIEW.h }, { x: VIEW.w, y: 0 }, { x: 0, y: VIEW.h }].map((p) => valueAtPoint(kind, p));
  ok(corners.every((v) => v >= 0 && v <= 100), `${kind}: values are clamped to 0..100`);
}
ok(judgePlacement("finger", valueAtPoint("finger", { x: LANDMARK.finger.x, y: 10 }), 1) !== "ok", "clip above the finger does not pass");
ok(judgePlacement("artery", valueAtPoint("artery", { x: 10, y: LANDMARK.artery.y }), 1) !== "ok", "cuff off the upper arm does not pass");
ok(judgePlacement("strap", valueAtPoint("strap", { x: LANDMARK.strap.x + 10, y: 46 }), 1) === "low", "barely pulled strap is loose");
ok(judgePlacement("strap", valueAtPoint("strap", { x: LANDMARK.strap.x + 95, y: 46 }), 1) === "high", "hauled strap is tight");
ok(valueAtPoint("level", { x: 24, y: 30 }) > valueAtPoint("level", { x: 24, y: 90 }), "higher transducer reads higher");

// 3. Source checks.
const device = read("../components/DeviceMinigame.jsx");
const give = read("../components/GiveMedMinigame.jsx");
ok(!/type=["']range["']/.test(device), "DeviceMinigame has no sliders");
ok(!/Sensor position|Forehead strap:|Artery mark position|Transducer height/.test(device), "no percent readouts");
ok(/from "\.\.\/deviceDragRules\.js"/.test(device) && device.includes("judgePlacement("), "DeviceMinigame uses the helper");
ok(!/Math\.abs\((align|strap|artery|level)/.test(device), "no inline band numbers");
ok(device.includes("setPointerCapture") && device.includes("touchAction"), "drag uses pointer capture and touchAction");
ok(!/pinch/i.test(give) && /taut/.test(give), "IM holds the skin taut");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
