// Life-sim content pack verification: dating
// Run: node src/scripts/verifyPack_dating.mjs
// Imports ONLY the pack; never depends on life.js merging the pack.

import pack, {
  emptyDatingState,
  adultContentFlag,
  pregnancyScareActive,
  backgroundFlags,
  status,
  datingOf,
} from "../campaign/content/dating.js";

const se = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log(`PASS  ${msg}`); } else { fail++; console.log(`FAIL  ${msg}`); } };

// ---------- Seeded rng ----------
let seed = 0x12345678;
const rng = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};

// ---------- Base g (mirrors verifyLifeLoop.mjs base) ----------
const base = (o = {}) => ({
  level: "layperson", fatigue: 10, money: 250, reputation: 0, morale: 50,
  fitness: 10, knowledge: 10, confidence: 10, ambition: 10,
  life: { day: 1, hour: 7, location: "home", satiety: 70, mood: 60, ...(o.life || {}) },
  ...o,
});

const withDating = (g, dating) => ({ ...g, life: { ...g.life, dating } });

// ---------- 1. Pack id ----------
ok(pack.id === "dating", "pack id is dating");

// ---------- 2. Every activity place exists in pack locations or life.js places ----------
const lifePlaces = new Set([
  "home","station","library","gym","diner","park","arena","dispatch","hospital",
  "crosswind","ems4","lecture","college","rescue","thrift","mall","coffee","grocery",
  "bar","dealership","bikeshop",
]);
const packPlaces = new Set(Object.keys(pack.locations || {}));
let allPlacesOk = true;
for (const a of pack.activities) {
  for (const p of a.at) {
    if (!(packPlaces.has(p) || lifePlaces.has(p))) { allPlacesOk = false; console.log(`  missing place: ${a.id}->${p}`); }
  }
}
ok(allPlacesOk, "every activity place exists in pack or life.js");

// ---------- 3. Every new place has geo; every geo entry is a location ----------
ok(
  Object.keys(pack.locations).every((p) => pack.geo && pack.geo[p]),
  "every pack location has geo",
);
ok(
  Object.keys(pack.geo).every((p) => pack.locations[p]),
  "every geo entry is a location",
);

// ---------- 4. Hooks: pure (do not mutate input) and tolerate missing dating key ----------
const gNoDating = base();
const inputSnapshot = structuredClone(gNoDating);
pack.hooks.hour(gNoDating, rng);
ok(se(gNoDating, inputSnapshot), "hour hook does not mutate input");

pack.hooks.day(gNoDating, rng);
ok(se(gNoDating, inputSnapshot), "day hook does not mutate input");
const dayOut = pack.hooks.day(base(), rng);
ok(dayOut.life.dating !== undefined, "day hook tolerates missing dating key");

const gNoDating2 = base();
pack.hooks.week(gNoDating2, rng);
ok(se(gNoDating2, inputSnapshot), "week hook does not mutate input");
const weekOut = pack.hooks.week(base(), rng);
ok(weekOut.life.dating !== undefined, "week hook tolerates missing dating key");

pack.hooks.callDone(gNoDating, rng);
ok(se(gNoDating, inputSnapshot), "callDone hook does not mutate input");
pack.hooks.shiftDone(gNoDating, rng);
ok(se(gNoDating, inputSnapshot), "shiftDone hook does not mutate input");

// ---------- 5. No em or en dashes in player-facing text ----------
const playerTexts = [];
for (const a of pack.activities) {
  if (a.desc) playerTexts.push(a.desc);
  if (a.name) playerTexts.push(a.name);
}
for (const p of Object.values(pack.locations)) {
  if (p.blurb) playerTexts.push(p.blurb);
  if (p.name) playerTexts.push(p.name);
}
for (const e of pack.events) {
  if (e.title) playerTexts.push(e.title);
  for (const l of e.lines || []) if (l.text) playerTexts.push(l.text);
  for (const c of e.choices || []) {
    if (c.text) playerTexts.push(c.text);
    for (const r of c.reply || []) if (r.text) playerTexts.push(r.text);
  }
}
const emDash = /—/;
const enDash = /–/;
let dashFree = true;
for (const t of playerTexts) { if (emDash.test(t) || enDash.test(t)) { dashFree = false; console.log(`  DASH in: ${t}`); } }
ok(dashFree, "no em or en dashes in player-facing text");

