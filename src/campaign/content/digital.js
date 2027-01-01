

export const STORAGE_LIMIT = 5000; // no anchor: starter phone storage, in megabytes.
const MAIL_STORAGE = 250; // no anchor: mail app footprint, in megabytes.
const CALENDAR_STORAGE = 150; // no anchor: calendar app footprint, in megabytes.
const MAPS_STORAGE = 1100; // no anchor: offline map app footprint, in megabytes.
const STUDY_STORAGE = 650; // no anchor: course materials app footprint, in megabytes.
const MARKET_STORAGE = 350; // no anchor: shopping app footprint, in megabytes.
const SOCIAL_STORAGE = 1500; // no anchor: cached social media footprint, in megabytes.
const VIDEO_STORAGE = 1900; // no anchor: streaming app footprint, in megabytes.
const BACKUP_STORAGE = 1600; // no anchor: cloud backup app footprint, in megabytes.
const INITIAL_FOLLOWERS = 24; // no anchor: new account starting audience.
const FOLLOWER_GAIN = 3; // no anchor: routine post reach.
const CONTROVERSY_CHANCE = 0.12; // no anchor: occasional backlash chance.
const DELIVERY_DAYS = 2; // no anchor: standard shipping window.
const RETURN_DAYS = 14; // no anchor: ordinary online return window.
const PHISH_CHANCE = 0.35; // no anchor: simulated phishing success chance.
const IDENTITY_COST = 80; // no anchor: identity recovery paperwork and credit freeze costs.
const CLASS_COST = 45; // no anchor: online certification prep course price.
const PASS_KNOWLEDGE = 12; // no anchor: game threshold for course exam readiness.
const CHEAT_CHANCE = 0.45; // no anchor: chance of remote proctor detection.
const HARDWARE_COST = 300; // no anchor: entry computer upgrade price.
const FREELANCE_PAY = 35; // no anchor: modest weekly digital side income.
const MESSAGE_LIMIT = 30; // no anchor: archived message history limit.
const START_DAY = 1; // no anchor: fallback calendar day for old saves.
const START_HOUR = 0; // no anchor: fallback clock hour for old saves.
const FOLLOWER_SCORE_STEP = 24; // no anchor: follower count increment used by digital standing.
const HOBBY_MOOD_GAIN = 2; // no anchor: small positive effect from a restorative computer hobby.
const HOBBY_SESSION_HOURS = 1; // no anchor: length of an optional hobby session.
const ACTIVITY_QUARTER_HOUR = 0.25; // no anchor: short phone and online tasks.
const ACTIVITY_HALF_HOUR = 0.5; // no anchor: employer search review.
const ACTIVITY_HOUR = 1; // no anchor: study and computer tasks.
const SMALL_ORDER_PRICE = 30; // no anchor: low-cost everyday purchase.
const SCAM_CHANCE = 0.08; // no anchor: rare marketplace scam chance.
const NOTIFICATION_CHANCE = 0.1; // no anchor: ambient notification frequency.
const PUBLIC_POST_STANDING = 1; // no anchor: small game standing response.
const CONTROVERSY_PENALTY = 2; // no anchor: game response to public criticism.
const EXAM_REPUTATION_PENALTY = 3; // no anchor: game consequence for exam misconduct.
const MOOD_CEILING = 100; // no anchor: mood cap used by life.js.
const LAST_ENTRY_INDEX = -1; // no anchor: JavaScript index for the latest record.

