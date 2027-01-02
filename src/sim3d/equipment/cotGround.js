// cotGround.js: how curbs, gravel, grass and door sills affect the rolling cot. Pure state and
// rules, no Babylon, no DOM, no physiology. The ground type comes from scene data already
// present (surface/floor finish/place and park zone); a curb or sill stops the cot until it is
// lifted or leaned, loose ground slows it, and a hard push over an unlifted curb tips it.

export const GROUND_RULES = Object.freeze({
  hard: { id: "hard", label: "hard ground", factor: 1 },
  curb: { id: "curb", label: "curb", factor: 0, liftRequired: true, tilt: 0.32, tipIfHard: true },
  gravel: { id: "gravel", label: "gravel", factor: 0.55, labelText: "The wheels drag in the gravel." },
  grass: { id: "grass", label: "grass", factor: 0.4, drag: true, labelText: "The wheels drag through the grass." },
  sill: { id: "sill", label: "door sill", factor: 0, liftRequired: true, tilt: 0.2, catchWheel: true, labelText: "The door sill catches a wheel." },
});

/** Map existing scene data to one of the ground rules. */
export function groundType({ surface = null, floorMat = null, doorway = false, nearCurb = false, zone = null, placeId = null } = {}) {
  if (doorway) return "sill";
  if (nearCurb) return "curb";
  const s = String(surface ?? "").toLowerCase();
  if (s === "curb") return "curb";
  if (["sand", "gravel", "dirt"].includes(s)) return "gravel";
  if (s === "grass") return "grass";
  if (["sill", "threshold", "door-sill"].includes(s)) return "sill";
  if (["asphalt", "concrete", "paving", "road", "path", "wood", "tile", "vinyl"].includes(s)) return "hard";
  if (placeId === "beach") return "gravel";
  if (zone === "park") return "grass";
  if (floorMat) return "hard";
  return "hard";
}

/**
 * createCotGround({ now, note, record })
 * observe(type) records a ground problem once. cross(type, { lifted, hard, moving }) decides
 * whether the cot passes, slows, stops or tips and records the result with whether it was lifted.
 */
export function createCotGround({ now = () => 0, note = () => {}, record = () => {} } = {}) {
  const state = { lifted: false, tipped: 0, problems: [], lastType: null };

  function observe(type) {
    const rule = GROUND_RULES[type];
    if (!rule || type === "hard") return null;
    let q = state.problems.find((p) => p.type === type);
    if (!q) {
      q = { type, label: rule.label, reachedAt: now(), lifted: false, stopped: false, tipped: false, resolved: false };
      state.problems.push(q);
      const text = type === "curb" ? "The cot reaches the curb." : type === "sill" ? "The cot reaches the door sill." : rule.labelText;
      note(text);
      record("cotGround", { action: "problem", type, text, lifted: false });
    }
    state.lastType = type;
    return q;
  }

  function moveFactor(type) {
    const rule = GROUND_RULES[type] ?? GROUND_RULES.hard;
    if (rule.liftRequired) return state.lifted ? 1 : 0;
    return rule.factor;
  }

  function cross(type, { lifted = state.lifted, hard = false, moving = true } = {}) {
    const rule = GROUND_RULES[type] ?? GROUND_RULES.hard;
    if (type === "hard") return { ok: true, factor: 1, lifted: state.lifted };
    const q = observe(type);
    if (rule.liftRequired && !lifted) {
      if (rule.tipIfHard && hard && moving) {
        if (!q.tipped) {
          q.tipped = true; q.lifted = false; q.stopped = true; state.tipped += 1;
          const text = `The cot tips over the ${rule.label}.`;
          note(text);
          record("cotGround", { action: "tipped", type, lifted: false, text, tip: true });
        }
        return { ok: false, blocked: true, tipped: true, factor: 0, lifted: false };
      }
      if (!q.stopped) {
        q.stopped = true; q.lifted = false;
        const text = rule.catchWheel ? rule.labelText : `The ${rule.label} stops the cot. Lift it over the edge.`;
        note(text);
        record("cotGround", { action: "stopped", type, lifted: false, text, ...(rule.catchWheel ? { catchWheel: true } : {}) });
      }
      return { ok: false, blocked: true, factor: 0, lifted: false, ...(rule.catchWheel ? { catchWheel: true } : {}) };
    }
    if (!q.resolved) {
      q.resolved = true; q.lifted = !!lifted;
      const text = rule.liftRequired
        ? `You lift the cot over the ${rule.label}.`
        : rule.factor < 1 ? rule.labelText : `The cot rolls over the ${rule.label}.`;
      if (rule.liftRequired) note(text);
      record("cotGround", { action: "crossed", type, lifted: !!lifted, text, factor: rule.factor });
    }
    return { ok: true, factor: rule.factor, lifted: !!lifted };
  }

  function setLifted(v) {
    state.lifted = !!v;
    return state.lifted;
  }

  function review() {
    return {
      problems: state.problems.map((p) => ({ ...p })),
      anyLifted: state.problems.some((p) => p.lifted),
      tipped: state.tipped,
      lifted: state.lifted,
    };
  }

  return { state, observe, moveFactor, cross, setLifted, review,
    get lifted() { return state.lifted; },
    get tilt() { return state.lifted ? GROUND_RULES.curb.tilt : 0; } };
}