// ---------- Rich base g for running activities ----------
const richDating = emptyDatingState();
richDating.profile.photos = 0;
richDating.matches = [{
  id: "match-1", name: "Sam Reyes", dayMet: 1, catfish: false, scammer: false,
  ghosted: false, blocked: false, met: true, chatted: false, lastContact: 0,
  backgroundChecked: false, redFlags: [],
}];
richDating.encounters = [];
richDating.decisions = [];
const richG = withDating(base({ money: 500, hour: 20, location: "redLight" }), richDating);

// ---------- Watch snapshot of fields read by pack functions / exports ----------
const watch = (g) => {
  const d = datingOf(g);
  return JSON.stringify({
    money: g.money, reputation: g.reputation,
    photos: d.profile.photos, bioHonest: d.profile.bioHonest,
    matchCount: d.matches.length,
    chatted: d.matches.filter((m) => m.chatted).length,
    bgChecked: d.matches.filter((m) => m.backgroundChecked).length,
    redFlags: d.matches.reduce((s, m) => s + (m.redFlags || []).length, 0),
    ghosted: d.matches.filter((m) => m.ghosted).length,
    blocked: d.matches.filter((m) => m.blocked).length,
    met: d.matches.filter((m) => m.met).length,
    dateCount: d.dates.length,
    encCount: d.encounters.length,
    decCount: d.decisions.length,
    stiTestedDay: d.health.stiTestedDay,
    stiPositive: d.health.stiPositive,
    contraception: d.health.contraception,
    pregDay: d.health.pregnantScare.day,
    pregResolved: d.health.pregnantScare.resolved,
    nightlifeRep: d.nightlife.reputation,
    knownAtWork: d.nightlife.knownAtWork,
    posts: d.content.posts,
    followers: d.content.followers,
    privacy: d.content.privacy,
    leaked: d.content.leaked,
    earned: d.content.earned,
    taxOwed: d.content.taxOwed,
    arrested: d.legal.arrested,
    fines: d.legal.fines.length,
    flags: JSON.stringify(d.flags),
  });
};

const applyActivity = (g, activity) => {
  const n = { ...g, life: { ...g.life, dating: datingOf(g) } };
  return activity.run(n, rng);
};

let activityAudited = 0;
for (const activity of pack.activities) {
  const d = { ...emptyDatingState(), ...richDating };
  if (activity.id === "profileBioHonest") d.profile.bioHonest = false;
  if (activity.id === "profileBioEmbellish") d.profile.bioHonest = true;
  if (activity.id === "contentPrivacyPrivate") d.content.privacy = "public";
  const control = withDating(base({ money: 500, hour: 20, location: "redLight" }), d);
  const applied = applyActivity(JSON.parse(JSON.stringify(control)), activity);
  const forward = !se(watch(control), watch(applied));
  const controlClone = JSON.parse(JSON.stringify(richG));
  const reverse = se(watch(control), watch(controlClone));
  ok(forward, `activity consequence (forward): ${activity.id}`);
  ok(reverse, `activity consequence (reverse/stable): ${activity.id}`);
  activityAudited += 2;
}
ok(activityAudited === pack.activities.length * 2, `activity consequence audit covered ${activityAudited/2} activities`);

// ---------- Apply an event choice (mirrors storyEvents.js choice semantics) ----------
const resolveVal = (v, g) => {
  if (typeof v === "function") return v(g);
  if (Array.isArray(v)) return v.map((x) => resolveVal(x, g));
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = resolveVal(val, g);
    return out;
  }
  return v;
};

const applyChoice = (g, choice, rng) => {
  let n = { ...g, life: { ...g.life, dating: datingOf(g) } };
  if (choice.run) return choice.run(n, rng);
  if (choice.effects) {
    const e = choice.effects;
    n = { ...n, money: (n.money || 0) + (e.money || 0) };
    const life = { ...n.life };
    if (e.mood) life.mood = Math.max(0, Math.min(100, life.mood + e.mood));
    n = { ...n, life };
  }
  if (choice.reputation) n = { ...n, reputation: Math.max(-100, Math.min(100, (n.reputation || 0) + choice.reputation)) };
  if (choice.dating) {
    const d = datingOf(n);
    const nd = { ...d };
    if (choice.dating.decisions) nd.decisions = [...(nd.decisions || []), ...choice.dating.decisions];
    if (choice.dating.match) {
      const idx = choice.dating.match.index;
      const m = nd.matches[idx];
      if (m) nd.matches[idx] = { ...m, ...choice.dating.match.patch };
    }
    if (choice.dating.fields) {
      for (const [k, val] of Object.entries(choice.dating.fields)) {
        if (k === "health") nd.health = { ...nd.health, ...resolveVal(val, n) };
        else if (k === "nightlife") nd.nightlife = { ...nd.nightlife, ...resolveVal(val, n) };
        else if (k === "content") nd.content = { ...nd.content, ...resolveVal(val, n) };
        else nd[k] = resolveVal(val, n);
      }
    }
    n = { ...n, life: { ...n.life, dating: nd } };
  }
  return n;
};

