// labelFrame.js: pure vector helpers for printed label orientation. No engine and no DOM, so node
// can check that every label reads the right way round: right x up = outward, never mirrored.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => { const l = len(a) || 1; return scale(a, 1 / l); };
const project = (a, n) => sub(a, scale(n, dot(a, n)));

/**
 * True when the current text U axis and V axis form the opposite handedness to the outward
 * normal. The fix is to flip U, never V: flipping V turns the letters upside down.
 */
export function needsUFlip(uDir, vDir, normal) {
  return dot(cross(uDir, vDir), normal) < 0;
}

/**
 * An upright text frame on a surface with unit normal `normal`: `up` is the preferred up vector
 * projected onto the surface, and `right` completes right x up = normal. When the preferred
 * direction is along the normal (the top or bottom of a tube), `along` (the surface's own
 * length direction) decides the fallback: up runs across the tube while right runs along it.
 */
export function textFrame(normal, preferUp, along = [0, 0, 1]) {
  const n = norm(normal);
  let up = project(preferUp, n);
  if (len(up) < 0.25) up = cross(n, along);
  if (len(up) < 0.25) up = cross(n, [1, 0, 0]);
  up = norm(up);
  const right = norm(cross(up, n));
  return { right, up, normal: n };
}

/** True when a label frame is readable from the outward side: right x up points out. */
export function isReadable(frame) {
  return dot(cross(frame.right, frame.up), frame.normal) > 0;
}

/** Sample a print surface around `at(u, v)` and return its tangent directions and outward normal. */
export function surfaceBasis(at, normalAt, step = 1e-4) {
  const p = at(0, 0), u = sub(at(step, 0), p), v = sub(at(0, step), p);
  return { p, u, v, normal: norm(normalAt) };
}

export { dot, cross, len, norm };