export const APP_CATALOG = {
  mail: { name: "Mail", storage: MAIL_STORAGE },
  calendar: { name: "Calendar", storage: CALENDAR_STORAGE },
  maps: { name: "Maps", storage: MAPS_STORAGE },
  study: { name: "Study Desk", storage: STUDY_STORAGE },
  market: { name: "Market", storage: MARKET_STORAGE },
  social: { name: "Social", storage: SOCIAL_STORAGE },
  video: { name: "Video", storage: VIDEO_STORAGE },
  backup: { name: "Cloud Backup", storage: BACKUP_STORAGE },
  dating: { name: "Dating", storage: 180 }, // no anchor: game estimate.
  bank: { name: "Bank", storage: 120 }, // no anchor: game estimate.
  news: { name: "News", storage: 80 }, // no anchor: game estimate.
  fitness: { name: "Fitness", storage: 200 }, // no anchor: game estimate.
  notes: { name: "Notes", storage: 0 }, // preinstalled notes app.
};

const HARDWARE = {
  basic: { storage: STORAGE_LIMIT }, // no anchor: starter computer tier.
  upgraded: { storage: 20000 }, // no anchor: improved file capacity, in megabytes.
};

const EMPTY_DIGITAL = {
  apps: [],
  notifications: [],
  accounts: [],
  posts: [],
  controversies: [],
  privacy: "private",
  orders: [],
  security: { phishingReported: 0, compromised: false, breach: false, identityTheft: false, recoveryComplete: false }, // zero reported messages is the clean starting state.
  classes: [],
  computer: { tier: "basic", software: [], files: [], freelance: false, incomeWeeks: 0 }, // no paid weeks at the start.
  messages: [],
  searches: [],
  notice: "",
};

export const digitalOf = (g) => {
  const saved = g?.life?.digital || {};
  return {
    ...EMPTY_DIGITAL,
    ...saved,
    privacy: saved.privacy || EMPTY_DIGITAL.privacy,
    security: { ...EMPTY_DIGITAL.security, ...saved.security },
    computer: { ...EMPTY_DIGITAL.computer, ...saved.computer },
    apps: saved.apps || [],
    notifications: saved.notifications || [],
    accounts: saved.accounts || [],
    posts: saved.posts || [],
    controversies: saved.controversies || [],
    orders: saved.orders || [],
    classes: saved.classes || [],
    messages: saved.messages || [],
    searches: saved.searches || [],
  };
};
const copyDigital = (g, digital) => ({
  ...g,
  life: { ...(g?.life || {}), digital },
});

function logLine(g, text) {
  const life = g?.life || {};
  return {
    ...g,
    life: {
      ...life,
      log: [...(life.log || []), { day: life.day ?? START_DAY, hour: life.hour ?? START_HOUR, text }],
    },
  };
}

function notice(g, text) {
  const digital = digitalOf(g);
  return copyDigital(g, { ...digital, notice: text });
}

function addMoney(g, amount) {
  return { ...g, money: (g.money ?? 0) + amount }; // no anchor: zero is the usual absent-money fallback.
}

export function requireApp(g, appId) {
  const digital = digitalOf(g);
  return (digital.apps || []).some((entry) => entry.id === appId);
}

export function installApp(g, appId) {
  const app = APP_CATALOG[appId];
  if (!app) return notice(g, "That app is not available.");
  const digital = digitalOf(g);
  const used = digital.apps.reduce((total, entry) => total + entry.storage, 0); // no anchor: storage sum starts at zero.
  if (digital.apps.some((entry) => entry.id === appId)) return notice(g, "That app is already installed.");
  if (used + app.storage > STORAGE_LIMIT) {
    return notice(g, "Your phone does not have enough room for that app.");
  }
  const next = copyDigital(g, {
    ...digital,
    apps: [...digital.apps, { id: appId, name: app.name, storage: app.storage, notifications: true }],
    notice: `${app.name} is installed.`,
  });
  return logLine(next, `${app.name} was installed on your phone.`);
}

export function setAppNotifications(g, appId, enabled) {
  const digital = digitalOf(g);
  const found = digital.apps.some((app) => app.id === appId);
  if (!found) return notice(g, "Install the app before changing its settings.");
  return copyDigital(g, {
    ...digital,
    apps: digital.apps.map((app) => app.id === appId ? { ...app, notifications: Boolean(enabled) } : app),
    notice: enabled ? "App notifications are on." : "App notifications are off.",
  });
}

