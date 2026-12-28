// Tests for src/campaign/clothing.js and its hooks in life.js (2026-11-30): starting clothes, the shop, the four stats,
// dirt and laundry, against the real wardrobe catalog (public/avatars/wardrobe/index.json).
//   node src/scripts/verifyClothing.mjs
import fs from "fs";
import { setClothingItems, catalog, pieceStats, wornStats, warmthMiss, buy, thriftRack, storeStock, STORE_STOCK, STARTER, NOT_SOLD, THRIFT_DIRT,
  THRIFT_PRICE, ONLINE_DAYS, DIRTY, starterWardrobe, previewWarmth, toggleWorn } from "../campaign/clothing.js";
import { newLife, advance, doActivity, YEAR_DAYS } from "../campaign/life.js";

const items = JSON.parse(fs.readFileSync(new URL("../../public/avatars/wardrobe/index.json", import.meta.url))).items;
setClothingItems(items);
let fails = 0; const ok = (c, m) => { console.log(c ? "PASS " : "FAIL ", m); if (!c) fails++; };
const setOf = (key) => catalog().find((s) => s.key === key);
const wear = (key) => Object.fromEntries(setOf(key).items.filter((it) => !it.id.includes("__inner")).map((it) => [it.slot, { id: it.id }]));
const own = (g, key, dirt = 0) => ({ ...g, life: { ...g.life, closet: { ...g.life.closet, ...Object.fromEntries(setOf(key).items.map((it) => [it.id, { dirt }])) } } });
const base = (day = 1, hour = 8) => ({ fatigue: 0, money: 500, reputation: 0, confidence: 10, level: "layperson",
  avatar: { sprite: "medic", wardrobe: starterWardrobe() }, life: { ...newLife("university"), day, hour, location: "home" } });

// starting clothes
const g0 = base();
ok(Object.keys(g0.life.closet).sort().join() === Object.values(STARTER).sort().join(), "a new life owns only underwear, a tee and jeans");
ok(g0.avatar.wardrobe.top.id === "loosetee:top" && g0.avatar.wardrobe.bottom.id === "loosetee:bottom", "and starts out wearing them");

// the shop
const cat = catalog();
ok(cat.length > 40 && cat.every((s) => !NOT_SOLD.has(s.key)), `the catalog sells ${cat.length} sets and no job uniforms`);
ok(!cat.some((s) => s.key === "emsuniform" || s.key === "scrubs"), "EMS uniforms and scrubs are issued by jobs, not sold");
const parka = setOf("parka");
const fullWorn = parka.items.filter((it) => !it.id.includes("__inner")).reduce((n, it) => n + pieceStats(it.id, it.slot).warmth, 0);
ok(Math.abs(fullWorn - 5) < 0.3, `wearing the whole set gives the set's warmth (parka: ${fullWorn.toFixed(1)} of 5)`);
const thrifty = buy(g0, parka, "thrift");
ok(thrifty.money === 500 - Math.round(parka.price * THRIFT_PRICE), `thrift costs ${Math.round(THRIFT_PRICE * 100)}% of new ($${500 - thrifty.money})`);
ok(parka.items.every((it) => thrifty.life.closet[it.id]?.dirt === THRIFT_DIRT), "thrift clothes come home needing a wash");
ok(buy({ ...g0, money: 5 }, parka, "mall").money === 5, "you cannot buy what you cannot afford");
const ordered = buy(g0, parka, "online");
ok(!ordered.life.closet[parka.items[0].id] && ordered.life.deliveries.length === 1, "an online order is not in the closet yet");
const later = advance(ordered, 24 * ONLINE_DAYS + 1);
ok(parka.items.every((it) => later.life.closet[it.id]) && later.life.deliveries.length === 0, `it arrives ${ONLINE_DAYS} days later`);
const shelves = Object.keys(STORE_STOCK).map((s) => storeStock(cat, s).map((x) => x.key));
ok(shelves.length === 3 && shelves.every((k) => k.length === 10), "each store sells ten outfits that exist in the art");
ok(new Set(shelves.flat()).size === 30, "no outfit is stocked by two stores");
ok(shelves.flat().every((k) => !k.startsWith("acc_") && !k.startsWith("legwear_")), "stores sell whole outfits, no accessories or legwear");
ok(storeStock(cat, "bikeshop").length === 0, "a shop that sells no clothes has none");
const r1 = thriftRack(cat, 1), r2 = thriftRack(cat, 5), r3 = thriftRack(cat, 8);
ok(r1.map((s) => s.key).join() === r2.map((s) => s.key).join() && r1.map((s) => s.key).join() !== r3.map((s) => s.key).join(),
  "the thrift rack stays the same all week and changes the next");

