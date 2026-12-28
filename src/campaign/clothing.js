// Off-duty clothing for Zero-To-Hero's open week (2026-11-30): what the player owns, what it does, and how it gets
// dirty. Pure functions over g; the art is the illustrated wardrobe (public/avatars/wardrobe/index.json), worn through
// g.avatar.wardrobe. Feminine character only for now (the masculine sprite has no wardrobe art yet).
//
// Four stats per outfit, owner-chosen (Warmth, Comfort, Professionalism, Style). Each stat is for the WHOLE outfit; a
// piece carries a share of it by slot weight, so the full set gives the full numbers and mixing pieces gives partial
// sums. What they do:
//   warmth: matched against the season (SEASON_WARMTH). Each point outside the comfortable band costs mood every awake
//           hour, and being cold makes everything more tiring.
//   comfort: scales fatigue gained while awake and from activities (FATIGUE_PER_COMFORT per point).
//   professionalism: scales reputation gained from activities (REP_PER_PRO per point; negative values cut it).
//   style: scales confidence gains and adds mood to social activities.
// Clothes get dirty while worn (more from workouts); dirty pieces lose their style and professionalism and a very
// dirty outfit costs mood. Laundry at home cleans everything you own. Job uniforms are issued by each job, not sold.

export const SEASON_WARMTH = { Spring: [1, 3], Summer: [0, 1.5], Fall: [1.5, 3.5], Winter: [3, 6] };
export const MOOD_PER_WARMTH_MISS = 0.2;   // per point outside the band, per awake hour
export const COLD_TIRE = 0.05;             // fatigue multiplier per point too cold
export const FATIGUE_PER_COMFORT = 0.04;   // 2 comfort = 8% less fatigue
export const REP_PER_PRO = 0.15;
export const CONF_PER_STYLE = 0.08;
export const SOCIAL_MOOD_PER_STYLE = 0.5;
export const DIRT_PER_HOUR = 1.5;          // a full day's wear (16 h) = 24
export const DIRT_WORKOUT = 25;            // extra per workout (lift, run)
export const DIRTY = 60;                   // at or above: the piece looks dirty (no style or professionalism, -1 each)
export const FILTHY = 85;                  // at or above: costs mood every hour you wear it
export const LAUNDRY = { hours: 2, cost: 4 };
export const THRIFT_PRICE = 0.4, THRIFT_DIRT = 45, THRIFT_STOCK = 10;
export const ONLINE_SHIPPING = 6, ONLINE_DAYS = 2;

