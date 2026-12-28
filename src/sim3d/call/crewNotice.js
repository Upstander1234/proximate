// crewNotice.js: what the partner says when the patient has been left on their side or on the floor.
// It only reads what somebody standing there can see (which way up they are, whether the chest moves,
// whether the airway gurgles, where the cot is) and only speaks. Nothing here moves anyone or touches
// the engine. Pure, so node can run it (src/scripts/verifyCrewNotice.mjs).
import { sideOf } from "../../call/position.js";

/** Seconds somebody stays where the crew rolled them before it gets a remark. [G] */
export const SIDE_S = 90;
/** Seconds on the floor with no cot beside them before it gets a remark. [G] */
export const FLOOR_S = 180;
/** Seconds on the floor with the cot standing beside them. [G] */
export const COT_S = 30;

/**
 * Returns a function of what can be seen right now; it returns the partner's line, or null.
 * `canSpeak` false (partner away, or still talking) holds the line back without using it up.
 */
export function createCrewNotice({ name, pr = { obj: "him", poss: "his" } }) {
  const line = (text) => ({ say: `${name.toUpperCase()}: "${text}"` });
  // How they were found is how they were lying, not something the crew left them in.
  let found, turned = false;
  let sideAt = null, sideSaid = false, stillSaid = false;
  let floorAt = null, floorSaid = false, cotAt = null, cotSaid = false;

  return function notice({ t, position = "supine", rolling = false, breathing = null, gurgle = false,
    onFloor = false, onCot = false, cotHere = false, bagging = false, refusing = false, canSpeak = true }) {
    found ??= position;
    if (position !== found) turned = true;
    const side = sideOf(position);
    const notBreathing = breathing === "none";
    if (!side) { sideAt = null; sideSaid = false; stillSaid = false; }
    if (!notBreathing) stillSaid = false;

    // Left on a side they were rolled onto. While fluid is still draining that is where they belong.
    if (side && turned && !rolling && !gurgle && !onCot && !notBreathing) sideAt ??= t;
    else sideAt = null;

    const down = onFloor && !onCot && !notBreathing && !bagging && !refusing;
    floorAt = down && !cotHere ? floorAt ?? t : null;
    cotAt = down && cotHere ? cotAt ?? t : null;

    if (!canSpeak) return null;
    if (side && notBreathing && !rolling && !stillSaid) {
      stillSaid = true;
      return line(`No chest rise, and still on ${pr.poss} ${side} side. Get ${pr.obj} flat.`);
    }
    if (sideAt != null && !sideSaid && t - sideAt >= SIDE_S) {
      sideSaid = true;
      return line(`We've still got ${pr.obj} on ${pr.poss} ${side} side.`);
    }
    if (cotAt != null && !cotSaid && t - cotAt >= COT_S) {
      cotSaid = true;
      return line(`Cot's right here. Let's get ${pr.obj} up off the floor.`);
    }
    if (floorAt != null && !floorSaid && t - floorAt >= FLOOR_S) {
      floorSaid = true;
      return line(`We've still got ${pr.obj} on the floor. We'll want the cot.`);
    }
    return null;
  };
}
