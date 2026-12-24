// scenePpe.js: what the crew put on before they touch anybody, and what is on the floor waiting
// for a bare hand. No Babylon, so src/scripts/verifyScenePpe.mjs measures all of it under node.
//
// The overdose call has had `sharps: true` on the syringe in CLUES since the clue table was
// written (life/apartmentSearch.js), and nothing read it beyond putting a line in the record once
// the crew had already found it. The hazard only exists before it is found, which is the part that
// was missing.
//
// Two levers, and they do different things, which is the whole point of modelling it at all:
//
//   Light is what stops the needle. You cannot see a syringe on a dark bathroom floor, and this
//   flat arrives with one lamp on in the living room (game/call3d.js) and every other fixture off.
//   render/interiorLight.js has had `lux(id)` and a comment offering it "for anything that wants to
//   reason about the dark" since it was written, and nothing took it up. This does.
//
//   Gloves do not stop a needle. A nitrile glove is punctured by the same needle; what it does is
//   wipe some of what is on it off on the way through. So gloves here change what the exposure is
//   recorded as, not whether the stick happens. Crews are taught this and games usually get it
//   backwards, which is a reason to get it right.
//
// Numbers:
//   [A] STICK_DARK, the chance of a stick going through a place with a loose uncapped needle in it
//       in the dark, is a gameplay setting. No per-event figure exists to anchor it to: the
//       published occupational numbers are per person-year, which says nothing about one search.
//   [A] SEE_IT_LUX, the illuminance at which a syringe on a floor is simply seen, is set by eye
//       against render/interiorLight.js's own residential targets (a bathroom is 100-200 lx).
//   [A, G] GLOVE_INOCULUM, how much of what is on the needle gets through a single glove. The
//       mechanism is real and widely taught. Bennett and Howard (J Am Coll Surg 1994) measured a
//       46 to 86% drop in transferred blood for a SOLID suture needle wiping through a glove; a
//       syringe needle is hollow and carries blood in its lumen, where a glove cannot reach it, so
//       that figure does not transfer and the reduction here is deliberately smaller than the
//       bottom of it: a quarter kept out rather than half or more. (PR 58's reading; PR 31 first
//       built this lever at half, which sat inside Bennett's solid-needle range rather than below
//       it.) The fraction is still this project's own, not a measurement.

export const STICK_DARK = 0.35;
export const SEE_IT_LUX = 80;
export const GLOVE_INOCULUM = 0.75;
/** [A] Feeling along the wall for a switch in a room you have never been in. */
export const SWITCH_HUNT_S = 4;
/** [A] Pulling on gloves and eye protection, done properly, off a belt pouch. */
export const GLOVE_UP_S = 6;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/**
 * How likely a hand going into this place is to find the needle the hard way. 1 in the pitch dark,
 * falling away as the room comes up to something you can see a thin steel thing on a floor in.
 */
export const stickChance = (lux) => STICK_DARK * clamp(1 - lux / SEE_IT_LUX, 0.05, 1);

/**
 * `lux(room)` is how lit that room is, which the call reads off its own fixtures. `rng` so a check
 * can pin it. `record` and `note` are the call's own, the same two every other scene layer takes.
 */
export function createScenePpe({ lux = () => 0, rng = Math.random, record = () => {}, note = () => {} } = {}) {
  let gloved = false, eyes = false;
  const sticks = [];

  /**
   * The crew put their hands into a place. `sharps` is whether there is a loose uncapped needle in
   * it, `room` which room it is, for the light. Returns what happened, and writes it down: a stick
   * is the crew's own injury and belongs in the record whether or not anybody asks about it later.
   */
  function handsInto({ slot, sharps = false, room = null } = {}) {
    if (!sharps) return { stuck: false };
    // A place that has already drawn blood does not draw it twice (PR 58's rule, carried over):
    // once the needle is in your finger you know exactly where it was, and nobody reaches blind
    // into the same spot again.
    if (slot != null && sticks.some((st) => st.slot === slot)) return { stuck: false, known: true };
    const lit = lux(room);
    const p = stickChance(lit);
    if (rng() >= p) {
      // Seen in time, or lucky. Only the first is worth saying out loud.
      if (lit >= SEE_IT_LUX) note("You see the needle before your hand gets near it.");
      return { stuck: false, chance: p, lux: lit };
    }
    const stick = { slot, room, gloved, inoculum: gloved ? GLOVE_INOCULUM : 1, lux: lit };
    sticks.push(stick);
    note(gloved
      ? "Something goes through the glove into your finger. It is the needle."
      : "Something goes into your finger. It is the needle, and you had nothing on.");
    record("hazard", { what: "needlestick", gloved,
      text: gloved
        ? `Needlestick through a glove going through the ${room ?? "scene"} in the dark.`
        : `Needlestick with no gloves on going through the ${room ?? "scene"} in the dark.` });
    return { stuck: true, chance: p, lux: lit, ...stick };
  }

  // Things that take a moment and have to be ticked, the same shape life/apartmentSearch.js's own
  // jobs use: one at a time, counted down by the frame loop, finished by their own callback.
  let job = null;

  return {
    get gloved() { return gloved; },
    get eyeProtection() { return eyes; },
    /** What the crew's hands are busy with, for whatever is naming it on the ring. */
    get busy() { return job?.what ?? null; },
    /** Gloves and eye protection, together, because that is how the pouch is packed. */
    donPpe() {
      if (gloved) return { ok: false, why: "You already have them on." };
      if (job) return { ok: false, why: "One thing at a time." };
      job = { what: "gloves", left: GLOVE_UP_S, done: () => {
        gloved = true; eyes = true;
        record("procedure", { id: "ppe" });
        note("Gloves on, eye protection on.");
      } };
      return { ok: true, why: "" };
    },
    /**
     * Feel along the wall for the switch. Quicker in a room you can already see, because then you
     * are looking at it rather than feeling for it. `found` is the call's own, because which
     * fixture a room has is the building's business, not this layer's.
     */
    findSwitch(room, found) {
      if (job) return { ok: false, why: "One thing at a time." };
      const lit = lux(room) > 0;
      job = { what: "switch", left: lit ? SWITCH_HUNT_S / 2 : SWITCH_HUNT_S, done: found };
      note(lit ? "You reach for the switch." : "You feel along the wall by the door for the switch.");
      return { ok: true, why: "" };
    },
    /** One frame. */
    update(dt) {
      if (!job) return;
      job.left -= dt;
      if (job.left > 0) return;
      const { done } = job;
      job = null;
      done?.();
    },
    handsInto,
    /** Every stick this call, for the debrief. */
    sticks: () => sticks.slice(),
    /** What the chance would be right now in this room, for the check and for nothing else. */
    riskIn: (room) => stickChance(lux(room)),
  };
}