// [warmth, comfort, professionalism, style, price new] for a whole outfit
const T = {
  aodaibrocade: [2, 0, 2, 4, 90], aodaifloral: [2, 0, 1, 3, 70], aodaipink: [2, 0, 1, 3, 70],
  baggyshirt: [2, 2, 0, 1, 35], bardot: [1, 1, -1, 3, 45], bikini: [0, 1, -3, 2, 30],
  bizcasual: [2, 1, 3, 2, 80], blazer: [3, 0, 3, 3, 95], blazerdress: [2, -1, 3, 3, 110], blazerskirt: [2, -1, 3, 3, 100],
  breton: [2, 1, 1, 2, 40], cheongsam: [1, -1, 1, 4, 90], cheongsampink: [1, -1, 1, 4, 90],
  croptee: [1, 1, -1, 2, 30], date: [1, 0, 0, 4, 80], deepvtee: [1, 1, -1, 2, 30], denimmini: [1, 0, -1, 2, 45],
  denimpinafore: [2, 1, 0, 3, 55], denimskirt: [2, 1, 0, 2, 45], denimskirt2: [1, 1, 0, 2, 45], dungarees: [2, 2, 0, 2, 50],
  elegant: [2, -1, 2, 4, 120], fitsweater: [3, 1, 1, 2, 55], flannel: [3, 2, 0, 1, 45], flaredskirt: [1, 1, 0, 3, 50],
  floralwrapq: [1, 1, 0, 3, 55], frillydress: [1, 0, 0, 3, 70], gothicdress: [2, -1, -1, 4, 90], gothlolita: [2, -2, -2, 4, 110],
  gothstreet: [2, 0, -2, 3, 70], greenwrap: [1, 1, 1, 3, 60], halterdress: [0, 0, -1, 3, 60], hoodie: [3, 2, -1, 1, 40],
  jogging: [2, 2, -2, 0, 35], leather: [3, -1, 0, 4, 140], loosetee: [1, 2, 0, 0, 25], pajamas: [2, 2, -3, 0, 30],
  pajamasbraid: [2, 2, -3, 0, 30], parka: [5, 1, 0, 1, 120], parkaq: [5, 1, 0, 1, 120], pencilskirt: [1, -1, 3, 3, 70],
  pinkdress: [1, 0, 0, 3, 65], pleatskirt: [1, 1, 0, 2, 45], polkadress: [1, 0, 0, 3, 60], raincoat: [3, 1, 0, 1, 60],
  raincoatq: [3, 1, 0, 1, 60], rave: [0, 0, -3, 4, 60], shouldertop: [1, 1, 0, 3, 40], sleevelessturtle: [1, 1, 1, 3, 45],
  sportsset: [0, 2, -3, 1, 40], sportyshorts: [0, 2, -2, 1, 35], sportyskirt: [1, 2, -1, 2, 40], sweater: [3, 2, 1, 1, 50],
  tankcargoq: [1, 2, -1, 1, 40], tattoodenim: [1, 1, -1, 3, 50], teedress: [1, 2, 0, 1, 35], teeshorts: [0, 2, -1, 1, 30],
  tornshorts: [0, 1, -2, 2, 35], tshirtjeans: [1, 2, 0, 1, 35], volleyball: [0, 2, -3, 1, 40], workout: [1, 2, -2, 1, 40],
  workshirt: [2, 1, 1, 1, 45], wrapskirt: [1, 1, 1, 3, 50], yukata: [1, 0, 0, 4, 90],
  // accessories and legwear (sold one at a time)
  acc_bracelets: [0, 0, 0, 1, 12], acc_chainbelt: [0, 0, -1, 1, 18], acc_fannypack: [0, 1, -1, 0, 15], acc_goggles: [0, 0, -1, 1, 15],
  acc_gothchoker: [0, 0, -1, 2, 16], acc_hairclips: [0, 0, 0, 1, 8], acc_hoops: [0, 0, 0, 1, 20], acc_leatherbelt: [0, 0, 1, 1, 22],
  acc_navelring: [0, 0, -1, 1, 15], acc_pendant: [0, 0, 1, 1, 30], acc_plugs: [0, 0, -1, 1, 15], acc_rectglasses: [0, 0, 1, 1, 60],
  acc_roundglasses: [0, 0, 1, 1, 60], acc_scarf: [1, 0, 0, 1, 18], acc_silverbracelet: [0, 0, 1, 1, 35], acc_studs: [0, 0, 0, 1, 15],
  acc_watch: [0, 0, 1, 1, 45], legwear_bikeshorts: [0, 1, -1, 0, 15], legwear_fishnets: [0, -1, -2, 2, 12],
  legwear_garter: [0, -1, -2, 1, 10], legwear_thighhighs: [0, 0, -1, 2, 12], legwear_tights: [1, 0, 0, 1, 10],
};
// job-issued (uniforms, duty gear) or the bare body: never sold
export const NOT_SOLD = new Set(["underwear", "chefedit", "doctor", "doctorq", "emsclassb", "emscrop", "emsuniform", "flight", "flightsuit",
  "hivis", "lifeguard", "lifeguardjacket", "nurse", "patrolq", "police_long", "scrubs", "scrubshijab", "scrubsprint", "scrubsteal",
  "turnoutq", "wildland", "acc_dutybelt", "acc_glowbands", "acc_lanyard", "acc_patrolcap", "acc_stethoscope", "acc_whistle"]);
const WEIGHT = { outer: 2, dress: 2, top: 1, bottom: 1, legwear: 1, underwear: 0 };
const STAT_KEYS = ["warmth", "comfort", "pro", "style"];
// The wardrobe index is fetched by the browser (sprite.js loadWardrobe); LifeHub hands its items here so this module
// stays pure. Until then (or in node) the list is empty and every piece counts as 0.
let ITEMS = [];
export const setClothingItems = (list) => { ITEMS = list || []; };
export const clothingItems = () => ITEMS;

/** outfit key of an item id: "flannel__inner:top" -> "flannel", "underwear__acc_scarf:acc_neck" -> "acc_scarf" */
export function outfitKey(id) {
  const o = String(id).split(":")[0];
  return o.startsWith("underwear__") ? o.slice("underwear__".length) : o.split("__")[0];
}
export const STARTER = { underwear: "underwear:underwear", top: "loosetee:top", bottom: "loosetee:bottom" };
export const starterCloset = () => Object.fromEntries(Object.values(STARTER).map((id) => [id, { dirt: 0 }]));
export const starterWardrobe = () => ({ underwear: { id: STARTER.underwear }, top: { id: STARTER.top }, bottom: { id: STARTER.bottom } });

