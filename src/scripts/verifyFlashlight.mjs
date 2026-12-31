// verifyFlashlight.mjs: the player's own light and the crew headlamp.
// node src/scripts/verifyFlashlight.mjs
import { FLASHLIGHT_KEY, FLASH_RANGE_M, FLASH_ANGLE, FLASH_LUX, FLASH_DAY_LEVEL,
  darknessAt, beamStrength, flashlightLux } from "../sim3d/call/flashlight.js";
import { createPlayerLight } from "../sim3d/call/playerLight.js";
import { SEE_COLOR_LUX } from "../sim3d/call/patientLight.js";
import { NullEngine, Scene, Vector3, Matrix, TransformNode } from "@babylonjs/core";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };

const eye = { x: 0, y: 1.5, z: 0 }, forward = { x: 0, y: 0, z: 1 };
const lux = (on, hour, dist = 3, offset = 0) => flashlightLux({ on, hour, date: new Date(2026, 11, 21), eye,
  forward, at: { x: offset, y: 1.5, z: dist } });

// ---- the beam -----------------------------------------------------------------------------------
check("the key is K", FLASHLIGHT_KEY === "KeyK");
check("off gives no light at all", flashlightLux({ on: false, hour: 2, eye, forward, at: { x: 0, y: 1.5, z: 3 } }) === 0);
const day = beamStrength(true, 12), night = beamStrength(true, 2);
check("at noon the beam is gentle", day === FLASH_DAY_LEVEL && day > 0 && day < 0.6, String(day));
check("at night the beam is full", Math.abs(night - 1) < 1e-6, String(night));
check("darkness is low at noon and high at two in the morning", darknessAt(12) < darknessAt(2) && darknessAt(2) > 0.9);
check("the beam is a cone: centre is lit", lux(true, 2, 3) > 0);
check("and a point outside the cone is dark", lux(true, 2, 3, 3) === 0);
check("the cone edge is where the angle says", lux(true, 2, 2, Math.tan(FLASH_ANGLE) * 2 * 1.1) === 0);
check("nothing is lit past the range", lux(true, 2, FLASH_RANGE_M * 1.1) === 0);
check("night light reaches the patient threshold at a room's distance", lux(true, 2, 4) >= SEE_COLOR_LUX, String(lux(true, 2, 4)));
check("daylight beam is weaker than the night beam", lux(true, 12, 4) < lux(true, 2, 4) && lux(true, 12, 4) > 0);
let mono = true, last = Infinity;
for (let d = 1; d <= FLASH_RANGE_M; d += 1) { const v = lux(true, 2, d); if (v > last + 1e-9) mono = false; last = v; }
check("walking away from the light never gets brighter", mono);
check("the beam is pure data and has no shadows", !/ShadowGenerator/.test(readFileSync(new URL("../sim3d/call/flashlight.js", import.meta.url), "utf8")));

// ---- the Babylon light --------------------------------------------------------------------------
{
  const scene = new Scene(new NullEngine());
  const camera = { getWorldMatrix: () => Matrix.Identity(), globalPosition: new Vector3(0, 1.5, 0) };
  const light = createPlayerLight(scene, { hour: 2, date: new Date(2026, 11, 21) });
  light.update({ camera, hour: 2 });
  check("switched off, the player's light sends nothing", !light.on && light.light.intensity === 0 && !light.light.isEnabled() && light.luxAt({ x: 0, y: 1.5, z: 2 }) === 0);
  check("switching it on turns the cone on", light.toggle() === true && light.on);
  light.update({ camera, hour: 2 });
  check("the light is on with a night intensity", light.light.isEnabled() && light.light.intensity > 1, String(light.light.intensity));
  check("and it lights the patient ahead", light.luxAt({ x: 0, y: 1.5, z: 2 }) >= SEE_COLOR_LUX, String(light.luxAt({ x: 0, y: 1.5, z: 2 })));
  const nightIntensity = light.light.intensity;
  light.update({ camera, hour: 12 });
  check("in daylight it stays lower and does not break the day look", light.light.intensity < nightIntensity && light.light.intensity > 0, `${light.light.intensity} vs ${nightIntensity}`);
  light.setOn(false);
  light.update({ camera, hour: 12 });
  check("switching it off turns the cone off again", !light.light.isEnabled() && light.light.intensity === 0);

  const head = new TransformNode("head", scene);
  head.position.set(0, 1.6, 0);
  const lamp = light.addHeadlamp(head);
  check("the crew gets a headlamp band, housing and lens", !!lamp && !!lamp.band && !!lamp.housing && !!lamp.lens);
  light.update({ camera, hour: 12, partnerHead: head });
  check("the crew headlamp is off in daylight", !light.headLight.isEnabled() && light.headLight.intensity === 0);
  light.update({ camera, hour: 2, partnerHead: head });
  check("and on at night", light.headLight.isEnabled() && light.headLight.intensity > 0, String(light.headLight.intensity));
  light.update({ camera, hour: 2, partnerHead: head, insideVehicle: true });
  check("the crew headlamp is off in the cab", !light.headLight.isEnabled());
  check("only two shadowless spotlights are made", scene.lights.length === 2 && scene.lights.every((l) => /SpotLight/.test(l.getClassName())));
  light.dispose();
  scene.dispose();
}

// ---- wiring -------------------------------------------------------------------------------------
{
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  const touch = readFileSync(new URL("../sim3d/ui/touchMap.js", import.meta.url), "utf8");
  const keys = readFileSync(new URL("../sim3d/ui/keyList.js", import.meta.url), "utf8");
  check("the K key toggles the light", /e\.code === FLASHLIGHT_KEY/.test(call) && /playerLight\.toggle\(\)/.test(call));
  check("the touch HUD has a Light button on the same key", /tap\("flash", ctx\.flashOn \? "Light off" : "Light on", "KeyK"\)/.test(touch) && /flashOn: playerLight\.on/.test(call));
  check("the key list names K under On foot and Driving", (keys.match(/\["K", "Flashlight or headlamp on or off"\]/g) ?? []).length === 2);
  check("the player's light helps judge color at the patient", /litByFlashlight\(\)/.test(call) && /playerLight\.luxAt\(/.test(call) && /SEE_COLOR_LUX/.test(call));
  check("the light is updated once a frame from the active camera", /playerLight\.update\(\{ camera: scene\.activeCamera/.test(call));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
