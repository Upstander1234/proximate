// shorePower.js: the shore power cord at the station. The ambulance sits plugged in to keep its
// battery up and its box cool; pulling out with the cord still attached is a real way crews damage
// a socket, a cord and a truck. The vehicle cannot leave while it is plugged in. The player either
// unplugs it first, cleanly, or drives off and after a short moment the cord yanks out with a mark
// on the shift record. Pure state and rules, no Babylon, no DOM, no physiology, so
// src/scripts/verifyShorePower.mjs checks it in Node.
//
// [A] PULL_DELAY_S is a gameplay setting: how long the truck strains against the cord before it
// lets go. It is not a measured time. The cord geometry is only for the 3D view: a sagging curve
// between a point on the bay wall and the truck's inlet.

/** [A] How long the truck pulls before the cord gives way. */
export const SHORE_POWER_PULL_DELAY_S = 6;
/** [A] The cord hangs this far below a straight line between the wall and the truck. */
export const CORD_SAG_M = 0.35;

/** Points of a sagging cord between `from` and `to` ({ x, y, z }), for the 3D view and its check. */
export function cordPoints(from, to, { sag = CORD_SAG_M, n = 12 } = {}) {
  if (!from || !to) return [];
  const count = Math.max(2, Math.floor(n));
  const out = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const sagging = 4 * t * (1 - t) * sag;
    out.push({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t - sagging,
      z: from.z + (to.z - from.z) * t,
    });
  }
  return out;
}

/**
 * createShorePower({ plugged, now, note, record })
 * The cord starts plugged in at the station. `unplug()` is the clean way out. `attemptMove()` and
 * `tick(dt)` handle forgetting: the truck is held while the cord is plugged, then the cord yanks
 * out after the delay and a mark goes on the shift record.
 */
export function createShorePower({ plugged = true, now = () => 0, note = () => {}, record = () => {} } = {}) {
  const state = { plugged: !!plugged, holding: false, holdLeft: 0, yanked: false, unpluggedAt: null, marks: [] };
  let told = false;

  const refuse = (text) => ({ ok: false, text });

  /** The player unplugs the cord by hand before driving off. */
  function unplug() {
    if (!state.plugged) return refuse("The shore power cord is already unplugged.");
    state.plugged = false; state.holding = false; state.holdLeft = 0; state.unpluggedAt = now();
    const text = "You unplug the shore power cord and hang it on the wall.";
    note(text);
    record("shorePower", { action: "unplug", clean: true, at: now() });
    return { ok: true, action: "unplug", clean: true, text };
  }

  /** The player asks the truck to roll while the cord may still be plugged. */
  function attemptMove() {
    if (!state.plugged) return { blocked: false };
    if (state.holding) return { blocked: true, holding: true, delayLeft: state.holdLeft };
    state.holding = true; state.holdLeft = SHORE_POWER_PULL_DELAY_S;
    const text = "The truck will not move: the shore power cord is still plugged in.";
    if (!told) { told = true; note(text); }
    return { blocked: true, holding: true, delayLeft: state.holdLeft, text };
  }

  /** One frame. Returns { yanked, mark } when the cord gives way and stops being plugged. */
  function tick(dt) {
    if (!state.plugged || !state.holding) return null;
    state.holdLeft -= Math.max(0, dt);
    if (state.holdLeft > 0) return null;
    state.plugged = false; state.holding = false; state.holdLeft = 0; state.yanked = true; state.unpluggedAt = now();
    const mark = "Pulled out with the shore power cord still plugged in.";
    state.marks.push({ at: now(), text: mark });
    note("The cord yanks out of the socket and drags on the ground as the truck rolls.");
    record("shorePower", { action: "yanked", mark, text: mark, at: now() });
    return { yanked: true, mark };
  }

  /** Whether the vehicle may roll right now. */
  const canRoll = () => !state.plugged;

  return { state, unplug, attemptMove, tick, canRoll,
    get plugged() { return state.plugged; },
    get yanked() { return state.yanked; } };
}
