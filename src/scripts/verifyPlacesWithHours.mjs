// verifyPlacesWithHours.mjs: homes and shops that keep hours, from the existing city code and
// call clock, and school pickup crowds. Pure Node checks plus source checks for the world, people
// and call wiring. No physiology is imported.
// Run: node src/scripts/verifyPlacesWithHours.mjs
import { readFileSync } from "node:fs";
import {
  NIGHT_START_HOUR, NIGHT_END_HOUR, SCHOOL_OPEN_HOUR, SCHOOL_CLOSE_HOUR, SCHOOL_PICKUP_WINDOWS,
  SCHOOL_NEAR_M, placeKindOf, shopHoursFor, isNightHour, isShopOpenAt, schoolOpenAt, schoolPickupAt,
  homeLitAt, placeHoursAt, nearSchoolAt, crowdCountFor,
} from "../sim3d/world/placesWithHours.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- city code to place kind --------------------------------------------------------------------
ok("a house, apartment or condo is a home",
  ["house", "apartment", "condo"].every((type) => placeKindOf({ type }) === "home"));
ok("a school or university is a school",
  placeKindOf({ type: "school" }) === "school" && placeKindOf({ type: "university" }) === "school");
ok("a shop, restaurant, cafe, bar, pharmacy or office is a shop",
  [["store"], ["restaurant"], ["cafe"], ["bar"], ["pharmacy"], ["office"], ["business"], ["skyscraper"]]
    .every(([type]) => placeKindOf({ type }) === "shop"));
ok("an unknown place is other", placeKindOf({ type: "water" }) === "other");

// ---- shop hours by use --------------------------------------------------------------------------
ok("a bar is open late, a restaurant all day, a cafe early and an office by day",
  shopHoursFor({ use: "bar" }).close === 26 && shopHoursFor({ use: "restaurant" }).close === 23
  && shopHoursFor({ use: "cafe" }).open === 6 && shopHoursFor({ use: "office" }).close === 17
  && shopHoursFor({ use: "convenience" }).close === 24 && shopHoursFor({ use: "pharmacy" }).open === 8);
ok("night runs from 21:00 to 06:00", isNightHour(21) && isNightHour(3) && !isNightHour(6) && !isNightHour(20)
  && NIGHT_START_HOUR === 21 && NIGHT_END_HOUR === 6);

// ---- the clock examples the owner named ---------------------------------------------------------
const shop = { id: "shop1", type: "store", use: "convenience", name: "Corner store" };
const late = placeHoursAt(shop, 3);
ok("a 03:00 call to a shop looks shut and dark", late.kind === "shop" && late.closed && !late.open && late.dark && !late.lit);
const dayShop = placeHoursAt(shop, 10.5);
ok("a 10:30 call to a shop is open and an ordinary daytime window",
  dayShop.kind === "shop" && dayShop.open && !dayShop.closed && !dayShop.dark && !dayShop.lit);
const restaurant = { type: "business", use: "restaurant", name: "Diner" };
ok("a restaurant is open at 10:30 and shut at 03:00",
  placeHoursAt(restaurant, 10.5).open && placeHoursAt(restaurant, 3).closed);
const bar = { type: "business", use: "bar", name: "Corner bar" };
ok("a bar is shut at 10:30 and open late at night",
  placeHoursAt(bar, 10.5).closed && placeHoursAt(bar, 23).open && placeHoursAt(bar, 23).lit);

// ---- homes: late night dark, some evenings lit --------------------------------------------------
const home = { id: "house42", type: "house", name: "42 Oak Street" };
const nightHome = placeHoursAt(home, 3);
ok("a house at 03:00 is dark with nobody home", nightHome.kind === "home" && nightHome.dark && !nightHome.lit && !nightHome.open);
ok("a house in the daytime is neither dark nor lit", !placeHoursAt(home, 12).dark && !placeHoursAt(home, 12).lit);
let litEvening = 0;
for (let i = 0; i < 40; i++) if (homeLitAt({ id: `house${i}` }, 20)) litEvening++;
ok("some homes are lit in the evening and all homes are dark late at night",
  litEvening > 0 && litEvening < 40 && !homeLitAt(home, 3) && !homeLitAt(home, 22));
