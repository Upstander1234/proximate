// verifyShorePower.mjs: the shore power cord at the station (shift/shorePower.js).
// The truck cannot roll while it is plugged in; unplugging first is clean; forgetting yanks the
// cord after a short delay and marks the shift record. Plus the 3D cord and call wiring.
// node src/scripts/verifyShorePower.mjs
import { readFileSync } from "node:fs";
import { createShorePower, cordPoints, SHORE_POWER_PULL_DELAY_S, CORD_SAG_M } from "../sim3d/shift/shorePower.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

// ---- the cord geometry for the 3D view -----------------------------------------------------------
{
  const from = { x: 0, y: 1.2, z: 0 }, to = { x: 8, y: 1.2, z: 0 };
  const pts = cordPoints(from, to, { n: 12 });
  check("the cord curve has n+1 points from the wall to the truck", pts.length === 13
    && near(pts[0].x, from.x) && near(pts[0].z, from.z) && near(pts[12].x, to.x) && near(pts[12].z, to.z));
  check("the cord hangs down in the middle and meets both ends at their own height",
    near(pts[0].y, from.y) && near(pts[12].y, to.y) && near(pts[6].y, from.y - CORD_SAG_M) && pts[6].y < pts[0].y);
  check("no cord points without both ends", cordPoints(null, to).length === 0 && cordPoints(from, null).length === 0);
}

// ---- clean unplug --------------------------------------------------------------------------------
{
  const notes = [], records = [];
  let t = 10;
  const sp = createShorePower({ now: () => t, note: (x) => notes.push(x), record: (k, x) => records.push({ t, kind: k, ...x }) });
  check("the cord starts plugged in and the truck cannot roll", sp.plugged === true && sp.canRoll() === false);
  const r = sp.unplug();
  check("unplugging is accepted and the truck can roll", r.ok && r.clean && !sp.plugged && sp.canRoll() === true);
  check("the clean unplug is noted and recorded with no mark", notes.some((n) => /unplug/i.test(n)) && records.length === 1
    && records[0].kind === "shorePower" && records[0].action === "unplug" && !records[0].mark && sp.state.marks.length === 0);
  check("unplugging twice is refused", sp.unplug().ok === false);
  check("driving off after unplugging is not blocked", sp.attemptMove().blocked === false && sp.tick(1) === null && sp.yanked === false);
}

// ---- forgetting ----------------------------------------------------------------------------------
{
  const notes = [], records = [];
  let t = 20;
  const sp = createShorePower({ now: () => t, note: (x) => notes.push(x), record: (k, x) => records.push({ t, kind: k, ...x }) });
  const first = sp.attemptMove();
  check("pulling away while plugged is blocked and the truck still cannot roll",
    first.blocked && first.holding && sp.plugged && sp.canRoll() === false && near(first.delayLeft, SHORE_POWER_PULL_DELAY_S));
  check("the block explains the cord once and does not repeat every frame", notes.filter((n) => /shore power cord/i.test(n)).length === 1);
  const second = sp.attemptMove();
  check("a second attempt while held does not restart the delay", second.holding && near(second.delayLeft, SHORE_POWER_PULL_DELAY_S));
  let yankedAt = 0, dt = 0.25, steps = 0;
  while (sp.plugged && steps < 1000) {
    t += dt; steps++;
    const r = sp.tick(dt);
    if (r?.yanked) { yankedAt = t; break; }
  }
  check("the cord yanks out after the short delay, not before", yankedAt === 20 + Math.ceil(SHORE_POWER_PULL_DELAY_S / dt) * dt && steps === Math.ceil(SHORE_POWER_PULL_DELAY_S / dt));
  check("after the yank the truck can roll", !sp.plugged && sp.canRoll() && sp.yanked && sp.state.yanked);
  const mark = records.find((r) => r.action === "yanked");
  check("forgetting puts a mark on the shift record", !!mark && !!mark.mark && /shore power cord/i.test(mark.mark) && sp.state.marks.length === 1);
  check("the yank is noted and the mark has no em dash", notes.some((n) => /yanks out/.test(n)) && !mark.mark.includes("\u2014"));
  check("a further tick does nothing", sp.tick(1) === null && sp.state.marks.length === 1);
}

// ---- wiring --------------------------------------------------------------------------------------
{
  const callSrc = read("../sim3d/game/call3d.js");
  check("the call creates the shore power rule and the 3D cord",
    callSrc.includes("createShorePower") && callSrc.includes("shoreCordUpdate") && callSrc.includes("shore_power_cord")
    && callSrc.includes("cordPoints(from, to)") && callSrc.includes("MeshBuilder.CreateTube"));
  check("the ringing offers unplugging the cord at the station",
    callSrc.includes("Unplug the shore power cord") && callSrc.includes("shore.unplug()"));
  check("the driving loop holds the truck while plugged and ticks the cord",
    callSrc.includes("shore && shore.plugged") && callSrc.includes("shore.attemptMove()") && callSrc.includes("shore.tick(dtS)"));
  const reviewSrc = read("../sim3d/call/review.js");
  check("the call review prints the shore power mark", /case "shorePower":/.test(reviewSrc));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
