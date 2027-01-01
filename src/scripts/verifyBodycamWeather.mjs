// verifyBodycamWeather.mjs: rain drops and fog on the body camera lens, the fog clearing,
// and windshield wipers that sweep only while driving in rain. Pure state and source
// wiring checks; no browser and no physiology.
import { readFileSync } from "node:fs";
import { createLensWeather, createWipers, DROP_COUNT, WIPER_REST, COLD_FOG } from "../sim3d/render/lensWeather.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const run = (lw, seconds, opts = {}) => { const dt = 1 / 30; for (let t = 0; t < seconds; t += dt) lw.update(dt, opts); };

// Rain on the lens while on foot: wetness builds, drops sit and then run.
{
  const lw = createLensWeather();
  check("clear weather leaves the lens dry and clear", lw.wet === 0 && lw.fog === 0);
  lw.setWeather("rain");
  run(lw, 3, { mode: "foot" });
  check("rain wets the lens on foot", lw.wet > 0.8, lw.wet.toFixed(2));
  check("drops are generated on the lens", lw.drops.length === DROP_COUNT);
  const before = lw.drops.map((d) => ({ y: d.y, hold: d.hold }));
  run(lw, 0.35, { mode: "foot" });
  const during = lw.drops.map((d) => ({ y: d.y, hold: d.hold }));
  const sitting = during.filter((d, i) => d.hold > 0 && Math.abs(d.y - before[i].y) < 1e-9);
  const running = during.filter((d, i) => before[i].hold <= 0 && d.y < before[i].y - 1e-6);
  check("some drops sit still on the lens", sitting.length > 0, String(sitting.length));
  check("drops run down the lens", running.length > 0, String(running.length));
  const yMin = Math.min(...lw.drops.map((d) => d.y));
  check("drops reset and keep running after reaching the bottom", (() => { run(lw, 14, { mode: "foot" }); return lw.drops.some((d) => d.y > 0.9) && Math.min(...lw.drops.map((d) => d.y)) >= -0.06; })(), yMin.toFixed(2));
  // Out of the rain, the lens dries.
  lw.setWeather("clear");
  run(lw, 8, { mode: "foot" });
  check("the lens dries when the rain stops", lw.wet < 0.08, lw.wet.toFixed(2));
}

// Fog from cold, and clearing.
{
  const lw = createLensWeather();
  lw.setWeather("cold");
  run(lw, 5, { mode: "foot" });
  check("the lens fogs in cold", lw.fog > 0.3 && COLD_FOG.cold > 0.5, lw.fog.toFixed(2));
  check("fog stays light enough to see through", lw.fog <= 0.72, lw.fog.toFixed(2));
  lw.setWeather("clear");
  run(lw, 10, { mode: "foot" });
  check("the fog clears in clear air", lw.fog < 0.04, lw.fog.toFixed(3));
}

// Fog from a nearby patient's breath, and clearing.
{
  const lw = createLensWeather();
  lw.setWeather("clear");
  for (let t = 0; t < 3; t += 1 / 30) { lw.setBreath(1); lw.update(1 / 30, { mode: "foot" }); }
  check("a patient's breath fogs the lens", lw.fog > 0.45, lw.fog.toFixed(2));
  run(lw, 10, { mode: "foot" });
  check("the breath fog clears", lw.fog < 0.04, lw.fog.toFixed(3));
}

// Wipers: only while driving in rain, then back to rest.
{
  const w = createWipers();
  const start = w.angle;
  w.update(0.5, { rain: false, driving: true, speed: 12 });
  check("wipers rest in dry weather", Math.abs(w.angle - WIPER_REST) < 0.01 && Math.abs(start - WIPER_REST) < 1e-9);
  w.update(0.5, { rain: true, driving: false, speed: 0 });
  check("wipers rest when the truck is parked in rain", Math.abs(w.angle - WIPER_REST) < 0.01);
  const angles = [];
  for (let i = 0; i < 120; i++) { w.update(1 / 30, { rain: true, driving: true, speed: 10 }); angles.push(w.angle); }
  check("wipers sweep the windshield while driving in rain", w.active && Math.max(...angles) - Math.min(...angles) > 1.5 && Math.max(...angles) > 0.5, `${Math.min(...angles).toFixed(2)}..${Math.max(...angles).toFixed(2)}`);
  run(w, 1.5, { rain: false, driving: true, speed: 10 });
  check("wipers stop and return when the rain stops", !w.active && Math.abs(w.angle - WIPER_REST) < 0.05, w.angle.toFixed(2));
}

// Wiring: body camera shader, immersion weather, and vehicle wipers.
{
  const cam = readFileSync(new URL("../sim3d/render/bodycam.js", import.meta.url), "utf8");
  const imm = readFileSync(new URL("../sim3d/game/immersion.js", import.meta.url), "utf8");
  const veh = readFileSync(new URL("../sim3d/vehicle/vehicleModel.js", import.meta.url), "utf8");
  const anim = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
  check("body camera shader takes fog, wet and clock uniforms", cam.includes("uniform float fog") && cam.includes("uniform float wet") && cam.includes("uniform float clock"));
  check("body camera draws drops and fog and updates the lens state", cam.includes("drops") && cam.includes("fogAmt") && cam.includes("sharedLensWeather.update"));
  check("the weather drives the lens state each frame", imm.includes("sharedLensWeather.setWeather"));
  check("the patient's nearby breath drives lens fog", anim.includes("sharedLensWeather.setBreath"));
  check("the vehicle model builds and sweeps wipers in rain", veh.includes("function makeWipers") && veh.includes("createWipers") && veh.includes("sharedLensWeather.isRaining()"));
  check("the wiper rests at the lower edge of the windshield mesh", veh.includes("1.53, 2.04") && veh.includes("windshield"));
  check("no physiology import in the camera weather code", !cam.includes("physio/") && !veh.includes("physio/"));
}

console.log(`verifyBodycamWeather: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
