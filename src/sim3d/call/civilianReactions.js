// civilianReactions.js: what a family member or bystander does around a call (W139).
// Pure and state driven: the call's urgency, how many people are present and whether the
// scene looks safe choose one of four reactions, and the rng only breaks the tie. Movement
// comes first: each reaction carries an action the person performs, and a short line comes
// after it. Refusing help never locks the player out of the patient.
export const REACTIONS = ["help", "panic", "interfere", "refuse"];
export const HELP_KINDS = ["compress", "fetchAed", "holdPressure", "offer", "call"];
export const PANIC_KINDS = ["freeze", "shout", "cry", "runDoor", "wrongInfo"];
export const INTERFERE_KINDS = ["block", "grabArm", "argue", "refuseLeaveRoom"];
export const REFUSE_KINDS = ["refuseTreat", "refuseAnswer", "refuseMove"];

const TRAINED = new Set(["firstAid", "nurse", "medic"]);
const clamp01 = (n) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(clamp01(rng()) * list.length))];

/** True when this person has real first aid training or enough first-aid knowledge. */
export function isTrained(role, firstAid = null) {
  return TRAINED.has(role) || (firstAid != null && Number(firstAid) >= 0.5);
}

/** How urgent the patient looks from signs already on the call, never from new physiology. */
export function urgencyOf({ signs = {}, arrest = false, bleeding = false } = {}) {
  if (arrest || bleeding || signs.breathing === "none") return 3;
  if (signs.breathing === "shallow" || signs.rate === "slow" || signs.cyanosis === "severe") return 2;
  if (signs.cyanosis === "mild" || signs.rate === "fast" || signs.breathing === "deep" || signs.noise) return 1;
  return 0;
}

/** Layperson technique is visibly and measurably worse than a trained helper's. */
export function techniqueFor(role, kind, firstAid = null) {
  if (isTrained(role, firstAid)) return { depth: "good", rate: "good", spot: kind === "compress" ? "center of the chest" : "on the wound" };
  if (kind === "compress") return { depth: "shallow", rate: "too fast", spot: "too low on the chest" };
  if (kind === "holdPressure") return { depth: "light", rate: "uneven", spot: "beside the wound" };
  return { depth: "good", rate: "good", spot: "as asked" };
}

/** The action for a chosen reaction. It is what the person does before anything is said. */
export function actionFor(reaction, state = {}, role = "layperson", rng = Math.random) {
  const { arrest = false, cprActive = false, hasAed = false, aedFetched = false,
    bleeding = false, pressureHeld = false, people = 1, firstAid = null } = state;
  if (reaction === "help") {
    if (arrest && !cprActive) {
      const trained = isTrained(role, firstAid);
      // Somebody with little first-aid knowledge calls for help and stays clear of the chest.
      // A person with first-aid knowledge or a trained role starts compressions.
      if (firstAid != null && !trained) {
        return { kind: "call", movement: "stay by the door and call for help", target: "door",
          line: "I've called 911. I don't know CPR.", lineAfterAction: true };
      }
      return {
        kind: "compress", movement: "kneel at the patient's chest", target: "patient", quality: techniqueFor(role, "compress", firstAid),
        line: trained ? "I know CPR. I'm starting compressions." : "I'll push on his chest. Like this?",
        lineAfterAction: true,
      };
    }
    if (arrest && hasAed && !aedFetched) {
      return { kind: "fetchAed", movement: "turn and go for the AED", target: "aed", line: "I'll get the AED.", lineAfterAction: true };
    }
    if (bleeding && !pressureHeld) {
      const trained = isTrained(role, firstAid);
      return {
        kind: "holdPressure", movement: "kneel and put a hand on the wound", target: "patient", quality: techniqueFor(role, "holdPressure", firstAid),
        line: trained ? "I'll hold pressure on that." : "I'll put my hand on it.", lineAfterAction: true,
      };
    }
    return { kind: "offer", movement: "step closer, ready to help", target: "patient", line: "Tell me what to do.", lineAfterAction: true };
  }
  if (reaction === "panic") {
    const kind = pick(PANIC_KINDS, rng);
    const map = {
      freeze: { movement: "freeze where they stand, staring", line: "I... I can't move." },
      shout: { movement: "shout toward the door", line: "Somebody help! Please!" },
      cry: { movement: "cover their face and cry", line: "I don't know what to do." },
      runDoor: { movement: "run for the door", target: "door", line: "I can't watch this!" },
      // Wrong information that is not a clinical fact or a past visit: a wrong direction.
      wrongInfo: { movement: "wave toward the wrong door", line: "The door's this way. No, wait, the other way!" },
    };
    return { kind, ...map[kind], lineAfterAction: true };
  }
  if (reaction === "interfere") {
    const kind = pick(people >= 2 ? INTERFERE_KINDS : INTERFERE_KINDS.filter((k) => k !== "argue"), rng);
    const map = {
      block: { movement: "step between you and the patient", target: "patient", line: "Stay back from him!" },
      grabArm: { movement: "reach out and grab your arm", target: "you", line: "Don't touch him!" },
      argue: { movement: "turn and argue with the other family member", target: "family", line: "No, you're making it worse!" },
      refuseLeaveRoom: { movement: "plant themselves in the doorway and stay", target: "door", line: "I'm not leaving this room." },
    };
    return { kind, ...map[kind], lineAfterAction: true, blocksView: true };
  }
  const kind = pick(REFUSE_KINDS, rng);
  const map = {
    refuseTreat: { movement: "put a hand out to keep you off the patient", target: "patient", line: "No. You're not touching him." },
    refuseAnswer: { movement: "turn their back and close off", line: "I'm not answering that." },
    refuseMove: { movement: "stand still and refuse to move", line: "I'm not going anywhere." },
  };
  return {
    kind, ...map[kind], lineAfterAction: true,
    playerCanContinue: true, playerOptions: ["talkRound", "getPast", "carryOn"],
  };
}