// warmth vs season
const winterDay = 3 * 28 + 1; ok(warmthMiss(wornStats(base(winterDay)).warmth, "Winter") < 0, "a tee and jeans are too cold for winter");
const coldG = base(winterDay), warmG = own({ ...base(winterDay), avatar: { sprite: "medic", wardrobe: { underwear: { id: STARTER.underwear }, ...wear("parka") } } }, "parka");
const coldAfter = advance(coldG, 6), warmAfter = advance(warmG, 6);
ok(coldAfter.life.mood < warmAfter.life.mood - 2, `six winter hours: mood ${coldAfter.life.mood.toFixed(1)} in a tee vs ${warmAfter.life.mood.toFixed(1)} in a parka`);
// fatigue is whole numbers, so compare the same tee across seasons over a long stretch
const teeWinter = advance(base(winterDay), 12).fatigue, teeSummer = advance(base(29), 12).fatigue;
ok(teeWinter > teeSummer, `being cold is more tiring (12 h in a tee: winter ${teeWinter} vs summer ${teeSummer})`);
ok(YEAR_DAYS > winterDay, "winter falls inside year one");

// regression: rounding fatigue every hour made stamina (and every other small multiplier) inert
const fit = { ...base(29), life: { ...base(29).life, stamina: 60 } }, unfit = { ...base(29), life: { ...base(29).life, stamina: 30 } };
const ff = advance(fit, 12).fatigue, fu = advance(unfit, 12).fatigue;
ok(fu > ff, `stamina changes how tiring waking hours are (12 h: stamina 30 -> ${fu}, stamina 60 -> ${ff})`);

// pair-only bottoms (legs below their own coat) come with their top and leave with it
{ const tw = (w, id) => toggleWorn(w, items.find((i) => i.id === id));
  const w1 = tw(starterWardrobe(), "parkaq:bottom");
  ok(w1.bottom?.id === "parkaq:bottom" && w1.top?.id === "parkaq:top", "wearing a coat's leg pieces puts on the coat too");
  const w2 = tw(w1, "loosetee:top");
  ok(w2.top?.id === "loosetee:top" && !w2.bottom, "swapping the coat for another top takes the leg pieces off");
  const w3 = tw(w1, "parkaq:top");
  ok(!w3.top && !w3.bottom, "taking the coat off takes the leg pieces off");
  const w4 = tw(starterWardrobe(), "croptee:bottom");
  ok(w4.bottom?.id === "croptee:bottom" && w4.top?.id === "loosetee:top", "ordinary bottoms are unchanged"); }

// comfort
const comfy = own({ ...base(30), avatar: { sprite: "medic", wardrobe: { underwear: { id: STARTER.underwear }, ...wear("workout") } } }, "workout");
const stiff = own({ ...base(30), avatar: { sprite: "medic", wardrobe: { underwear: { id: STARTER.underwear }, ...wear("gothlolita") } } }, "gothlolita");
const fc = doActivity({ ...comfy, life: { ...comfy.life, location: "library", hour: 10 } }, "study").fatigue;
const fs2 = doActivity({ ...stiff, life: { ...stiff.life, location: "library", hour: 10 } }, "study").fatigue;
ok(fc < fs2, `comfortable clothes make studying less tiring (fatigue ${fc.toFixed(1)} vs ${fs2.toFixed(1)})`);

// professionalism
const atStation = (g) => ({ ...g, life: { ...g.life, location: "station", hour: 10 } });
const sharp = atStation(own({ ...base(30), avatar: { sprite: "medic", wardrobe: { underwear: { id: STARTER.underwear }, ...wear("bizcasual") } } }, "bizcasual"));
const sloppy = atStation(own({ ...base(30), avatar: { sprite: "medic", wardrobe: { underwear: { id: STARTER.underwear }, ...wear("sportyshorts") } } }, "sportyshorts"));
const rs = doActivity(sharp, "checkRig").reputation, rp = doActivity(sloppy, "checkRig").reputation;
ok(rs > rp, `dressing professionally earns more reputation (${rs.toFixed(2)} vs ${rp.toFixed(2)})`);

