// hazards.js: what each kind of weather does to the world beyond the light and the road's grip.
// Plain data and functions (no Babylon, no DOM, no patient state), so the weather cycle, traffic,
// fires, the call generator, the air unit, the scene risk panel and the call review all read one
// set of rules. The kinds are the 3D weather table's (sim3d/render/weatherTable.js).
//
// Each hazard has a state: kind, intensity (0..1), duration (the spell's own length), and its
// world effects. [G] values are game choices with no published anchor (there is no weather model
// here); a few notes point at the real-world idea they stand in for.

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(x) ? x : lo));
const round = (x, n = 0) => Number(x.toFixed(n));

export const WEATHER_KINDS = ["clear", "rain", "fog", "snow", "heat", "ice", "flood", "wind", "cold", "lightning", "dust"];
export const EXTREME_KINDS = ["flood", "snow", "ice", "wind", "heat", "cold", "lightning", "dust"];

// [G] Player-facing names. Plain words, no queue numbers and no em dashes.
export const HAZARD_NAME = {
  clear: "Clear", rain: "Rain", fog: "Fog", snow: "Snow", heat: "Extreme heat", ice: "Ice",
  flood: "Flood", wind: "Strong wind", cold: "Extreme cold", lightning: "Lightning", dust: "Dust storm",
};

// [G] A short line for the feed when the weather turns.
export const HAZARD_NOTE = {
  clear: "The sky clears.", rain: "Rain starts to fall.", fog: "Fog rolls in.", snow: "Snow starts to fall.",
  heat: "The heat builds.", ice: "Ice is forming on the roads.", flood: "Water is rising over the low roads.",
  wind: "The wind picks up and gusts hard.", cold: "The cold deepens.", lightning: "Lightning is striking nearby.",
  dust: "A dust storm blows in.",
};

// [G] Spell length range and intensity range for each kind. All lengths sit inside the cycle's
// 3 to 7 minute spell so existing shift pacing is kept.
export const HAZARD_DEF = {
  clear: { durationS: [180, 330], intensity: [0.1, 0.4], risk: "low" },
  rain: { durationS: [180, 420], intensity: [0.3, 0.9], risk: "moderate" },
  fog: { durationS: [180, 360], intensity: [0.3, 0.8], risk: "moderate" },
  snow: { durationS: [240, 420], intensity: [0.4, 1], risk: "high" },
  heat: { durationS: [240, 420], intensity: [0.5, 1], risk: "high" },
  ice: { durationS: [180, 360], intensity: [0.4, 1], risk: "high" },
  flood: { durationS: [300, 420], intensity: [0.35, 1], risk: "high" },
  wind: { durationS: [180, 360], intensity: [0.4, 1], risk: "high" },
  cold: { durationS: [240, 420], intensity: [0.5, 1], risk: "high" },
  lightning: { durationS: [180, 300], intensity: [0.4, 1], risk: "extreme" },
  dust: { durationS: [180, 360], intensity: [0.35, 0.9], risk: "moderate" },
};

const EFFECT_DEF = {
  clear: { grip: 1, drive: 1, visibilityM: 1400, windMps: 3, floodDepthM: 0, fireGrowX: 1, fireWaterX: 1,
    powerRisk: 0, damageRisk: 0, rescue: false, calls: [] },
  rain: { grip: 0.7, drive: 0.85, visibilityM: 430, windMps: 6, floodDepthM: 0, fireGrowX: 0.75, fireWaterX: 1.1,
    powerRisk: 0.2, damageRisk: 0.1, rescue: false, calls: ["wind-blown debris", "storm damage"] },
  fog: { grip: 0.9, drive: 0.7, visibilityM: 120, windMps: 3, floodDepthM: 0, fireGrowX: 1, fireWaterX: 1,
    powerRisk: 0.05, damageRisk: 0.05, rescue: false, calls: ["low visibility crash"] },
  snow: { grip: 0.5, drive: 0.65, visibilityM: 290, windMps: 7, floodDepthM: 0, fireGrowX: 0.8, fireWaterX: 1,
    powerRisk: 0.45, damageRisk: 0.35, rescue: false, calls: ["hypothermia", "skid crash", "storm damage"] },
  heat: { grip: 1, drive: 1, visibilityM: 800, windMps: 4, floodDepthM: 0, fireGrowX: 1.35, fireWaterX: 0.85,
    powerRisk: 0.55, damageRisk: 0.15, rescue: false, calls: ["heat collapse", "drought fire"] },
  ice: { grip: 0.25, drive: 0.5, visibilityM: 350, windMps: 6, floodDepthM: 0, fireGrowX: 0.9, fireWaterX: 1,
    powerRisk: 0.5, damageRisk: 0.4, rescue: false, calls: ["skid crash", "hypothermia", "storm damage"] },
  flood: { grip: 0.55, drive: 0.55, visibilityM: 280, windMps: 9, floodDepthM: 0.65, fireGrowX: 0.5, fireWaterX: 1.2,
    powerRisk: 0.65, damageRisk: 0.5, rescue: true, calls: ["flooded driver", "water rescue", "storm damage"] },
  wind: { grip: 0.9, drive: 0.8, visibilityM: 650, windMps: 20, floodDepthM: 0, fireGrowX: 1.65, fireWaterX: 0.72,
    powerRisk: 0.7, damageRisk: 0.65, rescue: false, calls: ["wind-blown debris", "storm damage", "power line down"] },
  cold: { grip: 0.65, drive: 0.7, visibilityM: 520, windMps: 10, floodDepthM: 0, fireGrowX: 0.85, fireWaterX: 1,
    powerRisk: 0.5, damageRisk: 0.3, rescue: false, calls: ["hypothermia", "exposure"] },
  lightning: { grip: 0.65, drive: 0.7, visibilityM: 230, windMps: 16, floodDepthM: 0, fireGrowX: 1.2, fireWaterX: 0.9,
    powerRisk: 0.85, damageRisk: 0.6, rescue: false, calls: ["lightning strike", "power line down", "storm damage"] },
  dust: { grip: 0.8, drive: 0.6, visibilityM: 65, windMps: 12, floodDepthM: 0, fireGrowX: 1.15, fireWaterX: 0.95,
    powerRisk: 0.25, damageRisk: 0.15, rescue: false, calls: ["wind-blown debris", "low visibility crash", "breathing trouble"] },
};

