export function snap(value, step, min, max) {
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(clamped / step + 1e-10) * step;
}

export function plungerValue(x, x0, x1, max, step) {
  return snap((x - x0) / (x1 - x0) * max, step, 0, max);
}

export function plungerX(value, x0, x1, max) {
  return x0 + (value / max) * (x1 - x0);
}

export function needleAngle(point, hub = { x: 100, y: 76 }) {
  let angle = Math.atan2(hub.y - point.y, hub.x - point.x) * 180 / Math.PI;
  angle = Math.max(20, Math.min(110, angle));
  return Math.round(angle);
}

export function flowValue(y, yBottom, yTop) {
  const val = (y - yBottom) / (yTop - yBottom) * 15;
  return Math.round(Math.max(0, Math.min(15, val)));
}

export function pushSpeed(dFraction, dtMs) {
  if (dFraction <= 0) return 0;
  return dFraction / (0.02 * dtMs / 1000);
}

export function pushViolated(samples, maxSpeed, invert) {
  let violatingCount = 0;
  let nonPauseCount = 0;
  for (const sample of samples) {
    if (sample.d <= 0) continue; // pauses never count
    nonPauseCount++;
    const speed = sample.speed;
    if (invert ? speed < maxSpeed : speed > maxSpeed) {
      violatingCount++;
    }
  }
  if (nonPauseCount === 0) return false;
  return violatingCount / nonPauseCount > 0.3;
}
