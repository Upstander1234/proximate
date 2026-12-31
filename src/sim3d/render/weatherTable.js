// weatherTable.js: what each kind of weather does, as plain data (no engine here, so another
// front end or a mod can read it). The kinds are the 2D game's.
// sun, env: the light's share of a clear day's. overcast: how far the sky goes to flat gray.
// fog: haze density per meter (1.7 / density is about how far you can see). grip: tire friction
// against a dry road (wet asphalt, packed snow and ice are well below dry). drive: the pace a
// sensible driver keeps. falls: what comes down. All values [G].
// ice: a glazed road (freezing fog or rain, snow packed down, see weatherCycle.js): a quarter of
// dry grip, half of packed snow's, and nothing falls from the sky.
export const WEATHER = {
  clear: { sun: 1, env: 1, overcast: 0, fog: 0.0012, grip: 1, drive: 1, falls: null },
  rain: { sun: 0.25, env: 0.75, overcast: 0.8, fog: 0.004, grip: 0.7, drive: 0.85, falls: "rain" },
  fog: { sun: 0.3, env: 0.8, overcast: 0.9, fog: 0.014, grip: 0.9, drive: 0.7, falls: null },
  snow: { sun: 0.4, env: 0.9, overcast: 0.85, fog: 0.006, grip: 0.5, drive: 0.65, falls: "snow" },
  heat: { sun: 1.15, env: 1.05, overcast: 0, fog: 0.0022, grip: 1, drive: 1, falls: null, haze: [1.08, 1.0, 0.86] },
  ice: { sun: 0.45, env: 0.9, overcast: 0.7, fog: 0.005, grip: 0.25, drive: 0.5, falls: null },
  // [G] Extreme weather beyond rain and fog. The hazard rules live in src/weather/hazards.js.
  flood: { sun: 0.3, env: 0.75, overcast: 0.85, fog: 0.005, grip: 0.55, drive: 0.55, falls: "rain" },
  wind: { sun: 0.75, env: 0.95, overcast: 0.25, fog: 0.003, grip: 0.9, drive: 0.8, falls: "dust" },
  cold: { sun: 0.6, env: 0.9, overcast: 0.35, fog: 0.004, grip: 0.65, drive: 0.7, falls: null },
  lightning: { sun: 0.25, env: 0.65, overcast: 0.95, fog: 0.007, grip: 0.65, drive: 0.7, falls: "rain" },
  dust: { sun: 0.45, env: 0.75, overcast: 0.6, fog: 0.022, grip: 0.8, drive: 0.6, falls: "dust", haze: [1.06, 0.98, 0.82] },
};
export const weatherOf = (kind) => WEATHER[kind] ?? WEATHER.clear;

/** Where rain or snow is drawn round the listener. room: audio/rooms.js's kind for where they are. */
export function fallAround(room) {
  if (room === "open" || room === "street") return { from: 0.8, to: 22 };
  if (room === "cab" || room === "box") return { from: 4.5, to: 24 }; // outside the truck, not in it
  return null; // indoors, or under a canopy
}