// Which written scenarios fit which weather (multiplier on the call generator's weight).
// [G] These are dispatch biases, not clinical changes. Each key is a scenario in data/scenarios.js.
export const WEATHER_CALL_FIT = {
  rain: { mciPileup: 1.8, carbonMonoxidePoisoning: 1.4 },
  fog: { mciPileup: 2.2 },
  snow: { mciPileup: 3.2, accidentalHypothermia: 2, fall: 1.8 },
  ice: { mciPileup: 4, accidentalHypothermia: 2.5, fall: 2.2, crush: 1.5 },
  flood: { drowning: 6, mciPileup: 3, crush: 1.5, accidentalHypothermia: 2 },
  wind: { crush: 6, fall: 3, mciPileup: 2.2 },
  heat: { heatStroke: 1, myxedemaComaCold: 0.05 },
  cold: { accidentalHypothermia: 6, myxedemaComaCold: 1.5, fall: 1.8 },
  lightning: { electricalStorm: 3, respArrest: 2, fall: 2, crush: 2 },
  dust: { resp: 3, asthmaAttack: 3, copdExacerbationCall: 3, mciPileup: 2.2 },
};

/** Multiplier the call generator gives a written scenario in this weather. */
export function weatherCallFactor(scen, kind) {
  return WEATHER_CALL_FIT[kind]?.[scen] ?? 1;
}

/** The call kinds this weather brings, for the board, the risk panel and the review. */
export function hazardCalls(kind, intensity = 1) {
  const base = EFFECT_DEF[kind] ?? EFFECT_DEF.clear;
  if (kind === "flood" && intensity < 0.45) return base.calls.filter((c) => c !== "flooded driver");
  return base.calls.slice();
}

/** The kind a random shift starts with (or turns to). Snow, ice and cold only in cool hours. */
export function randomWeatherKind({ rng = Math.random, hour = 12 } = {}) {
  const cool = hour < 7 || hour >= 19;
  const pool = [
    ["clear", 30], ["rain", 18], ["fog", 8], ["wind", 10], ["heat", cool ? 2 : 10], ["flood", 6],
    ["lightning", 7], ["dust", cool ? 2 : 8], ["snow", cool ? 12 : 0], ["ice", cool ? 8 : 0], ["cold", cool ? 10 : 0],
  ].filter(([, w]) => w > 0);
  const sum = pool.reduce((a, [, w]) => a + w, 0);
  let r = rng() * sum;
  for (const [k, w] of pool) if ((r -= w) <= 0) return k;
  return "clear";
}

/** Duration of a spell of this kind, in seconds. */
export function hazardDurationS(kind, rng = Math.random) {
  const [lo, hi] = (HAZARD_DEF[kind] ?? HAZARD_DEF.clear).durationS;
  return lo + clamp(rng(), 0, 1) * (hi - lo);
}

/** Intensity drawn for a spell of this kind. */
export function hazardIntensity(kind, rng = Math.random) {
  const [lo, hi] = (HAZARD_DEF[kind] ?? HAZARD_DEF.clear).intensity;
  return lo + clamp(rng(), 0, 1) * (hi - lo);
}

