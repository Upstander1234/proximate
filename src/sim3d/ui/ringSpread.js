// ringSpread.js: keeps the interaction ring's root labels from lying on top of one another.
// The root labels sit on a circle round the crosshair (./interact.js), so the labels near
// the horizontal axis land at almost the same height while each one is wide. This pushes
// any two overlapping boxes apart along whichever axis needs the smaller move, and repeats
// until nothing overlaps or the passes run out. It moves only the boxes it is given.

/**
 * boxes: [{ x, y, w, h }], centres in px. Mutated in place and returned.
 * gap: px kept clear between two boxes.
 */
export function spreadBoxes(boxes, gap = 6, passes = 40) {
  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i], q = boxes[j];
        const dx = q.x - p.x, dy = q.y - p.y;
        const needX = (p.w + q.w) / 2 + gap, needY = (p.h + q.h) / 2 + gap;
        if (Math.abs(dx) >= needX || Math.abs(dy) >= needY) continue;
        moved = true;
        const overX = needX - Math.abs(dx), overY = needY - Math.abs(dy);
        if (overY <= overX) {
          const s = (dy >= 0 ? 1 : -1) * (overY / 2);
          p.y -= s; q.y += s;
        } else {
          const s = (dx >= 0 ? 1 : -1) * (overX / 2);
          p.x -= s; q.x += s;
        }
      }
    }
    if (!moved) break;
  }
  return boxes;
}

/** True when any two boxes overlap, with no gap allowed. Used by the checks. */
export function anyOverlap(boxes) {
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const p = boxes[i], q = boxes[j];
      if (Math.abs(q.x - p.x) < (p.w + q.w) / 2 && Math.abs(q.y - p.y) < (p.h + q.h) / 2) return true;
    }
  }
  return false;
}
