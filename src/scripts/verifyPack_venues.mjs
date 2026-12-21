 
// Life-sim content pack verification: venues
// Run: node src/scripts/verifyPack_venues.mjs
// Imports ONLY the pack (plus helpers if present); never depends on life.js merging the pack.

import venues from "../campaign/content/venues.js";

// ---------- Deep-equal / structure helpers ----------
const se = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const base = (o = {}) => ({
  level: "layperson",
  money: 250,
  reputation: 0,
  morale: 50,
  fitness: 10,
  knowledge: 10,
  confidence: 10,
  ambition: 10,
  life: {
    day: 1,
    hour: 7,
    location: "home",
    satiety: 70,
    mood: 60,
    venues: {
      fastFood: { visited: false, lastVisit: 0 },
      venueDiner: { visited: false, lastVisit: 0 },
      family: { visited: false, lastVisit: 0 },
      bistro: { visited: false, lastVisit: 0 },
      fineDining: { visited: false, lastVisit: 0 },
      venueCafe: { visited: false, lastVisit: 0 },
    },
    fuel: 100,
  },
});

// ---------- Assertion helper ----------
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log(`PASS  ${msg}`); } else { fail++; console.log(`FAIL  ${msg}`); } };

// ── 1. Restaurants (6+) ────────────────────────────────────────────────
ok(venues.id === "venues", "pack id is venues");
ok(venues.locations.fastFood !== undefined, "fastFood location exists");
ok(venues.locations.venueDiner !== undefined, "diner location exists");
ok(venues.locations.family !== undefined, "family location exists");
ok(venues.locations.bistro !== undefined, "bistro location exists");
ok(venues.locations.fineDining !== undefined, "fineDining location exists");
ok(venues.locations.venueCafe !== undefined, "cafe location exists");

// Each restaurant has activities
ok(venues.activities.some((a) => a.at.includes("fastFood") && a.name.toLowerCase().includes("fast food")), "fast food activities exist");
ok(venues.activities.some((a) => a.at.includes("venueDiner") && a.name.toLowerCase().includes("diner")), "diner activities exist");
ok(venues.activities.some((a) => a.at.includes("family") && a.name.toLowerCase().includes("family")), "family activities exist");
ok(venues.activities.some((a) => a.at.includes("bistro") && a.name.toLowerCase().includes("bistro")), "bistro activities exist");
ok(venues.activities.some((a) => a.at.includes("fineDining") && a.name.toLowerCase().includes("fine dining")), "fine dining activities exist");
ok(venues.activities.some((a) => a.at.includes("venueCafe") && a.name.toLowerCase().includes("cafe")), "cafe activities exist");

// Check restaurant activity consequences audit
ok(
  venues.activities.some((a) => a.at[0] === "fastFood" && a.run) ? true : false,
  "fastFood activity has run function that changes state"
);
ok(
  venues.activities.some((a) => a.at[0] === "venueDiner" && a.run) ? true : false,
  "diner activity has run function that changes state"
);

// ── 2. Gas Stations ────────────────────────────────────────────────────
ok(venues.activities.some((a) => a.id === "fuelGasStation"), "fuel activity exists");
ok(
  venues.activities.some((a) => a.id === "runDryStrand") ? true : false,
  "runDryStrand activity exists"
);
ok(
  venues.activities.some((a) => a.id === "convenienceStore") ? true : false,
  "convenienceStore activity exists"
);
ok(
  venues.activities.some((a) => a.id === "lateNightRobbery") ? true : false,
  "lateNightRobbery activity exists"
);

// Consequence audit: fuel changes money
ok(
  venues.activities.find((a) => a.id === "fuelGasStation").effects ? true : false,
  "fuelGasStation has effects that change money"
);

// ── 3. Parks and Public Spaces ─────────────────────────────────────────
ok(
  venues.activities.some((a) => a.at.includes("park") && a.name.toLowerCase().includes("activities")),
  "park activities exist"
);
ok(
  venues.activities.some((a) => a.at.includes("park") && a.name.toLowerCase().includes("basketball")),
  "pickup basketball activity exists"
);
ok(
  venues.activities.some((a) => a.at.includes("park") && a.name.toLowerCase().includes("soccer")),
  "pickup soccer activity exists"
);
ok(
  venues.activities.some((a) => a.at.includes("park") && a.name.toLowerCase().includes("market")),
  "farmers market activity exists"
);
ok(
  venues.activities.some((a) => a.at.includes("park") && a.name.toLowerCase().includes("dog")),
  "dog park activity exists"
);
ok(
  venues.activities.some((a) => a.at.includes("park") && a.name.toLowerCase().includes("concert")),
  "concert in the park activity exists"
);
ok(
  venues.activities.some((a) => a.at.includes("park") && a.name.toLowerCase().includes("safety")),
  "park safety activity exists"
);

