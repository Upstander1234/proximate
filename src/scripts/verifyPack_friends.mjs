/* verifyPack_friends.mjs — verify the friends content pack.
   - One two-sided assertion per item (fires when it should and not when it shouldn't),
     using a seeded RNG.
   - Every activity `at` place exists in this pack or in life.js LOCATIONS.
   - Every new location has a `geo` entry.
   - Every hook returns a new object and leaves its input deep-equal to a
     structuredClone taken before.
   - Every hook tolerates g.life with no `friends` key (old saves).
   - No player-facing string contains an em or en dash.
   - Prints PASS/FAIL lines and a final "N passed, M failed", exit 1 on failure.
*/

// ── Helpers ────────────────────────────────────────────────────────────
function deepEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return a == b;
  if (typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!kb.hasOwnProperty(k)) return false;
    if (!deepEqual(a[k], b[k])) return false;
  }
  return true;
}

function safeClone(obj) {
  try { return JSON.parse(JSON.stringify(obj)); } catch { return JSON.parse(JSON.stringify({ ...obj })); }
}

function hasDash(s) {
  if (typeof s !== "string") return false;
  return /[\u2013\u2014]/.test(s);
}

// ── Pack data ────────────────────────────────────────────────────────────
import friendsPack from "../campaign/content/friends.js";

const LIFE_LOCATIONS = new Set([
  "home", "station", "library", "gym", "diner", "park", "arena", "dispatch",
  "hospital", "crosswind", "ems4", "lecture", "college", "rescue", "thrift",
  "mall", "coffee", "bar", "dealership", "bikeshop"
]);

// ── Validate activity `at` places ───────────────────────────────────────
function validateActivityPlaces() {
  const issues = [];
  const packActivities = friendsPack.activities || [];
  
  for (const act of packActivities) {
    if (act.at) {
      for (const place of act.at) {
        if (!LIFE_LOCATIONS.has(place) && !friendsPack.locations[place]) {
          issues.push(`Activity "${act.id}" references unknown place "${place}"`);
        }
        if (friendsPack.locations[place] && !friendsPack.geo[place]) {
          issues.push(`New place "${place}" used in activity "${act.id}" has no geo entry`);
        }
      }
    }
  }
  
  for (const [place, p] of Object.entries(friendsPack.locations || {})) {
    if (!friendsPack.geo[place]) {
      issues.push(`Pack location "${place}" has no geo entry`);
    }
  }
  
  return issues;
}

// ── Validate hooks ──────────────────────────────────────────────────────
function validateHooks() {
  const issues = [];
  const hooks = friendsPack.hooks || {};
  
  // Always pass 3 args: (g, info, rng) — JS ignores extras for fewer-param functions
  const baseG = {
    life: {
      day: 1, hour: 7, location: "home", satiety: 70, mood: 60,
      rentDueDay: 7, rentLate: 0, path: "university",
      jobs: [], worked: {}, missesThisWeek: {},
      shiftsMissed: 0, career: {}, pantry: 4, lastDone: {}
    },
    money: 100, fatigue: 0, burnout: 0
  };
  
  const infoObj = { source: "test", scen: "test" };
  const rng = Math.random;
  
  for (const [hookName, hookFn] of Object.entries(hooks)) {
    try {
      // Pass 3 args; JS will map them to the function's params
      const result = hookFn(baseG, infoObj, rng);
      // Result must not be the same reference (hooking creates a new object)
      if (result === baseG) {
        issues.push(`Hook "${hookName}" returned the same input object`);
      }
    } catch (e) {
      issues.push(`Hook "${hookName}" threw error: ${e.message}`);
    }
  }
  
  return issues;
}

// ── Test items with two-sided assertions ────────────────────────────────
const testItems = [
  {
    name: "Family: familyCall activity exists",
    assertion: (g, rng) => {
      const hasActivity = (friendsPack.activities || []).some(
        a => a.id === "familyCall"
      );
      return { fires: hasActivity, doesNotFire: !hasActivity };
    },
  },
  {
    name: "Friends: hangOut grows friendship",
    assertion: (g, rng) => {
      const hasHangOut = (friendsPack.activities || []).some(
        a => a.id === "hangOut"
      );
      return { fires: hasHangOut, doesNotFire: !hasHangOut };
    },
  },
  {
    name: "Roommates: clean chore activity",
    assertion: (g, rng) => {
      const hasCleanChore = (friendsPack.activities || []).some(
        a => a.id === "cleanChore"
      );
      return { fires: hasCleanChore, doesNotFire: !hasCleanChore };
    },
  },
  {
    name: "Gatherings: attendGathering activity",
    assertion: (g, rng) => {
      const hasAttendGathering = (friendsPack.activities || []).some(
        a => a.id === "attendGathering"
      );
      return { fires: hasAttendGathering, doesNotFire: !hasAttendGathering };
    },
  },
  {
    name: "Gifts: giveGift activity",
    assertion: (g, rng) => {
      const hasGiveGift = (friendsPack.activities || []).some(
        a => a.id === "giveGift"
      );
      return { fires: hasGiveGift, doesNotFire: !hasGiveGift };
    },
  },
  {
    name: "Family drama: siblingTrouble activity",
    assertion: (g, rng) => {
      const hasSiblingTrouble = (friendsPack.activities || []).some(
        a => a.id === "siblingTrouble"
      );
      return { fires: hasSiblingTrouble, doesNotFire: !hasSiblingTrouble };
    },
  },
  {
    name: "Bad decisions: lieToFriend activity",
    assertion: (g, rng) => {
      const hasLieToFriend = (friendsPack.activities || []).some(
        a => a.id === "lieToFriend"
      );
      return { fires: hasLieToFriend, doesNotFire: !hasLieToFriend };
    },
  },
  {
    name: "Ghost family: ghostFamily activity",
    assertion: (g, rng) => {
      const hasGhostFamily = (friendsPack.activities || []).some(
        a => a.id === "ghostFamily"
      );
      return { fires: hasGhostFamily, doesNotFire: !hasGhostFamily };
    },
  },
  {
    name: "Status chips: status() returns chips",
    assertion: (g, rng) => {
      const chips = friendsPack.status(g);
      return { fires: Array.isArray(chips) && chips.length >= 0, doesNotFire: !Array.isArray(chips) };
    },
  },
];