ok("a daytime shop or home is not dark", !placeHoursAt(home, 10.5).dark && !dayShop.dark);

// ---- school clock and pickup crowd --------------------------------------------------------------
const school = { id: "school1", type: "school", name: "Oak School", pos: { x: 100, y: 100 } };
ok("school is open from 07:30 to 16:30", SCHOOL_OPEN_HOUR === 7.5 && SCHOOL_CLOSE_HOUR === 16.5
  && schoolOpenAt(10.5) && !schoolOpenAt(17) && schoolPickupAt(7.8) && schoolPickupAt(15) && !schoolPickupAt(12)
  && SCHOOL_PICKUP_WINDOWS.length === 2);
ok("the school is at the pickup window at 15:00", placeHoursAt(school, 15).pickup && !placeHoursAt(school, 12).pickup);
ok("a point near the school is recognised, a far point is not",
  nearSchoolAt([school], { x: 150, y: 100 }, 220) && !nearSchoolAt([school], { x: 400, y: 100 }, 220)
  && SCHOOL_NEAR_M === 220 && !nearSchoolAt([school], null, 220));
const busy = crowdCountFor(24, { hour: 15, nearSchool: true });
const quiet = crowdCountFor(24, { hour: 12, nearSchool: true });
const far = crowdCountFor(24, { hour: 15, nearSchool: false });
ok("a 15:00 call near a school is crowded, midday and far away are not",
  busy.pickup && busy.multiplier === 1.85 && busy.count === 44 && quiet.count === 24 && !quiet.pickup
  && far.multiplier === 1.1 && far.count === 26 && far.count < busy.count);
ok("a pickup call far from any school does not get the full school crowd",
  crowdCountFor(24, { hour: 15, nearSchool: false }).count < crowdCountFor(24, { hour: 15, nearSchool: true }).count);

// ---- wired to the existing world, people and call, daytime paths kept --------------------------
const world = read("../sim3d/world/buildWorld.js"), people = read("../sim3d/people/placePeople.js");
const call3d = read("../sim3d/game/call3d.js"), module = read("../sim3d/world/placesWithHours.js");
ok("the world takes an optional hour and keeps the no-hour daytime path",
  /export function buildWorld\([^)]*hour = null/.test(world) && world.includes("const HOUR = hour == null ? null")
  && world.includes("const hours = HOUR == null ? null : placeHoursAt(rec, HOUR)"));
ok("the world draws lit windows, dark homes and closed shop shutters",
  world.includes('"glass_lit"') && world.includes('"shutter"') && world.includes('"glass_dark"')
  && world.includes("hours.kind === \"shop\" && hours.closed")
  && world.includes("hours.kind === \"home\" && hours.dark") && world.includes("else if (hours.lit)"));
ok("the call passes its clock hour to the world and uses school pickup for the crowd",
  /buildWorld\(scene, MAP, \{[^}]*hour: CALL_HOUR/.test(call3d) && call3d.includes("crowdCountFor(basePeds")
  && call3d.includes("nearSchoolAt(MAP.buildings") && call3d.includes("hour: CALL_HOUR, nearSchool"));
ok("people at places stay out of a closed shop but residents are kept",
  people.includes("placeHoursAt(rec, hourNow())")
  && people.includes("hours.kind === \"shop\" && hours.closed && spot.role !== \"resident\""));
ok("the call keeps the default daytime path for the world and crowd when the clock is noon",
  placeHoursAt(shop, 12).open && placeHoursAt({ type: "house" }, 12).dark === false
  && crowdCountFor(24, { hour: 12, nearSchool: true }).count === 24);
ok("the hours module imports no physiology",
  !/from\s+["'][^"']*physio/i.test(module));
const features = read("../../FEATURES.md"), wishlist = read("../../WISHLIST.md");
ok("FEATURES.md records places with hours and WISHLIST.md drops its line",
  features.includes("verifyPlacesWithHours")
  && !wishlist.includes("Homes and shops that keep hours: dark houses at night, crowded streets at school pickup."));

console.log(`verifyPlacesWithHours: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
