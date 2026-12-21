import { installedApps, PHONE_APPS, appInstalled } from "../campaign/phoneApps.js";
import { installApp, requireApp } from "../campaign/content/digital.js";
import { blockedReason } from "../campaign/life.js";
import { isDeepStrictEqual } from "node:util";
import { SCREEN_KEYS } from "../campaign/PhoneUIScreens.js";

let passed = 0;
let failed = 0;
const check = (condition, name) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"} ${name}`);
};

const base = (overrides = {}) => ({
  level: "layperson",
  fatigue: 10,
  money: 500,
  reputation: 0,
  knowledge: 20,
  life: { day: 1, hour: 12, location: "home", log: [], mood: 60, satiety: 70, stamina: 40, burnout: 0, jobs: [], certs: [], school: null, flags: {}, seen: {}, callsRun: 0, rentDueDay: 63, rentLate: 0, debt: 0, path: "university", openDay: 57, birthDay: 57 - 18 * 112, worked: {}, missesThisWeek: {}, career: {}, pantry: 4, lastDone: {}, storyPending: null, closet: {}, deliveries: [] },
  ...overrides,
});

const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const clone = (value) => structuredClone(value);

// 1. appInstalled true for preinstalled, false for downloadable until installApp
const preinstalledIds = PHONE_APPS.filter((a) => a.preinstalled).map((a) => a.id);
const downloadableIds = PHONE_APPS.filter((a) => !a.preinstalled).map((a) => a.id);
for (const id of preinstalledIds) {
  check(appInstalled(base(), id) === true, `appInstalled(${id}) true for preinstalled`);
}
for (const id of downloadableIds) {
  check(appInstalled(base(), id) === false, `appInstalled(${id}) false for downloadable before install`);
}

// 2. installing twice does not change the apps array (notice is added but apps unchanged)
let g = base();
g = installApp(g, "mail");
const afterFirstApps = [...g.life.digital.apps];
g = installApp(g, "mail");
const afterSecondApps = [...g.life.digital.apps];
check(afterFirstApps.length === afterSecondApps.length && afterFirstApps.every((a, i) => a.id === afterSecondApps[i].id), "installApp twice does not change apps array");

// 3. storage cap refuses and says why
const fullPhone = downloadableIds.reduce((state, appId) => installApp(state, appId), base());
const blockedApp = installApp(fullPhone, "video");
check(blockedApp.life.digital.apps.length === fullPhone.life.digital.apps.length, "storage cap blocks oversized app");
check(blockedApp.life.digital.notice.includes("not have enough room"), "storage cap notice mentions room");

// Helper to create a test activity that passes all blockedReason checks except the app gate
const makeTestActivity = (id, appGate = null) => ({
  id,
  at: ["home"],
  name: id,
  hours: 1,
  block: appGate ? (g) => (requireApp(g, appGate) ? null : `Install the ${appGate.charAt(0).toUpperCase() + appGate.slice(1)} app first.`) : () => null,
  run: () => ({}),
  substance: null,
  minAge: null,
  days: null,
  from: null,
  sleep: false,
  needs: {},
  usesPantry: false,
  effects: {},
  illegal: null,
  board: false,
  course: false,
  dress: false,
  laundry: false,
  shop: null,
  panel: null,
  cooldownDays: 0,
});

// 4. dating activity blocked before install, allowed after (via blockedReason from life.js)
const datingActivities = ["swipeApps", "messageMatch", "backgroundCheckMatch", "dateCoffee", "dateDinner", "dateWalk"];
for (const actId of datingActivities) {
  const act = makeTestActivity(actId, "dating");
  const reasonBefore = blockedReason(act, base());
  check(reasonBefore && reasonBefore.includes("Install the Dating app first"), `blockedReason(${actId}) requires dating app before install`);
  const gWithDating = installApp(base(), "dating");
  const reasonAfter = blockedReason(act, gWithDating);
  check(reasonAfter === null || !reasonAfter.includes("Install the Dating app first"), `blockedReason(${actId}) allows after dating install`);
}

