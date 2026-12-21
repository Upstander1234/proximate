// Airway and IV/IO minigames: direct manipulation, no sliders, no quizzes.
// airAccessDragRules.js is tested directly (the real module, not a copy); the
// components are JSX, so their wiring is checked on the source text.
// Two-sided throughout: each rule fires where it should and not where it should not.
import { readFileSync } from "node:fs";
import {
  liftPoint, liftValue, tubePoint, tubeValue, tubeCm, angleFromHub, hubSide, hubPoint,
  ioOffsetPoint, ioOffsetValue, veinDirection,
} from "../airAccessDragRules.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const has = (src, needle, m) => ok(src.includes(needle), m || `missing: ${needle}`);
const lacks = (src, needle, m) => ok(!src.includes(needle), m || `still present: ${needle}`);

// 1. Blade lift: round trip, clamp, drag direction.
for (const l of [0, 13, 50, 87, 100]) ok(near(liftValue(liftPoint(l)), l), `lift ${l} round-trips`);
ok(liftValue({ x: 22, y: -500 }) === 100, "lift clamps at 100 far above the track");
ok(liftValue({ x: 22, y: 900 }) === 0, "lift clamps at 0 far below the track");
ok(liftPoint(150).y === liftPoint(100).y && liftPoint(-5).y === liftPoint(0).y, "liftPoint clamps out-of-range lift");
const mid = liftPoint(50);
ok(liftValue({ x: mid.x, y: mid.y - 10 }) > 50, "dragging the blade handle up raises lift");
ok(liftValue({ x: mid.x, y: mid.y + 10 }) < 50, "dragging the blade handle down lowers lift");
ok(near(liftValue({ x: mid.x + 30, y: mid.y }), 50), "sideways drag leaves lift unchanged");

// 2. Tube tip: matches the existing art, round trip, clamp.
const tp = tubePoint(0.5, 0.25);
ok(near(tp.x, 130) && near(tp.y, 34.5), "tubePoint matches x = 100 + offset*60, y = 16 + depth*74");
for (const [o, d] of [[-1, 0], [-0.3, 0.4], [0, 0.625], [0.7, 1]]) {
  const v = tubeValue(tubePoint(o, d));
  ok(near(v.offset, o) && near(v.depth, d), `tube (${o}, ${d}) round-trips`);
}
const far = tubeValue({ x: 999, y: 999 }), farNeg = tubeValue({ x: -999, y: -999 });
ok(far.offset === 1 && far.depth === 1, "tubeValue clamps high");
ok(farNeg.offset === -1 && farNeg.depth === 0, "tubeValue clamps low");
ok(tubeValue({ x: 110, y: 50 }).offset > 0 && tubeValue({ x: 90, y: 50 }).offset < 0, "tube offset follows x both ways");
ok(tubeValue({ x: 100, y: 60 }).depth > tubeValue({ x: 100, y: 30 }).depth, "dragging the tube down advances it");

// 3. Tube cm scale: anchored at the engine depth target, monotone, clamped.
ok(near(tubeCm(0.625), 22), "depth target 0.625 reads 22 cm at the teeth");
ok(tubeCm(0.8) > tubeCm(0.4), "cm reading grows with depth");
ok(tubeCm(2) === tubeCm(1) && tubeCm(-1) === tubeCm(0), "tubeCm clamps depth");

// 4. Needle hub: angle from the skin, side, inverse.
const pivot = { x: 180, y: 400 };
for (const side of ["distal", "proximal"]) for (const a of [0, 15, 22, 45, 60]) {
  const p = hubPoint(a, side, pivot, 70);
  ok(near(angleFromHub(p, pivot), a, 1e-6), `hub angle ${a} (${side}) round-trips`);
  ok(hubSide(p, pivot) === side, `hub at ${a} degrees stays on the ${side} side`);
}
ok(angleFromHub({ x: 400, y: 401 }, pivot) === 60, "hub angle clamps at 60");
ok(angleFromHub({ x: 180, y: 470 }, pivot) === 0, "hub on the limb axis is flat to the skin");
ok(hubPoint(80, "distal", pivot, 70).x === hubPoint(60, "distal", pivot, 70).x, "hubPoint clamps angle");
ok(hubPoint(20, "distal", pivot, 70).y > pivot.y && hubPoint(20, "proximal", pivot, 70).y < pivot.y,
  "distal hub sits below the site (proximal is up on screen), proximal above");
