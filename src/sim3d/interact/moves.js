// moves.js: the shared hands-on interaction rules, with no rendering. An item is a list of
// physical moves; the player's mouse and buttons drive each one. Three kinds so far:
//   pull  grip (button held) and drag: peel a backing, lift a device out of its tray
//   seat  move the item to a target and hold to push it in
//   the trigger (press) acts from a seat move, wherever the item happens to be
// Nothing here says what the player should do; it only answers what their hands did.
// Equipment is data (see naloxone.js), so suction, adjuncts and oxygen can use the same rules.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createMoves(def) {
  const s = { i: 0, progress: 0, x: def.start?.[0] ?? 0, y: def.start?.[1] ?? 0, depth: 0,
    grip: false, spent: false, slips: 0, rush: 0 };
  const events = [];
  const move = () => def.moves[s.i];
  /** The target under the item, if it is lined up with one. */
  const lined = () => move().targets?.find((t) => Math.hypot(s.x - t.x, s.y - t.y) <= move().tolerance) ?? null;

  return {
    state: s,
    get step() { return move().id; },
    get kind() { return move().kind; },
    get lined() { return move().kind === "seat" ? lined() : null; },
    /** Mouse movement in pixels (right and down positive) over dt seconds. */
    drag(dx, dy, dt) {
      const m = move(), dist = Math.hypot(dx, dy);
      const speed = dist / Math.max(dt, 1 / 120);
      s.rush = Math.max(s.rush, clamp(speed / (m.yank ?? def.yank), 0, 1));
      if (s.spent) return;
      if (m.kind === "pull") {
        if (!s.grip) return;
        // Yanked: the film or the tray slips from the fingers and some of the work is lost.
        if (speed > m.yank) { s.progress = Math.max(0, s.progress - m.slip); s.slips++; s.grip = false; events.push({ type: "slip", step: m.id }); return; }
        const along = m.dir ? Math.max(0, dx * m.dir[0] + dy * m.dir[1]) : dist;
        s.progress = Math.min(1, s.progress + along / m.travel);
        if (s.progress >= 1) { events.push({ type: "done", step: m.id }); s.i++; s.progress = 0; s.grip = false; }
        return;
      }
      // seat: the hand carries the item. Once inside, the opening holds it near the target.
      const held = s.depth > 0.2 ? lined() : null;
      s.x = clamp(s.x + dx * m.metersPerPixel, -m.range, m.range);
      s.y = clamp(s.y - dy * m.metersPerPixel, -m.range, m.range);
      if (held) {
        const r = Math.hypot(s.x - held.x, s.y - held.y);
        // Pulling well away brings it back out; small movements stay in the opening.
        if (r > m.tolerance && r < m.tolerance * 2.5) { s.x = held.x + (s.x - held.x) * m.tolerance / r; s.y = held.y + (s.y - held.y) * m.tolerance / r; }
        else if (r >= m.tolerance * 2.5) s.depth = 0;
      }
    },
    grip(down) { s.grip = !!down; },
    /** The thumb on the plunger. Only an item that is out of its wrapping can fire. */
    trigger() {
      const m = move();
      if (m.kind !== "seat" || s.spent) return null;
      s.spent = true;
      const t = lined();
      const fired = { type: "fired", target: t?.id ?? null, inside: !!t && s.depth >= m.seated, depth: s.depth };
      events.push(fired);
      return fired;
    },
    tick(dt) {
      const m = move();
      s.rush = Math.max(0, s.rush - dt * 3);
      if (m.kind === "seat" && s.grip && !s.spent) {
        // Pushed while lined up it goes in; otherwise it stops against the skin.
        s.depth = lined() ? Math.min(1, s.depth + dt * m.pushPerSecond) : Math.min(s.depth + dt * m.pushPerSecond, 0.15);
      }
    },
    /** Events since the last call. */
    take() { return events.splice(0); },
  };
}