// ---------- Per-event dating setup so each event's choices are meaningful ----------
const eventSetup = (eventId) => {
  const d = { ...emptyDatingState(), ...richDating };
  if (eventId === "ghosted" || eventId === "catfishDiscovered" || eventId === "sextortionScam" || eventId === "coercionPressure") {
    d.matches[0].chatted = true;
    if (eventId === "catfishDiscovered") d.matches[0].catfish = true;
    if (eventId === "sextortionScam") d.matches[0].scammer = true;
  }
  if (eventId === "stiScare") d.encounters = [{ day: 1, kind: "casual", protection: false, withCoworker: false }];
  if (eventId === "pregnancyScare") {
    d.encounters = [{ day: 1, kind: "casual", protection: false, withCoworker: false }];
    d.health.contraception = false;
  }
  if (eventId === "exReturns") d.dates = [{ id: "d1", matchId: "match-1", day: 1, outcome: "good" }];
  if (eventId === "rumorSpreading") d.encounters = [{ day: 1, kind: "casual", protection: true, withCoworker: true }];
  if (eventId === "contentLeak") { d.content.posts = 1; d.content.privacy = "public"; }
  return withDating(base({ money: 500, hour: 20, location: "redLight" }), d);
};

// ---------- 6. Event choice consequence audit (two-sided) ----------
let eventAudited = 0;
for (const event of pack.events) {
  const g = eventSetup(event.id);
  for (const choice of event.choices) {
    const control = JSON.parse(JSON.stringify(g));
    const applied = applyChoice(JSON.parse(JSON.stringify(g)), choice, rng);
    const forward = !se(watch(control), watch(applied));
    const cc = JSON.parse(JSON.stringify(g));
    const reverse = se(watch(control), watch(cc));
    ok(forward, `event choice consequence (forward): ${event.id}`);
    ok(reverse, `event choice consequence (reverse/stable): ${event.id}`);
    eventAudited += 2;
  }
}
const totalEventChoices = pack.events.reduce((s, e) => s + (e.choices || []).length, 0);
ok(eventAudited === totalEventChoices * 2, `event consequence audit covered ${eventAudited / 2} choices`);

// ---------- 7. Documented exports ----------
ok(adultContentFlag(withDating(base(), { ...emptyDatingState(), content: { posts: 0, privacy: "private" } })) === "none", "adultContentFlag: none for no posts");
ok(adultContentFlag(withDating(base(), { ...emptyDatingState(), content: { posts: 1, privacy: "public" } })) === "public", "adultContentFlag: public");
ok(adultContentFlag(withDating(base(), { ...emptyDatingState(), content: { leaked: true } })) === "leaked", "adultContentFlag: leaked");

ok(pregnancyScareActive(withDating(base(), { ...emptyDatingState(), health: { pregnantScare: { day: 1, resolved: false } } })) === true, "pregnancyScareActive: unresolved");
ok(pregnancyScareActive(withDating(base(), { ...emptyDatingState(), health: { pregnantScare: { day: 1, resolved: true } } })) === false, "pregnancyScareActive: resolved");
ok(pregnancyScareActive(base()) === false, "pregnancyScareActive: no dating key");

const bf = backgroundFlags(withDating(base({ life: { conduct: { warrant: true, record: [{ level: "misdemeanor", day: 1 }] } } }), { ...emptyDatingState(), legal: { arrested: true }, content: { leaked: true, employerKnows: true }, nightlife: { knownAtWork: true } }));
ok(bf.includes("active warrant") && bf.includes("misdemeanor record") && bf.includes("recent arrest") && bf.includes("leaked online content") && bf.includes("employer knows about content") && bf.includes("employer knows about nightlife work"), "backgroundFlags reads conduct, legal, content, nightlife");

const st = status(withDating(base({ money: 500 }), { ...emptyDatingState(), content: { leaked: true } }));
ok(Array.isArray(st) && st.some((c) => c.label === "Content leaked online" && c.tone === "bad"), "status returns leaked chip");

ok(typeof pack.status === "function", "status is a function");
ok(typeof adultContentFlag === "function" && typeof pregnancyScareActive === "function" && typeof backgroundFlags === "function", "documented exports are functions");

// ---------- Summary ----------
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
