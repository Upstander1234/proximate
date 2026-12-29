// The rules of the naloxone carton: it delivers when the nozzle is in a nostril, not otherwise, and
// no action is refused for coming out of order, only for what the object itself would not allow.
import { createCarton, NALOXONE, IN_M, OUT_M, PEEL_M, FLAP_M } from "../sim3d/interact/naloxone.js";

let passed = 0, failed = 0;
const check = (name, ok, detail = "") => { if (ok) passed++; else { failed++; console.log("FAIL", name, detail); } };
const FAR = { right: 0.1, left: 0.1 }, IN = { right: IN_M / 2, left: 0.02 };
/** Sprayer i out of an open carton, peeled and lifted. */
const free = (c, i = 0) => { c.swing(FLAP_M); c.take(i); c.peel(i, PEEL_M); c.lift(i); return c; };

let c = createCarton();
check("two sprays in a new carton", c.state.units.length === NALOXONE.sprays && c.state.units.every((u) => u.where === "box"));
check("a shut flap keeps the cards in", !c.take(0));
check("nothing to press in the box", c.press(0) === null);
c.swing(FLAP_M); check("pulled up, the flap opens", c.open);
c.swing(-FLAP_M); check("and shuts again", !c.open);

c.swing(FLAP_M); c.take(0);
check("a sealed card holds its sprayer in", !c.lift(0) && c.press(0) === null);
c.peel(0, PEEL_M / 2);
check("half peeled still holds it", !c.lift(0));
c.peel(0, -PEEL_M);
check("foil does not reseal", c.state.units[0].peel === 0.5);
check("a card goes back as it is", c.putBack(0) && c.take(0) && c.state.units[0].peel === 0.5);
c.peel(0, PEEL_M);
check("peeled, it lifts out", c.lift(0));

let f = c.press(0);
check("pressed away from the nose it is wasted", f && !f.inside && f.mg === 0);
check("one press empties it", c.press(0) === null);
check("the other card can still be taken", c.take(1));

c = free(createCarton());
c.aim(0, IN); f = c.press(0);
check("in a nostril it gives 4 mg", f.inside && f.target === "right" && f.mg === 4);
check("near is not in", free(createCarton()).aim(0, { right: IN_M * 1.5, left: 0.1 }) === null);
check("either nostril takes it", free(createCarton()).aim(0, { right: 0.1, left: 0 }) === "left");
c = free(createCarton()); c.aim(0, IN);
check("a small movement leaves it in", c.aim(0, { right: (IN_M + OUT_M) / 2, left: 0.1 }) === "right");
check("drawn well away it comes out", c.aim(0, FAR) === null);
check("a loaded sprayer is not thrown away", !c.discard(0));
c.press(0);
check("a fired one can be", c.discard(0) && c.state.units[0].where === "gone" && !c.used);
free(c, 1); c.press(1); c.discard(1);
check("both gone is a used carton", c.used && c.boxEmpty);

console.log(`verifyNaloxone: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