export function queueNotification(g, appId, text) {
  const digital = digitalOf(g);
  const app = digital.apps.find((entry) => entry.id === appId);
  if (!app || !app.notifications) return g;
  return copyDigital(g, {
    ...digital,
    notifications: [...digital.notifications, { app: appId, text, day: g?.life?.day ?? START_DAY }],
  });
}

export function setPrivacy(g, privacy) {
  if (!["private", "public"].includes(privacy)) return g;
  return copyDigital(g, { ...digitalOf(g), privacy });
}

export function publishPost(g, text, audience = null, rng = Math.random) {
  const digital = digitalOf(g);
  const visibility = audience || digital.privacy;
  const post = { text, audience: visibility, day: g?.life?.day ?? START_DAY };
  const controversy = visibility === "public" && rng() < CONTROVERSY_CHANCE;
  let next = copyDigital(g, {
    ...digital,
    accounts: digital.accounts.length ? digital.accounts : [{ platform: "Social", handle: "northwood_student",
      followers: INITIAL_FOLLOWERS }],
    posts: [...digital.posts, post],
    controversies: controversy
      ? [...digital.controversies, { day: post.day, text: "A public post drew critical replies." }]
      : digital.controversies,
    notice: controversy ? "Your post drew criticism outside your usual circle." : "Your post is live.",
  });
  if (visibility === "public") {
    const accounts = next.life.digital.accounts.map((account) => ({ ...account, followers: account.followers + FOLLOWER_GAIN }));
    next = copyDigital(next, { ...next.life.digital, accounts });
  }
  const standingChange = controversy ? -CONTROVERSY_PENALTY :
    visibility === "public" ? PUBLIC_POST_STANDING : 0; // zero change for private posts.
  next = { ...next, reputation: (next.reputation ?? 0) + standingChange }; // no anchor: absent standing starts at zero.
  return logLine(next, controversy ? "A public post brought unwanted attention." : "You shared a post online.");
}

export function digitalRep(g) {
  const digital = digitalOf(g);
  const publicPosts = digital.posts.filter((post) => post.audience === "public").length;
  const followerScore = digital.accounts.reduce((total, account) =>
    total + Math.floor(account.followers / FOLLOWER_SCORE_STEP), 0); // no anchor: follower score sum starts at zero.
  return (g?.reputation ?? 0) + publicPosts + followerScore - (digital.controversies.length * CONTROVERSY_PENALTY); // no anchor: absent standing starts at zero.
}

export function placeOrder(g, item, rng = Math.random) {
  const price = item === "used laptop" ? HARDWARE_COST : SMALL_ORDER_PRICE;
  if ((g.money ?? 0) < price) return notice(g, "You cannot afford that order."); // no anchor: absent money defaults to zero.
  const isScam = rng() < SCAM_CHANCE;
  const day = g?.life?.day ?? START_DAY;
  const digital = digitalOf(g);
  const order = {
    item,
    price,
    status: isScam ? "scam" : "shipping",
    deliveryDay: day + DELIVERY_DAYS,
    returnBy: day + DELIVERY_DAYS + RETURN_DAYS,
  };
  let next = addMoney(copyDigital(g, {
    ...digital,
    orders: [...digital.orders, order],
    notice: isScam ? "The seller disappeared after taking payment." : "Your order is on its way.",
  }), -price);
  if (isScam) {
    next = copyDigital(next, {
      ...next.life.digital,
      security: { ...next.life.digital.security, breach: true },
    });
    next = logLine(next, "A marketplace seller took your payment and stopped responding.");
  }
  return next;
}

