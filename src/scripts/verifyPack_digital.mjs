import pack, {
  addComputerFile,
  archiveMessage,
  communicationHistory,
  digitalActivities,
  digitalHooks,
  digitalRep,
  digitalStatus,
  employerBackgroundSearch,
  enrollOnlineClass,
  handlePhishing,
  installApp,
  placeOrder,
  publishPost,
  recoverIdentity,
  reportDataBreach,
  returnOrder,
  setAppNotifications,
  setPrivacy,
  takeOnlineExam,
  upgradeComputer,
  configureComputerForWork,
  computerHobbySession,
} from "../campaign/content/digital.js";

let passed = 0;
let failed = 0;
const check = (condition, label) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}`);
};

const base = (overrides = {}) => ({
  level: "layperson",
  fatigue: 10,
  money: 500,
  reputation: 0,
  knowledge: 20,
  life: { day: 1, hour: 10, location: "home", log: [] },
  ...overrides,
});
const seeded = (seed) => () => {
  let value = 1000000 + seed; // no anchor: deterministic test seed range.
  value = (value * 48271) % 2147483647;
  return value / 2147483647;
};
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const STARTING_FOLLOWERS = 24; // no anchor: matches the starter audience configured by the pack.

check(pack.id === "digital" && !pack.panels.apps && !pack.panels.messages, "pack exposes digital id but no apps/messages panels (handled by PhoneUI)");
check(digitalActivities.every((activity) => activity.at.every((place) =>
  place === "home" || Object.hasOwn(pack.locations, place))),
"all activity places exist");
check(Object.keys(pack.locations).every((place) => Object.hasOwn(pack.geo, place)),
  "every new place has geo");

let g = base();
const installed = installApp(g, "mail");
check(installed.life.digital.apps.some((app) => app.id === "mail"), "apps install stores app and storage use");
const fullPhone = ["mail", "calendar", "maps", "study", "market", "social"]
  .reduce((state, appId) => installApp(state, appId), base());
const blockedApp = installApp(fullPhone, "video");
check(blockedApp.life.digital.apps.length === fullPhone.life.digital.apps.length &&
  blockedApp.life.digital.notice.includes("not have enough room"),
"phone storage limit blocks an oversized app");
const muted = setAppNotifications(installed, "mail", false);
const noPing = digitalHooks.hour(muted, seeded(4));
check(noPing.life.digital.apps[0].notifications === false && noPing.life.digital.notifications.length === 0,
  "app notification setting suppresses alerts");
const pinged = digitalHooks.hour(installed, () => 0);
check(pinged.life.digital.notifications.length === 1 && pinged.life.digital.notifications[0].app === "mail",
  "enabled apps receive readable notifications");

g = setPrivacy(base(), "private");
const privatePost = publishPost(g, "Kept to friends.", null, seeded(5));
const publicPost = publishPost(setPrivacy(g, "public"), "Shared with everyone.", null, seeded(6));
check(privatePost.life.digital.posts[0].audience === "private" && publicPost.life.digital.posts[0].audience === "public",
  "social posts respect privacy selection");
check(digitalRep(publicPost) > digitalRep(privatePost) && publicPost.life.digital.accounts[0].followers > STARTING_FOLLOWERS,
  "public post changes employer perception and follower count");

const ordered = placeOrder(base(), "used headset", seeded(7));
const delivered = digitalHooks.day({ ...ordered, life: { ...ordered.life, day: 3 } });
const refunded = returnOrder(delivered, 0);
const scam = placeOrder(base(), "used headset", () => 0);
check(ordered.life.digital.orders[0].deliveryDay === 3 && delivered.life.digital.orders[0].status === "delivered",
  "online order has shipping window and delivery state");
check(refunded.life.digital.orders[0].status === "returned" && refunded.money > delivered.money &&
  scam.life.digital.orders[0].status === "scam",
"returns refund delivered orders and scams mark the loss");

const compromised = handlePhishing(base(), true, () => 0);
const recovered = recoverIdentity(compromised);
const quiet = handlePhishing(base(), false, seeded(8));
const breached = recoverIdentity(reportDataBreach(base()));
check(compromised.life.digital.security.identityTheft && recovered.life.digital.security.recoveryComplete &&
  recovered.money < compromised.money, "phishing compromise has a paid recovery path");
check(quiet.life.digital.security.phishingReported === 1 && breached.life.digital.security.recoveryComplete,
  "reporting phishing and responding to a breach both update security state");

const enrolled = enrollOnlineClass(base());
const passedExam = takeOnlineExam(enrolled, "Remote EMS review", { cheat: false }, seeded(9));
const flaggedExam = takeOnlineExam(enrolled, "Remote EMS review", { cheat: true }, () => 0);
check(passedExam.life.digital.classes[0].status === "passed", "remote course exam can earn certification credit");
check(flaggedExam.life.digital.classes[0].status === "flagged" && flaggedExam.reputation < enrolled.reputation,
  "remote exam cheating risk has a visible consequence");

let computer = upgradeComputer(base());
computer = addComputerFile(computer, "course notes", 500);
computer = configureComputerForWork(computer);
const paidWeek = digitalHooks.week(computer);
check(computer.life.digital.computer.tier === "upgraded" &&
  computer.life.digital.computer.files.some((file) => file.name === "course notes"),
"computer hardware tier and personal files are stored");
check(paidWeek.money > computer.money && paidWeek.life.digital.computer.incomeWeeks === 1,
  "computer freelance work pays through the weekly hook");
const hobby = computerHobbySession(computer, "video editing");
check(hobby.life.digital.computer.hobbies.includes("video editing") && hobby.life.mood > (computer.life.mood ?? 60),
  "computer supports a restorative hobby separate from paid work");

const archived = archiveMessage(base(), "Certification course reminder.");
const searched = employerBackgroundSearch(archived);
const publicSearched = employerBackgroundSearch(publicPost);
check(communicationHistory(searched).length === 1 && communicationHistory(searched)[0].text === "Certification course reminder.",
  "communication archive stores and returns private messages separately");
check(publicSearched.life.digital.searches[0].score === digitalRep(publicPost) &&
  publicSearched.life.digital.searches[0].publicPosts.length === 1,
"employer search reads public reputation from digitalRep");

for (const hookName of ["hour", "day", "week"]) {
  const hook = digitalHooks[hookName];
  const source = base({ life: { day: 2, hour: 13, location: "home", digital: {
    apps: [{ id: "mail", name: "Mail", storage: 250, notifications: false }],
    orders: [{ item: "book", status: "shipping", deliveryDay: 4, returnBy: 18 }],
    computer: { tier: "basic", software: [], files: [], freelance: false, incomeWeeks: 0 },
  }, log: [] } });
  const before = structuredClone(source);
  hook(source, seeded(10));
  check(same(source, before), `${hookName} hook does not mutate its input`);
}
check((digitalHooks.hour(base(), seeded(11)).life.digital?.apps || []).length === 0 &&
  (digitalHooks.day(base()).life.digital?.orders || []).length === 0 &&
  (digitalHooks.week(base()).life.digital?.computer?.incomeWeeks || 0) === 0,
"hooks tolerate missing digital state");

const playerText = [
  ...digitalActivities.map((activity) => `${activity.name} ${activity.desc}`),
  ...Object.values(pack.locations).map((location) => `${location.name} ${location.blurb}`),
  "Phone apps", "notifications on", "notifications off", "Install Mail",
  ...[installed, scam, compromised, recovered, passedExam, flaggedExam, paidWeek, searched, publicSearched]
    .flatMap((state) => [
      state.life.digital?.notice || "",
      ...(state.life.log || []).map((entry) => entry.text),
      ...digitalStatus(state).map((entry) => entry.label),
    ]),
];
check(playerText.every((text) => !/[–—]/.test(text)), "player facing text contains no em or en dashes");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
