// aspirin.js: the pain-reliever bottles in the drug box, as rules only (no rendering, no DOM), so a
// plain Node check can drive them (src/scripts/verifyAspirin.mjs).
//
// Nothing here has an order. A bottle can be picked up, opened, closed, tipped and set down at any
// time, tablets go wherever the hand takes them, and each thing comes to what that state makes it:
//   cap on           the bottle pours nothing.
//   tipped           past level the tablets come out about one at a time; further, faster; jerked,
//                    a rush of them. Over the palm they are caught, anywhere else they are spilled.
//   the mouth        someone awake swallows what is in it, chewed if they were told to (before or
//                    after). Someone not awake does not swallow and none of it goes in.
// The dose is the usual prehospital one, 162 to 324 mg of chewed, non-coated aspirin, for an adult
// with no aspirin allergy and no active gastrointestinal bleeding (National Model EMS Clinical
// Guidelines; Los Angeles County Ref. 1317.7). Nothing here is printed on screen.

export const BOTTLES = Object.freeze([
  { id: "apap325", drug: "acetaminophen", mg: 325, coated: false, title: "ACETAMINOPHEN", strength: "325 mg", form: "TABLETS", note: "Pain reliever / fever reducer", count: "100 tablets", exp: "EXP 03/2028", band: "#b3261e", tablet: "#f2f1ec", tabletM: 0.011 },
  { id: "asa81", drug: "aspirin", mg: 81, coated: false, title: "ASPIRIN", strength: "81 mg", form: "CHEWABLE TABLETS", note: "Low dose, orange flavor", count: "36 tablets", exp: "EXP 08/2028", band: "#d9731f", tablet: "#eb9a55", tabletM: 0.009 },
  { id: "ibu200", drug: "ibuprofen", mg: 200, coated: true, title: "IBUPROFEN", strength: "200 mg", form: "COATED TABLETS", note: "Pain reliever (NSAID)", count: "50 tablets", exp: "EXP 11/2027", band: "#1f5f3f", tablet: "#8c4b33", tabletM: 0.01 },
  { id: "asa325ec", drug: "aspirin", mg: 325, coated: true, title: "ASPIRIN", strength: "325 mg", form: "ENTERIC COATED", note: "Safety coated, swallow whole", count: "125 tablets", exp: "EXP 05/2028", band: "#1c4f8a", tablet: "#e6c34e", tabletM: 0.011 },
]);
export const bottleById = (id) => BOTTLES.find((b) => b.id === id);

export const CAP_PX = 320;        // mouse travel that twists a cap off [G]
export const DEG_PER_PX = 0.4;    // how far the bottle tips for the mouse [G]
export const MAX_DEG = 135;
export const POUR_DEG = 80;       // tablets start over the lip a little before level [G]
export const PER_S_PER_DEG = 1 / 22; // tablets a second for each degree past that [G]
export const YANK_PX_S = 1600;    // faster than this while tipped and a rush of them comes out [G]
export const RUSH_TABLETS = 3;
export const SWALLOW_S = 5;       // tablets left in a mouth with nothing said go down whole [G]
export const CHEW_S = 1.5;        // told to chew, this long before they are down [G]
export const OVER_PALM_M = 0.045; // a spout this near the palm, side to side, pours into it [G]
/** The smallest loading dose that counts, mg. */
export const ASPIRIN_MIN_MG = 162;

/** One bottle in the hand: cap, tilt and what has started toward the lip. */
export function createBottle(id) {
  const s = { id, capped: true, twist: 0, tilt: 0, due: 0, jerked: false };
  return {
    state: s,
    get def() { return bottleById(id); },
    /** Put back on and screwed down. */
    recap() { s.capped = true; s.twist = 0; s.due = 0; },
    /** The hand on the cap, dragged sideways by dx pixels. True the moment it comes off. */
    twist(dx) {
      if (!s.capped) return false;
      s.twist = Math.min(1, s.twist + Math.abs(dx) / CAP_PX);
      if (s.twist < 1) return false;
      s.capped = false;
      return true;
    },
    /** Tip it by dy pixels (down tips further) over dt seconds. Returns tablets that rushed out. */
    tip(dy, dt) {
      s.tilt = Math.max(0, Math.min(MAX_DEG, s.tilt + dy * DEG_PER_PX));
      const fast = dy / Math.max(dt, 1 / 120) > YANK_PX_S;
      if (s.capped || !fast || s.tilt < POUR_DEG - 25) { if (dy <= 0) s.jerked = false; return 0; }
      if (s.jerked) return 0;
      s.jerked = true;
      return RUSH_TABLETS;
    },
    /** Time passing. `held` false lets the bottle come back upright. Returns tablets that came out. */
    tick(dt, held) {
      if (!held) { s.tilt = Math.max(0, s.tilt - 220 * dt); s.due = 0; s.jerked = false; return 0; }
      if (s.capped || s.tilt <= POUR_DEG) { s.due = 0; return 0; }
      s.due += (s.tilt - POUR_DEG) * PER_S_PER_DEG * dt;
      const out = Math.floor(s.due);
      s.due -= out;
      return out;
    },
  };
}

/** What a handful comes to: mg of each drug, the tablet count and whether any aspirin was coated. */
export function tally(ids = []) {
  const t = { count: ids.length, mg: {}, coated: false, bottles: [] };
  for (const id of ids) {
    const b = bottleById(id);
    if (!b) continue;
    t.mg[b.drug] = (t.mg[b.drug] ?? 0) + b.mg;
    if (b.drug === "aspirin" && b.coated) t.coated = true;
    if (!t.bottles.includes(id)) t.bottles.push(id);
  }
  return t;
}

/**
 * What has been swallowed, against the engine's own drugs. Aspirin counts once the loading dose has
 * gone down, in one mouthful or several; less than that is on the record but not given to the engine,
 * which has one aspirin dose. Acetaminophen and ibuprofen are the engine's "over the counter
 * analgesic". `swallow(t)` takes a tally and returns the engine ids to give now.
 */
export function createLedger() {
  let aspirin = 0;
  return {
    swallow(t) {
      const out = [];
      aspirin += t.mg.aspirin ?? 0;
      if (aspirin >= ASPIRIN_MIN_MG) { out.push("aspirin"); aspirin = 0; }
      if (t.mg.acetaminophen || t.mg.ibuprofen) out.push("otcAnalgesic");
      return out;
    },
  };
}