/**
 * The hazard state for a kind and intensity: { kind, name, intensity, level, risk, durationS,
 * effects }. `remainingS` is added by the cycle when it has a clock.
 */
export function hazardState(kind, { intensity = 1, remainingS = null, durationS = null } = {}) {
  const def = HAZARD_DEF[kind] ?? HAZARD_DEF.clear;
  const fx = EFFECT_DEF[kind] ?? EFFECT_DEF.clear;
  const i = clamp(intensity, 0, 1);
  const [dlo, dhi] = def.durationS;
  // Higher intensity makes visibility worse, not better.
  const visibilityM = Math.max(20, Math.round(fx.visibilityM * (1.35 - 0.35 * i)));
  const windMps = round(fx.windMps * (0.55 + 0.45 * i), 1);
  const floodDepthM = round(fx.floodDepthM * i, 2);
  const blocksLowRoads = kind === "flood" && i >= 0.45;
  const lightningCover = kind === "lightning" && i >= 0.35;
  const propsKnocked = (kind === "wind" && i >= 0.45) || (kind === "lightning" && i >= 0.6);
  const heatExposure = kind === "heat" && i >= 0.4;
  const coldExposure = kind === "cold" && i >= 0.4;
  const effects = {
    grip: fx.grip, drive: fx.drive, visibilityM, windMps, floodDepthM, blocksLowRoads,
    lightningCover, propsKnocked, heatExposure, coldExposure,
    smokeDrift: round(windMps / 5, 2),
    fireGrowX: round(fx.fireGrowX, 2), fireWaterX: round(fx.fireWaterX, 2),
    powerOutage: round(fx.powerRisk * (0.6 + 0.4 * i), 2),
    buildingDamage: round(fx.damageRisk * (0.6 + 0.4 * i), 2),
    rescue: fx.rescue,
    calls: hazardCalls(kind, i),
  };
  const risk = riskOf(kind, i);
  return {
    kind, name: HAZARD_NAME[kind] ?? kind, intensity: round(i, 2), level: risk.level, risk: risk.level,
    durationS: round(durationS ?? (dlo + dhi) / 2, 0),
    remainingS: remainingS == null ? null : Math.max(0, round(remainingS, 0)),
    summary: risk.summary, advice: risk.advice, effects,
  };
}

function riskOf(kind, i) {
  const def = HAZARD_DEF[kind] ?? HAZARD_DEF.clear;
  let level = def.risk;
  if (level === "high" && i >= 0.85) level = "extreme";
  if (level === "moderate" && i >= 0.85) level = "high";
  const summary = {
    clear: "No weather hazard right now.",
    rain: "A wet road and poor stopping distance.",
    fog: "Low visibility on the road and at the scene.",
    snow: "Snow cover, cold exposure and poor grip.",
    heat: "Heat exposure for everyone on scene and a high fire risk.",
    ice: "Ice on the ground and a high risk of falls and skids.",
    flood: "Moving water on the roads and a risk of drowning or isolation.",
    wind: "Gusts knock loose props, push smoke and spread fire quickly.",
    cold: "Cold exposure for everyone on scene and a risk of ice.",
    lightning: "Lightning is a danger to anyone in the open.",
    dust: "Dust cuts visibility and irritates the airway and eyes.",
  }[kind] ?? "Weather hazard.";
  const advice = {
    clear: "Keep normal scene safety.",
    rain: "Use high visibility, slow down and watch for standing water.",
    fog: "Use headlights, slow down and keep crews visible.",
    snow: "Warm layers, watch for ice and allow extra stopping distance.",
    heat: "Rotate crews out of the sun, give water and watch for heat illness.",
    ice: "Step carefully, watch for falls and allow extra stopping distance.",
    flood: "Do not drive into water. Keep to high ground and call for a water rescue if needed.",
    wind: "Wear eye protection, secure loose gear and stay clear of trees, wires and light props.",
    cold: "Warm layers and rotate crews so nobody stays out in the cold.",
    lightning: "Move to a solid shelter or a vehicle and stay off high ground and open spaces.",
    dust: "Cover the mouth and eyes, keep the vehicle enclosed and slow down.",
  }[kind] ?? "";
  return { level, summary, advice };
}

// [G] Direction the wind blows toward, as a fixed onshore vector like world/fire.js's old breeze.
export const WIND_DIR = { x: 0.94, z: 0.34 };

/** Wind vector from the current hazard state, for smoke, particles and loose props. */
export function hazardWind(state) {
  const s = state?.effects ?? hazardState(state?.kind ?? "clear", { intensity: state?.intensity ?? 1 }).effects;
  const mps = s.windMps ?? 3;
  return { x: round(WIND_DIR.x * mps, 2), z: round(WIND_DIR.z * mps, 2), mps };
}

