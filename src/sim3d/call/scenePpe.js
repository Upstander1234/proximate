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
//
// Eye protection, and what comes after an exposure:
//
//   Eye protection stops a splash and nothing else. When the patient vomits with the player's face
//   over theirs, it lands on the glasses or in the eyes. Vomiting is the engine's own count
//   (patientSigns.js `vomits`), only read here. Nothing else in the 3D call throws fluid at a face:
//   there is no spurting bleed yet, and suction draws fluid away from the player.
//
//   Afterward a crew washes it and tells somebody. NIOSH ("Bloodborne Infectious Disease Risk
//   Factors", first aid): wash needlesticks and cuts with soap and water, irrigate eyes with clean
//   water, saline or sterile irrigant, report to the supervisor, seek care at once. The report is
//   what gets the source patient tested and prophylaxis started, which is wanted "as soon as
//   possible" (US Public Health Service, MMWR 2001;50(RR-11)). The same guideline does not count
//   vomit as infectious unless there is blood in it, so nothing here says a splash needs
//   prophylaxis: it says it was reported, and that is somebody else's decision to make in time.
//   Nothing offers any of this because an exposure happened. The tap and the radio are always there.
//
//   [A] SPLASH_CHANCE and SPLASH_M, how likely a vomit is to reach a face and from how far, have no
//       anchor. The distance is eye to mouth, so standing over somebody on a floor is out of range
//       and kneeling at the head is in it.
//   [E] WASH_S is CDC's hand washing time, "at least 20 seconds". It gives none for a needlestick.
//   [A] RINSE_S and RADIO_S are gameplay settings. Real eye flushing runs to minutes.

import { negated } from "./careReport.js";

export const STICK_DARK = 0.35;
export const SEE_IT_LUX = 80;
export const GLOVE_INOCULUM = 0.75;
/** [A] Feeling along the wall for a switch in a room you have never been in. */
export const SWITCH_HUNT_S = 4;
/** [A] Pulling on gloves and eye protection, done properly, off a belt pouch. */
export const GLOVE_UP_S = 6;

/** [A] A splash reaches a face within SPLASH_M, and is likeliest this close or closer. */
export const SPLASH_CHANCE = 0.6, SPLASH_CLOSE_M = 0.5, SPLASH_M = 1.1;
export const WASH_S = 20, RINSE_S = 30, RADIO_S = 8;
/** The pieces in the flat with running water (world/walkUpPlan.js): the basin and the kitchen tap. */
export const SINKS = new Set(["vanity", "counter"]);

/**
 * What a sharp is called, by a clue's own `sharp`. A cut on household glass is an injury and not
 * somebody else's blood, so it is `cut` and not a needlestick.
 */
const SHARPS = {
  needle: { what: "needlestick", it: "the needle", bare: "It is the needle, and you had nothing on." },
  penNeedle: { what: "needlestick", it: "the pen needle", bare: "It is a used pen needle, and you had nothing on." },
  lancet: { what: "needlestick", it: "the lancet", bare: "It is a used lancet, and you had nothing on." },
  glass: { what: "cut", it: "the broken glass", bare: "It is broken glass, and you had nothing on." },
};
const BUSY = { gloves: "Pulling gloves on", switch: "Feeling for the switch", wash: "Washing your hands",
  rinse: "Rinsing your eyes", radio: "On the radio to your supervisor" };

/** The chance a vomit reaches a face whose eyes are `m` meters from the patient's mouth. */
export const splashChance = (m) => SPLASH_CHANCE * Math.max(0, Math.min(1, (SPLASH_M - m) / (SPLASH_M - SPLASH_CLOSE_M)));

/**
 * Whether the player's own words tell somebody that they were hurt or exposed. The needle on the
 * tile is in every good report of the overdose call, so "needle" alone is not it.
 */
