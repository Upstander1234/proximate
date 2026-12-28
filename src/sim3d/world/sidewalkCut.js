// sidewalkCut.js: where a sidewalk slab has to stop for a building that stands on it. A front set
// back less than the sidewalk's width meets the pavement at its wall instead of having it run
// underneath and through its ground floor. Plain numbers in road coordinates, no engine.

const SLIVER = 0.6; // m: [A] a full-width tongue narrower than a person, between two cut runs

/**
 * The runs of one side's slab over [from, to] meters along its road.
 * cuts: { s0, s1, depth } per building in the way, depth = curb line to its near wall.
 * full: the slab's width where nothing is in the way.
 * Returns [{ from, to, width }] in order, covering [from, to]; width 0 means no slab there.
 */
export function slabRuns(from, to, cuts, full) {
  const near = cuts.filter((c) => c.s1 > from && c.s0 < to && c.depth < full);
  if (!near.length) return [{ from, to, width: full }];
  const marks = [...new Set([from, to, ...near.flatMap((c) => [c.s0, c.s1]).filter((s) => s > from && s < to)])].sort((a, b) => a - b);
  const runs = [];
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1], b = marks[i], mid = (a + b) / 2;
    let width = full;
    for (const c of near) if (c.s0 < mid && c.s1 > mid) width = Math.min(width, Math.max(0, c.depth));
    runs.push({ from: a, to: b, width });
  }
  for (let i = 1; i < runs.length - 1; i++) {
    const r = runs[i], l = runs[i - 1].width, n = runs[i + 1].width;
    if (r.width === full && r.to - r.from < SLIVER && l < full && n < full) r.width = Math.max(l, n);
  }
  const out = [runs[0]];
  for (const r of runs.slice(1)) {
    const last = out[out.length - 1];
    if (Math.abs(r.width - last.width) < 0.01) last.to = r.to;
    else out.push(r);
  }
  return out;
}