/** What a fire does with this weather: growth rate and the share of water that still works. */
export function fireWeather(state) {
  const s = state?.effects ?? hazardState(state?.kind ?? "clear", { intensity: state?.intensity ?? 1 }).effects;
  return { growX: s.fireGrowX, waterX: s.fireWaterX, harder: s.fireGrowX * s.fireWaterX > 1.15 };
}

/** Plain risk lines for the scene risk panel and the call review. */
export function riskLines(state) {
  if (!state) return [];
  const s = state, e = s.effects;
  const out = [
    `Weather: ${s.name}, intensity ${Math.round(s.intensity * 100)} percent, risk ${s.level}.`,
    s.summary,
  ];
  if (s.remainingS != null) out.push(`This spell lasts about ${Math.ceil(s.remainingS / 60)} more minutes.`);
  if (s.kind === "flood") out.push(e.blocksLowRoads ? `Low roads are blocked by ${e.floodDepthM} m of water and traffic is very slow.` : "Water is pooling on the roads and traffic is slow.");
  if (s.kind === "wind" || s.kind === "lightning" || s.kind === "dust") out.push(`Wind about ${e.windMps} m/s pushes smoke and knocks loose light props.`);
  if (e.lightningCover) out.push("Lightning: crews must move to safe cover. Stay away from open ground, trees and utility poles.");
  if (s.kind === "dust" || s.kind === "fog") out.push(`Visibility about ${e.visibilityM} m.`);
  if (s.kind === "ice" || s.kind === "snow") out.push(`Road grip is low. Driving pace is ${Math.round(e.drive * 100)} percent of dry.`);
  if (e.heatExposure) out.push("Heat on scene: rotate crews into shade or the truck, give water and watch for heat collapse.");
  if (e.coldExposure) out.push("Cold on scene: rotate crews into the truck's heat and watch for hypothermia.");
  if (e.calls.length) out.push(`Calls this weather brings: ${e.calls.join(", ")}.`);
  if (e.fireGrowX > 1) out.push(`Fires spread about ${e.fireGrowX} times faster and water is less effective in this weather.`);
  if (e.powerOutage >= 0.4) out.push("Power outages and downed lines are likely on this block.");
  if (e.buildingDamage >= 0.4) out.push("Building damage and storm debris are likely nearby.");
  if (e.rescue) out.push("Water rescue may be needed for people trapped by rising water.");
  out.push(s.advice);
  return out;
}

/** Crew exposure on scene over time. No body state is changed: this is a plain risk readout. */
export function exposureAt(kind, intensity, secondsOnScene, { sheltered = false } = {}) {
  const heat = kind === "heat", cold = kind === "cold" || kind === "snow" || kind === "ice";
  if ((!heat && !cold) || sheltered) return { kind: heat ? "heat" : cold ? "cold" : "none", minutes: 0, level: "low", text: "No heat or cold exposure while sheltered." };
  const mins = Math.max(0, Math.round(secondsOnScene / 60));
  const load = clamp(intensity, 0, 1) * mins;
  const level = load >= 40 ? "extreme" : load >= 20 ? "high" : load >= 8 ? "moderate" : "low";
  const text = heat
    ? `Heat exposure ${level}: ${mins} min on scene. Rotate crews into shade, give water and watch for heat collapse.`
    : `Cold exposure ${level}: ${mins} min on scene. Rotate crews into the truck and watch for hypothermia.`;
  return { kind: heat ? "heat" : "cold", minutes: mins, level, text };
}

/** A clear sentence for the call review: what the weather did to the call. */
export function weatherReviewLine(state, secondsOnScene = 0) {
  if (!state) return "";
  const e = exposureAt(state.kind, state.intensity, secondsOnScene);
  const bits = riskLines(state);
  const exposure = ["heat", "cold"].includes(e.kind) && e.level !== "low" ? ` ${e.text}` : "";
  return `The weather was ${state.name.toLowerCase()} (risk ${state.level}). ${bits[1]}${exposure}`;
}

/** Text for the weather HUD: what it is now, what is coming, how long it lasts. */
export function weatherReadout(state, { nextKind = null } = {}) {
  if (!state) return { now: "Clear", next: "Clear", left: "", lines: ["Clear", "Next: clear"] };
  const left = state.remainingS == null ? "" : `${Math.max(1, Math.ceil(state.remainingS / 60))} min left`;
  const next = nextKind ? (HAZARD_NAME[nextKind] ?? nextKind) : "unknown";
  const now = `${state.name}, risk ${state.level}${state.remainingS != null ? `, ${left}` : ""}`;
  return { now, next, left, lines: [now, `Next: ${next}`] };
}
