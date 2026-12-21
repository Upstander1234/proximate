// Where a dragged device lands, for the device minigame's close-up drawings
// (src/components/DeviceMinigame.jsx). Pure, no React. Every drawing shares one
// viewBox and draws its anatomy from LANDMARK, so the art and the judging
// cannot drift apart.
export const VIEW = { w: 200, h: 120 };

export const LANDMARK = {
  finger: { x: 150, y: 70 }, // nail bed
  toe: { x: 150, y: 70 }, // nail bed
  strap: { x: 80, y: 46 }, // buckle the strap is pulled through
  artery: { x: 100, y: 76 }, // brachial artery, mid upper arm
  level: { x: 112, y: 62 }, // heart (phlebostatic axis)
};

// Pass bands on a 0..100 scale: |value - target| <= band * tol.
export const BANDS = {
  finger: { target: 60, band: 18 },
  toe: { target: 60, band: 12 }, // narrower than the finger on purpose
  strap: { target: 55, band: 16 },
  artery: { target: 50, band: 20 },
  level: { target: 50, band: 15 },
};

// Value units per viewBox unit of travel.
const SCALE = { finger: 0.6, toe: 0.6, strap: 1, artery: 1.6, level: 1.2 };
// How far off the drawn axis still counts as on it: across the digit for a
// clip, along the upper arm for the cuff.
const SLACK = { finger: 10, toe: 10, artery: 25 };

// One-dimensional error along `along`; a miss across the other axis adds to it,
// so a drop far from the anatomy cannot pass by matching one coordinate.
function offset(along, across, slack) {
  const miss = Math.hypot(along, Math.max(0, Math.abs(across) - slack));
  return along > 0 ? miss : -miss;
}

// viewBox point -> 0..100 value, or null for a drop outside the drawing.
export function valueAtPoint(kind, point) {
  const mark = LANDMARK[kind];
  if (!mark || !point) return null;
  const { x, y } = point;
  if (!(x >= 0 && x <= VIEW.w && y >= 0 && y <= VIEW.h)) return null;
  let value;
  if (kind === "finger" || kind === "toe") value = BANDS[kind].target + offset(x - mark.x, y - mark.y, SLACK[kind]) * SCALE[kind];
  else if (kind === "artery") value = BANDS.artery.target + offset(y - mark.y, x - mark.x, SLACK.artery) * SCALE.artery;
  else if (kind === "strap") value = (x - mark.x) * SCALE.strap; // pulled farther is tighter
  else value = BANDS.level.target + (mark.y - y) * SCALE.level; // higher up reads higher
  return Math.max(0, Math.min(100, value));
}

export function judgePlacement(kind, value, tol = 1) {
  const rule = BANDS[kind];
  if (!rule || value == null || Number.isNaN(value)) return "unplaced";
  if (Math.abs(value - rule.target) > rule.band * tol) return value < rule.target ? "low" : "high";
  return "ok";
}
