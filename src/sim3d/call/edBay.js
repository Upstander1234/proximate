// edBay.js: the receiving bay. Who is standing in it, the bed they brought, and the
// move of the patient from our cot onto it. State and rules with no renderer
// attached, the same shape stretcher.js and stairChair.js have.
//
// The point of this file is that the radio patch now reaches further than a timer.
// A bay that was told what is coming has the bed down, its rails dropped and a slide
// board on it, and people standing there to take hold. A bay that was told nothing has
// a bed left high from the last patient with its rails up, and one nurse. The move
// itself is the same move either way; what differs is how hard it is, which is the
// thing a crew actually feels.
//
// Rules held to here, as everywhere below the call runtime:
//   - no physiology. Nothing here reads a patient or calls physio(). A rough move
//     emits a jolt the scene can show; what a jolt does to a body is not this file's
//     business and is not modeled anywhere yet (see the note in 3d.md).
//   - nothing is printed as a rule. Every refusal comes back as a sentence the player
//     can read, from the physical situation that caused it.
//   - no scoring. The debrief recounts the move; it does not mark it.
//
// Sources and anchors:
//   - One rescuer's sustainable share of a lift is the NIOSH lifting equation's load
//     constant, 23 kg (Waters et al., Ergonomics 1993). Imported from stairChair.js
//     rather than written again, so the two agree by construction.
//   - Team lifting does not add up. The NIOSH applications manual puts a two-person
//     team at about two thirds of the sum of their individual capacities and a
//     three-person team at about half, which is TEAM_FACTOR below.
//   - The bed's travel is the range a US emergency-department stretcher covers.
//   - Everything else (the friction shares, how much easier a push is than a lift, the
//     height tolerance, the seconds) is our own setting with no anchor, and says so.

import { SUSTAIN_KG } from "../equipment/stairChair.js";

/** Mattress-top travel of an ED stretcher, meters (class-typical, approximate). */
export const BED_TRAVEL = [0.56, 0.97];
/** Where a bay that was expecting somebody leaves the bed: low, ready to receive. No anchor. */
export const BED_READY_H = 0.66;
/** Where a bed left from the last patient sits: up at working height. No anchor. */
export const BED_LEFT_H = 0.91;
/** Seconds per step as the bed is raised or lowered; it travels in 0.05 m steps. No anchor. */
export const BED_STEP = 0.05, BED_STEP_S = 0.5;

/**
 * Within this height difference the mattresses meet well enough that the patient is
 * pushed across rather than carried up. Our setting, no anchor; it is about the depth
 * of the lip a draw sheet rides over.
 */
export const SLIDE_TOL = 0.06;

/**
 * The share of body weight the team has to overcome to slide a patient sideways, by
 * what is under them. A patient on a sheet over a mattress is roughly a half, a slide
 * board far less; both are our own settings. They stand in for the friction between
 * the patient and what they are lying on, which is why the board matters so much.
 */
export const FRICTION = { none: 0.70, sheet: 0.50, board: 0.15 };

/**
 * How many times easier the same kilograms are to push sideways at waist height than
 * to lift. Our setting, no anchor. It exists because the NIOSH constant is a LIFT
 * limit, and a level slide is not a lift: the two mattresses carry the weight and the
 * team only overcomes friction. Without this the model says four people cannot move
 * an ordinary adult across two beds of the same height, which is plainly wrong.
 */
export const PUSH_EASE = 3;

/**
 * Over this much height difference the team is lifting the whole half of the patient
 * they have hold of, not part of it. Our setting, no anchor.
 */
export const FULL_LIFT_H = 0.20;
/** The share of a patient's weight on the hands of the team moving them, at worst. No anchor. */
export const LIFT_SHARE = 0.5;

/** Team capacity as a multiple of one rescuer's, by how many take hold (NIOSH, see above). */
export const TEAM_FACTOR = [0, 1, 1.33, 1.5, 1.6];

/** Seconds for a move that is well within the team's capacity. No anchor. */
export const SLIDE_S = 6;

/**
 * What falls out of the numbers above, worth knowing before anyone tunes them: at a MATCHED height
 * a draw-sheet slide nearly always goes, however heavy the patient, because the two mattresses are
 * carrying them and the team is only overcoming friction. That is not a softness in the model; it is
 * what crews find, and it is why the height is the thing worth getting right. The weight only bites
 * once some of the patient has to come up, which is exactly when a real crew reaches for the bed
 * controls instead of the sheet.
 */
/** Below this the team will not take the patient; they ask for the bed down or more hands. No anchor. */
export const REFUSE_EASE = 0.45;

