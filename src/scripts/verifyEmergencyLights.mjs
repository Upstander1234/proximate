// verifyEmergencyLights.mjs: roof red/blue flashers and headlights that light the scene.
//   node src/scripts/verifyEmergencyLights.mjs
import { readFileSync } from "node:fs";
import { emergencyLightLevels, flashPattern, emergencyNightFactor, EMERGENCY_LIGHT_MAX, PRECIP_KINDS } from "../sim3d/vehicle/emergencyLights.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const off = emergencyLightLevels({ t: 0.4, lightsOn: false, darkness: 1, conditions: { kind: "clear", wet: 0 } });
check("lights off give no red or blue light even at night", off.red === 0 && off.blue === 0 && off.emergencyIntensity.red === 0 && off.emergencyIntensity.blue === 0);
const day = emergencyLightLevels({ t: 0, lightsOn: true, darkness: 0, conditions: { kind: "clear", wet: 0 } });
check("the roof lights add nothing in daylight", day.red === 0 && day.blue === 0 && day.night === 0 && !day.headlightsOn);
check("clear daytime headlights are off with no beam and no glare", day.beam === 0 && day.glare === 0 && day.spotIntensity === 0);

const p0 = flashPattern(0), pBlue = flashPattern(0.16), pBoth = flashPattern(0.32), pRest = flashPattern(0.5);
check("the flash pattern runs red, blue, both, then dark", p0.red === 1 && p0.blue === 0 && pBlue.blue === 1 && pBlue.red === 0 && pBoth.red === 1 && pBoth.blue === 1 && pRest.red === 0 && pRest.blue === 0);
check("night factor rises from zero in daylight to full dark", emergencyNightFactor(0) === 0 && emergencyNightFactor(1) === 1 && emergencyNightFactor(0.5) > 0 && emergencyNightFactor(0.5) < 1);

const nightRed = emergencyLightLevels({ t: 0, lightsOn: true, darkness: 1, conditions: { kind: "clear", wet: 0 } });
check("red roof light reaches full strength at night", Math.abs(nightRed.red - 1) < 1e-9 && Math.abs(nightRed.emergencyIntensity.red - EMERGENCY_LIGHT_MAX) < 1e-9);
const nightBlue = emergencyLightLevels({ t: 0.16, lightsOn: true, darkness: 1, conditions: { kind: "clear", wet: 0 } });
check("blue roof light reaches full strength on its phase", nightBlue.blue === 1 && nightBlue.red === 0);
const nightBoth = emergencyLightLevels({ t: 0.32, lightsOn: true, darkness: 1, conditions: { kind: "clear", wet: 0 } });
check("both roof lights flash together on the quad phase", nightBoth.red === 1 && nightBoth.blue === 1);
check("headlights are on at night and throw a spotlight", nightRed.headlightsOn && nightRed.spotIntensity > 0 && nightRed.beam > 0);

const rainDay = emergencyLightLevels({ t: 0, lightsOn: false, darkness: 0.2, conditions: { kind: "rain", wet: 1 } });
const rainNight = emergencyLightLevels({ t: 0, lightsOn: false, darkness: 1, conditions: { kind: "rain", wet: 1 } });
check("headlights switch on in rain in daylight", rainDay.headlightsOn && rainDay.beam > 0.5 && rainDay.glare > 0);
check("rain beams are stronger than a dry night's beams", rainDay.beam > nightRed.beam && rainNight.beam >= rainDay.beam);
check("wet ground throws glare under the headlights", rainDay.glare > 0 && rainDay.glareAlpha > 0 && nightRed.glare === 0);
const wetClear = emergencyLightLevels({ t: 0, lightsOn: false, darkness: 0.7, conditions: { kind: "clear", wet: 0.8 } });
check("a road that is still wet after rain keeps a glare", wetClear.glare > 0 && wetClear.glare < rainNight.glare);
check("rain, snow and flood count as precipitation", ["rain", "snow", "flood", "lightning"].every((k) => PRECIP_KINDS.has(k)));
check("all levels stay within 0 to 1", [off, day, nightRed, nightBlue, nightBoth, rainDay, rainNight, wetClear]
  .every((l) => [l.red, l.blue, l.headlight, l.beam, l.glare].every((v) => v >= 0 && v <= 1)));

const view = src("sim3d/vehicle/emergencyLightsView.js");
check("the view builds two shadowless point lights and two shadowless spot lights",
  /new PointLight\(/.test(view) && /new SpotLight\(/.test(view) && /shadowEnabled = false/.test(view) && !/ShadowGenerator/.test(view));
check("the view has beam cones and wet-ground glare, additive and low cost",
  /CreateCylinder\(/.test(view) && /CreateGround\(/.test(view) && /ALPHA_ADD/.test(view) && /isPickable = false/.test(view));
check("the view has a dispose path and enables lights only while lit", /function dispose\(\)/.test(view) && /setEnabled\(/.test(view) && /Alpha > 0\.004/.test(view));
const call = src("sim3d/game/call3d.js");
check("the call builds the emergency lights on the model and updates them each frame",
  /createEmergencyLightsView\(scene, model\.host\)/.test(call) && /emergencyLights\?\.update\(/.test(call) && /darknessAt\(CALL_HOUR/.test(call)
  && /conditions: cond/.test(call) && /emergencyLights\?\.dispose\(\)/.test(call));
check("the lights follow the existing control head and weather code",
  /controls\?\.state\.t/.test(call) && /controls\?\.state\.lights/.test(call)
  && /wet/.test(src("sim3d/render/weatherCycle.js")) && /wet/.test(src("sim3d/game/immersion.js")));
check("the light rules import no physiology", !/from\s+["'][^"']*(physio|physiology)/i.test(src("sim3d/vehicle/emergencyLights.js"))
  && !/vitals|threshold/i.test(src("sim3d/vehicle/emergencyLights.js")));

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
