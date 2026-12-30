// verifyWeatherTraffic.mjs: weather slows civilian traffic (sim3d/traffic/driver.js, traffic.js),
// the road settles wet or snowy and dries after (sim3d/render/weatherCycle.js), and immersion
// hands the weather through (sim3d/game/immersion.js). Run: node src/scripts/verifyWeatherTraffic.mjs
import { Color3, DirectionalLight, NullEngine, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import { driverParams, IDM_BASE } from "../sim3d/traffic/driver.js";
import { createTraffic } from "../sim3d/traffic/traffic.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { mulberry32 } from "../mapGraph.js";
import { WEATHER, weatherOf } from "../sim3d/render/weatherTable.js";
import {
  createWeatherCycle, nextKind, snowAllowed, SPELL_S, RAIN_WET_S, DRY_S, WET_LOSS, SNOW_LOSS, CHANGE_NOTE,
} from "../sim3d/render/weatherCycle.js";
import { createImmersion } from "../sim3d/game/immersion.js";
import { setAmbientConditions, ambientConditions, clearAmbientConditions } from "../sim3d/world/ambientConditions.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---- Driver model: weather changes chosen speed and braking; a dry clear day changes nothing. ----
const sober = { bac: 0, hoursAwake: 8, phone: false, age: 40, aggression: 0, musicLoud: false, urgency: 0 };
const v = 13.4;
const dry = driverParams(sober, v);
check("dry clear day = the old base parameters", near(dry.v0, v, 1e-9) && near(dry.b, IDM_BASE.b, 1e-9) && dry.grip === 1);
const rain = driverParams(sober, v, { drive: WEATHER.rain.drive, grip: WEATHER.rain.grip });
const snow = driverParams(sober, v, { drive: WEATHER.snow.drive, grip: WEATHER.snow.grip });
check("rain slows the chosen speed by the table's drive factor", near(rain.v0, v * WEATHER.rain.drive, 1e-9), `${rain.v0.toFixed(2)}`);
check("snow slows more than rain", snow.v0 < rain.v0 && snow.b < rain.b && rain.b < dry.b);
check("low grip also lowers acceleration", snow.a < rain.a && rain.a < dry.a);
check("weather does not change reaction time or headway", near(rain.reaction, dry.reaction, 1e-9) && near(rain.T, dry.T, 1e-9));
check("speed clamps keep an impaired driver finite", Number.isFinite(driverParams({ ...sober, bac: 0.2 }, v, { drive: 0, grip: 0 }).v0));

// ---- Road settles: rain starts dry, wets, and the road stays wet after it stops. ----
{
  const c = createWeatherCycle({ rng: () => 0.99, start: "rain", hour: 12 });
  check("rain starts on a dry road", c.gripNow() === 1, `${c.gripNow()}`);
  let t = 0, full = null;
  while (t < 200 && full == null) { c.update(1); t += 1; if (c.gripNow() <= WEATHER.rain.grip + 1e-9) full = t; }
  check("rain wets the road over about RAIN_WET_S", full != null && Math.abs(full - RAIN_WET_S) <= 2, `${full} s`);
  check("wet road = weather table rain grip", near(c.gripNow(), WEATHER.rain.grip, 1e-6));
  // Force the spell to end as clear: rng 0 picks the first option of NEXT.rain ("clear").
  const c3 = createWeatherCycle({ rng: () => 0, start: "rain", hour: 12 });
  let wet0 = null;
  for (let i = 0; i < 2000; i++) {
    const ev = c3.update(1);
    if (ev.changed) { check("a spell ends as clear with this draw", ev.kind === "clear" && ev.note === CHANGE_NOTE.clear, `${ev.kind} ${ev.note}`); wet0 = c3.wet; break; }
  }
  check("before the spell ends the road was fully wet", wet0 !== null && near(wet0, 1, 1e-6));
  const g0 = c3.gripNow();
  check("the road is still wet right after the rain stops", near(g0, WEATHER.rain.grip, 1e-6), `${g0.toFixed(3)}`);
  for (let i = 0; i < DRY_S / 2; i++) c3.update(1);
  const gm = c3.gripNow();
  check("it dries gradually, not at once", gm > g0 && gm < 1);
  for (let i = 0; i < DRY_S; i++) c3.update(1);
  check("and is dry again after a few minutes", near(c3.gripNow(), 1, 1e-6), `${c3.gripNow().toFixed(3)}`);

  // Snow: builds cover slower, leaves the road slippery for longer than rain.
  const s = createWeatherCycle({ rng: () => 0, start: "snow", hour: 2 });
  for (let i = 0; i < 600; i++) s.update(1);
  check("snow cover settles to the snow grip", near(s.gripNow(), WEATHER.snow.grip, 1e-6), `${s.gripNow().toFixed(3)}`);
  check("snow grip is worse than rain's", WEATHER.snow.grip < WEATHER.rain.grip);
  check("losses derive from the weather table", near(WET_LOSS, 1 - WEATHER.rain.grip, 1e-12) && near(SNOW_LOSS, 1 - WEATHER.snow.grip, 1e-12));
}

// ---- Cycle draws: deterministic, spells last SPELL_S, drive follows the table, snow only in cool hours. ----
{
  const a = createWeatherCycle({ rng: mulberry32(9), start: "clear", hour: 14 });
  const b = createWeatherCycle({ rng: mulberry32(9), start: "clear", hour: 14 });
  const kindsA = [], kindsB = [];
  for (let i = 0; i < 60 * 60 * 30; i++) { const ea = a.update(1), eb = b.update(1); if (ea.changed) kindsA.push(ea.kind); if (eb.changed) kindsB.push(eb.kind); }
  check("same seed, same weather history", kindsA.join() === kindsB.join() && kindsA.length > 0, `${kindsA.length} changes in 30 min`);
  check("clear can turn to rain, fog or stay clear", kindsA.every((k) => Object.keys(WEATHER).includes(k)));
  check("every spell is scheduled within SPELL_S (same kind renewed counts too)", (() => {
    const c = createWeatherCycle({ rng: mulberry32(4), start: "clear", hour: 12 });
    let prevUntil = c.until, t = 0, renewals = 0;
    if (c.until < SPELL_S[0] || c.until > SPELL_S[1]) return false;
    while (t < 2000) {
      const step = Math.min(1, prevUntil - t + 0.001);
      c.update(step); t += step;
      if (c.until !== prevUntil) {
        const len = c.until - prevUntil;
        renewals++;
        if (len < SPELL_S[0] - 0.01 || len > SPELL_S[1] + 0.01) return false;
        prevUntil = c.until;
      }
    }
    return renewals >= 4;
  })());
  check("drive now is the table's drive for the current kind", (() => {
    for (let i = 0; i < 5000; i++) { a.update(1); if (a.driveNow() !== weatherOf(a.kind).drive) return false; }
    return true;
  })());
  // Snow never drawn in the middle of the day, whatever the draw.
  let snowDay = 0, snowNight = 0;
  for (let i = 0; i < 4000; i++) {
    const rng = mulberry32(1000 + i);
    if (nextKind("rain", { rng, hour: 12 }) === "snow") snowDay++;
    if (nextKind("rain", { rng, hour: 2 }) === "snow") snowNight++;
  }
  check("no snow is drawn in the afternoon", snowDay === 0 && !snowAllowed(12) && !snowAllowed(18));
  check("snow can be drawn late at night", snowNight > 0 && snowAllowed(2) && snowAllowed(22), `${snowNight}/4000`);
  check("reset returns to the chosen kind on a dry road", a.reset("fog") === "fog" && a.kind === "fog" && a.wet === 0 && a.snowCover === 0);
  check("notes are plain text with no em dash", Object.values(CHANGE_NOTE).every((s) => !s.includes("\u2014")));
  check("update with no time changes nothing", (() => { const c = createWeatherCycle({ start: "fog", hour: 12 }); const ev = c.update(0); return !ev.changed; })());
}

// ---- Traffic: a rainy road is slower, still safe, and a shower mid-run changes cars without breaking them. ----
const DT = 1 / 30;
const world = { signals: [{ node: "m2", offset: 0 }] };
function run(seconds, { seed = 1, count = 24, hour = 14, weather = null, driverOverride = null } = {}) {
  const rng = mulberry32(seed);
  const T = createTraffic(SLICE_MAP, world, { rng, count, hour, avoid: ["st"], weather, driverOverride });
  let nan = 0, moved = 0, samples = 0, trips = 0, firstV0 = null;
  const lastDest = new Map(T.cars.map((c) => [c.id, c.dest]));
  for (let t = 0; t < seconds; t += DT) {
    T.step(DT, t, null);
    firstV0 ??= T.cars.map((c) => c.p.v0);
    for (const c of T.cars) {
      if (!Number.isFinite(c.x + c.y + c.v)) nan++;
      moved += c.v * DT;
      samples++;
      if (lastDest.get(c.id) !== c.dest) { trips++; lastDest.set(c.id, c.dest); }
    }
  }
  return { T, stats: { nan, meanSpeed: moved / Math.max(1, samples), trips, firstV0 } };
}
{
  const dry = run(300, { seed: 3, count: 24, weather: { drive: 1, grip: 1 }, driverOverride: sober });
  const wet = run(300, { seed: 3, count: 24, weather: { drive: WEATHER.rain.drive, grip: WEATHER.rain.grip }, driverOverride: sober });
  check("weather traffic has no non-finite positions", dry.stats.nan === 0 && wet.stats.nan === 0);
  // Queues at the slice map's signals hide part of the difference, so the bar is 5% lower overall.
  check("rainy traffic moves slower on average", wet.stats.meanSpeed < dry.stats.meanSpeed * 0.95, `${wet.stats.meanSpeed.toFixed(3)} vs ${dry.stats.meanSpeed.toFixed(3)} m/s`);
  check("cars still complete trips in the rain", wet.stats.trips > 0, `${wet.stats.trips} trips`);
  check("the same seeded cars in rain want the rain share of their dry speed",
    dry.stats.firstV0.length > 0 && dry.stats.firstV0.length === wet.stats.firstV0.length
    && wet.stats.firstV0.every((x, i) => near(x, dry.stats.firstV0[i] * WEATHER.rain.drive, 1e-9)));

  // A live getter: clear for the first 60 s, then rain. The traffic must notice and slow, with no NaN.
  let kind = "clear";
  const rng = mulberry32(5);
  const T = createTraffic(SLICE_MAP, world, { rng, count: 24, hour: 14, avoid: ["st"], driverOverride: sober,
    weather: () => (kind === "clear" ? { drive: 1, grip: 1 } : { drive: WEATHER.rain.drive, grip: WEATHER.rain.grip }) });
  let nan = 0, v0Dry = null, v0Wet = null;
  for (let t = 0; t < 240; t += DT) {
    kind = t < 60 ? "clear" : "rain";
    T.step(DT, t, null);
    for (const c of T.cars) { if (!Number.isFinite(c.x + c.y + c.v)) nan++; }
    if (Math.abs(t - 59) < DT / 2) v0Dry = T.cars.map((c) => c.p.v0);
    if (Math.abs(t - 61) < DT / 2) v0Wet = T.cars.map((c) => c.p.v0);
  }
  check("a shower starting mid-run leaves positions finite", nan === 0);
  check("and lowers every car's desired speed as soon as it starts", v0Dry && v0Wet && v0Wet.every((x, i) => near(x, v0Dry[i] * WEATHER.rain.drive, 1e-9)));

  // Left out, traffic reads the world's ambient conditions (what immersion sets each frame).
  setAmbientConditions({ kind: "rain" });
  check("ambient conditions take the kind's table grip and drive", ambientConditions().kind === "rain" && near(ambientConditions().grip, WEATHER.rain.grip, 1e-9) && near(ambientConditions().drive, WEATHER.rain.drive, 1e-9));
  const fromAmbient = run(120, { seed: 3, count: 24, driverOverride: sober });
  const explicit = run(120, { seed: 3, count: 24, weather: { drive: WEATHER.rain.drive, grip: WEATHER.rain.grip }, driverOverride: sober });
  check("traffic with no weather option follows the ambient conditions", fromAmbient.stats.firstV0.every((x, i) => near(x, explicit.stats.firstV0[i], 1e-9)) && near(fromAmbient.stats.meanSpeed, explicit.stats.meanSpeed, 1e-9));
  clearAmbientConditions();
  check("clearing ambient conditions gives a dry clear day again", ambientConditions().kind === "clear" && ambientConditions().grip === 1 && ambientConditions().drive === 1);
  check("bad ambient values fall back safely", (() => { setAmbientConditions({ kind: "rain", grip: NaN, drive: -5 }); const c = ambientConditions(); const ok = near(c.grip, WEATHER.rain.grip, 1e-9) && Number.isFinite(c.drive) && c.drive >= 0.3; clearAmbientConditions(); return ok; })());
}

// ---- Immersion: weather changes over time, notes come out once, the setting can hold it still, and a new pick resets it. ----
{
  const scene = new Scene(new NullEngine());
  const sun = new DirectionalLight("sun", new Vector3(0, -1, 0), scene);
  sun.intensity = 2; sun.diffuse = new Color3(1, 1, 1);
  scene.environmentIntensity = 0.8; scene.fogDensity = 0.0012; scene.fogColor = new Color3(0.6, 0.7, 0.8);
  const sky = new StandardMaterial("sky", scene);
  const look = { sun, sky, setLevels() {}, setWeather(w) { sun.intensity = 2 * w.sun; } };
  let values = { weather: "clear", changingWeather: true, captions: true, textSize: 1, backgroundMusic: false, musicVolume: 0.5 };
  const subs = new Set();
  const settings = {
    get: () => ({ ...values }),
    subscribe(fn) { subs.add(fn); fn({ ...values }); return () => subs.delete(fn); },
    set(patch) { values = { ...values, ...patch }; for (const fn of subs) fn({ ...values }); },
  };
  const at = new Vector3(0, 1.6, 0);
  // rng 0: nextKind(clear) -> first option "clear" (stays), zero duration = SPELL_S[0]... then rng 0.4 picks "rain" (clear 0.60 boundary).
  // Changing weather is on by default: no weatherCycle option is passed.
  const imm = createImmersion({ scene, look, settings, hour: 12, weatherRng: mulberry32(21) });
  check("conditions start from the chosen weather", imm.conditions().kind === "clear" && imm.conditions().grip === 1 && imm.conditions().drive === 1);
  check("immersion sets the ambient conditions traffic reads", ambientConditions().kind === "clear" && ambientConditions().drive === 1);
  let changed = null, note = null;
  for (let i = 0; i < 60 * 40 && !changed; i++) {
    imm.update(1, at, {});
    note = imm.takeWeatherChange();
    if (note) changed = note;
  }
  check("weather eventually changes during a shift", !!changed, JSON.stringify(changed));
  check("the change comes with a note in the feed's words", !!changed && changed.note === CHANGE_NOTE[changed.kind]);
  check("the note is handed over once", imm.takeWeatherChange() === null);
  check("conditions follow the new weather", imm.conditions().kind === changed.kind && ambientConditions().kind === changed.kind);
  // Another setting changing must not snap the weather back to the picked kind.
  settings.set({ captions: false });
  check("changing an unrelated setting leaves the weather where the cycle took it", imm.conditions().kind === changed.kind);
  // Hold it still: with changing weather off, no spell can end.
  settings.set({ changingWeather: false });
  const held = imm.conditions().kind;
  for (let i = 0; i < 60 * 30; i++) imm.update(1, at, {});
  check("with the setting off the weather holds still", imm.conditions().kind === held && imm.takeWeatherChange() === null);
  settings.set({ changingWeather: true });
  // A new pick from the settings resets the spell to it on a dry road.
  settings.set({ weather: "rain" });
  check("picking weather in settings sets it at once", imm.conditions().kind === "rain");
  check("the newly picked rain starts on a dry road that settles", imm.conditions().grip === 1);
  for (let i = 0; i < RAIN_WET_S + 2; i++) imm.update(1, at, {});
  check("and wets over about a minute", near(imm.conditions().grip, WEATHER.rain.grip, 0.01), `${imm.conditions().grip.toFixed(3)}`);
  check("immersion with the cycle off just uses the setting", (() => {
    const still = createImmersion({ scene, look, settings, hour: 12, weatherCycle: false, weatherRng: mulberry32(21) });
    for (let i = 0; i < 60 * 40; i++) still.update(1, at, {});
    const ok = still.conditions().kind === "rain" && still.takeWeatherChange() === null;
    still.dispose();
    return ok;
  })());
  imm.dispose();
  clearAmbientConditions();
}
check("weather table drive: rain, fog and snow all slow drivers", WEATHER.rain.drive < 1 && WEATHER.fog.drive < 1 && WEATHER.snow.drive < 1 && WEATHER.clear.drive === 1);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
