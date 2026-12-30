// verifyQualityGovernor.mjs: the rule that lowers the 3D picture quality when the frame rate
// stays low (src/sim3d/render/qualityGovernor.js). Pure node, no engine and no browser.
//   node src/scripts/verifyQualityGovernor.mjs
import { QUALITY_ORDER, DEFAULTS, isQuality, lowerQuality, createQualityGovernor } from "../sim3d/render/qualityGovernor.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const eq = (name, got, want) => check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const near = (name, got, want, tol) => check(name, Math.abs(got - want) <= tol, `got ${got}, want ${want} +- ${tol}`);

/** Draw `seconds` of frames at `fps`: returns the levels the governor stepped to, in order. */
function run(g, fps, seconds) {
  const dt = 1000 / fps, frames = Math.round((seconds * 1000) / dt), out = [];
  for (let i = 0; i < frames; i++) { const next = g.sample(dt); if (next) out.push(next); }
  return out;
}

// The order and the step-down table.
eq("quality order", QUALITY_ORDER.join(","), "low,medium,high");
eq("high steps down to medium", lowerQuality("high"), "medium");
eq("medium steps down to low", lowerQuality("medium"), "low");
eq("low does not step down", lowerQuality("low"), null);
eq("unknown level has no step down", lowerQuality("ultra"), null);
check("isQuality accepts the three levels", isQuality("low") && isQuality("medium") && isQuality("high"));
check("isQuality rejects other values", !isQuality("ultra") && !isQuality(undefined) && !isQuality(3));
check("defaults are calm: at least two slow windows, a cooldown, a 60 fps target",
  DEFAULTS.fpsLow > 0 && DEFAULTS.fpsLow < 60 && DEFAULTS.windowMs > 0 && DEFAULTS.windowsToDrop >= 2
  && DEFAULTS.cooldownMs > 0 && DEFAULTS.maxFrameMs >= 100);

// A healthy frame rate never changes the picture.
{
  const g = createQualityGovernor({ start: "medium" });
  eq("60 fps for 60 s never steps down", run(g, 60, 60).join(","), "");
  eq("60 fps keeps medium", g.current, "medium");
  eq("60 fps makes no drops", g.drops, 0);
  near("the measured frame rate is 60", g.fps, 60, 1);
}

// Sustained low frame rate drops one level after two whole slow windows (6 s).
{
  const g = createQualityGovernor({ start: "medium" });
  eq("first 3 s at 20 fps does not drop yet", run(g, 20, 3).join(","), "");
  eq("still medium after one slow window", g.current, "medium");
  eq("the second slow window drops to low", run(g, 20, 3).join(","), "low");
  eq("current is low", g.current, "low");
  eq("one drop made", g.drops, 1);
  eq("low stays low under more slow frames", run(g, 20, 30).join(","), "");
}

// One slow window followed by a healthy window resets the count.
{
  const g = createQualityGovernor({ start: "medium" });
  eq("slow window 1", run(g, 20, 3).join(","), "");
  eq("a healthy window clears the slow count", run(g, 50, 3).join(","), ""); // 20 ms frames: exact 3 s window
  eq("slow window 2 after the reset does not drop", run(g, 20, 3).join(","), "");
  eq("the next slow window drops", run(g, 20, 3).join(","), "low");
}

// High drops to medium, waits out the cooldown, then drops to low.
{
  const g = createQualityGovernor({ start: "high" });
  eq("6 s low at high drops to medium", run(g, 20, 6).join(","), "medium");
  eq("the next 6 s wait out the 8 s cooldown", run(g, 20, 6).join(","), "");
  eq("still medium after the cooldown wait", g.current, "medium");
  eq("after the cooldown it drops to low", run(g, 20, 3).join(","), "low");
  eq("two drops made", g.drops, 2);
  eq("nothing below low", run(g, 15, 60).join(","), "");
}

// A frame longer than maxFrameMs is a pause, a tab switch or a rebuild, not a slow frame.
{
  const g = createQualityGovernor({ start: "medium" });
  let allLongIgnored = true;
  for (let i = 0; i < 200; i++) if (g.sample(500) !== null) allLongIgnored = false; // 100 s of half-second gaps
  check("every long frame returns null", allLongIgnored);
  eq("long frames never drop the quality", g.current, "medium");
  eq("long frames make no drops", g.drops, 0);
  eq("long frames do not set a frame rate", g.fps, null);
}
{
  const g = createQualityGovernor({ start: "medium", windowMs: 250, windowsToDrop: 1, cooldownMs: 0 });
  eq("a frame of exactly maxFrameMs is counted", g.sample(DEFAULTS.maxFrameMs), "low");
  const g2 = createQualityGovernor({ start: "medium", windowMs: 250, windowsToDrop: 1, cooldownMs: 0 });
  eq("one millisecond over maxFrameMs is ignored", g2.sample(DEFAULTS.maxFrameMs + 1), null);
  eq("ignored frame leaves the level alone", g2.current, "medium");
  eq("ignored frame leaves the frame rate unset", g2.fps, null);
}

// Nonsense frame times are ignored.
{
  const g = createQualityGovernor({ start: "medium", windowMs: 100, windowsToDrop: 1, cooldownMs: 0 });
  const bad = [0, -16, NaN, Infinity, -Infinity, undefined, null];
  check("bad frame times return null", bad.every((dt) => g.sample(dt) === null));
  eq("bad frame times leave the level alone", g.current, "medium");
}

// At exactly fpsLow the window is not slow; under it, it is.
{
  const g = createQualityGovernor({ start: "high", fpsLow: 20, windowMs: 1000, windowsToDrop: 1, cooldownMs: 0 });
  for (let i = 0; i < 20; i++) g.sample(50); // 20 frames in 1000 ms = exactly 20 fps
  eq("exactly fpsLow is not low", g.current, "high");
  for (let i = 0; i < 20; i++) g.sample(60); // 20 frames in 1200 ms = 16.7 fps
  eq("under fpsLow drops one level", g.current, "medium");
}

// The player's choice starts the governor over and is the ceiling.
{
  const g = createQualityGovernor({ start: "high" });
  run(g, 20, 6);
  eq("dropped to medium", g.current, "medium");
  eq("request high resets to high", g.request("high"), "high");
  eq("request sets both current and requested", `${g.current}/${g.requested}`, "high/high");
  eq("one slow window after a reset does not drop", run(g, 20, 3).join(","), "");
  eq("a second slow window after a reset drops", run(g, 20, 3).join(","), "medium");
  eq("request with an unknown level is ignored", g.request("ultra"), "medium");
  eq("a low request stays low", g.request("low"), "low");
  eq("low under slow frames stays low", run(g, 15, 30).join(","), "");
}
eq("an unknown starting level falls back to medium", createQualityGovernor({ start: "ultra" }).current, "medium");
eq("no options starts at medium", createQualityGovernor().current, "medium");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
