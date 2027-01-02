// petScene.js: pets underfoot at a call (W293). A dog barking at the door, a cat under the bed
// or a caged bird at a household call. Pure state and rules: no Babylon, no DOM and no physiology.
// The pet is derived from the scene and history data the call already has (staging dogLoose or a
// dependent pet, the place type and whether a bystander looks after a pet), never from a new
// patient condition. Nothing here touches the patient or any vital sign: the pet only moves,
// reacts to the player, blocks a path and can delay a hands-on act.
export const PET_INFO = Object.freeze({
  dog: { id: "dog", label: "dog", name: "the dog", barks: true },
  cat: { id: "cat", label: "cat", name: "the cat", bolts: true },
  bird: { id: "bird", label: "caged bird", name: "the bird in its cage", flutters: true },
});

const RESIDENTIAL = ["apartment", "house", "care_home"];
const hash = (s) => [...String(s ?? "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;

/**
 * The pet on this call, or null. Reads only existing staging and variety data:
 *   - dogLoose or dependent === "pet" always brings a dog (the patient's own dog).
 *   - otherwise a residential call may have a cat or a caged bird when the bystander looks after
 *     a pet, or by a stable draw from the call key. Street, store, school and outdoor calls have none.
 */
export function petForCall({ staging = {}, variety = null, key = "", place = null } = {}) {
  const s = staging ?? {};
  const v = variety ?? s.variety ?? null;
  const placeId = v?.place?.id ?? place ?? s.place ?? null;
  const inside = placeId ? RESIDENTIAL.includes(placeId) : true;
  const does = s?.bystander?.does ?? v?.bystander?.does ?? [];
  const looksAfter = Array.isArray(does) && does.includes("looks after a pet");
  if (s.dogLoose === true || s.dependent === "pet") {
    return { kind: "dog", ...PET_INFO.dog };
  }
  if (!inside) return null;
  const h = hash(`${key}|${s?.bystander?.label ?? ""}`);
  if (!looksAfter && h % 3 === 0) return null;
  const kind = looksAfter ? ["dog", "cat", "bird"][h % 3] : (h % 2 === 0 ? "cat" : "bird");
  return { kind, ...PET_INFO[kind] };
}

const REACT_DOG_M = 1.5;
const REACT_CAT_M = 1.5;
const REACT_BIRD_M = 1.2;
const UNDERFOOT_M = 0.7;
const DELAY_M = 1.0;
const DOG_BACK_M = 1.1;
const SAFE_AWAY_M = 2.4;
const CAT_BOLT_SPEED = 3.4;
const DOG_BOLT_SPEED = 1.6;
const WANDER_SPEED = 0.55;
// [G] How much the pet underfoot slows a hands-on act (multiplier, as patientFlinch slowFactor).
export const PET_ACTION_SLOW = 1.8;
// [G] How far a pet slows the player's walk while it is underfoot.
export const PET_WALK_PACE = 0.4;

/**
 * createPet({ pet, familyPresent, now, note, record }): one call's pet.
 * state: { kind, name, phase, at:{x,z}, target:{x,z}|null, moved, barks, bolts, flutters,
 *          blocked, delayed, blocking, delaying }
 * update(dt, { patient, player, furniture }) moves it and returns the events that happened
 * ([{ event: "bark"|"bolt"|"flutter"|"block"|"delay", text }]).
 */
export function createPet({ pet = null, familyPresent = false, now = () => 0, note = () => {}, record = () => {} } = {}) {
  if (!pet) return null;
  const kindId = pet.kind ?? pet.id;
  const info = PET_INFO[kindId] ?? PET_INFO.dog;
  const seed = hash(`${info.id}|${pet.name ?? ""}`);
  let tick = seed;
  const rand = () => {
    tick = (Math.imul(tick, 1664525) + 1013904223) >>> 0;
    return tick / 4294967296;
  };
  const st = {
    kind: info.id, name: info.name, present: true, moved: false,
    phase: info.flutters ? "caged" : "wander",
    at: { x: 0, z: 0 }, target: null, home: null,
    barks: 0, bolts: 0, flutters: 0, blocked: 0, delayed: 0,
    blocking: false, delaying: false,
    alertUntil: 0, hiddenUntil: 0, retargetAt: 0, lastBlockAt: -Infinity, lastDelayAt: -Infinity,
  };

  function place(x, z) {
    st.at.x = Number(x) || 0; st.at.z = Number(z) || 0;
    st.home = { x: st.at.x, z: st.at.z };
    return { ...st.at };
  }
  function nearbyTarget(px, pz) {
    const a = rand() * Math.PI * 2, r = 0.7 + rand() * 1.1;
    return { x: px + Math.sin(a) * r, z: pz + Math.cos(a) * r };
  }
  function nearestFurniture(furniture, from) {
    let best = null, bd = Infinity;
    for (const f of furniture ?? []) {
      if (!f || !Number.isFinite(Number(f.x)) || !Number.isFinite(Number(f.z))) continue;
      const d = Math.hypot(Number(f.x) - from.x, Number(f.z) - from.z);
      if (d < bd) { bd = d; best = { x: Number(f.x), z: Number(f.z) }; }
    }
    return best;
  }
  function moveToward(target, speed, dt) {
    const dx = target.x - st.at.x, dz = target.z - st.at.z, d = Math.hypot(dx, dz);
    if (d < 0.02) return true;
    const step = Math.min(d, speed * Math.max(0, dt));
    st.at.x += (dx / d) * step; st.at.z += (dz / d) * step;
    return step >= d - 1e-6;
  }
  function awayPoint(from, ref) {
    const dx = from.x - ref.x, dz = from.z - ref.z, d = Math.hypot(dx, dz) || 1;
    return { x: from.x + (dx / d) * DOG_BACK_M, z: from.z + (dz / d) * DOG_BACK_M };
  }

  function update(dt, { patient = null, player = null, furniture = [] } = {}) {
    if (!patient) return [];
    const out = [];
    const t = now();
    if (st.moved) {
      if (st.target) moveToward(st.target, DOG_BOLT_SPEED, dt);
      st.blocking = false; st.delaying = false;
      return out;
    }
    const pp = player || null;
    const dPlayer = pp ? Math.hypot(st.at.x - pp.x, st.at.z - pp.z) : Infinity;
    st.blocking = false; st.delaying = false;

    if (info.flutters) {
      // A caged bird stays in its cage and flutters when somebody comes close.
      if (pp && dPlayer <= REACT_BIRD_M) {
        if (t >= st.alertUntil) {
          st.alertUntil = t + 2.5; st.flutters += 1; st.phase = "flutter";
          const text = "The bird flutters in its cage.";
          note(text); record("pet", { event: "flutter", text });
          out.push({ event: "flutter", text });
        } else st.phase = "flutter";
      } else if (t >= st.alertUntil) st.phase = "caged";
      return out;
    }

    // Underfoot: blocks the path and can step into a hands-on act. Read before the reactions so a
    // dog already at the player's feet still gets in the way before it backs off.
    if (pp && dPlayer <= UNDERFOOT_M) {
      st.blocking = true;
      if (t - st.lastBlockAt >= 8) {
        st.lastBlockAt = t; st.blocked += 1;
        const text = `The ${info.label} is underfoot and in your way.`;
        record("pet", { event: "block", text });
        out.push({ event: "block", text });
      }
    }
    if (pp && dPlayer <= DELAY_M) {
      st.delaying = true;
      if (t - st.lastDelayAt >= 8) {
        st.lastDelayAt = t; st.delayed += 1;
        record("pet", { event: "delay", text: `The ${info.label} steps in front of you.` });
        out.push({ event: "delay", text: `The ${info.label} steps in front of you.` });
      }
    }
    if (info.id === "dog" && pp && dPlayer <= REACT_DOG_M) {
      st.phase = "alert";
      st.target = awayPoint(st.at, pp);
      if (t >= st.alertUntil) {
        st.alertUntil = t + 2; st.barks += 1;
        const text = "The dog backs off and barks.";
        note(text); record("pet", { event: "bark", text });
        out.push({ event: "bark", text });
      }
      moveToward(st.target, DOG_BOLT_SPEED, dt);
      return out;
    }
    if (info.id === "cat" && st.phase === "bolt") {
      const tgt = st.target ?? nearestFurniture(furniture, st.at) ?? awayPoint(st.at, pp ?? st.at);
      st.target = tgt;
      if (moveToward(tgt, CAT_BOLT_SPEED, dt)) { st.phase = "hidden"; st.hiddenUntil = t + 8; st.target = null; }
      return out;
    }
    if (info.id === "cat" && st.phase === "hidden") {
      // Under the furniture until the player steps away, then back out near the patient.
      if (t >= st.hiddenUntil && (!pp || dPlayer >= SAFE_AWAY_M)) {
        st.phase = "wander"; st.retargetAt = 0;
        const pt = nearbyTarget(patient.x, patient.z);
        st.target = pt;
      }
      return out;
    }
    if (info.id === "cat" && pp && dPlayer <= REACT_CAT_M) {
      const tgt = nearestFurniture(furniture, st.at) ?? awayPoint(st.at, pp);
      // Bolt only to a point that is away from the player; otherwise back off a step.
      const safe = Math.hypot(tgt.x - pp.x, tgt.z - pp.z) > dPlayer ? tgt : awayPoint(st.at, pp);
      st.phase = "bolt"; st.target = safe; st.bolts += 1;
      const text = "The cat bolts under the furniture.";
      note(text); record("pet", { event: "bolt", text });
      out.push({ event: "bolt", text });
      moveToward(safe, CAT_BOLT_SPEED, dt);
      return out;
    }
    // Wandering near the patient.
    if (st.phase !== "wander" || !st.target) { st.phase = "wander"; st.target = nearbyTarget(patient.x, patient.z); st.retargetAt = t + 2 + rand() * 2.5; }
    if (t >= st.retargetAt || moveToward(st.target, WANDER_SPEED, dt)) {
      st.target = nearbyTarget(patient.x, patient.z); st.retargetAt = t + 2 + rand() * 2.5;
    }
    return out;
  }

  function underfoot(playerPos) {
    if (!playerPos || st.moved || info.flutters) return false;
    return Math.hypot(st.at.x - playerPos.x, st.at.z - playerPos.z) <= UNDERFOOT_M;
  }
  /** Slow factor for a hands-on act, using the existing exam act timing. */
  function actionSlow(playerPos) {
    if (!playerPos || st.moved || info.flutters) return 1;
    return Math.hypot(st.at.x - playerPos.x, st.at.z - playerPos.z) <= DELAY_M ? PET_ACTION_SLOW : 1;
  }
  function blocksPath(playerPos) { return underfoot(playerPos); }

  function canAskFamily() { return !st.moved && familyPresent; }
  function askFamily() {
    if (st.moved) return { ok: false, text: "The pet is already shut away." };
    if (!familyPresent) return { ok: false, text: "There is nobody here to put the pet away." };
    st.moved = true; st.present = false; st.phase = "moved"; st.blocking = false; st.delaying = false;
    st.target = st.home ? { x: st.home.x + 6, z: st.home.z + 6 } : null;
    const text = `You ask the family to put the ${info.label} in another room. The ${info.label} is shut away.`;
    note(text);
    record("pet", { event: "moved", moved: true, text });
    return { ok: true, text, moved: true };
  }

  function summary() {
    return { kind: st.kind, name: st.name, present: st.present, moved: st.moved, barks: st.barks,
      bolts: st.bolts, flutters: st.flutters, blocked: st.blocked, delayed: st.delayed };
  }

  return {
    get state() { return st; },
    place, update, underfoot, actionSlow, blocksPath,
    canAskFamily, askFamily, summary,
  };
}
