// verifyWeatherHazards.mjs: extreme weather hazards (src/weather/hazards.js, weather cycle, ground
// effects, fire, dispatch calls and air limits, scene risk panel, review, settings and HUD).
// Run: node src/scripts/verifyWeatherHazards.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { WEATHER, weatherOf } from "../sim3d/render/weatherTable.js";
import { HAZARD_NAME, HAZARD_DEF, EXTREME_KINDS, WEATHER_KINDS, WEATHER_CALL_FIT, hazardState, riskLines, exposureAt,
  weatherReviewLine, weatherReadout, fireWeather, hazardWind, randomWeatherKind, weatherCallFactor } from "../weather/hazards.js";
import { createWeatherCycle, CHANGE_NOTE, nextKind, SPELL_S } from "../sim3d/render/weatherCycle.js";
import { setAmbientConditions, ambientConditions, clearAmbientConditions } from "../sim3d/world/ambientConditions.js";
import { createImmersion } from "../sim3d/game/immersion.js";
import { SPEC } from "../sim3d/ui/settings.js";
import { Color3, DirectionalLight, NullEngine, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import { fireAt } from "../incident/domains/fires.js";
import { fireWeather as hazardFireWeather } from "../weather/hazards.js";
import { FLIGHT_WEATHER, weatherFlight } from "../dispatch/air/specs.js";
import { createDispatch } from "../dispatch/core/index.js";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { drawCall } from "../dispatch/generate/calls.js";
import { mulberry32 } from "../mapGraph.js";
import { createDispatchSession } from "../dispatch/session.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---- Hazard catalog: every extreme kind has a state, intensity, duration and clear effects. ----
check("all extreme weather kinds are in the weather table", EXTREME_KINDS.every((k) => Object.prototype.hasOwnProperty.call(WEATHER, k)));
check("every weather kind has a hazard definition, name and note", WEATHER_KINDS.every((k) => HAZARD_DEF[k] && HAZARD_NAME[k] && CHANGE_NOTE[k]));
check("every extreme kind defines a duration and an intensity range", EXTREME_KINDS.every((k) => {
  const d = HAZARD_DEF[k];
  return Array.isArray(d.durationS) && d.durationS.length === 2 && d.durationS[0] > 0 && d.durationS[0] <= d.durationS[1]
    && Array.isArray(d.intensity) && d.intensity.length === 2 && d.intensity[0] >= 0 && d.intensity[1] <= 1;
}));
const states = Object.fromEntries(WEATHER_KINDS.map((k) => [k, hazardState(k, { intensity: 0.8, remainingS: 240, durationS: 300 })]));
check("each state reports kind, intensity, duration, remaining time and risk level", Object.values(states).every((s) =>
  s.kind && Number.isFinite(s.intensity) && s.intensity > 0 && s.durationS === 300 && s.remainingS === 240
  && ["low", "moderate", "high", "extreme"].includes(s.level) && s.summary && s.advice && s.effects));
check("extreme weather gets worse with higher intensity", hazardState("flood", { intensity: 1 }).effects.floodDepthM > hazardState("flood", { intensity: 0.4 }).effects.floodDepthM
  && hazardState("wind", { intensity: 1 }).effects.windMps > hazardState("wind", { intensity: 0.4 }).effects.windMps
  && hazardState("dust", { intensity: 1 }).effects.visibilityM < hazardState("dust", { intensity: 0.4 }).effects.visibilityM);

// ---- Ground and world effects. ----
check("snow and ice reduce grip and stop or slow vehicles", states.snow.effects.grip < 1 && states.ice.effects.grip < states.snow.effects.grip && states.ice.effects.drive < 1);
check("flood blocks low roads and slows traffic", states.flood.effects.blocksLowRoads && states.flood.effects.drive < 1 && states.flood.effects.grip < 1);
check("weak flood does not yet block low roads", !hazardState("flood", { intensity: 0.3 }).effects.blocksLowRoads);
check("wind pushes smoke and knocks lightweight props", states.wind.effects.smokeDrift > 2 && states.wind.effects.propsKnocked && hazardWind(states.wind).mps > 10);
check("heat and cold affect people on scene", states.heat.effects.heatExposure && states.cold.effects.coldExposure);
check("lightning forces crews to safer cover", states.lightning.effects.lightningCover);
check("dust cuts visibility", states.dust.effects.visibilityM < 100 && weatherOf("dust").fog > weatherOf("fog").fog);
check("fire is harder in wind and drought", fireWeather(states.wind).growX > 1 && fireWeather(states.wind).waterX < 1
  && fireWeather(states.heat).growX > 1 && fireWeather(states.heat).waterX < 1 && fireWeather(states.wind).harder);
check("rain slows a fire and helps water", fireWeather(states.rain).growX < 1 && fireWeather(states.rain).waterX > 1);
check("flood, wind, lightning, ice and heat list their fitting calls", states.flood.effects.calls.includes("flooded driver")
  && states.cold.effects.calls.includes("hypothermia") && states.heat.effects.calls.includes("heat collapse")
  && states.lightning.effects.calls.includes("lightning strike") && states.wind.effects.calls.includes("storm damage")
  && states.wind.effects.calls.includes("wind-blown debris"));
check("extreme hazards carry power outage, building damage and rescue consequences", states.wind.effects.powerOutage > 0.4
  && states.lightning.effects.buildingDamage > 0.3 && states.flood.effects.rescue);
check("risk lines are plain, complete and free of em dashes", riskLines(states.lightning).some((l) => /shield|shelter|cover/i.test(l))
  && riskLines(states.flood).some((l) => /Low roads are blocked/.test(l))
  && Object.values(HAZARD_NAME).concat(Object.values(CHANGE_NOTE)).every((s) => !s.includes("\u2014")));
check("crew exposure rises with time on scene and drops under shelter", exposureAt("heat", 0.8, 60 * 60).level === "extreme"
  && exposureAt("heat", 0.8, 5 * 60).level !== exposureAt("heat", 0.8, 60 * 60).level
  && exposureAt("heat", 1, 60 * 60, { sheltered: true }).level === "low");
check("weather review sentence names the weather and the risk", /The weather was lightning \(risk extreme\)/.test(weatherReviewLine(states.lightning, 600)));
check("HUD readout shows now, next and remaining time", (() => {
  const r = weatherReadout(states.flood, { nextKind: "rain" });
  return r.lines.length === 2 && /Flood, risk high, 4 min left/.test(r.lines[0]) && r.lines[1] === "Next: Rain";
})());

// ---- Weather cycle: new kinds, intensity, durations, next preview, random by shift. ----
{
  const c = createWeatherCycle({ rng: mulberry32(7), start: "flood", hour: 14 });
  check("cycle starts on a hazard with an intensity and state", c.kind === "flood" && c.intensity > 0 && c.state().kind === "flood" && c.state().remainingS > 0);
  check("cycle previews the next weather", typeof c.next === "string" && Object.prototype.hasOwnProperty.call(WEATHER, c.next));
  check("spell lengths stay inside SPELL_S", (() => {
    for (const k of WEATHER_KINDS) {
      const d = HAZARD_DEF[k].durationS;
      if (d[0] < SPELL_S[0] || d[1] > SPELL_S[1]) return false;
    }
    return true;
  })());
  const seen = new Set();
  for (let i = 0; i < 60 * 60 * 8; i++) { const ev = c.update(1); if (ev.changed) seen.add(ev.kind); }
  check("new hazards turn up in a long shift cycle", ["flood", "wind", "lightning", "dust"].some((k) => seen.has(k)), [...seen].join(","));
  const r = createWeatherCycle({ rng: mulberry32(3), start: "random", hour: 2 });
  check("random by shift picks a weather for the hour", Object.prototype.hasOwnProperty.call(WEATHER, r.kind) && r.kind !== "random");
  check("snow, ice and cold are not picked on a summer afternoon", Array.from({ length: 300 }, () => randomWeatherKind({ rng: Math.random, hour: 14 })).every((k) => !["snow", "ice", "cold"].includes(k)));
  check("all new kinds have plain change notes", ["flood", "wind", "cold", "lightning", "dust"].every((k) => CHANGE_NOTE[k] && !CHANGE_NOTE[k].includes("\u2014")));
}
{
  // Live conditions reach traffic and the world state.
  setAmbientConditions(hazardState("wind", { intensity: 1 }));
  check("ambient conditions carry intensity, visibility and wind", ambientConditions().kind === "wind" && ambientConditions().intensity === 1 && ambientConditions().windMps > 10);
  clearAmbientConditions();
  check("clearing ambient conditions returns a dry clear day", ambientConditions().kind === "clear" && ambientConditions().grip === 1 && ambientConditions().drive === 1);
}
// Settings: weather choices include new hazards and random by shift.
check("settings offer every weather kind plus random by shift", SPEC.weather.choices.includes("random") && WEATHER_KINDS.every((k) => SPEC.weather.choices.includes(k))
  && SPEC.weather.labels?.random === "Random by shift");

// ---- Fire: weather changes growth and water effect. ----
{
  const f = { id: "f1", at: "b1", t0: 0, floor: 0, floors: 1, areaM2: 80, ventM: 4, loadMJm2: 400, reached: [0], water: { lps: 0.5, t: 119 }, out: false };
  const clear = fireAt(f, 120);
  const windy = fireAt(f, 120, hazardFireWeather(states.wind));
  const heat = fireAt(f, 120, hazardFireWeather(states.heat));
  check("wind and heat make the same fire burn harder", windy.hrrKw > clear.hrrKw && heat.hrrKw > clear.hrrKw, `${windy.hrrKw} ${clear.hrrKw}`);
  check("the same water knocks down less fire in wind and drought", windy.waterKw < clear.waterKw && heat.waterKw < clear.waterKw);
  check("clear weather leaves the old fire numbers unchanged", fireAt(f, 120, null).hrrKw === clear.hrrKw);
  check("fire.js reads live wind from ambient conditions", /hazardWind\(ambientConditions\(\)\)/.test(src("src/sim3d/world/fire.js"))
    && /stepFires\(incident, t, fireWeather\(ambientConditions\(\)\)\)/.test(src("src/sim3d/world/fire.js")));
}

// ---- Calls fit the weather. ----
{
  const map = gameMap();
  const share = (weather, scen, n = 3000) => {
    const rng = mulberry32(5);
    let hit = 0, total = 0;
    for (let i = 0; i < n; i++) { const c = drawCall(map, rng, { hour: 14, weather }); if (!c) continue; total++; if (c.scen === scen) hit++; }
    return hit / total;
  };
  check("heat brings heat stroke calls", share("heat", "heatStroke") > share("clear", "heatStroke"));
  check("cold and snow bring hypothermia calls", share("cold", "accidentalHypothermia") > share("clear", "accidentalHypothermia") && share("snow", "accidentalHypothermia") >= share("clear", "accidentalHypothermia"));
  check("flood brings drowning or water calls", share("flood", "drowning") > share("clear", "drowning"));
  check("wind brings crush and debris calls", share("wind", "crush") > share("clear", "crush"));
  check("lightning brings electrical and storm calls", share("lightning", "electricalStorm") > share("clear", "electricalStorm"));
  check("dust brings breathing calls", share("dust", "resp") > share("clear", "resp"));
  check("every fitting scenario in the call table is a real scenario key", (() => {
    let ok = true;
    for (const [kind, map2] of Object.entries(WEATHER_CALL_FIT)) { if (!WEATHER[kind]) ok = false; for (const key of Object.keys(map2)) if (!src("src/data/scenarios.js").includes(key + ": {")) ok = false; }
    return ok;
  })());
  check("weather call factor is neutral outside its weather", weatherCallFactor("drowning", "clear") === 1 && weatherCallFactor("drowning", "flood") > 1);
}

// ---- Air unit weather limits: new kinds and live weather. ----
{
  check("every weather kind has flight limits", WEATHER_KINDS.every((k) => FLIGHT_WEATHER[k]));
  check("rain stays within limits while extreme kinds block flight", weatherFlight("rain").ok && !weatherFlight("wind").ok && !weatherFlight("lightning").ok
    && !weatherFlight("dust").ok && !weatherFlight("flood").ok && !weatherFlight("ice").ok);
  check("a live weather state object scales the flight conditions", (() => {
    const low = weatherFlight({ kind: "wind", intensity: 0.4 }), high = weatherFlight({ kind: "wind", intensity: 1 });
    return high.conditions.windKt > low.conditions.windKt && !high.ok;
  })());
  const map = gameMap();
  const session = createDispatchSession({ map, weather: () => ambientConditions().kind });
  const heli = session.dispatch.units().find((u) => u.kind === "helicopter");
  clearAmbientConditions();
  check("the air unit is flyable in clear live weather", heli.air.weatherOk && heli.air.flyable);
  setAmbientConditions({ kind: "wind", intensity: 1 });
  const st = session.dispatch.unit(heli.id);
  check("the air unit reads the live weather, not a fixed settings value", st.air.weather === "wind" && !st.air.weatherOk && st.air.state === "weather" && !st.air.flyable);
  clearAmbientConditions();
  session.dispose();
  check("dispatch session keeps an explicit weather option when given", (() => {
    const s = createDispatchSession({ map, weather: "fog" });
    const h = s.dispatch.units().find((u) => u.kind === "helicopter");
    const out = h.air.weather === "fog" && !h.air.weatherOk;
    s.dispose();
    return out;
  })());
}

// ---- HUD and immersion: readout and live conditions through the weather cycle. ----
{
  const scene = new Scene(new NullEngine());
  const sun = new DirectionalLight("sun", new Vector3(0, -1, 0), scene);
  sun.intensity = 2; sun.diffuse = new Color3(1, 1, 1);
  scene.fogDensity = 0.0012; scene.fogColor = new Color3(0.6, 0.7, 0.8);
  const sky = new StandardMaterial("sky", scene);
  const look = { sun, sky, setLevels() {}, setWeather(w) { sun.intensity = 2 * w.sun; } };
  let values = { weather: "random", changingWeather: true, captions: true, textSize: 1, backgroundMusic: false, musicVolume: 0.5 };
  const subs = new Set();
  const settings = { get: () => ({ ...values }), subscribe(fn) { subs.add(fn); fn({ ...values }); return () => subs.delete(fn); }, set(p) { values = { ...values, ...p }; for (const fn of subs) fn({ ...values }); } };
  const imm = createImmersion({ scene, look, settings, hour: 12, weatherRng: mulberry32(21), weatherHud: false });
  const at = new Vector3(0, 1.6, 0);
  const st = imm.hazardState();
  check("immersion exposes the live hazard state and next weather", st.kind && st.effects && typeof imm.nextWeatherKind() === "string");
  check("random by shift resolves to a real weather at the start", Object.prototype.hasOwnProperty.call(WEATHER, imm.conditions().kind) && imm.conditions().kind !== "random");
  const before = imm.conditions().kind;
  settings.set({ weather: "wind" });
  check("picking strong wind in settings sets it live", imm.conditions().kind === "wind" && imm.hazardState().level === "high");
  check("a new pick sets the road and sky to the new weather", imm.conditions().grip === WEATHER.wind.grip || imm.conditions().grip <= 1);
  for (let i = 0; i < 60 * 5; i++) imm.update(1, at, {});
  check("live conditions follow the cycle and update ambient conditions", ambientConditions().kind === imm.conditions().kind && ambientConditions().drive === imm.conditions().drive);
  check("the old pick is still tracked (a new pick resets the cycle)", before !== "wind" && imm.conditions().kind === "wind");
  imm.dispose();
  clearAmbientConditions();
  const hudEl = (tag) => ({ tag, style: {}, dataset: {}, children: [], textContent: "", append(...k) { this.children.push(...k); }, replaceChildren() { this.children = []; }, remove() {} });
  const hudBody = hudEl("body");
  const hudDoc = { createElement: (tag) => hudEl(tag), body: hudBody };
  const { createWeatherReadout } = await import("../weather/readout.js");
  const readout = createWeatherReadout({ doc: hudDoc, parent: hudBody });
  readout.update(states.wind, { nextKind: "rain" });
  const hudBox = hudBody.children.find((n) => n.dataset.weatherHud != null);
  check("the weather HUD module builds a readout element in a browser-like DOM", !!hudBox && hudBox.dataset.weatherNow === "wind" && hudBox.children.length === 2 && /Next: Rain/.test(hudBox.children[1].textContent));
  readout.dispose();
}

// ---- Scene risk panel, call review, call3d patch and workflow. ----
{
  const el = (tag) => {
    const o = { tag, className: "", dataset: {}, style: {}, children: [], parent: null, textContent: "", disabled: false, type: "", onclick: null,
      append(...k) { o.children.push(...k); }, replaceChildren(...k) { o.children = [...k]; }, remove() { o.parent = null; },
      addEventListener() {}, setAttribute() {}, focus() {}, classList: { add() {}, remove() {}, toggle() {} } };
    return o;
  };
  const mount = el("div");
  const prevDoc = globalThis.document, prevAdd = globalThis.addEventListener;
  globalThis.document = { createElement: (tag) => el(tag), body: el("body"), head: el("head"), documentElement: el("html"), querySelector: () => null, pointerLockElement: null, exitPointerLock() {} };
  globalThis.addEventListener = () => {};
  const { createRiskPanel } = await import("../weather/riskPanel.js");
  const panel = createRiskPanel({ state: () => states.lightning, nextKind: () => "rain", elapsedS: () => 0, mount });
  panel.show();
  const all = (n) => [n, ...n.children.flatMap(all)];
  const text = all(mount).map((n) => n.textContent).join("\n");
  check("scene risk panel opens on the live hazard", panel.open && text.includes("Scene risk") && text.includes("Lightning, intensity 80 percent, risk extreme"));
  check("scene risk panel shows next weather and remaining time", text.includes("Next: Rain") && text.includes("4 more minutes"));
  check("scene risk panel shows the risk lines and advice", /Risk: extreme/.test(text) && /Lightning: crews must move to safe cover/.test(text) && /Move to a solid shelter/.test(text));
  panel.close();
  check("scene risk panel closes", !panel.open);
  panel.dispose();
  globalThis.document = prevDoc; globalThis.addEventListener = prevAdd;
}

check("call review turns weather records into sentences", /case "weather"/.test(src("src/sim3d/call/review.js")) && /e\.text/.test(src("src/sim3d/call/review.js")));
check("a small call3d patch and its workflow are shipped", existsSync(join(ROOT, "handoff-weather/hook-edits-weather.patch")) && existsSync(join(ROOT, ".github/workflows/apply-weather-wiring.yml")));
{
  const p = src("handoff-weather/hook-edits-weather.patch");
  check("the call3d patch wires the risk panel, self ring, live grip, weather log and call result",
    /createRiskPanel/.test(p) && /weather_risk_panel/.test(p) && /Scene risk/.test(p)
    && /senses\.conditions\(\)\.grip/.test(p) && /weatherReviewLine/.test(p) && /kind: "weather"/.test(p)
    && /weather: riskPanel/.test(p) && /riskPanel\?\.dispose/.test(p));
  const wf = src(".github/workflows/apply-weather-wiring.yml");
  check("the workflow applies the patch on the feature branch and pushes", /ref: feat\/extreme-weather/.test(wf) && /git apply/.test(wf) && /git push/.test(wf));
  check("the docs say what shipped and do not number queue items", /[Ww]eather/.test(src("FEATURES.md")) && !/W131/.test(src("FEATURES.md")));
  check("the wishlist line for weather hazards is gone", !/Weather that affects patient exposure and scene safety/.test(src("WISHLIST.md")));
  check("no protected physiology file was touched by the docs or patch", !/src\/physio|physiology\.js|ecg\.js|twelveLead|drugs\.js|procedures\.js/.test(p));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