export function returnOrder(g, index) {
  const digital = digitalOf(g);
  const order = digital.orders[index];
  const day = g?.life?.day ?? START_DAY;
  if (!order || order.status !== "delivered" || day > order.returnBy) return notice(g, "That order cannot be returned.");
  const orders = digital.orders.map((entry, orderIndex) => orderIndex === index
    ? { ...entry, status: "returned" } : entry);
  const next = addMoney(copyDigital(g, { ...digital, orders, notice: "The return was accepted." }), order.price);
  return logLine(next, `Your ${order.item} return was refunded.`);
}

export function handlePhishing(g, clicked, rng = Math.random) {
  const digital = digitalOf(g);
  const compromised = Boolean(clicked && rng() < PHISH_CHANCE);
  const security = {
    ...digital.security,
    phishingReported: digital.security.phishingReported + (clicked ? 0 : 1), // count only messages reported before clicking.
    compromised: digital.security.compromised || compromised,
    identityTheft: digital.security.identityTheft || compromised,
    recoveryComplete: compromised ? false : digital.security.recoveryComplete,
  };
  let next = copyDigital(g, {
    ...digital,
    security,
    notice: compromised ? "The link exposed account details. Start recovery now." :
      clicked ? "The message was suspicious, but your account stayed safe." : "You reported the suspicious message.",
  });
  return logLine(next, compromised
    ? "A phishing link exposed your account details."
    : "You reviewed a suspicious message and protected your account.");
}

export function reportDataBreach(g) {
  const digital = digitalOf(g);
  return copyDigital(g, {
    ...digital,
    security: { ...digital.security, breach: true, identityTheft: true, recoveryComplete: false },
    notice: "A service reported a data breach. Secure your accounts and credit file.",
  });
}

export function recoverIdentity(g) {
  const digital = digitalOf(g);
  if (!digital.security.identityTheft && !digital.security.compromised && !digital.security.breach) {
    return notice(g, "There is no active account or identity recovery.");
  }
  if (digital.security.recoveryComplete) return notice(g, "Your recovery steps are already complete.");
  if ((g.money ?? 0) < IDENTITY_COST) return notice(g, `Recovery needs $${IDENTITY_COST}.`); // no anchor: absent money defaults to zero.
  const next = addMoney(copyDigital(g, {
    ...digital,
    security: { ...digital.security, compromised: false, identityTheft: false, breach: false, recoveryComplete: true },
    notice: "You changed passwords, froze your credit, and restored access.",
  }), -IDENTITY_COST);
  return logLine(next, `Identity recovery cost $${IDENTITY_COST}.`);
}

export function enrollOnlineClass(g, course = "Remote EMS review") {
  if ((g.money ?? 0) < CLASS_COST) return notice(g, `The course costs $${CLASS_COST}.`); // no anchor: absent money defaults to zero.
  const digital = digitalOf(g);
  if (digital.classes.some((entry) => entry.name === course)) return notice(g, "You are already enrolled in that course.");
  const next = addMoney(copyDigital(g, {
    ...digital,
    classes: [...digital.classes, { name: course, status: "studying" }],
    notice: `${course} is ready in your study account.`,
  }), -CLASS_COST);
  return logLine(next, `You enrolled in ${course} online.`);
}

export function takeOnlineExam(g, course = "Remote EMS review", { cheat = false } = {}, rng = Math.random) {
  const digital = digitalOf(g);
  const index = digital.classes.findIndex((entry) => entry.name === course);
  if (index < 0) return notice(g, "Enroll in the course before taking its exam."); // no anchor: negative index means not enrolled.
  const caught = cheat && rng() < CHEAT_CHANCE;
  const passed = !caught && !cheat && (g.knowledge ?? 0) >= PASS_KNOWLEDGE; // no anchor: absent knowledge defaults to zero.
  const status = caught ? "flagged" : passed ? "passed" : "failed";
  const classes = digital.classes.map((entry, entryIndex) => entryIndex === index
    ? { ...entry, status } : entry);
  let next = copyDigital(g, { ...digital, classes, notice: caught
    ? "The remote proctor flagged outside help. Your exam attempt was voided."
    : passed ? "You passed the remote exam." : "You did not pass. Review the material and try again." });
  if (caught) {
    next = { ...next, reputation: (next.reputation ?? 0) - EXAM_REPUTATION_PENALTY }; // no anchor: absent standing starts at zero.
    next = logLine(next, "A remote exam was voided after the proctor flagged outside help.");
  }
  return next;
}