/** Weights from the call state. All four stay reachable; urgency, people and safety shift them. */
export function reactionWeights(state = {}) {
  const { people = 1, safe = true, role = "layperson", arrest = false, cprActive = false, hasAed = false,
    bleeding = false, pressureHeld = false, panic = 0, talkedRound = 0, shielded = false, backedOut = false,
    firstAid = null, riskTolerance = null, trust = null, familiar = false, service = "ems" } = state;
  const urgency = state.urgency ?? urgencyOf(state);
  const trained = isTrained(role, firstAid);
  const trustValue = typeof trust === "number" ? trust : trust?.[service] ?? null;
  const w = { help: 0.4, panic: 0.4, interfere: 0.3, refuse: 0.4 };
  if (urgency >= 3) {
    w.help += 3.2 + (trained ? 1.5 : 0) + (arrest && !cprActive ? 2.5 : 0) + (hasAed ? 0.4 : 0) + (bleeding && !pressureHeld ? 1.5 : 0);
    w.panic += 2.0 + clamp01(panic) * 3;
    w.interfere += 0.8 + (people >= 2 ? 0.7 : 0);
    w.refuse += 0.5;
  } else if (urgency === 2) {
    w.help += 2.0 + (trained ? 1 : 0) + (hasAed ? 0.5 : 0) + (bleeding && !pressureHeld ? 1 : 0);
    w.panic += 1.5 + clamp01(panic) * 2;
    w.interfere += 0.7 + (people >= 2 ? 0.5 : 0);
    w.refuse += 0.7;
  } else {
    w.help += 0.5 + (trained ? 0.5 : 0);
    w.panic += 0.6 + clamp01(panic) * 1.5;
    w.interfere += 0.4 + (people >= 2 ? 0.3 : 0);
    w.refuse += 1.3;
  }
  if (!safe) {
    w.help *= 0.35;
    w.panic += 2.5;
    w.refuse += 2.2;
    w.interfere += 0.8;
  }
  if (people >= 3) w.interfere += 0.6;
  // W295: the player's chosen spot and backing out change what a bystander or family member does.
  // Shielding the patient takes the crowd's pressure, and waiting outside lets the room settle.
  if (shielded) { w.interfere *= 0.45; w.help += 0.7; w.panic *= 0.85; }
  if (backedOut) { w.interfere *= 0.55; w.panic *= 0.7; w.help *= 0.7; w.refuse += 0.5; }
  if (talkedRound > 0) {
    w.refuse = Math.max(0, w.refuse - 1.4 * talkedRound);
    w.help += 1.2 * talkedRound;
    w.panic += 0.3 * talkedRound;
  }
  // A person's own numbers (people/npcLives.js) move the same weights the call state does.
  if (firstAid != null && trained) w.help += 0.4;
  if (riskTolerance != null) {
    const r = clamp01(riskTolerance);
    if (!safe) {
      w.help *= 0.15 + 1.35 * r; // low risk keeps clear of danger; high risk goes in
      w.panic *= 1.25 - 0.5 * r;
      w.refuse *= 1.35 - 0.9 * r;
    } else w.help *= 0.7 + 0.6 * r;
  }
  if (trustValue != null) {
    const t = clamp01(trustValue);
    w.help *= 0.5 + t; // trusted crew gets more help, distrusted crew gets less
    w.refuse *= 1.4 - 0.9 * t;
    w.interfere *= 1.15 - 0.4 * t;
    w.panic *= 1.15 - 0.35 * t;
  }
  if (familiar) { w.help += 0.7; w.refuse *= 0.7; }
  return w;
}