ok(hubSide({ x: 250, y: 400 }, pivot) === null, "hub level with the site has no side");

// 5. Direction from hub side, two-sided.
ok(veinDirection("distal") === "proximal", "hub on the distal side points the needle proximally");
ok(veinDirection("proximal") === "distal", "hub on the proximal side points the needle distally");
ok(veinDirection(null) === null && veinDirection(undefined) === null, "no side, no direction");

// 6. IO driver position.
for (const o of [-1, -0.4, 0, 0.26, 1]) ok(near(ioOffsetValue(ioOffsetPoint(o)), o), `IO offset ${o} round-trips`);
ok(ioOffsetValue(1000) === 1 && ioOffsetValue(-1000) === -1, "ioOffsetValue clamps");
ok(ioOffsetValue(110) > 0 && ioOffsetValue(90) < 0, "IO offset follows x both ways");

// 7. Source checks on both components.
const aw = read("../components/AirwayMinigame.jsx");
const ac = read("../components/AccessMinigame.jsx");
for (const [name, src] of [["Airway", aw], ["Access", ac]]) {
  ok(!/type=["{]?["']?range/.test(src), `${name}: no range input left`);
  has(src, 'from "../airAccessDragRules.js"', `${name}: imports airAccessDragRules`);
  has(src, "setPointerCapture", `${name}: drag uses pointer capture`);
  has(src, "onLostPointerCapture", `${name}: drag releases on lost capture`);
  has(src, 'role="slider"', `${name}: drawn handles are sliders for assistive tech`);
  has(src, "tabIndex={0}", `${name}: drawn handles are focusable`);
}
has(aw, 'aria-label="Laryngoscope blade handle"');
has(aw, 'aria-label="Endotracheal tube"');
has(aw, "tubeCm(", "Airway: cm marks drawn from tubeCm");
has(aw, "liftValue(", "Airway: blade lift read back with liftValue");
has(aw, "tubeValue(", "Airway: tube read back with tubeValue");
lacks(aw, "Align the tube with the cord opening", "Airway: no coaching line on the pass step");
lacks(ac, "Which way does this vein drain");
lacks(ac, "venous or arterial");
lacks(ac, "Looks venous, proceed");
lacks(ac, "Arterial, stop and hold pressure");
lacks(ac, "Flash! You're in the vein.");
lacks(ac, "Bright red flash that pulses with the needle.");
lacks(ac, "function Slider(", "Access: Slider helper deleted");
lacks(ac, "<Slider", "Access: Slider not rendered");
lacks(ac, "Lateral {", "Access: no lateral readout");
has(ac, 'aria-label="Needle hub"');
has(ac, 'aria-label="IO driver position"');
has(ac, ">Connect the line<");
has(ac, ">Pull out and hold pressure<");
has(ac, "setDirectionGuess(veinDirection(", "Access: hub side sets the direction guess");
has(ac, "hubAt && event.target.closest", "Access: press-and-hold waits for the hub");
has(ac, "ioOffsetValue(", "Access: IO driver read back with ioOffsetValue");
has(ac, "setFlash(ioJudge(offset, depth, landmarkTol, popDepth, popBand))", "Access: ioJudge call unchanged");
has(ac, "(directionGuess ? (guessCorrect ? 1.35 : 0.7) : 1)", "Access: direction consequence unchanged");
// The flash chamber's accessible text names color and motion, never the vessel.
const chamberLabels = [...ac.matchAll(/Flash chamber:[^"]*/g)].map((m) => m[0]);
ok(chamberLabels.length === 2, "Access: two flash chamber descriptions");
ok(chamberLabels.every((t) => !/venous|arterial|vein|artery/i.test(t)), "Access: chamber labels do not name the vessel");
// Both callout buttons share one neutral style (no red hint on either).
const calloutLines = ac.split("\n").filter((l) => l.includes(">Connect the line<") || l.includes(">Pull out and hold pressure<"));
ok(calloutLines.length === 2 && calloutLines.every((l) => !l.includes("C.red")), "Access: callout buttons neutral");
// No em dash in any player-visible string added for this change.
for (const s of ["Connect the line", "Pull out and hold pressure", "Needle hub", "IO driver position",
  "Laryngoscope blade handle", "Endotracheal tube", ...chamberLabels]) ok(!s.includes("—"), `em dash in "${s}"`);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
