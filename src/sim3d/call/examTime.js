// examTime.js: an assessment takes the time it takes.
//
// What was wrong. In the 2D game every act costs sim seconds: a chest is 25, the pupils 10, a
// capillary refill 2. In 3D the player's own hands were the only cost, so a finding arrived in the
// frame the pill was clicked and a head-to-toe survey of eight regions cost eight menu slides. The
// partner, meanwhile, has always worked the other way: call/partner.js counts their job down
// (`job.left -= dt`) at the pace call/partnerTraits.js gives them, and their reading arrives at the
// end. So the same act took the partner forty seconds and the player none.
//
// What this does. It holds the player's hands for the act's own seconds, runs the act when they
// come free, and lets the patient go on being a patient in between. Nothing here decides what a
// finding IS: the act's own function is handed over untouched and called later.
//
// Where the seconds come from. Not from here. `cost` on the 2D act in actions.js LIB, which is the
// one place this project has ever kept them, read by id at call time so an act retimed there is
// retimed here. The only judgements are the three below.
import { LIB } from "../../actions.js";

/**
 * [G] The 2D act each 3D-only step stands for. The 3D scene splits some work the 2D game takes as
 * one act (a chest listened to field by field rather than one verdict a side) and names others
 * differently, so each is pinned to the 2D act whose seconds it is borrowing, rather than given a
 * number of its own.
 */
export const STANDS_FOR = {
  rouse: "loc",            // tap the shoulders and shout: the 2D level-of-consciousness check
  avpu: "loc",             // the same act graded
  look: "breathingCheck",  // a look at the chest and the colour, which 2D prices as a quick look
  pupils: "pupils",
  skin: "skin",
  airwayLook: "airwayLook",
};

/** [E] A chest is one 25 s act in 2D and six fields in 3D, so a field is that cost over the fields
 * it was listened to in. Listening to every field costs what the 2D act costs; stopping after two
 * costs a third of it, which is the point of splitting them. */
export const LUNG_FIELDS_IN_A_CHEST = 6;

/** [E] The same split for the heart: one act in 2D, four spots in 3D (./auscultate3d.js). */
export const HEART_SPOTS_IN_A_HEART = 4;

/** The Cincinnati screen's own hold for the arms. */
export const ARMS_HELD_S = 10;

/** [G] An act with no 2D counterpart at all. Nothing uses this today; it is the floor so that a
 * step added to the 3D scene before its 2D act exists still takes a moment rather than none.
 * Nothing in the library is priced at nothing either, so "now" below is a floor of the same kind. */
export const UNPRICED_S = 5;

/**
 * [G] The 3D-only preparation steps with no 2D act to stand for: snapping an ampule, injecting air
 * into a vial, drawing up, labelling a syringe and opening a sealed pack. They are our own
 * settings with no anchor, priced in the same sim seconds as every other act.
 */
export const PREP_S = Object.freeze({ prep_break: 4, prep_air: 5, prep_draw: 8, prep_label: 6, pack_open: 6 });

const costOf = (id) => LIB.find((a) => a.id === id)?.cost;

/** How many sim seconds an act takes. `id` is the scene's own id for it. */
export function secondsFor(id) {
  if (typeof id === "string" && Object.hasOwn(PREP_S, id)) return PREP_S[id];
  if (typeof id === "string" && id.startsWith("lung_")) {
    return (costOf("lungs") ?? UNPRICED_S) / LUNG_FIELDS_IN_A_CHEST;
  }
  if (typeof id === "string" && id.startsWith("heart_")) {
    return (costOf("heart") ?? UNPRICED_S) / HEART_SPOTS_IN_A_HEART;
  }
  // The stroke check (./strokeCheck.js) is the 2D screen in three steps; the arms are held 10 s.
  if (id === "fast_arms") return ARMS_HELD_S;
  if (typeof id === "string" && id.startsWith("fast_")) return (costOf("strokeScreen") ?? UNPRICED_S) / 3;
  // The sweep hands up the 2D act's own id with a prefix, so it is priced by that act directly.
  const bare = typeof id === "string" && id.startsWith("sweep_") ? id.slice(6) : id;
  return costOf(STANDS_FOR[bare] ?? bare) ?? UNPRICED_S;
}

/**
 * The player's hands while an assessment runs.
 *
 * `takes(id, run)` asks for the hands; the act's own `run` is called by `update()` once the seconds
 * are up, and its return value is handed to `then`. An act started while the hands are busy is
 * refused rather than queued, because two hands cannot palpate two abdomens, and the menu the
 * player sees is shut for the duration anyway.
 */
export function createExamTimer({ now = () => 0, seconds = secondsFor } = {}) {
  let doing = null, run = null, endsAt = 0, then = null, startedAt = 0;
  return {
    get active() { return doing != null; },
    get doing() { return doing; },
    /** Sim seconds left, for anything that wants to show the wait. */
    get left() { return doing == null ? 0 : Math.max(0, endsAt - now()); },
    /** The whole wait, so a caller can draw how far through it is. */
    get takesS() { return doing == null ? 0 : endsAt - startedAt; },
    /**
     * Ask for the hands. Returns what the caller should do:
     *   "later"   the act is held and will run when the hands come free. Do nothing.
     *   "refused" the hands are already on something else. The act does NOT happen.
     *   "now"     the act is priced at nothing. Run it.
     * Three words rather than a boolean because "held" and "refused" are opposite outcomes and a
     * caller that confuses them either runs an act twice or runs one it was refused.
     */
    takes(id, fn, onDone = null, slow = 1) {
      if (doing != null) return "refused";
      const s = seconds(id);
      if (!(s > 0)) return "now";
      const k = Math.max(0.25, Math.min(3, Number(slow) || 1));
      doing = id; run = fn; then = onDone; startedAt = now(); endsAt = now() + s * k;
      return "later";
    },
    /** Called every frame. Finishes the act when its time is up. */
    update() {
      if (doing == null || now() < endsAt) return null;
      const fn = run, after = then, id = doing;
      doing = null; run = null; then = null;
      const out = fn();
      if (after) after(id, out);
      return { id, out };
    },
    /** The player takes their hands off before the act is finished. Nothing is found. */
    cancel() {
      if (doing == null) return null;
      const id = doing;
      doing = null; run = null; then = null;
      return id;
    },
  };
}