/**
 * Beyond this height difference it is not a transfer at all. However many hands are on the sheet,
 * nobody carries a patient a third of a meter up onto a bed that adjusts: they lower the bed. So this
 * is refused on the gap alone rather than on how hard the team would find it, because the alternative
 * is right there. Our setting, no anchor.
 */
export const MAX_GAP = 0.30;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Who is in the bay, from what the patch got them (radioReport.js's prep list) and
 * whether the team has finished gathering. `hands` is whether that person will take
 * hold of the patient: a physician in a resuscitation room stands at the head and
 * directs, which is worth a great deal and is worth no hands on the sheet.
 */
export function bayStaff(prep = [], teamReady = true) {
  const has = (k) => prep.includes(k);
  // Somebody is always there, patch or no patch: a bay with nobody in it is not a bay.
  const staff = [{ role: "nurse", hands: 1 }];
  if (has("team") && teamReady) staff.push({ role: "nurse", hands: 1 }, { role: "technician", hands: 1 });
  if (has("resus") && teamReady) staff.push({ role: "physician", hands: 0 });
  return staff;
}

/**
 * Our own hands, counted by what each of us is doing rather than by how many of us there are. A
 * partner holding an airway open is not a partner on the count of three: the move happens around
 * them or it waits. A plain number still means that many free hands, which is what every caller
 * passed before this.
 */
export function crewHands(crew = 2) {
  // A function, so a scene can hand in a live answer: what a partner is doing changes while the
  // move is being set up, and the count that matters is the one at the moment of the lift.
  const c = typeof crew === "function" ? crew() : crew;
  if (typeof c === "number") return Math.max(0, Math.round(c));
  return (c ?? []).filter((m) => !m?.busy).length;
}

/**
 * What the call already knows about our crew, as that list. The job and the fetch come straight
 * off the partner the game is running; bagging and holding an airway are the player's own hands,
 * and a player with their hands on the patient's jaw is not lifting either. Kept here so the one
 * place that counts hands and the one place that knows what they are doing cannot disagree.
 */
export function crewAtBed({ partner = null, fetch = null, bagging = false, airwayHeld = false, crew = 2 } = {}) {
  const out = [{ name: "you", busy: bagging ? "bagging" : airwayHeld ? "holding the airway" : null }];
  if (crew >= 2) {
    out.push({
      name: partner?.name ?? "partner",
      busy: partner?.job ? (partner.job.task?.name ?? "busy") : fetch ? "fetching" : null,
    });
  }
  for (let i = out.length; i < crew; i++) out.push({ name: `crew ${i + 1}`, busy: null });
  return out;
}

/** How many pairs of hands are on the patient: our own free ones plus whoever helps. */
export function handsFor(staff = [], crew = 2) {
  return crewHands(crew) + staff.reduce((n, p) => n + (p.hands ?? 0), 0);
}

/** One rescuer's share times the team's own multiple; past three, the multiple stops growing much. */
export function teamCapacity(hands) {
  const n = Math.max(0, Math.round(hands));
  const f = TEAM_FACTOR[Math.min(n, TEAM_FACTOR.length - 1)] ?? TEAM_FACTOR[TEAM_FACTOR.length - 1];
  return SUSTAIN_KG * f;
}

/**
 * What the move asks of the team, in kilograms of lift-equivalent. Two different jobs
 * live in this one number, and the difference between them is the whole reason a crew
 * matches the heights first:
 *   level    the mattresses carry the weight and the team pushes against friction;
 *   mismatch part of the patient has to be carried up, and the lift limit bites.
 */
export function moveDemandKg({ weightKg = 80, surface = "sheet", dH = 0 } = {}) {
  const friction = FRICTION[surface] ?? FRICTION.sheet;
  const push = (weightKg * friction) / PUSH_EASE;
  const over = Math.max(0, Math.abs(dH) - SLIDE_TOL);
  const lift = weightKg * LIFT_SHARE * clamp(over / FULL_LIFT_H, 0, 1);
  return push + lift;
}

/** Above 1 the move is within the team's capacity. Below it, slower and rougher. */
export function moveEase(opts) {
  const demand = moveDemandKg(opts);
  if (!(demand > 0)) return 99;
  return teamCapacity(opts.hands ?? 2) / demand;
}

/**
 * The bed. Its height is the staff's to set, and they set it before we arrive only if
 * they were told we were coming; otherwise it is wherever the last patient left it.
 */
export function createEdBed({ prepared = false, board = null } = {}) {
  const state = {
    height: prepared ? BED_READY_H : BED_LEFT_H,
    rails: prepared ? "down" : "up",
    // A bay that was expecting a patient lays a slide board on the bed. Nobody carries
    // one on an ambulance in this game, so an unprepared bay means a sheet move.
    board: board ?? prepared,
    patient: null, moving: null,
  };
  let travel = null;   // { to, left } while the bed is going up or down

  return {
    state,
    get height() { return state.height; },
    setRails(up) { state.rails = up ? "up" : "down"; return state.rails; },

    /** Start the bed moving toward a height. It travels in steps, like the cot does. */
    moveTo(h) {
      const to = clamp(h, BED_TRAVEL[0], BED_TRAVEL[1]);
      const steps = Math.abs(to - state.height) / BED_STEP;
      if (steps < 0.5) return false;
      travel = { to, left: steps * BED_STEP_S };
      state.moving = to > state.height ? "up" : "down";
      return true;
    },

    update(dt) {
      if (!travel) return;
      travel.left -= dt;
      if (travel.left > 0) {
        const total = Math.abs(travel.to - state.height);
        const step = Math.min(total, (dt / BED_STEP_S) * BED_STEP);
        state.height += Math.sign(travel.to - state.height) * step;
        return;
      }
      state.height = travel.to; travel = null; state.moving = null;
    },
  };
}

/**
 * The move itself. The cot is the stretcher.js state; the bed is above. Everything that
 * can stop it comes back as { ok: false, why }, in words, because the player should be
 * told what is in the way rather than shown a greyed-out button.
 *
 * on: a callback for what the scene can show, the way stairChair.js emits its own.
 */
export function createBedTransfer({ cot, bed, staff = [], crew = 2, alongside = () => true, on = () => {} } = {}) {
  const state = { moving: false, left: 0, jolts: 0, done: false };

  function blockers() {
    const c = cot?.state ?? {};
    const out = [];
    if (!c.patient) out.push("Nobody is on the cot.");
    if (!alongside()) out.push("The cot is not alongside the bed.");
    if (!c.brake) out.push("Set the cot's brake first.");
    if (c.strapped) out.push("The straps are still across the patient.");
    // The rail between the two surfaces is the one in the way. Which side that is depends
    // on how the cot was brought in, so both are treated as the transfer side here.
    if (c.railL === "up" && c.railR === "up") out.push("Both cot rails are up.");
    if (bed?.state?.rails === "up") out.push("The bed's rails are up.");
    return out;
  }

  return {
    state,
    /** What is in the way right now, as sentences. Empty means the move can start. */
    get blockers() { return blockers(); },

    /** How hard this move is going to be, for a scene that wants to warn before it starts. */
    reading(weightKg) {
      const dH = (bed?.height ?? 0) - (cot?.height?.() ?? cot?.state?.heightIndex ?? 0);
      return { dH, ease: moveEase({ weightKg, surface: bed?.state?.board ? "board" : "sheet", dH, hands: handsFor(staff, crew) }) };
    },

    /**
     * Start it. cotTop is the cot's own mattress-top height in meters, which the caller
     * reads from stretcher.js's HEIGHTS; this file does not reach into the cot for it.
     */
    begin({ cotTop, weightKg = 80 }) {
      if (state.moving || state.done) return { ok: false, why: "Already moving." };
      const why = blockers();
      if (why.length) return { ok: false, why: why[0], all: why };

      const dH = (bed?.height ?? 0) - cotTop;
      const hands = handsFor(staff, crew);
      const surface = bed?.state?.board ? "board" : "sheet";
      const ease = moveEase({ weightKg, surface, dH, hands });
      const gapWords = `Match the bed to the cot, ${Math.round(Math.abs(dH) * 100)} cm ${dH > 0 ? "down" : "up"}.`;
      if (Math.abs(dH) > MAX_GAP) return { ok: false, ease, dH, hands, why: `That is a carry, not a transfer. ${gapWords}` };
      if (ease < REFUSE_EASE) {
        return { ok: false, ease, dH, hands,
          why: Math.abs(dH) > SLIDE_TOL
            ? `That is a lift, not a slide. ${gapWords}`
            : "Too much weight for the hands you have." };
      }

      state.moving = true;
      state.left = SLIDE_S / clamp(ease, REFUSE_EASE, 1);
      on("slideStart", { ease, dH, hands, surface, seconds: state.left });
      return { ok: true, ease, dH, hands, seconds: state.left };
    },

    update(dt) {
      if (!state.moving) return;
      state.left -= dt;
      if (state.left > 0) return;
      state.moving = false; state.done = true;
      const patient = cot.state.patient;
      cot.state.patient = null;
      if (bed) bed.state.patient = patient;
      on("onBed", { patient, jolts: state.jolts });
    },

    /**
     * A move the team is straining through is not a smooth one. The scene calls this as
     * the slide runs; it is separate from update so the jolt lands on the frame the
     * patient actually moves, not on a tick boundary of this file's choosing.
     */
    jolt(hard = false) { state.jolts++; on("jolt", { hard }); },
  };
}
