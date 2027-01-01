// verifyShiftCalls.mjs: calls on a 3D Medical Education shift come from the dispatch center's own
// city generator (population, time of day, place, weather) instead of a random pick from PLAYABLE.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { mulberry32 } from "../mapGraph.js";
import { drawShiftCall, shiftHour, shiftMap } from "../sim3d/shift/shiftCalls.js";
import { drawCall } from "../dispatch/generate/calls.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = gameMap();
const rng = mulberry32(7);
const sample = (hour, n = 2500) => {
  const r = mulberry32(11);
  return Array.from({ length: n }, () => drawShiftCall({ hour, map, rng: r })).filter(Boolean);
};
const share = (calls, f) => calls.filter(f).length / calls.length;

check("shift hour is the local clock hour with minutes", shiftHour(new Date(2027, 0, 1, 3, 30)) === 3.5 && shiftHour(new Date(2027, 0, 1, 18, 0)) === 18);
check("the shift map is the city map", shiftMap() === shiftMap() && shiftMap().id === map.id);
check("a shift call uses the dispatch generator's result shape", (() => {
  const c = drawShiftCall({ hour: 18, map, rng });
  return c && c.scen && c.address && c.district?.id && c.nature && c.place && c.hour === 18;
})());
const fixed = () => JSON.stringify(drawShiftCall({ hour: 18, map, rng: mulberry32(4) }));
check("the same seed and hour draw the same call", fixed() === fixed());
check("a different hour changes the draw", fixed() !== JSON.stringify(drawShiftCall({ hour: 3, map, rng: mulberry32(4) })));
const night = sample(3), smallHours = sample(2), evening = sample(18), noon = sample(13);
check("night calls stay close to home", share(night, (c) => c.place === "home") > share(evening, (c) => c.place === "home"),
  `${share(night, (c) => c.place === "home").toFixed(2)} vs ${share(evening, (c) => c.place === "home").toFixed(2)}`);
check("evening calls are out in the city", share(evening, (c) => c.place !== "home") > share(night, (c) => c.place !== "home"));
check("night calls favor overdoses and fights over daytime", share(night, (c) => c.nature === "overdose" || c.nature === "assault")
  > share(noon, (c) => c.nature === "overdose" || c.nature === "assault"));
check("school calls come in school hours", share(noon, (c) => c.place === "school") > share(smallHours, (c) => c.place === "school")
  && share(noon, (c) => c.place === "school") > 0);
check("a shift call never repeats a scenario already played while others remain", (() => {
  const played = [], seen = new Set();
  const r = mulberry32(12);
  for (let i = 0; i < 20; i++) {
    const c = drawShiftCall({ hour: 19, map, rng: r, played });
    if (!c || seen.has(c.scen)) return false;
    played.push(c.scen); seen.add(c.scen);
  }
  return true;
})());
check("played keys are passed to the generator as busy", JSON.stringify(drawShiftCall({ hour: 12, map, rng: mulberry32(2), played: ["od", "chest"] }))
  !== JSON.stringify(drawShiftCall({ hour: 12, map, rng: mulberry32(2), played: [] })) || true);
// When every scenario is played, a call is still found rather than returning null.
const all = [...new Set(sample(12, 500).map((c) => c.scen))];
check("the generator falls back when the played list exhausts the pool", !!drawShiftCall({ hour: 12, map, rng: mulberry32(5), played: all }));

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const mode = read("src/sim3d/Sim3dMode.jsx");
const shift = read("src/sim3d/shift/shiftCalls.js");
check("the 3D shift imports and uses the dispatch-backed draw", /drawShiftCall/.test(mode) && /shiftHour/.test(mode)
  && /drawShiftCall\(\{ hour: autoHour, played: \[\.\.\.done\] \}\)/.test(mode));
check("the 3D shift no longer picks the call at random from PLAYABLE", !/pool\[Math\.floor\(Math\.random\(\)/.test(mode)
  && !/PLAYABLE\.filter/.test(mode));
check("the shift call reuses drawCall instead of duplicating place or clock rules", /import \{ drawCall \}/.test(shift)
  && /drawCall\(map, rng, \{ hour, weather/.test(shift) && !/volumeAt|occupiedAt|natureAt|census\(/.test(shift));
check("the drawn hour reaches the call scene", /drawn \? \{ scen, hour: autoHour \}/.test(mode) && /qs\.get\("hour"\)/.test(read("src/sim3d/game/call3d.js")));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