/** Sets for sale, built from the wardrobe index items ({id, slot, label, outfit, variantOf}). */
export function catalog(items = ITEMS) {
  const sets = new Map();
  for (const it of items) {
    const key = outfitKey(it.id); if (NOT_SOLD.has(key) || !T[key]) continue;
    const s = sets.get(key) ?? { key, label: it.variantOf ? null : it.label, items: [], stats: T[key] };
    s.items.push(it); if (!s.label && !it.variantOf) s.label = it.label; sets.set(key, s);
  }
  return [...sets.values()].map((s) => ({ ...s, label: s.label ?? s.items[0].label, price: s.stats[4] }))
    .sort((a, b) => a.price - b.price || a.label.localeCompare(b.label));
}

/** One piece's share of its outfit's stats. items: the full index (to find the piece's siblings). */
export function pieceStats(id, slot, items = ITEMS) {
  const key = outfitKey(id), t = T[key]; if (!t) return { warmth: 0, comfort: 0, pro: 0, style: 0 };
  // "__inner" pieces are alternate cuts of the set's own top/bottom (worn under the outer layer), not extra pieces:
  // leave them out of the total so the full set still sums to the set's stats (parka summed to 3.5 of 5 before)
  const sib = items.filter((it) => outfitKey(it.id) === key && !it.id.includes("__inner"));
  const total = sib.reduce((n, it) => n + (WEIGHT[it.slot] ?? 1), 0) || 1, w = (WEIGHT[slot] ?? 1) / total;
  return Object.fromEntries(STAT_KEYS.map((k, i) => [k, Math.round(t[i] * w * 10) / 10]));
}

/** Stats of what is being worn now (g.avatar.wardrobe), with dirt applied. */
export function wornStats(g, items = ITEMS) {
  const w = g.avatar?.wardrobe; const out = { warmth: 0, comfort: 0, pro: 0, style: 0, dirtiest: 0 };
  if (!w) return out;
  for (const [slot, v] of Object.entries(w)) {
    if (!v?.id) continue; const p = pieceStats(v.id, slot, items); const dirt = g.life?.closet?.[v.id]?.dirt ?? 0;
    out.warmth += p.warmth; out.comfort += p.comfort;
    if (dirt >= DIRTY && slot !== "underwear") { out.pro -= 1; out.style -= 1; } else { out.pro += p.pro; out.style += p.style; }
    out.dirtiest = Math.max(out.dirtiest, dirt);
  }
  for (const k of STAT_KEYS) out[k] = Math.round(out[k] * 10) / 10;
  return out;
}

/** Points outside the season's comfortable warmth band: negative = too cold, positive = too warm. */
export function warmthMiss(warmth, season) {
  const [lo, hi] = SEASON_WARMTH[season] ?? [1, 3];
  return warmth < lo ? warmth - lo : warmth > hi ? warmth - hi : 0;
}

/** Add dirt to every worn piece; returns a new closet. */
export function soil(closet, wardrobe, amount) {
  if (!closet || !wardrobe) return closet;
  // negative or non-finite amount leaves dirt unchanged
  if (amount < 0 || !Number.isFinite(amount)) return closet;
  const c = { ...closet };
  for (const v of Object.values(wardrobe)) if (v?.id && c[v.id]) c[v.id] = { ...c[v.id], dirt: Math.min(100, c[v.id].dirt + amount) };
  return c;
}
export const launder = (closet) => {
  if (closet == null) return closet;
  return Object.fromEntries(Object.entries(closet).map(([id, v]) => [id, { ...v, dirt: 0 }]));
};

/** Buy a set (or accessory) by key; source "mall" | "thrift" | "online". Returns the new g, or g unchanged if unaffordable. */
export function buy(g, set, source) {
  if (source !== "mall" && source !== "thrift" && source !== "online") return g;
  const price = source === "thrift" ? Math.round(set.price * THRIFT_PRICE) : set.price + (source === "online" ? ONLINE_SHIPPING : 0);
  if ((g.money ?? 0) < price) return g;
  const life = { ...g.life, closet: { ...(g.life.closet || {}) } };
  const dirt = source === "thrift" ? THRIFT_DIRT : 0;
  if (source === "online") life.deliveries = [...(life.deliveries || []), { day: life.day + ONLINE_DAYS, ids: set.items.map((it) => it.id), label: set.label }];
  else for (const it of set.items) life.closet[it.id] = { dirt };
  life.log = [...(life.log || []), { day: life.day, hour: life.hour, text: source === "online" ? `Ordered ${set.label} online ($${price}). It arrives in ${ONLINE_DAYS} days.`
    : `Bought ${set.label} for $${price}${source === "thrift" ? " (secondhand; wash it first)" : ""}.` }];
  return { ...g, money: g.money - price, life };
}