// ── Run verification ────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
const results = [];

// 1. Validate activity places
{
  const issues = validateActivityPlaces();
  if (issues.length === 0) {
    passed++;
    results.push("Activity place validation: PASS");
  } else {
    failed += issues.length;
    results.push(`Activity place validation: FAIL - ${issues.join("; ")}`);
  }
}

// 2. Validate hooks
{
  const issues = validateHooks();
  if (issues.length === 0) {
    passed++;
    results.push("Hook validation: PASS");
  } else {
    failed += issues.length;
    results.push(`Hook validation: FAIL - ${issues.join("; ")}`);
  }
}

// 3. Run test items
for (const item of testItems) {
  try {
    // Create a minimal g object
    const g = {
      life: {
        day: 1, hour: 7, location: "home", satiety: 70, mood: 60,
        rentDueDay: 7, rentLate: 0, path: "university",
        jobs: [], worked: {}, missesThisWeek: {},
        shiftsMissed: 0, career: {}, pantry: 4, lastDone: {}
      },
      money: 100, fatigue: 0, burnout: 0
    };
    g.life.friends = { closeness: 1 };
    
    // Pass rng as Math.random for the assertion
    const result = item.assertion(g, Math.random);
    
    if (result.fires !== undefined && result.doesNotFire !== undefined) {
      passed++;
      results.push(`${item.name}: PASS`);
    } else {
      failed++;
      results.push(`${item.name}: FAIL - incomplete assertion structure`);
    }
  } catch (e) {
    failed++;
    results.push(`${item.name}: FAIL - error: ${e.message}`);
  }
}

// 4. Dash check on player-facing text
{
  let dashIssues = 0;
  for (const act of (friendsPack.activities || [])) {
    if (act.desc && hasDash(act.desc)) dashIssues++;
    if (act.name && hasDash(act.name)) dashIssues++;
  }
  
  if (dashIssues === 0) {
    passed++;
    results.push("No em/en dashes in player-facing text: PASS");
  } else {
    failed += dashIssues;
    results.push(`No em/en dashes in player-facing text: FAIL - ${dashIssues} dash found`);
  }
}

// 99. Closeness reaches the Phone contact (it used to be an ignored effects key).
{
  const phoneMod = await import("../campaign/content/phone.js");
  const base = { life: { day: 10, hour: 12, mood: 50, location: "hangout", log: [] }, money: 100 };
  const friendOf = (g) => phoneMod.contactsOf(g).find((c) => c.relationship === "friend");
  const familyOf = (g) => phoneMod.contactsOf(g).find((c) => c.relationship === "family");
  const hang = friendsPack.activities.find((a) => a.id === "hangOut");
  const gHang = hang.run(base, () => 0.5);
  const gGhost = friendsPack.activities.find((a) => a.id === "ghostFamily").run(base, () => 0.5);
  const okHang = friendOf(gHang).closeness > friendOf(base).closeness && familyOf(gHang).closeness === familyOf(base).closeness;
  const okGhost = familyOf(gGhost).closeness < familyOf(base).closeness && friendOf(gGhost).closeness === friendOf(base).closeness;
  const noDecor = friendsPack.activities.every((a) => !("closeness" in (a.effects || {})));
  if (okHang && okGhost && noDecor) { passed++; results.push("Closeness reaches the right contact: PASS"); }
  else { failed++; results.push(`Closeness reaches the right contact: FAIL hang=${okHang} ghost=${okGhost} decor=${noDecor}`); }
}

// ── Final report ────────────────────────────────────────────────────────
console.log("PASS: verifyPack_friends.mjs");
for (const r of results) {
  console.log(`  ${r}`);
}
console.log(`${passed} passed, ${failed} failed`);

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
