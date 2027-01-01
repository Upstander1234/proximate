// sceneExit.js: where the player stands on a tense or crowded call, and backing out to wait.
// Pure rules (no Babylon), so src/scripts/verifyKeepSceneExit.mjs runs it in Node.
//
// Two positions matter:
//   door side   you are between the patient and the way out, so the exit stays yours and the
//               danger reaches you later.
//   shielded    you are between the patient and the crowd, so the crowd's pressure lands on you
//               instead of on the patient and the family settles a little.
// Standing in the open speeds the danger up. Backing out to wait outside is always offered when
// the scene is tense or crowded; the partner says whether it was the right call and the tense
// person either calms or follows. Nothing here creates a condition or changes physiology.

export const BACK_OUT_LABEL = "Back out and wait outside";
export const WAIT_S = 8;

const flat = (p) => ({ x: p?.x ?? 0, z: p?.z ?? 0 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Distance from p to the segment a-b. */
function segDist(a, b, p) {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
  if (L2 < 1e-6) return dist(a, p);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}
function between(a, b, p, slack = 1.2) {
  const d = dist(a, b);
  if (d < 0.5) return false;
  const nearSeg = segDist(a, b, p) <= slack;
  const along = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (d * d);
  return nearSeg && along > 0.15 && along < 0.95;
}

/**
 * Where the player is standing relative to the patient, the way out and the crowd.
 * Returns doorSide/shielded and the pressure rates the scene uses.
 */
export function spotPosition({ player, patient, exit, crowd = null, hostile = false, crowded = false } = {}) {
  const p = flat(player), pt = flat(patient), ex = exit ? flat(exit) : null, cr = crowd ? flat(crowd) : null;
  const doorSide = !!ex && between(pt, ex, p, 1.4);
  const shielded = !!cr && between(pt, cr, p, 1.2);
  const hazardRate = !hostile ? 0 : (doorSide ? 0.65 : shielded ? 0.9 : 1.25);
  const crowdRate = !crowded ? 0 : (shielded ? 0.55 : doorSide ? 0.95 : 1.2);
  return { player: p, patient: pt, exit: ex, doorSide, shielded, hazardRate, crowdRate };
}

/**
 * createSceneExit({ now, note, record })
 * Tracks the stance, whether the player has backed out, pressure, and the partner's verdict.
 */
export function createSceneExit({ now = () => 0, note = () => {}, record = () => {} } = {}) {
  const state = { backedOut: false, stance: "open", doorSide: false, shielded: false, pressure: 0,
    hazardRate: 0, crowdRate: 0, hostile: false, crowded: false, at: null, backOutAt: null,
    verdict: null, tense: null, sceneLine: null };
  let last = {};

  /** One frame. o: player, patient, exit, crowd, hostile, crowded, partnerPresent, family, dt. */
  function update(o = {}) {
    const dt = Math.max(0, Math.min(1, o.dt ?? 0));
    const hostile = !!o.hostile, crowded = !!o.crowded;
    const s = spotPosition({ player: o.player, patient: o.patient, exit: o.exit, crowd: o.crowd, hostile, crowded });
    state.hostile = hostile; state.crowded = crowded;
    state.doorSide = s.doorSide; state.shielded = s.shielded;
    state.stance = s.doorSide ? "door" : s.shielded ? "shield" : "open";
    state.hazardRate = s.hazardRate; state.crowdRate = s.crowdRate;
    state.at = now();
    if (state.backedOut) {
      // Waiting outside is safe: pressure does not build while the player stays out.
      state.pressure = Math.max(0, state.pressure - dt * 0.05);
    } else {
      state.pressure = Math.min(1, state.pressure + dt * (0.015 * s.hazardRate + 0.012 * s.crowdRate));
    }
    last = { ...s, hostile, crowded, partnerPresent: !!o.partnerPresent, dt };
    return snapshot();
  }

  function snapshot() {
    return { ...state, doorSide: state.doorSide, shielded: state.shielded };
  }

  /** Offer the way out while the scene is tense or crowded and the player is still inside. */
  function shouldOffer() { return (state.hostile || state.crowded) && !state.backedOut; }

  /** Back out and wait outside. Returns the partner verdict and what the tense person does. */
  function backOut({ partnerName = "", partnerPresent = true, family = null } = {}) {
    if (!shouldOffer()) return { ok: false, why: state.backedOut ? "You are already waiting outside." : "The scene is calm." };
    const right = state.hostile || state.crowdRate > 1 || state.pressure >= 0.35;
    const partnerLine = !partnerPresent ? null
      : right ? `That was the right call. Wait outside; I'll call you if I need you.`
        : `We could have used you in here, but I'd rather you were safe.`;
    // A tense person calms when somebody stays with the patient; if nobody stays, they follow.
    const tense = (state.hostile || state.crowded) ? (partnerPresent ? "calms" : "follows") : null;
    const sceneLine = tense === "calms"
      ? (state.crowded && state.shielded ? "The crowd eases back from the doorway." : "The tension in the room lets go a little.")
      : tense === "follows" ? "Someone follows you as far as the door and stops." : null;
    state.backedOut = true; state.backOutAt = now();
    state.verdict = right ? "right" : "safe";
    state.tense = tense; state.sceneLine = sceneLine;
    if (partnerLine && partnerName) note(`${partnerName.toUpperCase()}: "${partnerLine}"`);
    else if (partnerLine) note(`Partner: "${partnerLine}"`);
    if (sceneLine) note(sceneLine);
    if (family?.standBack) family.standBack();
    record("sceneExit", { id: "backout", verdict: state.verdict, tense, stance: state.stance });
    return { ok: true, partnerLine, tense, sceneLine, verdict: state.verdict, familyCalms: tense === "calms" };
  }

  /** The player walks back to the patient: the reply is over. */
  function returnToScene() {
    if (!state.backedOut) return false;
    state.backedOut = false; state.verdict = null; state.tense = null; state.sceneLine = null;
    return true;
  }

  return { state, update, snapshot, shouldOffer, backOut, returnToScene,
    get backedOut() { return state.backedOut; }, get stance() { return state.stance; },
    get pressure() { return state.pressure; }, get last() { return last; } };
}
