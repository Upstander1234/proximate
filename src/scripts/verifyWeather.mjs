// verifyWeather.mjs: the weather setting (sim3d/render/weather*.js) and the call speed
// (sim3d/ui/settings.js, call/patientRuntime.js).
import { Color3, NullEngine, Scene, StandardMaterial, DirectionalLight, Vector3 } from "@babylonjs/core";
import { WEATHER, fallAround, weatherOf } from "../sim3d/render/weatherTable.js";
import { createWeather } from "../sim3d/render/weather.js";
import { SPEC } from "../sim3d/ui/settings.js";
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) pass++; else { fail++; console.log("FAIL", name, info); } };

check("every choice has its weather and every weather a choice",
  SPEC.weather.choices.filter((c) => c !== "random").join() === Object.keys(WEATHER).join() && SPEC.weather.choices.includes("random"));
check("an unknown kind is a clear day", weatherOf("hail") === WEATHER.clear);
check("only a wet or icy road grips less", WEATHER.clear.grip === 1 && WEATHER.heat.grip === 1
  && WEATHER.snow.grip < WEATHER.rain.grip && WEATHER.rain.grip < 1);
check("nothing falls indoors", fallAround("room") === null && fallAround("hall") === null);
check("from the cab it falls outside the truck", fallAround("cab").from > 3.5 && fallAround("open").from < 2);

const scene = new Scene(new NullEngine());
const sun = new DirectionalLight("sun", new Vector3(0, -1, 0), scene);
sun.intensity = 2; scene.environmentIntensity = 0.8; scene.fogDensity = 0.0012; scene.fogColor = new Color3(0.6, 0.7, 0.8);
const sky = new StandardMaterial("sky", scene);
const weather = createWeather(scene, { sun, sky });
weather.set("fog");
check("fog dims the sun and thickens the air", sun.intensity < 1 && scene.fogDensity === WEATHER.fog.fog);
weather.set("snow");
check("one weather does not build on the last", Math.abs(sun.intensity - 2 * WEATHER.snow.sun) < 1e-9);
weather.update(new Vector3(0, 1.6, 0), "open");
weather.set("clear");
check("a clear day is put back as it was", sun.intensity === 2 && scene.environmentIntensity === 0.8
  && scene.fogDensity === 0.0012 && Math.abs(scene.fogColor.b - 0.8) < 1e-9);
weather.dispose();

// Call speed: the patient's clock runs faster; the bag stays in hand for the player's 12 s.
const run = (speed, seconds, then) => {
  const rt = createPatientRuntime("od");
  rt.setSpeed(speed);
  rt.arrive();
  then?.(rt);
  for (let i = 0; i < seconds * 10; i++) rt.update(0.1);
  return rt;
};
const slow = run(1, 20), fast = run(2, 20), half = run(0.5, 20);
check("at 2x the patient lives twice as long", Math.abs(fast.state.t - 2 * slow.state.t) < 0.3, `${slow.state.t} ${fast.state.t}`);
check("at half speed, half as long", Math.abs(half.state.t - slow.state.t / 2) < 0.3, `${half.state.t}`);
const bagged = run(4, 8, (rt) => rt.bvm(1, 1));
check("at 4x a squeeze still counts 8 s of the player's later", bagged.state.t - bagged.patient._bvmQualityAt < 1,
  `${bagged.state.t} ${bagged.patient._bvmQualityAt}`);
const dropped = run(4, 20, (rt) => rt.bvm(1, 1));
check("and lapses after their 12", dropped.state.t - dropped.patient._bvmQualityAt > 12);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