export function upgradeComputer(g) {
  const digital = digitalOf(g);
  if (digital.computer.tier === "upgraded") return notice(g, "Your computer is already upgraded.");
  if ((g.money ?? 0) < HARDWARE_COST) return notice(g, `The refurbished computer costs $${HARDWARE_COST}.`); // no anchor: absent money defaults to zero.
  const next = addMoney(copyDigital(g, {
    ...digital,
    computer: { ...digital.computer, tier: "upgraded" },
    notice: "The refurbished computer gives you more room for work and files.",
  }), -HARDWARE_COST);
  return logLine(next, `You bought a refurbished computer for $${HARDWARE_COST}.`);
}

export function addComputerFile(g, name, size = 100) { // no anchor: default file size in megabytes.
  const digital = digitalOf(g);
  const computer = digital.computer;
  const hardware = HARDWARE[computer.tier] || HARDWARE.basic;
  const used = computer.files.reduce((total, file) => total + file.size, 0); // no anchor: file storage sum starts at zero.
  if (!Number.isFinite(size) || size <= 0 || used + size > hardware.storage) return notice(g, "There is not enough computer storage for that file."); // no anchor: nonpositive file size is invalid.
  const next = copyDigital(g, {
    ...digital,
    computer: { ...computer, files: [...computer.files, { name, size }] },
    notice: `${name} was saved to your computer.`,
  });
  return next;
}

export function configureComputerForWork(g) {
  const digital = digitalOf(g);
  const computer = digital.computer;
  if (!computer.software.includes("editor")) {
    return copyDigital(g, {
      ...digital,
      computer: { ...computer, software: [...computer.software, "editor"], freelance: true },
      notice: "You set up a basic editor and opened a small freelance profile.",
    });
  }
  const next = copyDigital(g, {
    ...digital,
    computer: { ...computer, freelance: true },
    notice: "Your freelance profile is available for weekly small jobs.",
  });
  return logLine(next, "You set up a computer for study and small freelance jobs.");
}

export function computerHobbySession(g, hobby = "video editing") {
  const digital = digitalOf(g);
  const computer = digital.computer;
  const hobbies = computer.hobbies || [];
  const nextDigital = {
    ...digital,
    computer: { ...computer, hobbies: [...hobbies, hobby] },
    notice: `You spent some time on ${hobby}.`,
  };
  const life = g?.life || {};
  const mood = life.mood ?? 60; // no anchor: standard fallback mood in life.js.
  return copyDigital({ ...g, life: { ...life, mood: Math.min(MOOD_CEILING, mood + HOBBY_MOOD_GAIN) } }, nextDigital);
}

export function archiveMessage(g, text, kind = "mail") {
  const digital = digitalOf(g);
  const messages = [...digital.messages, { text, kind, day: g?.life?.day ?? START_DAY }];
  return copyDigital(g, {
    ...digital,
    messages: messages.slice(-MESSAGE_LIMIT),
    notice: "The message is saved in your archive.",
  });
}

export function communicationHistory(g) {
  return digitalOf(g).messages.map((message) => ({ text: message.text, kind: message.kind, day: message.day }));
}

