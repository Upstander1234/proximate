// emergencyLights.js: plain numbers for the truck's emergency lights and headlights. No Babylon
// and no DOM, so the Node check reads the same levels the view uses.
//
// The red and blue roof lights only throw visible light at night. The headlights stay on at night
// or in poor weather; the beam cones and the wet-ground glare follow the weather cycle's own kind
// and wetness, which already settles after rain and dries over time.

const clamp01 = (x) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));

/** Weather kinds that read as falling water or snow. */
export const PRECIP_KINDS = new Set(["rain", "snow", "ice", "flood", "lightning"]);

export const EMERGENCY_LIGHT_MAX = 2.2;     // [A] Babylon PointLight intensity at full flash
export const EMERGENCY_LIGHT_RANGE = 19;    // [A] metres of throw on a wall or the road
export const HEADLIGHT_SPOT_MAX = 2.6;      // [A] Babylon SpotLight intensity at full dark
export const HEADLIGHT_SPOT_RANGE = 28;     // [A] metres of beam
export const HEADLIGHT_BEAM_ALPHA = 0.24;   // [A] additive cone opacity at full beam
export const HEADLIGHT_GLARE_ALPHA = 0.34;  // [A] wet-ground reflection opacity at full glare

/** The existing control head's flash pattern: one quad phase, lamp red or blue or both. */
export function flashPattern(t = 0) {
  const p = ((t * 1.25) % 1 + 1) % 1;
  if (p < 0.16) return { red: 1, blue: 0, both: 0 };
  if (p < 0.32) return { red: 0, blue: 1, both: 0 };
  if (p < 0.44) return { red: 1, blue: 1, both: 1 };
  return { red: 0, blue: 0, both: 0 };
}

/** Night factor for the roof lights: none in daylight, full once it is properly dark. */
export function emergencyNightFactor(darkness = 0) {
  return clamp01((clamp01(darkness) - 0.15) / 0.65);
}

/**
 * Levels for one frame. t is the control head's own clock so the scene flash matches the lamps.
 * darkness is 0 (day) to 1 (night). conditions is the weather view's own { kind, wet }.
 */
export function emergencyLightLevels({ t = 0, lightsOn = false, darkness = 0, conditions = {} } = {}) {
  const night = emergencyNightFactor(darkness);
  const pattern = lightsOn ? flashPattern(t) : { red: 0, blue: 0, both: 0 };
  const red = pattern.red * night;
  const blue = pattern.blue * night;
  const kind = String(conditions?.kind || "clear");
  const precip = PRECIP_KINDS.has(kind);
  const wet = clamp01(conditions?.wet ?? (precip ? 0.8 : 0));
  const rain = kind === "rain" || kind === "flood" || kind === "lightning";
  const dark = clamp01(darkness);
  const headlightsOn = dark > 0.25 || precip || wet > 0.25;
  const headlight = headlightsOn ? 0.35 + 0.65 * Math.max(dark, rain || precip ? 0.6 : 0) : 0;
  const beam = headlightsOn
    ? clamp01(rain || precip ? 0.62 + dark * 0.3 : 0.16 + dark * 0.22)
    : 0;
  const glare = headlightsOn ? clamp01(wet * (rain ? 0.9 : 0.65) * (0.55 + 0.45 * dark)) : 0;
  return {
    red, blue, night, pattern,
    emergencyIntensity: { red: red * EMERGENCY_LIGHT_MAX, blue: blue * EMERGENCY_LIGHT_MAX },
    headlightsOn, precip, wet, rain,
    headlight, beam, glare,
    spotIntensity: headlight * HEADLIGHT_SPOT_MAX,
    beamAlpha: beam * HEADLIGHT_BEAM_ALPHA,
    glareAlpha: glare * HEADLIGHT_GLARE_ALPHA,
  };
}
