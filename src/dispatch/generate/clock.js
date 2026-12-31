// clock.js: how the hour of the day changes a city: how many calls come in, what they are about,
// where the people are and how slow the roads are. Plain numbers, no imports.
// [A] approximates published US patterns; [G] is a gameplay choice with no anchor.

// [A] EMS call volume by hour, relative to the daily mean: lowest about 4-5 am, a broad plateau
// from late morning to early evening.
const VOLUME = [0.75, 0.66, 0.6, 0.52, 0.5, 0.54, 0.66, 0.85, 1.05, 1.2, 1.3, 1.34,
  1.36, 1.33, 1.3, 1.3, 1.32, 1.34, 1.3, 1.23, 1.15, 1.07, 0.97, 0.86];

const wrap = (h) => ((h % 24) + 24) % 24;

/** A 24-entry table read at a fractional hour. */
const at = (table, hour) => {
  const h = wrap(hour), i = Math.floor(h), f = h - i;
  return table[i] * (1 - f) + table[(i + 1) % 24] * f;
};

export const volumeAt = (hour) => at(VOLUME, hour);

/** 0 in the small hours, 1 in the working day: how far people have moved to where they work. */
export const daytimeAt = (hour) => {
  const h = wrap(hour);
  if (h < 6 || h >= 20) return 0;
  if (h < 9) return (h - 6) / 3;
  if (h < 16) return 1;
  return (20 - h) / 4;
};

const inHours = (hour, from, to) => {
  const h = wrap(hour);
  return from <= to ? h >= from && h < to : h >= from || h < to;
};

// [G] The hours when a nature is more (or less) common than usual, over the overall volume.
const NATURE_HOURS = {
  overdose: [[20, 4, 1.8], [6, 12, 0.6]],
  alcohol: [[21, 3, 2.5], [6, 14, 0.4]],
  assault: [[21, 3, 2.2], [6, 13, 0.4]],
  mvc: [[7, 9, 1.7], [16, 19, 1.7], [1, 5, 0.7]],
  fall: [[6, 11, 1.4]],
  cardiac: [[6, 11, 1.3]],
  drowning: [[11, 18, 2], [21, 8, 0.1]],
  environment: [[11, 17, 1.6]],
  transfer: [[8, 17, 1.8], [23, 6, 0.3]],
  psych: [[18, 2, 1.3]],
};

export const natureAt = (nature, hour) => {
  const row = (NATURE_HOURS[nature] ?? []).find(([a, b]) => inHours(hour, a, b));
  return row ? row[2] : 1;
};

// [G] How full each kind of place is by hour, 0..1. Read as a weight, not a head count.
const OCCUPIED = {
  home: [[22, 7, 1], [7, 9, 0.75], [9, 16, 0.45], [16, 22, 0.8]],
  dorm: [[23, 8, 1], [8, 18, 0.35], [18, 23, 0.8]],
  work: [[9, 17, 1], [7, 9, 0.5], [17, 20, 0.3], [20, 7, 0.04]],
  industrial: [[6, 16, 1], [16, 22, 0.5], [22, 6, 0.15]],
  store: [[9, 21, 1], [7, 9, 0.4], [21, 23, 0.4], [23, 7, 0.05]],
  restaurant: [[11, 14, 1], [17, 22, 1], [7, 11, 0.4], [14, 17, 0.4], [22, 7, 0.05]],
  bar: [[21, 2, 1], [16, 21, 0.5], [2, 16, 0.03]],
  school: [[8, 15, 1], [15, 18, 0.25], [18, 8, 0.01]],
  campus: [[9, 17, 1], [17, 23, 0.45], [23, 9, 0.1]],
  gym: [[6, 9, 1], [17, 21, 1], [9, 17, 0.4], [21, 6, 0.05]],
  park: [[10, 19, 1], [6, 10, 0.5], [19, 22, 0.3], [22, 6, 0.03]],
  beach: [[10, 18, 1], [6, 10, 0.3], [18, 21, 0.4], [21, 6, 0.02]],
  pharmacy: [[9, 19, 1], [19, 22, 0.4], [22, 9, 0.02]],
  clinic: [[8, 18, 1], [18, 8, 0.02]],
  farm: [[6, 17, 1], [17, 6, 0.1]],
  street: [[7, 9, 1], [16, 19, 1], [9, 16, 0.7], [19, 24, 0.6], [0, 7, 0.2]],
};

export const occupiedAt = (tag, hour) => {
  const row = (OCCUPIED[tag] ?? []).find(([a, b]) => inHours(hour, a, b));
  return row ? row[2] : 1;
};

// [A] Peak-hour urban travel takes roughly 1.3 to 1.6 times the free-flow time.
const TRAFFIC = [1, 1, 1, 1, 1, 1.05, 1.2, 1.45, 1.5, 1.25, 1.18, 1.2,
  1.25, 1.22, 1.25, 1.35, 1.5, 1.55, 1.45, 1.25, 1.15, 1.1, 1.05, 1];
// [G] Weather slows the drive; the kinds are sim3d/render/weatherTable.js's.
const WEATHER_SLOW = { rain: 1.15, fog: 1.2, snow: 1.5, heat: 1.05, ice: 1.6, flood: 1.8, wind: 1.25, cold: 1.3, lightning: 1.3, dust: 1.4 };

/** Free-flow travel time is multiplied by this. */
export const trafficAt = (hour, weather = "clear") => at(TRAFFIC, hour) * (WEATHER_SLOW[weather] ?? 1);