/** Online orders that have arrived by life.day move into the closet. */
export function receiveDeliveries(life) {
  const due = (life.deliveries || []).filter((d) => d.day <= life.day); if (!due.length) return life;
  const closet = { ...(life.closet || {}) };
  for (const d of due) for (const id of d.ids) closet[id] = { dirt: 0 };
  return { ...life, closet, deliveries: life.deliveries.filter((d) => d.day > life.day),
    log: [...(life.log || []), ...due.map((d) => ({ day: life.day, hour: life.hour, text: `A package arrived: ${d.label}.` }))] };
}

/** This week's thrift-store rack: a seeded pick of sets, so it changes weekly and is the same all week. */
export function thriftRack(sets, day) {
  let seed = Math.floor((day - 1) / 7) * 2654435761 >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return [...sets].map((s) => [rnd(), s]).sort((a, b) => a[0] - b[0]).slice(0, THRIFT_STOCK).map(([, s]) => s);
}

// What each store carries: whole outfits only, ten per store, none shared. Picked 2026-12-14 from in-game renders as the
// ones with the fewest visible art defects. Other sets stay in the catalog, so clothes already owned still work.
export const STORE_STOCK = {
  thrift: ["shouldertop", "hoodie", "tshirtjeans", "breton", "sweater", "baggyshirt", "croptee", "tankcargoq", "teedress", "deepvtee"],
  mall: ["bizcasual", "blazer", "pencilskirt", "fitsweater", "sleevelessturtle", "pleatskirt", "pinkdress", "polkadress", "halterdress", "raincoat"],
  online: ["gothicdress", "gothlolita", "gothstreet", "greenwrap", "floralwrapq", "cheongsam", "flannel", "bardot", "parkaq", "frillydress"],
};
/** The sets a store sells, in catalog (price) order. */
export const storeStock = (sets, source) => sets.filter((s) => STORE_STOCK[source]?.includes(s.key));

/** Toggle a piece in the wardrobe, returning a NEW wardrobe object (no mutation).
 *  Rules: if the exact piece is worn in its slot it comes off; otherwise it goes on.
 *  Putting on a dress removes top, bottom and the outer layer (a coat or jacket can go back on over it);
 *  putting on top or bottom removes dress.
 *  Underwear is always kept.
 */
// Bottoms that are only the legs visible below their own coat or jacket (the rest of the garment is the top): worn with anything
// else they leave stray leg pieces, so they come with their top and go when it goes.
export const PAIR_BOTTOMS = { "doctor:bottom": "doctor:top", "doctorq:bottom": "doctorq:top", "parkaq:bottom": "parkaq:top",
  "raincoatq:bottom": "raincoatq:top", "lifeguardjacket:bottom": "lifeguardjacket:top" };
export function toggleWorn(wardrobe, item) {
  const w = { ...wardrobe };
  const slot = item.slot;
  const finish = (x) => { const bt = x.bottom?.id; if (bt && PAIR_BOTTOMS[bt] && x.top?.id !== PAIR_BOTTOMS[bt]) delete x.bottom; if (!x.underwear) x.underwear = { id: "underwear:underwear" }; return x; };
  if (PAIR_BOTTOMS[item.id] && w[slot]?.id !== item.id) {
    w.bottom = { id: item.id }; w.top = { id: PAIR_BOTTOMS[item.id] }; delete w.dress; return finish(w);
  }

  if (w[slot]?.id === item.id) {
    delete w[slot];
  } else {
    w[slot] = { id: item.id };
    if (slot === "dress") {
      delete w.top;
      delete w.bottom;
      delete w.outer;
    }
    if (slot === "top" || slot === "bottom") {
      delete w.dress;
    }
  }
  return finish(w);
}

/** Preview how total warmth would change if the given piece were toggled.
 *  item: { id, slot } — a wardrobe piece from the catalog.
 *  items: the full clothing index (defaults to ITEMS).
 *  Returns { now, after, delta } where delta = after - now.
 *  Does not mutate g. Reuses wornStats for the math.
 */
export function previewWarmth(g, item, items = ITEMS) {
  const now = wornStats(g, items).warmth;

  // check if item.id is in items by matching outfitKey
  const itemKey = outfitKey(item.id);
  const found = items.some((it) => outfitKey(it.id) === itemKey);
  if (!found) return { now, after: now, delta: 0 };

  const wardrobe = toggleWorn(g.avatar?.wardrobe || { underwear: { id: "underwear:underwear" } }, item);
  const after = wornStats({ ...g, avatar: { ...g.avatar, wardrobe } }, items).warmth;
  return { now, after, delta: after - now };
}
