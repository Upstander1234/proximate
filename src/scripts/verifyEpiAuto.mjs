// verifyEpiAuto.mjs: the epinephrine auto-injector as a thing with a state (sim3d/interact/epi.js):
// the cap, which end, the jab, the thumb and the hold, in whatever order they are done.
import { DOSE_MG, HOLD_S, createInjector, delivered } from "../sim3d/interact/epi.js";
import { DRUGS } from "../data/drugs.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };

const i = createInjector();
check("cap on, a jab does nothing", i.push() === "safety" && !i.state.spent);
check("cap on, nor does a thumb", i.thumb() === "safety");
i.flip(); i.uncap();
check("blue end down does nothing", i.push() === "blunt" && !i.state.spent);
i.flip(); i.recap();
check("the cap goes back on", i.push() === "safety");
i.uncap();
check("orange end jabbed in fires", i.push() === "fired" && i.state.inside);
i.flip();
check("not turned over with the needle in", i.state.down === "orange");
i.tick(1);
const early = i.withdraw();
check("pulled out early, part of the dose", early.mg > 0 && early.mg < DOSE_MG);
check("out once", i.withdraw() === null);
check("spent, it does nothing", i.push() === "spent" && i.thumb() === "spent");

const held = createInjector();
held.uncap(); held.push(); for (let t = 0; t < HOLD_S + 0.5; t += 0.1) held.tick(0.1);
check("held the whole time, the whole dose", held.withdraw().mg === DOSE_MG);

const t = createInjector();
t.uncap();
check("a thumb on the orange end takes it", t.thumb() === "thumb" && !t.state.inside && t.withdraw() === null);
check("and the leg gets nothing after", t.push() === "spent");
check("more time, more drug, never more than all", delivered(0) < delivered(1) && delivered(99) === 1);
check("the engine knows the drug", !!DRUGS.epiAuto && DRUGS.epiAuto.dose === DOSE_MG);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
