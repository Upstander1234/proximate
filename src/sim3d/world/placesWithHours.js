// placesWithHours.js: homes and shops that keep hours, from the existing city code and clock.
// Pure: no Babylon, no DOM, no physiology. A building is classed from its city map record (type,
// kind, use, name). Homes go dark late at night, shops open or shut by their own use and clock,
// and school streets carry a pickup crowd at the school clock times.
export const NIGHT_START_HOUR = 21;
export const NIGHT_END_HOUR = 6;
export const SCHOOL_OPEN_HOUR = 7.5;
export const SCHOOL_CLOSE_HOUR = 16.5;
export const SCHOOL_PICKUP_WINDOWS = Object.freeze([[7.5, 8.75], [14.75, 16]]);
export const SCHOOL_NEAR_M = 220;

const norm = (hour) => ((Number(hour) % 24) + 24) % 24;
const inWindow = (h, [start, end]) => (start < end ? h >= start && h < end : h >= start || h < end);
const low = (x) => String(x ?? "").toLowerCase();

/** City code to a broad place kind: school, home, shop or other. */
export function placeKindOf(rec = {}) {
  const type = low(rec.type), kind = low(rec.kind), use = low(rec.use), name = low(rec.name);
  if (type === "school" || type === "university" || /school|college|university|academy/.test(kind)) return "school";
  if (["house", "apartment", "condo"].includes(type) || /dormitor|single room occupancy|apartment|house|condo/.test(kind)) return "home";
  if (["business", "skyscraper", "store", "shop", "restaurant", "cafe", "bar", "pharmacy", "office", "retail", "market", "bank"].includes(type)
    || rec.interior === "restaurant" || rec.interior === "office"
    || /shop|store|restaurant|grill|diner|cafe|coffee|bar|bakery|pharmacy|market|grocery|retail|office|bank/.test(`${type} ${kind} ${use} ${name}`)) return "shop";
  return "other";
}

/** Clock hours a shop is open, from its use. close may pass 24 for a place open past midnight. */
export function shopHoursFor(rec = {}) {
  const u = `${low(rec.use)} ${low(rec.kind)} ${low(rec.name)}`;
  if (/bar|nightclub|pub|karaoke/.test(u)) return { open: 16, close: 26 };
  if (/restaurant|grill|diner/.test(u)) return { open: 7, close: 23 };
  if (/cafe|coffee|bakery/.test(u)) return { open: 6, close: 20 };
  if (/convenience|gas station/.test(u)) return { open: 6, close: 24 };
  if (/pharmacy|drugstore/.test(u)) return { open: 8, close: 21 };
  if (/office|insurance|bank/.test(u)) return { open: 8, close: 17 };
  return { open: 8, close: 20 };
}

export function isNightHour(hour) {
  const h = norm(hour);
  return h >= NIGHT_START_HOUR || h < NIGHT_END_HOUR;
}

export function isShopOpenAt(rec, hour) {
  if (placeKindOf(rec) !== "shop") return false;
  const h = norm(hour), { open, close } = shopHoursFor(rec);
  return inWindow(h, [open, close]);
}

export function schoolOpenAt(hour) {
  return norm(hour) >= SCHOOL_OPEN_HOUR && norm(hour) < SCHOOL_CLOSE_HOUR;
}

export function schoolPickupAt(hour) {
  const h = norm(hour);
  return SCHOOL_PICKUP_WINDOWS.some((w) => inWindow(h, w));
}

/** Homes are lit on some evenings and dark late at night, when everybody is asleep. */
export function homeLitAt(rec, hour) {
  const h = norm(hour);
  if (h >= 18 && h < NIGHT_START_HOUR) {
    let x = 2166136261 >>> 0;
    for (const ch of String(rec.id ?? rec.name ?? "home")) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0;
    return x % 100 < 60;
  }
  return false;
}

/** What a building looks like at an hour: open, shut and dark, plus a warm window when lit. */
export function placeHoursAt(rec, hour) {
  const h = norm(hour), kind = placeKindOf(rec), night = isNightHour(h);
  if (kind === "home") {
    const lit = homeLitAt(rec, h);
    return { kind, night, open: false, closed: false, lit, dark: night && !lit, pickup: false };
  }
  if (kind === "shop") {
    const open = isShopOpenAt(rec, h);
    return { kind, night, open, closed: !open, lit: open && night, dark: night && !open, pickup: false,
      hours: shopHoursFor(rec) };
  }
  if (kind === "school") {
    const open = schoolOpenAt(h);
    return { kind, night, open, closed: !open, lit: false, dark: night, pickup: schoolPickupAt(h) };
  }
  return { kind, night, open: false, closed: false, lit: false, dark: false, pickup: false };
}

/** True when a city building of kind school stands within radius of a map point. */
export function nearSchoolAt(buildings = [], point = null, radius = SCHOOL_NEAR_M) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
  return buildings.some((b) => {
    if (placeKindOf(b) !== "school" || !b.pos) return false;
    return Math.hypot(b.pos.x - point.x, b.pos.y - point.y) <= radius;
  });
}

/** How many passers-by a call gets: a school pickup near a school fills the street. */
export function crowdCountFor(baseCount, { hour = 12, nearSchool = false } = {}) {
  const base = Math.max(0, Math.round(Number(baseCount) || 0));
  const pickup = schoolPickupAt(hour) && !!nearSchool;
  const multiplier = pickup ? 1.85 : schoolPickupAt(hour) ? 1.1 : 1;
  return { count: Math.round(base * multiplier), multiplier, pickup };
}
