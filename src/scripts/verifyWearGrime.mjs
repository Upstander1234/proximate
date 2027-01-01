// verifyWearGrime.mjs: gloves bloody from a bleeding patient, clothes wet, dirty and
// creased, shown on materials and cleared at the station. Pure state and source wiring
// checks; no browser and no physiology.
import { readFileSync } from "node:fs";
import { createWear, gloveHex, mixHex, wearLook, isWetWeather, GLOVE_BASE, GLOVE_BLOOD, WET_WEATHER } from "../sim3d/people/wearGrime.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const stepFor = (w, seconds, opts) => { const dt = 1 / 30; for (let t = 0; t < seconds; t += dt) w.step(dt, opts); };

// Gloves: clean until a bleeding patient is touched, then visibly bloody.
{
  const w = createWear();
  check("gloves start clean", w.state.gloveBlood === 0 && gloveHex(GLOVE_BASE, 0) === GLOVE_BASE);
  w.touchBleeding(0);
  check("one touch on a bleeding patient shows blood at once", w.state.gloveBlood >= 0.75, w.state.gloveBlood.toFixed(2));
  check("blood changes the glove color", gloveHex(GLOVE_BASE, w.state.gloveBlood) !== GLOVE_BASE);
  const first = w.state.gloveBlood;
  w.touchBleeding(0.25);
  check("more contact deepens the blood, capped at full", w.state.gloveBlood > first && w.state.gloveBlood <= 1);
  w.clear();
  check("clearing restores the clean glove color", w.state.gloveBlood === 0 && gloveHex(GLOVE_BASE, 0) === GLOVE_BASE);
}

// Weather and wet scenes soak, open ground dirties, a carry creases.
{
  const rain = createWear(), snow = createWear(), wet = createWear(), dry = createWear(), ground = createWear(), carry = createWear();
  stepFor(rain, 4, { rain: true });
  stepFor(snow, 4, { snow: true });
  stepFor(wet, 4, { wetScene: true });
  dry.step(10, {});
  check("rain soaks clothes and boots", rain.state.wet > 0.4, rain.state.wet.toFixed(2));
  check("snow soaks them too", snow.state.wet > 0.4, snow.state.wet.toFixed(2));
  check("a wet scene soaks them", wet.state.wet > 0.7, wet.state.wet.toFixed(2));
  check("clear dry weather leaves them dry", dry.state.wet === 0);
  stepFor(ground, 1.5, { ground: true });
  stepFor(carry, 1.5, { carry: true });
  check("open ground dirties clothes and boots", ground.state.dirty > 0.4, ground.state.dirty.toFixed(2));
  check("a carry creases clothes", carry.state.creased > 0.4, carry.state.creased.toFixed(2));
  check("weather set includes rain, snow and flood", ["rain", "snow", "flood"].every(isWetWeather) && WET_WEATHER.has("lightning") && !isWetWeather("clear"));
  check("dirt does not also wet or crease the clothes", ground.state.wet === 0 && ground.state.creased === 0);
}

// The material look gets darker and dirtier, then comes back clean.
{
  const clean = wearLook({ wet: 0, dirty: 0, creased: 0 });
  const wet = wearLook({ wet: 1, dirty: 0, creased: 0 });
  const dirty = wearLook({ wet: 0, dirty: 1, creased: 0 });
  const creased = wearLook({ wet: 0, dirty: 0, creased: 1 });
  check("clean clothes keep their full shade", clean.shade === 1 && clean.dirt === 0);
  check("wet clothes are darker and smoother", wet.shade < clean.shade && wet.roughness < clean.roughness);
  check("dirty clothes are darker and take dirt color", dirty.shade < clean.shade && dirty.dirt > 0.3);
  check("creased clothes are a little duller", creased.shade < clean.shade && creased.roughness > clean.roughness);
  const w = createWear();
  w.touchBleeding(0); stepFor(w, 4, { rain: true }); stepFor(w, 2, { ground: true }); stepFor(w, 2, { carry: true });
  const before = w.snapshot();
  w.clear();
  check("clearing at the station clears every kind of wear", before.gloveBlood > 0 && before.wet > 0 && before.dirty > 0 && before.creased > 0 && Object.values(w.state).every((v) => v === 0));
  check("mixing colors stays a valid hex", /^#[0-9a-f]{6}$/i.test(mixHex(GLOVE_BASE, GLOVE_BLOOD, 0.5)));
}

// Wiring: hand touch, player material tint, station clear, saved with the call.
{
  const hands = readFileSync(new URL("../sim3d/people/handsOn.js", import.meta.url), "utf8");
  const third = readFileSync(new URL("../sim3d/player/thirdPerson.js", import.meta.url), "utf8");
  const call = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
  const wear = readFileSync(new URL("../sim3d/people/wearGrime.js", import.meta.url), "utf8");
  check("a gloved touch on a bleeding patient calls touchBleeding", hands.includes("ctx.wear?.touchBleeding(dt)") && hands.includes("activeBleedRate"));
  check("glove paint uses the bloody glove color", hands.includes("gloveHex(GLOVE, blood)"));
  check("the player model tints materials from wear state", third.includes("setWear") && third.includes("wearLook(st)") && third.includes("albedoColor"));
  check("the call steps weather, ground and carry wear each frame", call.includes("wear.step(frameS") && call.includes("isWetWeather(cond.kind)") && call.includes("carry: !!apartment?.dragging"));
  check("the call clears wear at the station", call.includes("wear.clear()"));
  check("wear is saved and restored with the call", call.includes("wear: wear.snapshot()") && call.includes("wear.restore(s.wear)"));
  check("hands-on receives the wear state", call.includes("cotHandle, wear, carryGrip: apartment?.dragging"));
  check("wear modules do not touch physiology", !wear.includes("physio/") && !third.includes("physio/") && !hands.includes("physio/"));
}

console.log(`verifyWearGrime: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