// dirt and laundry
const day = advance(base(30), 16);
const dirt = day.life.closet["loosetee:top"].dirt;
ok(dirt > 20 && dirt < 30, `a full day's wear makes clothes dirtier (${dirt.toFixed(1)})`);
ok(day.life.closet["underwear:underwear"].dirt > 0 && (base(30).life.closet["loosetee:top"].dirt === 0), "only worn clothes get dirty");
const ran = doActivity({ ...base(30), life: { ...base(30).life, location: "park", hour: 9 } }, "run");
ok(ran.life.closet["loosetee:top"].dirt >= 25, "a run gets them sweaty");
const sharpDirty = own({ ...sharp }, "bizcasual", DIRTY + 5);
ok(wornStats(sharpDirty).pro < wornStats(sharp).pro && wornStats(sharpDirty).style < wornStats(sharp).style,
  "dirty clothes lose their professionalism and style");
const washed = doActivity({ ...ran, life: { ...ran.life, location: "home" } }, "laundry");
ok(Object.values(washed.life.closet).every((v) => v.dirt === 0) && washed.money === ran.money - 4, "laundry cleans everything for $4");

// previewWarmth
const parkaSet = setOf("parka");
const parkaOuter = parkaSet.items.find((it) => it.slot === "outer");
const previewOn = previewWarmth(g0, parkaOuter);
ok(previewOn.delta > 0, `putting on a warm outer piece gives positive delta (${previewOn.delta.toFixed(1)})`);

const gWearing = { ...g0, avatar: { ...g0.avatar, wardrobe: { ...g0.avatar.wardrobe, outer: { id: parkaOuter.id } } } };
const previewOff = previewWarmth(gWearing, parkaOuter);
ok(Math.abs(previewOff.delta - -previewOn.delta) < 0.01, `taking off gives the negative of putting on (${previewOff.delta.toFixed(1)} vs ${(-previewOn.delta).toFixed(1)})`);

// dress swap removes top and bottom: warmth with dress should equal dress+underwear only (top/bottom removed)
const dressSet = setOf("aodaibrocade");
const dressItem = dressSet.items.find((it) => it.slot === "dress");
const gTopBottom = { ...g0, avatar: { ...g0.avatar, wardrobe: { ...g0.avatar.wardrobe, top: { id: "loosetee:top" }, bottom: { id: "loosetee:bottom" } } } };
const dressPreview = previewWarmth(gTopBottom, dressItem);
// after putting on dress, top and bottom should be gone, so warmth = dress + underwear
const gDressOnly = { ...g0, avatar: { ...g0.avatar, wardrobe: { underwear: { id: STARTER.underwear }, dress: { id: dressItem.id } } } };
const expectedAfter = wornStats(gDressOnly).warmth;
ok(Math.abs(dressPreview.after - expectedAfter) < 0.01, `dress swap removes top/bottom: after=${dressPreview.after.toFixed(1)} expected=${expectedAfter.toFixed(1)}`);

// g is unchanged
const gBefore = { ...g0, avatar: { ...g0.avatar, wardrobe: { ...g0.avatar.wardrobe } } };
const wardrobeBefore = JSON.stringify(gBefore.avatar.wardrobe);
previewWarmth(gBefore, parkaOuter);
const wardrobeAfter = JSON.stringify(gBefore.avatar.wardrobe);
ok(wardrobeBefore === wardrobeAfter, "g is not mutated by previewWarmth");

// toggleWorn does not mutate its input wardrobe
const testWardrobe = { underwear: { id: "underwear:underwear" }, top: { id: "loosetee:top" }, bottom: { id: "loosetee:bottom" } };
const testWardrobeBefore = JSON.stringify(testWardrobe);
const testItem = { id: "parka:outer", slot: "outer" };
toggleWorn(testWardrobe, testItem);
const testWardrobeAfter = JSON.stringify(testWardrobe);
ok(testWardrobeBefore === testWardrobeAfter, "toggleWorn does not mutate input wardrobe");

// a dress replaces the coat too, and a coat can go back on over it
const coated = { underwear: { id: "underwear:underwear" }, outer: { id: parkaOuter.id } };
const dressed = toggleWorn(coated, dressItem);
ok(!dressed.outer && dressed.dress?.id === dressItem.id, "putting on a dress takes the outer layer off");
const coatBack = toggleWorn(dressed, parkaOuter);
ok(coatBack.outer?.id === parkaOuter.id && coatBack.dress?.id === dressItem.id, "a coat goes on over a dress");

console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