function weightedPick(weights, rng) {
  const entries = REACTIONS.map((k) => [k, Math.max(0, weights[k] ?? 0)]);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (total <= 0) return pick(REACTIONS, rng);
  let roll = clamp01(rng()) * total;
  for (const [k, v] of entries) {
    roll -= v;
    if (roll < 0) return k;
  }
  return entries[entries.length - 1][0];
}

/** One reaction for one person from the call state. Includes the action before its line. */
export function chooseCivilianReaction(state = {}) {
  const role = state.role ?? "layperson";
  const rng = typeof state.rng === "function" ? state.rng : Math.random;
  const urgency = state.urgency ?? urgencyOf(state);
  const reaction = state.forceReaction && REACTIONS.includes(state.forceReaction)
    ? state.forceReaction : weightedPick(reactionWeights({ ...state, urgency }), rng);
  const action = actionFor(reaction, state, role, rng);
  return { reaction, action, kind: action.kind, line: action.line, quality: action.quality ?? null,
    movement: action.movement, target: action.target ?? null, lineAfterAction: true,
    playerCanContinue: true, urgency, people: state.people ?? 1, safe: state.safe !== false };
}

/**
 * Reaction state for one civilian. Holds a choice briefly so the action can finish, re-evaluates
 * from the tracked call state, and lets the player talk someone round or walk past them.
 */
export function createCivilianReactions({ role = "layperson", rng = Math.random } = {}) {
  let current = null;
  let heldUntil = -Infinity;
  let lastState = {};
  let talkedRound = 0;
  let gotPast = false;

  function update(state = {}, t = 0) {
    lastState = { ...state };
    if (!current || t >= heldUntil) {
      const next = chooseCivilianReaction({ ...state, role: state.role ?? role, rng, talkedRound: talkedRound + (state.talkedRound ?? 0), urgency: urgencyOf(state) });
      if (!current || next.reaction !== current.reaction || next.kind !== current.kind) current = next;
      heldUntil = t + 4 + rng() * 3;
    }
    return { ...current, talkedRound, gotPast, playerCanContinue: true };
  }

  function talkRound(state = lastState) {
    talkedRound++;
    lastState = { ...lastState, ...state };
    const s = { ...lastState, role: lastState.role ?? role, rng, talkedRound, urgency: urgencyOf(lastState) };
    const urgentHelp = s.urgency >= 2 && s.safe !== false;
    const next = chooseCivilianReaction({ ...s, forceReaction: current?.reaction === "refuse" || current?.reaction === "interfere"
      ? (urgentHelp ? "help" : "panic") : undefined });
    if (current?.reaction === "refuse" || current?.reaction === "interfere" || current?.reaction === "panic") current = { ...next, resolved: "talkedRound" };
    else current = next;
    heldUntil = -Infinity;
    return { ...current, talkedRound, gotPast, playerCanContinue: true };
  }

  /** Walking past or carrying on with the patient always works; the person is not a wall. */
  function getPast() {
    gotPast = true;
    if (current) current = { ...current, resolved: "gotPast", blocksView: false, playerCanContinue: true };
    heldUntil = -Infinity;
    return { ...current, talkedRound, gotPast, playerCanContinue: true };
  }

  const reset = () => { current = null; heldUntil = -Infinity; talkedRound = 0; gotPast = false; };
  return { update, talkRound, getPast, reset, get current() { return current; }, get talkedRound() { return talkedRound; }, get gotPast() { return gotPast; } };
}