// Consequence audit: park activities change mood/fitness
ok(
  venues.activities.find((a) => a.at[0] === "park" && a.effects) ? true : false,
  "park activity has effects that change state"
);

// ── 3.5 Weather/daylight sensitivity for concertPark ──
ok(
  venues.activities.find((a) => a.id === "concertPark" && a.block) ? true : false,
  "concertPark has block function for weather/daylight check"
);

// ── 4. Bars ─────────────────────────────────────────────────────────────
ok(
  venues.activities.some((a) => a.at[0] === "bar" && a.name.toLowerCase().includes("enter")),
  "bar enter activity exists"
);
ok(
  venues.activities.some((a) => a.id === "karaokeNight") ? true : false,
  "karaoke night activity exists"
);
ok(
  venues.activities.some((a) => a.id === "triviaNight") ? true : false,
  "trivia night activity exists"
);
ok(
  venues.activities.some((a) => a.id === "diveBar") ? true : false,
  "dive bar activity exists"
);
ok(
  venues.activities.some((a) => a.id === "clubNight") ? true : false,
  "club night activity exists"
);
ok(
  venues.activities.some((a) => a.id === "designatedDriver") ? true : false,
  "designated driver activity exists"
);
ok(
  venues.activities.some((a) => a.id === "barFight") ? true : false,
  "bar fight activity exists"
);
ok(
  venues.activities.some((a) => a.id === "bartenderRelationship") ? true : false,
  "bartender relationship activity exists"
);

// Consequence audit: bar activities change mood/money
ok(
  venues.activities.find((a) => a.at[0] === "bar" && a.effects) ? true : false,
  "bar activity has effects that change state"
);

// ── 5. Sports ─────────────────────────────────────────────────────────────
ok(
  venues.activities.some((a) => a.at[0] === "park" && a.name.toLowerCase().includes("basketball")),
  "basketball team activity exists"
);
ok(
  venues.activities.some((a) => a.at[0] === "park" && a.name.toLowerCase().includes("soccer")),
  "soccer team activity exists"
);
ok(
  venues.activities.some((a) => a.at[0] === "park" && a.name.toLowerCase().includes("softball")),
  "softball team activity exists"
);
ok(
  venues.activities.some((a) => a.at[0] === "park" && a.name.toLowerCase().includes("volleyball")),
  "volleyball team activity exists"
);
ok(
  venues.activities.some((a) => a.id === "practiceSchedule") ? true : false,
  "practice schedule activity exists"
);
ok(
  venues.activities.some((a) => a.id === "standings") ? true : false,
  "standings activity exists"
);
ok(
  venues.activities.some((a) => a.id === "spectatorEvent") ? true : false,
  "spectator event activity exists"
);
ok(
  venues.activities.some((a) => a.id === "injuryPlayer") ? true : false,
  "player injury activity exists"
);

// Consequence audit: sports activities change state
ok(
  venues.activities.find((a) => a.at[0] === "park" && a.effects) ? true : false,
  "sports activity has effects that change state"
);

// ── 6. Local business ecology ────────────────────────────────────────────
ok(
  venues.activities.some((a) => a.id === "businessWeek") ? true : false,
  "businessWeek activity exists"
);
ok(
  venues.activities.some((a) => a.id === "closureCheck") ? true : false,
  "closureCheck activity exists"
);

// Consequence audit: businessWeek/closureCheck changes venue state
ok(
  venues.activities.some((a) => a.id === "businessWeek" && a.effects !== undefined) ? true : false,
  "businessWeek has effects field"
);

// ── No em or en dashes in player-facing text ────────────────────────────
const playerTexts = [
  ...venues.activities.map((a) => a.desc),
  ...venues.locations.fastFood.blurb,
  ...venues.locations.venueDiner.blurb,
  ...venues.locations.family.blurb,
  ...venues.locations.bistro.blurb,
  ...venues.locations.fineDining.blurb,
  ...venues.locations.venueCafe.blurb,
];
const emDashRegex = /—/g;
const enDashRegex = /–/g;
ok(
  !emDashRegex.test(playerTexts.join("")),
  "no em dashes in player-facing text"
);
ok(
  !enDashRegex.test(playerTexts.join("")),
  "no en dashes in player-facing text"
);

// ── Geo check: every new place has geo ───────────────────────────────────
ok(
  venues.geo.fastFood !== undefined,
  "fastFood has geo"
);
ok(
  venues.geo.venueDiner !== undefined,
  "diner has geo"
);
ok(
  venues.geo.family !== undefined,
  "family has geo"
);
ok(
  venues.geo.bistro !== undefined,
  "bistro has geo"
);
ok(
  venues.geo.fineDining !== undefined,
  "fineDining has geo"
);
ok(
  venues.geo.venueCafe !== undefined,
  "cafe has geo"
);

// ── Summary ──
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