export function employerBackgroundSearch(g, employer = "Northwood EMS") {
  const digital = digitalOf(g);
  const result = {
    employer,
    day: g?.life?.day ?? START_DAY,
    score: digitalRep(g),
    accounts: digital.accounts.map((account) => ({ platform: account.platform, handle: account.handle, followers: account.followers })),
    publicPosts: digital.posts.filter((post) => post.audience === "public").map((post) => ({ text: post.text, day: post.day })),
    controversies: digital.controversies.map((entry) => ({ text: entry.text, day: entry.day })),
  };
  const next = copyDigital(g, {
    ...digital,
    searches: [...digital.searches, result],
    notice: `A background search for ${employer} included public posts and available records.`,
  });
  return logLine(next, `You reviewed the digital background search for ${employer}.`);
}

function runApps(g) {
  return installApp(g, "mail");
}

function runSocial(g, rng) {
  if (!requireApp(g, "social")) return notice(g, "Install the Social app first.");
  return publishPost(g, "Finished a long day of class and work.", null, rng);
}

function runShopping(g, rng) {
  if (!requireApp(g, "market")) return notice(g, "Install the Market app first.");
  return placeOrder(g, "used headset", rng);
}

function runSecurity(g, rng) {
  return handlePhishing(g, true, rng);
}

function runRecovery(g) {
  return recoverIdentity(g);
}

function runClasses(g) {
  return enrollOnlineClass(g);
}

function runExam(g, rng) {
  return takeOnlineExam(g, "Remote EMS review", {}, rng);
}

function runComputer(g) {
  return configureComputerForWork(g);
}

function runHobby(g) {
  return computerHobbySession(g);
}

function runBackgroundSearch(g) {
  return employerBackgroundSearch(archiveMessage(g, "Course schedule and certification reminder."));
}

function addHour(g, rng) {
  const digital = digitalOf(g);
  let next = g;
  for (const app of digital.apps) {
    if (app.notifications && rng() < NOTIFICATION_CHANCE) {
      next = queueNotification(next, app.id, `A new ${app.name} update is waiting.`);
    }
  }
  return next;
}

function addDay(g) {
  const digital = digitalOf(g);
  const day = g?.life?.day ?? START_DAY;
  const orders = digital.orders.map((order) => order.status === "shipping" && day >= order.deliveryDay
    ? { ...order, status: "delivered" } : order);
  return copyDigital(g, { ...digital, orders });
}

function addWeek(g) {
  const digital = digitalOf(g);
  if (!digital.computer.freelance) return g;
  const nextDigital = {
    ...digital,
    computer: { ...digital.computer, incomeWeeks: digital.computer.incomeWeeks + 1 }, // no anchor: count one paid week.
  };
  return logLine(addMoney(copyDigital(g, nextDigital), FREELANCE_PAY),
    `Freelance computer work paid $${FREELANCE_PAY}.`);
}



export const digitalActivities = [
  { id: "digitalApps", at: ["home"], name: "Manage phone apps", hours: ACTIVITY_QUARTER_HOUR, panel: "apps",
    run: runApps, desc: "Install apps, review phone storage, and adjust notification settings." },
  { id: "digitalSocial", at: ["home"], name: "Post to social media", hours: ACTIVITY_QUARTER_HOUR,
    block: (g) => (requireApp(g, "social") ? null : "Install the Social app first."),
    run: runSocial, desc: "Share a small update and decide how public your online life should be." },
  { id: "digitalShopping", at: ["home"], name: "Order something online", hours: ACTIVITY_QUARTER_HOUR,
    block: (g) => (requireApp(g, "market") ? null : "Install the Market app first."),
    run: runShopping, desc: "Place an order, watch its delivery window, and return it if needed." },
  { id: "digitalSecurity", at: ["home"], name: "Review a suspicious message", hours: ACTIVITY_QUARTER_HOUR,
    run: runSecurity, desc: "Check a phishing message and follow the account recovery steps if needed." },
  { id: "digitalRecovery", at: ["home"], name: "Recover an online account", hours: ACTIVITY_QUARTER_HOUR,
    run: runRecovery, desc: "Change passwords, freeze your credit, and restore access after a compromise." },
  { id: "digitalClass", at: ["home"], name: "Enroll in an online class", hours: ACTIVITY_HOUR,
    run: runClasses, desc: "Enroll in remote certification prep, then take a proctored exam." },
  { id: "digitalExam", at: ["home"], name: "Take a remote certification exam", hours: ACTIVITY_HOUR,
    run: runExam, desc: "Take the proctored exam after studying. Outside help can void an attempt." },
  { id: "digitalComputer", at: ["home"], name: "Use your computer for work", hours: ACTIVITY_HOUR,
    run: runComputer, desc: "Set up study software and build a modest freelance side income." },
  { id: "digitalHobby", at: ["home"], name: "Work on a computer hobby", hours: HOBBY_SESSION_HOURS,
    run: runHobby, desc: "Edit a short video or work on another personal project." },
  { id: "digitalSearch", at: ["home"], name: "Review your digital footprint", hours: ACTIVITY_HALF_HOUR, panel: "phone",
    run: runBackgroundSearch, desc: "Archive an ordinary message and see what an employer search can find." },
];

