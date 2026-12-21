// Drag geometry and pass rules for the procedure and splint minigames
// (src/components/ProcMinigame.jsx, SplintMinigame.jsx). Pure, no React. Every
// drawing places its handle with pointOf and reads it back with valueAt, so the
// art and the judging cannot drift apart. Coordinates are viewBox units of the
// shared 200 x 100 scenes; values are 0..100.
export const VIEW = { w: 200, h: 100 };

const clamp = (v) => Math.max(0, Math.min(100, v));

// Placed controls: the handle's position along one axis is the value.
// from/to are the coordinates of values 0 and 100; cross is the other axis.
export const PLACE = {
  lucasPad: { axis: "x", from: 60, to: 140, cross: 40 },
  headTilt: { axis: "y", from: 80, to: 20, cross: 162 },
  jawHead: { axis: "x", from: 55, to: 145, cross: 9 },
  jawThrust: { axis: "y", from: 45, to: 85, cross: 150 },
  recoveryHead: { axis: "y", from: 85, to: 15, cross: 28 },
  traction: { axis: "x", from: 143, to: 183, cross: 52 },
};

// Pulled controls (straps): dragging along the axis takes up or gives back
// slack, and holding still keeps ratcheting it tighter.
export const PULL = {
  splintSnug: { axis: "y" },
  collarSnug: { axis: "x" },
  binderSnug: { axis: "x" },
};
export const HOLD_RATE = 2; // value units per 100 ms held still

// A pointer event's position in the viewBox units of the svg it lands on.
// Reads the svg's own viewBox, so scenes of any size (the 200 x 100 ones and
// the taller chest wall) convert the same way. Assumes the svg is drawn at its
// viewBox's aspect ratio (width 100%, height auto), as every scene here is.
export function clientToView(event, svg) {
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox?.baseVal;
  const w = vb && vb.width ? vb.width : VIEW.w, h = vb && vb.height ? vb.height : VIEW.h;
  return { x: ((event.clientX - rect.left) / rect.width) * w + (vb?.x || 0), y: ((event.clientY - rect.top) / rect.height) * h + (vb?.y || 0) };
}

export function pointOf(id, value) {
  const c = PLACE[id];
  const along = c.from + (clamp(value) / 100) * (c.to - c.from);
  return c.axis === "x" ? { x: along, y: c.cross } : { x: c.cross, y: along };
}

export function valueAt(id, point) {
  const c = PLACE[id];
  if (!c || !point) return null;
  return Math.round(clamp(((point[c.axis] - c.from) / (c.to - c.from)) * 100));
}

// One step of a pull: pointer travel since the last step plus 100 ms ticks held.
export function pullValue(id, value, delta, ticks = 0) {
  const axis = PULL[id].axis;
  return clamp(value + (delta?.[axis] ?? 0) + ticks * HOLD_RATE);
}

const around = (target, below, above = below) => (tol) => [target - below * tol, target + above * tol];

const LIMITS = {
  lucasPad: around(50, 20),
  headTilt: around(65, 15, 20),
  jawHead: around(50, 15),
  jawThrust: around(65, 18),
  recoveryHead: around(55, 20),
  traction: (tol) => [30 - 15 * tol, 70 + 15 * tol],
  collarSnug: around(55, 18),
  binderSnug: around(55, 18),
  // Stated as fractions; the strap value is 0..100.
  splintSnug: (tol) => [(0.42 - 0.12 * (tol - 1)) * 100, (0.68 + 0.12 * (tol - 1)) * 100],
};

export const CONTROL_IDS = Object.keys(LIMITS);

export function judge(id, value, tol = 1) {
  const [lo, hi] = LIMITS[id](tol);
  return value < lo ? "low" : value > hi ? "high" : "ok";
}