/** W382: the quality a civilian's own first-aid knowledge allows, good to poor. */
export function firstAidQuality(role = "layperson", kind = "still", firstAid = null) {
  const trained = isTrained(role, firstAid);
  const skill = firstAid != null && Number.isFinite(Number(firstAid)) ? clamp01(Number(firstAid)) : (trained ? 0.75 : 0.25);
  if (trained && skill >= 0.6) return { level: "good", label: "steady", score: 0.9, depth: "good", rate: "good", spot: kind === "compress" ? "center of the chest" : "on the wound" };
  if (trained || skill >= 0.4) return { level: "fair", label: "uncertain", score: 0.55, depth: "fair", rate: "uneven", spot: kind === "compress" ? "near the center of the chest" : "on the wound" };
  return { level: "poor", label: "rough", score: 0.25, depth: "shallow", rate: "uneven", spot: kind === "compress" ? "too low on the chest" : "beside the wound" };
}

/** Only what the person can see, before the crew arrive: no history, readings or diagnosis. */
export function firstAidSaw(signs = {}, extra = {}) {
  const out = [];
  const breathing = signs.breathing ?? null;
  if (extra.arrest || breathing === "none") out.push("They were not breathing.");
  else if (breathing === "shallow" || signs.rate === "slow") out.push("Their breathing was slow and shallow.");
  else if (breathing === "labored") out.push("They were working hard to breathe.");
  if (signs.awake === false) out.push("They would not wake up.");
  else if (signs.awake === true) out.push("They were awake.");
  if (extra.bleeding) out.push("There was blood on them.");
  if (signs.seizing || extra.seizing) out.push("They were shaking all over.");
  if (signs.cyanosis === "severe" || signs.cyanosis === "mild") out.push("Their lips looked gray.");
  return out.length ? out.join(" ") : "I could not tell what was wrong.";
}

/** What a civilian starts before EMS arrives, chosen from what they can see and their own training. */
export function preArrivalAction(state = {}) {
  const { signs = {}, role = "layperson", firstAid = null, bleeding = false, arrest = false, seizing = false } = state;
  const trained = isTrained(role, firstAid);
  const skill = firstAid != null && Number.isFinite(Number(firstAid)) ? clamp01(Number(firstAid)) : (trained ? 0.75 : 0.25);
  const extra = { bleeding, arrest, seizing };
  const saw = firstAidSaw(signs, extra);
  const out = (kind, movement, target, what) => {
    const quality = firstAidQuality(role, kind, firstAid);
    const handoverLine = `${what} ${saw}`.trim();
    return { kind, movement, target, what, saw, quality, handoverLine,
      line: kind === "compress" ? (trained ? "I know CPR. I'm starting compressions." : "I'll push on their chest.")
        : kind === "holdPressure" ? (trained ? "I'll hold pressure on that." : "I'll put my hand on it.")
          : kind === "recovery" ? "I'll roll them onto their side."
            : kind === "still" ? "I'll keep them still."
              : "I've called 911. I don't know CPR." };
  };
  if (arrest || signs.breathing === "none") {
    if (trained) return out("compress", "kneel at the patient's chest", "patient", "I pushed on their chest until you got here.");
    return out("call", "stay by the door with the phone", "door", "I called 911, but I do not know CPR.");
  }
  if (bleeding && (trained || skill >= 0.2)) return out("holdPressure", "kneel and put a hand on the wound", "patient", "I kept pressure on it until you got here.");
  if (signs.awake === false) {
    if (trained || skill >= 0.35) return out("recovery", "roll the patient onto their side", "patient", "I rolled them onto their side.");
    return out("call", "stay by the door with the phone", "door", "I called 911, but I did not know what to do.");
  }
  if (signs.awake === true) return out("still", "kneel beside the patient and keep them still", "patient", "I kept them still and told them not to move.");
  return null;
}