const TOLD = [
  /\bneedle[\s-]?sticks?\b/i,
  /\b(?:stuck|pricked|poked|cut) (?:myself|me\b|my (?:hand|finger|thumb)|(?:by|with|on) (?:a|the|his|her|their) (?:\w+ )?(?:needle|syringe|lancet|glass))/i,
  /\b(?:in|into|to|on) my (?:eyes?|face|mouth)\b/i,
  /\b(?:I|we)(?: was| were| got|'ve been| have been| had) (?:splashed|exposed)\b/i,
  /\b(?:sharps|blood|bloodborne|body fluid|eye|crew|occupational) exposure\b/i,
];
export const tellsOfExposure = (text) => TOLD.some((re) => {
  const s = String(text ?? ""), at = s.search(re);
  return at >= 0 && !negated(s, at);
});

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
export function createScenePpe({ lux = () => 0, rng = Math.random, record = () => {}, note = () => {}, now = () => 0, glovesOff = () => {} } = {}) {
  let gloved = false, eyes = false;
  // Everything that got through to the crew: { what, gloved, at, washedAt, reportedAt, ... }.
  const exposures = [];
  const isStick = (x) => x.slot !== undefined;
  let vomits = null;

  /**
   * The crew put their hands into a place. `sharps` is whether there is a loose uncapped needle in
   * it, `sharp` what kind (SHARPS above), `room` which room it is, for the light. Returns what happened, and writes it down: a stick
   * is the crew's own injury and belongs in the record whether or not anybody asks about it later.
   */
  function handsInto({ slot, sharps = false, sharp = "needle", room = null } = {}) {
    if (!sharps) return { stuck: false };
    // A place that has already drawn blood does not draw it twice (PR 58's rule, carried over):
    // once the needle is in your finger you know exactly where it was, and nobody reaches blind
    // into the same spot again.
    if (slot != null && exposures.some((x) => x.slot === slot)) return { stuck: false, known: true };
    const kind = SHARPS[sharp] ?? SHARPS.needle;
    const lit = lux(room);
    const p = stickChance(lit);
    if (rng() >= p) {
      // Seen in time, or lucky. Only the first is worth saying out loud.
      if (lit >= SEE_IT_LUX) note(`You see ${kind.it} before your hand gets near it.`);
      return { stuck: false, chance: p, lux: lit };
    }
    const stick = { what: kind.what, slot: slot ?? null, room, gloved, inoculum: gloved ? GLOVE_INOCULUM : 1, lux: lit,
      at: now(), washedAt: null, reportedAt: null };
    exposures.push(stick);
    note(gloved
      ? `Something goes through the glove into your finger. It is ${kind.it}.`
      : `Something goes into your finger. ${kind.bare}`);
    const name = kind.what === "cut" ? "Cut on broken glass" : "Needlestick";
    record("hazard", { what: kind.what, gloved,
      text: `${name} ${gloved ? "through a glove" : "with no gloves on"} going through the ${room ?? "scene"}${
        lit < SEE_IT_LUX ? " in the dark" : ""}.` });
    return { stuck: true, chance: p, lux: lit, ...stick };
  }

  /**
   * One frame of the patient's own vomiting. `count` is episodes so far, from the engine; `meters`
   * is from the player's eyes to the patient's mouth. A new episode reaches the face or does not,
   * and eye protection decides what that means.
   */
  function vomitNear(count, meters) {
    const was = vomits;
    vomits = count;
    if (was === null || count <= was) return { splashed: false };
    if (rng() >= splashChance(meters)) return { splashed: false };
    if (eyes) { note("It hits your glasses and runs down them."); return { splashed: true, exposed: false }; }
    exposures.push({ what: "splash", gloved, at: now(), washedAt: null, reportedAt: null });
    note("It catches you in the face. Some of it is in your eyes.");
    record("hazard", { what: "splash", gloved, text: "Vomit splashed into the eyes with no eye protection on." });
    return { splashed: true, exposed: true };
  }

  /** At a running tap. `still` says whether the player is still at it: walking off stops the job. */
  function atTap(what, still) {
    if (job) return { ok: false, why: "One thing at a time." };
    const eye = what === "rinse";
    job = { what, still, left: eye ? RINSE_S : WASH_S, done: () => {
      // Nobody washes through a glove. A fresh pair is back in the pouch.
      const off = gloved ? "The gloves are off. " : "";
      if (gloved) glovesOff();
      gloved = false;
      for (const x of exposures) if ((x.what === "splash") === eye) x.washedAt ??= now();
      record("wash", { id: eye ? "eyes" : "hands" });
      note(off + (eye ? "You have rinsed your eyes under the tap." : "You have washed your hands with soap and water."));
    } };
    return { ok: true, why: "" };
  }

  /** Somebody has been told, by radio or in the player's own words. True if there was anything new. */
  function told(to) {
    const open = exposures.filter((x) => x.reportedAt == null);
    if (!open.length) return false;
    for (const x of open) x.reportedAt = now();
    record("reported", { id: `exposure or injury, to the ${to}` });
    return true;
  }

  // Things that take a moment and have to be ticked, the same shape life/apartmentSearch.js's own
  // jobs use: one at a time, counted down by the frame loop, finished by their own callback.
  let job = null;

  return {
    get gloved() { return gloved; },
    get eyeProtection() { return eyes; },
    /** What the crew's hands are busy with, for whatever is naming it on the ring. */
    get busy() { return job?.what ?? null; },
    get busyLabel() { return BUSY[job?.what] ?? ""; },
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
    vomitNear,
    /** What a piece with a tap offers, whether or not anything has happened. */
    tapEntries(id, still = () => true) {
      if (!SINKS.has(id)) return [];
      const row = (what, label) => ({ id: `tap_${what}`, label, disabled: () => !!job || !still(),
        reason: () => (job ? "One thing at a time." : "You need both hands, and to be at the tap."),
        run: () => atTap(what, still) });
      return [row("wash", "Wash your hands"), row("rinse", "Rinse your eyes")];
    },
    /** Raise the supervisor on the radio. */
    radioSupervisor() {
      if (job) return { ok: false, why: "One thing at a time." };
      job = { what: "radio", left: RADIO_S, done: () => {
        const mine = exposures.filter((x) => x.reportedAt == null);
        if (!told("supervisor")) { note('Supervisor: "Copy. Nothing further."'); return; }
        note(mine.every((x) => x.what === "cut")
          ? 'You tell your supervisor you are hurt. "Copy. I am writing up the injury."'
          : 'You tell your supervisor what happened. "Copy. I am opening an exposure report, and I will ask the hospital about testing the patient."');
      } };
      return { ok: true, why: "" };
    },
    /** The player's own words to the hospital, which count as telling them if they do tell them. */
    said: (text) => tellsOfExposure(text) && told("hospital"),
    /** One frame. */
    update(dt) {
      if (!job) return;
      if (job.still && !job.still()) { job = null; note("You leave the tap before you are done."); return; }
      job.left -= dt;
      if (job.left > 0) return;
      const { done } = job;
      job = null;
      done?.();
    },
    handsInto,
    /** Every stick this call, for the debrief. */
    sticks: () => exposures.filter(isStick),
    /** Every exposure, splashes included, with when it was washed and reported (null if never). */
    exposures: () => exposures.map((x) => ({ ...x })),
    /** What the chance would be right now in this room, for the check and for nothing else. */
    riskIn: (room) => stickChance(lux(room)),
  };
}