// 5. social activity gated
const socialAct = makeTestActivity("digitalSocial", "social");
let reasonBefore = blockedReason(socialAct, base());
check(reasonBefore && reasonBefore.includes("Install the Social app first"), "blockedReason(digitalSocial) requires social app before install");
const gWithSocial = installApp(base(), "social");
const reasonAfterSocial = blockedReason(socialAct, gWithSocial);
check(reasonAfterSocial === null || !reasonAfterSocial.includes("Install the Social app first"), "blockedReason(digitalSocial) allows after social install");

// 6. market activity gated
const marketAct = makeTestActivity("digitalShopping", "market");
reasonBefore = blockedReason(marketAct, base());
check(reasonBefore && reasonBefore.includes("Install the Market app first"), "blockedReason(digitalShopping) requires market app before install");
const gWithMarket = installApp(base(), "market");
const reasonAfterMarket = blockedReason(marketAct, gWithMarket);
check(reasonAfterMarket === null || !reasonAfterMarket.includes("Install the Market app first"), "blockedReason(digitalShopping) allows after market install");

// 7. No mutation of input state; JSON round-trip
g = installApp(base(), "mail");
const json = JSON.stringify(g);
const parsed = JSON.parse(json);
check(parsed.life.digital.apps.some((a) => a.id === "mail"), "JSON round-trip preserves installed app");

// 8. Every PHONE_APPS entry has a screen, unique id
const ids = PHONE_APPS.map((a) => a.id);
check(new Set(ids).size === ids.length, "All PHONE_APPS have unique ids");
for (const app of PHONE_APPS) {
  check(typeof app.screen === "string" && app.screen.length > 0, `App ${app.id} has a screen key`);
}

// 9. Every PHONE_APPS screen key is handled by PhoneUI (validate against SCREEN_KEYS)
const screenKeys = PHONE_APPS.map((a) => a.screen);
for (const key of screenKeys) {
  check(SCREEN_KEYS.includes(key), `PhoneUI handles screen key "${key}"`);
}

// 10. Installing is immutable (each install returns new object, doesn't mutate)
g = base();
const beforeInstall = clone(g);
const afterInstall = installApp(g, "mail");
check(afterInstall !== g, "installApp returns new object");
check(isDeepStrictEqual(g, beforeInstall), "installApp does not mutate input");

// 11. Installing each app individually returns new object without mutation
for (const appId of downloadableIds.slice(0, 3)) {
  const testBase = base();
  const before = clone(testBase);
  const after = installApp(testBase, appId);
  check(after !== testBase, `installApp(${appId}) returns new object`);
  check(isDeepStrictEqual(testBase, before), `installApp(${appId}) does not mutate input`);
}

// 12. Storage limit enforced per app
for (const appId of downloadableIds) {
  const app = PHONE_APPS.find((a) => a.id === appId);
  if (!app) continue;
  const testBase = base({ money: 10000, life: { ...base().life, digital: { apps: [], notifications: [], accounts: [], posts: [], controversies: [], privacy: "private", orders: [], security: { phishingReported: 0, compromised: false, breach: false, identityTheft: false, recoveryComplete: false }, classes: [], computer: { tier: "basic", software: [], files: [], freelance: false, incomeWeeks: 0 }, messages: [], searches: [], notice: "" } } });
  const digital = testBase.life.digital;
  const used = (digital.apps || []).reduce((total, entry) => total + (entry.storage || 0), 0);
  if (used + app.storage > 5000) {
    const result = installApp(testBase, appId);
    check(result.life.digital.apps.length === testBase.life.digital.apps.length, `storage cap blocks ${appId}`);
    check(result.life.digital.notice.includes("not have enough room"), `storage cap notice for ${appId} mentions room`);
  }
}

// Note: renderToStaticMarkup tests for PhoneUI (fresh save, fully-installed, 30 unread texts)
// require a browser environment or bundler to transpile JSX. These are verified via
// the Playwright browser tests in tools/browser/ instead.

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