/**
 * State for the first aid a civilian starts before the crew arrive. It latches the first action
 * they know, keeps what they saw, and offers a handover action once the crew are with them.
 */
export function createPreArrivalFirstAid({ role = "layperson", firstAid = null, now = () => 0 } = {}) {
  const state = { active: null, startedAt: null, taken: false, handedOverAt: null };
  function update(signs = {}, t = now(), extra = {}) {
    if (state.active || state.taken) return null;
    const action = preArrivalAction({ signs, ...extra, role, firstAid });
    if (!action) return null;
    state.active = { ...action, startedAt: t };
    state.startedAt = t;
    return { ...state.active };
  }
  function handover() {
    if (!state.active || state.taken) return null;
    const a = state.active;
    return { kind: "handover", action: a.kind, movement: "stand up and tell you what happened", target: "you",
      what: a.what, saw: a.saw, quality: a.quality, line: a.handoverLine,
      whatTheyDid: a.what, whatTheySaw: a.saw, startedAt: state.startedAt };
  }
  function take(t = now()) {
    const h = handover();
    if (!h) return null;
    state.taken = true;
    state.handedOverAt = t;
    return h;
  }
  return { update, handover, take, state,
    get active() { return state.active ? { ...state.active } : null; },
    get taken() { return state.taken; },
    get startedAt() { return state.startedAt; } };
}

/** Player-facing first-aid handover text for the W073 check. */
export const FIRST_AID_LINES = Object.freeze([
  "I pushed on their chest until you got here.",
  "I kept pressure on it until you got here.",
  "I rolled them onto their side.",
  "I kept them still and told them not to move.",
  "They were not breathing.",
  "They would not wake up.",
  "There was blood on them.",
]);

/**
 * Two family members on the same call. They can choose differently; one then overrules the
 * other. A trained helper willing to act wins an urgent, safe disagreement; otherwise rank
 * (authority, then calm) decides.
 */
export function createCivilianGroup({ members = [{ id: "a", role: "layperson" }, { id: "b", role: "family" }], rng = Math.random } = {}) {
  let last = null;
  function update(state = {}) {
    const urgency = state.urgency ?? urgencyOf(state);
    const people = Math.max(2, state.people ?? members.length);
    const choices = members.map((m) => ({
      id: m.id, label: m.label ?? m.id, role: m.role ?? "layperson",
      authority: m.authority ?? 0.5, calm: m.calm ?? 0.5,
      ...chooseCivilianReaction({ ...state, role: m.role ?? "layperson", people, urgency, forceReaction: m.forceReaction, rng: m.rng ?? rng,
        firstAid: m.firstAid ?? state.firstAid, riskTolerance: m.riskTolerance ?? state.riskTolerance,
        trust: m.trust ?? state.trust, familiar: m.familiar ?? state.familiar }),
    }));
    const reactions = new Set(choices.map((c) => c.reaction));
    if (reactions.size <= 1) {
      last = { members: choices, disagree: false, winner: choices[0].id, overruled: null, outcome: choices[0].reaction };
      return last;
    }
    const urgentSafe = urgency >= 2 && state.safe !== false;
    const ranked = [...choices].sort((a, b) => {
      if (urgentSafe && (a.reaction === "help") !== (b.reaction === "help")) return a.reaction === "help" ? -1 : 1;
      const ar = (a.authority + a.calm * 0.25 + (isTrained(a.role) ? 0.1 : 0));
      const br = (b.authority + b.calm * 0.25 + (isTrained(b.role) ? 0.1 : 0));
      return br - ar;
    });
    const winner = ranked[0];
    const overruled = choices.find((c) => c.id !== winner.id);
    last = {
      members: choices, disagree: true, winner: winner.id, overruled: overruled.id, outcome: winner.reaction,
      overruleLine: `${winner.label} overrules ${overruled.label}.`,
    };
    return last;
  }
  return { update, get last() { return last; } };
}
