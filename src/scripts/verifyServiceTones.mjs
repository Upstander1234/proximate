// verifyServiceTones.mjs: service alert tones and station life (bunk rest, lights, meal cooling).
//   node src/scripts/verifyServiceTones.mjs
import { readFileSync } from "node:fs";
import { SERVICES, SERVICE_TONES, toneLength, serviceForScenario, playServiceTone } from "../sim3d/audio/serviceTone.js";
import { createStationLife, foodStage, foodStageLabel, FOOD_HOT_S, FOOD_COLD_S } from "../sim3d/shift/stationLife.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

check("fire, EMS and police each have an alert tone", SERVICES.length === 3 && SERVICES.every((s) => SERVICE_TONES[s]?.length >= 2));
const signatures = SERVICES.map((s) => JSON.stringify(SERVICE_TONES[s]));
check("the three tone patterns are all different", new Set(signatures).size === 3);
const freqs = SERVICES.map((s) => SERVICE_TONES[s].map((n) => n.hz));
check("each service stays in its own pitch range",
  Math.max(...freqs[0]) < Math.min(...freqs[1]) && Math.max(...freqs[1]) < Math.min(...freqs[2]));
check("EMS keeps the two-tone pair and the others have their own rhythm",
  SERVICE_TONES.ems.length === 2 && SERVICE_TONES.fire.length === 4 && SERVICE_TONES.police.length === 5);
check("the tone length is the end of its last note",
  toneLength("ems") === 2 && toneLength("fire") === 0.94 && toneLength("police") === 0.94);
const sc = (key, extra = {}) => ({ key, S: { condition: extra.condition ?? "", title: extra.title ?? "", crimeSuspected: !!extra.crime, ...extra } });
check("a plain medical call gets the EMS tone", serviceForScenario(sc("chest")) === "ems");
check("a burn or fire call gets the fire tone", serviceForScenario(sc("thermalBurn")) === "fire" && serviceForScenario(sc("fireCall")) === "fire");
check("a crime call gets the police tone", serviceForScenario(sc("od", { crime: true })) === "police");
check("a named service overrides the guess", serviceForScenario(sc("chest"), "police") === "police" && serviceForScenario(sc("od", { crime: true }), "fire") === "fire");

// Playing a tone schedules every note and holds the radio for the tone's length.
const played = [];
const ctx = {
  currentTime: 5,
  createOscillator: () => ({ frequency: { value: 0 }, connect: (n) => n, start: (t) => played.push({ start: t }), stop: () => {} }),
  createGain: () => ({ gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {} }, connect: (n) => n }),
};
const out = {};
let held = 0;
const len = playServiceTone(ctx, "police", out, { level: 0.1, hold: (s) => { held = s; } });
check("playing a tone uses synthesized oscillators, not an audio file", played.length === SERVICE_TONES.police.length && played.every((p) => p.start >= 5));
check("the radio carrier is held for the whole tone", held === len && len === toneLength("police"));
check("the tuner does not need an audio context to be safe", playServiceTone(null, "ems", out) === 0);

const life = createStationLife({ now: () => 10 });
check("station lights start off and nobody is resting", !life.lightsOn() && !life.resting());
life.rest(1);
check("a bunk can be used to rest", life.resting() && life.bunk() === 1);
const fireHit = life.alert("fire", 12);
check("a tone switches the station lights on and wakes you from the bunk",
  life.lightsOn() && !life.resting() && fireHit.woke && fireHit.service === "fire" && life.state.lastTone === "fire");
const policeHit = life.alert("police", 20);
check("a tone when you are up does not claim it woke you", !policeHit.woke && life.lightsOn() && life.state.lastTone === "police");
life.rest(0);
check("get up off the bunk leaves the lights alone", life.getUp() && !life.resting() && life.lightsOn());

check("food left out is hot at first", life.foodStage(5) === null && life.placeFood(0) && foodStage(0, 10) === "hot");
check("food cools over time and is cold after the limit",
  foodStage(0, FOOD_HOT_S + 1) === "cooling" && foodStage(0, FOOD_COLD_S + 1) === "cold" && foodStage(0, FOOD_HOT_S) === "cooling");
check("each cooling stage has a plain word", foodStageLabel("hot") === "hot" && foodStageLabel("cooling") === "cooling" && foodStageLabel("cold") === "cold");
check("eating clears the meal", !!life.eatFood() && life.foodStage(10) === null && life.eatFood() === null);

const slice = src("sim3d/call/sliceCall.js");
check("dispatch tones come from the service tone module", /playServiceTone\(audioCtx, service/.test(slice) && /service = "ems"/.test(slice));
const call = src("sim3d/game/call3d.js");
check("a dispatch triggers the station alert", /stationAlerted = true; stationAlert\(callService\)/.test(call));
check("the station view draws the lights and the meal", /createStationLifeView\(scene, home, stationLife\)/.test(call)
  && /stationLifeView\?\.update\(dtS, clock\.simTime\)/.test(call));
const view = src("sim3d/world/stationLifeView.js");
check("the station lights use real point lights, not new assets", /new PointLight/.test(view) && /CreateBox\("stationMeal"/.test(view));
check("the service tone module uses Web Audio oscillators", /createOscillator\(\)/.test(src("sim3d/audio/serviceTone.js")));

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