export const digitalHooks = {
  hour: addHour,
  day: addDay,
  week: addWeek,
};

export const digitalStatus = (g) => {
  const digital = digitalOf(g);
  const labels = [];
  if (digital.security.compromised || digital.security.identityTheft || digital.security.breach) {
    labels.push({ label: "Account recovery needed", tone: "warn" });
  }
  if (digital.computer.freelance) labels.push({ label: "Freelance profile active", tone: "good" });
  if (digital.orders.some((order) => order.status === "shipping")) {
    labels.push({ label: "Online order shipping", tone: "warn" });
  }
  if (digital.classes.some((course) => course.status === "passed")) {
    labels.push({ label: "Remote course passed", tone: "good" });
  }
  if (digital.classes.some((course) => course.status === "flagged")) {
    labels.push({ label: "Remote exam flagged", tone: "bad" });
  }
  if (digital.computer.incomeWeeks > 0) { // no anchor: at least one completed paid week.
    labels.push({ label: "Freelance work paid", tone: "good" });
  }
  const latestHobby = digital.computer.hobbies?.at(LAST_ENTRY_INDEX);
  if (latestHobby) {
    labels.push({ label: `Computer hobby: ${latestHobby}`, tone: "good" });
  }
  const latestFile = digital.computer.files.at(LAST_ENTRY_INDEX);
  if (latestFile) labels.push({ label: `Saved file: ${latestFile.name}`, tone: "warn" });
  const latestPost = digital.posts.at(LAST_ENTRY_INDEX);
  if (latestPost) labels.push({ label: `Recent post: ${latestPost.text} (day ${latestPost.day})`, tone: "warn" });
  const latestSearch = digital.searches.at(LAST_ENTRY_INDEX);
  if (latestSearch) {
    labels.push({ label: `Search reviewed: ${latestSearch.employer} (${latestSearch.score}, day ${latestSearch.day})`, tone: "warn" });
    const account = latestSearch.accounts.at(LAST_ENTRY_INDEX);
    if (account) labels.push({ label: `Profile: ${account.platform} ${account.handle}, ${account.followers} followers`, tone: "warn" });
    const publicPost = latestSearch.publicPosts.at(LAST_ENTRY_INDEX);
    if (publicPost) labels.push({ label: `Public post: ${publicPost.text} (day ${publicPost.day})`, tone: "warn" });
    const controversy = latestSearch.controversies.at(LAST_ENTRY_INDEX);
    if (controversy) labels.push({ label: `${controversy.text} (day ${controversy.day})`, tone: "bad" });
  }
  return labels;
};

const digitalPack = {
  id: "digital",
  locations: {},
  geo: {},
  activities: digitalActivities,
  jobs: {},
  events: [],
  hooks: digitalHooks,
  status: digitalStatus,
  panels: {},
};

export default digitalPack;
